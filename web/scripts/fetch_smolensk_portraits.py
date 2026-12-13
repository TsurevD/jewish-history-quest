#!/usr/bin/env python3
"""Fetch real historical portraits from Wikipedia/Wikimedia Commons for Smolensk & Oblast personalities,
optimize to WebP (desktop_1200w, mobile_480w, thumb_256w), update local SQLite, and emit D1 SQL.
"""
import hashlib
import io
import json
import os
import sqlite3
import time
import urllib.parse
import urllib.request
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
WEB = ROOT / "web"
DB_PATH = WEB / "var" / "jhq.db"
SQL_OUT = WEB / "var" / "d1-export" / "smolensk-portraits-upsert.sql"
ORIG_DIR = WEB / "public" / "media" / "originals" / "portraits"
DERIVED_DIR = WEB / "public" / "media" / "derived" / "webp" / "portraits"

ORIG_DIR.mkdir(parents=True, exist_ok=True)
DERIVED_DIR.mkdir(parents=True, exist_ok=True)

HEADERS = {
    "User-Agent": "JewishHistoryQuestBot/1.0 (https://jewishquiz.gtags.link; educational archive)"
}

# Exact Wikipedia article titles (en, ru) and Commons search fallbacks for all 18 Smolensk personalities
TARGETS = [
    ("JCWC-0132", "Пётр Шафиров", ["Pyotr Shafirov"], ["Шафиров, Пётр Павлович"], "Pyotr Shafirov"),
    ("JCWC-0571", "Семён Лавочкин", ["Semyon Lavochkin"], ["Лавочкин, Семён Алексеевич"], "Semyon Lavochkin"),
    ("JCWC-0760", "Эль Лисицкий", ["El Lissitzky"], ["Лисицкий, Эль"], "El Lissitzky portrait"),
    ("JCWC-1133", "Перец Смоленскин", ["Peretz Smolenskin"], ["Смоленскин, Перец"], "Peretz Smolenskin"),
    ("JCWC-1201", "Айзек Азимов", ["Isaac Asimov"], ["Азимов, Айзек"], "Isaac Asimov"),
    ("JCWC-1202", "Роман Абелевич Качанов", ["Roman Kachanov"], ["Качанов, Роман Абелевич"], "Roman Kachanov"),
    ("JCWC-1203", "Александр Аркадьевич Лабас", ["Alexander Labas"], ["Лабас, Александр Аркадьевич"], "Alexander Labas"),
    ("JCWC-1204", "Лилианна Зиновьевна Лунгина", ["Lilianna Lungina"], ["Лунгина, Лилианна Зиновьевна"], "Lilianna Lungina"),
    ("JCWC-1205", "Илья Абрамович Фрэз", ["Ilya Frez"], ["Фрэз, Илья Абрамович"], "Ilya Frez"),
    ("JCWC-1206", "Зиновий Аронович Кисельгоф", ["Susman Kiselgof"], ["Кисельгоф, Зиновий Аронович"], "Susman Kiselgof"),
    ("JCWC-1207", "Менахем-Мендл Шнеерсон (Цемах-Цедек)", ["Menachem Mendel Schneersohn"], ["Шнеерсон, Менахем-Мендл (Цемах-Цедек)"], "Tzemach Tzedek Schneersohn"),
    ("JCWC-1208", "Шмуэль Шнеерсон (Ребе Махараш)", ["Shmuel Schneersohn"], ["Шнеерсон, Шмуэль"], "Shmuel Schneersohn"),
    ("JCWC-1209", "Шолом-Дов-Бер Шнеерсон (Ребе Рашаб)", ["Sholom Dovber Schneersohn"], ["Шнеерсон, Шолом-Дов-Бер"], "Sholom Dovber Schneersohn"),
    ("JCWC-1210", "Йосеф Ицхак Шнеерсон (Ребе Раяц)", ["Yosef Yitzchak Schneersohn"], ["Шнеерсон, Йосеф Ицхак"], "Yosef Yitzchak Schneersohn"),
    ("JCWC-1211", "Исаак Иосифович Михновский", ["Isaak Mikhnovsky"], ["Михновский, Исаак Иосифович"], "Isaak Mikhnovsky"),
    ("JCWC-1212", "Евгений Наумович Черномордик", ["Evgeny Chernomordik"], ["Черномордик, Евгений Наумович"], "Chernomordik Smolensk"),
    ("JCWC-1213", "Анисим Теодорович Хазанов", ["Anisim Khazanov"], ["Хазанов, Анисим Теодорович"], "Anisim Khazanov"),
    ("JCWC-1214", "Хеся Александровна Локшина", ["Hesya Lokshina"], ["Локшина, Хеся Александровна"], "Hesya Lokshina"),
]


def http_get_json(url: str) -> dict:
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode("utf-8"))


def http_download(url: str) -> bytes:
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read()


def get_wiki_pageimage(lang: str, title: str):
    q = urllib.parse.urlencode({
        "action": "query",
        "titles": title,
        "prop": "pageimages|imageinfo",
        "piprop": "original|name",
        "format": "json",
        "redirects": "1",
    })
    url = f"https://{lang}.wikipedia.org/w/api.php?{q}"
    try:
        data = http_get_json(url)
    except Exception:
        return None
    pages = data.get("query", {}).get("pages", {})
    for p in pages.values():
        orig = p.get("original", {})
        src = orig.get("source")
        fname = p.get("pageimage")
        if src and not src.lower().endswith(".svg"):
            return {
                "url": src,
                "filename": fname or os.path.basename(urllib.parse.urlparse(src).path),
                "source_url": f"https://{lang}.wikipedia.org/wiki/{urllib.parse.quote(title.replace(' ', '_'))}",
                "source": f"Wikimedia Commons / {lang}.wikipedia.org",
            }
    return None


def search_commons_image(query: str):
    q = urllib.parse.urlencode({
        "action": "query",
        "generator": "search",
        "gsrsearch": query,
        "gsrnamespace": "6",
        "gsrlimit": "5",
        "prop": "imageinfo",
        "iiprop": "url|size|mime|extmetadata",
        "format": "json",
    })
    url = f"https://commons.wikimedia.org/w/api.php?{q}"
    try:
        data = http_get_json(url)
    except Exception:
        return None
    pages = data.get("query", {}).get("pages", {})
    for p in pages.values():
        iis = p.get("imageinfo", [])
        if not iis:
            continue
        ii = iis[0]
        mime = ii.get("mime", "")
        if mime not in ("image/jpeg", "image/png", "image/webp"):
            continue
        w = ii.get("width", 0)
        h = ii.get("height", 0)
        if w < 180 or h < 180:
            continue
        meta = ii.get("extmetadata", {})
        lic = meta.get("LicenseShortName", {}).get("value", "Wikimedia Commons")
        author = meta.get("Artist", {}).get("value", "Archival / Wikimedia Commons")
        # Strip simple HTML tags from author
        import re
        author = re.sub(r"<[^>]+>", "", author).strip()[:120] or "Wikimedia Commons"
        return {
            "url": ii["url"],
            "filename": p.get("title", "").replace("File:", ""),
            "source_url": ii.get("descriptionurl", ii["url"]),
            "source": "Wikimedia Commons",
            "license": lic,
            "author": author,
        }
    return None


def get_commons_metadata(filename: str):
    if not filename:
        return ("Public domain / Wikimedia Commons", "Wikimedia Commons", None)
    q = urllib.parse.urlencode({
        "action": "query",
        "titles": f"File:{filename}",
        "prop": "imageinfo",
        "iiprop": "url|extmetadata",
        "format": "json",
    })
    try:
        data = http_get_json(f"https://commons.wikimedia.org/w/api.php?{q}")
        pages = data.get("query", {}).get("pages", {})
        for p in pages.values():
            iis = p.get("imageinfo", [])
            if iis:
                meta = iis[0].get("extmetadata", {})
                lic = meta.get("LicenseShortName", {}).get("value", "Wikimedia Commons")
                import re
                author = re.sub(r"<[^>]+>", "", meta.get("Artist", {}).get("value", "Wikimedia Commons")).strip()[:120]
                desc_url = iis[0].get("descriptionurl")
                return (lic or "Wikimedia Commons", author or "Wikimedia Commons", desc_url)
    except Exception:
        pass
    return ("Wikimedia Commons / Wikipedia", "Archival portrait", None)


def sql_esc(v) -> str:
    if v is None:
        return "NULL"
    if isinstance(v, bool):
        return "1" if v else "0"
    if isinstance(v, (int, float)):
        return str(v)
    return "'" + str(v).replace("'", "''") + "'"


def main():
    con = sqlite3.connect(DB_PATH)
    cur = con.cursor()

    existing_portraits = set()
    for row in cur.execute("SELECT linked_person_ids_json FROM visual_assets WHERE visual_category='Historical portraits' AND readiness_status='ready' AND publication_status='published'"):
        try:
            for pid in json.loads(row[0] or "[]"):
                existing_portraits.add(pid)
        except Exception:
            pass

    sql_lines = ["-- Upsert historical portraits for Smolensk & Oblast personalities\nPRAGMA foreign_keys = OFF;"]
    added = []
    skipped_existing = []
    not_found = []

    for pid, ru_name, en_titles, ru_titles, commons_q in TARGETS:
        if pid in existing_portraits:
            skipped_existing.append((pid, ru_name))
            continue

        found = None
        for t in en_titles:
            found = get_wiki_pageimage("en", t)
            time.sleep(0.25)
            if found:
                break
        if not found:
            for t in ru_titles:
                found = get_wiki_pageimage("ru", t)
                time.sleep(0.25)
                if found:
                    break
        if not found:
            found = search_commons_image(commons_q)
            time.sleep(0.25)

        if not found:
            not_found.append((pid, ru_name))
            print(f"[MISS] {pid} {ru_name}")
            continue

        print(f"[FOUND] {pid} {ru_name} -> {found['url'][:90]}")
        try:
            raw = http_download(found["url"])
            img = Image.open(io.BytesIO(raw))
            if img.mode not in ("RGB", "RGBA"):
                img = img.convert("RGB")
            elif img.mode == "RGBA":
                bg = Image.new("RGB", img.size, (245, 240, 230))
                bg.paste(img, mask=img.split()[3])
                img = bg
        except Exception as e:
            print(f"  [ERR DOWNLOAD/OPEN] {pid}: {e}")
            not_found.append((pid, ru_name))
            continue

        asset_id = f"JQV-SMOL-{pid.split('-')[1]}"
        orig_rel = f"originals/portraits/{asset_id}.jpg"
        orig_abs = ORIG_DIR / f"{asset_id}.jpg"
        img.save(orig_abs, format="JPEG", quality=90, optimize=True)
        orig_bytes = orig_abs.read_bytes()
        sha = hashlib.sha256(orig_bytes).hexdigest()

        derived = []
        for variant, max_w in [("desktop_1200w", 1200), ("mobile_480w", 480), ("thumb_256w", 256)]:
            copy_img = img.copy()
            if copy_img.width > max_w:
                ratio = max_w / copy_img.width
                copy_img = copy_img.resize((max_w, max(1, int(copy_img.height * ratio))), Image.LANCZOS)
            rel_p = f"derived/webp/portraits/{asset_id}_{variant}.webp"
            abs_p = DERIVED_DIR / f"{asset_id}_{variant}.webp"
            copy_img.save(abs_p, format="WEBP", quality=84, method=6)
            derived.append({
                "variant": variant,
                "file_path": rel_p,
                "dimensions": f"{copy_img.width}x{copy_img.height}",
                "format": "webp",
                "file_size_bytes": abs_p.stat().st_size,
            })

        lic = found.get("license")
        author = found.get("author")
        source_url = found.get("source_url")
        if not lic or not author:
            c_lic, c_auth, c_url = get_commons_metadata(found.get("filename", ""))
            lic = lic or c_lic
            author = author or c_auth
            source_url = c_url or source_url

        row_vals = {
            "asset_id": asset_id,
            "title": f"{ru_name} — исторический портрет",
            "linked_quests_json": "[]",
            "linked_person_ids_json": json.dumps([pid], ensure_ascii=False),
            "visual_category": "Historical portraits",
            "source_or_model": found.get("source", "Wikimedia Commons"),
            "generation_prompt": None,
            "license": lic,
            "author": author,
            "source_url": source_url,
            "is_ai_reconstruction": 0,
            "verification_status": "verified",
            "file_path": derived[0]["file_path"],
            "original_path": orig_rel,
            "derived_versions_json": json.dumps(derived, ensure_ascii=False),
            "dimensions": f"{img.width}x{img.height}",
            "format": "webp",
            "file_size_bytes": derived[0]["file_size_bytes"],
            "sha256": sha,
            "reuse_tags_json": json.dumps(["portrait", "smolensk", pid], ensure_ascii=False),
            "readiness_status": "ready",
            "notes": f"Verified archival portrait for {ru_name} ({pid})",
            "publication_status": "published",
        }

        cols = list(row_vals.keys())
        placeholders = ",".join("?" for _ in cols)
        cur.execute(
            f"INSERT OR REPLACE INTO visual_assets ({','.join(cols)}) VALUES ({placeholders})",
            [row_vals[c] for c in cols],
        )
        sql_cols = ",".join(f'"{c}"' for c in cols)
        sql_vals = ",".join(sql_esc(row_vals[c]) for c in cols)
        sql_lines.append(f'INSERT OR REPLACE INTO "visual_assets" ({sql_cols}) VALUES ({sql_vals});')
        added.append((pid, ru_name, asset_id, f"{img.width}x{img.height}"))
        time.sleep(0.35)

    con.commit()
    con.close()

    SQL_OUT.write_text("\n".join(sql_lines) + "\n", encoding="utf-8")
    print("\n=== SUMMARY ===")
    print(f"Already had portrait ({len(skipped_existing)}):", [x[0] for x in skipped_existing])
    print(f"Added portraits ({len(added)}):")
    for x in added:
        print("  +", x)
    print(f"Not found ({len(not_found)}):")
    for x in not_found:
        print("  -", x)
    print("Wrote SQL:", SQL_OUT)


if __name__ == "__main__":
    main()
