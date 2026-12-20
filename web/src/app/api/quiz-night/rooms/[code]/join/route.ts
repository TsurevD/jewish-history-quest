import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db, quizNightRooms, quizNightTeams } from "@/db";
import { verifySameOriginRequest } from "@/lib/admin-rbac";
import { sha256 } from "@/lib/identity";
import { teamCookieName } from "@/lib/quiz-night";

const joinSchema = z.object({
  teamName: z.string().min(2, "Название команды от 2 символов").max(40),
  captainName: z.string().max(40).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  const originCheck = verifySameOriginRequest(request);
  if (!originCheck.ok) {
    return NextResponse.json({ error: originCheck.reason }, { status: 403 });
  }
  const { code } = await context.params;
  const upper = code.toUpperCase();

  const room = await db
    .select()
    .from(quizNightRooms)
    .where(eq(quizNightRooms.code, upper))
    .get();

  if (!room) {
    return NextResponse.json({ error: "Комната с таким кодом не найдена" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = joinSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Укажите название команды (от 2 символов)" },
      { status: 400 }
    );
  }

  const name = parsed.data.teamName.trim();
  const existing = await db
    .select()
    .from(quizNightTeams)
    .where(and(eq(quizNightTeams.roomCode, upper), eq(quizNightTeams.name, name)))
    .get();

  if (existing) {
    return NextResponse.json(
      { error: "Команда с таким названием уже зарегистрирована в комнате" },
      { status: 409 }
    );
  }

  const joinToken = crypto.randomBytes(20).toString("hex");
  const teamId = crypto.randomUUID();
  await db
    .insert(quizNightTeams)
    .values({
      id: teamId,
      roomCode: upper,
      name,
      captainName: parsed.data.captainName?.trim() || null,
      joinTokenHash: sha256(joinToken),
      score: 0,
      createdAt: new Date().toISOString(),
    })
    .run();

  const res = NextResponse.json({ teamId, teamName: name, code: upper }, { status: 201 });
  res.cookies.set(teamCookieName(upper), joinToken, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
  return res;
}
