#!/usr/bin/env python3
"""
Clean, deduplicate, and translate all 10 "Места и моменты" packs in
web/src/data/photo-quiz-moments-500.json into natural Russian:
- Strips hex hashes, PikiWiki/Avney Moreshet/Flickr/GPO/Israel IDs and numeric suffixes
- Deduplicates near-identical captions (e.g. multiple angles of the same monument)
- Translates every English/Polish/German/Hebrew caption & explanation into Russian
- Rebuilds 4 distinct, non-overlapping Russian options per question (balanced A/B/C/D)
"""
import hashlib
import json
import os
import random
import re
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed

JSON_PATH = "web/src/data/photo-quiz-moments-500.json"
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"


def strip_archive_noise(text: str) -> str:
    s = text.strip()
    # Remove file extensions
    s = re.sub(r"\.(jpg|jpeg|png|webp|gif)\b", "", s, flags=re.I)
    # Remove PikiWiki / Avney Moreshet / Flickr / GPO / Matson / LOC / hex hashes / numeric IDs
    s = re.sub(r"\bPikiWiki\s+Israel\s*\d*\b", "", s, flags=re.I)
    s = re.sub(r"\bPikiWiki\b", "", s, flags=re.I)
    s = re.sub(r"\bAvney\s+Moreshet\b", "", s, flags=re.I)
    s = re.sub(r"\bFlickr\b\s*[-–:]?\s*", "", s, flags=re.I)
    s = re.sub(r"\bGovernment\s+Press\s+Office\s*(\(GPO\))?\b", "", s, flags=re.I)
    s = re.sub(r"\bGPO\b\s*[-–:]?\s*", "", s, flags=re.I)
    s = re.sub(r"\bMatson\s+Collection\b", "", s, flags=re.I)
    s = re.sub(r"\bLOC\s+[a-z0-9.\-]+\b", "", s, flags=re.I)
    s = re.sub(r"\bD\d{3,}-\d{2,}\b", "", s, flags=re.I)
    # Remove trailing hex hashes (6-12 hex chars) or long numeric IDs
    s = re.sub(r"\b[0-9a-f]{7,}\b", "", s, flags=re.I)
    s = re.sub(r"\b\d{5,}\b", "", s)
    # Remove leading archive numbers like "108798 " or "001 "
    s = re.sub(r"^\s*\d{2,}\s*[-–._]?\s*", "", s)
    # Remove trailing numbering like " 01", " - 2", " (3)"
    s = re.sub(r"\s*[\(\[]?\s*\d{1,3}\s*[\)\]]?\s*$", "", s)
    s = re.sub(r"\s*[-–_,;:]+\s*$", "", s)
    s = re.sub(r"^\s*[-–_,;:]+\s*", "", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


def has_latin(text: str) -> bool:
    return bool(re.search(r"[A-Za-z]{3,}", text))


def translate_to_ru(text: str) -> str:
    text = text.strip()
    if not text or not has_latin(text):
        return text
    url = (
        "https://translate.googleapis.com/translate_a/single?"
        + urllib.parse.urlencode({"client": "gtx", "sl": "auto", "tl": "ru", "dt": "t", "q": text})
    )
    for attempt in range(3):
        try:
            time.sleep(0.08 + attempt * 0.4)
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=15) as resp:
                data = json.load(resp)
            parts = [seg[0] for seg in data[0] if seg and seg[0]]
            res = "".join(parts).strip()
            if res:
                # Capitalize first letter
                return res[0].upper() + res[1:] if len(res) > 1 else res.upper()
        except Exception:
            continue
    return text


def normalize_key(text: str) -> str:
    """Fuzzy dedup key so two angles of the same monument don't both enter the pack."""
    k = re.sub(r"[^а-яёa-z0-9]+", " ", text.lower()).strip()
    words = [w for w in k.split() if len(w) > 2]
    return " ".join(words[:5])


def main():
    with open(JSON_PATH, encoding="utf-8") as f:
        packs = json.load(f)

    # Collect unique raw items per pack after noise stripping & deduplication
    cleaned_packs = []
    strings_to_translate = set()

    for pack in packs:
        seen_keys = set()
        kept = []
        for q in pack["questions"]:
            raw_ans = q["options"][q["correctIndex"]]
            clean_ans = strip_archive_noise(raw_ans)
            if len(clean_ans) < 5:
                continue
            key = normalize_key(clean_ans)
            if not key or key in seen_keys:
                continue
            seen_keys.add(key)

            # Extract raw explanation without the duplicated prefix
            raw_expl = strip_archive_noise(q.get("explanation", ""))
            if len(raw_expl) > 240:
                raw_expl = raw_expl[:237].rsplit(" ", 1)[0] + "…"

            kept.append({
                "orig_q": q,
                "clean_ans": clean_ans,
                "raw_expl": raw_expl,
            })
            strings_to_translate.add(clean_ans)
            if raw_expl and raw_expl != clean_ans:
                strings_to_translate.add(raw_expl)

        cleaned_packs.append((pack, kept))

    print(f"Translating {len(strings_to_translate)} unique captions/descriptions into Russian...", flush=True)
    tr_map = {}
    items_list = sorted(strings_to_translate)
    with ThreadPoolExecutor(max_workers=8) as pool:
        futs = {pool.submit(translate_to_ru, s): s for s in items_list}
        done = 0
        for fut in as_completed(futs):
            src = futs[fut]
            tr_map[src] = fut.result()
            done += 1
            if done % 100 == 0:
                print(f"  ... translated {done}/{len(items_list)}", flush=True)

    # Rebuild packs with 100% Russian, strictly unique options
    final_packs = []
    total_q = 0
    for p_idx, (pack, kept) in enumerate(cleaned_packs, 1):
        # Second pass dedup on Russian translations
        ru_items = []
        seen_ru = set()
        for it in kept:
            ru_ans = tr_map.get(it["clean_ans"], it["clean_ans"]).strip(" .,-–")
            if len(ru_ans) > 85:
                ru_ans = ru_ans[:82].rsplit(" ", 1)[0] + "…"
            rk = normalize_key(ru_ans)
            if not rk or rk in seen_ru or len(ru_ans) < 4:
                continue
            seen_ru.add(rk)
            ru_expl = tr_map.get(it["raw_expl"], ru_ans)
            ru_items.append({
                "q": it["orig_q"],
                "ru_ans": ru_ans,
                "ru_expl": ru_expl,
            })

        if len(ru_items) < 4:
            continue

        all_ru_answers = [x["ru_ans"] for x in ru_items]
        new_questions = []
        for q_idx, x in enumerate(ru_items):
            q = x["q"]
            seed = int(hashlib.md5(f"{pack['id']}-{q['imageSrc']}".encode()).hexdigest()[:8], 16)
            rng = random.Random(seed)
            # Pick 3 distractors that don't share the first 2 words with the correct answer
            ans_prefix = " ".join(x["ru_ans"].lower().split()[:2])
            pool_wrong = [
                a for a in all_ru_answers
                if a != x["ru_ans"] and " ".join(a.lower().split()[:2]) != ans_prefix
            ]
            if len(pool_wrong) < 3:
                pool_wrong = [a for a in all_ru_answers if a != x["ru_ans"]]
            wrong = rng.sample(pool_wrong, 3)
            correct_pos = q_idx % 4
            opts = wrong[:]
            opts.insert(correct_pos, x["ru_ans"])

            year = q.get("photoYear", "Архивный снимок")
            expl = x["ru_expl"]
            if not expl.lower().startswith(x["ru_ans"][:15].lower()):
                expl = f"{x['ru_ans']} ({year}). {expl}"

            new_questions.append({
                "id": f"mom-{p_idx:02d}-{q_idx+1:02d}",
                "imageSrc": q["imageSrc"],
                "imageAlt": q["imageAlt"],
                "photoYear": year,
                "photoLocation": q["photoLocation"],
                "prompt": q["prompt"],
                "options": opts,
                "correctIndex": correct_pos,
                "difficulty": q["difficulty"],
                "explanation": expl,
                "sourceLabel": q["sourceLabel"],
            })

        total_q += len(new_questions)
        final_packs.append({
            "id": pack["id"],
            "title": pack["title"],
            "subtitle": f"{len(new_questions)} архивных фото · {pack['badge']}",
            "description": pack["description"],
            "badge": pack["badge"],
            "coverSrc": new_questions[0]["imageSrc"],
            "timerSeconds": pack["timerSeconds"],
            "questions": new_questions,
        })
        print(f"  Pack '{pack['title']}': {len(new_questions)} clean Russian photo questions", flush=True)

    with open(JSON_PATH, "w", encoding="utf-8") as f:
        json.dump(final_packs, f, indent=2, ensure_ascii=False)

    print(f"\n=== DONE: {len(final_packs)} packs, {total_q} clean Russian questions saved to {JSON_PATH} ===", flush=True)


if __name__ == "__main__":
    main()
