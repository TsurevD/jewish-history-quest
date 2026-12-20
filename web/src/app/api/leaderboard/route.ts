import { NextResponse } from "next/server";
import { getLeaderboard } from "@/lib/leaderboard";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("mode") ?? "all";
  const entries = await getLeaderboard(mode);
  return NextResponse.json({ mode, entries });
}
