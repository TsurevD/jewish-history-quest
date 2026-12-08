import crypto from "node:crypto";
import { and, eq, or } from "drizzle-orm";
import {
  db,
  users,
  authSessions,
  gameSessions,
  userCollection,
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

export function createAuthSession(userId: string): {
  token: string;
  expiresAt: string;
} {
  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = sha256(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 1000 * 60 * 60 * 24 * 30).toISOString();

  db.insert(authSessions)
    .values({
      id: crypto.randomUUID(),
      userId,
      tokenHash,
      expiresAt,
      createdAt: now.toISOString(),
    })
    .run();

  return { token, expiresAt };
}

export function revokeAuthSession(token: string) {
  const tokenHash = sha256(token);
  db.delete(authSessions).where(eq(authSessions.tokenHash, tokenHash)).run();
}

export function migrateGuestProgressToUser(guestToken: string | null, userId: string) {
  if (!guestToken) return;
  const guestOwnerKey = `guest:${guestToken}`;
  const userOwnerKey = `user:${userId}`;

  // Attach guest game sessions
  db.update(gameSessions)
    .set({ userId })
    .where(and(eq(gameSessions.guestToken, guestToken)))
    .run();

  // Migrate unlocked cards without violating unique(owner_key, person_id)
  const guestCards = db
    .select()
    .from(userCollection)
    .where(eq(userCollection.ownerKey, guestOwnerKey))
    .all();

  for (const card of guestCards) {
    const existing = db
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
      db.delete(userCollection).where(eq(userCollection.id, card.id)).run();
    } else {
      db.update(userCollection)
        .set({ ownerKey: userOwnerKey, userId })
        .where(eq(userCollection.id, card.id))
        .run();
    }
  }
}

export function findUserByLogin(emailOrUsername: string) {
  const normalized = emailOrUsername.trim().toLowerCase();
  return db
    .select()
    .from(users)
    .where(or(eq(users.email, normalized), eq(users.username, normalized)))
    .get();
}

export function ensureDefaultAdminUser() {
  const email = (process.env.JHQ_ADMIN_EMAIL || "admin@jhq.local").toLowerCase();
  const explicitEnvPassword = process.env.JHQ_ADMIN_PASSWORD?.trim();
  const password = explicitEnvPassword || "AdminQuest2026!";
  const existing = db.select().from(users).where(eq(users.email, email)).get();
  if (existing) {
    if (explicitEnvPassword && !verifyPassword(explicitEnvPassword, existing.passwordHash)) {
      db.update(users)
        .set({
          passwordHash: hashPassword(explicitEnvPassword),
          updatedAt: new Date().toISOString(),
        })
        .where(eq(users.id, existing.id))
        .run();
    }
    return existing;
  }

  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  db.insert(users)
    .values({
      id,
      email,
      username: "admin",
      displayName: "Главный редактор JCWC",
      passwordHash: hashPassword(password),
      role: "admin",
      preferredLocale: "ru",
      createdAt: now,
      updatedAt: now,
    })
    .run();
  return { id, email, username: "admin", role: "admin" };
}
