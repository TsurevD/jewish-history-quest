#!/usr/bin/env python3
"""Comprehensive audit of ALL quiz questions and images for:
1. Spoilers in prompts (answer text leaked in prompt)
2. Duplicate or near-duplicate options
3. Leftover English / technical IDs / weird noise in options or prompts
4. Suspicious image filenames (plaques, signs, book covers, posters, stamps, text pages, maps) that visibly spoil the answer
5. Main DB riddles (self-spoiling, duplicate options, mismatched correct_option_index)
6. Klezmer quiz questions (answer leaked in prompt or duplicate options)
"""
import json
import re
import sqlite3
from pathlib import Path
from difflib import SequenceMatcher

ROOT = Path(__file__).resolve().parents[2]
WEB = ROOT / "web"

STOPWORDS = {
    "в", "во", "на", "и", "с", "со", "по", "из", "от", "до", "для", "при", "над", "под", "без",
    "или", "как", "что", "это", "этот", "эта", "эти", "его", "её", "их", "год", "году", "года",
    "век", "века", "веке", "город", "городе", "города", "фото", "фотографии", "снимок", "синагога",
    "синагоги", "еврейский", "еврейская", "еврейское", "еврейские", "еврейских", "израиль", "израиля",
    "иерусалим", "иерусалиме", "тель-авив", "старый", "новый", "новая", "большая", "малая",
    "исторический", "историческая", "памятник", "улица", "площадь", "дом", "музей", "кладбище",
    "the", "of", "in", "at", "on", "to", "for", "and", "or", "a", "an", "by", "from", "with",
}

SUSPICIOUS_IMG_WORDS = [
    "plaque", "sign", "poster", "cover", "stamp", "title", "logo", "banner", "ticket",
    "certificate", "newspaper", "frontpage", "book", "brochure", "flyer", "leaflet",
    "inscription", "shלט", "שלט", "tablet", "memorial-text", "memorial_text", "board",
    "map", "diagram", "chart", "grave", "tombstone", "headstone", "epitaph", "commemorative",
    "billboard", "notice", "announcement", "card", "postcard", "document", "letter", "page",
]


def norm_words(s: str) -> set[str]:
    words = re.findall(r"[а-яёa-z0-9]{4,}", s.lower())
    return {w for w in words if w not in STOPWORDS}


def has_latin_noise(s: str) -> bool:
    # Flag if >= 3 consecutive latin words or technical codes
    if re.search(r"[A-Za-z]{3,}\s+[A-Za-z]{3,}\s+[A-Za-z]{3,}", s):
        return True
    if re.search(r"\b[0-9a-f]{6,}\b", s.lower()):
        return True
    if re.search(r"(pikiwiki|avney|moreshet|wikimedia|commons|flickr|dsc\d|img\d|\.jpg|\.png|\.webp)", s.lower()):
        return True
    return False


def audit_photo_file(path: Path, label: str):
    data = json.loads(path.read_text(encoding="utf-8"))
    packs = data if isinstance(data, list) else data.get("packs", [])
    issues = {
        "prompt_leaks_answer": [],
        "dup_or_similar_options": [],
        "latin_or_noise_options": [],
        "suspicious_text_images": [],
        "alt_leaks_answer": [],
        "bad_option_count_or_index": [],
        "missing_image_file": [],
    }
    total_q = 0
    for pack in packs:
        for q in pack.get("questions", []):
            total_q += 1
            qid = q.get("id", "?")
            opts = q.get("options", [])
            ci = q.get("correctIndex", -1)
            prompt = q.get("prompt", "")
            img = q.get("imageSrc", "")
            alt = q.get("imageAlt", "")

            if len(opts) != 4 or not (0 <= ci < len(opts)):
                issues["bad_option_count_or_index"].append((pack["id"], qid, len(opts), ci))
                continue

            ans = opts[ci]

            # 1. Missing image file on disk
            if img.startswith("/"):
                disk_p = WEB / "public" / img.lstrip("/")
                if not disk_p.exists():
                    issues["missing_image_file"].append((pack["id"], qid, img))

            # 2. Prompt leaks answer
            ans_w = norm_words(ans)
            prompt_w = norm_words(prompt)
            overlap = ans_w & prompt_w
            if overlap and (len(overlap) >= 2 or (len(ans_w) == 1 and len(overlap) == 1)):
                issues["prompt_leaks_answer"].append((pack["id"], qid, ans, prompt[:80], sorted(overlap)))

            # 3. Duplicate or near-duplicate options
            for i in range(len(opts)):
                for j in range(i + 1, len(opts)):
                    o1, o2 = opts[i].strip().lower(), opts[j].strip().lower()
                    ratio = SequenceMatcher(None, o1, o2).ratio()
                    if o1 == o2 or ratio >= 0.80:
                        issues["dup_or_similar_options"].append((pack["id"], qid, opts[i], opts[j], round(ratio, 2)))

            # 4. Latin or technical noise in options
            for o in opts:
                if has_latin_noise(o):
                    issues["latin_or_noise_options"].append((pack["id"], qid, o))

            # 5. Suspicious image filename (signs/plaques/posters/covers/maps/stamps)
            img_lower = img.lower()
            hit_kw = [kw for kw in SUSPICIOUS_IMG_WORDS if kw in img_lower]
            if hit_kw:
                issues["suspicious_text_images"].append((pack["id"], qid, img, ans, hit_kw))

            # 6. imageAlt leaks answer
            if ans.lower() in alt.lower() and len(ans) >= 4:
                issues["alt_leaks_answer"].append((pack["id"], qid, ans, alt))

    print(f"\n=== PHOTO QUIZ: {label} ({total_q} questions across {len(packs)} packs) ===")
    for k, v in issues.items():
        print(f"  {k}: {len(v)}")
        for sample in v[:8]:
            print(f"    - {sample}")
    return issues


def audit_db_riddles():
    con = sqlite3.connect(WEB / "var" / "jhq.db")
    cur = con.cursor()
    rows = list(cur.execute("""
        SELECT r.riddle_id, r.person_id, r.question, r.options_json, r.correct_option_index, r.correct_answer, p.full_name
        FROM riddles r
        LEFT JOIN persons p ON p.id = r.person_id
        WHERE r.publication_status = 'published'
    """))
    con.close()

    leaks = []
    dups = []
    bad_idx = []
    mismatch = []
    for rid, pid, q, opts_json, ci, ans, full_name in rows:
        try:
            opts = json.loads(opts_json or "[]")
        except Exception:
            opts = []
        if len(opts) < 2 or ci is None or not (0 <= ci < len(opts)):
            bad_idx.append((rid, len(opts), ci))
            continue
        if len(set(o.strip().lower() for o in opts)) < len(opts):
            dups.append((rid, opts))
        if ans and opts[ci].strip().lower() != ans.strip().lower():
            # Check if ans is a substring or totally different
            if ans.strip().lower() not in opts[ci].strip().lower() and opts[ci].strip().lower() not in ans.strip().lower():
                mismatch.append((rid, ans, opts[ci]))
        # Check if question leaks the exact correct option (for multi-char answers >= 5 chars)
        correct_opt = opts[ci].strip()
        if len(correct_opt) >= 5 and correct_opt.lower() in q.lower():
            leaks.append((rid, correct_opt, q[:90]))
        elif full_name and correct_opt.lower() == full_name.lower():
            # Check surname leak in question
            parts = [w for w in re.findall(r"[А-ЯЁа-яё]{5,}", full_name)]
            if parts and parts[-1].lower() in q.lower():
                leaks.append((rid, f"surname:{parts[-1]}", q[:90]))

    print(f"\n=== MAIN DB RIDDLES ({len(rows)} published riddles) ===")
    print(f"  bad_idx: {len(bad_idx)}")
    for s in bad_idx[:5]: print("   ", s)
    print(f"  dup_options: {len(dups)}")
    for s in dups[:8]: print("   ", s)
    print(f"  answer_mismatch: {len(mismatch)}")
    for s in mismatch[:8]: print("   ", s)
    print(f"  prompt_leaks_answer: {len(leaks)}")
    for s in leaks[:12]: print("   ", s)


def audit_klezmer():
    for fname in ("klezmer-quizzes.ts", "klezmer-extra-quizzes.ts"):
        p = WEB / "src" / "lib" / fname
        if not p.exists():
            continue
        text = p.read_text(encoding="utf-8")
        blocks = re.findall(r'id:\s*"([^"]+)"[\s\S]*?prompt:\s*"([^"]+)"[\s\S]*?options:\s*\[([^\]]+)\][\s\S]*?correctIndex:\s*(\d+)', text)
        leaks = []
        dups = []
        for qid, prompt, opts_raw, ci_s in blocks:
            opts = re.findall(r'"([^"]+)"', opts_raw)
            ci = int(ci_s)
            if len(set(o.lower() for o in opts)) < len(opts):
                dups.append((qid, opts))
            if 0 <= ci < len(opts):
                ans = opts[ci]
                clean_ans = re.sub(r"\([^)]*\)", "", ans).strip()
                if len(clean_ans) >= 5 and clean_ans.lower() in prompt.lower():
                    leaks.append((qid, ans, prompt[:90]))
        print(f"\n=== KLEZMER: {fname} ({len(blocks)} questions) ===")
        print(f"  dup_options: {len(dups)}")
        for s in dups[:5]: print("   ", s)
        print(f"  prompt_leaks_answer: {len(leaks)}")
        for s in leaks[:10]: print("   ", s)


if __name__ == "__main__":
    audit_photo_file(WEB / "src" / "data" / "photo-quiz-200.json", "photo-quiz-200.json (curated)")
    audit_photo_file(WEB / "src" / "data" / "photo-quiz-moments-500.json", "photo-quiz-moments-500.json (moments)")
    audit_klezmer()
    audit_db_riddles()
