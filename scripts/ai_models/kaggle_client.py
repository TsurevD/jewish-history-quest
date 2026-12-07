"""Official Kaggle CLI integration with batch-job tracking and safety guards.

IMPORTANT: Kaggle Notebooks provide temporary batch GPU/TPU compute
(~30h/wk T4 x2 GPU, ~20h/wk TPU v5e-8). NEVER assume a Kaggle Notebook is a
permanent API server.
"""

from __future__ import annotations

import csv
import io
import json
import shutil
import subprocess
from pathlib import Path
from typing import Any

from .config import find_kaggle_executable, has_kaggle_credentials, utc_now_iso
from .registry import ModelRegistry


class KaggleNotConfiguredError(RuntimeError):
    """Raised cleanly when official kaggle CLI or credentials are missing."""


class KaggleClient:
    """Thin, safe wrapper around the official `kaggle` CLI."""

    def __init__(self, registry: ModelRegistry | None = None) -> None:
        self.registry = registry

    @staticmethod
    def health_check() -> dict[str, Any]:
        cli_path = find_kaggle_executable()
        creds_ok = has_kaggle_credentials()
        return {
            "cli_installed": bool(cli_path),
            "cli_path": cli_path,
            "credentials_configured": creds_ok,
            "ready": bool(cli_path and creds_ok),
            "batch_only_warning": "Kaggle GPU/TPU notebooks are temporary batch compute (~30h/wk T4 x2, 12h max/session) — NOT permanent API servers.",
            "setup_hint": (
                "Place kaggle.json at ~/.kaggle/kaggle.json (Windows: %USERPROFILE%\\.kaggle\\kaggle.json) or set KAGGLE_USERNAME & KAGGLE_KEY in backend .env."
                if cli_path and not creds_ok
                else (
                    "Install `pip install kaggle` and place kaggle.json at ~/.kaggle/kaggle.json."
                    if not cli_path
                    else "Ready."
                )
            ),
        }

    def _run_cli(self, args: list[str], timeout_sec: int = 120) -> str:
        hc = self.health_check()
        if not hc["cli_installed"] or not hc["cli_path"]:
            raise KaggleNotConfiguredError(
                "Official `kaggle` CLI is not installed. Run `pip install kaggle` first."
            )
        if not hc["credentials_configured"]:
            raise KaggleNotConfiguredError(
                "Kaggle API credentials missing. Save kaggle.json to ~/.kaggle/kaggle.json "
                "(Windows: %USERPROFILE%\\.kaggle\\kaggle.json) or set KAGGLE_USERNAME & KAGGLE_KEY."
            )
        proc = subprocess.run(
            [hc["cli_path"], *args],
            capture_output=True,
            text=True,
            timeout=timeout_sec,
            check=False,
        )
        if proc.returncode != 0:
            err = (proc.stderr or proc.stdout or "Unknown Kaggle CLI error").strip()
            raise RuntimeError(f"kaggle {' '.join(args)} failed (exit {proc.returncode}): {err}")
        return proc.stdout

    def discover_models(
        self,
        *,
        search: str | None = None,
        owner: str | None = None,
        sort_by: str = "hotness",
        limit: int = 15,
        save_to_registry: bool = False,
    ) -> list[dict[str, Any]]:
        args = ["models", "list", "--csv", "--sort-by", sort_by, "--page-size", str(max(1, min(limit, 50)))]
        if search:
            args.extend(["-s", search])
        if owner:
            args.extend(["--owner", owner])
        out = self._run_cli(args)
        rows = list(csv.DictReader(io.StringIO(out)))
        now = utc_now_iso()
        models: list[dict[str, Any]] = []
        for r in rows[:limit]:
            ref = r.get("ref") or r.get("id") or ""
            title = r.get("title") or ref.split("/")[-1]
            rec = {
                "model_id": f"kaggle:{ref}",
                "model_name": title,
                "source_platform": "kaggle",
                "repository_url": f"https://www.kaggle.com/models/{ref}",
                "category": "language",
                "model_task": "reasoning",
                "tasks": ["reasoning"],
                "license": "unknown",
                "commercial_use_allowed": None,
                "license_notes": "Inspect exact instance license on Kaggle Models before use.",
                "api_available": 0,
                "providers": ["kaggle-models"],
                "local_exec_available": 0,
                "kaggle_compatible": 1,
                "colab_compatible": 1,
                "pricing_model": "free_quota_batch",
                "estimated_cost": {
                    "free_quota_note": "Zero-egress mount inside Kaggle T4 x2 / TPU v5e-8 batch notebooks."
                },
                "likes_count": int(r.get("voteCount") or 0),
                "upstream_updated_at": r.get("updateTime"),
                "evaluation_status": "discovered",
                "requires_human_review": 1,
                "last_checked_at": now,
            }
            models.append(rec)
            if save_to_registry and self.registry and ref:
                self.registry.upsert_model(rec)
        return models

    def discover_datasets(self, *, search: str, limit: int = 15) -> list[dict[str, Any]]:
        out = self._run_cli(["datasets", "list", "--csv", "-s", search])
        rows = list(csv.DictReader(io.StringIO(out)))
        return [
            {
                "dataset_ref": r.get("ref"),
                "title": r.get("title"),
                "size": r.get("size"),
                "downloads": int(r.get("downloadCount") or 0),
                "votes": int(r.get("voteCount") or 0),
                "last_updated": r.get("lastUpdated"),
                "url": f"https://www.kaggle.com/datasets/{r.get('ref')}",
            }
            for r in rows[:limit]
        ]

    def download_model(self, model_instance_slug: str, dest_dir: Path, *, approve_download: bool = False) -> str:
        if not approve_download:
            raise PermissionError(
                "Model downloads are blocked by safety policy until explicitly approved (pass approve_download=True / --approve-download)."
            )
        dest_dir.mkdir(parents=True, exist_ok=True)
        return self._run_cli(["models", "instances", "versions", "download", model_instance_slug, "-p", str(dest_dir)], timeout_sec=600)

    def download_dataset(self, dataset_ref: str, dest_dir: Path, *, approve_download: bool = False, unzip: bool = True) -> str:
        if not approve_download:
            raise PermissionError(
                "Dataset downloads require explicit approval (pass approve_download=True / --approve-download)."
            )
        dest_dir.mkdir(parents=True, exist_ok=True)
        args = ["datasets", "download", "-d", dataset_ref, "-p", str(dest_dir)]
        if unzip:
            args.append("--unzip")
        return self._run_cli(args, timeout_sec=600)

    def push_notebook(
        self,
        kernel_dir: Path,
        *,
        agent_name: str = "research",
        model_id: str | None = None,
        workload_type: str = "benchmark",
    ) -> dict[str, Any]:
        meta_path = kernel_dir / "kernel-metadata.json"
        if not meta_path.is_file():
            raise FileNotFoundError(f"Missing kernel-metadata.json in {kernel_dir}")
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
        slug = meta["id"]
        stdout = self._run_cli(["kernels", "push", "-p", str(kernel_dir)])
        job_id = None
        if self.registry:
            job_id = self.registry.upsert_job({
                "platform": "kaggle",
                "kernel_slug": slug,
                "agent_name": agent_name,
                "model_id": model_id,
                "workload_type": workload_type,
                "status": "queued",
                "metadata": {"stdout": stdout.strip(), "enable_gpu": meta.get("enable_gpu", False)},
            })
        return {"job_id": job_id, "kernel_slug": slug, "status": "queued", "output": stdout.strip()}

    def check_notebook_status(self, kernel_slug: str, job_id: str | None = None) -> dict[str, Any]:
        stdout = self._run_cli(["kernels", "status", kernel_slug]).strip()
        low = stdout.lower()
        status = (
            "complete" if "complete" in low
            else "error" if "error" in low
            else "cancelled" if "cancel" in low
            else "running" if "running" in low
            else "queued"
        )
        if self.registry and job_id:
            self.registry.upsert_job({
                "job_id": job_id,
                "platform": "kaggle",
                "kernel_slug": kernel_slug,
                "status": status,
                "error_message": stdout if status == "error" else None,
                "metadata": {"raw_status": stdout},
            })
        return {"kernel_slug": kernel_slug, "status": status, "raw": stdout}

    def pull_notebook_output(self, kernel_slug: str, dest_dir: Path, job_id: str | None = None) -> dict[str, Any]:
        dest_dir.mkdir(parents=True, exist_ok=True)
        stdout = self._run_cli(["kernels", "output", kernel_slug, "-p", str(dest_dir)], timeout_sec=300).strip()
        if self.registry and job_id:
            self.registry.upsert_job({
                "job_id": job_id,
                "platform": "kaggle",
                "kernel_slug": kernel_slug,
                "status": "complete",
                "output_dir": str(dest_dir),
                "metadata": {"download_log": stdout},
            })
        return {"kernel_slug": kernel_slug, "output_dir": str(dest_dir), "raw": stdout}
