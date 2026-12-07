#!/usr/bin/env python3
"""
Validates a JCWC Quiz JSON package against structural rules and cross-checks
every person_id against the verified JCWC database (e.g. data/jcwc_40.json).
"""

import json
import sys
from collections import Counter
from pathlib import Path

VALID_DIFFICULTIES = {"Beginner", "Intermediate", "Advanced", "Expert"}
VALID_QTYPES = {
    "single_choice",
    "multi_choice",
    "true_false",
    "order",
    "matching",
    "media_photo",
    "media_audio",
    "progressive_hints",
    "open_text",
}


def main() -> int:
    if len(sys.argv) < 3:
        print("Usage: python scripts/validate_quiz.py <quiz.json> <jcwc_db.json>")
        return 1

    quiz = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    db = json.loads(Path(sys.argv[2]).read_text(encoding="utf-8"))
    valid_ids = {r["id"] for r in db if r.get("verification_status") == "Подтверждено"}

    errors: list[str] = []
    q_count = 0
    used_persons: set[str] = set()
    diff_counter: Counter[str] = Counter()
    type_counter: Counter[str] = Counter()

    required_top = [
        "quiz_id", "title", "theme", "description", "mode",
        "duration_minutes", "rounds_count", "team_rules",
        "scoring_summary", "host_instructions", "rounds", "tie_breaker",
    ]
    for f in required_top:
        if f not in quiz:
            errors.append(f"Missing top-level field: {f}")

    rounds = quiz.get("rounds", [])
    if len(rounds) != quiz.get("rounds_count"):
        errors.append(f"rounds_count ({quiz.get('rounds_count')}) != len(rounds) ({len(rounds)})")

    seen_qids: set[str] = set()
    for r in rounds:
        for q in r.get("questions", []):
            q_count += 1
            qid = q.get("id", "<missing>")
            if qid in seen_qids:
                errors.append(f"Duplicate question id: {qid}")
            seen_qids.add(qid)

            if q.get("difficulty") not in VALID_DIFFICULTIES:
                errors.append(f"[{qid}] Invalid difficulty: {q.get('difficulty')}")
            else:
                diff_counter[q["difficulty"]] += 1

            qt = q.get("question_type")
            if qt not in VALID_QTYPES:
                errors.append(f"[{qid}] Invalid question_type: {qt}")
            else:
                type_counter[qt] += 1

            pids = q.get("person_ids", [])
            if not pids:
                errors.append(f"[{qid}] Empty person_ids")
            for pid in pids:
                if pid not in valid_ids:
                    errors.append(f"[{qid}] Unverified or missing person_id: {pid}")
                else:
                    used_persons.add(pid)

            if not q.get("sources"):
                errors.append(f"[{qid}] Missing sources")
            if not q.get("answer") or not q.get("explanation"):
                errors.append(f"[{qid}] Missing answer or explanation")

            if qt in ("single_choice", "multi_choice", "true_false"):
                opts = q.get("options", [])
                cidx = q.get("correct_indices", [])
                if not opts or not cidx:
                    errors.append(f"[{qid}] Missing options or correct_indices")
                elif any(i < 0 or i >= len(opts) for i in cidx):
                    errors.append(f"[{qid}] correct_indices out of range")

            if qt == "progressive_hints" and len(q.get("hints", [])) < 3:
                errors.append(f"[{qid}] progressive_hints must have at least 3 hints")

    tb = quiz.get("tie_breaker", {})
    for pid in tb.get("person_ids", []):
        if pid not in valid_ids:
            errors.append(f"[tie_breaker] Unverified person_id: {pid}")
        else:
            used_persons.add(pid)

    print(f"Quiz: {quiz.get('quiz_id')} — {quiz.get('title')}")
    print(f"Rounds: {len(rounds)} | Questions: {q_count} (+1 tie-breaker)")
    print(f"Unique verified JCWC persons referenced: {len(used_persons)} / {len(valid_ids)}")
    print("By difficulty:", dict(diff_counter))
    print("By question_type:", dict(type_counter))

    if errors:
        print(f"\nErrors ({len(errors)}):")
        for e in errors:
            print("  ERR:", e)
        return 1

    print("\nQUIZ VALIDATION PASSED: 0 errors.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
