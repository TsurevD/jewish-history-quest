#!/usr/bin/env python3
"""Deep inspection of ALL 371 questions in photo-quiz-moments-500.json to classify every defective,
illogical, poorly translated, truncated, off-topic, or text-spoiling item.
"""
import json, re
from pathlib import Path

WEB = Path(__file__).resolve().parents[2] / "web"
data = json.loads((WEB / "src" / "data" / "photo-quiz-moments-500.json").read_text(encoding="utf-8"))

BAD_PATTERNS = [
    ("latin_3plus", re.compile(r"[A-Za-z]{3,}")),
    ("unclosed_paren", re.compile(r"\([^)]*$")),
    ("orphan_close_paren", re.compile(r"^[^(]*\)")),
    ("stuck_digits", re.compile(r"[а-яА-ЯёЁ]\d{4}[а-яА-ЯёЁ]|\d{4}[а-яА-ЯёЁ]")),
    ("trailing_num", re.compile(r"(?:\s-\s*\d+|\s\d{1,2}\s*$|-\d+$)")),
    ("offtopic_or_junk", re.compile(r"(саентолог|экслибрис|углеродн|обрезка стр|книгу холли|книга холли|адрес древнего|письмо$|документ|карта|флаг|логотип|билет|сертификат|табличка|вывеска|надгроби|могил|плакат|афиша|марка|открытка|коллаж|схема)", re.I)),
    ("too_generic", re.compile(r"^(тель-авив|иерусалим|старый город иерусалима|израиль|синагога|евреи|штетл|кибуц|яффо|хайфа)$", re.I)),
    ("too_short", re.compile(r"^.{1,5}$")),
    ("too_long", re.compile(r"^.{78,}$")),
]

flagged = []
for pack in data:
    for q in pack["questions"]:
        ans = q["options"][q["correctIndex"]]
        reasons = []
        for name, pat in BAD_PATTERNS:
            if pat.search(ans):
                reasons.append(f"ans:{name}")
        # Also check distractors for latin/unclosed/junk
        for i, o in enumerate(q["options"]):
            if i == q["correctIndex"]:
                continue
            for name in ("latin_3plus", "unclosed_paren", "stuck_digits", "offtopic_or_junk"):
                pat = dict(BAD_PATTERNS)[name]
                if pat.search(o):
                    reasons.append(f"opt{i}:{name}")
        if reasons:
            flagged.append((pack["id"], q["id"], ans, sorted(set(reasons)), q["imageSrc"]))

print(f"Total flagged in moments-500: {len(flagged)} / {sum(len(p['questions']) for p in data)}")
by_reason = {}
for _, _, _, rs, _ in flagged:
    for r in rs:
        by_reason[r] = by_reason.get(r, 0) + 1
print("Counts by reason:", sorted(by_reason.items(), key=lambda x: -x[1]))
print("\nSample flagged (first 60):")
for item in flagged[:60]:
    print(f"  [{item[0]}] {item[1]} | {item[2]} | {item[3]}")
