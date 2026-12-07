import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { and, eq, inArray } from "drizzle-orm";
import { contentAuditLogs, db, getSqlite, persons, riddles, visualAssets } from "@/db";
import { getRequestIdentity } from "@/lib/identity";

const statusSchema = z.object({
  entityType: z.enum(["person", "visual", "batch"]),
  entityId: z.string().min(3).max(40),
  publicationStatus: z.enum(["draft", "reviewed", "published", "archived"]),
});

export async function POST(request: Request) {
  const identity = await getRequestIdentity();
  if (!identity.user || !["admin", "editor"].includes(identity.user.role)) {
    return NextResponse.json({ error: "Требуются права администратора" }, { status: 403 });
  }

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

  const now = new Date().toISOString();
  const { entityType, entityId, publicationStatus } = parsed.data;
  const actorEmail = identity.user.email;

  if (entityType === "batch") {
    if (!/^batch_\d{2}$/.test(entityId)) {
      return NextResponse.json({ error: "Некорректный ID партии" }, { status: 400 });
    }
    const batchPersons = db
      .select({ id: persons.id, verificationStatus: persons.verificationStatus })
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

    const sqlite = getSqlite();
    sqlite.transaction(() => {
      if (publicationStatus === "published") {
        db.update(persons)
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
        db.update(persons)
          .set({
            publicationStatus,
            reviewedBy: actorEmail,
            updatedAt: now,
          })
          .where(eq(persons.batchId, entityId))
          .run();
      }

      db.update(riddles)
        .set({ publicationStatus })
        .where(inArray(riddles.personId, eligibleIds))
        .run();

      db.insert(contentAuditLogs)
        .values({
          id: crypto.randomUUID(),
          actor: actorEmail,
          action: publicationStatus === "published" ? "publish" : "status_change",
          entityType: "batch",
          entityId,
          summary: `Batch ${entityId} (${eligibleIds.length} persons + linked riddles) set to ${publicationStatus} by ${actorEmail}`,
          createdAt: now,
        })
        .run();
    })();

    return NextResponse.json({
      ok: true,
      entityId,
      publicationStatus,
      updatedCount: eligibleIds.length,
    });
  }

  if (entityType === "person") {
    const existing = db.select().from(persons).where(eq(persons.id, entityId)).get();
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

    const sqlite = getSqlite();
    sqlite.transaction(() => {
      db.update(persons)
        .set({
          publicationStatus,
          reviewedBy: actorEmail,
          publishedAt: publicationStatus === "published" ? now : existing.publishedAt,
          updatedAt: now,
        })
        .where(eq(persons.id, entityId))
        .run();

      // Keep person's riddles synchronized with person's publicationStatus
      db.update(riddles)
        .set({ publicationStatus })
        .where(eq(riddles.personId, entityId))
        .run();
    })();
  } else {
    const existing = db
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
    db.update(visualAssets)
      .set({ publicationStatus })
      .where(eq(visualAssets.assetId, entityId))
      .run();
  }

  db.insert(contentAuditLogs)
    .values({
      id: crypto.randomUUID(),
      actor: actorEmail,
      action: publicationStatus === "published" ? "publish" : "status_change",
      entityType,
      entityId,
      summary: `Status set to ${publicationStatus} by ${actorEmail}`,
      createdAt: now,
    })
    .run();

  return NextResponse.json({ ok: true, entityId, publicationStatus });
}
