#!/usr/bin/env python3
"""Validate Jewish History Quest visual asset registry and export 11-field catalog."""
from __future__ import annotations

import argparse
import json
import sys
from collections import Counter
from pathlib import Path

from jsonschema import Draft202012Validator

ROOT = Path(__file__).resolve().parent.parent
SCHEMA_PATH = ROOT / "schema" / "visual_asset.schema.json"
DEFAULT_DATA_PATH = ROOT / "data" / "visual_assets.json"
DEFAULT_CATALOG_MD = ROOT / "docs" / "VISUAL_CATALOG.md"

ALLOWED_FREE_LICENSE_TOKENS = (
    "public domain",
    "pd",
    "cc0",
    "cc by",
    "cc-by",
    "free",
    "wikimedia",
    "usgov",
    "ai-generated",
    "project-owned",
    "mit",
)


def validate_assets(records: list[dict], check_files: bool = True) -> tuple[list[str], list[str]]:
    schema = json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))
    validator = Draft202012Validator(schema)

    errors: list[str] = []
    warnings: list[str] = []

    seen_ids: set[str] = set()
    seen_hashes: dict[str, str] = {}
    seen_paths: dict[str, str] = {}

    for idx, rec in enumerate(records):
        aid = rec.get("asset_id", f"index[{idx}]")
        for err in validator.iter_errors(rec):
            loc = ".".join(str(p) for p in err.path) or "<root>"
            errors.append(f"[{aid}] schema error at {loc}: {err.message}")

        if aid in seen_ids:
            errors.append(f"[{aid}] duplicate asset_id")
        seen_ids.add(aid)

        sha = rec.get("sha256")
        if sha:
            if sha in seen_hashes:
                errors.append(f"[{aid}] duplicate content sha256 matching {seen_hashes[sha]}")
            seen_hashes[sha] = aid

        fpath = rec.get("file_path")
        if fpath and fpath not in ("TBD", "pending"):
            if fpath in seen_paths and rec.get("readiness_status") == "ready":
                errors.append(f"[{aid}] duplicate file_path matching {seen_paths[fpath]}")
            seen_paths[fpath] = aid

        is_ai = rec.get("is_ai_reconstruction")
        vstat = rec.get("verification_status")
        prompt = rec.get("generation_prompt")
        if is_ai and vstat == "verified_archival":
            errors.append(f"[{aid}] AI reconstruction cannot have verification_status='verified_archival'")
        if not is_ai and vstat == "verified_ai_reconstruction":
            errors.append(f"[{aid}] non-AI asset cannot have verification_status='verified_ai_reconstruction'")
        if is_ai and not prompt:
            warnings.append(f"[{aid}] AI reconstruction is missing generation_prompt")
        if not is_ai and prompt:
            errors.append(f"[{aid}] authentic archival asset must have generation_prompt=null")

        lic = (rec.get("license") or "").lower()
        if not any(tok in lic for tok in ALLOWED_FREE_LICENSE_TOKENS):
            warnings.append(f"[{aid}] license '{rec.get('license')}' requires manual legal review")

        if check_files and rec.get("readiness_status") == "ready":
            prod_path = ROOT / fpath
            if not prod_path.exists():
                errors.append(f"[{aid}] missing production file: {fpath}")
            orig = rec.get("original_path")
            if orig and not (ROOT / orig).exists():
                errors.append(f"[{aid}] missing original file: {orig}")
            if rec.get("format") != "webp" and rec.get("visual_category") not in ("Game assets", "Character cards"):
                warnings.append(f"[{aid}] ready raster asset is '{rec.get('format')}', expected 'webp'")
            for dv in rec.get("derived_versions", []):
                if not (ROOT / dv["file_path"]).exists():
                    errors.append(f"[{aid}] missing derived file: {dv['file_path']}")

    return errors, warnings


def export_catalog_markdown(records: list[dict], out_path: Path) -> None:
    lines = [
        "# Jewish History Quest — Реестр визуальных ассетов (11-польная спецификация)",
        "",
        f"Всего записей: **{len(records)}**",
        "",
        "| # | Asset ID | Название | Связанный квест | Тип изображения | Источник / модель | Промпт генерации | Лицензия | Путь к файлу | Размер | Формат | Статус готовности |",
        "|---|---|---|---|---|---|---|---|---|---|---|---|",
    ]
    for i, r in enumerate(records, 1):
        quests = ", ".join(r.get("linked_quests", []))
        prompt = r.get("generation_prompt") or "—"
        if len(prompt) > 90:
            prompt = prompt[:87] + "..."
        prompt = prompt.replace("|", "\\|").replace("\n", " ")
        title = r["title"].replace("|", "\\|")
        src = r["source_or_model"].replace("|", "\\|")
        lic = r["license"].replace("|", "\\|")
        lines.append(
            f"| {i} | `{r['asset_id']}` | {title} | {quests} | {r['visual_category']} | "
            f"{src} | {prompt} | {lic} | `{r['file_path']}` | `{r['dimensions']}` | `{r['format']}` | `{r['readiness_status']}` |"
        )
    out_path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate Jewish Quest visual asset registry.")
    parser.add_argument("--data", type=Path, default=DEFAULT_DATA_PATH)
    parser.add_argument("--export-md", type=Path, default=None)
    parser.add_argument("--skip-file-check", action="store_true")
    args = parser.parse_args()

    if not args.data.exists():
        print(f"ERROR: registry not found at {args.data}", file=sys.stderr)
        return 1

    records = json.loads(args.data.read_text(encoding="utf-8"))
    errors, warnings = validate_assets(records, check_files=not args.skip_file_check)

    cat_counts = Counter(r.get("visual_category") for r in records)
    status_counts = Counter(r.get("readiness_status") for r in records)
    ai_count = sum(1 for r in records if r.get("is_ai_reconstruction"))

    print(f"Validated {len(records)} visual assets (Archival: {len(records) - ai_count}, AI reconstructions: {ai_count})")
    print("By status:", dict(status_counts))
    print("By category:", dict(cat_counts))

    if warnings:
        print(f"\nWarnings ({len(warnings)}):")
        for w in warnings[:25]:
            print("  WARN:", w)
    if errors:
        print(f"\nErrors ({len(errors)}):", file=sys.stderr)
        for e in errors[:50]:
            print("  ERR:", e, file=sys.stderr)
        return 1

    if args.export_md:
        export_catalog_markdown(records, args.export_md)
        print(f"Exported 11-field catalog to {args.export_md}")

    print("OK: visual registry passed all checks.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
