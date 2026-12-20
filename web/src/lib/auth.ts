import crypto from "node:crypto";
import { and, eq, or } from "drizzle-orm";
import {
  db,
  users,
  authSessions,
  gameSessions,
  userCollection,
  rubricAttempts,
} from "@/db";
import { sha256 } from "@/lib/identity";

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(":");
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, "hex");
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export async function createAuthSession(userId: string): Promise<{
  token: string;
  expiresAt: string;
}> {
  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = sha256(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 1000 * 60 * 60 * 24 * 30).toISOString();

  await db
    .insert(authSessions)
    .values({
      id: crypto.randomUUID(),
      userId,
      tokenHash,
      expiresAt,
      createdAt: now.toISOString(),
    })
    .run();

  try {
    await db
      .update(users)
      .set({ lastActiveAt: now.toISOString(), updatedAt: now.toISOString() })
      .where(eq(users.id, userId))
      .run();
  } catch {
    // Non-fatal if additive column is not present yet.
  }

  return { token, expiresAt };
}

export async function revokeAuthSession(token: string) {
  const tokenHash = sha256(token);
  await db.delete(authSessions).where(eq(authSessions.tokenHash, tokenHash)).run();
}

export async function migrateGuestProgressToUser(guestToken: string | null, userId: string) {
  if (!guestToken) return;
  const guestOwnerKey = `guest:${guestToken}`;
  const userOwnerKey = `user:${userId}`;

  // Attach guest game sessions
  await db
    .update(gameSessions)
    .set({ userId })
    .where(and(eq(gameSessions.guestToken, guestToken)))
    .run();

  // Migrate unlocked cards without violating unique(owner_key, person_id)
  const guestCards = await db
    .select()
    .from(userCollection)
    .where(eq(userCollection.ownerKey, guestOwnerKey))
    .all();

  for (const card of guestCards) {
    const existing = await db
      .select()
      .from(userCollection)
      .where(
        and(
          eq(userCollection.ownerKey, userOwnerKey),
          eq(userCollection.personId, card.personId)
        )
      )
      .get();

    if (existing) {
      await db.delete(userCollection).where(eq(userCollection.id, card.id)).run();
    } else {
      await db
        .update(userCollection)
        .set({ ownerKey: userOwnerKey, userId })
        .where(eq(userCollection.id, card.id))
        .run();
    }
  }

  // Migrate guest rubric / photo / klezmer / parasha attempts without duplicates
  const guestAttempts = await db
    .select()
    .from(rubricAttempts)
    .where(eq(rubricAttempts.ownerKey, guestOwnerKey))
    .all();

  for (const att of guestAttempts) {
    const existing = await db
      .select({ id: rubricAttempts.id })
      .from(rubricAttempts)
      .where(
        and(
          eq(rubricAttempts.ownerKey, userOwnerKey),
          eq(rubricAttempts.questionId, att.questionId)
        )
      )
      .get();

    if (existing) {
      await db.delete(rubricAttempts).where(eq(rubricAttempts.id, att.id)).run();
    } else {
      await db
        .update(rubricAttempts)
        .set({ ownerKey: userOwnerKey, userId })
        .where(eq(rubricAttempts.id, att.id))
        .run();
    }
  }
}

export async function findUserByLogin(emailOrUsername: string) {
  const normalized = emailOrUsername.trim().toLowerCase();
  return db
    .select()
    .from(users)
    .where(or(eq(users.email, normalized), eq(users.username, normalized)))
    .get();
}

export async function ensureDefaultAdminUser() {
  const email = (process.env.JHQ_ADMIN_EMAIL || "admin@jhq.local").toLowerCase();
  const explicitEnvPassword = process.env.JHQ_ADMIN_PASSWORD?.trim();
  const existing = await db.select().from(users).where(eq(users.email, email)).get();
  if (existing) {
    if (explicitEnvPassword && !verifyPassword(explicitEnvPassword, existing.passwordHash)) {
      await db
        .update(users)
        .set({
          passwordHash: hashPassword(explicitEnvPassword),
          updatedAt: new Date().toISOString(),
        })
        .where(eq(users.id, existing.id))
        .run();
    }
    return existing;
  }

  if (!explicitEnvPassword || explicitEnvPassword.length < 12) {
    throw new Error(
      "JHQ_ADMIN_PASSWORD env var (min 12 chars) is required to create the initial admin account; hardcoded fallback passwords are disabled."
    );
  }

  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  await db
    .insert(users)
    .values({
      id,
      email,
      username: "admin",
      displayName: "Главный редактор JCWC",
      passwordHash: hashPassword(explicitEnvPassword),
      role: "admin",
      preferredLocale: "ru",
      status: "active",
      createdAt: now,
      updatedAt: now,
    })
    .run();
  return { id, email, username: "admin", role: "admin" };
}
