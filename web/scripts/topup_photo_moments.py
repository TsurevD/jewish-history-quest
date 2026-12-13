#!/usr/bin/env python3
"""
Top up the under-filled packs in web/src/data/photo-quiz-moments-500.json
(especially Old Jerusalem, Shtetl Eastern Europe, Tel Aviv, Israel Chronicle, Diaspora)
using Wikimedia Commons search so we reach >= 500 total historical moments & places photos.
"""
import hashlib
import io
import json
import os
import random
import re
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from PIL import Image

OUT_DIR = "web/public/media/photo-quiz/moments"
OUT_JSON = "web/src/data/photo-quiz-moments-500.json"
UA = "JewishHistoryQuest/3.1 (https://jewish-history-quest.example; educational photo archive)"
COMMONS_API = "https://commons.wikimedia.org/w/api.php?"

BAD_WORDS = (
    "logo", "coat of arms", "flag", "map", "diagram", "chart", "stamp", "icon",
    "signature", "autograph", "pdf", "djvu", "tif", "svg", "gravestone", "matzeva",
    "plaque", "signpost", "street sign", "poster", "book cover", "title page",
    "floor plan", "plan of", "blueprint", "coin", "medal", "postcard back",
)

TOPUP_SEARCHES = {
    "moments-old-jerusalem": [
        "Jerusalem Matson Collection",
        "Jerusalem American Colony 1900",
        "Jerusalem Jaffa Gate 1910",
        "Jerusalem Old City 1920",
        "Jerusalem Western Wall 1910",
        "Jerusalem Tower of David 1900",
        "Jerusalem Mount of Olives 1900",
    ],
    "moments-shtetl-eastern-europe": [
        "Jews Poland 1920s",
        "Jews Poland 1930s",
        "Warsaw Jewish street 1920",
        "Krakow Jewish quarter 1930",
        "Vilna Jewish street historic",
        "Jewish market Galicia Poland",
        "Lublin Jewish quarter historic",
        "Shtetl Jews historic",
        "Jewish tailor Poland historic",
        "Cheder Jewish boys school",
    ],
    "moments-israel-statehood": [
        "Israel 1948 Government Press Office",
        "Israel 1950 Government Press Office",
        "Israel 1952 Government Press Office",
        "Ben-Gurion 1948",
    ],
    "moments-tel-aviv-birth": [
        "Tel Aviv 1925",
        "Tel Aviv 1935",
        "Tel Aviv Dizengoff historic",
        "Jaffa 1910",
    ],
    "moments-diaspora-americas-europe": [
        "Lower East Side New York 1900",
        "Orchard Street New York historic",
        "Jewish Prague Josefov historic",
        "Jewish quarter Odessa historic",
    ],
}


def commons_json(params: dict):
    url = COMMONS_API + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.load(resp)


def strip_html(text: str) -> str:
    if not text:
        return ""
    text = re.sub(r"<[^>]+>", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def clean_caption(file_title: str) -> str:
    name = os.path.splitext(file_title.replace("File:", ""))[0].replace("_", " ").strip()
    name = re.sub(r"\s*\(\d{6,}\)\s*$", "", name)
    name = re.sub(r"\s*LOC\s+[a-z0-9.\-]+$", "", name, flags=re.I)
    name = re.sub(r"\s*GPO\s*[A-Z0-9\-]+$", "", name, flags=re.I)
    name = re.sub(r"\s+", " ", name).strip(" -–_,")
    if len(name) > 88:
        name = name[:85].rsplit(" ", 1)[0] + "…"
    return name


def is_good(title: str) -> bool:
    low = title.lower()
    return low.endswith((".jpg", ".jpeg", ".png")) and not any(b in low for b in BAD_WORDS)


def fetch_batch_info(titles: list[str]) -> list[dict]:
    infos = []
    for i in range(0, len(titles), 25):
        chunk = titles[i : i + 25]
        try:
            time.sleep(0.2)
            data = commons_json({
                "action": "query",
                "titles": "|".join(chunk),
                "prop": "imageinfo",
                "iiprop": "url|mime|size|extmetadata",
                "iiurlwidth": "850",
                "format": "json",
            })
        except Exception:
            continue
        for pid, page in data.get("query", {}).get("pages", {}).items():
            if pid == "-1" or "imageinfo" not in page:
                continue
            ii = page["imageinfo"][0]
            mime = ii.get("mime", "")
            if not mime.startswith("image/") or "svg" in mime or "tiff" in mime:
                continue
            w = int(ii.get("thumbwidth") or ii.get("width") or 0)
            h = int(ii.get("thumbheight") or ii.get("height") or 0)
            if w < 300 or h < 200:
                continue
            meta = ii.get("extmetadata", {})
            desc = strip_html(meta.get("ImageDescription", {}).get("value", ""))
            dt = strip_html(meta.get("DateTimeOriginal", {}).get("value", ""))
            lic = strip_html(meta.get("LicenseShortName", {}).get("value", "Public Domain / CC"))
            ym = re.search(r"(1[789]\d\d|20[0-2]\d)", dt or page.get("title", ""))
            infos.append({
                "file_title": page.get("title", ""),
                "url": ii.get("thumburl") or ii.get("url"),
                "desc": desc[:260],
                "year": ym.group(1) if ym else "Архивный снимок",
                "license": lic[:45],
            })
    return infos


def dl_one(pack_id: str, idx: int, info: dict):
    slug = re.sub(r"[^a-z0-9]+", "-", info["file_title"].replace("File:", "").lower()).strip("-")
    slug = re.sub(r"-+", "-", slug)[:38].strip("-") or f"img{idx}"
    filename = f"top-{pack_id[:4]}{idx:03d}-{slug}.webp"
    out_path = os.path.join(OUT_DIR, filename)

    raw = None
    for attempt in range(3):
        try:
            time.sleep(0.2 + attempt * 1.1)
            req = urllib.request.Request(info["url"], headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=25) as resp:
                raw = resp.read()
            break
        except Exception:
            raw = None
    if not raw or len(raw) < 8_000 or raw[:20].lstrip().startswith((b"<html", b"<!DOCTYPE", b"<svg")):
        return None
    try:
        im = Image.open(io.BytesIO(raw))
        if im.mode not in ("RGB", "L"):
            im = im.convert("RGB")
        im.thumbnail((850, 850))
        im.save(out_path, format="WEBP", quality=78, method=4)
    except Exception:
        return None
    if os.path.getsize(out_path) < 6_000:
        os.remove(out_path)
        return None
    cap = clean_caption(info["file_title"])
    if len(cap) < 5:
        return None
    return {
        "src": f"/media/photo-quiz/moments/{filename}",
        "caption": cap,
        "desc": info["desc"] or cap,
        "year": info["year"],
        "license": info["license"],
    }


def main():
    with open(OUT_JSON, encoding="utf-8") as f:
        packs = json.load(f)

    seen_caps_global = set()
    for p in packs:
        for q in p["questions"]:
            seen_caps_global.add(q["options"][q["correctIndex"]].lower())

    for p_idx, pack in enumerate(packs, 1):
        pid = pack["id"]
        if pid not in TOPUP_SEARCHES:
            continue
        need = 50 - len(pack["questions"])
        if need <= 0:
            continue
        print(f"Topping up '{pack['title']}' (have {len(pack['questions'])}, need +{need})...", flush=True)

        titles = []
        seen_t = set()
        for q in TOPUP_SEARCHES[pid]:
            try:
                time.sleep(0.15)
                data = commons_json({
                    "action": "query",
                    "list": "search",
                    "srnamespace": "6",
                    "srsearch": f"{q} filetype:bitmap",
                    "srlimit": "15",
                    "format": "json",
                })
                for hit in data.get("query", {}).get("search", []):
                    t = hit.get("title", "")
                    if t and t not in seen_t and is_good(t):
                        c = clean_caption(t).lower()
                        if c not in seen_caps_global:
                            seen_t.add(t)
                            titles.append(t)
            except Exception:
                continue

        infos = fetch_batch_info(titles[: need * 2 + 15])
        added = []
        with ThreadPoolExecutor(max_workers=4) as pool:
            futs = [pool.submit(dl_one, pid, i, inf) for i, inf in enumerate(infos, 1)]
            for fut in as_completed(futs):
                res = fut.result()
                if not res:
                    continue
                cl = res["caption"].lower()
                if cl in seen_caps_global:
                    continue
                seen_caps_global.add(cl)
                added.append(res)
                if len(added) >= need:
                    for f in futs:
                        f.cancel()
                    break

        # Rebuild options for the whole pack so distractors draw from all 50 items
        existing_items = [
            {
                "src": q["imageSrc"],
                "caption": q["options"][q["correctIndex"]],
                "desc": q["explanation"],
                "year": q["photoYear"],
                "license": q["sourceLabel"],
                "already_formatted": True,
            }
            for q in pack["questions"]
        ]
        combined = existing_items + added
        all_caps = [x["caption"] for x in combined]
        prompt = pack["questions"][0]["prompt"] if pack["questions"] else "Какой исторический момент или место запечатлены на этой фотографии?"

        new_qs = []
        for q_idx, item in enumerate(combined[:50]):
            seed = int(hashlib.md5(f"{pid}-{item['src']}".encode()).hexdigest()[:8], 16)
            rng = random.Random(seed)
            distractors = [c for c in all_caps if c != item["caption"]]
            wrong = rng.sample(distractors, 3)
            correct_pos = q_idx % 4
            opts = wrong[:]
            opts.insert(correct_pos, item["caption"])
            diff = "Лёгкий" if q_idx < 15 else ("Средний" if q_idx < 35 else "Сложный")
            expl = item["desc"] if item.get("already_formatted") else f"{item['caption']} ({item['year']}). {item['desc']}"
            src_lbl = item["license"] if item.get("already_formatted") else f"Wikimedia Commons ({item['license']})"
            new_qs.append({
                "id": f"mom-{p_idx:02d}-{q_idx+1:02d}",
                "imageSrc": item["src"],
                "imageAlt": f"Архивное фото ({pack['badge']})",
                "photoYear": item["year"],
                "photoLocation": pack["badge"],
                "prompt": prompt,
                "options": opts,
                "correctIndex": correct_pos,
                "difficulty": diff,
                "explanation": expl,
                "sourceLabel": src_lbl,
            })

        pack["questions"] = new_qs
        pack["subtitle"] = f"{len(new_qs)} архивных фото · {pack['badge']}"
        if not pack.get("coverSrc") and new_qs:
            pack["coverSrc"] = new_qs[0]["imageSrc"]
        print(f"  -> '{pack['title']}' now has {len(new_qs)} photos!", flush=True)

    total = sum(len(p["questions"]) for p in packs)
    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump(packs, f, indent=2, ensure_ascii=False)
    print(f"\n=== TOP-UP COMPLETE: {len(packs)} packs, {total} total historical moments & places photos ===", flush=True)


if __name__ == "__main__":
    main()
