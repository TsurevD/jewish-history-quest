import { NextResponse } from "next/server";
import { z } from "zod";
import { and, eq, inArray } from "drizzle-orm";
import { db, persons, riddles, visualAssets } from "@/db";
import { requireAdminPermission, writeAuditLog } from "@/lib/admin-rbac";
import { invalidateCatalogCaches } from "@/lib/ttl-cache";

const statusSchema = z.object({
  entityType: z.enum(["person", "visual", "batch"]),
  entityId: z.string().min(3).max(40),
  publicationStatus: z.enum(["draft", "reviewed", "published", "archived"]),
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = statusSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid status payload" }, { status: 400 });
  }

  const { entityType, entityId, publicationStatus } = parsed.data;
  const requiredPerm =
    publicationStatus === "published" ? "content:publish" : "content:edit";

  const auth = await requireAdminPermission(request, requiredPerm, {
    requireSameOrigin: true,
    auditAction:
      publicationStatus === "published" ? "content_publish_denied" : "content_edit_denied",
    auditEntityType: entityType,
    auditEntityId: entityId,
    errorMessage:
      publicationStatus === "published"
        ? "Публикация контента доступна только контент-администратору или администратору"
        : "Недостаточно прав для изменения статуса контента",
  });
  if (!auth.ok) return auth.response;

  const now = new Date().toISOString();
  const actorEmail = auth.identity.user.email;
  const actorUserId = auth.identity.user.id;

  if (entityType === "batch") {
    if (!/^batch_\d{2}$/.test(entityId)) {
      return NextResponse.json({ error: "Некорректный ID партии" }, { status: 400 });
    }
    const batchPersons = await db
      .select({
        id: persons.id,
        verificationStatus: persons.verificationStatus,
        publicationStatus: persons.publicationStatus,
      })
      .from(persons)
      .where(eq(persons.batchId, entityId))
      .all();

    if (batchPersons.length === 0) {
      return NextResponse.json({ error: "Партия не найдена" }, { status: 404 });
    }

    const eligibleIds =
      publicationStatus === "published"
        ? batchPersons
            .filter((p) => p.verificationStatus === "Подтверждено")
            .map((p) => p.id)
        : batchPersons.map((p) => p.id);

    if (eligibleIds.length === 0) {
      return NextResponse.json(
        { error: "В партии нет подтверждённых записей для публикации" },
        { status: 409 }
      );
    }

    if (publicationStatus === "published") {
      await db
        .update(persons)
        .set({
          publicationStatus: "published",
          reviewedBy: actorEmail,
          publishedAt: now,
          updatedAt: now,
        })
        .where(
          and(
            eq(persons.batchId, entityId),
            eq(persons.verificationStatus, "Подтверждено")
          )
        )
        .run();
    } else {
      await db
        .update(persons)
        .set({
          publicationStatus,
          reviewedBy: actorEmail,
          updatedAt: now,
        })
        .where(eq(persons.batchId, entityId))
        .run();
    }

    await db
      .update(riddles)
      .set({ publicationStatus })
      .where(inArray(riddles.personId, eligibleIds))
      .run();

    await writeAuditLog({
      actor: actorEmail,
      actorUserId,
      action: publicationStatus === "published" ? "publish" : "status_change",
      entityType: "batch",
      entityId,
      summary: `Batch ${entityId} (${eligibleIds.length} persons + linked riddles) set to ${publicationStatus} by ${actorEmail}`,
      before: {
        total: batchPersons.length,
        statuses: batchPersons.reduce<Record<string, number>>((acc, p) => {
          acc[p.publicationStatus] = (acc[p.publicationStatus] ?? 0) + 1;
          return acc;
        }, {}),
      },
      after: { publicationStatus, updatedCount: eligibleIds.length },
      createdAt: now,
    });

    invalidateCatalogCaches();

    return NextResponse.json({
      ok: true,
      entityId,
      publicationStatus,
      updatedCount: eligibleIds.length,
    });
  }

  let beforeState: Record<string, unknown> = {};
  if (entityType === "person") {
    const existing = await db.select().from(persons).where(eq(persons.id, entityId)).get();
    if (!existing) {
      return NextResponse.json({ error: "Запись не найдена" }, { status: 404 });
    }
    if (
      publicationStatus === "published" &&
      existing.verificationStatus !== "Подтверждено"
    ) {
      return NextResponse.json(
        { error: "Нельзя опубликовать запись без статуса «Подтверждено»" },
        { status: 409 }
      );
    }

    beforeState = {
      publicationStatus: existing.publicationStatus,
      verificationStatus: existing.verificationStatus,
      reviewedBy: existing.reviewedBy,
    };

    await db
      .update(persons)
      .set({
        publicationStatus,
        reviewedBy: actorEmail,
        publishedAt: publicationStatus === "published" ? now : existing.publishedAt,
        updatedAt: now,
      })
      .where(eq(persons.id, entityId))
      .run();

    await db
      .update(riddles)
      .set({ publicationStatus })
      .where(eq(riddles.personId, entityId))
      .run();
  } else {
    const existing = await db
      .select()
      .from(visualAssets)
      .where(eq(visualAssets.assetId, entityId))
      .get();
    if (!existing) {
      return NextResponse.json({ error: "Ассет не найден" }, { status: 404 });
    }
    if (publicationStatus === "published" && existing.readinessStatus !== "ready") {
      return NextResponse.json(
        { error: "Нельзя опубликовать визуальный ассет со статусом не ready" },
        { status: 409 }
      );
    }

    beforeState = {
      publicationStatus: existing.publicationStatus,
      readinessStatus: existing.readinessStatus,
      verificationStatus: existing.verificationStatus,
    };

    await db
      .update(visualAssets)
      .set({ publicationStatus })
      .where(eq(visualAssets.assetId, entityId))
      .run();
  }

  await writeAuditLog({
    actor: actorEmail,
    actorUserId,
    action: publicationStatus === "published" ? "publish" : "status_change",
    entityType,
    entityId,
    summary: `Status set to ${publicationStatus} by ${actorEmail}`,
    before: beforeState,
    after: { publicationStatus, reviewedBy: actorEmail },
    createdAt: now,
  });

  invalidateCatalogCaches();

  return NextResponse.json({ ok: true, entityId, publicationStatus });
}
