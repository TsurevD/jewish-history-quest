#!/usr/bin/env python3
"""Convert the 10 generated Vayigash storybook illustrations to optimized WebP in web/public/media/parasha/vayigash/."""
from pathlib import Path
from PIL import Image

ART = Path(r"C:\Users\tsure\.gemini\antigravity\brain\8ee6b73a-cfc9-49ed-83d0-4a8198517ca6")
OUT = Path(__file__).resolve().parents[2] / "web" / "public" / "media" / "parasha" / "vayigash"
OUT.mkdir(parents=True, exist_ok=True)

MAPPING = [
    ("01_judah_pleads_1797360390010.jpg", "01-judah-pleads.webp"),
    ("02_joseph_reveals_v2_1797360408943.jpg", "02-joseph-reveals.webp"),
    ("03_wagons_jacob_1797360383822.jpg", "03-wagons-jacob.webp"),
    ("04_serach_harp_1797360383437.jpg", "04-serach-harp.webp"),
    ("05_goshen_reunion_1797360381991.jpg", "05-goshen-reunion.webp"),
    ("06_beersheva_night_1797360404930.jpg", "06-beersheva-night.webp"),
    ("07_yeshiva_goshen_1797360413123.jpg", "07-yeshiva-goshen.webp"),
    ("08_jacob_blesses_pharaoh_1797360404619.jpg", "08-jacob-blesses-pharaoh.webp"),
    ("09_joseph_granaries_1797360406370.jpg", "09-joseph-granaries.webp"),
    ("10_two_sticks_haftarah_1797360415991.jpg", "10-two-sticks-haftarah.webp"),
]

for src_name, dst_name in MAPPING:
    src = ART / src_name
    dst = OUT / dst_name
    img = Image.open(src).convert("RGB")
    if img.width > 960:
        ratio = 960 / img.width
        img = img.resize((960, max(1, int(img.height * ratio))), Image.LANCZOS)
    img.save(dst, format="WEBP", quality=84, method=6)
    print(f"[OK] {dst_name} ({img.width}x{img.height}, {dst.stat().st_size // 1024} KB)")
