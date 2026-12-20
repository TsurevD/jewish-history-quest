import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getSiteOrigin } from "@/lib/site-url";
import { shouldUseSecureCookie } from "@/lib/admin-rbac";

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
  const clientId = getEnvVar("GOOGLE_CLIENT_ID");
  const origin = await getSiteOrigin();

  if (!clientId) {
    return NextResponse.redirect(`${origin}/profile?oauth=google_not_configured`);
  }

  const state = crypto.randomBytes(16).toString("hex");
  const redirectUri = `${origin}/api/auth/google/callback`;

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    access_type: "online",
    prompt: "select_account",
    state,
  });

  const res = NextResponse.redirect(
    `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`
  );
  res.cookies.set("jhq_oauth_state", state, {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookie(request),
    path: "/",
    maxAge: 60 * 10,
  });
  return res;
}
