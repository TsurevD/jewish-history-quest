"""SQLite Model Registry DAO, multi-facet filter engine, and curated seed data."""

from __future__ import annotations

import json
import sqlite3
import uuid
from pathlib import Path
from typing import Any

from .config import SCHEMA_SQL_PATH, get_db_path, utc_now_iso

VALID_AGENTS = ("research", "quest", "website", "visual", "analytics")
VALID_CATEGORIES = ("language", "research", "visual", "analytics")

# ---------------------------------------------------------------------------
# Curated metadata-only seed catalog (ZERO weights downloaded automatically)
# ---------------------------------------------------------------------------
CURATED_MODELS: list[dict[str, Any]] = [
    # --- A. LANGUAGE MODELS ---
    {
        "model_id": "hf:Qwen/Qwen3-8B",
        "model_name": "Qwen3 8B",
        "source_platform": "huggingface",
        "repository_url": "https://huggingface.co/Qwen/Qwen3-8B",
        "category": "language",
        "model_task": "reasoning",
        "tasks": ["reasoning", "research-assistance", "question-generation", "summarization", "translation"],
        "architecture": "qwen3",
        "framework": "transformers",
        "license": "apache-2.0",
        "commercial_use_allowed": 1,
        "license_notes": "Apache-2.0 open weights; verify individual model card on HF Hub.",
        "parameter_count_b": 8.0,
        "context_length": 32768,
        "quantization": "bf16",
        "required_ram_gb": 16.0,
        "required_vram_gb": 16.0,
        "disk_size_gb": 16.4,
        "supported_languages": ["en", "ru", "he", "es", "fr", "ar", "de", "zh", "multilingual"],
        "api_available": 1,
        "providers": ["together", "fireworks", "novita", "nebius"],
        "local_exec_available": 0,
        "kaggle_compatible": 1,
        "colab_compatible": 1,
        "pricing_model": "hybrid",
        "estimated_cost": {
            "input_per_1m_usd": None,
            "output_per_1m_usd": None,
            "free_quota_note": "Free on Kaggle T4 x2 (~30h/wk batch); HF Inference Providers require PRO ($9/mo, $2 credit) or pre-paid credits."
        },
        "evaluation_status": "shortlisted",
        "requires_human_review": 1,
    },
    {
        "model_id": "hf:Qwen/Qwen3-14B",
        "model_name": "Qwen3 14B",
        "source_platform": "huggingface",
        "repository_url": "https://huggingface.co/Qwen/Qwen3-14B",
        "category": "language",
        "model_task": "question-generation",
        "tasks": ["reasoning", "question-generation", "summarization", "translation", "research-assistance"],
        "architecture": "qwen3",
        "framework": "transformers",
        "license": "apache-2.0",
        "commercial_use_allowed": 1,
        "license_notes": "Apache-2.0 open weights; fits Kaggle T4 x2 in 4-bit/8-bit.",
        "parameter_count_b": 14.0,
        "context_length": 32768,
        "quantization": "int8",
        "required_ram_gb": 24.0,
        "required_vram_gb": 18.0,
        "disk_size_gb": 28.0,
        "supported_languages": ["en", "ru", "he", "es", "fr", "ar", "de", "zh", "multilingual"],
        "api_available": 1,
        "providers": ["together", "nebius", "novita"],
        "local_exec_available": 0,
        "kaggle_compatible": 1,
        "colab_compatible": 1,
        "pricing_model": "hybrid",
        "estimated_cost": {
            "free_quota_note": "Batch-viable on Kaggle T4 x2 (32 GB total VRAM); hosted API is pay-as-you-go."
        },
        "evaluation_status": "shortlisted",
        "requires_human_review": 1,
    },
    {
        "model_id": "hf:Qwen/Qwen3-32B",
        "model_name": "Qwen3 32B (4-bit batch / API)",
        "source_platform": "huggingface",
        "repository_url": "https://huggingface.co/Qwen/Qwen3-32B",
        "category": "language",
        "model_task": "reasoning",
        "tasks": ["reasoning", "research-assistance", "summarization", "question-generation", "translation"],
        "architecture": "qwen3",
        "framework": "transformers",
        "license": "apache-2.0",
        "commercial_use_allowed": 1,
        "license_notes": "Apache-2.0; too large for local 16 GB laptop.",
        "parameter_count_b": 32.0,
        "context_length": 32768,
        "quantization": "q4_k_m",
        "required_ram_gb": 32.0,
        "required_vram_gb": 22.0,
        "disk_size_gb": 20.0,
        "supported_languages": ["en", "ru", "he", "es", "fr", "ar", "de", "zh", "multilingual"],
        "api_available": 1,
        "providers": ["together", "fireworks", "nebius"],
        "local_exec_available": 0,
        "kaggle_compatible": 1,
        "colab_compatible": 0,
        "pricing_model": "hybrid",
        "estimated_cost": {
            "free_quota_note": "4-bit sharded across Kaggle T4 x2 (32 GB VRAM) for batch evaluation only; NOT permanent API."
        },
        "evaluation_status": "discovered",
        "requires_human_review": 1,
    },
    {
        "model_id": "hf:Qwen/Qwen3-4B",
        "model_name": "Qwen3 4B (Local CPU candidate)",
        "source_platform": "huggingface",
        "repository_url": "https://huggingface.co/Qwen/Qwen3-4B",
        "category": "language",
        "model_task": "summarization",
        "tasks": ["summarization", "translation", "question-generation", "reasoning"],
        "architecture": "qwen3",
        "framework": "gguf",
        "license": "apache-2.0",
        "commercial_use_allowed": 1,
        "license_notes": "Apache-2.0; compact enough for Q4 local CPU experiments on 16 GB RAM.",
        "parameter_count_b": 4.0,
        "context_length": 32768,
        "quantization": "q4_k_m",
        "required_ram_gb": 6.0,
        "required_vram_gb": 0.0,
        "disk_size_gb": 2.7,
        "supported_languages": ["en", "ru", "he", "es", "fr", "de", "multilingual"],
        "api_available": 1,
        "providers": ["hf-inference"],
        "local_exec_available": 1,
        "kaggle_compatible": 1,
        "colab_compatible": 1,
        "pricing_model": "free_local",
        "estimated_cost": {
            "input_per_1m_usd": 0.0,
            "output_per_1m_usd": 0.0,
            "free_quota_note": "Free when executed locally (CPU Q4 via llama.cpp/Ollama; requires download approval ~2.7 GB)."
        },
        "evaluation_status": "shortlisted",
        "requires_human_review": 1,
    },
    {
        "model_id": "hf:Qwen/Qwen2.5-Coder-7B-Instruct",
        "model_name": "Qwen2.5-Coder 7B Instruct",
        "source_platform": "huggingface",
        "repository_url": "https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct",
        "category": "language",
        "model_task": "coding",
        "tasks": ["coding", "code-review", "test-generation"],
        "architecture": "qwen2",
        "framework": "transformers",
        "license": "apache-2.0",
        "commercial_use_allowed": 1,
        "license_notes": "Apache-2.0 (note: avoid 3B sub-variant which used Qwen Research license).",
        "parameter_count_b": 7.6,
        "context_length": 131072,
        "quantization": "q4_k_m",
        "required_ram_gb": 10.0,
        "required_vram_gb": 0.0,
        "disk_size_gb": 4.7,
        "supported_languages": ["en", "ru", "code"],
        "api_available": 1,
        "providers": ["together", "hf-inference"],
        "local_exec_available": 1,
        "kaggle_compatible": 1,
        "colab_compatible": 1,
        "pricing_model": "hybrid",
        "estimated_cost": {
            "free_quota_note": "Slow on local CPU in Q4 (~4.7 GB download); fast on Kaggle T4 x2 or pay-per-token HF Providers."
        },
        "evaluation_status": "shortlisted",
        "requires_human_review": 1,
    },
    {
        "model_id": "hf:Qwen/Qwen2.5-Coder-32B-Instruct",
        "model_name": "Qwen2.5-Coder 32B Instruct",
        "source_platform": "huggingface",
        "repository_url": "https://huggingface.co/Qwen/Qwen2.5-Coder-32B-Instruct",
        "category": "language",
        "model_task": "coding",
        "tasks": ["coding", "code-review", "test-generation"],
        "architecture": "qwen2",
        "framework": "transformers",
        "license": "apache-2.0",
        "commercial_use_allowed": 1,
        "license_notes": "Apache-2.0; high-accuracy code review via Kaggle batch or HF Providers.",
        "parameter_count_b": 32.5,
        "context_length": 131072,
        "quantization": "bf16",
        "required_ram_gb": 32.0,
        "required_vram_gb": 22.0,
        "disk_size_gb": 20.0,
        "supported_languages": ["en", "ru", "code"],
        "api_available": 1,
        "providers": ["together", "fireworks", "nebius"],
        "local_exec_available": 0,
        "kaggle_compatible": 1,
        "colab_compatible": 0,
        "pricing_model": "pay_per_token",
        "estimated_cost": {
            "free_quota_note": "Hosted via HF Inference Providers (paid credits); 4-bit batch possible on Kaggle T4 x2."
        },
        "evaluation_status": "discovered",
        "requires_human_review": 1,
    },
    {
        "model_id": "kaggle:google/gemma-2/transformers/gemma-2-9b-it",
        "model_name": "Gemma 2 9B Instruct (Kaggle Models)",
        "source_platform": "kaggle",
        "repository_url": "https://www.kaggle.com/models/google/gemma-2",
        "category": "language",
        "model_task": "question-generation",
        "tasks": ["question-generation", "summarization", "reasoning"],
        "architecture": "gemma2",
        "framework": "transformers",
        "license": "gemma",
        "commercial_use_allowed": None,
        "license_notes": "Gemma Terms of Use (requires accepting agreement on Kaggle + prohibited-use compliance check).",
        "parameter_count_b": 9.2,
        "context_length": 8192,
        "quantization": "bf16",
        "required_ram_gb": 16.0,
        "required_vram_gb": 18.0,
        "disk_size_gb": 18.5,
        "supported_languages": ["en", "ru", "es", "fr", "de"],
        "api_available": 0,
        "providers": ["kaggle-models"],
        "local_exec_available": 0,
        "kaggle_compatible": 1,
        "colab_compatible": 1,
        "pricing_model": "free_quota_batch",
        "estimated_cost": {
            "free_quota_note": "Zero-egress mount inside Kaggle T4 x2 notebooks (~30h/wk free quota)."
        },
        "evaluation_status": "discovered",
        "requires_human_review": 1,
    },
    # --- B. RESEARCH MODELS ---
    {
        "model_id": "hf:BAAI/bge-m3",
        "model_name": "BGE-M3 Multilingual Embeddings",
        "source_platform": "huggingface",
        "repository_url": "https://huggingface.co/BAAI/bge-m3",
        "category": "research",
        "model_task": "embeddings",
        "tasks": ["embeddings", "semantic-search", "deduplication", "clustering"],
        "architecture": "xlm-roberta",
        "framework": "transformers",
        "license": "mit",
        "commercial_use_allowed": 1,
        "license_notes": "MIT license; supports dense, sparse, and multi-vector retrieval across 100+ languages incl. ru/en/he.",
        "parameter_count_b": 0.568,
        "context_length": 8192,
        "quantization": "fp16",
        "required_ram_gb": 4.0,
        "required_vram_gb": 0.0,
        "disk_size_gb": 2.3,
        "supported_languages": ["en", "ru", "he", "ar", "es", "fr", "de", "yi", "multilingual"],
        "api_available": 1,
        "providers": ["hf-inference", "nebius"],
        "local_exec_available": 1,
        "kaggle_compatible": 1,
        "colab_compatible": 1,
        "pricing_model": "free_local",
        "estimated_cost": {
            "input_per_1m_usd": 0.0,
            "free_quota_note": "Ideal free local CPU embedding model for 300-5,000 JCWC biographies."
        },
        "evaluation_status": "shortlisted",
        "requires_human_review": 0,
    },
    {
        "model_id": "hf:BAAI/bge-reranker-v2-m3",
        "model_name": "BGE-Reranker-v2-M3",
        "source_platform": "huggingface",
        "repository_url": "https://huggingface.co/BAAI/bge-reranker-v2-m3",
        "category": "research",
        "model_task": "reranking",
        "tasks": ["reranking", "evidence-matching"],
        "architecture": "xlm-roberta",
        "framework": "transformers",
        "license": "apache-2.0",
        "commercial_use_allowed": 1,
        "license_notes": "Apache-2.0; lightweight multilingual cross-encoder for source evidence ranking.",
        "parameter_count_b": 0.568,
        "context_length": 8192,
        "quantization": "fp16",
        "required_ram_gb": 4.0,
        "required_vram_gb": 0.0,
        "disk_size_gb": 2.3,
        "supported_languages": ["en", "ru", "he", "es", "fr", "de", "multilingual"],
        "api_available": 0,
        "providers": [],
        "local_exec_available": 1,
        "kaggle_compatible": 1,
        "colab_compatible": 1,
        "pricing_model": "free_local",
        "estimated_cost": {"free_quota_note": "Free local CPU reranking."},
        "evaluation_status": "shortlisted",
        "requires_human_review": 0,
    },
    {
        "model_id": "hf:urchade/gliner_multi-v2.1",
        "model_name": "GLiNER Multi v2.1 (Zero-Shot NER)",
        "source_platform": "huggingface",
        "repository_url": "https://huggingface.co/urchade/gliner_multi-v2.1",
        "category": "research",
        "model_task": "ner",
        "tasks": ["ner", "information-extraction"],
        "architecture": "deberta-v3",
        "framework": "transformers",
        "license": "apache-2.0",
        "commercial_use_allowed": 1,
        "license_notes": "Apache-2.0 on v2.1 checkpoints (older v1 checkpoints were CC BY-NC; pin exact revision).",
        "parameter_count_b": 0.3,
        "context_length": 512,
        "quantization": "none",
        "required_ram_gb": 3.0,
        "required_vram_gb": 0.0,
        "disk_size_gb": 1.2,
        "supported_languages": ["en", "ru", "es", "fr", "de", "it", "pt", "multilingual"],
        "api_available": 0,
        "providers": [],
        "local_exec_available": 1,
        "kaggle_compatible": 1,
        "colab_compatible": 1,
        "pricing_model": "free_local",
        "estimated_cost": {"free_quota_note": "Free fast local CPU NER for dates, places, titles, sources."},
        "evaluation_status": "shortlisted",
        "requires_human_review": 1,
    },
    {
        "model_id": "hf:MoritzLaurer/mDeBERTa-v3-base-mnli-xnli",
        "model_name": "mDeBERTa-v3 Zero-Shot Classifier",
        "source_platform": "huggingface",
        "repository_url": "https://huggingface.co/MoritzLaurer/mDeBERTa-v3-base-mnli-xnli",
        "category": "research",
        "model_task": "text-classification",
        "tasks": ["text-classification", "evidence-entailment"],
        "architecture": "deberta-v2",
        "framework": "transformers",
        "license": "mit",
        "commercial_use_allowed": 1,
        "license_notes": "MIT license; useful for era/category classification and claim-vs-source NLI triage (NOT proof of identity).",
        "parameter_count_b": 0.279,
        "context_length": 512,
        "quantization": "none",
        "required_ram_gb": 2.5,
        "required_vram_gb": 0.0,
        "disk_size_gb": 0.6,
        "supported_languages": ["en", "ru", "he", "ar", "es", "fr", "de", "multilingual"],
        "api_available": 1,
        "providers": ["hf-inference"],
        "local_exec_available": 1,
        "kaggle_compatible": 1,
        "colab_compatible": 1,
        "pricing_model": "free_local",
        "estimated_cost": {"free_quota_note": "Free fast local CPU inference (~0.6 GB download)."},
        "evaluation_status": "shortlisted",
        "requires_human_review": 1,
    },
    {
        "model_id": "hf:PaddlePaddle/PaddleOCR",
        "model_name": "PaddleOCR (PP-OCRv4 Multilingual)",
        "source_platform": "huggingface",
        "repository_url": "https://github.com/PaddlePaddle/PaddleOCR",
        "category": "research",
        "model_task": "ocr",
        "tasks": ["ocr", "information-extraction"],
        "architecture": "pp-ocrv4",
        "framework": "paddleocr",
        "license": "apache-2.0",
        "commercial_use_allowed": 1,
        "license_notes": "Apache-2.0; handles Cyrillic, Latin, Arabic, Hebrew (verify script pack accuracy on archival scans).",
        "parameter_count_b": 0.08,
        "context_length": None,
        "quantization": "none",
        "required_ram_gb": 2.0,
        "required_vram_gb": 0.0,
        "disk_size_gb": 0.3,
        "supported_languages": ["en", "ru", "he", "ar", "fr", "de", "es", "multilingual"],
        "api_available": 0,
        "providers": [],
        "local_exec_available": 1,
        "kaggle_compatible": 1,
        "colab_compatible": 1,
        "pricing_model": "free_local",
        "estimated_cost": {"free_quota_note": "Free local CPU OCR for archival documents & captions."},
        "evaluation_status": "shortlisted",
        "requires_human_review": 1,
    },
    # --- C. VISUAL MODELS ---
    {
        "model_id": "hf:black-forest-labs/FLUX.1-schnell",
        "model_name": "FLUX.1 [schnell] (Apache-2.0)",
        "source_platform": "huggingface",
        "repository_url": "https://huggingface.co/black-forest-labs/FLUX.1-schnell",
        "category": "visual",
        "model_task": "text-to-image",
        "tasks": ["text-to-image"],
        "architecture": "flux",
        "framework": "diffusers",
        "license": "apache-2.0",
        "commercial_use_allowed": 1,
        "license_notes": "Apache-2.0 (unlike FLUX.1-dev which is non-commercial!). Always tag outputs as AI reconstructions (JQV-GAM-0002).",
        "parameter_count_b": 12.0,
        "context_length": None,
        "quantization": "fp8",
        "required_ram_gb": 24.0,
        "required_vram_gb": 16.0,
        "disk_size_gb": 23.8,
        "supported_languages": ["en"],
        "api_available": 1,
        "providers": ["fal", "replicate", "together"],
        "local_exec_available": 0,
        "kaggle_compatible": 1,
        "colab_compatible": 1,
        "pricing_model": "hybrid",
        "estimated_cost": {
            "per_image_usd": None,
            "free_quota_note": "Free batch generation on Kaggle T4 x2 (CPU offload / quantized); paid per-image via Fal/Replicate/Together."
        },
        "evaluation_status": "shortlisted",
        "requires_human_review": 1,
    },
    {
        "model_id": "hf:stabilityai/sd-turbo",
        "model_name": "SD-Turbo (Current Colab Notebook)",
        "source_platform": "huggingface",
        "repository_url": "https://huggingface.co/stabilityai/sd-turbo",
        "category": "visual",
        "model_task": "text-to-image",
        "tasks": ["text-to-image", "image-to-image"],
        "architecture": "sd21-turbo",
        "framework": "diffusers",
        "license": "stability-ai-community",
        "commercial_use_allowed": None,
        "license_notes": "Currently used in colab/jewish_quest_visual_studio.ipynb. Verify Stability AI Community License terms & revenue threshold before commercial scaling.",
        "parameter_count_b": 0.9,
        "context_length": None,
        "quantization": "fp16",
        "required_ram_gb": 12.0,
        "required_vram_gb": 6.0,
        "disk_size_gb": 3.5,
        "supported_languages": ["en"],
        "api_available": 0,
        "providers": [],
        "local_exec_available": 0,
        "kaggle_compatible": 1,
        "colab_compatible": 1,
        "pricing_model": "free_quota_batch",
        "estimated_cost": {"free_quota_note": "Currently executed in free Google Colab / Kaggle GPU notebooks."},
        "evaluation_status": "approved",
        "requires_human_review": 1,
    },
    {
        "model_id": "hf:ZhengPeng7/BiRefNet",
        "model_name": "BiRefNet Background Removal",
        "source_platform": "huggingface",
        "repository_url": "https://huggingface.co/ZhengPeng7/BiRefNet",
        "category": "visual",
        "model_task": "background-removal",
        "tasks": ["background-removal", "image-to-image"],
        "architecture": "birefnet",
        "framework": "transformers",
        "license": "mit",
        "commercial_use_allowed": 1,
        "license_notes": "MIT license; high-precision RGBA portrait cutouts for character cards.",
        "parameter_count_b": 0.22,
        "context_length": None,
        "quantization": "fp16",
        "required_ram_gb": 4.0,
        "required_vram_gb": 0.0,
        "disk_size_gb": 0.9,
        "supported_languages": [],
        "api_available": 0,
        "providers": [],
        "local_exec_available": 1,
        "kaggle_compatible": 1,
        "colab_compatible": 1,
        "pricing_model": "free_local",
        "estimated_cost": {"free_quota_note": "Free on local CPU (slow per portrait) or fast in Kaggle/Colab batch."},
        "evaluation_status": "shortlisted",
        "requires_human_review": 0,
    },
    {
        "model_id": "hf:google/siglip-base-patch16-384",
        "model_name": "SigLIP Base 384 (Image Classification / Tagging)",
        "source_platform": "huggingface",
        "repository_url": "https://huggingface.co/google/siglip-base-patch16-384",
        "category": "visual",
        "model_task": "image-classification",
        "tasks": ["image-classification", "embeddings"],
        "architecture": "siglip",
        "framework": "transformers",
        "license": "apache-2.0",
        "commercial_use_allowed": 1,
        "license_notes": "Apache-2.0; auto-tags Wikimedia portraits, detects watermarks/framing issues.",
        "parameter_count_b": 0.4,
        "context_length": None,
        "quantization": "none",
        "required_ram_gb": 3.0,
        "required_vram_gb": 0.0,
        "disk_size_gb": 0.8,
        "supported_languages": ["en"],
        "api_available": 0,
        "providers": [],
        "local_exec_available": 1,
        "kaggle_compatible": 1,
        "colab_compatible": 1,
        "pricing_model": "free_local",
        "estimated_cost": {"free_quota_note": "Free local CPU visual QA & zero-shot tagging."},
        "evaluation_status": "shortlisted",
        "requires_human_review": 0,
    },
    # --- D. ANALYTICS MODELS ---
    {
        "model_id": "local:microsoft/LightGBM",
        "model_name": "LightGBM (Tabular Classification / Difficulty / Churn)",
        "source_platform": "local",
        "repository_url": "https://github.com/microsoft/LightGBM",
        "category": "analytics",
        "model_task": "classification",
        "tasks": ["classification", "recommendation", "anomaly-detection"],
        "architecture": "gbdt",
        "framework": "lightgbm",
        "license": "mit",
        "commercial_use_allowed": 1,
        "license_notes": "MIT license; millisecond training & inference on local CPU over analytics_events.",
        "parameter_count_b": None,
        "context_length": None,
        "quantization": "none",
        "required_ram_gb": 1.0,
        "required_vram_gb": 0.0,
        "disk_size_gb": 0.02,
        "supported_languages": [],
        "api_available": 0,
        "providers": [],
        "local_exec_available": 1,
        "kaggle_compatible": 1,
        "colab_compatible": 1,
        "pricing_model": "free_local",
        "estimated_cost": {"free_quota_note": "100% free local CPU execution."},
        "evaluation_status": "approved",
        "requires_human_review": 0,
    },
    {
        "model_id": "hf:amazon/chronos-bolt-small",
        "model_name": "Amazon Chronos-Bolt Small (Time-Series Forecasting)",
        "source_platform": "huggingface",
        "repository_url": "https://huggingface.co/amazon/chronos-bolt-small",
        "category": "analytics",
        "model_task": "forecasting",
        "tasks": ["forecasting", "anomaly-detection"],
        "architecture": "t5-chronos",
        "framework": "transformers",
        "license": "apache-2.0",
        "commercial_use_allowed": 1,
        "license_notes": "Apache-2.0; zero-shot DAU/retention/quiz-completion forecasting.",
        "parameter_count_b": 0.048,
        "context_length": 2048,
        "quantization": "none",
        "required_ram_gb": 2.0,
        "required_vram_gb": 0.0,
        "disk_size_gb": 0.2,
        "supported_languages": [],
        "api_available": 0,
        "providers": [],
        "local_exec_available": 1,
        "kaggle_compatible": 1,
        "colab_compatible": 1,
        "pricing_model": "free_local",
        "estimated_cost": {"free_quota_note": "100% free fast local CPU forecasting (~200 MB download)."},
        "evaluation_status": "shortlisted",
        "requires_human_review": 0,
    },
    {
        "model_id": "local:scikit-learn/IsolationForest-HDBSCAN",
        "model_name": "scikit-learn Clustering & Anomaly Suite",
        "source_platform": "local",
        "repository_url": "https://scikit-learn.org/",
        "category": "analytics",
        "model_task": "clustering",
        "tasks": ["clustering", "anomaly-detection", "classification", "recommendation"],
        "architecture": "classical-ml",
        "framework": "scikit-learn",
        "license": "bsd-3-clause",
        "commercial_use_allowed": 1,
        "license_notes": "BSD-3-Clause; ideal for player cohort clustering & bot/drop-off anomaly detection.",
        "parameter_count_b": None,
        "context_length": None,
        "quantization": "none",
        "required_ram_gb": 1.0,
        "required_vram_gb": 0.0,
        "disk_size_gb": 0.05,
        "supported_languages": [],
        "api_available": 0,
        "providers": [],
        "local_exec_available": 1,
        "kaggle_compatible": 1,
        "colab_compatible": 1,
        "pricing_model": "free_local",
        "estimated_cost": {"free_quota_note": "100% free local CPU execution."},
        "evaluation_status": "approved",
        "requires_human_review": 0,
    },
]

# Default routing profiles for all 5 agents
DEFAULT_ROUTES: list[dict[str, Any]] = [
    # Research Agent
    {"agent_name": "research", "task": "embeddings", "primary": "hf:BAAI/bge-m3", "fallback": "hf:BAAI/bge-reranker-v2-m3", "runtime": "local_cpu", "notes": "Semantic dedup & RAG over JCWC biographies (ru/en/he)."},
    {"agent_name": "research", "task": "reranking", "primary": "hf:BAAI/bge-reranker-v2-m3", "fallback": "hf:BAAI/bge-m3", "runtime": "local_cpu", "notes": "Rank source snippets against origin/achievement claims."},
    {"agent_name": "research", "task": "ner", "primary": "hf:urchade/gliner_multi-v2.1", "fallback": "hf:Qwen/Qwen3-4B", "runtime": "local_cpu", "notes": "Zero-shot extraction of dates, birthplaces, archives, names."},
    {"agent_name": "research", "task": "classification", "primary": "hf:MoritzLaurer/mDeBERTa-v3-base-mnli-xnli", "fallback": "hf:Qwen/Qwen3-4B", "runtime": "local_cpu", "notes": "Era/category triage; NEVER used as sole proof of Jewish origin."},
    {"agent_name": "research", "task": "information-extraction", "primary": "hf:Qwen/Qwen3-8B", "fallback": "hf:Qwen/Qwen3-4B", "runtime": "kaggle_batch", "notes": "Structured draft extraction with mandatory citations & human review."},
    {"agent_name": "research", "task": "summarization", "primary": "hf:Qwen/Qwen3-8B", "fallback": "hf:Qwen/Qwen3-4B", "runtime": "kaggle_batch", "notes": "Biographical summarization (100-200 words per METHODOLOGY.md)."},
    # Quest Agent
    {"agent_name": "quest", "task": "story-generation", "primary": "hf:Qwen/Qwen3-14B", "fallback": "hf:Qwen/Qwen3-8B", "runtime": "kaggle_batch", "notes": "Narrative intros grounded strictly in verified JSON facts."},
    {"agent_name": "quest", "task": "question-generation", "primary": "hf:Qwen/Qwen3-14B", "fallback": "hf:Qwen/Qwen3-8B", "runtime": "kaggle_batch", "notes": "Multiple-choice, progressive hints, and QUIZ NIGHT drafting."},
    {"agent_name": "quest", "task": "difficulty-adaptation", "primary": "hf:Qwen/Qwen3-8B", "fallback": "hf:Qwen/Qwen3-4B", "runtime": "kaggle_batch", "notes": "Adapt clues across Beginner -> Expert levels."},
    {"agent_name": "quest", "task": "educational-explanations", "primary": "hf:Qwen/Qwen3-8B", "fallback": "hf:Qwen/Qwen3-4B", "runtime": "kaggle_batch", "notes": "Post-answer historical explanations with source attribution."},
    # Website Manager
    {"agent_name": "website", "task": "code-assistance", "primary": "hf:Qwen/Qwen2.5-Coder-7B-Instruct", "fallback": "hf:Qwen/Qwen2.5-Coder-32B-Instruct", "runtime": "local_cpu", "notes": "TypeScript/Next.js/Drizzle assistance (prefer 32B via Kaggle/API for complex reviews)."},
    {"agent_name": "website", "task": "code-review", "primary": "hf:Qwen/Qwen2.5-Coder-32B-Instruct", "fallback": "hf:Qwen/Qwen2.5-Coder-7B-Instruct", "runtime": "kaggle_batch", "notes": "Security/diff review batches; HF Provider gated on approval."},
    {"agent_name": "website", "task": "test-generation", "primary": "hf:Qwen/Qwen2.5-Coder-7B-Instruct", "fallback": "hf:Qwen/Qwen3-8B", "runtime": "local_cpu", "notes": "Generate node:test & API contract tests."},
    # Visual Studio
    {"agent_name": "visual", "task": "image-generation", "primary": "hf:black-forest-labs/FLUX.1-schnell", "fallback": "hf:stabilityai/sd-turbo", "runtime": "kaggle_batch", "notes": "Apache-2.0 preferred over sd-turbo; ALWAYS label with AI reconstruction badge JQV-GAM-0002."},
    {"agent_name": "visual", "task": "image-editing", "primary": "hf:ZhengPeng7/BiRefNet", "fallback": "hf:stabilityai/sd-turbo", "runtime": "kaggle_batch", "notes": "RGBA portrait cutouts for 600x840 collectible cards."},
    {"agent_name": "visual", "task": "ocr", "primary": "hf:PaddlePaddle/PaddleOCR", "fallback": None, "runtime": "local_cpu", "notes": "Archival caption/document OCR."},
    {"agent_name": "visual", "task": "image-optimization", "primary": "hf:google/siglip-base-patch16-384", "fallback": None, "runtime": "local_cpu", "notes": "Automated visual QA/tagging paired with PIL WebP pipeline."},
    # Analytics Agent
    {"agent_name": "analytics", "task": "classification", "primary": "local:microsoft/LightGBM", "fallback": "local:scikit-learn/IsolationForest-HDBSCAN", "runtime": "local_cpu", "notes": "Question difficulty calibration & churn prediction."},
    {"agent_name": "analytics", "task": "clustering", "primary": "local:scikit-learn/IsolationForest-HDBSCAN", "fallback": "hf:BAAI/bge-m3", "runtime": "local_cpu", "notes": "Player cohort segmentation & drop-off anomaly detection."},
    {"agent_name": "analytics", "task": "data-analysis", "primary": "local:microsoft/LightGBM", "fallback": "local:scikit-learn/IsolationForest-HDBSCAN", "runtime": "local_cpu", "notes": "Feature importance over analytics_events."},
    {"agent_name": "analytics", "task": "forecasting", "primary": "hf:amazon/chronos-bolt-small", "fallback": "local:microsoft/LightGBM", "runtime": "local_cpu", "notes": "Zero-shot DAU & session completion forecasting."},
]

DEFAULT_PROVIDERS: list[dict[str, Any]] = [
    {
        "provider_id": "local_cpu",
        "display_name": "Local CPU Execution (Transformers / LightGBM / ONNX)",
        "platform": "local",
        "auth_env_var": None,
        "is_enabled": 1,
        "is_paid_tier": 0,
        "paid_inference_approved": 1,
        "monthly_budget_cap_usd": 0.0,
        "free_quota_note": "Free on local host (16 GB RAM, Intel Iris Xe, CPU-only). Suitable for models <= 4B Q4, embeddings, NER, OCR, tabular ML.",
        "pricing_note": "$0 direct API cost (hardware/electricity only). Model downloads >500 MB require explicit approval.",
    },
    {
        "provider_id": "huggingface_hub",
        "display_name": "Hugging Face Hub (Discovery & Datasets API)",
        "platform": "huggingface",
        "auth_env_var": "HF_TOKEN",
        "is_enabled": 1,
        "is_paid_tier": 0,
        "paid_inference_approved": 1,
        "monthly_budget_cap_usd": 0.0,
        "free_quota_note": "Public metadata discovery works without a token (rate-limited). Optional HF_TOKEN raises limits & unlocks gated model cards.",
        "pricing_note": "$0 for metadata search; downloading open weights does NOT imply commercial license rights.",
    },
    {
        "provider_id": "kaggle_api",
        "display_name": "Kaggle CLI / Notebooks (Batch GPU/TPU)",
        "platform": "kaggle",
        "auth_env_var": "~/.kaggle/kaggle.json (or KAGGLE_USERNAME + KAGGLE_KEY)",
        "is_enabled": 1,
        "is_paid_tier": 0,
        "paid_inference_approved": 1,
        "monthly_budget_cap_usd": 0.0,
        "free_quota_note": "Typically ~30h/week free GPU (T4 x2, 32 GB total VRAM; max 12h/session) + ~20h/week TPU v5e-8. NOT a permanent API server.",
        "pricing_note": "$0 within weekly quota (subject to Kaggle platform changes; verify quota in Kaggle Account Settings).",
    },
    {
        "provider_id": "colab_notebook",
        "display_name": "Google Colab Notebooks (Batch Interactive)",
        "platform": "colab",
        "auth_env_var": None,
        "is_enabled": 1,
        "is_paid_tier": 0,
        "paid_inference_approved": 1,
        "monthly_budget_cap_usd": 0.0,
        "free_quota_note": "Dynamic free GPU allocations (not guaranteed; idle disconnects). Already used by colab/jewish_quest_visual_studio.ipynb.",
        "pricing_note": "$0 free tier; optional paid Colab Pro compute units.",
    },
    {
        "provider_id": "hf_inference_providers",
        "display_name": "Hugging Face Inference Providers (Remote Serverless)",
        "platform": "huggingface",
        "auth_env_var": "HF_TOKEN",
        "is_enabled": 0,
        "is_paid_tier": 1,
        "paid_inference_approved": 0,
        "monthly_budget_cap_usd": 5.0,
        "free_quota_note": "Free HF accounts receive $0/mo recurring credits. HF PRO ($9/mo) includes $2.00/mo general compute credits.",
        "pricing_note": "Pay-as-you-go at exact partner rates (Together, Fireworks, Fal, Replicate) with zero markup. BLOCKED until explicitly approved.",
    },
]


class ModelRegistry:
    """Thread-safe lightweight SQLite accessor for the shared AI Model Registry."""

    def __init__(self, db_path: str | Path | None = None) -> None:
        self.db_path = get_db_path(db_path)

    def _connect(self) -> sqlite3.Connection:
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        conn = sqlite3.connect(str(self.db_path), timeout=15.0)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON;")
        conn.execute("PRAGMA journal_mode = WAL;")
        return conn

    def init_schema(self) -> None:
        ddl = SCHEMA_SQL_PATH.read_text(encoding="utf-8")
        with self._connect() as conn:
            conn.executescript(ddl)

    def upsert_model(self, model: dict[str, Any]) -> str:
        now = utc_now_iso()
        model_id = model["model_id"]
        tasks_json = json.dumps(model.get("tasks", [model["model_task"]]), ensure_ascii=False)
        langs_json = json.dumps(model.get("supported_languages", []), ensure_ascii=False)
        providers_json = json.dumps(model.get("providers", []), ensure_ascii=False)
        cost_json = json.dumps(model.get("estimated_cost", {}), ensure_ascii=False)
        bench_json = json.dumps(model.get("benchmark_results", {}), ensure_ascii=False)

        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO ai_models (
                  model_id, model_name, source_platform, repository_url, category, model_task,
                  tasks_json, architecture, framework, license, commercial_use_allowed, license_notes,
                  parameter_count_b, context_length, quantization, required_ram_gb, required_vram_gb,
                  disk_size_gb, supported_languages_json, api_available, providers_json,
                  local_exec_available, kaggle_compatible, colab_compatible, pricing_model,
                  estimated_cost_json, downloads_count, likes_count, upstream_updated_at,
                  benchmark_results_json, evaluation_status, requires_human_review, is_enabled,
                  last_checked_at, created_at
                ) VALUES (
                  :model_id, :model_name, :source_platform, :repository_url, :category, :model_task,
                  :tasks_json, :architecture, :framework, :license, :commercial_use_allowed, :license_notes,
                  :parameter_count_b, :context_length, :quantization, :required_ram_gb, :required_vram_gb,
                  :disk_size_gb, :supported_languages_json, :api_available, :providers_json,
                  :local_exec_available, :kaggle_compatible, :colab_compatible, :pricing_model,
                  :estimated_cost_json, :downloads_count, :likes_count, :upstream_updated_at,
                  :benchmark_results_json, :evaluation_status, :requires_human_review, :is_enabled,
                  :last_checked_at, :created_at
                )
                ON CONFLICT(model_id) DO UPDATE SET
                  model_name = excluded.model_name,
                  repository_url = excluded.repository_url,
                  tasks_json = CASE WHEN excluded.tasks_json != '[]' THEN excluded.tasks_json ELSE ai_models.tasks_json END,
                  architecture = COALESCE(excluded.architecture, ai_models.architecture),
                  framework = COALESCE(excluded.framework, ai_models.framework),
                  license = CASE WHEN excluded.license != 'unknown' THEN excluded.license ELSE ai_models.license END,
                  commercial_use_allowed = COALESCE(excluded.commercial_use_allowed, ai_models.commercial_use_allowed),
                  license_notes = COALESCE(excluded.license_notes, ai_models.license_notes),
                  parameter_count_b = COALESCE(excluded.parameter_count_b, ai_models.parameter_count_b),
                  context_length = COALESCE(excluded.context_length, ai_models.context_length),
                  quantization = COALESCE(excluded.quantization, ai_models.quantization),
                  required_ram_gb = COALESCE(excluded.required_ram_gb, ai_models.required_ram_gb),
                  required_vram_gb = COALESCE(excluded.required_vram_gb, ai_models.required_vram_gb),
                  disk_size_gb = COALESCE(excluded.disk_size_gb, ai_models.disk_size_gb),
                  supported_languages_json = CASE WHEN excluded.supported_languages_json != '[]' THEN excluded.supported_languages_json ELSE ai_models.supported_languages_json END,
                  api_available = MAX(ai_models.api_available, excluded.api_available),
                  providers_json = CASE WHEN excluded.providers_json != '[]' THEN excluded.providers_json ELSE ai_models.providers_json END,
                  downloads_count = CASE WHEN excluded.downloads_count > 0 THEN excluded.downloads_count ELSE ai_models.downloads_count END,
                  likes_count = CASE WHEN excluded.likes_count > 0 THEN excluded.likes_count ELSE ai_models.likes_count END,
                  upstream_updated_at = COALESCE(excluded.upstream_updated_at, ai_models.upstream_updated_at),
                  last_checked_at = excluded.last_checked_at
                """,
                {
                    "model_id": model_id,
                    "model_name": model["model_name"],
                    "source_platform": model["source_platform"],
                    "repository_url": model["repository_url"],
                    "category": model["category"],
                    "model_task": model["model_task"],
                    "tasks_json": tasks_json,
                    "architecture": model.get("architecture"),
                    "framework": model.get("framework"),
                    "license": model.get("license", "unknown"),
                    "commercial_use_allowed": model.get("commercial_use_allowed"),
                    "license_notes": model.get("license_notes"),
                    "parameter_count_b": model.get("parameter_count_b"),
                    "context_length": model.get("context_length"),
                    "quantization": model.get("quantization", "none"),
                    "required_ram_gb": model.get("required_ram_gb"),
                    "required_vram_gb": model.get("required_vram_gb"),
                    "disk_size_gb": model.get("disk_size_gb"),
                    "supported_languages_json": langs_json,
                    "api_available": int(bool(model.get("api_available", False))),
                    "providers_json": providers_json,
                    "local_exec_available": int(bool(model.get("local_exec_available", False))),
                    "kaggle_compatible": int(bool(model.get("kaggle_compatible", False))),
                    "colab_compatible": int(bool(model.get("colab_compatible", False))),
                    "pricing_model": model.get("pricing_model", "unknown"),
                    "estimated_cost_json": cost_json,
                    "downloads_count": int(model.get("downloads_count") or 0),
                    "likes_count": int(model.get("likes_count") or 0),
                    "upstream_updated_at": model.get("upstream_updated_at"),
                    "benchmark_results_json": bench_json,
                    "evaluation_status": model.get("evaluation_status", "discovered"),
                    "requires_human_review": int(bool(model.get("requires_human_review", True))),
                    "is_enabled": int(bool(model.get("is_enabled", True))),
                    "last_checked_at": model.get("last_checked_at", now),
                    "created_at": model.get("created_at", now),
                },
            )
        return model_id

    def seed_defaults(self) -> dict[str, int]:
        """Idempotently seeds curated models, 5-agent routes, and provider configs."""
        self.init_schema()
        now = utc_now_iso()
        models_count = 0
        for m in CURATED_MODELS:
            self.upsert_model(m)
            models_count += 1

        routes_count = 0
        providers_count = 0
        with self._connect() as conn:
            for p in DEFAULT_PROVIDERS:
                conn.execute(
                    """
                    INSERT INTO ai_provider_configs (
                      provider_id, display_name, platform, auth_env_var, is_enabled,
                      is_paid_tier, paid_inference_approved, monthly_budget_cap_usd,
                      free_quota_note, pricing_note, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(provider_id) DO NOTHING
                    """,
                    (
                        p["provider_id"],
                        p["display_name"],
                        p["platform"],
                        p["auth_env_var"],
                        p["is_enabled"],
                        p["is_paid_tier"],
                        p["paid_inference_approved"],
                        p["monthly_budget_cap_usd"],
                        p["free_quota_note"],
                        p["pricing_note"],
                        now,
                    ),
                )
                providers_count += 1

            for r in DEFAULT_ROUTES:
                rid = f"{r['agent_name']}:{r['task']}"
                conn.execute(
                    """
                    INSERT INTO ai_agent_routes (
                      id, agent_name, task, primary_model_id, fallback_model_id,
                      preferred_runtime, max_cost_per_task_usd, require_commercial_license,
                      notes, is_active, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, 0.0, 1, ?, 1, ?)
                    ON CONFLICT(agent_name, task) DO NOTHING
                    """,
                    (
                        rid,
                        r["agent_name"],
                        r["task"],
                        r["primary"],
                        r["fallback"],
                        r["runtime"],
                        r["notes"],
                        now,
                    ),
                )
                routes_count += 1
        return {
            "models_seeded": models_count,
            "routes_seeded": routes_count,
            "providers_seeded": providers_count,
        }

    def query_models(
        self,
        *,
        search: str | None = None,
        platform: str | None = None,
        category: str | None = None,
        task: str | None = None,
        architecture: str | None = None,
        license_filter: str | None = None,
        commercial_only: bool = False,
        framework: str | None = None,
        min_params_b: float | None = None,
        max_params_b: float | None = None,
        max_ram_gb: float | None = None,
        max_vram_gb: float | None = None,
        min_context: int | None = None,
        language: str | None = None,
        quantization: str | None = None,
        provider: str | None = None,
        local_only: bool = False,
        kaggle_only: bool = False,
        api_only: bool = False,
        status: str | None = None,
        enabled_only: bool = False,
        sort_by: str = "downloads",
        limit: int = 100,
    ) -> list[dict[str, Any]]:
        clauses: list[str] = []
        params: list[Any] = []

        if search:
            like = f"%{search.strip().lower()}%"
            clauses.append(
                "(LOWER(model_id) LIKE ? OR LOWER(model_name) LIKE ? OR LOWER(model_task) LIKE ? OR LOWER(COALESCE(architecture,'')) LIKE ?)"
            )
            params.extend([like, like, like, like])
        if platform:
            clauses.append("source_platform = ?")
            params.append(platform)
        if category:
            clauses.append("category = ?")
            params.append(category)
        if task:
            clauses.append("(LOWER(model_task) = ? OR LOWER(tasks_json) LIKE ?)")
            params.extend([task.lower(), f'%"{task.lower()}"%'])
        if architecture:
            clauses.append("LOWER(COALESCE(architecture,'')) LIKE ?")
            params.append(f"%{architecture.lower()}%")
        if license_filter:
            clauses.append("LOWER(license) LIKE ?")
            params.append(f"%{license_filter.lower()}%")
        if commercial_only:
            clauses.append("commercial_use_allowed = 1")
        if framework:
            clauses.append("LOWER(COALESCE(framework,'')) = ?")
            params.append(framework.lower())
        if min_params_b is not None:
            clauses.append("parameter_count_b >= ?")
            params.append(min_params_b)
        if max_params_b is not None:
            clauses.append("(parameter_count_b IS NULL OR parameter_count_b <= ?)")
            params.append(max_params_b)
        if max_ram_gb is not None:
            clauses.append("(required_ram_gb IS NULL OR required_ram_gb <= ?)")
            params.append(max_ram_gb)
        if max_vram_gb is not None:
            clauses.append("(required_vram_gb IS NULL OR required_vram_gb <= ?)")
            params.append(max_vram_gb)
        if min_context is not None:
            clauses.append("context_length >= ?")
            params.append(min_context)
        if language:
            clauses.append("(LOWER(supported_languages_json) LIKE ? OR LOWER(supported_languages_json) LIKE ?)")
            params.extend([f'%"{language.lower()}"%', '%"multilingual"%'])
        if quantization:
            clauses.append("LOWER(COALESCE(quantization,'')) = ?")
            params.append(quantization.lower())
        if provider:
            clauses.append("LOWER(providers_json) LIKE ?")
            params.append(f'%"{provider.lower()}"%')
        if local_only:
            clauses.append("local_exec_available = 1")
        if kaggle_only:
            clauses.append("kaggle_compatible = 1")
        if api_only:
            clauses.append("api_available = 1")
        if status:
            clauses.append("evaluation_status = ?")
            params.append(status)
        if enabled_only:
            clauses.append("is_enabled = 1")

        order_map = {
            "downloads": "downloads_count DESC, likes_count DESC, model_name ASC",
            "likes": "likes_count DESC, downloads_count DESC",
            "updated": "COALESCE(upstream_updated_at, last_checked_at) DESC",
            "params_asc": "COALESCE(parameter_count_b, 9999) ASC",
            "params_desc": "COALESCE(parameter_count_b, 0) DESC",
            "name": "model_name ASC",
        }
        order_sql = order_map.get(sort_by, order_map["downloads"])
        where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        sql = f"SELECT * FROM ai_models {where_sql} ORDER BY {order_sql} LIMIT ?"
        params.append(max(1, min(limit, 500)))

        with self._connect() as conn:
            rows = conn.execute(sql, params).fetchall()
        return [self._hydrate_model(r) for r in rows]

    def get_model(self, model_id: str) -> dict[str, Any] | None:
        with self._connect() as conn:
            row = conn.execute("SELECT * FROM ai_models WHERE model_id = ?", (model_id,)).fetchone()
        return self._hydrate_model(row) if row else None

    def get_provider(self, provider_id: str) -> dict[str, Any] | None:
        with self._connect() as conn:
            row = conn.execute("SELECT * FROM ai_provider_configs WHERE provider_id = ?", (provider_id,)).fetchone()
        return dict(row) if row else None

    def list_providers(self) -> list[dict[str, Any]]:
        with self._connect() as conn:
            return [dict(r) for r in conn.execute("SELECT * FROM ai_provider_configs ORDER BY is_paid_tier ASC, provider_id ASC").fetchall()]

    def list_routes(self, agent_name: str | None = None) -> list[dict[str, Any]]:
        with self._connect() as conn:
            if agent_name:
                rows = conn.execute(
                    "SELECT * FROM ai_agent_routes WHERE agent_name = ? ORDER BY task ASC",
                    (agent_name,),
                ).fetchall()
            else:
                rows = conn.execute("SELECT * FROM ai_agent_routes ORDER BY agent_name ASC, task ASC").fetchall()
        return [dict(r) for r in rows]

    def record_benchmark(self, run: dict[str, Any]) -> str:
        run_id = run.get("run_id") or f"bench-{uuid.uuid4().hex[:12]}"
        now = run.get("executed_at") or utc_now_iso()
        model_id = run["model_id"]
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO ai_benchmark_runs (
                  run_id, model_id, suite_name, runtime, tasks_count,
                  quality_score, factual_accuracy, date_accuracy,
                  source_attribution_accuracy, origin_evidence_separation,
                  hallucination_rate, latency_ms, throughput_tps,
                  peak_ram_mb, peak_vram_mb, estimated_cost_usd,
                  license_suitable, raw_results_json, notes, executed_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    run_id,
                    model_id,
                    run["suite_name"],
                    run["runtime"],
                    int(run.get("tasks_count", 0)),
                    run.get("quality_score"),
                    run.get("factual_accuracy"),
                    run.get("date_accuracy"),
                    run.get("source_attribution_accuracy"),
                    run.get("origin_evidence_separation"),
                    run.get("hallucination_rate"),
                    run.get("latency_ms"),
                    run.get("throughput_tps"),
                    run.get("peak_ram_mb"),
                    run.get("peak_vram_mb"),
                    float(run.get("estimated_cost_usd", 0.0)),
                    run.get("license_suitable"),
                    json.dumps(run.get("raw_results", {}), ensure_ascii=False),
                    run.get("notes"),
                    now,
                ),
            )
            summary = {
                "last_run_id": run_id,
                "suite_name": run["suite_name"],
                "runtime": run["runtime"],
                "quality_score": run.get("quality_score"),
                "factual_accuracy": run.get("factual_accuracy"),
                "date_accuracy": run.get("date_accuracy"),
                "source_attribution_accuracy": run.get("source_attribution_accuracy"),
                "origin_evidence_separation": run.get("origin_evidence_separation"),
                "hallucination_rate": run.get("hallucination_rate"),
                "latency_ms": run.get("latency_ms"),
                "estimated_cost_usd": float(run.get("estimated_cost_usd", 0.0)),
                "executed_at": now,
            }
            conn.execute(
                """
                UPDATE ai_models
                SET benchmark_results_json = ?,
                    evaluation_status = CASE
                      WHEN evaluation_status IN ('discovered','shortlisted') THEN 'benchmarked'
                      ELSE evaluation_status
                    END,
                    last_checked_at = ?
                WHERE model_id = ?
                """,
                (json.dumps(summary, ensure_ascii=False), now, model_id),
            )
        return run_id

    def log_usage(
        self,
        *,
        agent_name: str,
        model_id: str | None,
        provider_id: str | None,
        task: str,
        input_tokens: int = 0,
        output_tokens: int = 0,
        units: int = 1,
        latency_ms: float | None = None,
        estimated_cost_usd: float = 0.0,
        status: str = "ok",
        notes: str | None = None,
    ) -> str:
        lid = f"use-{uuid.uuid4().hex[:12]}"
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO ai_usage_logs (
                  id, agent_name, model_id, provider_id, task,
                  input_tokens, output_tokens, units, latency_ms,
                  estimated_cost_usd, status, notes, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    lid,
                    agent_name,
                    model_id,
                    provider_id,
                    task,
                    input_tokens,
                    output_tokens,
                    units,
                    latency_ms,
                    estimated_cost_usd,
                    status,
                    notes,
                    utc_now_iso(),
                ),
            )
        return lid

    def upsert_job(self, job: dict[str, Any]) -> str:
        now = utc_now_iso()
        job_id = job.get("job_id") or f"job-{uuid.uuid4().hex[:10]}"
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO ai_jobs (
                  job_id, platform, kernel_slug, agent_name, model_id, workload_type,
                  status, output_dir, error_message, metadata_json, submitted_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(job_id) DO UPDATE SET
                  status = excluded.status,
                  output_dir = COALESCE(excluded.output_dir, ai_jobs.output_dir),
                  error_message = excluded.error_message,
                  metadata_json = excluded.metadata_json,
                  updated_at = excluded.updated_at
                """,
                (
                    job_id,
                    job["platform"],
                    job["kernel_slug"],
                    job.get("agent_name"),
                    job.get("model_id"),
                    job.get("workload_type", "benchmark"),
                    job.get("status", "draft"),
                    job.get("output_dir"),
                    job.get("error_message"),
                    json.dumps(job.get("metadata", {}), ensure_ascii=False),
                    job.get("submitted_at", now),
                    now,
                ),
            )
        return job_id

    def get_stats(self) -> dict[str, Any]:
        with self._connect() as conn:
            total = conn.execute("SELECT COUNT(*) FROM ai_models").fetchone()[0]
            by_cat = dict(conn.execute("SELECT category, COUNT(*) FROM ai_models GROUP BY category").fetchall())
            by_plat = dict(conn.execute("SELECT source_platform, COUNT(*) FROM ai_models GROUP BY source_platform").fetchall())
            by_status = dict(conn.execute("SELECT evaluation_status, COUNT(*) FROM ai_models GROUP BY evaluation_status").fetchall())
            routes = conn.execute("SELECT COUNT(*) FROM ai_agent_routes WHERE is_active = 1").fetchone()[0]
            runs = conn.execute("SELECT COUNT(*) FROM ai_benchmark_runs").fetchone()[0]
            spend = conn.execute("SELECT COALESCE(SUM(estimated_cost_usd), 0) FROM ai_usage_logs").fetchone()[0]
            jobs = conn.execute("SELECT COUNT(*) FROM ai_jobs").fetchone()[0]
        return {
            "total_models": total,
            "by_category": by_cat,
            "by_platform": by_plat,
            "by_status": by_status,
            "active_routes": routes,
            "benchmark_runs": runs,
            "tracked_jobs": jobs,
            "total_estimated_spend_usd": round(float(spend), 6),
        }

    @staticmethod
    def _hydrate_model(row: sqlite3.Row) -> dict[str, Any]:
        d = dict(row)
        d["tasks"] = json.loads(d.pop("tasks_json", "[]") or "[]")
        d["supported_languages"] = json.loads(d.pop("supported_languages_json", "[]") or "[]")
        d["providers"] = json.loads(d.pop("providers_json", "[]") or "[]")
        d["estimated_cost"] = json.loads(d.pop("estimated_cost_json", "{}") or "{}")
        d["benchmark_results"] = json.loads(d.pop("benchmark_results_json", "{}") or "{}")
        return d
