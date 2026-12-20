import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { eq } from "drizzle-orm";
import { db, users } from "@/db";
import {
  createAuthSession,
  hashPassword,
  migrateGuestProgressToUser,
} from "@/lib/auth";
import { AUTH_COOKIE, GUEST_COOKIE } from "@/lib/identity";
import { getSiteOrigin } from "@/lib/site-url";
import { shouldUseSecureCookie } from "@/lib/admin-rbac";
import { trackEvent } from "@/lib/analytics";

export const dynamic = "force-dynamic";

function getEnvVar(name: string): string | undefined {
  try {
    const ctx = getCloudflareContext();
    const val = (ctx?.env as Record<string, unknown> | undefined)?.[name];
    if (typeof val === "string" && val.trim()) return val.trim();
  } catch {
    // local Node fallback
  }
  return process.env[name]?.trim();
}

export async function GET(request: Request) {
  const origin = await getSiteOrigin();
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");

  const cookieStore = await cookies();
  const savedState = cookieStore.get("jhq_oauth_state")?.value;

  if (!code || !state || !savedState || state !== savedState) {
    return NextResponse.redirect(`${origin}/profile?oauth=failed`);
  }

  const clientId = getEnvVar("GOOGLE_CLIENT_ID");
  const clientSecret = getEnvVar("GOOGLE_CLIENT_SECRET");
  if (!clientId || !clientSecret) {
    return NextResponse.redirect(`${origin}/profile?oauth=google_not_configured`);
  }

  const redirectUri = `${origin}/api/auth/google/callback`;

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    });

    if (!tokenRes.ok) {
      return NextResponse.redirect(`${origin}/profile?oauth=token_error`);
    }

    const tokenData = (await tokenRes.json()) as { access_token?: string };
    if (!tokenData.access_token) {
      return NextResponse.redirect(`${origin}/profile?oauth=token_error`);
    }

    const userInfoRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    if (!userInfoRes.ok) {
      return NextResponse.redirect(`${origin}/profile?oauth=userinfo_error`);
    }

    const profile = (await userInfoRes.json()) as {
      email?: string;
      email_verified?: boolean;
      name?: string;
      given_name?: string;
    };

    const email = profile.email?.trim().toLowerCase();
    if (!email) {
      return NextResponse.redirect(`${origin}/profile?oauth=no_email`);
    }
    if (profile.email_verified !== true) {
      return NextResponse.redirect(`${origin}/profile?oauth=email_unverified`);
    }

    let user = await db.select().from(users).where(eq(users.email, email)).get();
    let isNewUser = false;

    if (!user) {
      isNewUser = true;
      const baseUsername = email
        .split("@")[0]
        .replace(/[^a-z0-9_]/gi, "_")
        .slice(0, 18)
        .toLowerCase();
      const suffix = crypto.randomBytes(2).toString("hex");
      const username = `${baseUsername || "player"}_${suffix}`;
      const displayName = (profile.name || profile.given_name || baseUsername || "Участник").slice(0, 48);
      const now = new Date().toISOString();
      const newId = crypto.randomUUID();

      await db
        .insert(users)
        .values({
          id: newId,
          email,
          username,
          displayName,
          passwordHash: hashPassword(crypto.randomBytes(24).toString("hex")),
          role: "player",
          createdAt: now,
          updatedAt: now,
        })
        .run();

      user = await db.select().from(users).where(eq(users.id, newId)).get();
    }

    if (!user) {
      return NextResponse.redirect(`${origin}/profile?oauth=failed`);
    }
    if (user.status === "suspended") {
      return NextResponse.redirect(`${origin}/profile?oauth=suspended`);
    }

    const guestToken = cookieStore.get(GUEST_COOKIE)?.value ?? null;
    await migrateGuestProgressToUser(guestToken, user.id);

    const session = await createAuthSession(user.id);
    await trackEvent({
      eventName: isNewUser ? "user_registered" : "user_logged_in",
      userId: user.id,
      metadata: { provider: "google" },
    });
    const res = NextResponse.redirect(`${origin}/profile?welcome=google`);
    res.cookies.set(AUTH_COOKIE, session.token, {
      httpOnly: true,
      sameSite: "lax",
      secure: shouldUseSecureCookie(request),
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    res.cookies.delete("jhq_oauth_state");
    return res;
  } catch {
    return NextResponse.redirect(`${origin}/profile?oauth=failed`);
  }
}
