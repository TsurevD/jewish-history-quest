#!/usr/bin/env python3
"""Batch 4 downloader: fetch +48 more authentic klezmer/Yiddish/cantorial tracks (52 -> 100),
clean noise with ffmpeg, normalize loudness, and trim to <= 75s."""
import json
import os
import re
import subprocess
import tempfile
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed

AUDIO_DIR = "web/public/media/klezmer"
MANIFEST_PATH = os.path.join(AUDIO_DIR, "manifest.json")
TARGET_TOTAL = 100
MAX_DURATION_SEC = 75.0
UA = "Mozilla/5.0 (compatible; KlezmerDownloader/4.0)"
BASE_URL = "https://archive.org/advancedsearch.php?"

FORBIDDEN = (
    "bolero", "latin", "spanish", "salsa", "mambo", "cha-cha", "chacha", "rumba", "tango",
    "rock", "punk", "metal", "techno", "edm", "remix", "disco", "rap", "hip-hop",
    "radio", "interview", "podcast", "talk", "speech", "sermon", "lecture", "episode",
    "chapter", "audiobook", "news", "karaoke", "kangaroo", "none legible", "maurice elwin",
    "greg & caridwen", "comedy sketch", "monologue",
)

CATEGORY_QUERIES = [
    ("yivo", 9, "creator:YIVO AND mediatype:audio"),
    ("jukebox", 9, "identifier:loc-jukebox* AND (bulgar OR freilach OR klezmer OR sher OR hora OR doina OR jewish)"),
    ("instrumental", 9, "collection:78rpm AND (klezmer OR freilach OR freylekhs OR bulgar OR sher OR doina OR sirba OR khosidl OR terkisher) AND mediatype:audio"),
    ("masters", 9, 'collection:78rpm AND ("Dave Tarras" OR "Naftule Brandwein" OR "Abe Schwartz" OR "Harry Kandel" OR "Joseph Cherniavsky") AND mediatype:audio'),
    ("cantors", 6, 'collection:78rpm AND ("Yossele Rosenblatt" OR "Josef Rosenblatt" OR "Gershon Sirota" OR "Mordechai Hershman" OR "Zavel Kwartin") AND mediatype:audio'),
    ("yiddish_stars", 8, '("Barry Sisters" OR "Peisachke Burstein" OR "Jennie Goldstein" OR "Boris Thomashevsky" OR "Theodore Bikel") AND (yiddish OR jewish OR hebrew OR klezmer) AND mediatype:audio'),
]


def fetch_json(url, timeout=25):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.load(resp)


def slugify(text: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    s = re.sub(r"-+", "-", s)
    return (s[:44] or "klezmer-track").strip("-")


def is_forbidden(text: str) -> bool:
    low = text.lower()
    return any(bad in low for bad in FORBIDDEN)


def probe_duration(path: str) -> float:
    res = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", path],
        capture_output=True, text=True,
    )
    try:
        return float(res.stdout.strip())
    except Exception:
        return 0.0


def process_candidate(cat: str, doc: dict):
    aid = doc.get("identifier", "")
    title = str(doc.get("title") or aid).strip()
    creator = doc.get("creator", "")
    if isinstance(creator, list):
        creator = ", ".join(str(x) for x in creator)
    creator = str(creator or "").strip()
    year = str(doc.get("year") or "").strip()

    if is_forbidden(f"{aid} {title} {creator}"):
        return None

    try:
        meta = fetch_json(f"https://archive.org/metadata/{aid}", timeout=20)
    except Exception:
        return None

    chosen = None
    for f in meta.get("files", []):
        name = f.get("name", "")
        low = name.lower()
        if not low.endswith(".mp3"):
            continue
        if is_forbidden(low):
            continue
        try:
            sz = int(f.get("size", 0) or 0)
        except Exception:
            continue
        if 200_000 < sz < 9_000_000:
            chosen = name
            break
    if not chosen:
        return None

    dl_url = f"https://archive.org/download/{aid}/{urllib.parse.quote(chosen, safe='/')}"
    try:
        req = urllib.request.Request(dl_url, headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=45) as resp:
            raw = resp.read()
    except Exception:
        return None

    if len(raw) < 100_000 or raw[:20].lstrip().startswith((b"<html", b"<!DOCTYPE", b"<!doctype")):
        return None

    with tempfile.NamedTemporaryFile(delete=False, suffix=".mp3") as tf_in:
        tf_in.write(raw)
        tmp_in = tf_in.name
    tmp_out = tmp_in + ".clean.mp3"

    try:
        af = ",".join([
            "silenceremove=start_periods=1:start_duration=0.15:start_threshold=-42dB",
            "highpass=f=85",
            "lowpass=f=9500",
            "adeclick=t=2.0:w=55",
            "afftdn=nf=-26:nr=10:nt=w",
            "loudnorm=I=-16:TP=-1.5:LRA=11",
            "afade=t=in:st=0:d=0.3",
            f"atrim=0:{MAX_DURATION_SEC}",
            f"afade=t=out:st={MAX_DURATION_SEC - 2.5}:d=2.5",
        ])
        cmd = [
            "ffmpeg", "-y", "-v", "error", "-i", tmp_in, "-vn",
            "-af", af, "-ar", "44100", "-ac", "2", "-c:a", "libmp3lame", "-b:a", "128k", tmp_out,
        ]
        res = subprocess.run(cmd, capture_output=True, text=True, timeout=60)
        if res.returncode != 0 or not os.path.exists(tmp_out):
            return None
        dur = probe_duration(tmp_out)
        sz = os.path.getsize(tmp_out)
        if sz < 30_000 or dur < 15.0:
            return None
        with open(tmp_out, "rb") as f_out:
            cleaned_bytes = f_out.read()
        return {
            "category": cat,
            "title": title,
            "performer": creator,
            "year": year,
            "source_url": f"https://archive.org/details/{aid}",
            "orig_name": chosen,
            "duration_sec": round(dur, 1),
            "bytes": cleaned_bytes,
        }
    finally:
        for p in (tmp_in, tmp_out):
            if os.path.exists(p):
                try:
                    os.remove(p)
                except Exception:
                    pass


def main():
    os.makedirs(AUDIO_DIR, exist_ok=True)
    manifest = []
    if os.path.exists(MANIFEST_PATH):
        with open(MANIFEST_PATH, encoding="utf-8") as f:
            manifest = json.load(f)

    need = max(0, TARGET_TOTAL - len(manifest))
    print(f"Existing: {len(manifest)} tracks. Need +{need} to reach {TARGET_TOTAL}.", flush=True)
    if need == 0:
        return

    existing_sources = {x.get("source_url") for x in manifest}
    existing_titles = {str(x.get("title", "")).lower().strip('" ') for x in manifest}

    # Collect balanced candidates per category
    candidates = []
    seen_ids = set()
    for cat, limit, q in CATEGORY_QUERIES:
        params = {"q": q, "fl[]": ["identifier", "title", "creator", "year"], "rows": "35", "output": "json"}
        try:
            data = fetch_json(BASE_URL + urllib.parse.urlencode(params, doseq=True))
        except Exception as e:
            print(f"  [search err] {cat}: {e}", flush=True)
            continue
        cat_added = 0
        for doc in data.get("response", {}).get("docs", []):
            aid = doc.get("identifier", "")
            if not aid or aid in seen_ids:
                continue
            src = f"https://archive.org/details/{aid}"
            t = str(doc.get("title") or aid).strip()
            tl = t.lower().strip('" ')
            if src in existing_sources or tl in existing_titles or is_forbidden(f"{aid} {t}"):
                continue
            seen_ids.add(aid)
            candidates.append((cat, limit, doc))
            cat_added += 1
            if cat_added >= limit * 2:
                break
        print(f"  Category '{cat}': queued {cat_added} candidates (cap {limit})", flush=True)

    cat_counts = {}
    cat_limits = {cat: limit for cat, limit, _ in CATEGORY_QUERIES}
    added_items = []

    with ThreadPoolExecutor(max_workers=6) as pool:
        futs = [pool.submit(process_candidate, cat, doc) for cat, _, doc in candidates]
        for fut in as_completed(futs):
            res = fut.result()
            if not res:
                continue
            cat = res["category"]
            tl = res["title"].lower().strip('" ')
            if res["source_url"] in existing_sources or tl in existing_titles:
                continue
            if cat_counts.get(cat, 0) >= cat_limits.get(cat, 10) and len(added_items) < need - 4:
                continue
            existing_sources.add(res["source_url"])
            existing_titles.add(tl)
            cat_counts[cat] = cat_counts.get(cat, 0) + 1
            added_items.append(res)
            print(
                f"  [{len(added_items):02d}/{need}] ({cat}) {res['title']} | {res['performer'][:35]} | {res['duration_sec']}s",
                flush=True,
            )
            if len(added_items) >= need:
                for f in futs:
                    f.cancel()
                break

    # Number sequentially starting at 62 so we never collide with existing filenames
    next_num = 62
    existing_fns = {x.get("filename") for x in manifest}
    for r in added_items:
        slug = slugify(r["title"])
        while True:
            fn = f"{next_num:03d}-{slug}.mp3"
            if fn not in existing_fns and not os.path.exists(os.path.join(AUDIO_DIR, fn)):
                break
            next_num += 1
        out_path = os.path.join(AUDIO_DIR, fn)
        with open(out_path, "wb") as f:
            f.write(r["bytes"])
        manifest.append({
            "filename": fn,
            "title": r["title"],
            "performer": r["performer"],
            "year": r["year"],
            "source_url": r["source_url"],
            "license": "Public Domain / Archive.org",
            "size_bytes": len(r["bytes"]),
            "duration_sec": r["duration_sec"],
            "category": r["category"],
            "orig_name": r["orig_name"],
        })
        existing_fns.add(fn)
        next_num += 1

    with open(MANIFEST_PATH, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2, ensure_ascii=False)

    print(f"\n=== BATCH 4 DONE: added {len(added_items)} cleaned tracks. Total: {len(manifest)} ===", flush=True)
    print(f"Category breakdown: {cat_counts}", flush=True)


if __name__ == "__main__":
    main()
