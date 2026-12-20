// ============================================================================
// JHQ ADMIN COMMAND CENTER — PR 8C: SUBSCRIPTION MANAGEMENT & CAMPAIGN DRAFTS
// Connects My Daily Quest subscriptions (`user_preferences`), Personal Game
// Director packages (`daily_quest_packages`), PR 5 content capacity,
// exclusions (`daily_challenge_exclusions`), and consent-safe notification
// drafts (`notification_drafts`). ZERO automatic message sending!
// ============================================================================

import crypto from "crypto";
import { desc, eq, sql } from "drizzle-orm";
import {
  dailyChallengeExclusions,
  dailyQuestPackages,
  db,
  notificationDrafts,
  userPreferences,
  users,
} from "@/db";
import { getContentIntelligenceOverview } from "@/lib/content-intelligence-service";
import { writeAuditLog } from "@/lib/admin-rbac";

function parseJsonArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const p = JSON.parse(raw);
    return Array.isArray(p) ? p.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function inc(map: Map<string, number>, key: string) {
  map.set(key, (map.get(key) ?? 0) + 1);
}

function toSortedArray(map: Map<string, number>) {
  return Array.from(map.entries())
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count);
}

export async function getDailyChallengeAdminOverview() {
  const [prefRows, pkgRows, exclRows, content] = await Promise.all([
    db
      .select({
        userId: userPreferences.userId,
        displayName: users.displayName,
        username: users.username,
        status: users.status,
        lastActiveAt: users.lastActiveAt,
        preferredFormatsJson: userPreferences.preferredFormatsJson,
        preferredEpochsJson: userPreferences.preferredEpochsJson,
        preferredCategoriesJson: userPreferences.preferredCategoriesJson,
        dailyTaskVolume: userPreferences.dailyTaskVolume,
        difficultyPreference: userPreferences.difficultyPreference,
        preferredLanguage: userPreferences.preferredLanguage,
        frequency: userPreferences.frequency,
        repeatMode: userPreferences.repeatMode,
        notificationChannelsJson: userPreferences.notificationChannelsJson,
        subscriptionStatus: userPreferences.subscriptionStatus,
        updatedAt: userPreferences.updatedAt,
      })
      .from(userPreferences)
      .innerJoin(users, eq(userPreferences.userId, users.id))
      .orderBy(desc(userPreferences.updatedAt))
      .limit(200)
      .all(),
    db
      .select({
        status: dailyQuestPackages.status,
        dayUtc: dailyQuestPackages.dayUtc,
        totalTasks: dailyQuestPackages.totalTasks,
        completedCount: dailyQuestPackages.completedCount,
        correctCount: dailyQuestPackages.correctCount,
        shortfallCount: dailyQuestPackages.shortfallCount,
      })
      .from(dailyQuestPackages)
      .orderBy(desc(dailyQuestPackages.createdAt))
      .limit(500)
      .all(),
    db
      .select()
      .from(dailyChallengeExclusions)
      .where(eq(dailyChallengeExclusions.isActive, 1))
      .orderBy(desc(dailyChallengeExclusions.createdAt))
      .limit(100)
      .all(),
    getContentIntelligenceOverview(),
  ]);

  const statusCounts = { active: 0, paused: 0, cancelled: 0, not_configured: 0 };
  const formatDist = new Map<string, number>();
  const epochDist = new Map<string, number>();
  const diffDist = new Map<string, number>();
  const volumeDist = new Map<string, number>();
  let totalDailyDemandTasks = 0;

  for (const r of prefRows) {
    if (r.subscriptionStatus === "active") statusCounts.active++;
    else if (r.subscriptionStatus === "paused") statusCounts.paused++;
    else if (r.subscriptionStatus === "cancelled") statusCounts.cancelled++;
    else statusCounts.not_configured++;

    if (r.subscriptionStatus === "active") {
      totalDailyDemandTasks += r.dailyTaskVolume;
    }
    for (const f of parseJsonArray(r.preferredFormatsJson)) inc(formatDist, f);
    for (const e of parseJsonArray(r.preferredEpochsJson)) inc(epochDist, e);
    inc(diffDist, r.difficultyPreference === null ? "adaptive" : `D${r.difficultyPreference}`);
    inc(volumeDist, `${r.dailyTaskVolume}/day`);
  }

  const totalPackages = pkgRows.length;
  const pkgOpened = pkgRows.filter(
    (p) => p.status === "opened" || p.status === "in_progress" || p.status === "completed"
  ).length;
  const pkgCompleted = pkgRows.filter((p) => p.status === "completed").length;
  const pkgsWithShortfall = pkgRows.filter((p) => p.shortfallCount > 0).length;
  const totalAnswered = pkgRows.reduce((s, p) => s + p.completedCount, 0);
  const totalCorrect = pkgRows.reduce((s, p) => s + p.correctCount, 0);

  const avgDemandPerActive =
    statusCounts.active > 0 ? totalDailyDemandTasks / statusCounts.active : 10;
  const availableUniqueVerified = content.capacity.overall.availableUnique;
  const daysAtAvgDemand =
    avgDemandPerActive > 0 ? Math.floor(availableUniqueVerified / avgDemandPerActive) : 0;

  const totalUsersRow = await db.select({ c: sql<number>`COUNT(*)` }).from(users).get();
  const totalUsers = Number(totalUsersRow?.c ?? 0);

  return {
    subscriptions: {
      counts: statusCounts,
      totalConfigured: prefRows.length,
      adoptionPct: totalUsers > 0 ? Math.round((statusCounts.active / totalUsers) * 100) : 0,
      totalDailyDemandTasks,
      avgDemandPerActive: Math.round(avgDemandPerActive * 10) / 10,
    },
    packages: {
      totalPackages,
      openedPackages: pkgOpened,
      completedPackages: pkgCompleted,
      completionRatePct:
        totalPackages > 0 ? Math.round((pkgCompleted / totalPackages) * 100) : null,
      accuracyPct:
        totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : null,
      pkgsWithShortfall,
    },
    capacityVsDemand: {
      availableUniqueVerified,
      daysAtAvgDemand,
      daysAt5: content.capacity.overall.daysAt5,
      daysAt10: content.capacity.overall.daysAt10,
      daysAt15: content.capacity.overall.daysAt15,
      daysAt20: content.capacity.overall.daysAt20,
      legacyDriftExcluded: content.inventory.verifiedPersonsLegacyMismatch,
      warning:
        daysAtAvgDemand < 30
          ? "Less than 30 days of unique verified content at average active subscriber demand."
          : null,
    },
    distributions: {
      formats: toSortedArray(formatDist),
      epochs: toSortedArray(epochDist),
      difficulty: toSortedArray(diffDist),
      volume: toSortedArray(volumeDist),
    },
    subscribers: prefRows.map((r) => ({
      userId: r.userId,
      label: r.displayName || r.username, // Minimal PII — no raw email!
      accountStatus: r.status,
      subscriptionStatus: r.subscriptionStatus,
      dailyTaskVolume: r.dailyTaskVolume,
      difficultyPreference: r.difficultyPreference,
      preferredLanguage: r.preferredLanguage,
      frequency: r.frequency,
      repeatMode: r.repeatMode,
      formats: parseJsonArray(r.preferredFormatsJson),
      epochs: parseJsonArray(r.preferredEpochsJson),
      channels: parseJsonArray(r.notificationChannelsJson),
      lastActiveAt: r.lastActiveAt,
      updatedAt: r.updatedAt,
    })),
    exclusions: exclRows,
  };
}

export async function estimateConsentAudience(filters: {
  channel: string;
  targetFormat?: string | null;
  targetLanguage?: string | null;
}) {
  const rows = await db
    .select({
      notificationChannelsJson: userPreferences.notificationChannelsJson,
      preferredFormatsJson: userPreferences.preferredFormatsJson,
      preferredLanguage: userPreferences.preferredLanguage,
      subscriptionStatus: userPreferences.subscriptionStatus,
    })
    .from(userPreferences)
    .limit(5000)
    .all();

  let matched = 0;
  for (const r of rows) {
    if (r.subscriptionStatus === "cancelled") continue;
    const channels = parseJsonArray(r.notificationChannelsJson);
    if (!channels.includes(filters.channel)) continue;
    if (filters.targetLanguage && r.preferredLanguage !== filters.targetLanguage) continue;
    if (filters.targetFormat) {
      const fmts = parseJsonArray(r.preferredFormatsJson);
      if (!fmts.includes(filters.targetFormat)) continue;
    }
    matched++;
  }
  return matched;
}

export async function listNotificationDrafts() {
  const drafts = await db
    .select()
    .from(notificationDrafts)
    .orderBy(desc(notificationDrafts.updatedAt))
    .limit(100)
    .all();
  return {
    autoSendPolicy: "DISABLED — Drafts never send automatically without explicit provider setup & approval.",
    drafts,
  };
}

export async function createNotificationDraft(input: {
  title: string;
  body: string;
  campaignType: string;
  channel: string;
  targetSegment?: string;
  targetFormat?: string;
  targetLanguage?: string;
  targetKnowledgeLevel?: string;
  targetInterest?: string;
  actorUserId: string;
  actorName: string;
}) {
  const title = input.title.trim().slice(0, 140);
  const body = input.body.trim().slice(0, 1500);
  if (title.length < 3 || body.length < 10) {
    throw new Error("DRAFT_TITLE_OR_BODY_TOO_SHORT");
  }

  const estimatedAudienceCount = await estimateConsentAudience({
    channel: input.channel,
    targetFormat: input.targetFormat ?? null,
    targetLanguage: input.targetLanguage ?? null,
  });

  const ts = new Date().toISOString();
  const id = `CMP-${crypto.randomUUID().slice(0, 12)}`;

  await db
    .insert(notificationDrafts)
    .values({
      id,
      title,
      body,
      campaignType: input.campaignType,
      channel: input.channel,
      targetSegment: input.targetSegment?.trim() || null,
      targetFormat: input.targetFormat?.trim() || null,
      targetLanguage: input.targetLanguage?.trim() || null,
      targetKnowledgeLevel: input.targetKnowledgeLevel?.trim() || null,
      targetInterest: input.targetInterest?.trim() || null,
      estimatedAudienceCount,
      status: "draft",
      respectsConsent: 1,
      autoSendEnabled: 0, // Permanent safety invariant in this build
      createdByUserId: input.actorUserId,
      createdAt: ts,
      updatedAt: ts,
    })
    .run();

  await writeAuditLog({
    actor: input.actorName,
    actorUserId: input.actorUserId,
    action: "notification_draft_created",
    entityType: "notification_draft",
    entityId: id,
    summary: `Created draft campaign '${title}' (${input.channel}, est. consented audience=${estimatedAudienceCount}, autoSend=false)`,
  });

  return {
    id,
    status: "draft",
    estimatedAudienceCount,
    autoSendEnabled: false,
  };
}

export async function updateNotificationDraftStatus(input: {
  id: string;
  status: "draft" | "awaiting_approval" | "approved_manual_only" | "cancelled";
  actorUserId: string;
  actorName: string;
}) {
  const existing = await db
    .select()
    .from(notificationDrafts)
    .where(eq(notificationDrafts.id, input.id))
    .get();
  if (!existing) throw new Error("DRAFT_NOT_FOUND");

  const ts = new Date().toISOString();
  await db
    .update(notificationDrafts)
    .set({ status: input.status, autoSendEnabled: 0, updatedAt: ts })
    .where(eq(notificationDrafts.id, input.id))
    .run();

  await writeAuditLog({
    actor: input.actorName,
    actorUserId: input.actorUserId,
    action: `notification_draft_${input.status}`,
    entityType: "notification_draft",
    entityId: input.id,
    summary: `Notification draft ${input.id} -> ${input.status} (autoSend remains 0)`,
  });

  return { id: input.id, status: input.status, autoSendEnabled: false };
}
