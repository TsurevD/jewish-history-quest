import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import {
  db,
  quizNightPacks,
  quizNightRooms,
  quizNightSubmissions,
  quizNightTeams,
} from "@/db";
import { verifySameOriginRequest } from "@/lib/admin-rbac";
import { getRequestIdentity } from "@/lib/identity";
import {
  getRoomSnapshot,
  hostCookieName,
  QuizNightPackPayload,
  readTeamToken,
  TEAM_TOKEN_HEADER,
  teamCookieName,
  verifyHostAccess,
} from "@/lib/quiz-night";
import { trackEvent } from "@/lib/analytics";

export async function GET(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const upper = code.toUpperCase();
  const { searchParams } = new URL(request.url);
  const view = searchParams.get("view") ?? "auto";

  const room = await db
    .select()
    .from(quizNightRooms)
    .where(eq(quizNightRooms.code, upper))
    .get();

  if (!room) {
    return NextResponse.json({ error: "Комната не найдена" }, { status: 404 });
  }

  const cookieStore = await cookies();
  const teamCookie = readTeamToken(
    cookieStore.get(teamCookieName(upper))?.value,
    request.headers.get(TEAM_TOKEN_HEADER)
  );

  // Team and projector polls skip the session lookup: they never need host data,
  // and Quiz Night already polls every 2–2.5 s on the free D1 tier.
  let isHost = false;
  if (view !== "screen" && view !== "team") {
    const identity = await getRequestIdentity();
    const hostCookie = cookieStore.get(hostCookieName(upper))?.value ?? null;
    isHost = verifyHostAccess(room, hostCookie, identity.user);
  }

  const snapshot = await getRoomSnapshot({
    code: upper,
    isHost,
    teamTokenCookie: teamCookie,
    includeStats: view === "screen" || isHost,
  });

  if (!snapshot) {
    return NextResponse.json({ error: "Комната не найдена" }, { status: 404 });
  }

  return NextResponse.json(snapshot);
}

const patchSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start") }),
  z.object({ action: z.literal("next_question") }),
  z.object({ action: z.literal("prev_question") }),
  z.object({
    action: z.literal("goto_round"),
    roundIndex: z.number().int().min(0).max(20),
  }),
  z.object({ action: z.literal("toggle_reveal") }),
  z.object({ action: z.literal("reveal_hint") }),
  z.object({
    action: z.literal("start_timer"),
    seconds: z.number().int().min(5).max(300).optional(),
  }),
  z.object({ action: z.literal("stop_timer") }),
  z.object({ action: z.literal("finish") }),
  z.object({
    action: z.literal("grade_submission"),
    submissionId: z.string().min(1),
    isCorrect: z.boolean(),
  }),
  z.object({
    action: z.literal("auto_grade_current"),
  }),
  z.object({
    action: z.literal("adjust_team_score"),
    teamId: z.string().min(1),
    delta: z.number().int().min(-50).max(50),
  }),
  z.object({
    action: z.literal("kick_team"),
    teamId: z.string().min(1),
  }),
]);

function normalizeQuizAnswer(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[«»"„“'().,!?;:—–-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export async function PATCH(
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

  const cookieStore = await cookies();
  const identity = await getRequestIdentity();
  const hostCookie = cookieStore.get(hostCookieName(upper))?.value ?? null;
  if (!verifyHostAccess(room, hostCookie, identity.user)) {
    return NextResponse.json(
      { error: "Доступ разрешён только ведущему этой комнаты" },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Некорректная команда ведущего", details: parsed.error.flatten() },
      { status: 400 }
    );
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
  const now = new Date().toISOString();
  const act = parsed.data;

  if (act.action === "start") {
    const dur = pack.rounds[room.currentRoundIndex]?.timer_seconds ?? 45;
    await db
      .update(quizNightRooms)
      .set({
        status: "live",
        timerDurationSec: dur,
        timerEndsAt: null,
        questionStartedAt: room.questionStartedAt ?? now,
        updatedAt: now,
      })
      .where(eq(quizNightRooms.code, upper))
      .run();
  } else if (act.action === "next_question") {
    const curRound = pack.rounds[room.currentRoundIndex];
    let nextR = room.currentRoundIndex;
    let nextQ = room.currentQuestionIndex + 1;
    if (curRound && nextQ >= curRound.questions.length) {
      if (nextR + 1 < pack.rounds.length) {
        nextR += 1;
        nextQ = 0;
      } else {
        nextQ = curRound.questions.length - 1;
      }
    }
    const dur = pack.rounds[nextR]?.timer_seconds ?? 45;
    await db
      .update(quizNightRooms)
      .set({
        status: "live",
        currentRoundIndex: nextR,
        currentQuestionIndex: nextQ,
        revealedAnswer: false,
        hintStepShown: 1,
        timerEndsAt: null,
        timerDurationSec: dur,
        questionStartedAt: now,
        updatedAt: now,
      })
      .where(eq(quizNightRooms.code, upper))
      .run();
  } else if (act.action === "prev_question") {
    let prevR = room.currentRoundIndex;
    let prevQ = room.currentQuestionIndex - 1;
    if (prevQ < 0) {
      if (prevR > 0) {
        prevR -= 1;
        prevQ = Math.max(0, (pack.rounds[prevR]?.questions.length ?? 1) - 1);
      } else {
        prevQ = 0;
      }
    }
    const dur = pack.rounds[prevR]?.timer_seconds ?? 45;
    await db
      .update(quizNightRooms)
      .set({
        currentRoundIndex: prevR,
        currentQuestionIndex: prevQ,
        revealedAnswer: false,
        hintStepShown: 1,
        timerEndsAt: null,
        timerDurationSec: dur,
        questionStartedAt: now,
        updatedAt: now,
      })
      .where(eq(quizNightRooms.code, upper))
      .run();
  } else if (act.action === "goto_round") {
    const safeRound = Math.min(act.roundIndex, pack.rounds.length - 1);
    const dur = pack.rounds[safeRound]?.timer_seconds ?? 45;
    await db
      .update(quizNightRooms)
      .set({
        status: "live",
        currentRoundIndex: safeRound,
        currentQuestionIndex: 0,
        revealedAnswer: false,
        hintStepShown: 1,
        timerEndsAt: null,
        timerDurationSec: dur,
        questionStartedAt: now,
        updatedAt: now,
      })
      .where(eq(quizNightRooms.code, upper))
      .run();
  } else if (act.action === "toggle_reveal") {
    await db
      .update(quizNightRooms)
      .set({
        revealedAnswer: !room.revealedAnswer,
        timerEndsAt: null,
        updatedAt: now,
      })
      .where(eq(quizNightRooms.code, upper))
      .run();
  } else if (act.action === "reveal_hint") {
    const q =
      pack.rounds[room.currentRoundIndex]?.questions[room.currentQuestionIndex];
    const maxHints = q?.hints?.length ?? 1;
    await db
      .update(quizNightRooms)
      .set({
        hintStepShown: Math.min(maxHints, Math.max(1, room.hintStepShown) + 1),
        updatedAt: now,
      })
      .where(eq(quizNightRooms.code, upper))
      .run();
  } else if (act.action === "start_timer") {
    const sec =
      act.seconds ??
      pack.rounds[room.currentRoundIndex]?.timer_seconds ??
      room.timerDurationSec;
    const endsAt = new Date(Date.now() + sec * 1000).toISOString();
    await db
      .update(quizNightRooms)
      .set({
        status: "live",
        timerDurationSec: sec,
        timerEndsAt: endsAt,
        questionStartedAt: room.questionStartedAt ?? now,
        updatedAt: now,
      })
      .where(eq(quizNightRooms.code, upper))
      .run();
  } else if (act.action === "stop_timer") {
    await db
      .update(quizNightRooms)
      .set({ timerEndsAt: null, updatedAt: now })
      .where(eq(quizNightRooms.code, upper))
      .run();
  } else if (act.action === "finish") {
    await db
      .update(quizNightRooms)
      .set({ status: "finished", timerEndsAt: null, updatedAt: now })
      .where(eq(quizNightRooms.code, upper))
      .run();
    await trackEvent({
      eventName: "quiz_night_completed",
      userId: identity.user?.id ?? null,
      metadata: { code: upper },
    });
  } else if (act.action === "grade_submission") {
    const sub = await db
      .select()
      .from(quizNightSubmissions)
      .where(eq(quizNightSubmissions.id, act.submissionId))
      .get();

    if (sub && sub.roomCode === upper) {
      const roundObj =
        pack.rounds.find((r) => r.round_number === sub.roundNumber) ??
        pack.rounds[room.currentRoundIndex];
      const basePts = roundObj?.points_per_question ?? 1;
      const newPoints = act.isCorrect
        ? roundObj?.supports_bet_x2 && sub.betPoints > 0
          ? basePts + sub.betPoints
          : basePts
        : roundObj?.supports_bet_x2 && sub.betPoints > 0
          ? -sub.betPoints
          : 0;

      const delta = newPoints - sub.pointsAwarded;
      await db
        .update(quizNightSubmissions)
        .set({ isCorrect: act.isCorrect, pointsAwarded: newPoints })
        .where(eq(quizNightSubmissions.id, sub.id))
        .run();

      const team = await db
        .select()
        .from(quizNightTeams)
        .where(eq(quizNightTeams.id, sub.teamId))
        .get();
      if (team) {
        await db
          .update(quizNightTeams)
          .set({ score: Math.max(0, team.score + delta) })
          .where(eq(quizNightTeams.id, team.id))
          .run();
      }
    }
  } else if (act.action === "auto_grade_current") {
    const curRound = pack.rounds[room.currentRoundIndex];
    const curQ = curRound?.questions[room.currentQuestionIndex];
    if (curRound && curQ) {
      const targetFull = normalizeQuizAnswer(curQ.answer);
      const targetBase = normalizeQuizAnswer(curQ.answer.replace(/\([^)]*\)/g, ""));
      const allRoomSubs = await db
        .select()
        .from(quizNightSubmissions)
        .where(eq(quizNightSubmissions.roomCode, upper))
        .all();
      const subs = allRoomSubs.filter((s) => s.questionId === curQ.id);

      const basePts = curRound.points_per_question ?? 1;
      for (const sub of subs) {
        const ans = normalizeQuizAnswer(sub.answerText);
        const isCorrect =
          ans.length >= 2 &&
          (ans === targetFull ||
            ans === targetBase ||
            (targetBase.length >= 4 && ans.includes(targetBase)) ||
            (ans.length >= 4 && targetFull.includes(ans)));
        const newPoints = isCorrect
          ? curRound.supports_bet_x2 && sub.betPoints > 0
            ? basePts + sub.betPoints
            : basePts
          : curRound.supports_bet_x2 && sub.betPoints > 0
            ? -sub.betPoints
            : 0;
        const delta = newPoints - sub.pointsAwarded;

        await db
          .update(quizNightSubmissions)
          .set({ isCorrect, pointsAwarded: newPoints })
          .where(eq(quizNightSubmissions.id, sub.id))
          .run();

        if (delta !== 0) {
          const team = await db
            .select()
            .from(quizNightTeams)
            .where(eq(quizNightTeams.id, sub.teamId))
            .get();
          if (team) {
            await db
              .update(quizNightTeams)
              .set({ score: Math.max(0, team.score + delta) })
              .where(eq(quizNightTeams.id, team.id))
              .run();
          }
        }
      }
    }
  } else if (act.action === "kick_team") {
    const team = await db
      .select()
      .from(quizNightTeams)
      .where(eq(quizNightTeams.id, act.teamId))
      .get();
    if (team && team.roomCode === upper) {
      await db
        .delete(quizNightSubmissions)
        .where(eq(quizNightSubmissions.teamId, team.id))
        .run();
      await db.delete(quizNightTeams).where(eq(quizNightTeams.id, team.id)).run();
    }
  } else if (act.action === "adjust_team_score") {
    const team = await db
      .select()
      .from(quizNightTeams)
      .where(eq(quizNightTeams.id, act.teamId))
      .get();
    if (team && team.roomCode === upper) {
      await db
        .update(quizNightTeams)
        .set({ score: Math.max(0, team.score + act.delta) })
        .where(eq(quizNightTeams.id, team.id))
        .run();
    }
  }

  const snapshot = await getRoomSnapshot({
    code: upper,
    isHost: true,
    teamTokenCookie: null,
  });
  return NextResponse.json(snapshot);
}
