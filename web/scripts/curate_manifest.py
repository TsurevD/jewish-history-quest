import json
import os

MANIFEST_PATH = "web/public/media/klezmer/manifest.json"
OUT_DIR = "web/public/media/klezmer"

with open(MANIFEST_PATH, encoding="utf-8") as f:
    data = json.load(f)

bad_substrings = (
    "kangaroo",
    "none legible",
    "maurice elwin",
    "greg & caridwen",
    "sing along with mickele",
    "sophie tucker collection",
)

clean = []
seen_titles = set()
seen_files = set()

for item in data:
    fn = item.get("filename", "")
    t = str(item.get("title", "")).strip()
    tl = t.lower().strip('" ')
    if fn in seen_files:
        continue
    if any(b in tl for b in bad_substrings) or (len(clean) >= 16 and tl in seen_titles):
        fp = os.path.join(OUT_DIR, fn)
        if os.path.exists(fp):
            os.remove(fp)
        continue
    seen_files.add(fn)
    seen_titles.add(tl)
    clean.append(item)

with open(MANIFEST_PATH, "w", encoding="utf-8") as f:
    json.dump(clean, f, indent=2, ensure_ascii=False)

print(f"Clean unique tracks: {len(clean)}")
for i, x in enumerate(clean, 1):
    if i > 16:
        print(f"{i:02d} | {x['filename']} | {x['title']} | {x.get('performer', '')} | {x.get('year', '')} | {x.get('orig_name', '')}")
