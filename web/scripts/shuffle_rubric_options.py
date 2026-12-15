#!/usr/bin/env python3
"""Physically shuffle options and update correctIndex across all 7 rubric .ts files
so correct answers are evenly distributed across indices 0, 1, 2, 3 in source data as well.
"""
import random
import re
from pathlib import Path

DIR = Path(__file__).resolve().parents[2] / "web" / "src" / "lib" / "rubrics"
FILES = ["cuisine.ts", "words.ts", "cinema.ts", "calendar.ts", "inventions.ts", "parasha.ts", "israel.ts"]

BLOCK_RE = re.compile(
    r'(options:\s*\[)([\s\S]*?)(\],\s*\n\s*correctIndex:\s*)(\d+)',
)


def parse_ts_strings(raw: str) -> list[str]:
    return re.findall(r'"((?:[^"\\]|\\.)*)"', raw)


def main():
    rng = random.Random(20261215)
    for fname in FILES:
        p = DIR / fname
        text = p.read_text(encoding="utf-8")
        dist = {0: 0, 1: 0, 2: 0, 3: 0}
        count = 0

        def repl(m: re.Match) -> str:
            nonlocal count
            prefix, opts_body, mid, ci_s = m.group(1), m.group(2), m.group(3), m.group(4)
            opts = parse_ts_strings(opts_body)
            ci = int(ci_s)
            if len(opts) != 4 or not (0 <= ci < 4):
                return m.group(0)
            indexed = [(o, i == ci) for i, o in enumerate(opts)]
            rng.shuffle(indexed)
            new_ci = next(i for i, (_, ok) in enumerate(indexed) if ok)
            dist[new_ci] += 1
            count += 1
            multiline = "\n" in opts_body
            if multiline:
                inner = "\n" + "".join(f'          "{o}",\n' for o, _ in indexed) + "        "
            else:
                inner = ", ".join(f'"{o}"' for o, _ in indexed)
            return f"{prefix}{inner}{mid}{new_ci}"

        new_text = BLOCK_RE.sub(repl, text)
        p.write_text(new_text, encoding="utf-8")
        print(f"{fname}: shuffled {count} questions -> A:{dist[0]} B:{dist[1]} C:{dist[2]} D:{dist[3]}")


if __name__ == "__main__":
    main()
