#!/usr/bin/env python3
"""Verify exact count = 50 in all 6 rubrics + check for spoilers and duplicate options."""
import re
from pathlib import Path

DIR = Path(__file__).resolve().parents[2] / "web" / "src" / "lib" / "rubrics"

for fname in ("cuisine.ts", "words.ts", "cinema.ts", "calendar.ts", "inventions.ts", "parasha.ts", "israel.ts"):
    text = (DIR / fname).read_text(encoding="utf-8")
    blocks = re.findall(
        r'id:\s*"([^"]+)"[\s\S]*?prompt:\s*"([^"]+)"[\s\S]*?options:\s*\[([^\]]+)\][\s\S]*?correctIndex:\s*(\d+)',
        text,
    )
    leaks, dups = [], []
    for qid, prompt, opts_raw, ci_s in blocks:
        opts = re.findall(r'"([^"]+)"', opts_raw)
        ci = int(ci_s)
        if len(opts) != 4 or len(set(o.lower() for o in opts)) < 4:
            dups.append((qid, len(opts)))
        ans = opts[ci] if 0 <= ci < len(opts) else ""
        clean = re.sub(r"\([^)]*\)|«|»", "", ans).strip()
        if len(clean) >= 6 and clean.lower() in prompt.lower():
            leaks.append((qid, ans, prompt[:80]))
    print(f"{fname}: {len(blocks)} questions | dups={len(dups)} | leaks={len(leaks)}")
    for l in leaks:
        print("  LEAK:", l)

myths = (DIR / "myths.ts").read_text(encoding="utf-8")
cards = re.findall(r'id:\s*"(mf-[^"]+)"', myths)
print(f"myths.ts: {len(cards)} cards")
