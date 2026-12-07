"""Cost-optimizing model router for the five Jewish History Quest agents.

Priority stack (Part 7 — Cost Optimization):
  1. Free local execution (CPU / local host)
  2. Free Kaggle / Colab batch compute (within weekly quotas; non-permanent)
  3. Free inference allocations (if available)
  4. Low-cost hosted inference (only if enabled & approved)
  5. Paid APIs only when justified and explicitly approved
"""

from __future__ import annotations

from typing import Any

from .config import detect_hardware, env_allows_paid_inference, get_hf_token
from .registry import ModelRegistry

RUNTIME_PRIORITY = {
    "local_cpu": 1,
    "kaggle_batch": 2,
    "colab_batch": 3,
    "hf_provider": 4,
    "paid_api": 5,
}


class ModelRouter:
    def __init__(self, registry: ModelRegistry) -> None:
        self.registry = registry

    def resolve_model(
        self,
        agent_name: str,
        task: str,
        *,
        max_ram_gb: float | None = None,
        max_vram_gb: float | None = None,
        require_commercial: bool = True,
        allow_batch_compute: bool = True,
        allow_paid_api: bool = False,
        language: str | None = None,
    ) -> dict[str, Any]:
        hw = detect_hardware()
        eff_ram = max_ram_gb if max_ram_gb is not None else (hw.get("ram_gb") or 16.0)
        eff_vram = max_vram_gb if max_vram_gb is not None else (0.0 if not hw.get("nvidia_gpu_detected") else 16.0)

        hf_prov = self.registry.get_provider("hf_inference_providers") or {}
        paid_ok = bool(
            allow_paid_api
            and hf_prov.get("is_enabled")
            and hf_prov.get("paid_inference_approved")
            and (get_hf_token() is not None)
            and env_allows_paid_inference()
        )

        # 1. Check explicit route configured for (agent_name, task)
        routes = [r for r in self.registry.list_routes(agent_name) if r["task"] == task and r["is_active"]]
        route = routes[0] if routes else None
        candidates: list[tuple[str, dict[str, Any]]] = []

        if route:
            for slot in ("primary_model_id", "fallback_model_id"):
                mid = route.get(slot)
                if mid:
                    m = self.registry.get_model(mid)
                    if m and m.get("is_enabled"):
                        candidates.append((slot.replace("_model_id", ""), m))

        # 2. Append any matching enabled registry models as dynamic fallbacks
        seen = {m["model_id"] for _, m in candidates}
        for m in self.registry.query_models(task=task, enabled_only=True, language=language, limit=20):
            if m["model_id"] not in seen:
                candidates.append(("registry_fallback", m))
                seen.add(m["model_id"])

        scored: list[dict[str, Any]] = []
        rejected: list[dict[str, str]] = []

        for source_slot, m in candidates:
            # License guard
            if require_commercial and m.get("commercial_use_allowed") == 0:
                rejected.append({"model_id": m["model_id"], "reason": f"non-commercial license ({m['license']})"})
                continue

            # Determine cheapest viable runtime
            chosen_runtime: str | None = None
            tier = 99
            req_ram = m.get("required_ram_gb") or 0.0
            req_vram = m.get("required_vram_gb") or 0.0

            if m.get("local_exec_available") and req_ram <= eff_ram and req_vram <= eff_vram:
                chosen_runtime = "local_cpu"
                tier = 1
            elif allow_batch_compute and m.get("kaggle_compatible"):
                chosen_runtime = "kaggle_batch"
                tier = 2
            elif allow_batch_compute and m.get("colab_compatible"):
                chosen_runtime = "colab_batch"
                tier = 3
            elif m.get("api_available") and paid_ok:
                chosen_runtime = "hf_provider"
                tier = 4
            else:
                reason = (
                    "requires Kaggle/Colab batch or approved HF Inference Providers (paid inference currently gated)"
                    if m.get("api_available")
                    else f"exceeds local hardware (needs {req_ram} GB RAM / {req_vram} GB VRAM)"
                )
                rejected.append({"model_id": m["model_id"], "reason": reason})
                continue

            bench_q = float((m.get("benchmark_results") or {}).get("quality_score") or 0.0)
            license_bonus = 20.0 if m.get("commercial_use_allowed") == 1 else 0.0
            slot_bonus = 30.0 if source_slot == "primary" else (15.0 if source_slot == "fallback" else 0.0)
            status_bonus = {"approved": 25.0, "benchmarked": 18.0, "shortlisted": 10.0}.get(m.get("evaluation_status", ""), 0.0)

            scored.append({
                "model_id": m["model_id"],
                "model_name": m["model_name"],
                "slot": source_slot,
                "runtime": chosen_runtime,
                "cost_tier": tier,
                "license": m["license"],
                "commercial_use_allowed": m.get("commercial_use_allowed"),
                "requires_human_review": bool(m.get("requires_human_review", 1)),
                "evaluation_status": m.get("evaluation_status"),
                "benchmark_quality": bench_q or None,
                "score": round((6 - tier) * 25.0 + slot_bonus + status_bonus + license_bonus + bench_q * 0.25, 2),
                "warning": (
                    "Verify custom license terms before commercial deployment."
                    if m.get("commercial_use_allowed") is None
                    else ("Batch-only compute (NOT a permanent API server)." if chosen_runtime in {"kaggle_batch", "colab_batch"} else None)
                ),
            })

        scored.sort(key=lambda x: (-x["score"], x["cost_tier"]))
        return {
            "agent": agent_name,
            "task": task,
            "selected": scored[0] if scored else None,
            "alternatives": scored[1:4],
            "rejected": rejected[:5],
            "constraints": {
                "max_ram_gb": eff_ram,
                "max_vram_gb": eff_vram,
                "require_commercial": require_commercial,
                "allow_batch_compute": allow_batch_compute,
                "paid_inference_active": paid_ok,
            },
            "identity_policy": "Model confidence is NEVER proof of Jewish origin; require primary sources & human review.",
        }
