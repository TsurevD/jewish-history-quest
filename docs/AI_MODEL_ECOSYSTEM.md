# Jewish History Quest — Open AI Model Ecosystem

Shared **AI Model Registry**, **Hugging Face & Kaggle Discovery**, **5-Agent Cost-Optimizing Router**, **Historical Benchmark Testing Lab**, and **RBAC Admin Dashboard (`/admin/models`)**.

---

## Core Files

| Path | Purpose |
|---|---|
| `schema/ai_models.sql` | Additive SQLite DDL (`ai_models`, `ai_agent_routes`, `ai_benchmark_runs`, `ai_provider_configs`, `ai_jobs`, `ai_usage_logs`), 1:1 portable to PostgreSQL |
| `schema/ai_model.schema.json` | JSON Schema for registry entries |
| `.env.example` | Backend-only environment variable names (**never** commit secrets or use `NEXT_PUBLIC_`) |
| `scripts/ai_models/config.py` | Safe env-status helper, local hardware detection, license classifier, safety gates |
| `scripts/ai_models/registry.py` | SQLite DAO, 12-facet query filters, curated seed (19 open models, 21 agent routes, 5 providers) |
| `scripts/ai_models/hf_client.py` | Live Hugging Face Hub model & dataset discovery (`huggingface_hub`), gated `InferenceClient` |
| `scripts/ai_models/kaggle_client.py` | Official `kaggle` CLI wrapper (`models`, `datasets`, `kernels push/status/output`, `ai_jobs` tracking) |
| `scripts/ai_models/router.py` | 5-tier cost-optimizing router for `research`, `quest`, `website`, `visual`, `analytics` |
| `scripts/ai_models/benchmark_lab.py` | Historical evaluation suite (`jhq_historical_eval_v1`) + Kaggle `T4 x2` batch kernel exporter |
| `scripts/ai_models/cli.py` | Unified CLI entry point |
| `web/src/db/schema.ts` & `index.ts` | Additive Drizzle ORM tables wired into `web/var/jhq.db` |
| `web/src/app/admin/models/page.tsx` | RBAC-protected **AI Model Lab** dashboard (`/admin/models`, linked from `/admin`) |
| `web/src/app/api/admin/ai-models/**` | Backend APIs (catalog, live HF sync, agent routes, provider/cost guards, safe prompt test) |

---

## Quick CLI Commands

```powershell
# Initialize tables & seed curated metadata (0 weights downloaded)
python -m scripts.ai_models.cli seed

# Show DB stats, local hardware, and credential presence (never prints tokens)
python -m scripts.ai_models.cli status

# Refresh live downloads, likes, and licenses for hf:* models
python -m scripts.ai_models.cli refresh-hf

# Filter registered models across 12 facets
python -m scripts.ai_models.cli list --category research --commercial-only --local-only

# Live Hugging Face Hub discovery (metadata only; add --save to upsert into ai_models)
python -m scripts.ai_models.cli discover-hf --task feature-extraction --license mit --search bge --limit 5
python -m scripts.ai_models.cli discover-hf-datasets --search history --limit 5

# Official Kaggle CLI discovery (requires `pip install kaggle` + ~/.kaggle/kaggle.json)
python -m scripts.ai_models.cli discover-kaggle --kind models --search gemma --limit 5

# Resolve cheapest compliant model for any of the 5 agents
python -m scripts.ai_models.cli route research embeddings
python -m scripts.ai_models.cli route visual image-generation

# Run zero-cost baseline benchmark (includes surname & rumor negative traps)
python -m scripts.ai_models.cli benchmark hf:Qwen/Qwen3-4B --runtime heuristic_baseline

# Export ready-to-push Kaggle T4 x2 GPU batch benchmark script
python -m scripts.ai_models.cli export-kaggle-bench hf:Qwen/Qwen3-8B --username YOUR_KAGGLE_USER
```

---

## Safety, Licensing & Cost Guardrails

1. **Identity verification:** Model-generated confidence is **never** accepted as proof of Jewish origin. Uncertain claims always require primary sources and human review (`requires_human_review = 1`).
2. **Licenses:** Open downloadable weights do **not** imply commercial freedom (`FLUX.1-dev` is non-commercial; `stabilityai/sd-turbo` uses Stability AI Community License; `gemma` has custom terms). Commercial use is flagged explicitly (`1` / `0` / `NULL` review).
3. **Paid inference gate:** Remote Hugging Face Inference Providers (`PRO` \$9/mo incl. \$2/mo credit, or pre-paid credits; **\$0/mo free tier**) are **disabled by default** and blocked unless **all four** hold: `HF_TOKEN` configured on backend + `is_enabled=1` + `paid_inference_approved=1` in DB + explicit approval (`--approve-paid` / `AI_ALLOW_PAID_INFERENCE=1`).
4. **Download gate:** Kaggle model/dataset downloads refuse execution without explicit `approve_download=True`.
5. **Kaggle batch model:** Kaggle Notebooks provide temporary GPU/TPU batch compute (~30h/wk `T4 x2`, 12h max/session) — **never** treat a Kaggle Notebook as a permanent API server.
