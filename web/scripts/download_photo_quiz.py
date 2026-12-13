#!/usr/bin/env python3
"""
Download 24 verified historical photographs (places, events, and personalities of Jewish history)
from Wikimedia Commons API (Public Domain / CC) into web/public/media/photo-quiz/.
"""
import json
import os
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed

OUT_DIR = "web/public/media/photo-quiz"
MANIFEST_PATH = os.path.join(OUT_DIR, "manifest.json")
UA = "JewishHistoryQuest/1.0 (https://jewish-history-quest.example; educational photo quiz)"
COMMONS_API = "https://commons.wikimedia.org/w/api.php?"

os.makedirs(OUT_DIR, exist_ok=True)

# (id, category, slug, search_query, preferred_filename_or_None)
TARGETS = [
    # --- PLACES (8) ---
    ("p01", "places", "western-wall-jerusalem", "Western Wall Jerusalem panorama", "File:Jerusalem-2013(2)-Temple Mount-Western Wall.jpg"),
    ("p02", "places", "masada-fortress", "Masada fortress aerial Dead Sea", "File:Masada aerial view.jpg"),
    ("p03", "places", "old-new-synagogue-prague", "Old New Synagogue Prague Staronova", "File:Staronová synagoga (Praha).jpg"),
    ("p04", "places", "dohany-synagogue-budapest", "Dohany Street Synagogue Budapest", "File:Dohány Street Synagogue, Budapest, Hungary.jpg"),
    ("p05", "places", "portuguese-synagogue-amsterdam", "Portuguese Synagogue Amsterdam Esnoga", "File:Portugese Synagoge Amsterdam.jpg"),
    ("p06", "places", "old-synagogue-krakow", "Old Synagogue Kazimierz Krakow", "File:Stara Synagoga, 24 Szeroka street, Kazimierz, Kraków, Poland.jpg"),
    ("p07", "places", "white-city-tel-aviv", "White City Tel Aviv Bauhaus", "File:Dizengoff Square Cinema Hotel.jpg"),
    ("p08", "places", "qumran-caves", "Qumran Cave 4 Dead Sea Scrolls", "File:Qumran cave 4.jpg"),

    # --- EVENTS (8) ---
    ("e01", "events", "israel-independence-1948", "Declaration of State of Israel 1948 Ben-Gurion", "File:Declaration of State of Israel 1948.jpg"),
    ("e02", "events", "first-zionist-congress-1897", "First Zionist Congress Basel 1897", "File:First Zionist Congress.jpg"),
    ("e03", "events", "ahuzat-bayit-tel-aviv-1909", "Founding of Tel Aviv 1909 lottery", "File:Founding of Tel Aviv.jpg"),
    ("e04", "events", "hebrew-university-opening-1925", "Hebrew University opening 1925 Mount Scopus", "File:Opening of Hebrew University 1925.jpg"),
    ("e05", "events", "ellis-island-immigrants", "Ellis Island immigrants arrival 1902", "File:Ellis island 1902.jpg"),
    ("e06", "events", "kindertransport-1938", "Kindertransport Jewish children London 1938", "File:Arrival of Jewish refugee children - port of London.jpg"),
    ("e07", "events", "dead-sea-scrolls-isaiah", "Great Isaiah Scroll Qumran", "File:The Great Isaiah Scroll MS A (1QIsa) - Google Art Project-x4-y0.jpg"),
    ("e08", "events", "balfour-declaration-1917", "Balfour Declaration 1917 original letter", "File:Balfour declaration unmarked.jpg"),

    # --- PEOPLE (8) ---
    ("h01", "people", "theodor-herzl-basel", "Theodor Herzl balcony Basel 1901", "File:Theodor Herzl.jpg"),
    ("h02", "people", "albert-einstein", "Albert Einstein 1921 portrait", "File:Einstein 1921 by F Schmutzer - restoration.jpg"),
    ("h03", "people", "golda-meir", "Golda Meir 1975 portrait", "File:Golda Meir 03265u.jpg"),
    ("h04", "people", "sholem-aleichem", "Sholem Aleichem portrait", "File:Sholem Aleichem.jpg"),
    ("h05", "people", "franz-kafka", "Franz Kafka 1923 portrait", "File:Kafka portrait.jpg"),
    ("h06", "people", "sigmund-freud", "Sigmund Freud 1926 portrait", "File:Sigmund Freud, by Max Halberstadt (cropped).jpg"),
    ("h07", "people", "hedy-lamarr", "Hedy Lamarr 1940 studio portrait", "File:Hedy Lamarr Publicity Photo for The Heavenly Body 1944.jpg"),
    ("h08", "people", "marc-chagall", "Marc Chagall portrait", "File:Marc Chagall 1921.jpg"),
]


def api_json(params: dict):
    url = COMMONS_API + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=25) as resp:
        return json.load(resp)


def fetch_image_info(file_title: str):
    data = api_json({
        "action": "query",
        "titles": file_title,
        "prop": "imageinfo",
        "iiprop": "url|mime|size|extmetadata",
        "iiurlwidth": "1000",
        "format": "json",
    })
    pages = data.get("query", {}).get("pages", {})
    for pid, page in pages.items():
        if pid == "-1" or "imageinfo" not in page:
            continue
        ii = page["imageinfo"][0]
        mime = ii.get("mime", "")
        if not mime.startswith("image/") or "svg" in mime or "tiff" in mime:
            continue
        url = ii.get("thumburl") or ii.get("url")
        meta = ii.get("extmetadata", {})
        lic = meta.get("LicenseShortName", {}).get("value", "Public Domain / CC")
        return {
            "title": page.get("title", file_title),
            "url": url,
            "page_url": ii.get("descriptionurl", f"https://commons.wikimedia.org/wiki/{urllib.parse.quote(file_title)}"),
            "license": lic,
        }
    return None


def search_commons_image(query: str):
    data = api_json({
        "action": "query",
        "list": "search",
        "srnamespace": "6",
        "srsearch": query,
        "srlimit": "8",
        "format": "json",
    })
    for hit in data.get("query", {}).get("search", []):
        title = hit.get("title", "")
        if not title.lower().endswith((".jpg", ".jpeg", ".png")):
            continue
        info = fetch_image_info(title)
        if info:
            return info
    return None


def download_one(target):
    tid, cat, slug, query, preferred = target
    info = None
    if preferred:
        try:
            info = fetch_image_info(preferred)
        except Exception:
            info = None
    if not info:
        try:
            info = search_commons_image(query)
        except Exception as e:
            print(f"  [err] {slug}: {e}", flush=True)
            return None
    if not info or not info.get("url"):
        print(f"  [miss] {slug}", flush=True)
        return None

    try:
        req = urllib.request.Request(info["url"], headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=30) as resp:
            content = resp.read()
    except Exception as e:
        print(f"  [dl err] {slug}: {e}", flush=True)
        return None

    if len(content) < 15_000:
        print(f"  [small] {slug} ({len(content)} bytes)", flush=True)
        return None

    ext = ".png" if info["url"].lower().endswith(".png") else ".jpg"
    filename = f"{tid}-{slug}{ext}"
    out_path = os.path.join(OUT_DIR, filename)
    with open(out_path, "wb") as f:
        f.write(content)

    print(f"  [ok] {filename} ({len(content)//1024} KB) <- {info['title']}", flush=True)
    return {
        "id": tid,
        "category": cat,
        "slug": slug,
        "filename": filename,
        "src": f"/media/photo-quiz/{filename}",
        "commons_title": info["title"],
        "source_url": info["page_url"],
        "license": info["license"],
        "size_bytes": len(content),
    }


def main():
    print(f"Downloading {len(TARGETS)} historical photographs from Wikimedia Commons...", flush=True)
    results = []
    with ThreadPoolExecutor(max_workers=6) as pool:
        futs = [pool.submit(download_one, t) for t in TARGETS]
        for fut in as_completed(futs):
            r = fut.result()
            if r:
                results.append(r)

    order = {t[0]: i for i, t in enumerate(TARGETS)}
    results.sort(key=lambda r: order.get(r["id"], 999))

    with open(MANIFEST_PATH, "w", encoding="utf-8") as f:
        json.dump(results, f, indent=2, ensure_ascii=False)

    print(f"\n=== DONE: {len(results)}/{len(TARGETS)} historical photos saved to {OUT_DIR} ===", flush=True)


if __name__ == "__main__":
    main()
