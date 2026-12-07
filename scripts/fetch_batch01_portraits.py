#!/usr/bin/env python3
"""
Jewish Quest Visual Studio — Full batch_01 Archival Portrait Fetcher (remaining 81 persons).

Strictly matches Wikipedia pageimages (English + Russian fallback) verified against
Wikimedia Commons extmetadata free licenses (PD / CC0 / CC BY / CC BY-SA / USGov).
- NEVER runs loose unverified keyword search that risks wrong-person collisions.
- Deduplicates by SHA-256 hash against the entire registry.
- Saves originals in assets/originals/portraits/ and mobile WebP (256w / 480w / 768w).
- Logs pre-photography gaps as planned_colab_generation (is_ai_reconstruction=True).
- Logs photography-era (XIX–XXI c.) gaps as planned_archival (NEVER fakes a modern photo).
"""
from __future__ import annotations

import hashlib
import json
import sys
import time
from pathlib import Path
from typing import Any

import requests

sys.path.insert(0, str(Path(__file__).resolve().parent))
import fetch_and_optimize_visuals as fv

ROOT = Path(__file__).resolve().parent.parent
BATCH_PATH = ROOT / "data" / "batch_01.json"
REGISTRY_PATH = ROOT / "data" / "visual_assets.json"

PRE_PHOTO_ERAS = {"Древний мир", "Средние века", "Раннее Новое время"}

SKIP_FILENAME_TOKENS = (
    "flag_of",
    "coat_of_arms",
    "logo",
    "signature",
    "autograph",
    "map",
    "plaque",
    "grave",
    "tomb",
    "могила",
    "кладбище",
    "catacomb",
    "cemetery",
    "commons-logo",
    "question_book",
    "wikisource",
    "icon",
    "symbol",
    "star_of_david",
    "stub",
    "diagram",
)


def is_likely_portrait_file(file_title: str) -> bool:
    low = file_title.lower().replace(" ", "_")
    if not any(low.endswith(ext) for ext in (".jpg", ".jpeg", ".png", ".tif", ".tiff", ".webp")):
        return False
    return not any(tok in low for tok in SKIP_FILENAME_TOKENS)


def get_wikipedia_pageimage(lang: str, titles: list[str]) -> str | None:
    clean = [t.strip() for t in titles if t and len(t.strip()) >= 3]
    if not clean:
        return None
    for title in clean:
        try:
            r = requests.get(
                f"https://{lang}.wikipedia.org/w/api.php",
                params={
                    "action": "query",
                    "titles": title,
                    "redirects": 1,
                    "prop": "pageimages",
                    "piprop": "name",
                    "format": "json",
                },
                headers=fv.HEADERS,
                timeout=15,
            )
            r.raise_for_status()
            pages = r.json().get("query", {}).get("pages", {})
            for page in pages.values():
                if "missing" in page:
                    continue
                img_name = page.get("pageimage")
                if img_name and is_likely_portrait_file(img_name):
                    return img_name
        except Exception:
            pass
        time.sleep(0.08)
    return None


def get_wikidata_p18(en_title: str) -> str | None:
    """Fallback to exact enwiki -> Wikidata P18 (image) property when pageimages omits it."""
    try:
        r = requests.get(
            "https://en.wikipedia.org/w/api.php",
            params={
                "action": "query",
                "titles": en_title,
                "redirects": 1,
                "prop": "pageprops",
                "ppprop": "wikibase_item",
                "format": "json",
            },
            headers=fv.HEADERS,
            timeout=15,
        )
        r.raise_for_status()
        pages = r.json().get("query", {}).get("pages", {})
        qid = None
        for page in pages.values():
            qid = page.get("pageprops", {}).get("wikibase_item")
            if qid:
                break
        if not qid:
            return None
        wd = requests.get(
            "https://www.wikidata.org/w/api.php",
            params={
                "action": "wbgetclaims",
                "entity": qid,
                "property": "P18",
                "format": "json",
            },
            headers=fv.HEADERS,
            timeout=15,
        )
        wd.raise_for_status()
        claims = wd.json().get("claims", {}).get("P18", [])
        for cl in claims:
            val = cl.get("mainsnak", {}).get("datavalue", {}).get("value")
            if isinstance(val, str) and is_likely_portrait_file(val):
                return val
    except Exception:
        pass
    return None


def make_historical_ai_prompt(p: dict[str, Any]) -> str:
    en_name = next((a for a in p.get("alternative_names", []) if a.isascii()), p["full_name"])
    era_style = {
        "Древний мир": "classical antiquity fresco and museum woodcut engraving style",
        "Средние века": "medieval illuminated manuscript and classical museum oil illustration style",
        "Раннее Новое время": "Renaissance / Dutch Golden Age museum oil painting bust portrait style",
    }.get(p["era"], "classical museum historical illustration style")
    return (
        f"Single centered bust portrait historical reconstruction of {en_name} "
        f"({p['birth_year']}–{p['death_year']}), one dignified figure, {era_style}, "
        f"historically inspired period attire, warm scholarly lighting, NOT a photograph"
    )


def main() -> int:
    persons = json.loads(BATCH_PATH.read_text(encoding="utf-8"))
    records = json.loads(REGISTRY_PATH.read_text(encoding="utf-8"))

    covered_pids: set[str] = set()
    seen_hashes: set[str] = set()
    max_prt_num = 0
    for r in records:
        if r.get("sha256"):
            seen_hashes.add(r["sha256"])
        if r["visual_category"] == "Historical portraits":
            num = int(r["asset_id"].split("-")[-1])
            if num > max_prt_num:
                max_prt_num = num
            for pid in r.get("linked_person_ids", []):
                covered_pids.add(pid)

    remaining = [p for p in persons if p["id"] not in covered_pids]
    print(f"Starting portrait expansion: {len(remaining)} remaining persons (next ID: JQV-PRT-{max_prt_num + 1:04d})")

    stats = {"ready": 0, "planned_colab_generation": 0, "planned_archival": 0}
    next_num = max_prt_num + 1

    for idx, p in enumerate(remaining, 1):
        aid = f"JQV-PRT-{next_num:04d}"
        next_num += 1
        pid = p["id"]
        name_ru = p["full_name"]
        alts = p.get("alternative_names", [])
        en_titles = [a for a in alts if any("a" <= c.lower() <= "z" for c in a)]
        ru_titles = [name_ru] + [a for a in alts if any("а" <= c.lower() <= "я" for c in a)]

        fname = get_wikipedia_pageimage("en", en_titles[:3])
        if not fname:
            fname = get_wikipedia_pageimage("ru", ru_titles[:2])
        if not fname and en_titles:
            fname = get_wikidata_p18(en_titles[0])

        info = None
        if fname:
            try:
                info = fv.fetch_commons_file_info(fname)
            except Exception:
                info = None

        downloaded = False
        if info and info.get("download_url"):
            try:
                resp = requests.get(info["download_url"], headers=fv.HEADERS, timeout=25)
                resp.raise_for_status()
                raw = resp.content
                sha = hashlib.sha256(raw).hexdigest()
                if sha not in seen_hashes and len(raw) >= 1500:
                    mime = info.get("mime", "").lower()
                    ext = "png" if "png" in mime else "jpg"
                    res = fv.save_original_and_webp(aid, "Historical portraits", raw, ext)
                    seen_hashes.add(sha)
                    records.append(
                        {
                            "asset_id": aid,
                            "title": f"{name_ru} — архивный портрет ({pid})",
                            "linked_quests": ["SHARED-BATCH-01"],
                            "linked_person_ids": [pid],
                            "visual_category": "Historical portraits",
                            "source_or_model": f"Wikimedia Commons ({info['title']})",
                            "generation_prompt": None,
                            "license": info["license"],
                            "author": info["author"],
                            "source_url": info["description_url"] or info["full_url"],
                            "is_ai_reconstruction": False,
                            "verification_status": "verified_archival",
                            "reuse_tags": ["portrait", "batch_01", p["era"].lower().replace(" ", "_")],
                            "readiness_status": "ready",
                            "notes": "Автоматически сопоставлено по точной статье Wikipedia/Wikidata P18; проверена свободная лицензия Wikimedia Commons.",
                            **res,
                        }
                    )
                    stats["ready"] += 1
                    downloaded = True
                    print(f"[{idx:02d}/{len(remaining)}] OK   {aid} {pid} {name_ru} -> {info['title']} ({res['dimensions']}, {info['license']})")
                elif sha in seen_hashes:
                    print(f"[{idx:02d}/{len(remaining)}] DUP  {aid} {pid} {name_ru} skipped duplicate image")
            except Exception as exc:
                print(f"[{idx:02d}/{len(remaining)}] ERR  {aid} {pid} {name_ru}: {exc}")

        if not downloaded:
            if p["era"] in PRE_PHOTO_ERAS:
                records.append(
                    {
                        "asset_id": aid,
                        "title": f"{name_ru} — художественная историческая реконструкция ({pid})",
                        "linked_quests": ["SHARED-BATCH-01"],
                        "linked_person_ids": [pid],
                        "visual_category": "Historical portraits",
                        "source_or_model": "Google Colab — stabilityai/sd-turbo (planned)",
                        "generation_prompt": make_historical_ai_prompt(p),
                        "license": "AI-generated — project-owned (artistic historical reconstruction)",
                        "author": "Jewish Quest Visual Studio (Colab AI Pipeline)",
                        "source_url": None,
                        "is_ai_reconstruction": True,
                        "verification_status": "needs_generation",
                        "file_path": f"assets/derived/webp/portraits/{aid}_tablet_768w.webp",
                        "original_path": None,
                        "derived_versions": [],
                        "dimensions": "TBD",
                        "format": "TBD",
                        "file_size_bytes": None,
                        "sha256": None,
                        "reuse_tags": ["portrait", "batch_01", "needs_colab_ai"],
                        "readiness_status": "planned_colab_generation",
                        "notes": f"До-фотографическая эпоха ({p['era']}), свободное изображение на Wikimedia Commons не найдено. Запланирована маркированная AI-реконструкция.",
                    }
                )
                stats["planned_colab_generation"] += 1
                print(f"[{idx:02d}/{len(remaining)}] AI-Q {aid} {pid} {name_ru} ({p['era']})")
            else:
                records.append(
                    {
                        "asset_id": aid,
                        "title": f"{name_ru} — архивный портрет ({pid})",
                        "linked_quests": ["SHARED-BATCH-01"],
                        "linked_person_ids": [pid],
                        "visual_category": "Historical portraits",
                        "source_or_model": "Pending Archive Lookup (Europeana / National Archives / Museum)",
                        "generation_prompt": None,
                        "license": "Pending archival verification (Public domain / CC required)",
                        "author": "Pending archival verification",
                        "source_url": None,
                        "is_ai_reconstruction": False,
                        "verification_status": "pending_license_check",
                        "file_path": f"assets/derived/webp/portraits/{aid}_tablet_768w.webp",
                        "original_path": None,
                        "derived_versions": [],
                        "dimensions": "TBD",
                        "format": "TBD",
                        "file_size_bytes": None,
                        "sha256": None,
                        "reuse_tags": ["portrait", "batch_01", "needs_archive"],
                        "readiness_status": "planned_archival",
                        "notes": f"Эпоха фотографии ({p['era']}); свободный файл на Wikimedia Commons отсутствует (возможно fair use). Запрещено подменять AI-фото.",
                    }
                )
                stats["planned_archival"] += 1
                print(f"[{idx:02d}/{len(remaining)}] ARC  {aid} {pid} {name_ru} ({p['era']})")

        # Periodic checkpoint every 20 items
        if idx % 20 == 0:
            REGISTRY_PATH.write_text(json.dumps(records, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        time.sleep(0.15)

    REGISTRY_PATH.write_text(json.dumps(records, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"\nExpansion complete: {stats}. Total records in registry: {len(records)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
