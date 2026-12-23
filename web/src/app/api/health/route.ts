import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { NO_STORE_CACHE_HEADERS } from "@/lib/http-cache";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    // Lightweight liveness ping only. Catalog COUNT(*) scans used to burn the
    // D1 free-tier daily rows-read budget whenever monitors hit this endpoint.
    const pingStart = Date.now();
    await db.get(sql`SELECT 1 AS ok`);
    const dbPingMs = Date.now() - pingStart;

    return NextResponse.json(
      {
        status: "ok",
        platform: "Jewish History Quest",
        db: { ok: true, pingMs: dbPingMs },
        uptimeSec: Math.round(process.uptime()),
        timestamp: new Date().toISOString(),
      },
      { headers: NO_STORE_CACHE_HEADERS }
    );
  } catch {
    // Never expose raw database error messages or connection details
    return NextResponse.json(
      {
        status: "error",
        platform: "Jewish History Quest",
        db: { ok: false },
        error: "Database unavailable",
        timestamp: new Date().toISOString(),
      },
      { status: 503, headers: NO_STORE_CACHE_HEADERS }
    );
  }
}
