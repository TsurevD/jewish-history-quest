// ============================================================================
// JHQ ADMIN COMMAND CENTER — PR 9: REPORTS, EXPORTS & SYSTEM HEALTH
// Formula-injection-safe CSV / Excel-BOM exports, saved report configs,
// and secret-free operational monitoring.
// ============================================================================

import crypto from "crypto";
import { desc, eq, sql } from "drizzle-orm";
import {
  aiJobs,
  aiUsageLogs,
  dailyQuestDeliveryLogs,
  dailyQuestPackages,
  db,
  gameGenerationRuns,
  gameValidationResults,
  savedReportConfigs,
  systemHealthEvents,
  userPreferences,
  users,
  gameSessions,
} from "@/db";
import { getContentIntelligenceOverview } from "@/lib/content-intelligence-service";
import { getGameAnalyticsOverview } from "@/lib/game-analytics-service";
import { getIntelligenceOverview } from "@/lib/users-intelligence-service";
import { listModerationQueue } from "@/lib/moderation-factcheck-service";

export const REPORT_TYPES = [
  "users",
  "games",
  "content",
  "moderation",
  "learning",
  "retention",
  "epochs",
] as const;

export type ReportType = (typeof REPORT_TYPES)[number];
export type ExportFormat = "csv" | "excel_csv";

/**
 * Prevents CSV/Excel formula injection (OWASP CWE-1236) and escapes quotes.
 */
export function escapeCsvCell(raw: unknown): string {
  let str = raw === null || raw === undefined ? "" : String(raw);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function rowsToCsv(
  headers: string[],
  rows: unknown[][],
  options?: { excelBom?: boolean }
): string {
  const lines = [headers.map(escapeCsvCell).join(",")];
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(","));
  }
  const body = lines.join("\r\n");
  return options?.excelBom ? `\uFEFF${body}` : body;
}

export function sanitizeHealthSummary(input: string): string {
  return input
    .replace(/(bearer\s+)[A-Za-z0-9._\-]+/gi, "$1[REDACTED]")
    .replace(
      /((?:api[_-]?key|token|secret|password|authorization)\s*[:=]\s*)[^\s,;]+/gi,
      "$1[REDACTED]"
    )
    .replace(/hf_[A-Za-z0-9]{10,}/g, "[REDACTED_HF_TOKEN]")
    .replace(/sk-[A-Za-z0-9]{10,}/g, "[REDACTED_KEY]")
    .slice(0, 500);
}

export async function generateReportExport(
  reportType: ReportType,
  exportFormat: ExportFormat
): Promise<{ filename: string; contentType: string; body: string; rowCount: number }> {
  const excelBom = exportFormat === "excel_csv";
  const stamp = new Date().toISOString().slice(0, 10);
  let headers: string[] = [];
  let rows: unknown[][] = [];

  if (reportType === "users") {
    const userRows = await db
      .select({
        id: users.id,
        displayName: users.displayName,
        role: users.role,
        status: users.status,
        preferredLocale: users.preferredLocale,
        createdAt: users.createdAt,
        lastActiveAt: users.lastActiveAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt))
      .limit(1000)
      .all();
    const sessionCounts = await db
      .select({
        userId: gameSessions.userId,
        cnt: sql<number>`COUNT(*)`,
      })
      .from(gameSessions)
      .groupBy(gameSessions.userId)
      .all();
    const byUser = new Map(sessionCounts.map((s) => [s.userId ?? "", Number(s.cnt)]));
    headers = ["user_id", "display_name", "role", "status", "locale", "created_at", "last_active_at", "sessions"];
    rows = userRows.map((u) => [
      u.id,
      u.displayName,
      u.role,
      u.status,
      u.preferredLocale,
      u.createdAt,
      u.lastActiveAt ?? "",
      byUser.get(u.id) ?? 0,
    ]);
  } else if (reportType === "games") {
    const data = await getGameAnalyticsOverview();
    headers = ["format", "source", "games_played", "completed", "completion_pct", "accuracy_pct", "abandonment_pct", "avg_duration_sec"];
    rows = data.formats.map((f) => [
      f.format,
      f.source,
      f.gamesPlayed,
      f.completedGames,
      f.completionRatePct ?? "",
      f.accuracyPct ?? "",
      f.abandonmentRatePct ?? "",
      f.avgDurationSec ?? "",
    ]);
  } else if (reportType === "content") {
    const data = await getContentIntelligenceOverview();
    const inv = data.inventory;
    headers = ["metric", "value"];
    rows = [
      ["total_persons", inv.totalPersons],
      ["published_persons", inv.publishedPersons],
      ["verified_canonical", inv.verifiedPersonsCanonical],
      ["verified_legacy_drift", inv.verifiedPersonsLegacyMismatch],
      ["unverified_persons", inv.unverifiedPersons],
      ["total_riddles", inv.totalRiddles],
      ["unique_questions", inv.uniqueQuestions],
      ["duplicate_questions", inv.duplicateQuestions],
      ["published_questions", inv.publishedQuestions],
      ["verified_published_questions", inv.verifiedPublishedQuestions],
      ["pending_moderation", inv.pendingModeration],
      ["capacity_days_5_per_day", data.capacity.overall.daysAt5],
      ["capacity_days_10_per_day", data.capacity.overall.daysAt10],
      ["capacity_days_15_per_day", data.capacity.overall.daysAt15],
      ["capacity_days_20_per_day", data.capacity.overall.daysAt20],
    ];
  } else if (reportType === "moderation") {
    const data = await listModerationQueue();
    headers = ["reviewer", "total_reviews", "avg_review_sec", "errors_detected", "revisions_requested", "rejected", "post_pub_corrections", "approved"];
    rows = data.teamPerformance.moderators.map((m) => [
      m.reviewerName,
      m.totalReviews,
      m.avgReviewSeconds ?? "",
      m.errorsDetected,
      m.revisionsRequested,
      m.rejected,
      m.postPubCorrections,
      m.approved,
    ]);
  } else if (reportType === "learning") {
    const data = await getIntelligenceOverview();
    headers = ["category", "available_persons", "answers_total", "correct", "accuracy_pct"];
    rows = data.topicIntelligence.map((c) => [
      c.category,
      c.availablePersons,
      c.answered,
      c.correct,
      c.accuracyPct ?? "",
    ]);
  } else if (reportType === "retention") {
    const data = await getIntelligenceOverview();
    headers = ["cohort_week", "cohort_size", "d1_classic_pct", "d1_rolling_pct", "d7_classic_pct", "d7_rolling_pct", "d14_classic_pct", "d14_rolling_pct", "d30_classic_pct", "d30_rolling_pct"];
    rows = data.retention.weeklyCohorts.map((w) => [
      w.cohortWeekStart,
      w.cohortSize,
      w.horizons.d1.classicExactPct ?? "",
      w.horizons.d1.rollingReturnPct ?? "",
      w.horizons.d7.classicExactPct ?? "",
      w.horizons.d7.rollingReturnPct ?? "",
      w.horizons.d14.classicExactPct ?? "",
      w.horizons.d14.rollingReturnPct ?? "",
      w.horizons.d30.classicExactPct ?? "",
      w.horizons.d30.rollingReturnPct ?? "",
    ]);
  } else {
    const data = await getContentIntelligenceOverview();
    headers = ["epoch", "available_unique", "days_at_5", "days_at_10", "days_at_15", "days_at_20"];
    rows = data.capacity.byEpoch.map((e) => [
      e.era,
      e.availableUnique,
      e.daysAt5,
      e.daysAt10,
      e.daysAt15,
      e.daysAt20,
    ]);
  }

  return {
    filename: `jhq-${reportType}-${stamp}.csv`,
    contentType: "text/csv; charset=utf-8",
    body: rowsToCsv(headers, rows, { excelBom }),
    rowCount: rows.length,
  };
}

export async function listSavedReportConfigs() {
  return db
    .select()
    .from(savedReportConfigs)
    .orderBy(desc(savedReportConfigs.updatedAt))
    .limit(50)
    .all();
}

export async function saveReportConfig(input: {
  name: string;
  reportType: ReportType;
  exportFormat: ExportFormat;
  filters?: Record<string, unknown>;
  actorUserId: string;
}) {
  const ts = new Date().toISOString();
  const id = `RCFG-${crypto.randomUUID().slice(0, 12)}`;
  await db
    .insert(savedReportConfigs)
    .values({
      id,
      name: input.name.trim().slice(0, 100) || `Report ${input.reportType}`,
      reportType: input.reportType,
      exportFormat: input.exportFormat,
      filtersJson: JSON.stringify(input.filters ?? {}),
      createdByUserId: input.actorUserId,
      createdAt: ts,
      updatedAt: ts,
    })
    .run();
  return { id, name: input.name, reportType: input.reportType, exportFormat: input.exportFormat };
}

export async function deleteReportConfig(id: string) {
  await db.delete(savedReportConfigs).where(eq(savedReportConfigs.id, id)).run();
}

export async function recordSystemHealthEvent(input: {
  component: string;
  severity: "info" | "warning" | "error" | "critical";
  code: string;
  summary: string;
}) {
  const ts = new Date().toISOString();
  const id = `SHE-${crypto.randomUUID().slice(0, 12)}`;
  const sanitized = sanitizeHealthSummary(input.summary);
  await db
    .insert(systemHealthEvents)
    .values({
      id,
      component: input.component.slice(0, 40),
      severity: input.severity,
      code: input.code.slice(0, 60),
      summary: sanitized,
      createdAt: ts,
    })
    .run();
  return { id, summary: sanitized };
}

const EXPECTED_TABLES = [
  "persons",
  "riddles",
  "quests",
  "quiz_night_packs",
  "visual_assets",
  "users",
  "auth_sessions",
  "game_sessions",
  "game_answers",
  "rubric_attempts",
  "analytics_events",
  "content_audit_logs",
  "ai_models",
  "ai_jobs",
  "ai_usage_logs",
  "audio_assets",
  "game_generation_runs",
  "game_generation_candidates",
  "game_validation_results",
  "game_publications",
  "admin_roles",
  "admin_permissions",
  "admin_role_permissions",
  "admin_user_roles",
  "analytics_daily_rollups",
  "analytics_daily_activity",
  "user_preferences",
  "content_reports",
  "moderation_reviews",
  "historical_sources",
  "daily_quest_packages",
  "daily_quest_answers",
  "daily_quest_delivery_logs",
  "daily_challenge_exclusions",
  "notification_drafts",
  "saved_report_configs",
  "system_health_events",
  "app_settings",
  "monthly_wheel_attempts",
  "user_entitlements",
] as const;

export async function getSystemHealthOverview() {
  const pingStart = Date.now();
  let dbHealthy = true;
  let dbPingMs = 0;
  try {
    await db.get(sql`SELECT 1 AS ok`);
    dbPingMs = Date.now() - pingStart;
  } catch {
    dbHealthy = false;
  }

  let presentTables = new Set<string>();
  if (dbHealthy) {
    try {
      const tblRows = await db.all<{ name: string }>(
        sql`SELECT name FROM sqlite_master WHERE type = 'table'`
      );
      presentTables = new Set(tblRows.map((r) => r.name));
    } catch {
      presentTables = new Set();
    }
  }

  async function safeCount(run: () => Promise<{ c: number } | undefined>): Promise<number> {
    try {
      const r = await run();
      return Number(r?.c ?? 0);
    } catch {
      return 0;
    }
  }

  const missingTables = EXPECTED_TABLES.filter((t) => !presentTables.has(t));
  const today = new Date().toISOString().slice(0, 10);

  const [
    aiJobsFailed,
    aiUsageErrors,
    gameFactoryRunsFailed,
    validationFailures,
    activeSubscribers,
    todayPackagesGenerated,
    todayPackagesWithShortfall,
    notificationDeliveryFailures,
    recentEvents,
  ] = dbHealthy
    ? await Promise.all([
        safeCount(async () =>
          db
            .select({ c: sql<number>`COUNT(*)` })
            .from(aiJobs)
            .where(eq(aiJobs.status, "failed"))
            .get()
        ),
        safeCount(async () =>
          db
            .select({ c: sql<number>`COUNT(*)` })
            .from(aiUsageLogs)
            .where(eq(aiUsageLogs.status, "error"))
            .get()
        ),
        safeCount(async () =>
          db
            .select({ c: sql<number>`COUNT(*)` })
            .from(gameGenerationRuns)
            .where(eq(gameGenerationRuns.status, "failed"))
            .get()
        ),
        safeCount(async () =>
          db
            .select({ c: sql<number>`COUNT(*)` })
            .from(gameValidationResults)
            .where(eq(gameValidationResults.status, "failed"))
            .get()
        ),
        safeCount(async () =>
          db
            .select({ c: sql<number>`COUNT(*)` })
            .from(userPreferences)
            .where(eq(userPreferences.subscriptionStatus, "active"))
            .get()
        ),
        safeCount(async () =>
          db
            .select({ c: sql<number>`COUNT(*)` })
            .from(dailyQuestPackages)
            .where(eq(dailyQuestPackages.dayUtc, today))
            .get()
        ),
        safeCount(async () =>
          db
            .select({ c: sql<number>`COUNT(*)` })
            .from(dailyQuestPackages)
            .where(sql`${dailyQuestPackages.dayUtc} = ${today} AND ${dailyQuestPackages.shortfallCount} > 0`)
            .get()
        ),
        safeCount(async () =>
          db
            .select({ c: sql<number>`COUNT(*)` })
            .from(dailyQuestDeliveryLogs)
            .where(eq(dailyQuestDeliveryLogs.status, "failed"))
            .get()
        ),
        (async () => {
          try {
            return await db
              .select()
              .from(systemHealthEvents)
              .orderBy(desc(systemHealthEvents.createdAt))
              .limit(30)
              .all();
          } catch {
            return [];
          }
        })(),
      ])
    : [0, 0, 0, 0, 0, 0, 0, 0, []];

  // Zero secret values exposed — only boolean readiness flags!
  const envReadiness = {
    adminPasswordConfigured:
      typeof process.env.JHQ_ADMIN_PASSWORD === "string" &&
      process.env.JHQ_ADMIN_PASSWORD.trim().length >= 12,
    paidAiEnabled: process.env.AI_ALLOW_PAID_INFERENCE === "1",
    gameFactoryServerFlagsAny: Object.entries(process.env).some(
      ([k, v]) => k.startsWith("GF_SERVER_MODE_") && (v === "1" || v === "true")
    ),
  };

  return {
    checkedAt: new Date().toISOString(),
    db: {
      healthy: dbHealthy,
      pingMs: dbPingMs,
      expectedTables: EXPECTED_TABLES.length,
      presentTables: EXPECTED_TABLES.length - missingTables.length,
      missingTables,
    },
    failures: {
      aiJobsFailed,
      aiUsageErrors,
      gameFactoryRunsFailed,
      validationFailures,
      notificationDeliveryFailures,
    },
    dailyQuest: {
      activeSubscribers,
      todayPackagesGenerated,
      todayPackagesWithShortfall,
      externalAutoSendEnabled: false,
    },
    envReadiness,
    recentEvents: recentEvents.map((ev) => ({
      id: ev.id,
      component: ev.component,
      severity: ev.severity,
      code: ev.code,
      summary: sanitizeHealthSummary(ev.summary),
      createdAt: ev.createdAt,
    })),
  };
}
