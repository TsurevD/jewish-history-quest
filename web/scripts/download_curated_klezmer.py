#!/usr/bin/env python3
import json
import os
import re
import urllib.parse
import urllib.request
import urllib.error

MANIFEST_PATH = "web/public/media/klezmer/manifest.json"
OUTPUT_DIR = "web/public/media/klezmer"

os.makedirs(OUTPUT_DIR, exist_ok=True)

# Load existing manifest (list of track dicts)
manifest = []
if os.path.exists(MANIFEST_PATH):
    with open(MANIFEST_PATH, "r", encoding="utf-8") as f:
        loaded = json.load(f)
        if isinstance(loaded, list):
            manifest = loaded

existing_files = {item.get("filename") for item in manifest}
existing_sources = {item.get("source_url") for item in manifest}

# Ensure 08-doina.mp3 and 09-der-heyser-bulgar.mp3 are included
for name, title, performer, year, src in [
    ("08-doina.mp3", "Doina", "Historical Klezmer Recording (Archive.org)", "Early 20th c.", "https://archive.org/details/jukebox-66968"),
    ("09-der-heyser-bulgar.mp3", "Der Heyser Bulgar", "Freilachmakers Klezmer String Band", "Traditional", "https://archive.org/details/iuma-freilachmakers_klezmer_string_band"),
]:
    filepath = os.path.join(OUTPUT_DIR, name)
    if os.path.exists(filepath) and name not in existing_files:
        manifest.append({
            "filename": name,
            "title": title,
            "performer": performer,
            "year": year,
            "source_url": src,
            "license": "Public Domain / Archive.org",
            "size_bytes": os.path.getsize(filepath),
        })
        existing_files.add(name)

# Starting index for new downloads
next_idx = len(manifest) + 1

# Target list: (slug, query, filename_regex)
TARGETS = [
    ("hava-nagila", '"Hava Nagila" AND mediatype:audio', r"hava.*nagil|havah.*nagil"),
    (
        "bei-mir-bist-du-schon",
        '("Bei Mir Bist Du Schon" OR "Bei Mir Bistu Sheyn") AND mediatype:audio',
        r"bei.*mir|bay.*mir",
    ),
    ("papirosn", '"Papirosn" AND mediatype:audio', r"papiros"),
    (
        "rozhinkes-mit-mandlen",
        '("Rozhinkes" OR "Raisins and Almonds") AND mediatype:audio',
        r"rozhink|rozink|raisin.*almond",
    ),
    (
        "di-grine-kuzine",
        '("Grine Kuzine" OR "Greene Kuzine") AND mediatype:audio',
        r"kuzin|cousin",
    ),
    (
        "oyfn-pripetshik",
        '("Oyfn Pripetshik" OR "Oifn Pripetshik" OR "Pripetshik") AND mediatype:audio',
        r"pripetsh|pripetch",
    ),
    (
        "naftule-brandwein",
        '"Naftule Brandwein" AND mediatype:audio',
        r"brandwein|naftule|freylekh|bulgar|sirba|terkish|hora",
    ),
    ("klezmer-sher", "klezmer AND sher AND mediatype:audio", r"sher"),
]

UA = "Mozilla/5.0 (compatible; KlezmerDownloader/1.0)"

BASE_URL = "https://archive.org/advancedsearch.php?"

for slug, query, filename_regex in TARGETS:
    # Build search URL
    params = {
        "q": query,
        "fl[]": ["identifier", "title", "creator", "year"],
        "rows": "20",
        "output": "json",
    }
    url = BASE_URL + urllib.parse.urlencode(params, doseq=True)

    # Fetch search results
    try:
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=60) as resp:
            data = json.load(resp)
    except Exception as e:
        print(f"Error fetching search for {slug}: {e}", flush=True)
        continue

    docs = data.get("response", {}).get("docs", [])
    seen_ids = set()

    found = False
    for doc in docs:
        identifier = doc.get("identifier", "")
        if identifier in seen_ids:
            continue
        seen_ids.add(identifier)

        # Fetch metadata
        meta_url = f"https://archive.org/metadata/{identifier}"
        try:
            meta_req = urllib.request.Request(meta_url, headers={"User-Agent": UA})
            with urllib.request.urlopen(meta_req, timeout=60) as resp:
                meta = json.load(resp)
        except Exception as e:
            print(f"Error fetching metadata for {identifier}: {e}", flush=True)
            continue

        files = meta.get("files", [])
        for f in files:
            name = f.get("name", "")
            size = f.get("size", 0)
            lower_name = name.lower()

            # Check file type: .mp3, VBR MP3, MP3
            is_mp3 = (
                lower_name.endswith(".mp3")
                or "vbr mp3" in lower_name
                or "mp3" in lower_name
            )
            if not is_mp3:
                continue

            # Check size
            try:
                size_int = int(size)
            except Exception:
                continue
            if not (50_000 < size_int < 8_000_000):
                continue

            # Check filename regex
            if not re.search(filename_regex, lower_name):
                continue

            # Construct download URL
            download_url = f"https://archive.org/download/{identifier}/{urllib.parse.quote(name, safe='/')}"

            # Download
            try:
                dl_req = urllib.request.Request(
                    download_url, headers={"User-Agent": UA}
                )
                with urllib.request.urlopen(dl_req, timeout=60) as dl_resp:
                    content = dl_resp.read()
            except Exception as e:
                print(f"Error downloading {download_url}: {e}", flush=True)
                continue

            # Verify content
            if content.startswith(b"<html") or content.startswith(b"<!DOCTYPE"):
                print(
                    f"Downloaded content appears to be HTML, skipping {download_url}",
                    flush=True,
                )
                continue
            if len(content) <= 50000:
                print(
                    f"Downloaded content too small ({len(content)} bytes)", flush=True
                )
                continue

            # Write file
            filename = f"{next_idx:02d}-{slug}.mp3"
            out_path = os.path.join(OUTPUT_DIR, filename)
            with open(out_path, "wb") as out_f:
                out_f.write(content)

            # Append to manifest
            manifest.append({
                "filename": filename,
                "title": doc.get("title") or slug,
                "performer": doc.get("creator") if isinstance(doc.get("creator"), str) else (", ".join(doc.get("creator")) if isinstance(doc.get("creator"), list) else ""),
                "year": str(doc.get("year") or ""),
                "source_url": f"https://archive.org/details/{identifier}",
                "license": "Public Domain / Archive.org",
                "size_bytes": len(content),
            })

            print(f"Downloaded {out_path} ({len(content)} bytes) from {identifier}/{name}", flush=True)
            next_idx += 1
            found = True
            break  # move to next target

        if found:
            break

    if not found:
        print(f"No matching MP3 found for {slug}", flush=True)

# Save updated manifest
with open(MANIFEST_PATH, "w", encoding="utf-8") as f:
    json.dump(manifest, f, indent=2, ensure_ascii=False)

print("Download complete. Manifest updated.", flush=True)
