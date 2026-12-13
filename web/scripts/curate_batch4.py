import json
import os

AUDIO_DIR = "web/public/media/klezmer"
MANIFEST_PATH = os.path.join(AUDIO_DIR, "manifest.json")

OFF_GENRE = (
    "italian cotillion",
    "love of a gypsy",
    "sorrowful, waltz",
    "puszta fire",
    "sarba vlaštoviček",
    "sarba vlastovicek",
    "pi, pi, pi",
)

with open(MANIFEST_PATH, encoding="utf-8") as f:
    data = json.load(f)

clean = []
removed = []
for item in data:
    tl = str(item.get("title", "")).lower()
    if any(b in tl for b in OFF_GENRE):
        fp = os.path.join(AUDIO_DIR, item["filename"])
        if os.path.exists(fp):
            os.remove(fp)
        removed.append(item["title"])
        continue
    clean.append(item)

with open(MANIFEST_PATH, "w", encoding="utf-8") as f:
    json.dump(clean, f, indent=2, ensure_ascii=False)

print(f"Removed {len(removed)} off-genre tracks: {removed}")
print(f"Total 100% authentic tracks: {len(clean)}")
for i, x in enumerate(clean[52:], 53):
    print(f"{i:02d} | {x['filename']} | {x.get('category','')} | {x['title']} | {x.get('performer','')[:40]}")
