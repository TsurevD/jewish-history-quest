#!/usr/bin/env python3
"""
Multi-batch builder for the JCWC (Jewish Contribution to World Civilization) database.
Strictly separates:
  - Layer 1: Historical Research Core (data/batch_XX.json)
  - Layer 2: Quiz & Game Layer (data/batch_XX_quiz.json)

Usage:
  python scripts/build_batch.py --batch 01
  python scripts/build_batch.py --batch 02
  python scripts/build_batch.py --all
"""

import argparse
import csv
import hashlib
import json
import re
from pathlib import Path

from validate_db import export_csv

ALL_GAME_MODES = [
    "обычная викторина",
    "командный квиз",
    "исторический детектив",
    "географическая игра",
    "кто из них",
    "историческое соревнование",
    "коллекционная карточка",
]

RARITY_BY_DIFFICULTY = {
    1: "Классическая",
    2: "Классическая",
    3: "Редкая",
    4: "Эпическая",
    5: "Архивная редкость",
}


def normalize_geo_region(raw: str) -> str:
    """Normalizes free-form geo_macro_region into 8 canonical macro-regions for analytics and filtering."""
    prefix = raw.strip().split("/")[0].strip().lower()
    if prefix.startswith("ближний восток") or prefix.startswith("османская империя"):
        return "Ближний Восток"
    if prefix.startswith("северная африка") or prefix.startswith("африка"):
        return "Африка"
    if prefix.startswith("пиренейский полуостров") or prefix.startswith("средиземноморье"):
        return "Пиренейский полуостров и Средиземноморье"
    if prefix.startswith("западная европа") or prefix.startswith("северная европа") or prefix.startswith("скандинавия"):
        return "Западная Европа"
    if prefix.startswith("центральная европа") or prefix.startswith("юго-восточная европа") or prefix.startswith("балканы"):
        return "Центральная и Юго-Восточная Европа"
    if (
        prefix.startswith("восточная европа")
        or prefix.startswith("российская империя")
        or prefix.startswith("прибалтика")
        or prefix.startswith("кавказ")
        or prefix.startswith("закавказье")
        or prefix == "ссср"
        or prefix.startswith("ссср")
    ):
        return "Восточная Европа и Российская империя / СССР"
    if prefix.startswith("северная америка") or prefix.startswith("карибский регион") or prefix.startswith("вест-индия"):
        return "Северная Америка и Карибы"
    if (
        prefix.startswith("южная азия")
        or prefix.startswith("юго-восточная азия")
        or prefix.startswith("восточная азия")
        or prefix.startswith("центральная азия")
        or prefix.startswith("средняя азия")
        or prefix.startswith("австралия")
        or prefix.startswith("новая зеландия")
        or prefix.startswith("океания")
        or prefix.startswith("латинская америка")
        or prefix.startswith("южная америка")
    ):
        return "Азия, Океания и Латинская Америка"
    raise ValueError(f"Unmapped geo_macro_region prefix: {raw!r}")


def normalize_name(name: str) -> str:
    cleaned = re.sub(r"\([^)]*\)", "", name)
    cleaned = re.sub(r"[^a-zа-яё0-9]+", " ", cleaned.lower()).strip()
    return cleaned


def pick_options(answer: str, distractors: list[str], riddle_id: str, slot_index: int) -> tuple[list[str], int]:
    """Selects 3 distinct distractors and places the correct answer at a balanced deterministic slot."""
    clean_d = []
    seen = {answer.strip().lower()}
    for d in distractors:
        ds = str(d).strip()
        if ds and ds.lower() not in seen:
            clean_d.append(ds)
            seen.add(ds.lower())
    if len(clean_d) < 3:
        raise ValueError(f"{riddle_id}: fewer than 3 valid unique distractors for '{answer}'")

    n = len(clean_d)
    digest = int(hashlib.sha256(riddle_id.encode("utf-8")).hexdigest()[:8], 16)
    start = (digest + slot_index) % n
    chosen = [clean_d[(start + i) % n] for i in range(3)]

    target_pos = slot_index % 4
    options = list(chosen)
    options.insert(target_pos, answer)
    return options, target_pos


def build_quiz_layer(core_records: list[dict], quiz_inputs: list[dict]) -> list[dict]:
    core_by_id = {r["id"]: r for r in core_records}
    quiz_by_id = {q["person_id"]: q for q in quiz_inputs}

    missing = set(core_by_id) - set(quiz_by_id)
    if missing:
        raise ValueError(f"Missing quiz inputs for IDs: {sorted(missing)}")

    quiz_records = []
    global_q_counter = 0

    for rec in core_records:
        pid = rec["id"]
        q_in = quiz_by_id[pid]
        answer = rec["full_name"]
        lifespan = f"{rec['birth_year']} – {rec['death_year']}"
        origin_brief = (
            f"Подтверждение происхождения ({rec['confirmation_type']}): "
            f"{rec['jewish_origin_confirmation']} Источник: {rec['origin_source']}."
        )

        opts1, idx1 = pick_options(answer, q_in["distractors"], f"{pid}-Q1", global_q_counter)
        global_q_counter += 1
        r1 = {
            "riddle_id": f"{pid}-Q1",
            "angle": "достижение",
            "question": rec["quiz_riddle"],
            "options": opts1,
            "correct_option_index": idx1,
            "correct_answer": answer,
            "explanation": rec["quiz_answer"],
            "difficulty": rec["quiz_difficulty"],
            "game_modes": [
                "обычная викторина",
                "командный квиз",
                "кто из них",
                "историческое соревнование",
            ],
        }

        opts2, idx2 = pick_options(answer, q_in["distractors"], f"{pid}-Q2", global_q_counter)
        global_q_counter += 1
        r2 = {
            "riddle_id": f"{pid}-Q2",
            "angle": "малоизвестный факт",
            "question": q_in["q2"],
            "options": opts2,
            "correct_option_index": idx2,
            "correct_answer": answer,
            "explanation": (
                f"{answer} ({lifespan}). {rec['little_known_fact']} "
                f"Основной вклад: {rec['main_achievement']} {origin_brief}"
            ),
            "difficulty": q_in["q2_diff"],
            "game_modes": [
                "обычная викторина",
                "командный квиз",
                "исторический детектив",
                "коллекционная карточка",
            ],
        }

        opts3, idx3 = pick_options(answer, q_in["distractors"], f"{pid}-Q3", global_q_counter)
        global_q_counter += 1
        r3 = {
            "riddle_id": f"{pid}-Q3",
            "angle": "география и биография",
            "question": q_in["q3"],
            "options": opts3,
            "correct_option_index": idx3,
            "correct_answer": answer,
            "explanation": (
                f"{answer} ({lifespan}; место рождения: {rec['birth_place']}, {rec['country_region']}). "
                f"Главное достижение: {rec['main_achievement']} {origin_brief}"
            ),
            "difficulty": q_in["q3_diff"],
            "game_modes": [
                "обычная викторина",
                "исторический детектив",
                "географическая игра",
                "историческое соревнование",
            ],
        }

        quiz_records.append({
            "person_id": pid,
            "person_name": answer,
            "lifespan": lifespan,
            "country_summary": rec["country_region"],
            "era": rec["era"],
            "primary_category": rec["primary_category"],
            "base_difficulty": rec["quiz_difficulty"],
            "riddles": [r1, r2, r3],
            "game_metadata": {
                "supported_modes": list(ALL_GAME_MODES),
                "era_sort_year": q_in["era_sort_year"],
                "geo_macro_region": q_in["geo_macro_region"],
                "geo_region_norm": q_in.get("geo_region_norm") or normalize_geo_region(q_in["geo_macro_region"]),
                "card_rarity": RARITY_BY_DIFFICULTY[rec["quiz_difficulty"]],
                "card_tagline": q_in["card_tagline"],
                "detective_clues": q_in["detective_clues"],
                "who_among_them_prompt": q_in["who_among_them_prompt"],
            },
        })

    return quiz_records


def export_quiz_csv(quiz_records: list[dict], path: Path) -> None:
    fieldnames = [
        "riddle_id",
        "person_id",
        "person_name",
        "era",
        "primary_category",
        "geo_macro_region",
        "geo_region_norm",
        "angle",
        "difficulty",
        "question",
        "option_A",
        "option_B",
        "option_C",
        "option_D",
        "correct_letter",
        "correct_answer",
        "explanation",
        "game_modes",
    ]
    letters = ["A", "B", "C", "D"]
    with path.open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        for qrec in quiz_records:
            for r in qrec["riddles"]:
                writer.writerow({
                    "riddle_id": r["riddle_id"],
                    "person_id": qrec["person_id"],
                    "person_name": qrec["person_name"],
                    "era": qrec["era"],
                    "primary_category": qrec["primary_category"],
                    "geo_macro_region": qrec["game_metadata"]["geo_macro_region"],
                    "geo_region_norm": qrec["game_metadata"].get("geo_region_norm") or normalize_geo_region(qrec["game_metadata"]["geo_macro_region"]),
                    "angle": r["angle"],
                    "difficulty": r["difficulty"],
                    "question": r["question"],
                    "option_A": r["options"][0],
                    "option_B": r["options"][1],
                    "option_C": r["options"][2],
                    "option_D": r["options"][3],
                    "correct_letter": letters[r["correct_option_index"]],
                    "correct_answer": r["correct_answer"],
                    "explanation": r["explanation"],
                    "game_modes": "; ".join(r["game_modes"]),
                })


def export_combined_markdown(core_records: list[dict], quiz_records: list[dict], batch_num: int, path: Path) -> None:
    quiz_by_id = {q["person_id"]: q for q in quiz_records}
    letters = ["A", "B", "C", "D"]
    bcode = f"{batch_num:02d}"
    lines = [
        f"# База данных JCWC — Партия {batch_num} ({len(core_records)} подтверждённых исторических личностей · {len(core_records) * 3} загадок)",
        "",
        f"> Исследовательское ядро (`batch_{bcode}.json`) и игровой/викторинный слой (`batch_{bcode}_quiz.json`) хранятся раздельно и объединены ниже лишь для удобного просмотра.",
        "",
        f"Всего подтверждённых персон: **{len(core_records)}** | Всего загадок с 4 вариантами ответа: **{len(core_records) * 3}**",
        "",
        "## Сводный указатель",
        "",
        "| ID | Имя | Годы жизни | Эпоха | Категория | Макрорегион | Редкость карточки | Сложность |",
        "|---|---|---|---|---|---|---|---|",
    ]
    for r in core_records:
        qm = quiz_by_id[r["id"]]["game_metadata"]
        lines.append(
            f"| {r['id']} | {r['full_name']} | {r['birth_year']}–{r['death_year']} | "
            f"{r['era']} | {r['primary_category']} | {qm['geo_macro_region']} | "
            f"{qm['card_rarity']} | {r['quiz_difficulty']}/5 |"
        )
    lines.extend(["", "---", ""])

    for r in core_records:
        q = quiz_by_id[r["id"]]
        gm = q["game_metadata"]
        alt = ", ".join(r["alternative_names"]) if r["alternative_names"] else "—"
        add_src = "; ".join(r["additional_sources"])
        lines.extend([
            f"## {r['id']}. {r['full_name']}",
            "",
            "### Исследовательские данные (Слой 1)",
            f"- **Альтернативные имена и псевдонимы:** {alt}",
            f"- **Годы жизни:** {r['birth_year']} — {r['death_year']}",
            f"- **Место рождения:** {r['birth_place']}",
            f"- **Страна и исторический регион:** {r['country_region']}",
            f"- **Эпоха:** {r['era']}",
            f"- **Профессия:** {r['profession']}",
            f"- **Основная категория:** {r['primary_category']}",
            f"- **Основное достижение:** {r['main_achievement']}",
            "",
            f"**Подробная биография:** {r['detailed_biography']}",
            "",
            f"- **Еврейское происхождение (подтверждение):** {r['jewish_origin_confirmation']}",
            f"- **Тип подтверждения:** {r['confirmation_type']}",
            f"- **Источник происхождения:** {r['origin_source']}",
            f"- **Источник достижения:** {r['achievement_source']}",
            f"- **Дополнительные источники:** {add_src}",
            f"- **Необычный исторический факт:** {r['little_known_fact']}",
            f"- **Статус проверки:** {r['verification_status']} | **Уровень достоверности:** {r['confidence_level']}",
            "",
            "### Игровые и викторинные материалы (Слой 2)",
            f"- **Карточка:** {gm['card_rarity']} — *{gm['card_tagline']}* | **Год для хронологии:** `{gm['era_sort_year']}` | **Макрорегион:** {gm['geo_macro_region']}",
            f"- **Вопрос «Кто из них?»:** {gm['who_among_them_prompt']}",
            f"- **Подсказки «Исторический детектив» (от сложной к простой):** 1) {gm['detective_clues'][0]} 2) {gm['detective_clues'][1]} 3) {gm['detective_clues'][2]}",
            "",
        ])
        for rid_idx, rid in enumerate(q["riddles"], start=1):
            correct_letter = letters[rid["correct_option_index"]]
            lines.append(
                f"**Загадка {rid_idx} (`{rid['riddle_id']}`, {rid['angle']}, сложность {rid['difficulty']}/5):** {rid['question']}"
            )
            for i, opt in enumerate(rid["options"]):
                lines.append(f"- **{letters[i]})** {opt}")
            lines.append(f"- *Правильный ответ:* **{correct_letter}) {rid['correct_answer']}**")
            lines.append(f"- *Объяснение:* {rid['explanation']}")
            lines.append("")
        lines.extend(["---", ""])

    path.write_text("\n".join(lines), encoding="utf-8")


def get_batch_dirs(root: Path, batch_num: int) -> tuple[Path, Path]:
    bcode = f"{batch_num:02d}"
    if batch_num == 1 and (root / "data" / "parts").exists():
        return root / "data" / "parts", root / "data" / "quiz_parts"
    return root / "data" / f"batch_{bcode}_parts", root / "data" / f"batch_{bcode}_quiz_parts"


def build_single_batch(root: Path, batch_num: int) -> tuple[list[dict], list[dict]]:
    bcode = f"{batch_num:02d}"
    label = f"batch_{bcode}"
    parts_dir, qparts_dir = get_batch_dirs(root, batch_num)

    parts = sorted(parts_dir.glob("part*.json"))
    if not parts:
        raise FileNotFoundError(f"No part*.json files found in {parts_dir}")
    core_records = [r for p in parts for r in json.loads(p.read_text(encoding="utf-8"))]
    core_records.sort(key=lambda r: r["id"])

    q_parts = sorted(qparts_dir.glob("q_part*.json"))
    if not q_parts:
        raise FileNotFoundError(f"No q_part*.json files found in {qparts_dir}")
    quiz_inputs = [q for p in q_parts for q in json.loads(p.read_text(encoding="utf-8"))]

    # Layer 1
    core_path = root / "data" / f"{label}.json"
    core_path.write_text(json.dumps(core_records, ensure_ascii=False, indent=2), encoding="utf-8")

    # Layer 2
    quiz_records = build_quiz_layer(core_records, quiz_inputs)
    quiz_path = root / "data" / f"{label}_quiz.json"
    quiz_path.write_text(json.dumps(quiz_records, ensure_ascii=False, indent=2), encoding="utf-8")

    # Decoupled full envelope
    full_envelope = {
        "database": "Jewish Contribution to World Civilization (JCWC)",
        "batch": label,
        "version": "1.2",
        "architecture_note": "research_core contains exclusively sourced historical facts; game_layer contains quiz questions and mode metadata derived from research_core without fictional scenarios.",
        "counts": {
            "verified_persons": len(core_records),
            "quiz_riddles": sum(len(q["riddles"]) for q in quiz_records),
        },
        "research_core": core_records,
        "game_layer": quiz_records,
    }
    (root / "data" / f"{label}_full.json").write_text(
        json.dumps(full_envelope, ensure_ascii=False, indent=2), encoding="utf-8"
    )

    # CSV & Markdown exports
    export_csv(core_records, root / "data" / f"{label}.csv")
    export_quiz_csv(quiz_records, root / "data" / f"{label}_quiz.csv")
    export_combined_markdown(core_records, quiz_records, batch_num, root / "data" / f"{label}.md")

    print(f"[{label}] Built {len(core_records)} research records + {len(quiz_records) * 3} quiz riddles + CSV/MD/full exports.")
    return core_records, quiz_records


def rebuild_global_artifacts(root: Path) -> None:
    data_dir = root / "data"
    batch_files = sorted(
        p for p in data_dir.glob("batch_*.json")
        if re.fullmatch(r"batch_\d{2}\.json", p.name)
    )
    all_core: list[dict] = []
    all_quiz: list[dict] = []
    registry_entries: list[dict] = []
    batches: list[str] = []

    for bf in batch_files:
        label = bf.stem
        batches.append(label)
        recs = json.loads(bf.read_text(encoding="utf-8"))
        all_core.extend(recs)
        for r in recs:
            all_names = [r["full_name"]] + r["alternative_names"]
            registry_entries.append({
                "id": r["id"],
                "batch": label,
                "full_name": r["full_name"],
                "normalized_names": sorted({normalize_name(n) for n in all_names if normalize_name(n)}),
                "birth_year": r["birth_year"],
                "death_year": r["death_year"],
                "era": r["era"],
                "primary_category": r["primary_category"],
                "verification_status": r["verification_status"],
            })
        qf = data_dir / f"{label}_quiz.json"
        if qf.exists():
            all_quiz.extend(json.loads(qf.read_text(encoding="utf-8")))

    registry = {
        "schema_version": "1.2",
        "target_scale": "3000-5000",
        "total_verified_persons": len(registry_entries),
        "total_quiz_riddles": sum(len(q["riddles"]) for q in all_quiz),
        "batches": batches,
        "entries": registry_entries,
    }
    (data_dir / "registry.json").write_text(json.dumps(registry, ensure_ascii=False, indent=2), encoding="utf-8")

    if len(batches) > 1:
        (data_dir / "all_persons.json").write_text(json.dumps(all_core, ensure_ascii=False, indent=2), encoding="utf-8")
        (data_dir / "all_quiz.json").write_text(json.dumps(all_quiz, ensure_ascii=False, indent=2), encoding="utf-8")
        export_csv(all_core, data_dir / "all_persons.csv")
        export_quiz_csv(all_quiz, data_dir / "all_quiz.csv")
        print(f"[GLOBAL] Updated registry.json + all_persons/all_quiz ({len(all_core)} persons, {len(all_quiz) * 3} riddles across {batches}).")
    else:
        print(f"[GLOBAL] Updated registry.json ({len(all_core)} persons, {len(all_quiz) * 3} riddles across {batches}).")


def discover_batches(root: Path) -> list[int]:
    nums = set()
    data_dir = root / "data"
    if (data_dir / "parts").exists():
        nums.add(1)
    for d in data_dir.glob("batch_*_parts"):
        m = re.fullmatch(r"batch_(\d{2})_parts", d.name)
        if m:
            nums.add(int(m.group(1)))
    return sorted(nums)


def main() -> int:
    parser = argparse.ArgumentParser(description="Build JCWC database batches.")
    parser.add_argument("--batch", type=int, help="Batch number to build (e.g. 1, 2)")
    parser.add_argument("--all", action="store_true", help="Build all discovered batches")
    args = parser.parse_args()

    root = Path(".")
    if args.all:
        for bnum in discover_batches(root):
            build_single_batch(root, bnum)
    elif args.batch is not None:
        build_single_batch(root, args.batch)
    else:
        build_single_batch(root, 1)

    rebuild_global_artifacts(root)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
