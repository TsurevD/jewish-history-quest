"""Backend-only configuration, hardware detection, and safety gates.

SECURITY: Never prints, logs, or serializes raw API tokens.
"""

from __future__ import annotations

import os
import platform
import shutil
import sysconfig
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
SCHEMA_SQL_PATH = ROOT_DIR / "schema" / "ai_models.sql"
MODEL_SCHEMA_JSON_PATH = ROOT_DIR / "schema" / "ai_model.schema.json"
DEFAULT_DB_PATH = ROOT_DIR / "web" / "var" / "jhq.db"
ALL_PERSONS_PATH = ROOT_DIR / "data" / "all_persons.json"
BENCHMARK_OUT_DIR = ROOT_DIR / "data" / "ai_benchmarks"
KAGGLE_KERNELS_DIR = ROOT_DIR / "scripts" / "ai_models" / "kaggle_templates"


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def get_db_path(override: str | Path | None = None) -> Path:
    if override:
        return Path(override).expanduser().resolve()
    env_path = os.environ.get("JHQ_DB_PATH", "").strip()
    if env_path:
        return Path(env_path).expanduser().resolve()
    return DEFAULT_DB_PATH


def get_hf_token() -> str | None:
    """Returns HF token from backend environment only (never exposed to clients)."""
    tok = (os.environ.get("HF_TOKEN") or os.environ.get("HUGGINGFACE_HUB_TOKEN") or "").strip()
    return tok or None


def has_kaggle_credentials() -> bool:
    if os.environ.get("KAGGLE_USERNAME") and os.environ.get("KAGGLE_KEY"):
        return True
    if os.environ.get("KAGGLE_API_TOKEN"):
        return True
    return (Path.home() / ".kaggle" / "kaggle.json").is_file()


def env_allows_paid_inference() -> bool:
    return os.environ.get("AI_ALLOW_PAID_INFERENCE", "0").strip() == "1"


def max_unapproved_download_mb() -> int:
    try:
        return max(10, int(os.environ.get("AI_MAX_UNAPPROVED_DOWNLOAD_MB", "500")))
    except ValueError:
        return 500


def find_kaggle_executable() -> str | None:
    """Locates official `kaggle` CLI on PATH or in Python's user Scripts directory."""
    found = shutil.which("kaggle")
    if found:
        return found
    for scheme in ("nt_user", "posix_user", None):
        try:
            scripts_dir = sysconfig.get_path("scripts", scheme) if scheme else sysconfig.get_path("scripts")
        except Exception:
            scripts_dir = None
        if scripts_dir:
            for name in ("kaggle.exe", "kaggle"):
                cand = Path(scripts_dir) / name
                if cand.is_file():
                    return str(cand)
    return None


def get_secret_status() -> dict[str, Any]:
    """Safe boolean status report — never exposes secret values."""
    return {
        "hf_token_configured": bool(get_hf_token()),
        "hf_cache_token_exists": (Path.home() / ".cache" / "huggingface" / "token").is_file(),
        "kaggle_credentials_configured": has_kaggle_credentials(),
        "kaggle_cli_installed": bool(find_kaggle_executable()),
        "ollama_cli_installed": bool(shutil.which("ollama")),
        "env_allow_paid_inference": env_allows_paid_inference(),
        "max_unapproved_download_mb": max_unapproved_download_mb(),
    }


def detect_hardware() -> dict[str, Any]:
    """Lightweight local host hardware profile (avoids slow torch import)."""
    ram_gb: float | None = None
    try:
        if os.name == "nt":
            import ctypes

            class MEMORYSTATUSEX(ctypes.Structure):
                _fields_ = [
                    ("dwLength", ctypes.c_ulong),
                    ("dwMemoryLoad", ctypes.c_ulong),
                    ("ullTotalPhys", ctypes.c_ulonglong),
                    ("ullAvailPhys", ctypes.c_ulonglong),
                    ("ullTotalPageFile", ctypes.c_ulonglong),
                    ("ullAvailPageFile", ctypes.c_ulonglong),
                    ("ullTotalVirtual", ctypes.c_ulonglong),
                    ("ullAvailVirtual", ctypes.c_ulonglong),
                    ("ullAvailExtendedVirtual", ctypes.c_ulonglong),
                ]

            stat = MEMORYSTATUSEX()
            stat.dwLength = ctypes.sizeof(MEMORYSTATUSEX)
            if ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(stat)):
                ram_gb = round(stat.ullTotalPhys / (1024**3), 1)
        elif hasattr(os, "sysconf"):
            pages = os.sysconf("SC_PHYS_PAGES")
            page_size = os.sysconf("SC_PAGE_SIZE")
            ram_gb = round((pages * page_size) / (1024**3), 1)
    except Exception:
        ram_gb = None

    has_nvidia = bool(shutil.which("nvidia-smi"))
    disk = shutil.disk_usage(ROOT_DIR)
    return {
        "os": platform.system(),
        "machine": platform.machine(),
        "python": platform.python_version(),
        "cpu_cores": os.cpu_count() or 1,
        "ram_gb": ram_gb,
        "nvidia_gpu_detected": has_nvidia,
        "estimated_usable_vram_gb": 0.0 if not has_nvidia else None,
        "disk_free_gb": round(disk.free / (1024**3), 1),
        "disk_total_gb": round(disk.total / (1024**3), 1),
    }


# License classification — never assume commercial freedom without checking
PERMISSIVE_COMMERCIAL_LICENSES = {
    "apache-2.0",
    "mit",
    "bsd-2-clause",
    "bsd-3-clause",
    "isc",
    "cc0-1.0",
    "cc-by-4.0",
    "unlicense",
    "mpl-2.0",
}

NON_COMMERCIAL_LICENSES = {
    "cc-by-nc-4.0",
    "cc-by-nc-sa-4.0",
    "cc-by-nc-nd-4.0",
    "cc-by-nc-3.0",
    "flux-1-dev-non-commercial-license",
    "qwen-research",
    "non-commercial",
}


def classify_license(raw_license: str | None) -> tuple[str, int | None, str]:
    """Returns (normalized_slug, commercial_use_allowed [1|0|None], note)."""
    if not raw_license:
        return ("unknown", None, "License not specified on repository; requires manual review.")
    slug = raw_license.strip().lower().replace("license:", "")
    if slug in PERMISSIVE_COMMERCIAL_LICENSES:
        return (slug, 1, f"Permissive open license ({slug}); verify specific checkpoint card before production.")
    if slug in NON_COMMERCIAL_LICENSES or "nc" in slug.split("-") or "non-commercial" in slug:
        return (slug, 0, f"Non-commercial / research restriction ({slug}); restricted from commercial production.")
    if slug in {"gemma", "llama3", "llama3.1", "llama3.2", "llama3.3", "mistral-research", "stability-ai-community"}:
        return (slug, None, f"Custom vendor/community license ({slug}); check revenue/MAU and redistribution terms.")
    return (slug, None, f"Custom or unrecognized license ({slug}); human legal review required.")
