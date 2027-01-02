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
      questionStartedAt: null,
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

export interface QuizNightSubmissionRow {
  id: string;
  teamId: string;
  roundNumber: number;
  questionId: string;
  answerText: string;
  betPoints: number;
  isCorrect: boolean | null;
  pointsAwarded: number;
  submittedAt: string;
}

export function answerSeconds(submittedAt: string, startedAt: string | null | undefined) {
  if (!startedAt) return null;
  const ms = new Date(submittedAt).getTime() - new Date(startedAt).getTime();
  if (!Number.isFinite(ms)) return null;
  return Math.max(0, Math.round(ms / 1000));
}

export function buildQuizNightStats(params: {
  pack: QuizNightPackPayload;
  teams: Array<{ id: string; name: string; score: number }>;
  submissions: QuizNightSubmissionRow[];
  currentRoundNumber: number | null;
  currentQuestionId: string | null;
  questionStartedAt: string | null;
}) {
  const teamName = new Map(params.teams.map((t) => [t.id, t.name]));
  const ranked = [...params.teams].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, "ru"));
  const leader = ranked[0] ?? null;
  const runnerUp = ranked[1] ?? null;

  const rounds = params.pack.rounds.map((round) => {
    const roundSubs = params.submissions.filter((s) => s.roundNumber === round.round_number);
    const teamRows = params.teams.map((team) => {
      const mine = roundSubs.filter((s) => s.teamId === team.id);
      const graded = mine.filter((s) => s.isCorrect !== null);
      const correct = mine.filter((s) => s.isCorrect === true).length;
      return {
        teamId: team.id,
        name: team.name,
        points: mine.reduce((sum, s) => sum + s.pointsAwarded, 0),
        answered: mine.length,
        correct,
        graded: graded.length,
      };
    });
    const sorted = [...teamRows].sort((a, b) => b.points - a.points || a.name.localeCompare(b.name, "ru"));
    const topPoints = sorted[0]?.points ?? 0;
    const winners = sorted.filter((t) => t.points === topPoints && (topPoints > 0 || t.answered > 0));
    const graded = roundSubs.filter((s) => s.isCorrect !== null);
    const correct = graded.filter((s) => s.isCorrect === true).length;
    return {
      roundNumber: round.round_number,
      title: round.title,
      questionsCount: round.questions.length,
      teams: sorted,
      winners: winners.map((w) => w.name),
      winnerPoints: winners.length ? topPoints : 0,
      percentCorrect: graded.length ? Math.round((correct / graded.length) * 100) : null,
      answered: roundSubs.length,
    };
  });

  const currentSubs = params.currentQuestionId
    ? params.submissions.filter((s) => s.questionId === params.currentQuestionId)
    : [];
  const currentGraded = currentSubs.filter((s) => s.isCorrect !== null);
  const currentCorrect = currentGraded.filter((s) => s.isCorrect === true);
  const timed = currentSubs
    .map((s) => ({
      teamId: s.teamId,
      name: teamName.get(s.teamId) ?? "Команда",
      seconds: answerSeconds(s.submittedAt, params.questionStartedAt),
      submittedAt: s.submittedAt,
      isCorrect: s.isCorrect,
    }))
    .sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
  const fastestPool = (currentCorrect.length ? currentCorrect : currentSubs)
    .map((s) => ({
      name: teamName.get(s.teamId) ?? "Команда",
      seconds: answerSeconds(s.submittedAt, params.questionStartedAt),
      submittedAt: s.submittedAt,
    }))
    .sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));

  const currentRound = rounds.find((r) => r.roundNumber === params.currentRoundNumber) ?? null;

  return {
    answeredCount: currentSubs.length,
    teamCount: params.teams.length,
    questionPercentCorrect: currentGraded.length
      ? Math.round((currentCorrect.length / currentGraded.length) * 100)
      : null,
    fastest: fastestPool[0] ?? null,
    leader: leader
      ? {
          teamId: leader.id,
          name: leader.name,
          score: leader.score,
          leadBy: runnerUp ? leader.score - runnerUp.score : leader.score,
        }
      : null,
    standings: ranked.map((team, index) => ({
      place: index + 1,
      teamId: team.id,
      name: team.name,
      score: team.score,
      gapToLeader: leader ? leader.score - team.score : 0,
    })),
    rounds,
    currentRound,
    currentAnswers: timed,
    correctTeams: currentCorrect.map((s) => teamName.get(s.teamId) ?? "Команда"),
  };
}

export async function getRoomSnapshot(params: {
  code: string;
  isHost: boolean;
  teamTokenCookie: string | null;
  includeStats?: boolean;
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
      color: quizNightTeams.color,
      emblem: quizNightTeams.emblem,
      joinTokenHash: quizNightTeams.joinTokenHash,
    })
    .from(quizNightTeams)
    .where(eq(quizNightTeams.roomCode, code))
    .orderBy(desc(quizNightTeams.score))
    .all();

  let currentTeam: {
    id: string;
    name: string;
    score: number;
    color: string | null;
    emblem: string | null;
  } | null = null;
  if (params.teamTokenCookie) {
    const hash = sha256(params.teamTokenCookie);
    const found = teams.find((t) => t.joinTokenHash === hash);
    if (found) {
      currentTeam = {
        id: found.id,
        name: found.name,
        score: found.score,
        color: found.color,
        emblem: found.emblem,
      };
    }
  }

  const showAnswer = params.isHost || room.revealedAnswer;

  const visibleHints = question?.hints
    ? params.isHost
      ? question.hints
      : question.hints.slice(0, Math.max(1, room.hintStepShown))
    : undefined;

  const includeStats = Boolean(params.includeStats || params.isHost);
  const submissions = includeStats
    ? await db
        .select()
        .from(quizNightSubmissions)
        .where(eq(quizNightSubmissions.roomCode, code))
        .all()
    : question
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

  const currentSubmissions = question
    ? submissions.filter((s) => s.questionId === question.id)
    : [];

  const mySubmission = currentTeam
    ? currentSubmissions.find((s) => s.teamId === currentTeam!.id) ?? null
    : null;

  const stats = includeStats
    ? buildQuizNightStats({
        pack,
        teams: teams.map((t) => ({ id: t.id, name: t.name, score: t.score })),
        submissions: submissions.map((s) => ({
          id: s.id,
          teamId: s.teamId,
          roundNumber: s.roundNumber,
          questionId: s.questionId,
          answerText: s.answerText,
          betPoints: s.betPoints,
          isCorrect: s.isCorrect,
          pointsAwarded: s.pointsAwarded,
          submittedAt: s.submittedAt,
        })),
        currentRoundNumber: round?.round_number ?? null,
        currentQuestionId: question?.id ?? null,
        questionStartedAt: room.questionStartedAt ?? null,
      })
    : null;

  const rankedTeams = [...teams].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, "ru"));
  const currentPlace = currentTeam
    ? rankedTeams.findIndex((t) => t.id === currentTeam.id) + 1
    : null;
  const leaderScore = rankedTeams[0]?.score ?? 0;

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
    questionStartedAt: room.questionStartedAt ?? null,
    isHost: params.isHost,
    currentTeam: currentTeam
      ? {
          ...currentTeam,
          place: currentPlace,
          gapToLeader: Math.max(0, leaderScore - currentTeam.score),
          teamCount: teams.length,
        }
      : null,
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
      color: t.color,
      emblem: t.emblem,
    })),
    submissionsCount: currentSubmissions.length,
    submissions: params.isHost
      ? currentSubmissions.map((s) => ({
          id: s.id,
          teamId: s.teamId,
          teamName: teamNameById.get(s.teamId) ?? "Команда",
          answerText: s.answerText,
          betPoints: s.betPoints,
          isCorrect: s.isCorrect,
          pointsAwarded: s.pointsAwarded,
          submittedAt: s.submittedAt,
          answerSeconds: answerSeconds(s.submittedAt, room.questionStartedAt),
        }))
      : null,
    stats: stats
      ? {
          answeredCount: stats.answeredCount,
          teamCount: stats.teamCount,
          questionPercentCorrect: stats.questionPercentCorrect,
          fastest: stats.fastest,
          leader: stats.leader,
          standings: stats.standings,
          rounds: stats.rounds,
          currentRound: stats.currentRound,
          correctTeams: params.isHost || room.revealedAnswer ? stats.correctTeams : [],
        }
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
