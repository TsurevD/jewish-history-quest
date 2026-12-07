#!/usr/bin/env python3
"""
Jewish Quest Visual Studio — Multi-Museum CC0/PD Ingestion & Portrait Hi-Res Upgrade.

Adds 10 verified authentic museum artifacts, illustrations, and historical environments
directly from:
  - The Metropolitan Museum of Art (CC0 1.0)
  - Wellcome Collection (Public domain PDM)
  - Cleveland Museum of Art (CC0 1.0)
  - Art Institute of Chicago (CC0 / IIIF)
  - SMK — National Gallery of Denmark (CC0)

Also upgrades 4 low-resolution portraits (Ernestine Rose, Albert Sabin, David Sassoon,
Avi Wigderson) to verified higher-resolution Wikimedia Commons originals and rebuilds
their composite character cards.
"""
from __future__ import annotations

import hashlib
import json
import sys
from io import BytesIO
from pathlib import Path
from typing import Any

import requests
from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parent))
import fetch_and_optimize_visuals as fv
import build_character_cards as bcc

ROOT = Path(__file__).resolve().parent.parent
REGISTRY_PATH = ROOT / "data" / "visual_assets.json"
SCRATCH_SHEET = Path(r"C:\Users\tsure\.gemini\antigravity\brain\6823fcdd-9575-45a8-a59b-a7b306b9f480\scratch\museum_batch_sheet.png")

HEADERS = {
    "User-Agent": "JewishHistoryQuestVisualStudio/1.0 (educational historical game; https://jcwc-database.org)"
}

MUSEUM_ASSETS: list[dict[str, Any]] = [
    # --- The Metropolitan Museum of Art (CC0 1.0 Public Domain) ---
    {
        "asset_id": "JQV-QIZ-0003",
        "title": "Улика квиза: Латунная астролябия 1462 г. (эпоха Авраама Закуто)",
        "linked_quests": ["QUEST-02", "QUEST-04"],
        "linked_person_ids": ["JCWC-0012", "JCWC-0022"],
        "visual_category": "Quiz illustrations",
        "source_or_model": "The Metropolitan Museum of Art (Acc. 2025.347a–j)",
        "license": "CC0 1.0 Public Domain",
        "author": "European astronomical instrument workshop (1462), The Met Open Access",
        "source_url": "https://www.metmuseum.org/art/collection/search",
        "image_url": "https://images.metmuseum.org/CRDImages/cl/web-large/DP-41678-001.jpg",
        "reuse_tags": ["quiz_clue", "astronomy", "astrolabe", "met_museum", "spoiler_free"],
        "notes": "Подлинная астролябия 1462 г. из коллекции The Met Cloisters (CC0 1.0). Идеальная улика без спойлера для квеста Авраама Закуто.",
    },
    {
        "asset_id": "JQV-QIZ-0004",
        "title": "Улика квиза: Итальянская скрипка Страдивари «Gould» (Кремона, 1693)",
        "linked_quests": ["QUEST-07"],
        "linked_person_ids": ["JCWC-0027"],
        "visual_category": "Quiz illustrations",
        "source_or_model": "The Metropolitan Museum of Art (Acc. 55.86a–c)",
        "license": "CC0 1.0 Public Domain",
        "author": "Antonio Stradivari (1693), The Met Open Access",
        "source_url": "https://www.metmuseum.org/art/collection/search",
        "image_url": "https://images.metmuseum.org/CRDImages/mi/web-large/DT669.jpg",
        "reuse_tags": ["quiz_clue", "music", "violin", "met_museum", "spoiler_free"],
        "notes": "Подлинная итальянская барочная скрипка из коллекции The Met (CC0 1.0).",
    },
    {
        "asset_id": "JQV-ILL-0004",
        "title": "Иллюминированная испанская Еврейская Библия (Кастилия, 1300–1350)",
        "linked_quests": ["QUEST-02", "QUEST-03", "QUEST-04", "SHARED-ERA-AL-ANDALUS"],
        "linked_person_ids": ["JCWC-0012", "JCWC-0013", "JCWC-0022"],
        "visual_category": "Historical illustrations",
        "source_or_model": "The Metropolitan Museum of Art (Acc. 2018.59)",
        "license": "CC0 1.0 Public Domain",
        "author": "Sephardic medieval manuscript workshop (Spain, 1300–1350), The Met Open Access",
        "source_url": "https://www.metmuseum.org/art/collection/search",
        "image_url": "https://images.metmuseum.org/CRDImages/cl/web-large/DP-15507-001.jpg",
        "reuse_tags": ["manuscript", "sephardic", "al-andalus", "met_museum", "reusable"],
        "notes": "Подлинная сефардская рукопись XIV века из собрания The Met Cloisters (CC0 1.0).",
    },
    {
        "asset_id": "JQV-QIZ-0005",
        "title": "Улика квиза: Исторический лабораторный микроскоп (ок. 1750)",
        "linked_quests": ["QUEST-08", "QUEST-09", "QUEST-17", "SHARED-ERA-SCIENCE"],
        "linked_person_ids": ["JCWC-0058", "JCWC-0063", "JCWC-0089"],
        "visual_category": "Quiz illustrations",
        "source_or_model": "The Metropolitan Museum of Art (Acc. 1986.1a–d)",
        "license": "CC0 1.0 Public Domain",
        "author": "European scientific instrument maker (ca. 1750), The Met Open Access",
        "source_url": "https://www.metmuseum.org/art/collection/search",
        "image_url": "https://images.metmuseum.org/CRDImages/es/web-large/DP108688.jpg",
        "reuse_tags": ["quiz_clue", "medicine", "microscope", "met_museum", "reusable"],
        "notes": "Музейный латунный микроскоп The Met (CC0 1.0), переиспользуется для медицинских и биологических квестов.",
    },
    {
        "asset_id": "JQV-QIZ-0006",
        "title": "Улика квиза: Древнеегипетский стеклянный сосуд (ок. 1300–1080 до н. э.)",
        "linked_quests": ["QUEST-01", "SHARED-ERA-ANCIENT"],
        "linked_person_ids": ["JCWC-0006"],
        "visual_category": "Quiz illustrations",
        "source_or_model": "The Metropolitan Museum of Art (Acc. 23.6.1)",
        "license": "CC0 1.0 Public Domain",
        "author": "Ancient Egyptian artisan, The Met Open Access",
        "source_url": "https://www.metmuseum.org/art/collection/search",
        "image_url": "https://images.metmuseum.org/CRDImages/eg/web-large/23.6.1_EGDP015803.jpg",
        "reuse_tags": ["quiz_clue", "ancient", "egypt", "met_museum", "spoiler_free"],
        "notes": "Подлинный античный египетский сосуд из коллекции The Met (CC0 1.0).",
    },
    # --- Wellcome Collection (Public domain PDM) ---
    {
        "asset_id": "JQV-ILL-0005",
        "title": "Эпидемия чумы в Бомбее (1896–1897): работа санитарного комитета",
        "linked_quests": ["QUEST-08"],
        "linked_person_ids": ["JCWC-0058"],
        "visual_category": "Historical illustrations",
        "source_or_model": "Wellcome Collection (ID agqcyyw3 / b11821103)",
        "license": "Public domain (PDM)",
        "author": "Bombay Plague Committee archive (1896–1897), Wellcome Collection",
        "source_url": "https://wellcomecollection.org/works/agqcyyw3",
        "image_url": "https://iiif.wellcomecollection.org/image/b11821103_WT2879_0016.JP2/full/1000,/0/default.jpg",
        "reuse_tags": ["archive_photo", "bombay", "medicine", "wellcome"],
        "notes": "Подлинная документальная фотография эпидемии чумы в Бомбее 1896–1897 гг. из Wellcome Collection (Public Domain Mark).",
    },
    {
        "asset_id": "JQV-ILL-0006",
        "title": "Вальдемар Хавкин — архивная фотография Wellcome Collection",
        "linked_quests": ["QUEST-08"],
        "linked_person_ids": ["JCWC-0058"],
        "visual_category": "Historical illustrations",
        "source_or_model": "Wellcome Collection (ID rjtvw99x / V0026503)",
        "license": "Public domain (PDM)",
        "author": "Wellcome Collection historical archive",
        "source_url": "https://wellcomecollection.org/works/rjtvw99x",
        "image_url": "https://iiif.wellcomecollection.org/image/V0026503/full/1000,/0/default.jpg",
        "reuse_tags": ["archive_photo", "medicine", "haffkine", "wellcome"],
        "notes": "Дополнительный подлинный архивный снимок В. Хавкина из Wellcome Library (PDM).",
    },
    # --- Cleveland Museum of Art (CC0 1.0 Public Domain) ---
    {
        "asset_id": "JQV-ENV-0007",
        "title": "Площадь Сан-Марко в Венеции (ок. 1740, музейная живопись)",
        "linked_quests": ["QUEST-05", "QUEST-07", "SHARED-ERA-RENAISSANCE-ITALY"],
        "linked_person_ids": ["JCWC-0024", "JCWC-0027"],
        "visual_category": "Historical environments",
        "source_or_model": "Cleveland Museum of Art (Acc. 1962.169)",
        "license": "CC0 1.0 Public Domain",
        "author": "Cleveland Museum of Art Open Access (Venetian School, c. 1740)",
        "source_url": "https://www.clevelandart.org/art/1962.169",
        "image_url": "https://openaccess-cdn.clevelandart.org/1962.169/1962.169_web.jpg",
        "reuse_tags": ["environment", "venice", "italy", "cleveland_museum", "reusable"],
        "notes": "Исторический вид Венеции из Cleveland Museum of Art (CC0 1.0).",
    },
    # --- Art Institute of Chicago (CC0 Public Domain / IIIF) ---
    {
        "asset_id": "JQV-ENV-0008",
        "title": "Большой канал в Венеции (ок. 1760, музейная живопись)",
        "linked_quests": ["QUEST-05", "QUEST-07", "SHARED-ERA-RENAISSANCE-ITALY"],
        "linked_person_ids": ["JCWC-0024", "JCWC-0027"],
        "visual_category": "Historical environments",
        "source_or_model": "Art Institute of Chicago (ID 111074)",
        "license": "CC0 Public Domain",
        "author": "Art Institute of Chicago Open Access (c. 1760)",
        "source_url": "https://www.artic.edu/artworks/111074",
        "image_url": "https://www.artic.edu/iiif/2/f23f8a3b-66b8-9061-811c-c65dd0a32ebd/full/1000,/0/default.jpg",
        "reuse_tags": ["environment", "venice", "italy", "artic_museum", "reusable"],
        "notes": "Музейная панорама Венеции из Art Institute of Chicago (CC0 / IIIF).",
    },
    # --- SMK National Gallery of Denmark (CC0 Public Domain) ---
    {
        "asset_id": "JQV-ENV-0009",
        "title": "Ворота и гавань Амстердама XVII века (гравюра «Amsterdams byporte»)",
        "linked_quests": ["QUEST-05", "QUEST-06", "SHARED-ERA-DUTCH-GOLDEN-AGE"],
        "linked_person_ids": ["JCWC-0024", "JCWC-0026"],
        "visual_category": "Historical environments",
        "source_or_model": "SMK — National Gallery of Denmark (ID KKSgb19524)",
        "license": "CC0 Public Domain",
        "author": "SMK Open Access (17th-century Dutch print)",
        "source_url": "https://open.smk.dk/en/artwork/image/KKSgb19524",
        "smk_object": "KKSgb19524",
        "reuse_tags": ["environment", "amsterdam", "netherlands", "smk_museum", "reusable"],
        "notes": "Подлинная голландская гравюра из Национальной галереи Дании SMK (CC0).",
    },
]

PORTRAIT_UPGRADES = {
    "JQV-PRT-0014": "File:Albert Bruce Sabin in EID Journal.jpg",
    "JQV-PRT-0053": "File:David Sassoon (Published in 1884).jpg",
    "JQV-PRT-0056": "File:Ernestine Rose 7.jpg",
    "JQV-PRT-0101": "File:Avi Wigderson (2005-11-17).jpg",
}


def resolve_smk_url(obj_num: str) -> tuple[str, str]:
    r = requests.get(
        "https://api.smk.dk/api/v1/art/",
        params={"object_number": obj_num},
        headers=HEADERS,
        timeout=15,
    )
    r.raise_for_status()
    it = (r.json().get("items") or [{}])[0]
    url = it.get("image_thumbnail") or ""
    artists = ", ".join(it.get("artist") or ["SMK Open Access"])
    return url, artists


def main() -> int:
    records = json.loads(REGISTRY_PATH.read_text(encoding="utf-8"))
    by_id = {r["asset_id"]: r for r in records}
    seen_hashes = {r["sha256"] for r in records if r.get("sha256")}
    thumbs: list[tuple[str, Image.Image]] = []

    # 1. Ingest 10 multi-museum CC0/PD assets
    added = 0
    for spec in MUSEUM_ASSETS:
        aid = spec["asset_id"]
        if aid in by_id:
            print(f"SKIP existing {aid}")
            continue
        img_url = spec.get("image_url", "")
        author = spec["author"]
        if spec.get("smk_object"):
            try:
                img_url, smk_artist = resolve_smk_url(spec["smk_object"])
                if smk_artist:
                    author = smk_artist[:160]
            except Exception as exc:
                print(f"WARN SMK resolve failed for {aid}: {exc}")
                continue
        if not img_url:
            continue
        try:
            resp = requests.get(img_url, headers=HEADERS, timeout=30)
            resp.raise_for_status()
            raw = resp.content
            sha = hashlib.sha256(raw).hexdigest()
            if sha in seen_hashes:
                print(f"SKIP duplicate sha256 for {aid}")
                continue
            ctype = resp.headers.get("content-type", "").lower()
            ext = "png" if "png" in ctype else "jpg"
            res = fv.save_original_and_webp(aid, spec["visual_category"], raw, ext)
            seen_hashes.add(sha)
            rec = {
                "asset_id": aid,
                "title": spec["title"],
                "linked_quests": spec["linked_quests"],
                "linked_person_ids": spec["linked_person_ids"],
                "visual_category": spec["visual_category"],
                "source_or_model": spec["source_or_model"],
                "generation_prompt": None,
                "license": spec["license"],
                "author": author,
                "source_url": spec["source_url"],
                "is_ai_reconstruction": False,
                "verification_status": "verified_archival",
                "reuse_tags": spec["reuse_tags"],
                "readiness_status": "ready",
                "notes": spec["notes"],
                **res,
            }
            records.append(rec)
            by_id[aid] = rec
            added += 1
            im = Image.open(BytesIO(raw)).convert("RGB")
            im.thumbnail((260, 220), Image.Resampling.LANCZOS)
            thumbs.append((f"{aid} ({spec['source_or_model'].split('(')[0].strip()[:18]})", im))
            print(f"ADDED  {aid} | {spec['source_or_model'][:38]} | {res['dimensions']} | {res['file_size_bytes']//1024} KB | {spec['license']}")
        except Exception as exc:
            print(f"FAIL   {aid}: {exc}")

    # 2. Upgrade 4 low-res portraits to verified hi-res Wikimedia Commons originals
    upgraded_prts: set[str] = set()
    for aid, commons_file in PORTRAIT_UPGRADES.items():
        rec = by_id.get(aid)
        if not rec:
            continue
        info = fv.fetch_commons_file_info(commons_file)
        if not info or not info.get("download_url"):
            print(f"SKIP upgrade {aid}: no free info for {commons_file}")
            continue
        try:
            resp = requests.get(info["download_url"], headers=HEADERS, timeout=30)
            resp.raise_for_status()
            raw = resp.content
            sha = hashlib.sha256(raw).hexdigest()
            if sha in seen_hashes and sha != rec.get("sha256"):
                print(f"SKIP upgrade {aid}: duplicate hash")
                continue
            ext = "png" if "png" in info.get("mime", "").lower() else "jpg"
            existing_cutouts = [d for d in rec.get("derived_versions", []) if d["variant"] == "cutout_rgba"]
            old_dims = rec["dimensions"]
            res = fv.save_original_and_webp(aid, "Historical portraits", raw, ext)
            # Clear stale old cutout for JQV-PRT-0014 so card uses the crisp new photo
            if existing_cutouts:
                for c in existing_cutouts:
                    cp = ROOT / c["file_path"]
                    if cp.exists():
                        cp.unlink()
            rec.update(res)
            rec["source_or_model"] = f"Wikimedia Commons ({info['title']})"
            rec["license"] = info["license"]
            rec["author"] = info["author"]
            rec["source_url"] = info["description_url"] or info["full_url"]
            rec["notes"] = f"Апгрейд разрешения портрета с {old_dims} до {res['dimensions']} (проверенная свободная лицензия)."
            seen_hashes.add(sha)
            upgraded_prts.add(aid)
            im = Image.open(BytesIO(raw)).convert("RGB")
            im.thumbnail((260, 220), Image.Resampling.LANCZOS)
            thumbs.append((f"{aid} UP {res['dimensions']}", im))
            print(f"UPGRAD {aid} | {old_dims} -> {res['dimensions']} | {info['title']} | {info['license']}")
        except Exception as exc:
            print(f"FAIL upgrade {aid}: {exc}")

    # 3. Rebuild composite character cards ONLY for the 4 upgraded portraits
    if upgraded_prts:
        persons = {p["id"]: p for p in json.loads((ROOT / "data/batch_01.json").read_text(encoding="utf-8"))}
        for rec in records:
            if rec["visual_category"] != "Character cards":
                continue
            match_prt = next((t for t in rec.get("reuse_tags", []) if t in upgraded_prts), None)
            if not match_prt:
                continue
            prt = by_id[match_prt]
            cid = rec["asset_id"]
            p = persons[prt["linked_person_ids"][0]]
            meta = {
                "display_name": p["full_name"],
                "lifespan": bcc.short_lifespan(p),
                "region": bcc.short_region(p["country_region"]),
                "era": p["era"],
                "category": p["primary_category"],
                "tagline": bcc.clean_tagline(p["main_achievement"]),
                "rarity": bcc.pick_rarity(p),
                "code": p["id"],
            }
            card_img = bcc.render_card(prt, meta)
            buf = BytesIO()
            card_img.save(buf, format="PNG", optimize=True)
            raw_png = buf.getvalue()
            orig_rel = f"assets/originals/character_cards/{cid}_orig.png"
            (ROOT / orig_rel).write_bytes(raw_png)
            derived = []
            primary_size = 0
            for variant, tw, th, q in (("thumb_256w", 256, 358, 80), ("mobile_480w", 480, 672, 84), ("card_600x840", 600, 840, 86)):
                im_v = card_img if (tw == 600 and th == 840) else card_img.resize((tw, th), Image.Resampling.LANCZOS)
                out_rel = f"assets/derived/webp/character_cards/{cid}_{variant}.webp"
                im_v.save(ROOT / out_rel, format="WEBP", quality=q, method=6)
                sz = (ROOT / out_rel).stat().st_size
                derived.append({"variant": variant, "file_path": out_rel, "dimensions": f"{tw}x{th}", "format": "webp", "file_size_bytes": sz})
                if variant == "card_600x840":
                    primary_size = sz
            rec["source_or_model"] = f"Composite Pillow Renderer — {prt['asset_id']} ({prt['source_or_model']})"
            rec["license"] = f"CC / Public domain composite — portrait: {prt['license']}; frame: MIT"
            rec["author"] = f"Jewish Quest Visual Studio; portrait: {prt['author'][:100]}"
            rec["source_url"] = prt.get("source_url")
            rec["sha256"] = hashlib.sha256(raw_png).hexdigest()
            rec["derived_versions"] = derived
            rec["file_size_bytes"] = primary_size
            print(f"REBLT  {cid} ({meta['display_name']}) -> {primary_size/1024:.1f} KB WebP")

    REGISTRY_PATH.write_text(json.dumps(records, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # 4. Build visual QA contact sheet
    if thumbs:
        cols = 5
        rows = (len(thumbs) + cols - 1) // cols
        cw, ch = 276, 256
        sheet = Image.new("RGB", (cols * cw, rows * ch), (18, 22, 30))
        sd = ImageDraw.Draw(sheet)
        for i, (label, th) in enumerate(thumbs):
            c, r = i % cols, i // cols
            x0, y0 = c * cw + 8, r * ch + 26
            ox = (260 - th.width) // 2
            oy = (220 - th.height) // 2
            sheet.paste(th, (x0 + ox, y0 + oy))
            sd.text((c * cw + 8, r * ch + 7), label[:34], fill=(235, 210, 140))
        SCRATCH_SHEET.parent.mkdir(parents=True, exist_ok=True)
        sheet.save(SCRATCH_SHEET, format="PNG")
        print(f"Saved contact sheet: {SCRATCH_SHEET}")

    print(f"\nDone: added {added} museum assets, upgraded {len(upgraded_prts)} portraits. Total registry: {len(records)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
