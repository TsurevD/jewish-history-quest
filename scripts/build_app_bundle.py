#!/usr/bin/env python3
"""
Merges data/batch_01.json (100 records, JCWC-0001..0100) with unique verified
pilot entries from data/external_backup_part2_pilot.json into data/jcwc_master.json
(104 records, JCWC-0001..0104), updates person_ids & visual links in
data/quizzes/quiz_night_01.json, creates data/visual_assets_master.json, and
rebuilds app/data-bundle.js (DB + Visuals + Quiz Night + 300 Batch-01 riddles).
"""

import json
import copy
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BATCH1_PATH = ROOT / "data" / "batch_01.json"
PILOT_P2_PATH = ROOT / "data" / "external_backup_part2_pilot.json"
VISUALS_PATH = ROOT / "data" / "visual_assets.json"
BATCH1_QUIZ_PATH = ROOT / "data" / "batch_01_quiz.json"
QUIZ_PATH = ROOT / "data" / "quizzes" / "quiz_night_01.json"

MASTER_DB_PATH = ROOT / "data" / "jcwc_master.json"
MASTER_VIS_PATH = ROOT / "data" / "visual_assets_master.json"
REMAP_PATH = ROOT / "data" / "id_remap_pilot_to_master.json"
BUNDLE_PATH = ROOT / "app" / "data-bundle.js"

# Explicit verified ID mapping from pilot jcwc_40.json -> canonical jcwc_master.json
PILOT_TO_MASTER = {
    "JCWC-0021": "JCWC-0022",  # Авраам Закуто
    "JCWC-0022": "JCWC-0024",  # Грасия Мендес Наси
    "JCWC-0023": "JCWC-0026",  # Самуэль Паллаче
    "JCWC-0024": "JCWC-0027",  # Саломоне Росси
    "JCWC-0025": "JCWC-0057",  # Людвик Заменгоф
    "JCWC-0026": "JCWC-0058",  # Владимир Хавкин
    "JCWC-0027": "JCWC-0063",  # Лина Штерн
    "JCWC-0028": "JCWC-0066",  # Эмми Нётер
    "JCWC-0029": "JCWC-0069",  # Моррис Коэн
    "JCWC-0030": "JCWC-0074",  # Дзига Вертов
    "JCWC-0031": "JCWC-0079",  # Альберт Сейбин
    "JCWC-0032": "JCWC-0081",  # Ханна Арендт
    "JCWC-0033": "JCWC-0082",  # Сулочана (Руби Майерс)
    "JCWC-0034": "JCWC-0101",  # Вера Аткинс (new)
    "JCWC-0035": "JCWC-0102",  # Борис Черток (new)
    "JCWC-0036": "JCWC-0089",  # Гертруда Белл Элайон
    "JCWC-0037": "JCWC-0091",  # Клариси Лиспектор
    "JCWC-0038": "JCWC-0092",  # Агнеш Келети
    "JCWC-0039": "JCWC-0103",  # Вера Рубин (new)
    "JCWC-0040": "JCWC-0104",  # Дов Моран (new)
}

NEW_PILOT_OLD_IDS = ["JCWC-0034", "JCWC-0035", "JCWC-0039", "JCWC-0040"]

# Link previously unlinked visual assets to the 4 newly added JCWC-0101..0104 IDs
EXTRA_VISUAL_LINKS = {
    "JQV-PRT-0017": ["JCWC-0101"],  # Вера Аткинс (портрет)
    "JQV-CRD-0021": ["JCWC-0101"],  # Вера Аткинс (карточка)
    "JQV-PRT-0018": ["JCWC-0102"],  # Борис Черток (портрет)
    "JQV-CRD-0022": ["JCWC-0102"],  # Борис Черток (карточка)
    "JQV-ILL-0003": ["JCWC-0102"],  # Спутник-1 -> Борис Черток
    "JQV-PRT-0022": ["JCWC-0104"],  # Дов Моран (портрет)
    "JQV-CRD-0026": ["JCWC-0104"],  # Дов Моран (карточка)
    "JQV-QIZ-0002": ["JCWC-0104"],  # USB-флешка -> Дов Моран
}

# Non-spoiler question visuals shown during questioning (clue / environment / portrait riddle)
QUIZ_CLUE_ASSETS = {
    "1.2": "JQV-QIZ-0002",  # USB flash drive clue
    "2.1": "JQV-ENV-0005",  # Bialystok historic center
    "2.2": "JQV-ILL-0001",  # Almanach Perpetuum tables
    "3.1": "JQV-ENV-0003",  # Renaissance Italy
    "3.2": "JQV-ENV-0004",  # 17th-century Dutch harbor
    "4.1": "JQV-ILL-0002",  # Hashirim asher li-Shlomo title page
    "4.2": "JQV-PRT-0021",  # Agnes Keleti photo riddle
    "6.1": "JQV-QIZ-0001",  # Lab bain-marie / alembic clue
    "7.1": "JQV-ENV-0002",  # Al-Andalus / Alhambra
    "7.2": "JQV-ENV-0006",  # Mid-20th-century lab
    "7.4": "JQV-ILL-0003",  # Sputnik-1 illustration
}


def remap_id(pid: str) -> str:
    return PILOT_TO_MASTER.get(pid, pid)


def main() -> int:
    b1 = json.loads(BATCH1_PATH.read_text(encoding="utf-8"))
    pilot_p2 = json.loads(PILOT_P2_PATH.read_text(encoding="utf-8"))
    pilot_map = {r["id"]: r for r in pilot_p2}

    # 1. Build unified master DB (104 records)
    master_db = copy.deepcopy(b1)
    for old_id in NEW_PILOT_OLD_IDS:
        rec = copy.deepcopy(pilot_map[old_id])
        rec["id"] = PILOT_TO_MASTER[old_id]
        master_db.append(rec)

    MASTER_DB_PATH.write_text(json.dumps(master_db, ensure_ascii=False, indent=2), encoding="utf-8")
    REMAP_PATH.write_text(json.dumps(PILOT_TO_MASTER, ensure_ascii=False, indent=2), encoding="utf-8")

    # 2. Build master visual assets manifest with newly linked person IDs
    visuals = json.loads(VISUALS_PATH.read_text(encoding="utf-8"))
    master_vis = copy.deepcopy(visuals)
    for v in master_vis:
        aid = v["asset_id"]
        if aid in EXTRA_VISUAL_LINKS:
            merged = list(dict.fromkeys((v.get("linked_person_ids") or []) + EXTRA_VISUAL_LINKS[aid]))
            v["linked_person_ids"] = merged
    MASTER_VIS_PATH.write_text(json.dumps(master_vis, ensure_ascii=False, indent=2), encoding="utf-8")

    # 3. Update quiz_night_01.json person_ids only if not already remapped
    quiz = json.loads(QUIZ_PATH.read_text(encoding="utf-8"))
    already_remapped = any(
        "JCWC-0104" in q.get("person_ids", [])
        for r in quiz.get("rounds", [])
        for q in r.get("questions", [])
    )
    for r in quiz["rounds"]:
        for q in r["questions"]:
            if not already_remapped:
                q["person_ids"] = [remap_id(pid) for pid in q["person_ids"]]
            if q["id"] in QUIZ_CLUE_ASSETS:
                q["clue_asset_id"] = QUIZ_CLUE_ASSETS[q["id"]]
    if not already_remapped and "tie_breaker" in quiz:
        quiz["tie_breaker"]["person_ids"] = [remap_id(pid) for pid in quiz["tie_breaker"]["person_ids"]]
    QUIZ_PATH.write_text(json.dumps(quiz, ensure_ascii=False, indent=2), encoding="utf-8")

    # 4. Compact visual entries & batch_01_quiz riddles for browser bundle
    vis_compact = []
    for v in master_vis:
        derived = {d["variant"]: d["file_path"] for d in (v.get("derived_versions") or [])}
        vis_compact.append({
            "asset_id": v["asset_id"],
            "title": v["title"],
            "visual_category": v["visual_category"],
            "linked_person_ids": v.get("linked_person_ids") or [],
            "linked_quests": v.get("linked_quests") or [],
            "is_ai_reconstruction": bool(v.get("is_ai_reconstruction")),
            "verification_status": v.get("verification_status"),
            "license": v.get("license"),
            "author": v.get("author"),
            "source_or_model": v.get("source_or_model"),
            "source_url": v.get("source_url"),
            "file_path": v.get("file_path"),
            "thumb": derived.get("thumb_256w") or v.get("file_path"),
            "mobile": derived.get("mobile_480w") or v.get("file_path"),
            "tablet": derived.get("tablet_768w") or v.get("file_path"),
            "reuse_tags": v.get("reuse_tags") or [],
        })

    batch_quiz_raw = json.loads(BATCH1_QUIZ_PATH.read_text(encoding="utf-8"))
    batch_riddles = []
    for entry in batch_quiz_raw:
        pid = entry["person_id"]
        for rd in entry.get("riddles", []):
            batch_riddles.append({
                "id": rd["riddle_id"],
                "person_id": pid,
                "era": entry["era"],
                "category": entry["primary_category"],
                "angle": rd.get("angle", ""),
                "difficulty": rd.get("difficulty", entry.get("base_difficulty", 3)),
                "prompt": rd["question"],
                "options": rd["options"],
                "correct_index": rd["correct_option_index"],
                "answer": rd["correct_answer"],
                "explanation": rd["explanation"],
            })

    BUNDLE_PATH.parent.mkdir(parents=True, exist_ok=True)
    bundle = (
        "// Auto-generated by scripts/build_app_bundle.py — do not edit manually.\n"
        f"window.JCWC_DB = {json.dumps(master_db, ensure_ascii=False)};\n"
        f"window.JCWC_VISUALS = {json.dumps(vis_compact, ensure_ascii=False)};\n"
        f"window.QUIZ_NIGHT_01 = {json.dumps(quiz, ensure_ascii=False)};\n"
        f"window.BATCH_RIDDLES = {json.dumps(batch_riddles, ensure_ascii=False)};\n"
    )
    BUNDLE_PATH.write_text(bundle, encoding="utf-8")

    print(f"Master DB: {len(master_db)} persons -> {MASTER_DB_PATH}")
    print(f"Master Visuals: {len(vis_compact)} assets -> {MASTER_VIS_PATH}")
    print(f"Quiz Night remapped: {not already_remapped} -> {QUIZ_PATH}")
    print(f"Batch Riddles bundled: {len(batch_riddles)}")
    print(f"App bundle size: {len(bundle):,} chars -> {BUNDLE_PATH}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
