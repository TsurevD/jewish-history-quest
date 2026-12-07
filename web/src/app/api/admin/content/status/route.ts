import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { contentAuditLogs, db, persons, visualAssets } from "@/db";
import { getRequestIdentity } from "@/lib/identity";

const statusSchema = z.object({
  entityType: z.enum(["person", "visual"]),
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

    db.update(persons)
      .set({
        publicationStatus,
        reviewedBy: identity.user.email,
        publishedAt: publicationStatus === "published" ? now : existing.publishedAt,
        updatedAt: now,
      })
      .where(eq(persons.id, entityId))
      .run();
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
      actor: identity.user.email,
      action: publicationStatus === "published" ? "publish" : "status_change",
      entityType,
      entityId,
      summary: `Status set to ${publicationStatus} by ${identity.user.email}`,
      createdAt: now,
    })
    .run();

  return NextResponse.json({ ok: true, entityId, publicationStatus });
}
