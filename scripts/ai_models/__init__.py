"""Shared Open AI Model Ecosystem for Jewish History Quest agents."""

from .config import get_db_path, detect_hardware, get_secret_status
from .registry import ModelRegistry
from .router import ModelRouter

__all__ = [
    "get_db_path",
    "detect_hardware",
    "get_secret_status",
    "ModelRegistry",
    "ModelRouter",
]
