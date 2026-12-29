import crypto from "node:crypto";
import { cookies } from "next/headers";
import { and, eq, gt } from "drizzle-orm";
import { db, authSessions, users } from "@/db";

export const AUTH_COOKIE = "jhq_session";
export const GUEST_COOKIE = "jhq_guest";

export interface RequestIdentity {
  user: {
    id: string;
    email: string;
    username: string;
    displayName: string;
    role: string;
    status?: string;
  } | null;
  guestToken: string | null;
  ownerKey: string | null;
}

export function sha256(input: string): string {
  return crypto.createHash("sha256").update(input).digest("hex");
}

export async function getRequestIdentity(): Promise<RequestIdentity> {
  if (process.env.STATIC_DEMO === "1" || process.env.NEXT_PUBLIC_STATIC_DEMO === "1") {
    return { user: null, guestToken: null, ownerKey: null };
  }
  const cookieStore = await cookies();
  const sessionToken = cookieStore.get(AUTH_COOKIE)?.value ?? null;
  const guestToken = cookieStore.get(GUEST_COOKIE)?.value ?? null;

  if (sessionToken) {
    const tokenHash = sha256(sessionToken);
    const now = new Date().toISOString();
    let row: {
      userId: string;
      email: string;
      username: string;
      displayName: string;
      role: string;
      status?: string | null;
    } | undefined;

    try {
      row = await db
        .select({
          userId: users.id,
          email: users.email,
          username: users.username,
          displayName: users.displayName,
          role: users.role,
          status: users.status,
        })
        .from(authSessions)
        .innerJoin(users, eq(authSessions.userId, users.id))
        .where(
          and(eq(authSessions.tokenHash, tokenHash), gt(authSessions.expiresAt, now))
        )
        .get();
    } catch {
      // Pre-0003 schema compatibility: column `users.status` does not exist yet
      row = await db
        .select({
          userId: users.id,
          email: users.email,
          username: users.username,
          displayName: users.displayName,
          role: users.role,
        })
        .from(authSessions)
        .innerJoin(users, eq(authSessions.userId, users.id))
        .where(
          and(eq(authSessions.tokenHash, tokenHash), gt(authSessions.expiresAt, now))
        )
        .get();
    }

    if (row && row.status !== "suspended") {
      return {
        user: {
          id: row.userId,
          email: row.email,
          username: row.username,
          displayName: row.displayName,
          role: row.role,
          status: row.status ?? "active",
        },
        guestToken,
        ownerKey: `user:${row.userId}`,
      };
    }
  }

  return {
    user: null,
    guestToken,
    ownerKey: guestToken ? `guest:${guestToken}` : null,
  };
}

export function generateGuestToken(): string {
  return crypto.randomBytes(18).toString("hex");
}
