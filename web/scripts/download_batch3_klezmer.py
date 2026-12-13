#!/usr/bin/env python3
"""Batch 3 downloader: fetch 30+ more authentic klezmer & Yiddish historical recordings from Internet Archive."""
import json
import os
import re
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed

MANIFEST_PATH = "web/public/media/klezmer/manifest.json"
OUTPUT_DIR = "web/public/media/klezmer"
UA = "Mozilla/5.0 (compatible; KlezmerDownloader/3.0)"
BASE_URL = "https://archive.org/advancedsearch.php?"
TARGET_ADD = 32

os.makedirs(OUTPUT_DIR, exist_ok=True)

manifest = []
if os.path.exists(MANIFEST_PATH):
    with open(MANIFEST_PATH, "r", encoding="utf-8") as f:
        loaded = json.load(f)
        if isinstance(loaded, list):
            manifest = loaded

existing_sources = {item.get("source_url") for item in manifest}
existing_titles = {str(item.get("title", "")).lower() for item in manifest}

# Rich targeted queries across YIVO, Library of Congress 78rpm, and classic Yiddish/klezmer standards
QUERIES = [
    '"Rumania, Rumania" AND mediatype:audio',
    '"Abi Gezunt" AND mediatype:audio',
    '"Yiddishe Momme" AND mediatype:audio',
    '"Aaron Lebedeff" AND mediatype:audio',
    '"Molly Picon" AND mediatype:audio',
    '"Barry Sisters" AND mediatype:audio',
    '"Eli Eli" AND (yiddish OR jewish OR 78rpm) AND mediatype:audio',
    '"A Brivele der Mamen" AND mediatype:audio',
    '"Der Rebbe Elimeylekh" AND mediatype:audio',
    '"Zog Nit Keynmol" AND mediatype:audio',
    '"Kol Nidrei" AND collection:78rpm AND mediatype:audio',
    '"The Max and Frieda Weinstein Archive of YIVO Sound Recordings" AND mediatype:audio',
    'collection:78rpm AND (freilach OR freylekhs OR bulgar OR sher OR doina OR klezmer) AND mediatype:audio',
    'collection:78rpm AND ("Abe Schwartz" OR "Dave Tarras" OR "Harry Kandel" OR "Naftule Brandwein") AND mediatype:audio',
    'collection:78rpm AND ("Jewish Orchestra" OR "Romanian Orchestra" OR "Yiddish") AND mediatype:audio',
]

BAD_WORDS = ("interview", "talk", "lecture", "podcast", "radio show", "episode", "chapter", "audiobook", "sermon", "speech", "news")


def fetch_json(url, timeout=25):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.load(resp)


def slugify(text):
    s = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    s = re.sub(r"-+", "-", s)
    return (s[:48] or "klezmer-track").strip("-")


def collect_candidates():
    candidates = []
    seen_ids = set()
    for q in QUERIES:
        params = {
            "q": q,
            "fl[]": ["identifier", "title", "creator", "year"],
            "rows": "25",
            "output": "json",
        }
        url = BASE_URL + urllib.parse.urlencode(params, doseq=True)
        try:
            data = fetch_json(url, timeout=25)
        except Exception as e:
            print(f"  [search err] {q[:40]}: {e}", flush=True)
            continue
        for doc in data.get("response", {}).get("docs", []):
            ia_id = doc.get("identifier", "")
            if not ia_id or ia_id in seen_ids:
                continue
            src = f"https://archive.org/details/{ia_id}"
            if src in existing_sources:
                continue
            title = str(doc.get("title") or ia_id)
            if any(bw in title.lower() for bw in BAD_WORDS):
                continue
            if title.lower() in existing_titles:
                continue
            seen_ids.add(ia_id)
            candidates.append(doc)
    return candidates


def download_candidate(doc):
    ia_id = doc.get("identifier", "")
    src_url = f"https://archive.org/details/{ia_id}"
    try:
        meta = fetch_json(f"https://archive.org/metadata/{ia_id}", timeout=20)
    except Exception:
        return None
    files = meta.get("files", [])
    # Prefer clean MP3s between 300 KB and 7 MB (typical 2-5 min song/78rpm)
    best = None
    for f in files:
        name = f.get("name", "")
        lower = name.lower()
        if not lower.endswith(".mp3"):
            continue
        if any(bw in lower for bw in BAD_WORDS):
            continue
        try:
            sz = int(f.get("size", 0) or 0)
        except Exception:
            continue
        if not (250_000 < sz < 7_000_000):
            continue
        best = (name, sz)
        break
    if not best:
        return None

    name, _ = best
    dl_url = f"https://archive.org/download/{ia_id}/{urllib.parse.quote(name, safe='/')}"
    try:
        req = urllib.request.Request(dl_url, headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=45) as resp:
            content = resp.read()
    except Exception:
        return None
    if len(content) <= 100_000:
        return None
    if content[:20].lstrip().startswith((b"<html", b"<!DOCTYPE", b"<!doctype")):
        return None

    creator = doc.get("creator", "")
    if isinstance(creator, list):
        creator = ", ".join(str(x) for x in creator)
    title = str(doc.get("title") or os.path.splitext(os.path.basename(name))[0])
    return {
        "title": title,
        "performer": str(creator or ""),
        "year": str(doc.get("year") or ""),
        "source_url": src_url,
        "orig_name": name,
        "content": content,
    }


def main():
    print(f"Starting Batch 3 with {len(manifest)} existing tracks. Goal: +{TARGET_ADD} more.", flush=True)
    candidates = collect_candidates()
    print(f"Found {len(candidates)} candidate Archive.org items. Downloading up to {TARGET_ADD}...", flush=True)

    downloaded = []
    with ThreadPoolExecutor(max_workers=8) as pool:
        futs = [pool.submit(download_candidate, doc) for doc in candidates[:90]]
        for fut in as_completed(futs):
            res = fut.result()
            if not res:
                continue
            if res["source_url"] in existing_sources:
                continue
            existing_sources.add(res["source_url"])
            downloaded.append(res)
            print(f"  [{len(downloaded)}/{TARGET_ADD}] {res['title']} ({len(res['content'])} bytes)", flush=True)
            if len(downloaded) >= TARGET_ADD:
                for f in futs:
                    f.cancel()
                break

    next_idx = len(manifest) + 1
    for r in downloaded:
        slug = slugify(r["title"])
        filename = f"{next_idx:02d}-{slug}.mp3"
        out_path = os.path.join(OUTPUT_DIR, filename)
        with open(out_path, "wb") as f:
            f.write(r["content"])
        manifest.append({
            "filename": filename,
            "title": r["title"],
            "performer": r["performer"],
            "year": r["year"],
            "source_url": r["source_url"],
            "license": "Public Domain / Archive.org",
            "size_bytes": len(r["content"]),
            "orig_name": r["orig_name"],
        })
        next_idx += 1

    with open(MANIFEST_PATH, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2, ensure_ascii=False)

    print(f"\n=== BATCH 3 DONE: added {len(downloaded)} tracks. Total in manifest: {len(manifest)} ===", flush=True)


if __name__ == "__main__":
    main()
