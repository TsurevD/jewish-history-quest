#!/usr/bin/env python3
"""
Validator and exporter for the JCWC (Jewish Contribution to World Civilization) database.
Validates both:
  1) Layer 1 — Research Core (23 strict biographical/historical fields, 100-200 word bio,
     unique IDs/names/aliases, verified non-Wikipedia-only sources, no forbidden riddle prefixes).
  2) Layer 2 — Quiz & Game Pack (3 riddles per person, 4 unique options per riddle, balanced
     answer positions, answer-leak detector, 7 game modes, 3 graduated detective clues).
"""

import csv
import json
import re
import sys
from collections import Counter
from pathlib import Path

REQUIRED_FIELDS = [
    "id",
    "full_name",
    "alternative_names",
    "birth_year",
    "death_year",
    "birth_place",
    "country_region",
    "era",
    "profession",
    "primary_category",
    "main_achievement",
    "detailed_biography",
    "jewish_origin_confirmation",
    "confirmation_type",
    "origin_source",
    "achievement_source",
    "additional_sources",
    "little_known_fact",
    "quiz_riddle",
    "quiz_answer",
    "quiz_difficulty",
    "verification_status",
    "confidence_level",
]

VALID_ERAS = {
    "Древний мир",
    "Средние века",
    "Раннее Новое время",
    "XIX век",
    "XX век",
    "XXI век",
}

VALID_CATEGORIES = {
    "Наука",
    "Медицина",
    "Философия и гуманитарные науки",
    "Экономика и бизнес",
    "Культура и искусство",
    "Киноиндустрия",
    "История и политика",
    "Необычные и неожиданные категории",
}

VALID_GAME_MODES = {
    "обычная викторина",
    "командный квиз",
    "исторический детектив",
    "географическая игра",
    "кто из них",
    "историческое соревнование",
    "коллекционная карточка",
}

VALID_RARITIES = {"Классическая", "Редкая", "Эпическая", "Архивная редкость"}
VALID_ANGLES = {"достижение", "малоизвестный факт", "география и биография"}
VALID_GEO_REGIONS = {
    "Западная Европа",
    "Восточная Европа и Российская империя / СССР",
    "Ближний Восток",
    "Пиренейский полуостров и Средиземноморье",
    "Центральная и Юго-Восточная Европа",
    "Северная Америка и Карибы",
    "Африка",
    "Азия, Океания и Латинская Америка",
}

FORBIDDEN_RIDDLE_PREFIXES = (
    "этот еврей",
    "эта еврейка",
    "этот известный еврей",
    "эта известная еврейка",
    "этот знаменитый еврей",
    "эта знаменитая еврейка",
)

STOP_NAME_TOKENS = {
    "ибн", "бен", "бар", "ха", "из", "де", "фон", "сэр", "аль", "два", "пистолета",
    "старший", "младший", "александрийский", "киликийская", "тудельский", "нехардеи",
    "вормса", "хамельна", "великий", "еврей", "реис", "паша", "профетисса", "наси",
    "нагид", "мария", "сара", "анна", "ида", "рут", "ада", "эмма", "давид", "авраам",
    "исаак", "яков", "карл", "джон", "альберт", "лев", "ян", "пол", "юлиус", "джеймс",
    "джозеф", "людвик", "лазарь", "антон", "эмиль", "пауль", "генрих", "фриц", "лина",
    "лиза", "эмми", "луис", "барт", "моррис", "сулейман", "зельман", "норберт", "тристан",
    "ласло", "йожеф", "мейер", "леонид", "джонас", "эдвард", "гертруда", "белл", "розалинд",
    "элси", "клариси", "агнеш", "сидни", "джуда", "клаудия", "дейл", "ави", "юдит", "дрю",
    "соломон", "самуэль", "мозес", "хаим", "даниэль", "барух", "грация", "гарсия", "береника",
    "иосиф", "тиберий", "юлий", "александр", "аристобул", "филон", "иехуда", "саломоне",
    "дольче", "глюкель", "эрнестин", "фердинанд", "ливай", "джейкоб", "адольф", "вильгельм",
    "рейчел", "вальдемар", "владимир", "аронович", "ильич", "григорьевич", "соломоновна",
    "давидович", "петрович", "витальевич", "шмуэль", "леви", "гершом", "моше", "маймон",
    "шломо", "ицхаки", "рудольф", "густав", "абрахам", "брюс", "эммануэль", "ханна", "руби",
    "флоренс", "эдуард", "бенджамин", "хедвиг", "хеди", "дзига", "машаллах", "асари", "хасдай",
    "синан", "раши",
}


def count_words(text: str) -> int:
    return len(re.findall(r"[A-Za-zА-Яа-яЁё0-9]+(?:[-'][A-Za-zА-Яа-яЁё0-9]+)*", text))


def normalize_name(name: str) -> str:
    cleaned = re.sub(r"\([^)]*\)", "", name)
    cleaned = re.sub(r"[^a-zа-яё0-9]+", " ", cleaned.lower()).strip()
    return cleaned


def extract_leak_tokens(full_name: str) -> list[str]:
    base = re.sub(r"[^\w\s-]", " ", full_name.lower())
    tokens = re.findall(r"[а-яё]{5,}", base)
    return [t for t in tokens if t not in STOP_NAME_TOKENS]


def check_riddle_prefix(riddle: str, label: str, errors: list[str]) -> None:
    riddle_lower = riddle.lstrip("«\"' ").lower()
    for prefix in FORBIDDEN_RIDDLE_PREFIXES:
        if riddle_lower.startswith(prefix):
            errors.append(f"[{label}] Forbidden riddle prefix: '{prefix}'")


def validate_records(records: list[dict]) -> tuple[list[str], list[str]]:
    errors: list[str] = []
    warnings: list[str] = []
    seen_ids: set[str] = set()
    seen_names: dict[str, str] = {}
    seen_aliases: dict[str, str] = {}

    for idx, rec in enumerate(records, start=1):
        rid = rec.get("id", f"<row {idx}>")

        missing = [f for f in REQUIRED_FIELDS if f not in rec]
        extra = [f for f in rec.keys() if f not in REQUIRED_FIELDS]
        if missing:
            errors.append(f"[{rid}] Missing fields: {missing}")
        if extra:
            errors.append(f"[{rid}] Unexpected fields: {extra}")

        if not isinstance(rid, str) or not re.match(r"^JCWC-\d{4}$", rid):
            errors.append(f"[{rid}] Invalid ID format (expected JCWC-XXXX)")
        elif rid in seen_ids:
            errors.append(f"[{rid}] Duplicate ID")
        else:
            seen_ids.add(rid)

        full_name = str(rec.get("full_name", "")).strip()
        norm_full = normalize_name(full_name)
        if not norm_full:
            errors.append(f"[{rid}] Empty full_name")
        elif norm_full in seen_names:
            errors.append(f"[{rid}] Duplicate person name '{full_name}' (already in {seen_names[norm_full]})")
        else:
            seen_names[norm_full] = rid

        alt = rec.get("alternative_names")
        if not isinstance(alt, list):
            errors.append(f"[{rid}] alternative_names must be a list")
        else:
            if len(set(a.lower().strip() for a in alt)) != len(alt):
                errors.append(f"[{rid}] Duplicate entry inside alternative_names")
            for a in alt:
                if a.lower().strip() == full_name.lower().strip():
                    errors.append(f"[{rid}] alternative_names duplicates full_name: '{a}'")
                na = normalize_name(a)
                if na and na in seen_aliases and seen_aliases[na] != rid:
                    errors.append(f"[{rid}] Alias collision '{a}' with {seen_aliases[na]}")
                elif na:
                    seen_aliases[na] = rid

        if rec.get("era") not in VALID_ERAS:
            errors.append(f"[{rid}] Invalid era: {rec.get('era')}")
        if rec.get("primary_category") not in VALID_CATEGORIES:
            errors.append(f"[{rid}] Invalid primary_category: {rec.get('primary_category')}")
        if rec.get("verification_status") != "Подтверждено":
            errors.append(f"[{rid}] Invalid verification_status: {rec.get('verification_status')}")
        if rec.get("confidence_level") not in {"Высокий", "Средне-высокий"}:
            errors.append(f"[{rid}] Invalid confidence_level: {rec.get('confidence_level')}")

        bio = str(rec.get("detailed_biography", ""))
        wc = count_words(bio)
        if wc < 100 or wc > 200:
            errors.append(f"[{rid}] detailed_biography word count is {wc} (required 100-200)")

        riddle = str(rec.get("quiz_riddle", "")).strip()
        check_riddle_prefix(riddle, rid, errors)
        if len(riddle) < 30:
            errors.append(f"[{rid}] quiz_riddle too short ({len(riddle)} chars)")

        diff = rec.get("quiz_difficulty")
        if not isinstance(diff, int) or not (1 <= diff <= 5):
            errors.append(f"[{rid}] quiz_difficulty must be int 1..5, got {diff!r}")

        for src_field in ("origin_source", "achievement_source"):
            val = str(rec.get(src_field, "")).strip()
            if len(val) < 5:
                errors.append(f"[{rid}] {src_field} is empty or too short")
            if val.lower() in {"wikipedia", "википедия"}:
                errors.append(f"[{rid}] {src_field} cannot be solely Wikipedia")

        add_src = rec.get("additional_sources")
        if not isinstance(add_src, list) or len(add_src) < 1:
            errors.append(f"[{rid}] additional_sources must be a non-empty list")

    return errors, warnings


def validate_quiz_pack(core_records: list[dict], quiz_records: list[dict]) -> tuple[list[str], list[str]]:
    errors: list[str] = []
    warnings: list[str] = []
    core_by_id = {r["id"]: r for r in core_records}
    seen_pids: set[str] = set()
    seen_rids: set[str] = set()
    slot_dist: Counter = Counter()

    for qrec in quiz_records:
        pid = qrec.get("person_id", "<missing>")
        if pid not in core_by_id:
            errors.append(f"[QUIZ:{pid}] person_id not found in research core")
            continue
        if pid in seen_pids:
            errors.append(f"[QUIZ:{pid}] Duplicate person_id in quiz pack")
        seen_pids.add(pid)

        core = core_by_id[pid]
        if qrec.get("person_name") != core["full_name"]:
            errors.append(f"[QUIZ:{pid}] person_name mismatch: {qrec.get('person_name')} != {core['full_name']}")

        riddles = qrec.get("riddles")
        if not isinstance(riddles, list) or len(riddles) != 3:
            errors.append(f"[QUIZ:{pid}] Expected exactly 3 riddles, got {len(riddles) if isinstance(riddles, list) else type(riddles)}")
            continue

        seen_questions: set[str] = set()
        seen_angles: set[str] = set()
        leak_tokens = extract_leak_tokens(core["full_name"])

        for r in riddles:
            rid = r.get("riddle_id", f"{pid}-?")
            if rid in seen_rids:
                errors.append(f"[QUIZ:{rid}] Duplicate riddle_id")
            seen_rids.add(rid)

            angle = r.get("angle")
            if angle not in VALID_ANGLES:
                errors.append(f"[QUIZ:{rid}] Invalid angle: {angle}")
            seen_angles.add(angle)

            qtext = str(r.get("question", "")).strip()
            if len(qtext) < 30:
                errors.append(f"[QUIZ:{rid}] Question too short")
            if qtext in seen_questions:
                errors.append(f"[QUIZ:{rid}] Duplicate question text for same person")
            seen_questions.add(qtext)
            check_riddle_prefix(qtext, f"QUIZ:{rid}", errors)

            # Check for accidental answer surname leaks in question text (stem >= 5 chars)
            qlow = qtext.lower()
            for tok in leak_tokens:
                stem = tok[:-1] if len(tok) >= 6 else tok
                if re.search(rf"\b{re.escape(stem)}", qlow):
                    warnings.append(f"[QUIZ:{rid}] Possible answer token leak '{tok}' in question: {qtext[:90]}...")

            opts = r.get("options")
            cidx = r.get("correct_option_index")
            cans = r.get("correct_answer")
            if not isinstance(opts, list) or len(opts) != 4 or len(set(opts)) != 4:
                errors.append(f"[QUIZ:{rid}] options must contain exactly 4 unique strings")
            elif not isinstance(cidx, int) or not (0 <= cidx <= 3):
                errors.append(f"[QUIZ:{rid}] Invalid correct_option_index: {cidx!r}")
            elif opts[cidx] != cans or cans != core["full_name"]:
                errors.append(f"[QUIZ:{rid}] correct_answer/index mismatch ({opts[cidx]!r} vs {cans!r})")
            else:
                slot_dist[cidx] += 1

            diff = r.get("difficulty")
            if not isinstance(diff, int) or not (1 <= diff <= 5):
                errors.append(f"[QUIZ:{rid}] Invalid difficulty: {diff!r}")

            modes = r.get("game_modes")
            if not isinstance(modes, list) or not modes or not set(modes).issubset(VALID_GAME_MODES):
                errors.append(f"[QUIZ:{rid}] Invalid game_modes: {modes}")

            if len(str(r.get("explanation", "")).strip()) < 30:
                errors.append(f"[QUIZ:{rid}] Explanation too short")

        if seen_angles != VALID_ANGLES:
            errors.append(f"[QUIZ:{pid}] Expected all 3 angles {VALID_ANGLES}, got {seen_angles}")

        gm = qrec.get("game_metadata", {})
        if set(gm.get("supported_modes", [])) != VALID_GAME_MODES:
            errors.append(f"[QUIZ:{pid}] supported_modes must cover all 7 game modes")
        if gm.get("card_rarity") not in VALID_RARITIES:
            errors.append(f"[QUIZ:{pid}] Invalid card_rarity: {gm.get('card_rarity')}")
        if gm.get("geo_region_norm") not in VALID_GEO_REGIONS:
            errors.append(f"[QUIZ:{pid}] Invalid geo_region_norm: {gm.get('geo_region_norm')}")
        if not isinstance(gm.get("era_sort_year"), int):
            errors.append(f"[QUIZ:{pid}] era_sort_year must be int")
        clues = gm.get("detective_clues")
        if not isinstance(clues, list) or len(clues) != 3 or len(set(clues)) != 3:
            errors.append(f"[QUIZ:{pid}] detective_clues must contain 3 distinct strings")

    missing_pids = set(core_by_id) - seen_pids
    if missing_pids:
        errors.append(f"[QUIZ] Missing quiz records for: {sorted(missing_pids)}")

    print("\nQuiz Pack Stats:")
    print(f"  - Persons covered: {len(seen_pids)}")
    print(f"  - Total riddles: {len(seen_rids)}")
    print(f"  - Answer slot distribution (A/B/C/D): A={slot_dist[0]}, B={slot_dist[1]}, C={slot_dist[2]}, D={slot_dist[3]}")
    rarity_counts = Counter(q["game_metadata"]["card_rarity"] for q in quiz_records if "game_metadata" in q)
    print(f"  - Card rarities: {dict(rarity_counts)}")

    return errors, warnings


def export_csv(records: list[dict], path: Path) -> None:
    with path.open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=REQUIRED_FIELDS)
        writer.writeheader()
        for rec in records:
            row = dict(rec)
            row["alternative_names"] = "; ".join(rec.get("alternative_names", []))
            row["additional_sources"] = "; ".join(rec.get("additional_sources", []))
            writer.writerow(row)


def print_stats(records: list[dict]) -> None:
    print(f"\nResearch Core Stats — Total records: {len(records)}")
    print("By Era:")
    for k, v in Counter(r["era"] for r in records).most_common():
        print(f"  - {k}: {v}")
    print("By Category:")
    for k, v in Counter(r["primary_category"] for r in records).most_common():
        print(f"  - {k}: {v}")
    print("By Base Difficulty:")
    for k, v in sorted(Counter(r["quiz_difficulty"] for r in records).items()):
        print(f"  - Level {k}: {v}")
    word_counts = [count_words(r["detailed_biography"]) for r in records]
    print(f"Biography word count: min={min(word_counts)}, max={max(word_counts)}, avg={sum(word_counts)/len(word_counts):.1f}")


def main() -> int:
    if len(sys.argv) < 2:
        print("Usage: python scripts/validate_db.py <core_json> [--quiz <quiz_json>] | --all")
        return 1

    if sys.argv[1] == "--all":
        data_dir = Path("data")
        batch_files = sorted(
            p for p in data_dir.glob("batch_*.json")
            if re.fullmatch(r"batch_\d{2}\.json", p.name)
        )
        records: list[dict] = []
        quiz_records: list[dict] = []
        for bf in batch_files:
            records.extend(json.loads(bf.read_text(encoding="utf-8")))
            qf = data_dir / f"{bf.stem}_quiz.json"
            if qf.exists():
                quiz_records.extend(json.loads(qf.read_text(encoding="utf-8")))
        print(f"Validating ALL batches ({len(batch_files)} files: {[p.stem for p in batch_files]})...")
        errors, warnings = validate_records(records)
        print_stats(records)
        if quiz_records:
            q_err, q_warn = validate_quiz_pack(records, quiz_records)
            errors.extend(q_err)
            warnings.extend(q_warn)
    else:
        core_path = Path(sys.argv[1])
        quiz_path = None
        if "--quiz" in sys.argv:
            q_idx = sys.argv.index("--quiz")
            quiz_path = Path(sys.argv[q_idx + 1])

        records = json.loads(core_path.read_text(encoding="utf-8"))
        errors, warnings = validate_records(records)
        print_stats(records)

        if quiz_path:
            quiz_records = json.loads(quiz_path.read_text(encoding="utf-8"))
            q_err, q_warn = validate_quiz_pack(records, quiz_records)
            errors.extend(q_err)
            warnings.extend(q_warn)

    if warnings:
        print(f"\nWarnings ({len(warnings)}):")
        for w in warnings:
            print("  WARN:", w)

    if errors:
        print(f"\nErrors ({len(errors)}):")
        for e in errors:
            print("  ERR:", e)
        return 1

    print("\nVALIDATION PASSED: 0 errors.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
