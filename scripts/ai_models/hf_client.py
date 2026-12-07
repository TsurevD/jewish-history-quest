"""Hugging Face Hub discovery, dataset discovery, and gated InferenceClient."""

from __future__ import annotations

import time
from typing import Any

from huggingface_hub import HfApi, InferenceClient

from .config import (
    classify_license,
    env_allows_paid_inference,
    get_hf_token,
    utc_now_iso,
)
from .registry import ModelRegistry

# Map HF pipeline_tag -> (platform category, normalized model_task)
HF_TASK_MAP: dict[str, tuple[str, str]] = {
    "text-generation": ("language", "reasoning"),
    "text2text-generation": ("language", "summarization"),
    "summarization": ("language", "summarization"),
    "translation": ("language", "translation"),
    "question-answering": ("language", "research-assistance"),
    "token-classification": ("research", "ner"),
    "zero-shot-classification": ("research", "text-classification"),
    "text-classification": ("research", "text-classification"),
    "feature-extraction": ("research", "embeddings"),
    "sentence-similarity": ("research", "embeddings"),
    "text-ranking": ("research", "reranking"),
    "image-text-to-text": ("research", "ocr"),
    "document-question-answering": ("research", "ocr"),
    "text-to-image": ("visual", "text-to-image"),
    "image-to-image": ("visual", "image-to-image"),
    "image-segmentation": ("visual", "background-removal"),
    "image-classification": ("visual", "image-classification"),
    "zero-shot-image-classification": ("visual", "image-classification"),
    "tabular-classification": ("analytics", "classification"),
    "tabular-regression": ("analytics", "forecasting"),
    "time-series-forecasting": ("analytics", "forecasting"),
}


def _estimate_hw(param_b: float | None, pipeline_tag: str | None) -> tuple[float | None, float | None, bool, bool]:
    """Conservative heuristic for (ram_gb, vram_gb, local_16gb_cpu_ok, kaggle_t4x2_ok)."""
    if param_b is None:
        return (None, None, False, True)
    is_diffusion = pipeline_tag in {"text-to-image", "image-to-image"}
    if is_diffusion:
        vram = round(max(4.0, param_b * 2.0), 1)
        return (round(max(8.0, vram * 1.3), 1), vram, False, vram <= 28.0)
    fp16_gb = param_b * 2.1
    if param_b <= 1.0:
        return (round(max(2.0, fp16_gb * 1.5), 1), 0.0, True, True)
    if param_b <= 4.5:
        # Viable quantized on 16 GB CPU laptop
        return (round(max(5.0, param_b * 1.5), 1), 0.0, True, True)
    if param_b <= 16.0:
        return (round(fp16_gb, 1), round(fp16_gb, 1), False, True)
    if param_b <= 34.0:
        # 4-bit sharded across Kaggle T4 x2 (32 GB total VRAM)
        return (32.0, round(param_b * 0.7, 1), False, True)
    return (64.0, round(param_b * 0.7, 1), False, False)


def _extract_license(tags: list[str], card_data: Any) -> str:
    if card_data:
        lic = getattr(card_data, "license", None)
        if isinstance(lic, list) and lic:
            return str(lic[0])
        if isinstance(lic, str) and lic.strip():
            return lic.strip()
    for t in tags or []:
        if t.startswith("license:"):
            return t.split(":", 1)[1]
    return "unknown"


def _extract_languages(tags: list[str], card_data: Any) -> list[str]:
    langs: list[str] = []
    if card_data:
        raw = getattr(card_data, "language", None)
        if isinstance(raw, str):
            langs.append(raw.lower())
        elif isinstance(raw, list):
            langs.extend(str(x).lower() for x in raw[:20])
    known = {"en", "ru", "he", "ar", "es", "fr", "de", "it", "pt", "pl", "uk", "yi", "zh", "multilingual"}
    for t in tags or []:
        if t.lower() in known and t.lower() not in langs:
            langs.append(t.lower())
    return langs[:20]


def _extract_quantization(model_id: str, tags: list[str]) -> str:
    low = (model_id + " " + " ".join(tags or [])).lower()
    for q in ("gguf", "q4_k_m", "awq", "gptq", "fp8", "int8", "int4", "bnb-4bit", "bf16", "fp16"):
        if q in low:
            return q
    return "none"


def discover_hf_models(
    *,
    search: str | None = None,
    pipeline_tag: str | None = None,
    library: str | None = None,
    language: str | None = None,
    license_filter: str | None = None,
    inference_provider: str | None = None,
    sort: str = "downloads",
    limit: int = 15,
    save_to_registry: ModelRegistry | None = None,
) -> list[dict[str, Any]]:
    """Queries live Hugging Face Hub API for open models (metadata only, 0 downloads)."""
    token = get_hf_token()
    api = HfApi(token=token)

    filters: list[str] = []
    if library:
        filters.append(library)
    if license_filter:
        filters.append(f"license:{license_filter}")
    if language:
        filters.append(language)

    kwargs: dict[str, Any] = {
        "search": search,
        "pipeline_tag": pipeline_tag,
        "sort": sort if sort in {"downloads", "likes", "lastModified", "trendingScore"} else "downloads",
        "limit": max(1, min(limit, 50)),
        "expand": [
            "downloads",
            "likes",
            "lastModified",
            "library_name",
            "pipeline_tag",
            "tags",
            "cardData",
            "safetensors",
            "config",
            "inferenceProviderMapping",
            "gated",
        ],
    }
    if filters:
        kwargs["filter"] = filters
    if inference_provider:
        kwargs["inference_provider"] = inference_provider

    try:
        infos = list(api.list_models(**kwargs))
    except TypeError:
        kwargs.pop("expand", None)
        kwargs.pop("inference_provider", None)
        infos = list(api.list_models(**kwargs))

    now = utc_now_iso()
    results: list[dict[str, Any]] = []

    for info in infos:
        repo_id = info.id
        tags = list(getattr(info, "tags", None) or [])
        ptag = getattr(info, "pipeline_tag", None) or pipeline_tag or "text-generation"
        category, norm_task = HF_TASK_MAP.get(ptag, ("language", ptag))
        card_data = getattr(info, "card_data", None) or getattr(info, "cardData", None)

        raw_lic = _extract_license(tags, card_data)
        lic_slug, commercial_ok, lic_note = classify_license(raw_lic)
        if getattr(info, "gated", False):
            lic_note += " [Gated repository: requires license acceptance + HF_TOKEN.]"

        param_b: float | None = None
        st = getattr(info, "safetensors", None)
        if st:
            total_params = getattr(st, "total", None)
            if total_params is None and isinstance(st, dict):
                total_params = st.get("total")
            if total_params:
                param_b = round(float(total_params) / 1e9, 3)

        arch: str | None = None
        ctx_len: int | None = None
        cfg = getattr(info, "config", None)
        if isinstance(cfg, dict):
            archs = cfg.get("architectures") or []
            arch = str(archs[0]) if archs else cfg.get("model_type")
            ctx_len = cfg.get("max_position_embeddings") or cfg.get("model_max_length")
            if ctx_len is not None:
                try:
                    ctx_len = int(ctx_len)
                except (TypeError, ValueError):
                    ctx_len = None

        providers: list[str] = []
        ipm = getattr(info, "inference_provider_mapping", None)
        if isinstance(ipm, dict):
            providers = [
                k for k, v in ipm.items()
                if (isinstance(v, dict) and v.get("status") == "live")
                or getattr(v, "status", None) == "live"
            ]

        ram_gb, vram_gb, local_ok, kaggle_ok = _estimate_hw(param_b, ptag)
        last_mod = getattr(info, "last_modified", None)
        last_mod_iso = last_mod.isoformat().replace("+00:00", "Z") if hasattr(last_mod, "isoformat") else (str(last_mod) if last_mod else None)

        pricing_model = "hybrid" if (providers and (local_ok or kaggle_ok)) else ("pay_per_token" if providers else ("free_local" if local_ok else "free_quota_batch"))
        record: dict[str, Any] = {
            "model_id": f"hf:{repo_id}",
            "model_name": repo_id.split("/")[-1],
            "source_platform": "huggingface",
            "repository_url": f"https://huggingface.co/{repo_id}",
            "category": category,
            "model_task": norm_task,
            "tasks": list(dict.fromkeys([norm_task, ptag])),
            "architecture": arch,
            "framework": getattr(info, "library_name", None),
            "license": lic_slug,
            "commercial_use_allowed": commercial_ok,
            "license_notes": lic_note,
            "parameter_count_b": param_b,
            "context_length": ctx_len,
            "quantization": _extract_quantization(repo_id, tags),
            "required_ram_gb": ram_gb,
            "required_vram_gb": vram_gb,
            "disk_size_gb": round(param_b * 2.0, 2) if param_b else None,
            "supported_languages": _extract_languages(tags, card_data),
            "api_available": 1 if providers else 0,
            "providers": providers,
            "local_exec_available": 1 if local_ok else 0,
            "kaggle_compatible": 1 if kaggle_ok else 0,
            "colab_compatible": 1 if (param_b is None or param_b <= 14.0) else 0,
            "pricing_model": pricing_model,
            "estimated_cost": {
                "free_quota_note": (
                    "HF Inference Providers require PRO ($9/mo incl. $2 credit) or pre-paid credits; check exact partner pricing."
                    if providers
                    else "No live serverless provider detected; run locally or via Kaggle/Colab batch compute."
                ),
                "source": "huggingface_hub metadata check",
            },
            "downloads_count": int(getattr(info, "downloads", 0) or 0),
            "likes_count": int(getattr(info, "likes", 0) or 0),
            "upstream_updated_at": last_mod_iso,
            "evaluation_status": "discovered",
            "requires_human_review": 1,
            "last_checked_at": now,
        }
        results.append(record)
        if save_to_registry is not None:
            save_to_registry.upsert_model(record)

    return results


def refresh_curated_hf_metadata(registry: ModelRegistry) -> dict[str, int]:
    """Refreshes downloads/likes/license/providers for existing hf:* entries in registry."""
    api = HfApi(token=get_hf_token())
    hf_models = registry.query_models(platform="huggingface", limit=200)
    updated, failed = 0, 0
    now = utc_now_iso()
    for m in hf_models:
        repo_id = m["model_id"].removeprefix("hf:")
        if "PaddleOCR" in repo_id:
            continue
        try:
            info = api.model_info(repo_id)
            tags = list(getattr(info, "tags", None) or [])
            card = getattr(info, "card_data", None)
            raw_lic = _extract_license(tags, card)
            lic_slug, commercial_ok, _ = classify_license(raw_lic)
            last_mod = getattr(info, "last_modified", None)
            patch = dict(m)
            patch["downloads_count"] = int(getattr(info, "downloads", 0) or m.get("downloads_count") or 0)
            patch["likes_count"] = int(getattr(info, "likes", 0) or m.get("likes_count") or 0)
            if lic_slug != "unknown":
                patch["license"] = lic_slug
                if patch.get("commercial_use_allowed") is None:
                    patch["commercial_use_allowed"] = commercial_ok
            if hasattr(last_mod, "isoformat"):
                patch["upstream_updated_at"] = last_mod.isoformat().replace("+00:00", "Z")
            patch["last_checked_at"] = now
            registry.upsert_model(patch)
            updated += 1
        except Exception:
            failed += 1
    return {"updated": updated, "failed": failed}


def discover_hf_datasets(
    *,
    search: str | None = None,
    language: str | None = None,
    sort: str = "downloads",
    limit: int = 10,
) -> list[dict[str, Any]]:
    """Discovers public datasets on Hugging Face Hub (metadata only)."""
    api = HfApi(token=get_hf_token())
    kwargs: dict[str, Any] = {
        "search": search,
        "sort": sort if sort in {"downloads", "likes", "lastModified"} else "downloads",
        "limit": max(1, min(limit, 50)),
    }
    if language:
        kwargs["filter"] = f"language:{language}"
    datasets = list(api.list_datasets(**kwargs))
    out: list[dict[str, Any]] = []
    for ds in datasets:
        lm = getattr(ds, "last_modified", None)
        out.append({
            "dataset_id": ds.id,
            "url": f"https://huggingface.co/datasets/{ds.id}",
            "downloads": int(getattr(ds, "downloads", 0) or 0),
            "likes": int(getattr(ds, "likes", 0) or 0),
            "gated": bool(getattr(ds, "gated", False)),
            "last_modified": lm.isoformat().replace("+00:00", "Z") if hasattr(lm, "isoformat") else None,
        })
    return out


def run_gated_hf_chat(
    *,
    registry: ModelRegistry,
    repo_id: str,
    prompt: str,
    system_prompt: str = "You are a factual historical research assistant. Cite evidence and distinguish proof from assumptions.",
    provider: str = "auto",
    agent_name: str = "research",
    task: str = "prompt-test",
    max_tokens: int = 350,
    approve_paid: bool = False,
) -> dict[str, Any]:
    """Executes remote chat via HF Inference Providers ONLY when explicitly approved."""
    token = get_hf_token()
    if not token:
        raise RuntimeError(
            "HF_TOKEN is not configured on the backend. Add it to .env (never commit it) to enable remote inference."
        )
    cfg = registry.get_provider("hf_inference_providers")
    if not cfg or not cfg.get("is_enabled"):
        raise PermissionError(
            "Provider 'hf_inference_providers' is disabled in ai_provider_configs. Enable it in Admin AI Model Lab first."
        )
    if not (cfg.get("paid_inference_approved") and (approve_paid or env_allows_paid_inference())):
        raise PermissionError(
            "Paid remote inference is BLOCKED by safety policy. Requires paid_inference_approved=1 in DB plus explicit approval (--approve-paid or AI_ALLOW_PAID_INFERENCE=1)."
        )

    client = InferenceClient(api_key=token, provider=provider)
    t0 = time.perf_counter()
    resp = client.chat.completions.create(
        model=repo_id,
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": prompt},
        ],
        max_tokens=max_tokens,
        temperature=0.1,
    )
    latency_ms = round((time.perf_counter() - t0) * 1000, 1)
    text = resp.choices[0].message.content if resp.choices else ""
    usage = getattr(resp, "usage", None)
    in_tok = int(getattr(usage, "prompt_tokens", 0) or 0)
    out_tok = int(getattr(usage, "completion_tokens", 0) or 0)

    registry.log_usage(
        agent_name=agent_name,
        model_id=f"hf:{repo_id}" if registry.get_model(f"hf:{repo_id}") else None,
        provider_id="hf_inference_providers",
        task=task,
        input_tokens=in_tok,
        output_tokens=out_tok,
        latency_ms=latency_ms,
        estimated_cost_usd=0.0,  # Exact partner bill visible on huggingface.co/settings/billing
        status="ok",
        notes=f"provider={provider}; verify exact billing on HF dashboard",
    )
    return {
        "model": repo_id,
        "provider": provider,
        "text": text,
        "input_tokens": in_tok,
        "output_tokens": out_tok,
        "latency_ms": latency_ms,
        "safety_notice": "Model output is NOT proof of historical identity; verify primary sources & human-review.",
    }
