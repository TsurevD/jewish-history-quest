import { NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { db, persons, riddles, visualAssets, quizNightPacks } from "@/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [{ count: publishedPersons }] = db
      .select({ count: sql<number>`count(*)` })
      .from(persons)
      .where(eq(persons.publicationStatus, "published"))
      .all();

    const [{ count: publishedRiddles }] = db
      .select({ count: sql<number>`count(*)` })
      .from(riddles)
      .where(eq(riddles.publicationStatus, "published"))
      .all();

    const [{ count: readyVisuals }] = db
      .select({ count: sql<number>`count(*)` })
      .from(visualAssets)
      .where(eq(visualAssets.publicationStatus, "published"))
      .all();

    const [{ count: quizPacks }] = db
      .select({ count: sql<number>`count(*)` })
      .from(quizNightPacks)
      .where(eq(quizNightPacks.publicationStatus, "published"))
      .all();

    return NextResponse.json({
      status: "ok",
      platform: "Jewish History Quest",
      uptimeSec: Math.round(process.uptime()),
      stats: {
        publishedPersons,
        publishedRiddles,
        readyVisuals,
        quizPacks,
      },
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      {
        status: "error",
        platform: "Jewish History Quest",
        error: err instanceof Error ? err.message : "Database unavailable",
        timestamp: new Date().toISOString(),
      },
      { status: 503 }
    );
  }
}
