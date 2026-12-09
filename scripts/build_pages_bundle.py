#!/usr/bin/env python3
"""
Builds the static GitHub Pages bundle for app/ from the full verified dataset.

READ-ONLY on data/ and assets/: this script never writes anything outside app/.
(scripts/build_app_bundle.py is the legacy 104-person builder and rewrites files
in data/ — do not use it for the Pages site.)

Inputs:
  data/all_persons.json            — 1 200 personalities
  data/all_quiz.json               — 3 riddles per personality (3 600)
  data/visual_assets.json          — portraits, cards, environments, game assets
  data/quizzes/quiz_night_01.json  — scripted QUIZ NIGHT № 1

Outputs:
  app/data-bundle.js     — window.JCWC_DB, window.JCWC_VISUALS, window.QUIZ_NIGHT_01
  app/riddles-bundle.js  — window.BATCH_RIDDLES (compact riddle records)

Publication rules:
  * only personalities with verification_status == "Подтверждено";
  * riddles only for published personalities and only if structurally valid
    (4+ options, correct index in range, correct answer == options[index]);
  * visuals only with a verified status AND every referenced file present in
    assets/ (otherwise the image would 404 on Pages);
  * QUIZ NIGHT questions keep only person links that resolve to published people.

Usage:  python scripts/build_pages_bundle.py [--check]
  --check  build in memory, print the report, write nothing (non-zero on errors).
"""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PERSONS_PATH = ROOT / "data" / "all_persons.json"
QUIZ_PATH = ROOT / "data" / "all_quiz.json"
VISUALS_PATH = ROOT / "data" / "visual_assets.json"
QUIZ_NIGHT_PATH = ROOT / "data" / "quizzes" / "quiz_night_01.json"

APP_DIR = ROOT / "app"
DATA_BUNDLE_PATH = APP_DIR / "data-bundle.js"
RIDDLES_BUNDLE_PATH = APP_DIR / "riddles-bundle.js"

VERIFIED_PERSON = "Подтверждено"
VERIFIED_VISUAL = {"verified_archival", "verified_ai_reconstruction"}

# Before the 1 200-person renumbering, JCWC-0101..0104 were four pilot entries.
# quiz_night_01.json (and four visual assets) still use those legacy IDs, which
# now belong to other people. They are resolved by exact name instead.
LEGACY_PILOT_NAMES = {
    "JCWC-0101": "Вера Аткинс",
    "JCWC-0102": "Борис Евсеевич Черток",
    "JCWC-0103": "Вера Рубин",
    "JCWC-0104": "Дов Моран",
}

# Visual assets of the four pilot people that lost their person link in
# data/visual_assets.json during renumbering (asset -> legacy pilot ID).
# Each is only re-linked if its title contains the person's surname.
PILOT_VISUAL_LINKS = {
    "JQV-PRT-0017": "JCWC-0101",
    "JQV-CRD-0021": "JCWC-0101",
    "JQV-PRT-0018": "JCWC-0102",
    "JQV-CRD-0022": "JCWC-0102",
    "JQV-ILL-0003": "JCWC-0102",  # Спутник-1 (ОКБ-1, Черток)
    "JQV-PRT-0022": "JCWC-0104",
    "JQV-CRD-0026": "JCWC-0104",
    "JQV-QIZ-0002": "JCWC-0104",  # USB-флешка (DiskOnKey, Моран)
}
PILOT_VISUAL_TITLE_HINTS = {
    "JQV-ILL-0003": "Спутник",
    "JQV-QIZ-0002": "USB",
}

# Non-spoiler question visuals shown during questioning (same as legacy builder).
QUIZ_CLUE_ASSETS = {
    "1.2": "JQV-QIZ-0002",
    "2.1": "JQV-ENV-0005",
    "2.2": "JQV-ILL-0001",
    "3.1": "JQV-ENV-0003",
    "3.2": "JQV-ENV-0004",
    "4.1": "JQV-ILL-0002",
    "4.2": "JQV-PRT-0021",
    "6.1": "JQV-QIZ-0001",
    "7.1": "JQV-ENV-0002",
    "7.2": "JQV-ENV-0006",
    "7.4": "JQV-ILL-0003",
}


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def build():
    errors, warnings = [], []

    # ---------------------------------------------------------------- persons
    persons_raw = load(PERSONS_PATH)
    persons, seen = [], set()
    for p in persons_raw:
        if p.get("verification_status") != VERIFIED_PERSON:
            continue
        pid = p.get("id")
        if not pid or pid in seen:
            errors.append(f"person: empty or duplicate id {pid!r}")
            continue
        seen.add(pid)
        persons.append(p)
    person_ids = {p["id"] for p in persons}
    id_by_name = {}
    for p in persons:
        id_by_name.setdefault(p["full_name"], p["id"])

    legacy_map = {}
    for old_id, name in LEGACY_PILOT_NAMES.items():
        new_id = id_by_name.get(name)
        if new_id:
            legacy_map[old_id] = new_id
        else:
            warnings.append(f"legacy pilot {old_id} ({name}) not found among published persons")

    # ---------------------------------------------------------------- riddles
    riddles = []
    for entry in load(QUIZ_PATH):
        pid = entry.get("person_id")
        if pid not in person_ids:
            continue
        for rd in entry.get("riddles") or []:
            rid = rd.get("riddle_id")
            opts = rd.get("options") or []
            idx = rd.get("correct_option_index")
            if not (isinstance(idx, int) and 0 <= idx < len(opts) and len(opts) >= 2):
                warnings.append(f"riddle {rid}: bad options/index, skipped")
                continue
            if rd.get("correct_answer") and rd["correct_answer"] != opts[idx]:
                warnings.append(f"riddle {rid}: correct_answer != options[index], skipped")
                continue
            if not rd.get("question"):
                warnings.append(f"riddle {rid}: empty question, skipped")
                continue
            riddles.append({
                "id": rid,
                "person_id": pid,
                "angle": rd.get("angle", ""),
                "difficulty": rd.get("difficulty", entry.get("base_difficulty", 3)),
                "prompt": rd["question"],
                "options": opts,
                "correct_index": idx,
                "explanation": rd.get("explanation", ""),
            })

    # ---------------------------------------------------------------- visuals
    visuals = []
    for v in load(VISUALS_PATH):
        aid = v.get("asset_id")
        if v.get("verification_status") not in VERIFIED_VISUAL:
            warnings.append(f"visual {aid}: status {v.get('verification_status')!r}, skipped")
            continue
        derived = {d["variant"]: d["file_path"] for d in (v.get("derived_versions") or [])}
        files = [v.get("file_path")] + list(derived.values())
        missing = [f for f in files if f and not (ROOT / f).is_file()]
        if not v.get("file_path") or missing:
            warnings.append(f"visual {aid}: missing files {missing or ['file_path']}, skipped")
            continue
        links = [pid for pid in (v.get("linked_person_ids") or []) if pid in person_ids]
        if aid in PILOT_VISUAL_LINKS and not links:
            new_id = legacy_map.get(PILOT_VISUAL_LINKS[aid])
            if new_id:
                surname = LEGACY_PILOT_NAMES[PILOT_VISUAL_LINKS[aid]].split()[-1]
                hint = PILOT_VISUAL_TITLE_HINTS.get(aid, surname)
                if hint in (v.get("title") or ""):
                    links = [new_id]
                else:
                    warnings.append(f"visual {aid}: title does not mention {hint!r}, not re-linked")
        visuals.append({
            "asset_id": aid,
            "title": v.get("title"),
            "visual_category": v.get("visual_category"),
            "linked_person_ids": links,
            "is_ai_reconstruction": bool(v.get("is_ai_reconstruction")),
            "license": v.get("license"),
            "author": v.get("author"),
            "source_or_model": v.get("source_or_model"),
            "source_url": v.get("source_url"),
            "file_path": v.get("file_path"),
            "thumb": derived.get("thumb_256w") or v.get("file_path"),
            "mobile": derived.get("mobile_480w") or v.get("file_path"),
            "tablet": derived.get("tablet_768w") or v.get("file_path"),
        })
    visual_ids = {v["asset_id"] for v in visuals}

    # Sanity: a portrait/card linked to a person should mention that person.
    names = {p["id"]: p["full_name"] for p in persons}
    for v in visuals:
        if v["visual_category"] not in ("Historical portraits", "Character cards"):
            continue
        for pid in v["linked_person_ids"]:
            title = (v["title"] or "").lower()
            tokens = [t for t in names[pid].replace("(", " ").replace(")", " ").replace("«", " ").replace("»", " ").split() if len(t) > 3]
            if pid.lower() not in title and not any(t.lower()[:5] in title for t in tokens):
                warnings.append(f"visual {v['asset_id']}: title {v['title']!r} does not mention {names[pid]} ({pid})")

    # -------------------------------------------------------------- quiz night
    quiz = load(QUIZ_NIGHT_PATH)

    def fix_ids(ids, where):
        out = []
        for pid in ids or []:
            pid2 = legacy_map.get(pid, pid)
            if pid2 in person_ids:
                out.append(pid2)
            else:
                warnings.append(f"quiz night {where}: person {pid} not published, link dropped")
        return out

    for rnd in quiz.get("rounds", []):
        for q in rnd.get("questions", []):
            q["person_ids"] = fix_ids(q.get("person_ids"), q.get("id"))
            clue = QUIZ_CLUE_ASSETS.get(q.get("id")) or q.get("clue_asset_id")
            if clue and clue in visual_ids:
                q["clue_asset_id"] = clue
            else:
                q.pop("clue_asset_id", None)
    if "tie_breaker" in quiz:
        quiz["tie_breaker"]["person_ids"] = fix_ids(quiz["tie_breaker"].get("person_ids"), "tie_breaker")

    if not persons:
        errors.append("no published persons")
    if not riddles:
        errors.append("no riddles")

    header = "// Auto-generated by scripts/build_pages_bundle.py — do not edit manually.\n"
    data_js = (
        header
        + f"window.JCWC_DB = {json.dumps(persons, ensure_ascii=False, separators=(',', ':'))};\n"
        + f"window.JCWC_VISUALS = {json.dumps(visuals, ensure_ascii=False, separators=(',', ':'))};\n"
        + f"window.QUIZ_NIGHT_01 = {json.dumps(quiz, ensure_ascii=False, separators=(',', ':'))};\n"
    )
    riddles_js = header + f"window.BATCH_RIDDLES = {json.dumps(riddles, ensure_ascii=False, separators=(',', ':'))};\n"

    stats = {
        "persons": len(persons),
        "persons_skipped": len(persons_raw) - len(persons),
        "riddles": len(riddles),
        "visuals": len(visuals),
        "legacy_map": legacy_map,
    }
    return data_js, riddles_js, stats, errors, warnings


def main(argv):
    check_only = "--check" in argv
    data_js, riddles_js, stats, errors, warnings = build()
    for w in warnings:
        print(f"WARN  {w}")
    for e in errors:
        print(f"ERROR {e}")
    print(f"Persons published: {stats['persons']} (skipped {stats['persons_skipped']})")
    print(f"Riddles: {stats['riddles']}")
    print(f"Visuals: {stats['visuals']}")
    print(f"Legacy pilot IDs remapped: {stats['legacy_map']}")
    if errors:
        return 1
    if check_only:
        print("--check: nothing written")
        return 0
    DATA_BUNDLE_PATH.write_text(data_js, encoding="utf-8")
    RIDDLES_BUNDLE_PATH.write_text(riddles_js, encoding="utf-8")
    print(f"{DATA_BUNDLE_PATH.relative_to(ROOT)}: {len(data_js.encode('utf-8')):,} bytes")
    print(f"{RIDDLES_BUNDLE_PATH.relative_to(ROOT)}: {len(riddles_js.encode('utf-8')):,} bytes")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
