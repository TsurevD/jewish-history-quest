"use client";

import { useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Database,
  ExternalLink,
  FlaskConical,
  GitCompare,
  Layers,
  Play,
  RefreshCw,
  Search,
  Server,
  ShieldAlert,
  ShieldCheck,
  Sliders,
} from "lucide-react";
import type { HydratedAiModel } from "@/lib/ai-models-service";

interface RouteRow {
  id: string;
  agentName: string;
  task: string;
  primaryModelId: string | null;
  fallbackModelId: string | null;
  preferredRuntime: string;
  maxCostPerTaskUsd: number;
  requireCommercialLicense: number;
  notes: string | null;
  isActive: number;
}

interface BenchmarkRow {
  runId: string;
  modelId: string;
  suiteName: string;
  runtime: string;
  tasksCount: number;
  qualityScore: number | null;
  factualAccuracy: number | null;
  dateAccuracy: number | null;
  sourceAttributionAccuracy: number | null;
  originEvidenceSeparation: number | null;
  hallucinationRate: number | null;
  latencyMs: number | null;
  peakRamMb: number | null;
  estimatedCostUsd: number;
  licenseSuitable: number | null;
  notes: string | null;
  executedAt: string;
}

interface ProviderRow {
  providerId: string;
  displayName: string;
  platform: string;
  authEnvVar: string | null;
  isEnabled: number;
  isPaidTier: number;
  paidInferenceApproved: number;
  monthlyBudgetCapUsd: number;
  freeQuotaNote: string | null;
  pricingNote: string | null;
}

interface JobRow {
  jobId: string;
  platform: string;
  kernelSlug: string;
  agentName: string | null;
  modelId: string | null;
  workloadType: string;
  status: string;
  outputDir: string | null;
  updatedAt: string;
}

interface UsageRow {
  id: string;
  agentName: string;
  modelId: string | null;
  providerId: string | null;
  task: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number | null;
  estimatedCostUsd: number;
  status: string;
  createdAt: string;
}

export interface AiModelLabData {
  models: HydratedAiModel[];
  routes: RouteRow[];
  benchmarks: BenchmarkRow[];
  providers: ProviderRow[];
  jobs: JobRow[];
  usageLogs: UsageRow[];
  totalSpendUsd: number;
  secrets: {
    hfTokenConfigured: boolean;
    kaggleConfigured: boolean;
    envAllowsPaidInference: boolean;
    hostRamGb: number;
    hostCpuCores: number;
  };
}

type LabTab = "catalog" | "routing" | "benchmarks" | "playground" | "providers";

const AGENT_LABELS: Record<string, string> = {
  research: "Research Agent",
  quest: "Quest Agent",
  website: "Website Manager",
  visual: "Visual Studio",
  analytics: "Analytics Agent",
};

const DEFAULT_TEST_PASSAGE =
  "Эмми Нётер (1882–1935) родилась в традиционной еврейской семье в Эрлангене (Германия). В 1918 году доказала теорему Нётер о связи симметрий и законов сохранения. Источник: Encyclopaedia Britannica; MacTutor Archive.";

function LicenseBadge({ license, commercial }: { license: string; commercial: number | null }) {
  if (commercial === 1) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800 border border-emerald-200">
        <CheckCircle2 className="h-3 w-3" /> {license}
      </span>
    );
  }
  if (commercial === 0) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-800 border border-rose-200">
        <ShieldAlert className="h-3 w-3" /> {license} (NC)
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 border border-amber-200">
      <AlertTriangle className="h-3 w-3" /> {license} (review)
    </span>
  );
}

export function AiModelLabClient({
  initialData,
  userRole,
}: {
  initialData: AiModelLabData;
  userRole: string;
}) {
  const [data, setData] = useState<AiModelLabData>(initialData);
  const [tab, setTab] = useState<LabTab>("catalog");
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Catalog filters
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("ALL");
  const [taskFilter, setTaskFilter] = useState("ALL");
  const [platformFilter, setPlatformFilter] = useState("ALL");
  const [commercialOnly, setCommercialOnly] = useState(false);
  const [localOnly, setLocalOnly] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([]);

  // Live HF discovery form
  const [hfQuery, setHfQuery] = useState("bge-m3");
  const [hfTask, setHfTask] = useState("feature-extraction");
  const [hfLicense, setHfLicense] = useState("apache-2.0");

  // Prompt playground state
  const [testModelId, setTestModelId] = useState(
    initialData.models.find((m) => m.category === "language")?.modelId ||
      initialData.models[0]?.modelId ||
      ""
  );
  const [testRuntime, setTestRuntime] = useState<"heuristic_baseline" | "hf_provider">("heuristic_baseline");
  const [testPrompt, setTestPrompt] = useState(DEFAULT_TEST_PASSAGE);
  const [approvePaidTest, setApprovePaidTest] = useState(false);
  const [testOutput, setTestOutput] = useState<Record<string, unknown> | null>(null);

  const uniqueTasks = useMemo(
    () => Array.from(new Set(data.models.map((m) => m.modelTask))).sort(),
    [data.models]
  );

  const filteredModels = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.models.filter((m) => {
      if (catFilter !== "ALL" && m.category !== catFilter) return false;
      if (taskFilter !== "ALL" && m.modelTask !== taskFilter && !m.tasks.includes(taskFilter)) return false;
      if (platformFilter !== "ALL" && m.sourcePlatform !== platformFilter) return false;
      if (commercialOnly && m.commercialUseAllowed !== 1) return false;
      if (localOnly && !m.localExecAvailable) return false;
      if (!q) return true;
      return `${m.modelId} ${m.modelName} ${m.modelTask} ${m.license} ${m.architecture ?? ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [data.models, search, catFilter, taskFilter, platformFilter, commercialOnly, localOnly]);

  const comparedModels = useMemo(
    () => data.models.filter((m) => compareIds.includes(m.modelId)),
    [data.models, compareIds]
  );

  function toggleCompare(modelId: string) {
    setCompareIds((prev) =>
      prev.includes(modelId)
        ? prev.filter((id) => id !== modelId)
        : prev.length >= 4
        ? prev
        : [...prev, modelId]
    );
  }

  async function refreshOverview() {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/ai-models", { cache: "no-store" });
      if (res.ok) setData((await res.json()) as AiModelLabData);
    } finally {
      setBusy(false);
    }
  }

  async function handleDiscoverHf() {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/ai-models", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          search: hfQuery,
          pipelineTag: hfTask === "ANY" ? undefined : hfTask,
          license: hfLicense === "ANY" ? undefined : hfLicense,
          limit: 6,
          save: true,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Discovery error");
      setData(body.overview);
      setNotice({
        kind: "ok",
        text: `HF Hub discovery: found ${body.count} metadata entries (+${body.inserted} new, ${body.updated} updated). Zero weights downloaded.`,
      });
    } catch (err) {
      setNotice({ kind: "err", text: err instanceof Error ? err.message : "Failed" });
    } finally {
      setBusy(false);
    }
  }

  async function updateModel(modelId: string, patch: { isEnabled?: boolean; evaluationStatus?: string }) {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/ai-models", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ modelId, ...patch }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Update error");
      setData(body.overview);
    } catch (err) {
      setNotice({ kind: "err", text: err instanceof Error ? err.message : "Failed" });
    } finally {
      setBusy(false);
    }
  }

  async function updateRoute(routeId: string, patch: Partial<RouteRow>) {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/ai-models/routes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: routeId,
          primaryModelId: patch.primaryModelId,
          fallbackModelId: patch.fallbackModelId,
          preferredRuntime: patch.preferredRuntime,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Route update error");
      setData(body.overview);
      setNotice({ kind: "ok", text: `Route ${routeId} updated.` });
    } catch (err) {
      setNotice({ kind: "err", text: err instanceof Error ? err.message : "Failed" });
    } finally {
      setBusy(false);
    }
  }

  async function updateProvider(
    providerId: string,
    patch: { isEnabled?: boolean; paidInferenceApproved?: boolean; monthlyBudgetCapUsd?: number }
  ) {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/ai-models/providers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ providerId, ...patch }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Provider update error");
      setData(body.overview);
      setNotice({ kind: "ok", text: `Provider ${providerId} updated.` });
    } catch (err) {
      setNotice({ kind: "err", text: err instanceof Error ? err.message : "Failed" });
    } finally {
      setBusy(false);
    }
  }

  async function runPromptTest() {
    setBusy(true);
    setNotice(null);
    setTestOutput(null);
    try {
      const res = await fetch("/api/admin/ai-models/test-prompt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          modelId: testModelId,
          runtime: testRuntime,
          prompt: testPrompt,
          approvePaid: approvePaidTest,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Test error");
      setTestOutput(body);
      await refreshOverview();
    } catch (err) {
      setNotice({ kind: "err", text: err instanceof Error ? err.message : "Failed" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-4">
          <div className="text-xs text-[var(--color-ink-muted)]">Registered Models</div>
          <div className="mt-1 font-display text-2xl font-bold text-[var(--color-ink)]">
            {data.models.length}
          </div>
        </div>
        <div className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-4">
          <div className="text-xs text-[var(--color-ink-muted)]">Agent Routes (5 agents)</div>
          <div className="mt-1 font-display text-2xl font-bold text-[var(--color-ink)]">
            {data.routes.filter((r) => r.isActive === 1).length}
          </div>
        </div>
        <div className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-4">
          <div className="text-xs text-[var(--color-ink-muted)]">Benchmark Runs</div>
          <div className="mt-1 font-display text-2xl font-bold text-[var(--color-ink)]">
            {data.benchmarks.length}
          </div>
        </div>
        <div className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-4">
          <div className="text-xs text-[var(--color-ink-muted)]">Host Hardware</div>
          <div className="mt-1 text-sm font-semibold text-[var(--color-ink)]">
            {data.secrets.hostRamGb} GB RAM · {data.secrets.hostCpuCores} CPU
          </div>
        </div>
        <div className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-4">
          <div className="text-xs text-[var(--color-ink-muted)]">Logged Est. Spend</div>
          <div className="mt-1 font-display text-2xl font-bold text-emerald-700">
            ${data.totalSpendUsd.toFixed(4)}
          </div>
        </div>
      </div>

      {/* Policy Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-950">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 shrink-0 text-amber-700" />
          <span>
            <strong>Identity &amp; Cost Policy:</strong> Model confidence is never proof of Jewish origin.
            Open weights do not imply free commercial rights. Secrets stay server-side only (HF_TOKEN:{" "}
            <strong>{data.secrets.hfTokenConfigured ? "SET" : "not set"}</strong> · Kaggle:{" "}
            <strong>{data.secrets.kaggleConfigured ? "SET" : "not set"}</strong>).
          </span>
        </div>
        <button
          onClick={refreshOverview}
          disabled={busy}
          className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1 font-medium hover:bg-amber-100"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>

      {notice && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-sm ${
            notice.kind === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-rose-200 bg-rose-50 text-rose-900"
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[var(--color-border-warm)] pb-3">
        {[
          { id: "catalog", label: "Model Catalog & Compare", icon: Database },
          { id: "routing", label: "5-Agent Routing", icon: Layers },
          { id: "benchmarks", label: "Benchmark Lab", icon: FlaskConical },
          { id: "playground", label: "Prompt Test", icon: Play },
          { id: "providers", label: "Providers, Jobs & Costs", icon: Server },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id as LabTab)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-medium transition ${
                tab === t.id
                  ? "bg-[var(--color-ink)] text-white"
                  : "border border-[var(--color-border-warm)] bg-white text-[var(--color-ink)] hover:bg-[var(--color-parchment)]"
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: CATALOG + DISCOVERY + COMPARE */}
      {tab === "catalog" && (
        <div className="space-y-5">
          {/* Live HF Hub Discovery */}
          <div className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-4">
            <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--color-brass-dark)]">
              Live Hugging Face Hub Discovery (metadata only · 0 weights downloaded)
            </div>
            <div className="grid gap-2 sm:grid-cols-4">
              <input
                value={hfQuery}
                onChange={(e) => setHfQuery(e.target.value)}
                placeholder="Search HF Hub (e.g. qwen3, gliner)..."
                className="rounded-xl border border-[var(--color-border-warm)] px-3 py-2 text-sm"
              />
              <select
                value={hfTask}
                onChange={(e) => setHfTask(e.target.value)}
                className="rounded-xl border border-[var(--color-border-warm)] px-3 py-2 text-sm"
              >
                <option value="ANY">Any pipeline task</option>
                <option value="text-generation">text-generation</option>
                <option value="feature-extraction">feature-extraction</option>
                <option value="token-classification">token-classification (NER)</option>
                <option value="zero-shot-classification">zero-shot-classification</option>
                <option value="text-ranking">text-ranking</option>
                <option value="text-to-image">text-to-image</option>
                <option value="image-classification">image-classification</option>
                <option value="time-series-forecasting">time-series-forecasting</option>
              </select>
              <select
                value={hfLicense}
                onChange={(e) => setHfLicense(e.target.value)}
                className="rounded-xl border border-[var(--color-border-warm)] px-3 py-2 text-sm"
              >
                <option value="ANY">Any license</option>
                <option value="apache-2.0">apache-2.0</option>
                <option value="mit">mit</option>
                <option value="bsd-3-clause">bsd-3-clause</option>
              </select>
              <button
                onClick={handleDiscoverHf}
                disabled={busy}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--color-ink)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--color-brass-dark)] disabled:opacity-50"
              >
                <Search className="h-4 w-4" /> Sync HF Metadata
              </button>
            </div>
          </div>

          {/* Registry Filters */}
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--color-border-warm)] bg-white p-3">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter registry by name, task, license, arch..."
              className="min-w-[220px] flex-1 rounded-xl border border-[var(--color-border-warm)] px-3 py-1.5 text-sm"
            />
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              className="rounded-xl border border-[var(--color-border-warm)] px-2.5 py-1.5 text-sm"
            >
              <option value="ALL">All categories</option>
              <option value="language">Language</option>
              <option value="research">Research</option>
              <option value="visual">Visual</option>
              <option value="analytics">Analytics</option>
            </select>
            <select
              value={taskFilter}
              onChange={(e) => setTaskFilter(e.target.value)}
              className="rounded-xl border border-[var(--color-border-warm)] px-2.5 py-1.5 text-sm"
            >
              <option value="ALL">All tasks</option>
              {uniqueTasks.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <select
              value={platformFilter}
              onChange={(e) => setPlatformFilter(e.target.value)}
              className="rounded-xl border border-[var(--color-border-warm)] px-2.5 py-1.5 text-sm"
            >
              <option value="ALL">All platforms</option>
              <option value="huggingface">Hugging Face</option>
              <option value="kaggle">Kaggle</option>
              <option value="local">Local</option>
            </select>
            <label className="inline-flex items-center gap-1.5 text-xs font-medium">
              <input
                type="checkbox"
                checked={commercialOnly}
                onChange={(e) => setCommercialOnly(e.target.checked)}
              />
              Commercial OK
            </label>
            <label className="inline-flex items-center gap-1.5 text-xs font-medium">
              <input
                type="checkbox"
                checked={localOnly}
                onChange={(e) => setLocalOnly(e.target.checked)}
              />
              Local CPU
            </label>
            <span className="ml-auto text-xs text-[var(--color-ink-muted)]">
              {filteredModels.length} / {data.models.length}
            </span>
          </div>

          {/* Side-by-side Compare Drawer */}
          {comparedModels.length >= 2 && (
            <div className="overflow-x-auto rounded-2xl border-2 border-[var(--color-brass-dark)] bg-[var(--color-parchment)]/60 p-4">
              <div className="mb-2 flex items-center justify-between">
                <div className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--color-ink)]">
                  <GitCompare className="h-4 w-4" /> Model Comparison ({comparedModels.length}/4)
                </div>
                <button
                  onClick={() => setCompareIds([])}
                  className="text-xs underline text-[var(--color-ink-muted)]"
                >
                  Clear comparison
                </button>
              </div>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--color-border-warm)]">
                    <th className="py-1.5 pr-3">Metric</th>
                    {comparedModels.map((m) => (
                      <th key={m.modelId} className="py-1.5 px-2 font-semibold">
                        {m.modelName}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border-warm)]/60">
                  <tr>
                    <td className="py-1.5 pr-3 font-medium">Platform / Task</td>
                    {comparedModels.map((m) => (
                      <td key={m.modelId} className="py-1.5 px-2">
                        {m.sourcePlatform} · {m.modelTask}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-1.5 pr-3 font-medium">License</td>
                    {comparedModels.map((m) => (
                      <td key={m.modelId} className="py-1.5 px-2">
                        <LicenseBadge license={m.license} commercial={m.commercialUseAllowed} />
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-1.5 pr-3 font-medium">Params / Quant</td>
                    {comparedModels.map((m) => (
                      <td key={m.modelId} className="py-1.5 px-2">
                        {m.parameterCountB != null ? `${m.parameterCountB}B` : "tabular"} ·{" "}
                        {m.quantization || "none"}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-1.5 pr-3 font-medium">RAM / VRAM / Disk</td>
                    {comparedModels.map((m) => (
                      <td key={m.modelId} className="py-1.5 px-2">
                        {m.requiredRamGb ?? "?"} GB / {m.requiredVramGb ?? "?"} GB /{" "}
                        {m.diskSizeGb ?? "?"} GB
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-1.5 pr-3 font-medium">Runtimes</td>
                    {comparedModels.map((m) => (
                      <td key={m.modelId} className="py-1.5 px-2">
                        {[
                          m.localExecAvailable && "Local CPU",
                          m.kaggleCompatible && "Kaggle",
                          m.apiAvailable && "HF API",
                        ]
                          .filter(Boolean)
                          .join(", ") || "—"}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-1.5 pr-3 font-medium">Downloads / Quality</td>
                    {comparedModels.map((m) => (
                      <td key={m.modelId} className="py-1.5 px-2">
                        {m.downloadsCount.toLocaleString()} ·{" "}
                        {typeof m.benchmarkResults?.quality_score === "number"
                          ? `${m.benchmarkResults.quality_score}%`
                          : "untested"}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          {/* Models Table */}
          <div className="overflow-x-auto rounded-2xl border border-[var(--color-border-warm)] bg-white">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--color-parchment)]/70 text-[var(--color-ink-muted)]">
                <tr>
                  <th className="p-3">Cmp</th>
                  <th className="p-3">Model</th>
                  <th className="p-3">Category / Task</th>
                  <th className="p-3">License</th>
                  <th className="p-3">Hardware (RAM/VRAM)</th>
                  <th className="p-3">Runtime / Downloads</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Active</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border-warm)]/60">
                {filteredModels.map((m) => (
                  <tr key={m.modelId} className={!m.isEnabled ? "opacity-50" : ""}>
                    <td className="p-3">
                      <input
                        type="checkbox"
                        checked={compareIds.includes(m.modelId)}
                        onChange={() => toggleCompare(m.modelId)}
                        title="Select up to 4 models to compare"
                      />
                    </td>
                    <td className="p-3">
                      <div className="font-semibold text-[var(--color-ink)]">{m.modelName}</div>
                      <a
                        href={m.repositoryUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-[var(--color-brass-dark)] hover:underline"
                      >
                        {m.modelId} <ExternalLink className="h-3 w-3" />
                      </a>
                    </td>
                    <td className="p-3">
                      <span className="rounded bg-stone-100 px-1.5 py-0.5 font-medium">
                        {m.category}
                      </span>
                      <div className="mt-0.5 text-[var(--color-ink-muted)]">{m.modelTask}</div>
                    </td>
                    <td className="p-3">
                      <LicenseBadge license={m.license} commercial={m.commercialUseAllowed} />
                    </td>
                    <td className="p-3">
                      <div className="inline-flex items-center gap-1">
                        <Cpu className="h-3.5 w-3.5 text-[var(--color-ink-muted)]" />
                        {m.parameterCountB != null ? `${m.parameterCountB}B` : "tabular"}
                      </div>
                      <div className="text-[11px] text-[var(--color-ink-muted)]">
                        RAM {m.requiredRamGb ?? "?"}G · VRAM {m.requiredVramGb ?? "?"}G
                      </div>
                    </td>
                    <td className="p-3">
                      <div className="flex flex-wrap gap-1">
                        {m.localExecAvailable && (
                          <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-900">
                            LOCAL
                          </span>
                        )}
                        {m.kaggleCompatible && (
                          <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-semibold text-sky-900">
                            KAGGLE
                          </span>
                        )}
                        {m.apiAvailable && (
                          <span className="rounded bg-violet-100 px-1.5 py-0.5 text-[10px] font-semibold text-violet-900">
                            API
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[var(--color-ink-muted)]">
                        {m.downloadsCount.toLocaleString()} dl
                      </div>
                    </td>
                    <td className="p-3">
                      <select
                        value={m.evaluationStatus}
                        disabled={busy}
                        onChange={(e) => updateModel(m.modelId, { evaluationStatus: e.target.value })}
                        className="rounded-lg border border-[var(--color-border-warm)] px-2 py-1 text-xs"
                      >
                        <option value="discovered">discovered</option>
                        <option value="shortlisted">shortlisted</option>
                        <option value="benchmarked">benchmarked</option>
                        <option value="approved">approved</option>
                        <option value="restricted">restricted</option>
                        <option value="deprecated">deprecated</option>
                      </select>
                    </td>
                    <td className="p-3">
                      <button
                        disabled={busy}
                        onClick={() => updateModel(m.modelId, { isEnabled: !m.isEnabled })}
                        className={`rounded-lg px-2 py-1 text-xs font-medium ${
                          m.isEnabled
                            ? "bg-emerald-100 text-emerald-900"
                            : "bg-stone-200 text-stone-700"
                        }`}
                      >
                        {m.isEnabled ? "On" : "Off"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: 5-AGENT ROUTING */}
      {tab === "routing" && (
        <div className="space-y-4">
          {["research", "quest", "website", "visual", "analytics"].map((agent) => {
            const agentRoutes = data.routes.filter((r) => r.agentName === agent);
            return (
              <div
                key={agent}
                className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-4"
              >
                <h3 className="mb-3 flex items-center gap-2 font-display text-lg font-bold text-[var(--color-ink)]">
                  <Sliders className="h-4 w-4 text-[var(--color-brass-dark)]" />
                  {AGENT_LABELS[agent] || agent}
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="text-[var(--color-ink-muted)]">
                      <tr className="border-b border-[var(--color-border-warm)]">
                        <th className="py-2 pr-3">Task</th>
                        <th className="py-2 pr-3">Primary Model</th>
                        <th className="py-2 pr-3">Fallback Model</th>
                        <th className="py-2 pr-3">Preferred Runtime</th>
                        <th className="py-2">Notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--color-border-warm)]/60">
                      {agentRoutes.map((r) => (
                        <tr key={r.id}>
                          <td className="py-2 pr-3 font-semibold">{r.task}</td>
                          <td className="py-2 pr-3">
                            <select
                              value={r.primaryModelId || ""}
                              disabled={busy}
                              onChange={(e) =>
                                updateRoute(r.id, { primaryModelId: e.target.value || null })
                              }
                              className="w-56 rounded-lg border border-[var(--color-border-warm)] px-2 py-1 text-xs"
                            >
                              <option value="">— none —</option>
                              {data.models.map((m) => (
                                <option key={m.modelId} value={m.modelId}>
                                  {m.modelName} ({m.license})
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2 pr-3">
                            <select
                              value={r.fallbackModelId || ""}
                              disabled={busy}
                              onChange={(e) =>
                                updateRoute(r.id, { fallbackModelId: e.target.value || null })
                              }
                              className="w-52 rounded-lg border border-[var(--color-border-warm)] px-2 py-1 text-xs"
                            >
                              <option value="">— none —</option>
                              {data.models.map((m) => (
                                <option key={m.modelId} value={m.modelId}>
                                  {m.modelName}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2 pr-3">
                            <select
                              value={r.preferredRuntime}
                              disabled={busy}
                              onChange={(e) => updateRoute(r.id, { preferredRuntime: e.target.value })}
                              className="rounded-lg border border-[var(--color-border-warm)] px-2 py-1 text-xs"
                            >
                              <option value="local_cpu">local_cpu (Tier 1 · $0)</option>
                              <option value="kaggle_batch">kaggle_batch (Tier 2 · free quota)</option>
                              <option value="colab_batch">colab_batch (Tier 3 · free quota)</option>
                              <option value="hf_provider">hf_provider (Tier 4 · gated)</option>
                              <option value="paid_api">paid_api (Tier 5 · gated)</option>
                            </select>
                          </td>
                          <td className="py-2 text-[var(--color-ink-muted)]">{r.notes}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 3: BENCHMARK LAB */}
      {tab === "benchmarks" && (
        <div className="space-y-4 rounded-2xl border border-[var(--color-border-warm)] bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-xl font-bold text-[var(--color-ink)]">
                Historical Benchmark Results
              </h3>
              <p className="text-xs text-[var(--color-ink-muted)]">
                Run via CLI: <code>python -m scripts.ai_models.cli benchmark &lt;model_id&gt;</code>{" "}
                or export a Kaggle T4 x2 kernel with <code>export-kaggle-bench</code>. Includes
                surname-only and unverified-rumor negative traps.
              </p>
            </div>
          </div>
          {data.benchmarks.length === 0 ? (
            <p className="text-sm text-[var(--color-ink-muted)]">No benchmark runs recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--color-parchment)]/70">
                  <tr>
                    <th className="p-2.5">Run / Model</th>
                    <th className="p-2.5">Runtime</th>
                    <th className="p-2.5">Quality</th>
                    <th className="p-2.5">Dates</th>
                    <th className="p-2.5">Sources</th>
                    <th className="p-2.5">Evidence vs Rumor</th>
                    <th className="p-2.5">Hallucination</th>
                    <th className="p-2.5">Latency / RAM</th>
                    <th className="p-2.5">Cost</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border-warm)]/60">
                  {data.benchmarks.map((b) => (
                    <tr key={b.runId}>
                      <td className="p-2.5">
                        <div className="font-semibold">{b.modelId}</div>
                        <div className="text-[10px] text-[var(--color-ink-muted)]">
                          {b.runId} · {b.suiteName} ({b.tasksCount} tasks)
                        </div>
                      </td>
                      <td className="p-2.5">{b.runtime}</td>
                      <td className="p-2.5 font-bold text-emerald-700">{b.qualityScore ?? "—"}%</td>
                      <td className="p-2.5">{b.dateAccuracy ?? "—"}%</td>
                      <td className="p-2.5">{b.sourceAttributionAccuracy ?? "—"}%</td>
                      <td className="p-2.5">{b.originEvidenceSeparation ?? "—"}%</td>
                      <td className="p-2.5">{b.hallucinationRate ?? "—"}%</td>
                      <td className="p-2.5">
                        {b.latencyMs ?? "—"} ms · {b.peakRamMb ?? "—"} MB
                      </td>
                      <td className="p-2.5">${b.estimatedCostUsd.toFixed(4)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: PROMPT TEST PLAYGROUND */}
      {tab === "playground" && (
        <div className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-5 space-y-4">
          <h3 className="font-display text-xl font-bold text-[var(--color-ink)]">
            Safe Prompt Testing Lab
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <select
              value={testModelId}
              onChange={(e) => setTestModelId(e.target.value)}
              className="rounded-xl border border-[var(--color-border-warm)] px-3 py-2 text-sm"
            >
              {data.models.map((m) => (
                <option key={m.modelId} value={m.modelId}>
                  {m.modelName} ({m.modelId})
                </option>
              ))}
            </select>
            <select
              value={testRuntime}
              onChange={(e) =>
                setTestRuntime(e.target.value as "heuristic_baseline" | "hf_provider")
              }
              className="rounded-xl border border-[var(--color-border-warm)] px-3 py-2 text-sm"
            >
              <option value="heuristic_baseline">Heuristic Baseline (Local · $0 · 0 downloads)</option>
              <option value="hf_provider">HF Inference Providers (Paid · Requires Approval &amp; HF_TOKEN)</option>
            </select>
          </div>
          <textarea
            rows={5}
            value={testPrompt}
            onChange={(e) => setTestPrompt(e.target.value)}
            className="w-full rounded-xl border border-[var(--color-border-warm)] p-3 text-sm"
          />
          {testRuntime === "hf_provider" && (
            <label className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900">
              <input
                type="checkbox"
                checked={approvePaidTest}
                onChange={(e) => setApprovePaidTest(e.target.checked)}
              />
              I explicitly approve sending this request to a billed Hugging Face Inference Provider.
            </label>
          )}
          <button
            onClick={runPromptTest}
            disabled={busy}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--color-ink)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-brass-dark)] disabled:opacity-50"
          >
            <Play className="h-4 w-4" /> Run Safe Test
          </button>
          {testOutput && (
            <pre className="overflow-x-auto rounded-xl bg-stone-950 p-4 text-xs text-emerald-200">
              {JSON.stringify(testOutput, null, 2)}
            </pre>
          )}
        </div>
      )}

      {/* TAB 5: PROVIDERS, JOBS & USAGE */}
      {tab === "providers" && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-5 space-y-3">
            <h3 className="font-display text-xl font-bold text-[var(--color-ink)]">
              Provider Switches &amp; Cost Guards
            </h3>
            {userRole !== "admin" && (
              <p className="text-xs text-amber-800">
                Read-only view for editors. Only <strong>admin</strong> can toggle providers or approve paid inference.
              </p>
            )}
            <div className="grid gap-3 md:grid-cols-2">
              {data.providers.map((p) => (
                <div
                  key={p.providerId}
                  className="rounded-xl border border-[var(--color-border-warm)] p-4 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-sm text-[var(--color-ink)]">
                        {p.displayName}
                      </div>
                      <div className="text-[11px] text-[var(--color-ink-muted)]">
                        Auth: <code>{p.authEnvVar || "none"}</code>
                      </div>
                    </div>
                    <button
                      disabled={busy || userRole !== "admin"}
                      onClick={() => updateProvider(p.providerId, { isEnabled: p.isEnabled !== 1 })}
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                        p.isEnabled === 1
                          ? "bg-emerald-100 text-emerald-900"
                          : "bg-stone-200 text-stone-700"
                      }`}
                    >
                      {p.isEnabled === 1 ? "Enabled" : "Disabled"}
                    </button>
                  </div>
                  <p className="text-xs text-[var(--color-ink-muted)]">{p.freeQuotaNote}</p>
                  <p className="text-[11px] text-stone-600">{p.pricingNote}</p>
                  {p.isPaidTier === 1 && (
                    <div className="flex items-center justify-between border-t border-[var(--color-border-warm)] pt-2 text-xs">
                      <label className="inline-flex items-center gap-1.5 font-medium text-rose-900">
                        <input
                          type="checkbox"
                          disabled={busy || userRole !== "admin"}
                          checked={p.paidInferenceApproved === 1}
                          onChange={(e) =>
                            updateProvider(p.providerId, {
                              paidInferenceApproved: e.target.checked,
                            })
                          }
                        />
                        Approve Paid Inference
                      </label>
                      <span>Cap: ${p.monthlyBudgetCapUsd.toFixed(2)}/mo</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Async Kaggle / Colab Batch Jobs */}
          <div className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-5">
            <h3 className="mb-2 flex items-center gap-2 font-display text-lg font-bold text-[var(--color-ink)]">
              <Activity className="h-4 w-4 text-[var(--color-brass-dark)]" /> Batch Notebook Jobs (Kaggle / Colab)
            </h3>
            {data.jobs.length === 0 ? (
              <p className="text-xs text-[var(--color-ink-muted)]">No batch jobs exported yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--color-border-warm)] text-[var(--color-ink-muted)]">
                      <th className="py-2 pr-3">Job ID</th>
                      <th className="py-2 pr-3">Platform / Kernel</th>
                      <th className="py-2 pr-3">Model</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2">Updated</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border-warm)]/60">
                    {data.jobs.map((j) => (
                      <tr key={j.jobId}>
                        <td className="py-2 pr-3 font-mono">{j.jobId}</td>
                        <td className="py-2 pr-3">
                          {j.platform} · <code>{j.kernelSlug}</code>
                        </td>
                        <td className="py-2 pr-3">{j.modelId || "—"}</td>
                        <td className="py-2 pr-3 font-semibold">{j.status}</td>
                        <td className="py-2 text-[var(--color-ink-muted)]">{j.updatedAt}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
