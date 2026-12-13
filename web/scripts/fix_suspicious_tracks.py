#!/usr/bin/env python3
"""
Replace non-authentic/wrong-genre tracks (10-hava-nagila.mp3 which was a Spanish Bolero radio show,
and 11-bei-mir-bist-du-schon.mp3 which was a 1959 rock-and-roll cover) with 100% authentic
Jewish / Klezmer / 78rpm recordings from Internet Archive, then clean & normalize with ffmpeg.
"""
import json
import os
import re
import subprocess
import urllib.parse
import urllib.request

AUDIO_DIR = "web/public/media/klezmer"
MANIFEST_PATH = os.path.join(AUDIO_DIR, "manifest.json")
UA = "Mozilla/5.0 (compatible; KlezmerFixer/1.0)"
BASE_URL = "https://archive.org/advancedsearch.php?"

FORBIDDEN = (
    "bolero", "latin", "spanish", "salsa", "mambo", "cha-cha", "chacha", "rumba", "tango",
    "rock", "punk", "metal", "techno", "edm", "remix", "disco", "rap", "hip-hop",
    "radio", "interview", "podcast", "talk", "speech", "sermon", "karaoke",
)

REPLACEMENTS = [
    (
        "10-hava-nagila.mp3",
        '("Hava Nagila" OR "Havah Nagilah") AND (klezmer OR jewish OR israeli OR hora OR yiddish OR collection:78rpm OR "Barry Sisters" OR "Emil Decameron" OR "Benedict Silberman") AND mediatype:audio',
        r"hav+ah?.*nagil",
    ),
    (
        "11-bei-mir-bist-du-schon.mp3",
        '("Bei Mir Bist Du Schon" OR "Bei Mir Bistu Sheyn" OR "Bei Mir Bist Du Schoen") AND (collection:78rpm OR "Andrews Sisters" OR "Barry Sisters" OR klezmer OR yiddish OR "Benny Goodman" OR "Ella Fitzgerald") AND mediatype:audio',
        r"bei.*mir|bay.*mir",
    ),
]


def fetch_json(url, timeout=25):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.load(resp)


def clean_mp3(src_path: str):
    tmp = src_path + ".tmp.mp3"
    filters = ",".join([
        "silenceremove=start_periods=1:start_duration=0.15:start_threshold=-42dB",
        "highpass=f=85",
        "lowpass=f=9500",
        "adeclick=t=2.0:w=55",
        "afftdn=nf=-26:nr=10:nt=w",
        "loudnorm=I=-16:TP=-1.5:LRA=11",
        "afade=t=in:st=0:d=0.3",
        "atrim=0:90.0",
        "afade=t=out:st=87.5:d=2.5",
    ])
    cmd = [
        "ffmpeg", "-y", "-v", "error", "-i", src_path, "-vn",
        "-af", filters, "-ar", "44100", "-ac", "2", "-c:a", "libmp3lame", "-b:a", "128k", tmp,
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError(res.stderr)
    os.replace(tmp, src_path)


def find_and_replace(filename: str, query: str, rx: str):
    params = {
        "q": query,
        "fl[]": ["identifier", "title", "creator", "year"],
        "rows": "30",
        "output": "json",
    }
    data = fetch_json(BASE_URL + urllib.parse.urlencode(params, doseq=True))
    docs = data.get("response", {}).get("docs", [])
    print(f"\nSearching for {filename}: {len(docs)} candidates", flush=True)

    for doc in docs:
        ia_id = doc.get("identifier", "")
        title = str(doc.get("title") or "")
        creator = doc.get("creator", "")
        if isinstance(creator, list):
            creator = ", ".join(str(x) for x in creator)
        combined = f"{ia_id} {title} {creator}".lower()
        if any(bad in combined for bad in FORBIDDEN):
            continue
        try:
            meta = fetch_json(f"https://archive.org/metadata/{ia_id}", timeout=20)
        except Exception:
            continue
        for f in meta.get("files", []):
            name = f.get("name", "")
            low = name.lower()
            if not low.endswith(".mp3"):
                continue
            if any(bad in low for bad in FORBIDDEN):
                continue
            if not re.search(rx, low):
                continue
            try:
                sz = int(f.get("size", 0) or 0)
            except Exception:
                continue
            if not (200_000 < sz < 8_000_000):
                continue

            dl_url = f"https://archive.org/download/{ia_id}/{urllib.parse.quote(name, safe='/')}"
            try:
                req = urllib.request.Request(dl_url, headers={"User-Agent": UA})
                with urllib.request.urlopen(req, timeout=45) as resp:
                    content = resp.read()
            except Exception as e:
                print(f"  dl err {ia_id}: {e}", flush=True)
                continue
            if len(content) < 100_000 or content[:20].lstrip().startswith((b"<html", b"<!DOCTYPE")):
                continue

            out_path = os.path.join(AUDIO_DIR, filename)
            with open(out_path, "wb") as out_f:
                out_f.write(content)
            clean_mp3(out_path)
            print(f"  REPLACED {filename} <- {ia_id} / {name} | {title} ({creator}, {doc.get('year', '')})", flush=True)
            return {
                "title": title,
                "performer": str(creator),
                "year": str(doc.get("year") or ""),
                "source_url": f"https://archive.org/details/{ia_id}",
                "orig_name": name,
                "size_bytes": os.path.getsize(out_path),
            }
    print(f"  WARNING: no authentic replacement found for {filename}", flush=True)
    return None


def main():
    with open(MANIFEST_PATH, encoding="utf-8") as f:
        manifest = json.load(f)

    for fn, q, rx in REPLACEMENTS:
        info = find_and_replace(fn, q, rx)
        if info:
            for item in manifest:
                if item.get("filename") == fn:
                    item.update(info)
                    break

    with open(MANIFEST_PATH, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2, ensure_ascii=False)
    print("\nManifest updated!", flush=True)


if __name__ == "__main__":
    main()
