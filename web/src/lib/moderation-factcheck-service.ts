// ============================================================================
// JHQ ADMIN COMMAND CENTER — PR 7: MODERATION & HISTORICAL FACT CHECKING
// Unified moderation queue, user content error reports, moderator quality
// metrics, and historical sources ledger strictly separated from AI confidence.
//
// Security & governance invariants:
//   - Neither `moderator` nor `fact_checker` can publish content
//     (`content:publish` / `game_factory:publish` remain separate).
//   - AI confidence notes are informational ONLY and NEVER grant verification.
//   - Moderator performance highlights errors detected, revisions, and
//     post-publication corrections — NOT speed or approval rate alone.
// ============================================================================

import crypto from "crypto";
import { and, desc, eq, inArray, ne, sql } from "drizzle-orm";
import {
  analyticsEvents,
  audioAssets,
  contentReports,
  db,
  gameGenerationCandidates,
  historicalSources,
  moderationReviews,
  persons,
  visualAssets,
} from "@/db";
import { writeAuditLog } from "@/lib/admin-rbac";

export type ReportReason =
  | "factual_error"
  | "typo"
  | "translation"
  | "broken_media"
  | "inappropriate"
  | "duplicate"
  | "other";

export type ModerationDecision =
  | "approved"
  | "revision_requested"
  | "rejected"
  | "commented"
  | "error_flagged"
  | "post_pub_correction";

export type SourceType =
  | "archive"
  | "encyclopedia"
  | "primary_source"
  | "academic"
  | "museum"
  | "oral_history"
  | "web";

function nowIso(): string {
  return new Date().toISOString();
}

export async function submitContentReport(input: {
  entityType: string;
  entityId: string;
  reason: ReportReason;
  message: string;
  reporterUserId?: string | null;
}) {
  const entityType = input.entityType.trim().slice(0, 40);
  const entityId = input.entityId.trim().slice(0, 120);
  const message = input.message.trim().slice(0, 1000);
  if (!entityType || !entityId) throw new Error("ENTITY_REQUIRED");
  if (message.length < 5) throw new Error("MESSAGE_TOO_SHORT");

  const ts = nowIso();
  const id = `RPT-${crypto.randomUUID().slice(0, 12)}`;

  await db
    .insert(contentReports)
    .values({
      id,
      entityType,
      entityId,
      reason: input.reason,
      message,
      reporterUserId: input.reporterUserId ?? null,
      status: "open",
      createdAt: ts,
      updatedAt: ts,
    })
    .run();

  await db
    .insert(analyticsEvents)
    .values({
      id: crypto.randomUUID(),
      eventName: "content_reported",
      userId: input.reporterUserId ?? null,
      metadataJson: JSON.stringify({
        report_id: id,
        entity_type: entityType,
        entity_id: entityId,
        reason: input.reason,
      }),
      createdAt: ts,
    })
    .run();

  return { id, status: "open", createdAt: ts };
}

export async function listModerationQueue() {
  const overdueCutoff = new Date(Date.now() - 72 * 3600 * 1000).toISOString();

  const [
    openReports,
    overdueCountRow,
    pendingCandidates,
    draftPersons,
    pendingVisuals,
    pendingAudio,
    recentReviews,
    reviewDecisionRows,
    factBacklogRow,
  ] = await Promise.all([
    db
      .select()
      .from(contentReports)
      .where(inArray(contentReports.status, ["open", "triaged"]))
      .orderBy(desc(contentReports.createdAt))
      .limit(50)
      .all(),
    db
      .select({ c: sql<number>`COUNT(*)` })
      .from(contentReports)
      .where(
        and(
          inArray(contentReports.status, ["open", "triaged"]),
          sql`${contentReports.createdAt} < ${overdueCutoff}`
        )
      )
      .get(),
    db
      .select({
        candidateId: gameGenerationCandidates.candidateId,
        gameId: gameGenerationCandidates.gameId,
        version: gameGenerationCandidates.version,
        format: gameGenerationCandidates.format,
        title: gameGenerationCandidates.title,
        editorialStatus: gameGenerationCandidates.editorialStatus,
        qualityScore: gameGenerationCandidates.qualityScore,
        updatedAt: gameGenerationCandidates.updatedAt,
      })
      .from(gameGenerationCandidates)
      .where(
        inArray(gameGenerationCandidates.editorialStatus, [
          "generated",
          "validating",
          "needs_revision",
        ])
      )
      .orderBy(desc(gameGenerationCandidates.updatedAt))
      .limit(40)
      .all(),
    db
      .select({
        id: persons.id,
        fullName: persons.fullName,
        era: persons.era,
        verificationStatus: persons.verificationStatus,
        publicationStatus: persons.publicationStatus,
        updatedAt: persons.updatedAt,
      })
      .from(persons)
      .where(
        sql`${persons.publicationStatus} != 'published' OR ${persons.verificationStatus} != 'Подтверждено'`
      )
      .orderBy(desc(persons.updatedAt))
      .limit(40)
      .all(),
    db
      .select({
        assetId: visualAssets.assetId,
        title: visualAssets.title,
        moderationStatus: visualAssets.verificationStatus,
      })
      .from(visualAssets)
      .where(ne(visualAssets.verificationStatus, "Подтверждено"))
      .limit(20)
      .all(),
    db
      .select({
        assetId: audioAssets.assetId,
        title: audioAssets.title,
        licenseStatus: audioAssets.verificationStatus,
      })
      .from(audioAssets)
      .where(ne(audioAssets.verificationStatus, "verified"))
      .limit(20)
      .all(),
    db
      .select()
      .from(moderationReviews)
      .orderBy(desc(moderationReviews.createdAt))
      .limit(30)
      .all(),
    db
      .select({
        decision: moderationReviews.decision,
        cnt: sql<number>`COUNT(*)`,
      })
      .from(moderationReviews)
      .groupBy(moderationReviews.decision)
      .all(),
    db
      .select({ c: sql<number>`COUNT(*)` })
      .from(persons)
      .where(ne(persons.verificationStatus, "Подтверждено"))
      .get(),
  ]);

  const byDecision = new Map<string, number>();
  for (const r of reviewDecisionRows) {
    byDecision.set(r.decision, Number(r.cnt));
  }

  const publishedPersonsRow = await db
    .select({ c: sql<number>`COUNT(*)` })
    .from(persons)
    .where(eq(persons.publicationStatus, "published"))
    .get();

  return {
    counts: {
      openReports: openReports.length,
      overdueReports: Number(overdueCountRow?.c ?? 0),
      pendingCandidates: pendingCandidates.length,
      pendingPersons: draftPersons.length,
      pendingVisuals: pendingVisuals.length,
      pendingAudio: pendingAudio.length,
      factCheckBacklog: Number(factBacklogRow?.c ?? 0),
      rejectedReviews: byDecision.get("rejected") ?? 0,
      revisionsRequested: byDecision.get("revision_requested") ?? 0,
      approvedReviews: byDecision.get("approved") ?? 0,
      postPubCorrections: byDecision.get("post_pub_correction") ?? 0,
      publishedPersons: Number(publishedPersonsRow?.c ?? 0),
    },
    reports: openReports,
    candidates: pendingCandidates,
    persons: draftPersons,
    visuals: pendingVisuals,
    audio: pendingAudio,
    recentReviews,
    teamPerformance: await getModeratorPerformance(),
  };
}

export async function getModeratorPerformance() {
  const rows = await db
    .select({
      reviewerUserId: moderationReviews.reviewerUserId,
      reviewerName: moderationReviews.reviewerName,
      totalReviews: sql<number>`COUNT(*)`,
      avgDurationMs: sql<number | null>`AVG(${moderationReviews.reviewDurationMs})`,
      errorsDetected: sql<number>`COALESCE(SUM(${moderationReviews.errorsDetectedCount}), 0)`,
      revisionsRequested: sql<number>`SUM(CASE WHEN ${moderationReviews.decision} = 'revision_requested' THEN 1 ELSE 0 END)`,
      rejected: sql<number>`SUM(CASE WHEN ${moderationReviews.decision} = 'rejected' THEN 1 ELSE 0 END)`,
      approved: sql<number>`SUM(CASE WHEN ${moderationReviews.decision} = 'approved' THEN 1 ELSE 0 END)`,
      postPubCorrections: sql<number>`SUM(CASE WHEN ${moderationReviews.isPostPublication} = 1 OR ${moderationReviews.decision} = 'post_pub_correction' THEN 1 ELSE 0 END)`,
    })
    .from(moderationReviews)
    .groupBy(moderationReviews.reviewerUserId, moderationReviews.reviewerName)
    .orderBy(desc(sql`COUNT(*)`))
    .limit(50)
    .all();

  return {
    evaluationNote:
      "Review quality (errors detected, revisions catching issues, post-publication accuracy) matters more than speed or approval rate.",
    moderators: rows.map((r) => ({
      reviewerUserId: r.reviewerUserId,
      reviewerName: r.reviewerName,
      totalReviews: Number(r.totalReviews),
      avgReviewSeconds:
        r.avgDurationMs === null ? null : Math.round(Number(r.avgDurationMs) / 1000),
      errorsDetected: Number(r.errorsDetected),
      revisionsRequested: Number(r.revisionsRequested),
      rejected: Number(r.rejected),
      approved: Number(r.approved),
      postPubCorrections: Number(r.postPubCorrections),
    })),
  };
}

export async function submitModerationReview(input: {
  entityType: string;
  entityId: string;
  decision: ModerationDecision;
  comment?: string;
  reviewDurationMs?: number;
  errorsDetectedCount?: number;
  isPostPublication?: boolean;
  reviewerUserId: string;
  reviewerName: string;
}) {
  const comment = (input.comment ?? "").trim().slice(0, 1000);
  if (
    (input.decision === "rejected" || input.decision === "revision_requested") &&
    comment.length < 3
  ) {
    throw new Error("COMMENT_REQUIRED");
  }

  const ts = nowIso();
  const id = `REV-${crypto.randomUUID().slice(0, 12)}`;
  await db
    .insert(moderationReviews)
    .values({
      id,
      entityType: input.entityType.trim().slice(0, 40),
      entityId: input.entityId.trim().slice(0, 120),
      reviewerUserId: input.reviewerUserId,
      reviewerName: input.reviewerName,
      decision: input.decision,
      comment: comment || null,
      reviewDurationMs:
        typeof input.reviewDurationMs === "number" && input.reviewDurationMs >= 0
          ? Math.round(input.reviewDurationMs)
          : null,
      errorsDetectedCount: Math.max(0, Math.round(input.errorsDetectedCount ?? 0)),
      isPostPublication: input.isPostPublication || input.decision === "post_pub_correction" ? 1 : 0,
      createdAt: ts,
    })
    .run();

  // NOTE: Intentionally does NOT change publication_status! Publishing requires content:publish.
  await writeAuditLog({
    actor: input.reviewerName,
    actorUserId: input.reviewerUserId,
    action: `moderation_${input.decision}`,
    entityType: input.entityType,
    entityId: input.entityId,
    summary: `Moderation decision '${input.decision}' on ${input.entityType}:${input.entityId}`,
    metadata: {
      reviewId: id,
      errorsDetectedCount: input.errorsDetectedCount ?? 0,
      isPostPublication: Boolean(input.isPostPublication),
    },
  });

  return { id, decision: input.decision, createdAt: ts };
}

export async function resolveContentReport(input: {
  reportId: string;
  status: "triaged" | "resolved" | "dismissed";
  resolutionNote?: string;
  actorUserId: string;
  actorName: string;
}) {
  const existing = await db
    .select()
    .from(contentReports)
    .where(eq(contentReports.id, input.reportId))
    .get();
  if (!existing) throw new Error("REPORT_NOT_FOUND");

  const ts = nowIso();
  const note = (input.resolutionNote ?? "").trim().slice(0, 800) || null;
  await db
    .update(contentReports)
    .set({
      status: input.status,
      resolutionNote: note,
      resolvedByUserId: input.actorUserId,
      resolvedAt: input.status === "resolved" || input.status === "dismissed" ? ts : null,
      updatedAt: ts,
    })
    .where(eq(contentReports.id, input.reportId))
    .run();

  await writeAuditLog({
    actor: input.actorName,
    actorUserId: input.actorUserId,
    action: `content_report_${input.status}`,
    entityType: "content_report",
    entityId: input.reportId,
    summary: `Report ${input.reportId} (${existing.entityType}:${existing.entityId}) -> ${input.status}`,
    before: { status: existing.status },
    after: { status: input.status, resolutionNote: note },
  });

  return { id: input.reportId, status: input.status, updatedAt: ts };
}

export async function listFactCheckQueue() {
  const [unverifiedPersons, sources, statusCounts] = await Promise.all([
    db
      .select({
        id: persons.id,
        fullName: persons.fullName,
        era: persons.era,
        primaryCategory: persons.primaryCategory,
        verificationStatus: persons.verificationStatus,
        publicationStatus: persons.publicationStatus,
      })
      .from(persons)
      .where(ne(persons.verificationStatus, "Подтверждено"))
      .limit(50)
      .all(),
    db
      .select()
      .from(historicalSources)
      .orderBy(desc(historicalSources.updatedAt))
      .limit(80)
      .all(),
    db
      .select({
        status: historicalSources.verificationStatus,
        cnt: sql<number>`COUNT(*)`,
      })
      .from(historicalSources)
      .groupBy(historicalSources.verificationStatus)
      .all(),
  ]);

  const counts = {
    pendingSources: 0,
    verifiedSources: 0,
    disputedSources: 0,
    rejectedSources: 0,
    unverifiedPersons: unverifiedPersons.length,
    legacyStatusDrift: unverifiedPersons.filter((p) => p.verificationStatus === "verified").length,
  };
  for (const r of statusCounts) {
    if (r.status === "pending") counts.pendingSources = Number(r.cnt);
    if (r.status === "verified") counts.verifiedSources = Number(r.cnt);
    if (r.status === "disputed") counts.disputedSources = Number(r.cnt);
    if (r.status === "rejected") counts.rejectedSources = Number(r.cnt);
  }

  return { counts, unverifiedPersons, sources };
}

export async function addHistoricalSource(input: {
  entityType: string;
  entityId: string;
  sourceType: SourceType;
  citation: string;
  url?: string;
  aiConfidenceNote?: string;
  notes?: string;
  actorUserId: string;
  actorName: string;
}) {
  const citation = input.citation.trim().slice(0, 500);
  if (citation.length < 5) throw new Error("CITATION_TOO_SHORT");

  const safeUrl =
    input.url && /^https?:\/\//i.test(input.url.trim()) ? input.url.trim().slice(0, 400) : null;
  const ts = nowIso();
  const id = `HSRC-${crypto.randomUUID().slice(0, 12)}`;

  await db
    .insert(historicalSources)
    .values({
      id,
      entityType: input.entityType.trim().slice(0, 40),
      entityId: input.entityId.trim().slice(0, 120),
      sourceType: input.sourceType,
      citation,
      url: safeUrl,
      verificationStatus: "pending", // NEVER auto-verified on insert!
      aiConfidenceNote: input.aiConfidenceNote?.trim().slice(0, 300) || null,
      addedByUserId: input.actorUserId,
      notes: input.notes?.trim().slice(0, 500) || null,
      createdAt: ts,
      updatedAt: ts,
    })
    .run();

  await writeAuditLog({
    actor: input.actorName,
    actorUserId: input.actorUserId,
    action: "historical_source_added",
    entityType: input.entityType,
    entityId: input.entityId,
    summary: `Added pending historical source ${id} (${input.sourceType}) for ${input.entityType}:${input.entityId}`,
  });

  return { id, verificationStatus: "pending", createdAt: ts };
}

export async function verifyHistoricalSource(input: {
  sourceId: string;
  decision: "verified" | "disputed" | "rejected";
  notes?: string;
  promotePersonVerification?: boolean;
  actorUserId: string;
  actorName: string;
}) {
  const existing = await db
    .select()
    .from(historicalSources)
    .where(eq(historicalSources.id, input.sourceId))
    .get();
  if (!existing) throw new Error("SOURCE_NOT_FOUND");

  const ts = nowIso();
  await db
    .update(historicalSources)
    .set({
      verificationStatus: input.decision,
      verifiedByUserId: input.actorUserId,
      verifiedByName: input.actorName,
      verifiedAt: ts,
      notes: input.notes?.trim().slice(0, 500) || existing.notes,
      updatedAt: ts,
    })
    .where(eq(historicalSources.id, input.sourceId))
    .run();

  let personVerificationPromoted = false;
  if (
    input.decision === "verified" &&
    input.promotePersonVerification &&
    existing.entityType === "person"
  ) {
    // Only updates verificationStatus to canonical 'Подтверждено' — NEVER changes publicationStatus!
    await db
      .update(persons)
      .set({ verificationStatus: "Подтверждено", updatedAt: ts })
      .where(eq(persons.id, existing.entityId))
      .run();
    personVerificationPromoted = true;
  }

  await writeAuditLog({
    actor: input.actorName,
    actorUserId: input.actorUserId,
    action: `historical_source_${input.decision}`,
    entityType: existing.entityType,
    entityId: existing.entityId,
    summary: `Source ${input.sourceId} marked '${input.decision}' by fact-checker${personVerificationPromoted ? " (person verification -> Подтверждено; publication unchanged)" : ""}`,
    before: { verificationStatus: existing.verificationStatus },
    after: { verificationStatus: input.decision, personVerificationPromoted },
  });

  return {
    id: input.sourceId,
    verificationStatus: input.decision,
    personVerificationPromoted,
    verifiedAt: ts,
  };
}
