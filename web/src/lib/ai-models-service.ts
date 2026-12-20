import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { desc, eq } from "drizzle-orm";
import {
  aiAgentRoutes,
  aiBenchmarkRuns,
  aiJobs,
  aiModels,
  aiProviderConfigs,
  aiUsageLogs,
  contentAuditLogs,
  db,
} from "@/db";

export interface HydratedAiModel {
  modelId: string;
  modelName: string;
  sourcePlatform: string;
  repositoryUrl: string;
  category: string;
  modelTask: string;
  tasks: string[];
  architecture: string | null;
  framework: string | null;
  license: string;
  commercialUseAllowed: number | null;
  licenseNotes: string | null;
  parameterCountB: number | null;
  contextLength: number | null;
  quantization: string | null;
  requiredRamGb: number | null;
  requiredVramGb: number | null;
  diskSizeGb: number | null;
  supportedLanguages: string[];
  apiAvailable: boolean;
  providers: string[];
  localExecAvailable: boolean;
  kaggleCompatible: boolean;
  colabCompatible: boolean;
  pricingModel: string;
  estimatedCost: Record<string, unknown>;
  downloadsCount: number;
  likesCount: number;
  upstreamUpdatedAt: string | null;
  benchmarkResults: Record<string, unknown>;
  evaluationStatus: string;
  requiresHumanReview: boolean;
  isEnabled: boolean;
  lastCheckedAt: string;
}

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function getBackendSecretsStatus() {
  const hfConfigured = Boolean(
    (process.env.HF_TOKEN || process.env.HUGGINGFACE_HUB_TOKEN || "").trim()
  );
  const kaggleEnv = Boolean(
    (process.env.KAGGLE_USERNAME && process.env.KAGGLE_KEY) ||
      process.env.KAGGLE_API_TOKEN
  );
  let kaggleFile = false;
  try {
    kaggleFile = fs.existsSync(path.join(os.homedir(), ".kaggle", "kaggle.json"));
  } catch {
    kaggleFile = false;
  }
  let hostRamGb = 0;
  let hostCpuCores = 1;
  try {
    hostRamGb = Math.round((os.totalmem() / 1024 ** 3) * 10) / 10;
    hostCpuCores = Math.max(1, os.cpus().length);
  } catch {
    hostRamGb = 0;
    hostCpuCores = 1;
  }
  return {
    hfTokenConfigured: hfConfigured,
    kaggleConfigured: kaggleEnv || kaggleFile,
    envAllowsPaidInference: process.env.AI_ALLOW_PAID_INFERENCE === "1",
    hostRamGb,
    hostCpuCores,
  };
}

export function classifyLicenseSlug(raw: string | null | undefined): {
  slug: string;
  commercial: number | null;
  note: string;
} {
  if (!raw) {
    return { slug: "unknown", commercial: null, note: "License missing; manual review required." };
  }
  const slug = raw.trim().toLowerCase().replace(/^license:/, "");
  const permissive = new Set([
    "apache-2.0",
    "mit",
    "bsd-2-clause",
    "bsd-3-clause",
    "isc",
    "cc0-1.0",
    "cc-by-4.0",
    "mpl-2.0",
  ]);
  const nonCommercial = new Set([
    "cc-by-nc-4.0",
    "cc-by-nc-sa-4.0",
    "cc-by-nc-nd-4.0",
    "flux-1-dev-non-commercial-license",
    "qwen-research",
    "non-commercial",
  ]);
  if (permissive.has(slug)) {
    return {
      slug,
      commercial: 1,
      note: `Permissive license (${slug}); verify individual model card before production.`,
    };
  }
  if (nonCommercial.has(slug) || slug.split("-").includes("nc") || slug.includes("non-commercial")) {
    return {
      slug,
      commercial: 0,
      note: `Non-commercial restriction (${slug}); blocked for commercial use.`,
    };
  }
  return {
    slug,
    commercial: null,
    note: `Custom/community license (${slug}); requires human legal review.`,
  };
}

export async function getAiModelLabOverview() {
  const rows = await db
    .select()
    .from(aiModels)
    .orderBy(desc(aiModels.downloadsCount), aiModels.modelName)
    .all();

  const models: HydratedAiModel[] = rows.map((r) => ({
    modelId: r.modelId,
    modelName: r.modelName,
    sourcePlatform: r.sourcePlatform,
    repositoryUrl: r.repositoryUrl,
    category: r.category,
    modelTask: r.modelTask,
    tasks: safeJsonParse<string[]>(r.tasksJson, []),
    architecture: r.architecture,
    framework: r.framework,
    license: r.license,
    commercialUseAllowed: r.commercialUseAllowed,
    licenseNotes: r.licenseNotes,
    parameterCountB: r.parameterCountB,
    contextLength: r.contextLength,
    quantization: r.quantization,
    requiredRamGb: r.requiredRamGb,
    requiredVramGb: r.requiredVramGb,
    diskSizeGb: r.diskSizeGb,
    supportedLanguages: safeJsonParse<string[]>(r.supportedLanguagesJson, []),
    apiAvailable: r.apiAvailable === 1,
    providers: safeJsonParse<string[]>(r.providersJson, []),
    localExecAvailable: r.localExecAvailable === 1,
    kaggleCompatible: r.kaggleCompatible === 1,
    colabCompatible: r.colabCompatible === 1,
    pricingModel: r.pricingModel,
    estimatedCost: safeJsonParse<Record<string, unknown>>(r.estimatedCostJson, {}),
    downloadsCount: r.downloadsCount,
    likesCount: r.likesCount,
    upstreamUpdatedAt: r.upstreamUpdatedAt,
    benchmarkResults: safeJsonParse<Record<string, unknown>>(r.benchmarkResultsJson, {}),
    evaluationStatus: r.evaluationStatus,
    requiresHumanReview: r.requiresHumanReview === 1,
    isEnabled: r.isEnabled === 1,
    lastCheckedAt: r.lastCheckedAt,
  }));

  const routes = await db.select().from(aiAgentRoutes).all();
  const benchmarkRows = await db
    .select()
    .from(aiBenchmarkRuns)
    .orderBy(desc(aiBenchmarkRuns.executedAt))
    .limit(50)
    .all();
  const benchmarks = benchmarkRows.map((b) => ({
    ...b,
    rawResults: safeJsonParse<Record<string, unknown>>(b.rawResultsJson, {}),
  }));
  const providers = await db.select().from(aiProviderConfigs).all();
  const jobs = await db.select().from(aiJobs).orderBy(desc(aiJobs.updatedAt)).limit(30).all();
  const usageLogs = await db
    .select()
    .from(aiUsageLogs)
    .orderBy(desc(aiUsageLogs.createdAt))
    .limit(50)
    .all();

  const totalSpendUsd = usageLogs.reduce((acc, u) => acc + (u.estimatedCostUsd || 0), 0);

  return {
    models,
    routes,
    benchmarks,
    providers,
    jobs,
    usageLogs,
    totalSpendUsd: Math.round(totalSpendUsd * 10000) / 10000,
    secrets: getBackendSecretsStatus(),
  };
}

export async function writeAiAuditLog(actor: string, action: string, entityType: string, entityId: string, summary: string) {
  await db
    .insert(contentAuditLogs)
    .values({
      id: crypto.randomUUID(),
      actor,
      action,
      entityType,
      entityId,
      summary,
      createdAt: new Date().toISOString(),
    })
    .run();
}

export function runHeuristicPromptTest(passage: string) {
  const t0 = performance.now();
  const years = Array.from(new Set(passage.match(/\b(1[0-9]{3}|20[0-2][0-9]|[89][0-9]{2})\b/g) ?? [])).sort();
  const rumorCue = /по слухам|rumor|allegedly|unverified|не приведены сведения|без ссылок|никаких записей|possibly/i.test(passage);
  const explicitOrigin = /подтверждение происхождения:|еврейск(ой|ую|их|ого) семь|общин|encyclopaedia judaica|jewish women's archive|yivo|documented jewish/i.test(passage);
  const sources: string[] = [];
  const srcMatches = passage.match(/(Encyclopaedia Judaica|Encyclopaedia Britannica|Jewish Women's Archive|YIVO|NobelPrize\.org|Stanford Encyclopedia|Jewish Encyclopedia|NASA History|Grove Music|NIH|PubMed)/gi);
  if (srcMatches) {
    sources.push(...Array.from(new Set(srcMatches)));
  }

  const confirmed = explicitOrigin && sources.length > 0 && !rumorCue;
  const latencyMs = Math.round((performance.now() - t0) * 100) / 100;

  return {
    runtime: "heuristic_baseline",
    latencyMs,
    estimatedCostUsd: 0,
    result: {
      extracted_years: years.slice(0, 8),
      origin_status: confirmed ? "confirmed_documented" : "unverified",
      cited_sources: sources,
      human_review_required: !confirmed,
      evidence_note: confirmed
        ? "Explicit origin claim accompanied by recognized reference source name(s). Still verify exact citation before publication."
        : "Insufficient documentary evidence or rumor detected. Do NOT infer Jewish origin from surname, birthplace, or assumptions.",
      model_confidence_ignored: true,
    },
  };
}

export async function upsertDiscoveredHfModel(raw: {
  id: string;
  pipeline_tag?: string;
  library_name?: string;
  downloads?: number;
  likes?: number;
  lastModified?: string;
  tags?: string[];
  gated?: boolean | string;
}) {
  const tags = raw.tags ?? [];
  const licTag = tags.find((t) => t.startsWith("license:"));
  const { slug, commercial, note } = classifyLicenseSlug(licTag);
  const ptag = raw.pipeline_tag || "text-generation";
  const category =
    ["text-to-image", "image-to-image", "image-segmentation", "image-classification", "zero-shot-image-classification"].includes(ptag)
      ? "visual"
      : ["token-classification", "feature-extraction", "sentence-similarity", "text-ranking", "zero-shot-classification", "text-classification", "document-question-answering"].includes(ptag)
      ? "research"
      : ["tabular-classification", "tabular-regression", "time-series-forecasting"].includes(ptag)
      ? "analytics"
      : "language";

  const modelId = `hf:${raw.id}`;
  const now = new Date().toISOString();
  const knownLangs = new Set(["en", "ru", "he", "ar", "es", "fr", "de", "it", "pt", "pl", "uk", "yi", "zh", "multilingual"]);
  const langs = tags.map((t) => t.toLowerCase()).filter((t) => knownLangs.has(t));
  const licenseNotes = raw.gated ? `${note} [Gated repo: requires HF_TOKEN & license acceptance.]` : note;

  const existing = await db.select().from(aiModels).where(eq(aiModels.modelId, modelId)).get();
  if (existing) {
    await db
      .update(aiModels)
      .set({
        downloadsCount: raw.downloads ?? existing.downloadsCount,
        likesCount: raw.likes ?? existing.likesCount,
        upstreamUpdatedAt: raw.lastModified ?? existing.upstreamUpdatedAt,
        license: slug !== "unknown" ? slug : existing.license,
        commercialUseAllowed: existing.commercialUseAllowed ?? commercial,
        lastCheckedAt: now,
      })
      .where(eq(aiModels.modelId, modelId))
      .run();
    return { modelId, inserted: false };
  }

  await db
    .insert(aiModels)
    .values({
      modelId,
      modelName: raw.id.split("/").pop() || raw.id,
      sourcePlatform: "huggingface",
      repositoryUrl: `https://huggingface.co/${raw.id}`,
      category,
      modelTask: ptag,
      tasksJson: JSON.stringify([ptag]),
      framework: raw.library_name ?? null,
      license: slug,
      commercialUseAllowed: commercial,
      licenseNotes,
      supportedLanguagesJson: JSON.stringify(langs),
      apiAvailable: 0,
      providersJson: "[]",
      localExecAvailable: 0,
      kaggleCompatible: 1,
      colabCompatible: 1,
      pricingModel: "unknown",
      estimatedCostJson: JSON.stringify({
        free_quota_note: "Discovered via HF Hub metadata only. Verify size, hardware, license, and provider costs before use.",
      }),
      downloadsCount: raw.downloads ?? 0,
      likesCount: raw.likes ?? 0,
      upstreamUpdatedAt: raw.lastModified ?? null,
      benchmarkResultsJson: "{}",
      evaluationStatus: "discovered",
      requiresHumanReview: 1,
      isEnabled: 1,
      lastCheckedAt: now,
      createdAt: now,
    })
    .run();
  return { modelId, inserted: true };
}
