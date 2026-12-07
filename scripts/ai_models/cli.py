#!/usr/bin/env python3
"""Unified CLI for the Jewish History Quest Open AI Model Ecosystem.

Examples:
  python -m scripts.ai_models.cli seed
  python -m scripts.ai_models.cli status
  python -m scripts.ai_models.cli list --category research --local-only
  python -m scripts.ai_models.cli discover-hf --task feature-extraction --search bge --limit 5 --save
  python -m scripts.ai_models.cli discover-hf-datasets --search biography --limit 5
  python -m scripts.ai_models.cli route research embeddings
  python -m scripts.ai_models.cli benchmark hf:Qwen/Qwen3-4B --runtime heuristic_baseline
  python -m scripts.ai_models.cli export-kaggle-bench hf:Qwen/Qwen3-8B
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from .benchmark_lab import export_kaggle_benchmark_kernel, run_benchmark
from .config import detect_hardware, get_secret_status
from .hf_client import (
    discover_hf_datasets,
    discover_hf_models,
    refresh_curated_hf_metadata,
)
from .kaggle_client import KaggleClient, KaggleNotConfiguredError
from .registry import ModelRegistry
from .router import ModelRouter


def _print_json(data: object) -> None:
    print(json.dumps(data, ensure_ascii=False, indent=2))


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Jewish History Quest — Open AI Model Ecosystem CLI")
    parser.add_argument("--db", help="Optional override path to SQLite DB (default: web/var/jhq.db)")
    sub = parser.add_subparsers(dest="cmd", required=True)

    sub.add_parser("init", help="Create additive ai_models tables if absent")
    sub.add_parser("seed", help="Init schema and seed curated open-model metadata, routes, and providers")
    sub.add_parser("status", help="Show DB stats, hardware snapshot, and secret availability (no secret values)")
    sub.add_parser("providers", help="List configured providers and paid-inference safety gates")
    sub.add_parser("refresh-hf", help="Refresh live downloads/likes/licenses for existing hf:* entries")

    p_list = sub.add_parser("list", help="Query registered models with 12-facet filtering")
    p_list.add_argument("--search")
    p_list.add_argument("--platform", choices=["huggingface", "kaggle", "local", "other"])
    p_list.add_argument("--category", choices=["language", "research", "visual", "analytics"])
    p_list.add_argument("--task")
    p_list.add_argument("--arch")
    p_list.add_argument("--license")
    p_list.add_argument("--commercial-only", action="store_true")
    p_list.add_argument("--framework")
    p_list.add_argument("--min-params", type=float)
    p_list.add_argument("--max-params", type=float)
    p_list.add_argument("--max-ram", type=float)
    p_list.add_argument("--max-vram", type=float)
    p_list.add_argument("--min-context", type=int)
    p_list.add_argument("--lang")
    p_list.add_argument("--quant")
    p_list.add_argument("--provider")
    p_list.add_argument("--local-only", action="store_true")
    p_list.add_argument("--kaggle-only", action="store_true")
    p_list.add_argument("--api-only", action="store_true")
    p_list.add_argument("--status")
    p_list.add_argument("--sort", default="downloads", choices=["downloads", "likes", "updated", "params_asc", "params_desc", "name"])
    p_list.add_argument("--limit", type=int, default=30)
    p_list.add_argument("--json", action="store_true")

    p_dhf = sub.add_parser("discover-hf", help="Live model discovery on Hugging Face Hub (metadata only)")
    p_dhf.add_argument("--search")
    p_dhf.add_argument("--task", help="HF pipeline_tag (e.g. text-generation, feature-extraction, text-to-image)")
    p_dhf.add_argument("--library", help="e.g. transformers, diffusers, gguf")
    p_dhf.add_argument("--lang")
    p_dhf.add_argument("--license", help="e.g. apache-2.0, mit")
    p_dhf.add_argument("--provider", help="Filter by HF inference provider")
    p_dhf.add_argument("--sort", default="downloads")
    p_dhf.add_argument("--limit", type=int, default=10)
    p_dhf.add_argument("--save", action="store_true", help="Upsert discovered metadata into ai_models")

    p_hfd = sub.add_parser("discover-hf-datasets", help="Discover datasets on Hugging Face Hub")
    p_hfd.add_argument("--search")
    p_hfd.add_argument("--lang")
    p_hfd.add_argument("--limit", type=int, default=10)

    p_dk = sub.add_parser("discover-kaggle", help="Discover models or datasets via official Kaggle CLI")
    p_dk.add_argument("--kind", choices=["models", "datasets"], default="models")
    p_dk.add_argument("--search", default="")
    p_dk.add_argument("--limit", type=int, default=10)
    p_dk.add_argument("--save", action="store_true")

    p_route = sub.add_parser("route", help="Resolve optimal model for an agent & task")
    p_route.add_argument("agent", choices=["research", "quest", "website", "visual", "analytics"])
    p_route.add_argument("task")
    p_route.add_argument("--max-ram", type=float)
    p_route.add_argument("--max-vram", type=float)
    p_route.add_argument("--allow-non-commercial", action="store_true")
    p_route.add_argument("--no-batch", action="store_true")
    p_route.add_argument("--allow-paid", action="store_true")
    p_route.add_argument("--lang")

    p_bench = sub.add_parser("benchmark", help="Run Model Testing Lab evaluation suite")
    p_bench.add_argument("model_id", help="Canonical ID, e.g. hf:Qwen/Qwen3-4B")
    p_bench.add_argument("--runtime", default="heuristic_baseline", choices=["heuristic_baseline", "hf_provider"])
    p_bench.add_argument("--approve-paid", action="store_true", help="Explicit confirmation for paid remote inference")

    p_exp = sub.add_parser("export-kaggle-bench", help="Export Kaggle T4 x2 GPU batch benchmark kernel template")
    p_exp.add_argument("model_id", help="Canonical ID, e.g. hf:Qwen/Qwen3-8B")
    p_exp.add_argument("--username", default="YOUR_KAGGLE_USERNAME")

    args = parser.parse_args(argv)
    reg = ModelRegistry(args.db)

    if args.cmd == "init":
        reg.init_schema()
        print(f"Schema initialized at {reg.db_path}")
        return 0

    if args.cmd == "seed":
        res = reg.seed_defaults()
        _print_json({"db_path": str(reg.db_path), **res})
        return 0

    if args.cmd == "status":
        reg.init_schema()
        _print_json({
            "db_path": str(reg.db_path),
            "registry_stats": reg.get_stats(),
            "hardware": detect_hardware(),
            "secrets_and_tools": get_secret_status(),
            "kaggle": KaggleClient.health_check(),
        })
        return 0

    if args.cmd == "providers":
        reg.init_schema()
        _print_json(reg.list_providers())
        return 0

    if args.cmd == "refresh-hf":
        reg.init_schema()
        res = refresh_curated_hf_metadata(reg)
        _print_json(res)
        return 0

    if args.cmd == "list":
        reg.init_schema()
        rows = reg.query_models(
            search=args.search,
            platform=args.platform,
            category=args.category,
            task=args.task,
            architecture=args.arch,
            license_filter=args.license,
            commercial_only=args.commercial_only,
            framework=args.framework,
            min_params_b=args.min_params,
            max_params_b=args.max_params,
            max_ram_gb=args.max_ram,
            max_vram_gb=args.max_vram,
            min_context=args.min_context,
            language=args.lang,
            quantization=args.quant,
            provider=args.provider,
            local_only=args.local_only,
            kaggle_only=args.kaggle_only,
            api_only=args.api_only,
            status=args.status,
            sort_by=args.sort,
            limit=args.limit,
        )
        if args.json:
            _print_json(rows)
        else:
            print(f"Found {len(rows)} model(s):")
            for m in rows:
                comm = "YES" if m["commercial_use_allowed"] == 1 else ("NO" if m["commercial_use_allowed"] == 0 else "REVIEW")
                pb = f"{m['parameter_count_b']}B" if m["parameter_count_b"] is not None else "n/a"
                rt = ("LOC " if m["local_exec_available"] else "") + ("KAG " if m["kaggle_compatible"] else "") + ("API" if m["api_available"] else "")
                print(f"  {m['model_id']:48s} | {m['category']:9s} | {m['model_task']:18s} | {pb:6s} | {m['license']:18s} ({comm:6s}) | dl={m['downloads_count']:>9d} | {rt}")
        return 0

    if args.cmd == "discover-hf":
        reg.init_schema()
        found = discover_hf_models(
            search=args.search,
            pipeline_tag=args.task,
            library=args.library,
            language=args.lang,
            license_filter=args.license,
            inference_provider=args.provider,
            sort=args.sort,
            limit=args.limit,
            save_to_registry=reg if args.save else None,
        )
        _print_json({
            "saved": args.save,
            "count": len(found),
            "models": [
                {
                    "model_id": m["model_id"],
                    "task": m["model_task"],
                    "params_b": m["parameter_count_b"],
                    "license": m["license"],
                    "commercial": m["commercial_use_allowed"],
                    "downloads": m["downloads_count"],
                    "providers": m["providers"],
                    "local_ok": bool(m["local_exec_available"]),
                    "kaggle_ok": bool(m["kaggle_compatible"]),
                }
                for m in found
            ],
        })
        return 0

    if args.cmd == "discover-hf-datasets":
        _print_json(discover_hf_datasets(search=args.search, language=args.lang, limit=args.limit))
        return 0

    if args.cmd == "discover-kaggle":
        reg.init_schema()
        kc = KaggleClient(reg)
        try:
            if args.kind == "models":
                _print_json(kc.discover_models(search=args.search or None, limit=args.limit, save_to_registry=args.save))
            else:
                _print_json(kc.discover_datasets(search=args.search or "history", limit=args.limit))
            return 0
        except KaggleNotConfiguredError as exc:
            _print_json({"ok": False, "error": str(exc), "health": kc.health_check()})
            return 0

    if args.cmd == "route":
        reg.init_schema()
        res = ModelRouter(reg).resolve_model(
            args.agent,
            args.task,
            max_ram_gb=args.max_ram,
            max_vram_gb=args.max_vram,
            require_commercial=not args.allow_non_commercial,
            allow_batch_compute=not args.no_batch,
            allow_paid_api=args.allow_paid,
            language=args.lang,
        )
        _print_json(res)
        return 0

    if args.cmd == "benchmark":
        reg.init_schema()
        res = run_benchmark(reg, args.model_id, runtime=args.runtime, approve_paid=args.approve_paid)
        compact = {k: v for k, v in res.items() if k != "raw_results"}
        compact["cases_summary"] = res["raw_results"]["cases"]
        _print_json(compact)
        return 0

    if args.cmd == "export-kaggle-bench":
        reg.init_schema()
        _print_json(export_kaggle_benchmark_kernel(reg, args.model_id, kaggle_username=args.username))
        return 0

    return 1


if __name__ == "__main__":
    raise SystemExit(main())
