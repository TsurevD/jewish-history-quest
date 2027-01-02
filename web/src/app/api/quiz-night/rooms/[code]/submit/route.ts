import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import {
  db,
  quizNightPacks,
  quizNightRooms,
  quizNightSubmissions,
  quizNightTeams,
} from "@/db";
import { verifySameOriginRequest } from "@/lib/admin-rbac";
import { sha256 } from "@/lib/identity";
import {
  QuizNightPackPayload,
  readTeamToken,
  TEAM_TOKEN_HEADER,
  teamCookieName,
} from "@/lib/quiz-night";

const submitSchema = z.object({
  answerText: z.string().min(1, "Введите ответ").max(300),
  betPoints: z.number().int().min(0).max(5).optional(),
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
    return NextResponse.json({ error: "Комната не найдена" }, { status: 404 });
  }
  if (room.status !== "live" || room.revealedAnswer) {
    return NextResponse.json(
      { error: "Приём ответов на этот вопрос сейчас закрыт" },
      { status: 409 }
    );
  }

  const cookieStore = await cookies();
  const teamToken = readTeamToken(
    cookieStore.get(teamCookieName(upper))?.value,
    request.headers.get(TEAM_TOKEN_HEADER)
  );
  if (!teamToken) {
    return NextResponse.json(
      { error: "Сначала зарегистрируйте команду в комнате" },
      { status: 401 }
    );
  }

  const team = await db
    .select()
    .from(quizNightTeams)
    .where(
      and(
        eq(quizNightTeams.roomCode, upper),
        eq(quizNightTeams.joinTokenHash, sha256(teamToken))
      )
    )
    .get();

  if (!team) {
    return NextResponse.json({ error: "Команда не найдена" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = submitSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Введите текст ответа" }, { status: 400 });
  }

  const packRow = await db
    .select()
    .from(quizNightPacks)
    .where(eq(quizNightPacks.quizId, room.packId))
    .get();
  if (!packRow) {
    return NextResponse.json({ error: "Pack missing" }, { status: 500 });
  }

  const pack: QuizNightPackPayload = JSON.parse(packRow.payloadJson);
  const round = pack.rounds[room.currentRoundIndex];
  const question = round?.questions[room.currentQuestionIndex];
  if (!round || !question) {
    return NextResponse.json({ error: "Вопрос не найден" }, { status: 400 });
  }

  const betPoints = round.supports_bet_x2 ? parsed.data.betPoints ?? 0 : 0;
  const now = new Date().toISOString();

  await db
    .insert(quizNightSubmissions)
    .values({
      id: crypto.randomUUID(),
      roomCode: upper,
      teamId: team.id,
      roundNumber: round.round_number,
      questionId: question.id,
      answerText: parsed.data.answerText.trim(),
      betPoints,
      isCorrect: null,
      pointsAwarded: 0,
      submittedAt: now,
    })
    .onConflictDoUpdate({
      target: [
        quizNightSubmissions.roomCode,
        quizNightSubmissions.teamId,
        quizNightSubmissions.questionId,
      ],
      set: {
        answerText: parsed.data.answerText.trim(),
        betPoints,
        submittedAt: now,
      },
    })
    .run();

  return NextResponse.json({ ok: true, questionId: question.id });
}
