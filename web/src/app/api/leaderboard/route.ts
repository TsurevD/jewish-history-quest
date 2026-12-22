import { NextResponse } from "next/server";
import { getLeaderboard } from "@/lib/leaderboard";
import type { LeaderboardPeriod } from "@/lib/unified-xp";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("mode") ?? "all";
  const periodRaw = searchParams.get("period") ?? "all";
  const period: LeaderboardPeriod = periodRaw === "month" ? "month" : "all";
  const entries = await getLeaderboard(mode, period);
  return NextResponse.json({ mode, period, entries });
}
