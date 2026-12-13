#!/usr/bin/env python3
"""
Download 500 verified historical photographs focusing on PLACES and HISTORIC MOMENTS
(Torah presentations, monarchs & leaders, Old Jerusalem, Tel Aviv birth, shtetl life,
ancient mosaics & archaeology, synagogues of Europe, Eastern Jewish communities,
kibbutzim, and Diaspora quarters) from Wikimedia Commons into web/public/media/photo-quiz/moments/.

Optimizes images to <= 850px WebP (via Pillow if available, else JPEG) to keep
500 photos compact (~40-50 MB total) for GitHub & Cloudflare.
Generates web/src/data/photo-quiz-moments-500.json (10 themed packs x 50 photos = 500 questions).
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

try:
    from PIL import Image
    HAS_PIL = True
except Exception:
    HAS_PIL = False

OUT_DIR = "web/public/media/photo-quiz/moments"
OUT_JSON = "web/src/data/photo-quiz-moments-500.json"
UA = "JewishHistoryQuest/3.0 (https://jewish-history-quest.example; educational photo archive)"
COMMONS_API = "https://commons.wikimedia.org/w/api.php?"

os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(os.path.dirname(OUT_JSON), exist_ok=True)

BAD_TITLE_WORDS = (
    "logo", "coat of arms", "flag", "map", "diagram", "chart", "stamp", "icon",
    "signature", "autograph", "pdf", "djvu", "tif", "svg", "gravestone", "matzeva",
    "plaque", "signpost", "street sign", "poster", "book cover", "title page",
    "floor plan", "plan of", "blueprint", "coin", "medal", "postcard back",
)

# 10 rich "Places & Moments" packs — 50 verified photos each = 500 new photos!
MOMENT_PACKS = [
    {
        "id": "moments-ceremonies-torah",
        "title": "Моменты истории: Тора, встречи и церемонии",
        "badge": "Моменты и обряды",
        "description": "Поднесение свитков Торы, исторические встречи лидеров, еврейские свадьбы, праздники и торжественные церемонии XIX–XX веков.",
        "prompt_template": "Какой исторический момент, церемония или обряд запечатлены на этой архивной фотографии?",
        "target": 50,
        "categories": [
            "Category:Torah scrolls",
            "Category:Jewish weddings",
            "Category:Simchat Torah",
            "Category:Bar Mitzvah",
            "Category:Jewish ceremonies",
        ],
        "searches": [
            "Truman Weizmann Torah scroll 1948",
            "Herzl Kaiser Wilhelm Mikveh Israel 1898",
            "Weizmann Faisal 1919",
            "Golda Meir Moscow synagogue 1948",
            "Torah scroll presentation ceremony historic",
            "Jewish wedding chuppah historic photograph",
            "Rabbi holding Torah scroll historic",
            "Passover Seder historic photograph",
        ],
    },
    {
        "id": "moments-old-jerusalem",
        "title": "Старый Иерусалим (1860–1948)",
        "badge": "Старый Иерусалим",
        "description": "Редкие архивные снимки Иерусалима XIX — первой половины XX века: Яффские ворота, Стена Плача, мельница Монтефиоре и старые улочки.",
        "prompt_template": "Какое историческое место или сцена Старого Иерусалима запечатлены на этом архивном снимке?",
        "target": 50,
        "categories": [
            "Category:19th-century photographs of Jerusalem",
            "Category:1900s photographs of Jerusalem",
            "Category:1910s photographs of Jerusalem",
            "Category:1920s photographs of Jerusalem",
            "Category:1930s photographs of Jerusalem",
        ],
        "searches": [
            "Montefiore Windmill Jerusalem historic",
            "Jaffa Gate Jerusalem 1900",
            "Western Wall Jerusalem 1900",
            "Mishkenot Sha'ananim Jerusalem historic",
            "Mea Shearim Jerusalem historic",
        ],
    },
    {
        "id": "moments-tel-aviv-birth",
        "title": "Рождение Тель-Авива и Яффо (1909–1950)",
        "badge": "Тель-Авив и Яффо",
        "description": "Как на песчаных дюнах вырос первый современный еврейский город: улица Герцля, гимназия «Герцлия», порт Тель-Авива и старый Яффо.",
        "prompt_template": "Какой момент или уголок раннего Тель-Авива и Яффо запечатлён на этой исторической фотографии?",
        "target": 50,
        "categories": [
            "Category:1910s in Tel Aviv",
            "Category:1920s in Tel Aviv",
            "Category:1930s in Tel Aviv",
            "Category:1940s in Tel Aviv",
            "Category:Historical photographs of Jaffa",
        ],
        "searches": [
            "Herzliya Hebrew Gymnasium Tel Aviv",
            "Tel Aviv Port 1936",
            "Rothschild Boulevard Tel Aviv historic",
            "Allenby Street Tel Aviv 1930s",
            "Jaffa Port historic photograph",
        ],
    },
    {
        "id": "moments-israel-statehood",
        "title": "Хроника Израиля: 1948–1979 (архив GPO)",
        "badge": "Хроника Израиля",
        "description": "Документальные кадры становления государства: первые годы независимости, алия, первый Кнессет, «Эль-Аль» и исторические визиты.",
        "prompt_template": "Какое историческое событие из хроники становления Израиля запечатлено на этом снимке?",
        "target": 50,
        "categories": [
            "Category:1948 in Israel",
            "Category:1949 in Israel",
            "Category:1950 in Israel",
            "Category:1951 in Israel",
            "Category:1967 in Israel",
        ],
        "searches": [
            "Ben-Gurion Israel historic photograph",
            "First Knesset 1949 Jerusalem",
            "El Al first flight historic",
            "Ma'abara Israel immigrants 1950",
            "Anwar Sadat Knesset 1977",
        ],
    },
    {
        "id": "moments-shtetl-eastern-europe",
        "title": "Живой штетл и Восточная Европа (1880–1939)",
        "badge": "Живой штетл",
        "description": "Исчезнувший мир восточноевропейских местечек: базарные дни, хедеры, ремесленники, клезмеры и уличная жизнь Польши, Украины и Литвы.",
        "prompt_template": "Какая сцена из жизни еврейских местечек и городов Восточной Европы запечатлена на фото?",
        "target": 50,
        "categories": [
            "Category:Jews in Poland in the 1920s",
            "Category:Jews in Poland in the 1930s",
            "Category:Shtetls",
            "Category:History of the Jews in Warsaw",
            "Category:History of the Jews in Vilnius",
        ],
        "searches": [
            "Jewish market Poland 1920s",
            "Cheder Jewish school historic photograph",
            "Klezmer musicians historic photograph",
            "Shtetl street historic photograph",
            "Jewish quarter Lublin Krakow historic",
        ],
    },
    {
        "id": "moments-synagogues-europe",
        "title": "Старинные синагоги Европы и мира",
        "badge": "Архитектура синагог",
        "description": "Деревянные и каменные синагоги Польши, Италии, Германии, Украины, Франции и Ближнего Востока — фасады и интерьеры.",
        "prompt_template": "Какая историческая синагога (фасад или интерьер) показана на этой фотографии?",
        "target": 50,
        "categories": [
            "Category:Historic synagogues in Poland",
            "Category:Synagogues in Italy",
            "Category:Synagogues in Ukraine",
            "Category:Synagogues in Germany",
            "Category:Wooden synagogues in Poland",
        ],
        "searches": [
            "Wooden synagogue Poland historic",
            "Synagogue interior Aron Kodesh historic",
            "Great Synagogue historic photograph",
            "Synagogue Lviv Odesa Vilnius historic",
        ],
    },
    {
        "id": "moments-ancient-archaeology",
        "title": "Древние мозаики, руины и археология",
        "badge": "Древняя археология",
        "description": "Мозаика Бейт-Альфа со знаками зодиака, древние синагоги Капернаума и Барама, катакомбы Бейт-Шеарим, Ципори и Мегиддо.",
        "prompt_template": "Какой древний археологический памятник, синагога или мозаика запечатлены на фото?",
        "target": 50,
        "categories": [
            "Category:Beit Alpha synagogue",
            "Category:Ancient synagogue in Capernaum",
            "Category:Beit She'arim",
            "Category:Zippori mosaics",
            "Category:Ancient synagogues in Israel",
        ],
        "searches": [
            "Beit Alpha zodiac mosaic",
            "Capernaum ancient synagogue",
            "Bar'am ancient synagogue",
            "Gamla synagogue ruins",
            "Tel Megiddo ancient gate",
            "Tomb of Absalom Jerusalem",
        ],
    },
    {
        "id": "moments-jewish-east-africa-asia",
        "title": "Еврейский Восток: Бухара, Йемен, Марокко, Шанхай",
        "badge": "Восток и Африка",
        "description": "Цветные фото бухарских евреев Прокудина-Горского (1911), йеменские ювелиры, марокканский Меллах, Кочин, Эфиопия и Шанхай 1940-х.",
        "prompt_template": "Какая община или историческое место еврейского Востока, Африки или Азии показаны на фото?",
        "target": 50,
        "categories": [
            "Category:Bukharan Jews",
            "Category:Yemenite Jews",
            "Category:Moroccan Jews",
            "Category:Cochin Jews",
            "Category:Beta Israel",
            "Category:Shanghai Ghetto",
        ],
        "searches": [
            "Prokudin-Gorsky Jewish children Samarkand",
            "Mellah Morocco historic photograph",
            "Baghdad Jews historic photograph",
            "Yemenite Jews historic photograph",
            "Shanghai Jewish refugees 1940s",
        ],
    },
    {
        "id": "moments-kibbutz-pioneers",
        "title": "Первопроходцы, кибуцы и «Стена и башня»",
        "badge": "Кибуцы и халуцим",
        "description": "Поселения «Стена и башня», первые кибуцы Галилеи и Изреельской долины, мелиорация болот, сбор урожая и строительство портов.",
        "prompt_template": "Какой момент из истории первопроходцев (халуцим) и первых кибуцев показан на этой фотографии?",
        "target": 50,
        "categories": [
            "Category:Tower and stockade",
            "Category:Historical photographs of kibbutzim",
            "Category:Degania Alef",
            "Category:Nahalal",
            "Category:Halutzim",
        ],
        "searches": [
            "Tower and stockade kibbutz 1937",
            "Kibbutz pioneers Palestine 1920s",
            "Nahalal aerial view historic",
            "Hula Valley drainage pioneers",
            "Jaffa oranges packing pioneers Palestine",
        ],
    },
    {
        "id": "moments-diaspora-americas-europe",
        "title": "Диаспора XX века: Нью-Йорк, Лондон, Париж, Одесса",
        "badge": "Города диаспоры",
        "description": "Еврейский Нижний Ист-Сайд, театры Второй авеню, Ист-Энд Лондона, парижский Марэ, Прага, Венеция и еврейская Одесса.",
        "prompt_template": "Какой исторический уголок или сцена из жизни еврейской диаспоры Европы и Америки запечатлены на фото?",
        "target": 50,
        "categories": [
            "Category:Lower East Side in the 1900s",
            "Category:Lower East Side in the 1910s",
            "Category:Yiddish theatre",
            "Category:Venetian Ghetto",
            "Category:Kazimierz, Kraków",
        ],
        "searches": [
            "Orchard Street Lower East Side 1900",
            "Second Avenue Yiddish theater New York",
            "Petticoat Lane London Jewish historic",
            "Rue des Rosiers Paris Jewish historic",
            "Jewish quarter Venice ghetto historic",
        ],
    },
]


def commons_json(params: dict):
    url = COMMONS_API + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.load(resp)


def strip_html(text: str) -> str:
    if not text:
        return ""
    text = re.sub(r"<[^>]+>", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def clean_caption(file_title: str, desc: str) -> str:
    # Build a clean readable label from Commons file title
    name = file_title.replace("File:", "")
    name = os.path.splitext(name)[0]
    name = name.replace("_", " ").strip()
    # Remove trailing archive codes like "(15535288254)" or "LOC matpc.10362"
    name = re.sub(r"\s*\(\d{6,}\)\s*$", "", name)
    name = re.sub(r"\s*-\s*Flickr.*$", "", name, flags=re.I)
    name = re.sub(r"\s*LOC\s+[a-z0-9.\-]+$", "", name, flags=re.I)
    name = re.sub(r"\s*GPO\s*[A-Z0-9\-]+$", "", name, flags=re.I)
    name = re.sub(r"\s+", " ", name).strip(" -–_,")
    if len(name) > 88:
        name = name[:85].rsplit(" ", 1)[0] + "…"
    return name


def is_good_title(title: str) -> bool:
    low = title.lower()
    if not low.endswith((".jpg", ".jpeg", ".png")):
        return False
    return not any(b in low for b in BAD_TITLE_WORDS)


def gather_file_titles(pack: dict, global_seen: set) -> list[str]:
    titles = []
    # 1. Explicit curated searches first (highest relevance!)
    for q in pack.get("searches", []):
        try:
            time.sleep(0.15)
            data = commons_json({
                "action": "query",
                "list": "search",
                "srnamespace": "6",
                "srsearch": f"{q} filetype:bitmap",
                "srlimit": "8",
                "format": "json",
            })
            for hit in data.get("query", {}).get("search", []):
                t = hit.get("title", "")
                if t and t not in global_seen and is_good_title(t):
                    global_seen.add(t)
                    titles.append(t)
        except Exception:
            continue

    # 2. Curated Wikimedia Commons categories
    for cat in pack.get("categories", []):
        if len(titles) >= pack["target"] * 2:
            break
        try:
            time.sleep(0.15)
            data = commons_json({
                "action": "query",
                "list": "categorymembers",
                "cmtitle": cat,
                "cmtype": "file",
                "cmlimit": "45",
                "format": "json",
            })
            for m in data.get("query", {}).get("categorymembers", []):
                t = m.get("title", "")
                if t and t not in global_seen and is_good_title(t):
                    global_seen.add(t)
                    titles.append(t)
        except Exception:
            continue

    return titles


def fetch_batch_imageinfo(file_titles: list[str]) -> list[dict]:
    """Batch up to 25 file titles per API request to avoid rate-limiting."""
    infos = []
    for i in range(0, len(file_titles), 25):
        chunk = file_titles[i : i + 25]
        try:
            time.sleep(0.25)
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
        pages = data.get("query", {}).get("pages", {})
        for pid, page in pages.items():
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
            url = ii.get("thumburl") or ii.get("url")
            meta = ii.get("extmetadata", {})
            desc = strip_html(meta.get("ImageDescription", {}).get("value", ""))
            dt = strip_html(meta.get("DateTimeOriginal", {}).get("value", ""))
            lic = strip_html(meta.get("LicenseShortName", {}).get("value", "Public Domain / CC"))
            year_m = re.search(r"(1[789]\d\d|20[0-2]\d)", dt or page.get("title", ""))
            year = year_m.group(1) if year_m else "Архивный снимок"
            infos.append({
                "file_title": page.get("title", ""),
                "url": url,
                "desc": desc[:260],
                "year": year,
                "license": lic[:45],
            })
    return infos


def download_and_optimize(pack_id: str, idx: int, info: dict):
    slug = re.sub(r"[^a-z0-9]+", "-", info["file_title"].replace("File:", "").lower()).strip("-")
    slug = re.sub(r"-+", "-", slug)[:40].strip("-") or f"img{idx}"
    ext = ".webp" if HAS_PIL else ".jpg"
    filename = f"{pack_id[:4]}{idx:03d}-{slug}{ext}"
    out_path = os.path.join(OUT_DIR, filename)

    if not (os.path.exists(out_path) and os.path.getsize(out_path) > 8_000):
        raw = None
        for attempt in range(3):
            try:
                time.sleep(0.2 + attempt * 1.2)
                req = urllib.request.Request(info["url"], headers={"User-Agent": UA})
                with urllib.request.urlopen(req, timeout=25) as resp:
                    raw = resp.read()
                break
            except Exception:
                raw = None
        if not raw or len(raw) < 8_000:
            return None
        if raw[:20].lstrip().startswith((b"<html", b"<!DOCTYPE", b"<svg")):
            return None

        if HAS_PIL:
            try:
                im = Image.open(io.BytesIO(raw))
                if im.mode not in ("RGB", "L"):
                    im = im.convert("RGB")
                im.thumbnail((850, 850))
                im.save(out_path, format="WEBP", quality=78, method=4)
            except Exception:
                return None
        else:
            with open(out_path, "wb") as f:
                f.write(raw)

    if not os.path.exists(out_path) or os.path.getsize(out_path) < 6_000:
        return None

    caption = clean_caption(info["file_title"], info["desc"])
    if len(caption) < 5:
        return None

    return {
        "pack_id": pack_id,
        "idx": idx,
        "filename": filename,
        "src": f"/media/photo-quiz/moments/{filename}",
        "caption": caption,
        "desc": info["desc"] or caption,
        "year": info["year"],
        "license": info["license"],
        "size_bytes": os.path.getsize(out_path),
    }


def main():
    print(f"Downloading 500 historical PLACES & MOMENTS photos (WebP={HAS_PIL})...", flush=True)
    global_seen = set()
    final_packs = []
    total_saved = 0
    total_bytes = 0

    for p_idx, pack in enumerate(MOMENT_PACKS, 1):
        titles = gather_file_titles(pack, global_seen)
        infos = fetch_batch_imageinfo(titles)
        print(f"[{p_idx:02d}/{len(MOMENT_PACKS)}] {pack['title']}: {len(infos)} valid candidates -> downloading up to {pack['target']}", flush=True)

        downloaded = []
        with ThreadPoolExecutor(max_workers=4) as pool:
            futs = [pool.submit(download_and_optimize, pack["id"], i, inf) for i, inf in enumerate(infos[: pack["target"] + 20], 1)]
            for fut in as_completed(futs):
                res = fut.result()
                if res:
                    downloaded.append(res)
                    if len(downloaded) >= pack["target"]:
                        for f in futs:
                            f.cancel()
                        break

        downloaded.sort(key=lambda x: x["idx"])
        downloaded = downloaded[: pack["target"]]

        # Deduplicate captions inside pack so 4 options are always distinct
        unique = []
        seen_cap = set()
        for d in downloaded:
            cl = d["caption"].lower()
            if cl in seen_cap:
                continue
            seen_cap.add(cl)
            unique.append(d)

        all_caps = [d["caption"] for d in unique]
        questions = []
        for q_idx, d in enumerate(unique):
            seed = int(hashlib.md5(f"{pack['id']}-{d['filename']}".encode()).hexdigest()[:8], 16)
            rng = random.Random(seed)
            distractors = [c for c in all_caps if c != d["caption"]]
            if len(distractors) < 3:
                continue
            wrong = rng.sample(distractors, 3)
            correct_pos = q_idx % 4
            opts = wrong[:]
            opts.insert(correct_pos, d["caption"])

            diff = "Лёгкий" if q_idx < 15 else ("Средний" if q_idx < 35 else "Сложный")
            expl = d["desc"] if len(d["desc"]) > 15 else d["caption"]
            questions.append({
                "id": f"mom-{p_idx:02d}-{q_idx+1:02d}",
                "imageSrc": d["src"],
                "imageAlt": f"Архивное фото ({pack['badge']})",
                "photoYear": d["year"],
                "photoLocation": pack["badge"],
                "prompt": pack["prompt_template"],
                "options": opts,
                "correctIndex": correct_pos,
                "difficulty": diff,
                "explanation": f"{d['caption']} ({d['year']}). {expl}",
                "sourceLabel": f"Wikimedia Commons ({d['license']})",
            })
            total_bytes += d["size_bytes"]

        total_saved += len(questions)
        final_packs.append({
            "id": pack["id"],
            "title": pack["title"],
            "subtitle": f"{len(questions)} архивных фото · {pack['badge']}",
            "description": pack["description"],
            "badge": pack["badge"],
            "coverSrc": questions[0]["imageSrc"] if questions else "",
            "timerSeconds": 30,
            "questions": questions,
        })
        print(f"  -> Saved {len(questions)} questions for '{pack['title']}' (running total: {total_saved})", flush=True)

    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump(final_packs, f, indent=2, ensure_ascii=False)

    print(
        f"\n=== DONE: {len(final_packs)} packs, {total_saved} historical moments & places photos | "
        f"Total size: {total_bytes/(1024*1024):.1f} MB -> {OUT_JSON} ===",
        flush=True,
    )


if __name__ == "__main__":
    main()
