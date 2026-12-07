import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { contentAuditLogs, db, DB_DIR, getSqlite } from "@/db";
import { getRequestIdentity } from "@/lib/identity";

export async function POST() {
  const identity = await getRequestIdentity();
  if (!identity.user || identity.user.role !== "admin") {
    return NextResponse.json({ error: "Требуются права администратора" }, { status: 403 });
  }

  const backupDir = path.join(DB_DIR, "backups");
  fs.mkdirSync(backupDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const filename = `jhq-backup-${stamp}.db`;
  const targetPath = path.join(backupDir, filename);

  const sqlite = getSqlite();
  await sqlite.backup(targetPath);

  const stat = fs.statSync(targetPath);
  db.insert(contentAuditLogs)
    .values({
      id: crypto.randomUUID(),
      actor: identity.user.email,
      action: "backup",
      entityType: "database",
      entityId: filename,
      summary: `Created SQLite backup ${filename} (${stat.size} bytes)`,
      createdAt: new Date().toISOString(),
    })
    .run();

  return NextResponse.json({ ok: true, filename, sizeBytes: stat.size });
}
