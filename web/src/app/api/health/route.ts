import { NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { db, persons, riddles, visualAssets, quizNightPacks } from "@/db";
import { ttlCache } from "@/lib/ttl-cache";

export const dynamic = "force-dynamic";

const HEALTH_CACHE_TTL_MS = 5 * 60 * 1000;

export async function GET() {
  try {
    // Always execute an uncached live DB ping so outages are never masked by cache
    const pingStart = Date.now();
    await db.get(sql`SELECT 1 AS ok`);
    const dbPingMs = Date.now() - pingStart;

    const stats = await ttlCache("health:stats", HEALTH_CACHE_TTL_MS, async () => {
      const [{ count: publishedPersons }] = await db
        .select({ count: sql<number>`count(*)` })
        .from(persons)
        .where(eq(persons.publicationStatus, "published"))
        .all();

      const [{ count: publishedRiddles }] = await db
        .select({ count: sql<number>`count(*)` })
        .from(riddles)
        .where(eq(riddles.publicationStatus, "published"))
        .all();

      const [{ count: readyVisuals }] = await db
        .select({ count: sql<number>`count(*)` })
        .from(visualAssets)
        .where(eq(visualAssets.publicationStatus, "published"))
        .all();

      const [{ count: quizPacks }] = await db
        .select({ count: sql<number>`count(*)` })
        .from(quizNightPacks)
        .where(eq(quizNightPacks.publicationStatus, "published"))
        .all();

      return {
        publishedPersons,
        publishedRiddles,
        readyVisuals,
        quizPacks,
      };
    });

    return NextResponse.json(
      {
        status: "ok",
        platform: "Jewish History Quest",
        db: { ok: true, pingMs: dbPingMs },
        uptimeSec: Math.round(process.uptime()),
        stats,
        timestamp: new Date().toISOString(),
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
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
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
