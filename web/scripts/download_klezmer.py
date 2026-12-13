import urllib.request
import urllib.parse
import json
import os
import re
import time

KLEZMER_IA_IDS = [
    "AbeSchwartzAndHisKlezmerBandOdessaBulgar1927",
    "DaveTarrasAndHisKlezmerBandBukovinerFreylekh1938",
    "DaveTarrasAndHisKlezmerBandTantsIstanbul1938",
    "tantz-a-freilichs",
    "freylekhs-in-d",
    "national-hora-pt-1",
    "lp_jewish-melodies-of-the-old-county_emil-decameron-and-his-orchestra",
]

SEARCH_QUERIES = [
    "Hava Nagila",
    "Tumbalalaika",
    "Naftule Brandwein",
    "Papirosn",
    "Bei Mir Bist Du Schon",
    "klezmer bulgar",
    "klezmer freylekhs",
]

KNOWN_TITLES = {
    "AbeSchwartzAndHisKlezmerBandOdessaBulgar1927": "Odessa Bulgar",
    "DaveTarrasAndHisKlezmerBandBukovinerFreylekh1938": "Bukoviner Freylekh",
    "DaveTarrasAndHisKlezmerBandTantsIstanbul1938": "Tants Istanbul",
    "tantz-a-freilichs": "A Freilich",
    "freylekhs-in-d": "Freylekhs in D",
    "national-hora-pt-1": "National Hora Pt 1",
    "lp_jewish-melodies-of-the-old-county_emil-decameron-and-his-orchestra": "Jewish Melodies Old County",
}


def fetch_metadata(ia_id):
    url = f"https://archive.org/metadata/{ia_id}"
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    try:
        data = json.load(urllib.request.urlopen(req, timeout=30))
        return data
    except Exception as e:
        print(f"  Error fetching metadata for {ia_id}: {e}")
        return None


def advanced_search(query, rows=30):
    url = (
        "https://archive.org/advancedsearch.php?"
        f"q={urllib.parse.quote(query)}&"
        "mediatype:audio&"
        f"fl[]=identifier,title,creator,year&"
        f"rows={rows}&"
        "output=json"
    )
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    try:
        data = json.load(urllib.request.urlopen(req, timeout=30))
        return data.get("response", {}).get("docs", [])
    except Exception as e:
        print(f"  Error searching '{query}': {e}")
        return []


def fetch_wikimedia_search():
    url = (
        "https://commons.wikimedia.org/w/api.php?"
        "action=query&"
        "list=search&"
        "srnamespace=6&"
        "srsearch=klezmer+OR+%22Hava+Nagila%22+OR+%22Tumbalalaika%22&"
        "srlimit=15&"
        "format=json"
    )
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    try:
        data = json.load(urllib.request.urlopen(req, timeout=30))
        return data.get("query", {}).get("search", [])
    except Exception as e:
        print(f"  Error fetching Wikimedia search: {e}")
        return []


def is_audio_format(fmt):
    fmt_lower = (fmt or "").lower()
    return any(x in fmt_lower for x in [".mp3", "vbr mp3", "mp3", "ogg vorbis"])


def download_file(download_url, dest_path):
    req = urllib.request.Request(download_url, headers={"User-Agent": "Mozilla/5.0"})
    try:
        with urllib.request.urlopen(req, timeout=120) as response:
            content = response.read()
        with open(dest_path, "wb") as f:
            f.write(content)
        return len(content)
    except Exception as e:
        print(f"    Download error: {e}")
        return 0


def main():
    os.makedirs("web/public/media/klezmer", exist_ok=True)

    collected = []
    seen_identifiers = set()

    # Step 1: Try known IA IDs
    for ia_id in KLEZMER_IA_IDS:
        if len(collected) >= 10:
            break
        metadata = fetch_metadata(ia_id)
        if not metadata:
            continue

        files = metadata.get("files", [])
        title = metadata.get("title", ia_id)
        creator = metadata.get("creator", "")
        year = metadata.get("year", "")
        source_url = f"https://archive.org/details/{ia_id}"

        for f in files:
            name = f.get("name", "")
            fmt = f.get("format", "")
            try:
                size = int(f.get("size", 0) or 0)
            except (TypeError, ValueError):
                size = 0

            # Filter: audio format and size constraints
            if not is_audio_format(fmt):
                continue
            if size <= 50000 or size >= 15 * 1024 * 1024:
                continue

            # Only pick first suitable file per ID
            if ia_id in seen_identifiers:
                continue

            # Clean slug filename
            base = os.path.splitext(name)[0]
            slug = re.sub(r"[^a-z0-9]+", "-", base.lower()).strip("-")
            slug = re.sub(r"-+", "-", slug)
            if not slug:
                slug = "track"
            filename = f"{len(collected) + 1:02d}-{slug}.mp3"
            filepath = os.path.join("web/public/media/klezmer", filename)

            # Fix: properly quote the filename
            quoted_name = urllib.parse.quote(name)
            real_download_url = f"https://archive.org/download/{ia_id}/{quoted_name}"

            size_bytes = download_file(real_download_url, filepath)

            # Verify file
            if size_bytes <= 50000:
                print(f"  File too small ({size_bytes} bytes), skipping {filename}")
                continue
            if filepath.startswith("<html") or filepath.startswith("<!DOCTYPE"):
                print(f"  File appears to be HTML, skipping {filename}")
                continue

            # Read back first bytes to check
            with open(filepath, "rb") as f:
                header = f.read(10)
            if header[:6] in (b"<html", b"<!DOCTYPE"):
                print(f"  File starts with HTML doctype, skipping {filename}")
                os.remove(filepath)
                continue

            collected.append({
                "filename": filename,
                "title": title,
                "performer": creator,
                "year": year,
                "source_url": source_url,
                "license": "Public Domain",
                "size_bytes": size_bytes,
            })
            seen_identifiers.add(ia_id)
            print(f"  Downloaded: {filename} ({size_bytes} bytes) - {name}")
            break

    # Step 2: Advanced search for additional tracks
    if len(collected) < 10:
        for query in SEARCH_QUERIES:
            if len(collected) >= 10:
                break
            docs = advanced_search(query, rows=30)
            for d in docs:
                if len(collected) >= 10:
                    break
                ia_id = d.get("identifier", "")
                if not ia_id or ia_id in seen_identifiers:
                    continue

                metadata = fetch_metadata(ia_id)
                if not metadata:
                    continue

                files = metadata.get("files", [])
                title = d.get("title", "")
                creator = d.get("creator", "")
                year = d.get("year", "")
                source_url = f"https://archive.org/details/{ia_id}"

                for f in files:
                    name = f.get("name", "")
                    fmt = f.get("format", "")
                    try:
                        size = int(f.get("size", 0) or 0)
                    except (TypeError, ValueError):
                        size = 0

                    if not is_audio_format(fmt):
                        continue
                    if size <= 50000 or size >= 15 * 1024 * 1024:
                        continue

                    base = os.path.splitext(name)[0]
                    slug = re.sub(r"[^a-z0-9]+", "-", base.lower()).strip("-")
                    slug = re.sub(r"-+", "-", slug)
                    if not slug:
                        slug = "track"
                    filename = f"{len(collected) + 1:02d}-{slug}.mp3"
                    filepath = os.path.join("web/public/media/klezmer", filename)

                    quoted_name = urllib.parse.quote(name)
                    real_download_url = f"https://archive.org/download/{ia_id}/{quoted_name}"

                    size_bytes = download_file(real_download_url, filepath)

                    if size_bytes <= 50000:
                        continue
                    with open(filepath, "rb") as f:
                        header = f.read(10)
                    if header[:6] in (b"<html", b"<!DOCTYPE"):
                        os.remove(filepath)
                        continue

                    collected.append({
                        "filename": filename,
                        "title": title,
                        "performer": creator,
                        "year": year,
                        "source_url": source_url,
                        "license": "Public Domain",
                        "size_bytes": size_bytes,
                    })
                    seen_identifiers.add(ia_id)
                    print(f"  Downloaded: {filename} ({size_bytes} bytes) - {name}")
                    break

    # Step 3: Wikimedia Commons search
    if len(collected) < 10:
        wiki_results = fetch_wikimedia_search()
        for d in wiki_results:
            if len(collected) >= 10:
                break
            title = d.get("title", "")
            # Look for klezmer-related tracks in Wikimedia
            if not any(kw in title.lower() for kw in ["hava", "tumbalalaika", "klezmer", "brandwein"]):
                continue

            # Try to find the IA ID from the title/description
            # Wikimedia often links to IA, but we'll skip complex parsing
            # and just rely on IA search instead
            print(f"  Wikimedia: {title} - skipping (IA search preferred)")

    # Step 4: Deduplicate by filename and ensure 8-10 tracks
    # Remove duplicates based on title/performer
    unique = []
    seen_keys = set()
    for entry in collected:
        key = (entry["title"].lower(), entry.get("performer", "").lower())
        if key in seen_keys:
            continue
        seen_keys.add(key)
        unique.append(entry)

    # If we have fewer than 8, try more searches
    while len(unique) < 8:
        found_more = False
        for query in SEARCH_QUERIES:
            if len(unique) >= 10:
                break
            docs = advanced_search(query, rows=20)
            for d in docs:
                if len(unique) >= 10:
                    break
                ia_id = d.get("identifier", "")
                if not ia_id or ia_id in seen_identifiers:
                    continue
                metadata = fetch_metadata(ia_id)
                if not metadata:
                    continue
                files = metadata.get("files", [])
                for f in files:
                    name = f.get("name", "")
                    fmt = f.get("format", "")
                    try:
                        size = int(f.get("size", 0) or 0)
                    except (TypeError, ValueError):
                        size = 0
                    if not is_audio_format(fmt):
                        continue
                    if size <= 50000 or size >= 15 * 1024 * 1024:
                        continue
                    base = os.path.splitext(name)[0]
                    slug = re.sub(r"[^a-z0-9]+", "-", base.lower()).strip("-")
                    slug = re.sub(r"-+", "-", slug)
                    if not slug:
                        slug = "track"
                    filename = f"{len(unique) + 1:02d}-{slug}.mp3"
                    filepath = os.path.join("web/public/media/klezmer", filename)
                    quoted_name = urllib.parse.quote(name)
                    real_download_url = f"https://archive.org/download/{ia_id}/{quoted_name}"
                    size_bytes = download_file(real_download_url, filepath)
                    if size_bytes <= 50000:
                        continue
                    with open(filepath, "rb") as f:
                        header = f.read(10)
                    if header[:6] in (b"<html", b"<!DOCTYPE"):
                        os.remove(filepath)
                        continue
                    title = d.get("title", "")
                    creator = d.get("creator", "")
                    year = d.get("year", "")
                    source_url = f"https://archive.org/details/{ia_id}"
                    unique.append({
                        "filename": filename,
                        "title": title,
                        "performer": creator,
                        "year": year,
                        "source_url": source_url,
                        "license": "Public Domain",
                        "size_bytes": size_bytes,
                    })
                    seen_identifiers.add(ia_id)
                    found_more = True
                    print(f"  Downloaded extra: {filename} ({size_bytes} bytes)")
                    break
                if found_more:
                    break
        if not found_more:
            break

    # Save manifest
    manifest_path = "web/public/media/klezmer/manifest.json"
    with open(manifest_path, "w", encoding="utf-8") as f:
        json.dump(unique, f, indent=2, ensure_ascii=False)

    print(f"\n=== Manifest saved: {manifest_path} ===")
    print(f"Total tracks: {len(unique)}")
    for i, entry in enumerate(unique, 1):
        print(f"  {i}. {entry['filename']} - {entry['title']} ({entry['size_bytes']} bytes)")


if __name__ == "__main__":
    main()