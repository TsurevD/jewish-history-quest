#!/usr/bin/env python3
"""Parallel curated downloader for additional famous klezmer & Yiddish recordings from Internet Archive."""
import json
import os
import re
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed

MANIFEST_PATH = "web/public/media/klezmer/manifest.json"
OUTPUT_DIR = "web/public/media/klezmer"
UA = "Mozilla/5.0 (compatible; KlezmerDownloader/2.0)"
BASE_URL = "https://archive.org/advancedsearch.php?"

os.makedirs(OUTPUT_DIR, exist_ok=True)

manifest = []
if os.path.exists(MANIFEST_PATH):
    with open(MANIFEST_PATH, "r", encoding="utf-8") as f:
        loaded = json.load(f)
        if isinstance(loaded, list):
            manifest = loaded

existing_files = {item.get("filename") for item in manifest}
existing_sources = {item.get("source_url") for item in manifest}

# (slug, query, filename_regex)
TARGETS = [
    ("yidl-mitn-fidl", '("Yidl Mitn Fidl" OR "Yidel Mitn Fidl" OR "Yidl") AND mediatype:audio', r"yidl|yidel"),
    ("a-yiddishe-mame", '("Yiddishe Mame" OR "Yidishe Mame" OR "Yiddishe Momme") AND mediatype:audio', r"yidd?ish.*mam|momme"),
    ("belz", '("Mayn Shtetele Belz" OR "Mein Shtetele Belz" OR "Belz" AND yiddish) AND mediatype:audio', r"belz"),
    ("chiribim-chiribom", '("Chiribim" OR "Tshiribim" OR "Tchiribim") AND mediatype:audio', r"chirib|tshirib|tchirib"),
    ("dona-dona", '("Dona Dona" OR "Donna Donna") AND (yiddish OR klezmer OR folk) AND mediatype:audio', r"dona.*dona|donna.*donna"),
    ("bublitchki", '("Bublitchki" OR "Bublichki" OR "Beygelach") AND mediatype:audio', r"bublit|bublich|beygel"),
    ("hevenu-shalom-aleichem", '("Hevenu Shalom" OR "Shalom Aleichem") AND mediatype:audio', r"hevenu|shalom.*aleich"),
    ("sheyn-vi-di-levone", '("Sheyn Vi Di Levone" OR "Shayn Vi Di Levone" OR "Levone") AND mediatype:audio', r"levone"),
    ("klezmer-sirba", 'klezmer AND ("sirba" OR "serba") AND mediatype:audio', r"sirba|serba"),
    ("klezmer-terkisher", '("terkisher" OR "terkish" OR "turkish") AND klezmer AND mediatype:audio', r"terkish|turkish"),
    ("klezmer-khosidl", '("khosidl" OR "chosidl" OR "chasidic" OR "khusidl") AND klezmer AND mediatype:audio', r"khosid|chosid|khusid|hasid"),
    ("klezmer-honga", '("honga" OR "honga") AND klezmer AND mediatype:audio', r"honga"),
    ("belfs-romanian-orchestra", '("Belf" OR "Belfs") AND (klezmer OR romanian OR freylekhs OR bulgar) AND mediatype:audio', r"belf|freil|bulgar|hora|sher|tanz|skoczne"),
    ("harry-kandel", '"Harry Kandel" AND mediatype:audio', r"kandel|freil|bulgar|sher|hora|tanz|doina|der"),
    ("joseph-cherniavsky", '"Cherniavsky" AND (klezmer OR yiddish OR jewish) AND mediatype:audio', r"cherniav|bulgar|freil|sher|hora|tanz|jewish"),
    ("dave-tarras-bulgar", '"Dave Tarras" AND mediatype:audio', r"tarras|bulgar|freil|hora|sher|tanz|doina"),
    ("abe-schwartz-freylekhs", '"Abe Schwartz" AND mediatype:audio', r"schwartz|freil|bulgar|sher|hora|tanz|yiddish"),
    ("naftule-brandwein-terkish", '"Naftule Brandwein" AND mediatype:audio', r"brandwein|terkish|bulgar|freil|hora|sirba|sher|tanz"),
    ("oyfn-veg-shteyt-a-boym", '("Oyfn Veg" OR "Afn Veg" OR "Shteyt a Boym") AND mediatype:audio', r"oyfn.*veg|afn.*veg|boym"),
    ("margaritkelekh", '("Margaritkelekh" OR "Margaritkes") AND mediatype:audio', r"margarit"),
]


def fetch_json(url, timeout=25):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.load(resp)


def search_and_find(target):
    slug, query, filename_regex = target
    # Skip if slug already downloaded
    if any(slug in (f or "") for f in existing_files):
        return None
    params = {
        "q": query,
        "fl[]": ["identifier", "title", "creator", "year"],
        "rows": "15",
        "output": "json",
    }
    url = BASE_URL + urllib.parse.urlencode(params, doseq=True)
    try:
        data = fetch_json(url, timeout=25)
    except Exception as e:
        print(f"  [search err] {slug}: {e}", flush=True)
        return None

    docs = data.get("response", {}).get("docs", [])
    for doc in docs:
        identifier = doc.get("identifier", "")
        if not identifier:
            continue
        src_url = f"https://archive.org/details/{identifier}"
        if src_url in existing_sources:
            continue
        try:
            meta = fetch_json(f"https://archive.org/metadata/{identifier}", timeout=25)
        except Exception:
            continue
        files = meta.get("files", [])
        for f in files:
            name = f.get("name", "")
            lower_name = name.lower()
            if not lower_name.endswith(".mp3"):
                continue
            try:
                size_int = int(f.get("size", 0) or 0)
            except Exception:
                continue
            if not (50_000 < size_int < 8_000_000):
                continue
            if not re.search(filename_regex, lower_name):
                continue

            dl_url = f"https://archive.org/download/{identifier}/{urllib.parse.quote(name, safe='/')}"
            try:
                req = urllib.request.Request(dl_url, headers={"User-Agent": UA})
                with urllib.request.urlopen(req, timeout=45) as resp:
                    content = resp.read()
            except Exception:
                continue
            if len(content) <= 50_000:
                continue
            if content[:20].lstrip().startswith((b"<html", b"<!DOCTYPE", b"<!doctype")):
                continue

            creator = doc.get("creator", "")
            if isinstance(creator, list):
                creator = ", ".join(str(x) for x in creator)
            return {
                "slug": slug,
                "title": str(doc.get("title") or slug),
                "performer": str(creator or ""),
                "year": str(doc.get("year") or ""),
                "source_url": src_url,
                "orig_name": name,
                "content": content,
            }
    print(f"  [no match] {slug}", flush=True)
    return None


def main():
    print(f"Starting with {len(manifest)} tracks. Searching {len(TARGETS)} new targets...", flush=True)
    results = []
    with ThreadPoolExecutor(max_workers=6) as pool:
        futs = {pool.submit(search_and_find, t): t[0] for t in TARGETS}
        for fut in as_completed(futs):
            res = fut.result()
            if res:
                results.append(res)
                print(f"  [found] {res['slug']} ({len(res['content'])} bytes) <- {res['orig_name']}", flush=True)

    # Preserve deterministic order by TARGETS
    order = {t[0]: i for i, t in enumerate(TARGETS)}
    results.sort(key=lambda r: order.get(r["slug"], 999))

    next_idx = len(manifest) + 1
    added = 0
    for r in results:
        if r["source_url"] in existing_sources:
            continue
        filename = f"{next_idx:02d}-{r['slug']}.mp3"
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
        existing_sources.add(r["source_url"])
        next_idx += 1
        added += 1

    with open(MANIFEST_PATH, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2, ensure_ascii=False)

    print(f"\n=== DONE: added {added} new tracks. Total in manifest: {len(manifest)} ===", flush=True)


if __name__ == "__main__":
    main()
