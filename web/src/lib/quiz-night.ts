import crypto from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import {
  db,
  quizNightPacks,
  quizNightRooms,
  quizNightSubmissions,
  quizNightTeams,
} from "@/db";
import { sha256 } from "@/lib/identity";
import { trackEvent } from "@/lib/analytics";

export interface QuizNightQuestion {
  id: string;
  person_ids: string[];
  question_type: string;
  difficulty: string;
  prompt: string;
  media_note?: string;
  media_url?: string;
  options?: string[];
  hints?: Array<{ step: number; points: number; text: string }>;
  answer: string;
  correct_indices?: number[];
  explanation: string;
  sources: string[];
}

export interface QuizNightRound {
  round_number: number;
  title: string;
  subtitle: string;
  timer_seconds: number;
  points_per_question: number;
  round_bonus?: string;
  supports_bet_x2?: boolean;
  questions: QuizNightQuestion[];
}

export interface QuizNightPackPayload {
  quiz_id: string;
  title: string;
  theme: string;
  description: string;
  mode: string;
  duration_minutes: number;
  rounds_count: number;
  host_instructions: string[];
  rounds: QuizNightRound[];
  tie_breaker: {
    person_ids: string[];
    prompt: string;
    numeric_answer: number;
    unit: string;
    explanation: string;
    sources: string[];
  };
}

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateRoomCode(): string {
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += CODE_CHARS[crypto.randomInt(0, CODE_CHARS.length)];
  }
  return code;
}

export function hostCookieName(code: string) {
  return `jhq_qn_host_${code.toUpperCase()}`;
}

export function teamCookieName(code: string) {
  return `jhq_qn_team_${code.toUpperCase()}`;
}

export const TEAM_TOKEN_HEADER = "x-jhq-qn-team";

export function readTeamToken(
  cookieValue: string | null | undefined,
  headerValue: string | null | undefined
): string | null {
  const cookie = cookieValue?.trim();
  if (cookie) return cookie;
  const header = headerValue?.trim();
  return header || null;
}

export async function createQuizNightRoom(params: {
  packId: string;
  title?: string;
  hostUserId: string | null;
}) {
  const pack = await db
    .select()
    .from(quizNightPacks)
    .where(eq(quizNightPacks.quizId, params.packId))
    .get();

  if (!pack || pack.publicationStatus !== "published") {
    throw new Error("PACK_NOT_FOUND");
  }

  let code = generateRoomCode();
  while (
    await db.select({ code: quizNightRooms.code }).from(quizNightRooms).where(eq(quizNightRooms.code, code)).get()
  ) {
    code = generateRoomCode();
  }

  const hostToken = crypto.randomBytes(24).toString("hex");
  const now = new Date().toISOString();
  const payload: QuizNightPackPayload = JSON.parse(pack.payloadJson);
  const firstTimer = payload.rounds[0]?.timer_seconds ?? 45;

  await db
    .insert(quizNightRooms)
    .values({
      code,
      packId: pack.quizId,
      hostUserId: params.hostUserId,
      hostTokenHash: sha256(hostToken),
      title: params.title?.trim() || pack.title,
      status: "lobby",
      currentRoundIndex: 0,
      currentQuestionIndex: 0,
      revealedAnswer: false,
      hintStepShown: 0,
      timerEndsAt: null,
      timerDurationSec: firstTimer,
      createdAt: now,
      updatedAt: now,
    })
    .run();

  await trackEvent({
    eventName: "quiz_night_room_created",
    userId: params.hostUserId,
    metadata: { code, packId: pack.quizId },
  });

  return { code, hostToken, title: params.title?.trim() || pack.title };
}

export function verifyHostAccess(
  room: typeof quizNightRooms.$inferSelect,
  hostTokenCookie: string | null,
  user: { id: string; role: string } | null
): boolean {
  if (user && (user.role === "admin" || (room.hostUserId && room.hostUserId === user.id))) {
    return true;
  }
  if (hostTokenCookie && sha256(hostTokenCookie) === room.hostTokenHash) {
    return true;
  }
  return false;
}

export async function getRoomSnapshot(params: {
  code: string;
  isHost: boolean;
  teamTokenCookie: string | null;
}) {
  const code = params.code.toUpperCase();
  const room = await db
    .select()
    .from(quizNightRooms)
    .where(eq(quizNightRooms.code, code))
    .get();

  if (!room) return null;

  const packRow = await db
    .select()
    .from(quizNightPacks)
    .where(eq(quizNightPacks.quizId, room.packId))
    .get();
  if (!packRow) return null;

  const pack: QuizNightPackPayload = JSON.parse(packRow.payloadJson);
  const round = pack.rounds[room.currentRoundIndex] ?? pack.rounds[0];
  const question = round?.questions[room.currentQuestionIndex] ?? round?.questions[0];

  const teams = await db
    .select({
      id: quizNightTeams.id,
      name: quizNightTeams.name,
      captainName: quizNightTeams.captainName,
      score: quizNightTeams.score,
      joinTokenHash: quizNightTeams.joinTokenHash,
    })
    .from(quizNightTeams)
    .where(eq(quizNightTeams.roomCode, code))
    .orderBy(desc(quizNightTeams.score))
    .all();

  let currentTeam: { id: string; name: string; score: number } | null = null;
  if (params.teamTokenCookie) {
    const hash = sha256(params.teamTokenCookie);
    const found = teams.find((t) => t.joinTokenHash === hash);
    if (found) {
      currentTeam = { id: found.id, name: found.name, score: found.score };
    }
  }

  const showAnswer = params.isHost || room.revealedAnswer;

  const visibleHints = question?.hints
    ? params.isHost
      ? question.hints
      : question.hints.slice(0, Math.max(1, room.hintStepShown))
    : undefined;

  const submissions = question
    ? await db
        .select()
        .from(quizNightSubmissions)
        .where(
          and(
            eq(quizNightSubmissions.roomCode, code),
            eq(quizNightSubmissions.questionId, question.id)
          )
        )
        .all()
    : [];

  const mySubmission = currentTeam
    ? submissions.find((s) => s.teamId === currentTeam!.id) ?? null
    : null;

  const teamNameById = new Map(teams.map((t) => [t.id, t.name]));

  return {
    code: room.code,
    title: room.title,
    packTheme: pack.theme,
    status: room.status,
    currentRoundIndex: room.currentRoundIndex,
    currentQuestionIndex: room.currentQuestionIndex,
    revealedAnswer: room.revealedAnswer,
    hintStepShown: room.hintStepShown,
    timerEndsAt: room.timerEndsAt,
    timerDurationSec: room.timerDurationSec,
    isHost: params.isHost,
    currentTeam,
    roundsSummary: pack.rounds.map((r, idx) => ({
      index: idx,
      roundNumber: r.round_number,
      title: r.title,
      questionsCount: r.questions.length,
      pointsPerQuestion: r.points_per_question,
      supportsBetX2: Boolean(r.supports_bet_x2),
    })),
    currentRound: round
      ? {
          roundNumber: round.round_number,
          title: round.title,
          subtitle: round.subtitle,
          timerSeconds: round.timer_seconds,
          pointsPerQuestion: round.points_per_question,
          roundBonus: round.round_bonus ?? null,
          supportsBetX2: Boolean(round.supports_bet_x2),
          totalQuestionsInRound: round.questions.length,
        }
      : null,
    currentQuestion: question
      ? {
          id: question.id,
          questionType: question.question_type,
          difficulty: question.difficulty,
          prompt: question.prompt,
          mediaNote: question.media_note ?? null,
          options: question.options ?? null,
          hints: visibleHints ?? null,
          totalHintsCount: question.hints?.length ?? 0,
          answer: showAnswer ? question.answer : null,
          explanation: showAnswer ? question.explanation : null,
          sources: showAnswer ? question.sources : null,
        }
      : null,
    hostInstructions: params.isHost ? pack.host_instructions : null,
    tieBreaker: params.isHost ? pack.tie_breaker : null,
    teams: teams.map((t) => ({
      id: t.id,
      name: t.name,
      captainName: t.captainName,
      score: t.score,
    })),
    submissionsCount: submissions.length,
    submissions: params.isHost
      ? submissions.map((s) => ({
          id: s.id,
          teamId: s.teamId,
          teamName: teamNameById.get(s.teamId) ?? "Команда",
          answerText: s.answerText,
          betPoints: s.betPoints,
          isCorrect: s.isCorrect,
          pointsAwarded: s.pointsAwarded,
        }))
      : null,
    mySubmission: mySubmission
      ? {
          answerText: mySubmission.answerText,
          betPoints: mySubmission.betPoints,
          isCorrect: mySubmission.isCorrect,
          pointsAwarded: mySubmission.pointsAwarded,
        }
      : null,
  };
}
