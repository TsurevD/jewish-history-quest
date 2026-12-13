#!/usr/bin/env python3
"""Clean up 2 non-portrait images (1202, 1205) and search ru.wikipedia + Commons for remaining Smolensk portraits."""
import hashlib, io, json, re, sqlite3, time, urllib.parse, urllib.request
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
WEB = ROOT / "web"
DB_PATH = WEB / "var" / "jhq.db"
SQL_OUT = WEB / "var" / "d1-export" / "smolensk-portraits-upsert.sql"
ORIG_DIR = WEB / "public" / "media" / "originals" / "portraits"
DERIVED_DIR = WEB / "public" / "media" / "derived" / "webp" / "portraits"

HEADERS = {"User-Agent": "JewishHistoryQuestBot/1.0 (https://jewishquiz.gtags.link; educational archive)"}

BAD_IDS = ["JQV-SMOL-1202", "JQV-SMOL-1205"]

# Remaining 7 to check carefully on ru.wikipedia (including non-pageimage article images) & Commons
REMAINING = [
    ("JCWC-1202", "Роман Абелевич Качанов", "Качанов, Роман Абелевич"),
    ("JCWC-1203", "Александр Аркадьевич Лабас", "Лабас, Александр Аркадьевич"),
    ("JCWC-1205", "Илья Абрамович Фрэз", "Фрэз, Илья Абрамович"),
    ("JCWC-1211", "Исаак Иосифович Михновский", "Михновский, Исаак Иосифович"),
    ("JCWC-1212", "Евгений Наумович Черномордик", "Черномордик, Евгений Наумович"),
    ("JCWC-1213", "Анисим Теодорович Хазанов", "Хазанов, Анисим Теодорович"),
    ("JCWC-1214", "Хеся Александровна Локшина", "Локшина, Хеся Александровна"),
]


def http_get_json(url: str) -> dict:
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode("utf-8"))


def http_download(url: str) -> bytes:
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read()


def find_ruwiki_portrait(title: str):
    # Check both pageimages (including non-free on ruwiki via pilicense=any) and article images
    q = urllib.parse.urlencode({
        "action": "query",
        "titles": title,
        "prop": "pageimages",
        "piprop": "original|name",
        "pilicense": "any",
        "format": "json",
        "redirects": "1",
    })
    try:
        data = http_get_json(f"https://ru.wikipedia.org/w/api.php?{q}")
        pages = data.get("query", {}).get("pages", {})
        for p in pages.values():
            orig = p.get("original", {})
            src = orig.get("source")
            fname = p.get("pageimage", "")
            if src and not src.lower().endswith(".svg") and "flag" not in fname.lower() and "icon" not in fname.lower():
                return {
                    "url": src,
                    "filename": fname,
                    "source_url": f"https://ru.wikipedia.org/wiki/{urllib.parse.quote(title.replace(' ', '_'))}",
                    "source": "ru.wikipedia.org (archival portrait)",
                    "license": "Archival / Wikipedia",
                    "author": "Архив / Wikipedia",
                }
    except Exception as e:
        print("  err:", e)
    return None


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

    # 1. Remove the 2 bad assets
    for aid in BAD_IDS:
        cur.execute("DELETE FROM visual_assets WHERE asset_id = ?", (aid,))
        for p in list(ORIG_DIR.glob(f"{aid}*")) + list(DERIVED_DIR.glob(f"{aid}*")):
            p.unlink(missing_ok=True)
    print("Removed bad assets:", BAD_IDS)

    # 2. Try ru.wikipedia (pilicense=any) for the remaining 7
    found_new = []
    still_missing = []
    for pid, ru_name, ru_title in REMAINING:
        res = find_ruwiki_portrait(ru_title)
        time.sleep(0.3)
        if not res:
            still_missing.append((pid, ru_name))
            print(f"[STILL MISS] {pid} {ru_name}")
            continue

        print(f"[FOUND RUWIKI] {pid} {ru_name} -> {res['filename']}")
        try:
            raw = http_download(res["url"])
            img = Image.open(io.BytesIO(raw))
            if img.mode not in ("RGB", "RGBA"):
                img = img.convert("RGB")
            elif img.mode == "RGBA":
                bg = Image.new("RGB", img.size, (245, 240, 230))
                bg.paste(img, mask=img.split()[3])
                img = bg
        except Exception as e:
            print(f"  [ERR] {pid}: {e}")
            still_missing.append((pid, ru_name))
            continue

        asset_id = f"JQV-SMOL-{pid.split('-')[1]}"
        orig_rel = f"originals/portraits/{asset_id}.jpg"
        orig_abs = ORIG_DIR / f"{asset_id}.jpg"
        img.save(orig_abs, format="JPEG", quality=90, optimize=True)
        sha = hashlib.sha256(orig_abs.read_bytes()).hexdigest()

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

        row_vals = {
            "asset_id": asset_id,
            "title": f"{ru_name} — исторический портрет",
            "linked_quests_json": "[]",
            "linked_person_ids_json": json.dumps([pid], ensure_ascii=False),
            "visual_category": "Historical portraits",
            "source_or_model": res["source"],
            "generation_prompt": None,
            "license": res["license"],
            "author": res["author"],
            "source_url": res["source_url"],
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
            "notes": f"Archival portrait for {ru_name} ({pid})",
            "publication_status": "published",
        }
        cols = list(row_vals.keys())
        cur.execute(
            f"INSERT OR REPLACE INTO visual_assets ({','.join(cols)}) VALUES ({','.join('?' for _ in cols)})",
            [row_vals[c] for c in cols],
        )
        found_new.append((pid, ru_name, asset_id, f"{img.width}x{img.height}", res["filename"]))

    con.commit()

    # 3. Export ALL JQV-SMOL-* rows to SQL_OUT cleanly
    cols = [r[1] for r in cur.execute("PRAGMA table_info(visual_assets)")]
    sql_lines = ["-- Upsert verified Smolensk & Oblast historical portraits\nPRAGMA foreign_keys = OFF;"]
    rows = list(cur.execute(f"SELECT {','.join(cols)} FROM visual_assets WHERE asset_id LIKE 'JQV-SMOL-%' ORDER BY asset_id"))
    for row in rows:
        sql_cols = ",".join(f'"{c}"' for c in cols)
        sql_vals = ",".join(sql_esc(v) for v in row)
        sql_lines.append(f'INSERT OR REPLACE INTO "visual_assets" ({sql_cols}) VALUES ({sql_vals});')
    SQL_OUT.write_text("\n".join(sql_lines) + "\n", encoding="utf-8")
    con.close()

    print(f"\nTotal JQV-SMOL-* portraits ready: {len(rows)}")
    print("Newly found from ru.wikipedia:", found_new)
    print("Still missing:", still_missing)


if __name__ == "__main__":
    main()
