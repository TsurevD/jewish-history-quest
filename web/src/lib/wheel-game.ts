import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import {
  db,
  gameAnswers,
  gameSessions,
  personGameMetadata,
  persons,
  userCollection,
} from "@/db";
import { trackEvent } from "@/lib/analytics";
import { ttlCache } from "@/lib/ttl-cache";
import { claimMonthlyWheelAttempt, finalizeMonthlyWheelAttempt } from "@/lib/monthly-wheel";
import {
  WHEEL_DOUBLE_BASE,
  WHEEL_DOUBLE_MAX_GAIN,
  WHEEL_LIVES_PER_ROUND,
  WHEEL_NOMINAL_MAX_PER_ROUND,
  WHEEL_ROUNDS_PER_GAME,
  WHEEL_SECTORS,
  WHEEL_SOLVE_BONUS,
  WHEEL_WORD_BONUS_PER_HIDDEN,
  normalizeRussianLetters,
} from "@/lib/wheel-sectors";

// ============================================================================
// «Поле чудес» — server-authoritative word game engine.
// The hidden word, full name and person id NEVER leave the server while a
// round is still being played; the spin outcome is drawn on the server too.
// State lives in game_sessions.question_payload_json (mode = "wheel").
// ============================================================================

export const WHEEL_MODE = "wheel";

const MIN_WORD_LEN = 5;
const MAX_WORD_LEN = 11;

type WheelPhase = "spin" | "letter" | "plus" | "round_over" | "finished";
type RoundStatus = "playing" | "won" | "lost";

interface WheelHint {
  profession: string;
  era: string;
  lifespan: string;
  category: string;
  achievement: string;
}

interface WheelRoundState {
  personId: string;
  fullName: string;
  answer: string; // normalised uppercase Cyrillic, Ё→Е
  cardRarity: string;
  hint: WheelHint;
  opened: boolean[];
  guessedLetters: string[];
  wrongLetters: string[];
  lives: number;
  roundScore: number;
  status: RoundStatus;
  solvedBy: "letters" | "word" | null;
}

interface WheelState {
  version: 1;
  rounds: WheelRoundState[];
  phase: WheelPhase;
  pendingSector: number | null;
  lastSector: number | null;
  totalSpins: number;
}

export interface WheelClientState {
  sessionId: string;
  status: "active" | "completed";
  phase: WheelPhase;
  roundIndex: number;
  totalRounds: number;
  totalScore: number;
  roundsWon: number;
  pendingSector: number | null;
  lastSector: number | null;
  round: {
    board: Array<string | null>;
    length: number;
    hint: WheelHint;
    guessedLetters: string[];
    wrongLetters: string[];
    lives: number;
    maxLives: number;
    roundScore: number;
    status: RoundStatus;
    solvedBy: "letters" | "word" | null;
    /** Revealed only once the round is over. */
    reveal: {
      answer: string;
      fullName: string;
      personId: string;
      cardRarity: string;
    } | null;
  };
  history: Array<{
    status: RoundStatus;
    roundScore: number;
    fullName: string | null;
    personId: string | null;
  }>;
}

export interface WheelActionEvent {
  type:
    | "spin"
    | "letter_hit"
    | "letter_miss"
    | "bankrupt"
    | "zero"
    | "plus_opened"
    | "word_correct"
    | "word_wrong"
    | "round_won"
    | "round_lost"
    | "next_round";
  sectorIndex?: number;
  letter?: string;
  count?: number;
  points?: number;
  unlockedCard?: { personId: string; personName: string; rarity: string; isNew: boolean } | null;
}

// ---------------------------------------------------------------------------
// Candidate selection (verified + published only)
// ---------------------------------------------------------------------------

/** Trailing epithets/ordinals that are not part of a guessable name («Гиллель Старший»). */
const TRAILING_EPITHETS = new Set([
  "СТАРШИЙ",
  "СТАРШАЯ",
  "МЛАДШИЙ",
  "МЛАДШАЯ",
  "ПЕРВЫЙ",
  "ПЕРВАЯ",
  "ВТОРОЙ",
  "ВТОРАЯ",
  "ТРЕТИЙ",
  "ТРЕТЬЯ",
  "ВЕЛИКИЙ",
  "ВЕЛИКАЯ",
  "ПРАВЕДНЫЙ",
  "СВЯТОЙ",
]);

function extractWord(fullName: string, era: string): string | null {
  const cleaned = fullName.replace(/\(.*?\)/g, " ").trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  // «Исаак Исраэли Старший» → «Исраэли»: the epithet is not a guessable name.
  while (parts.length > 1 && TRAILING_EPITHETS.has(normalizeRussianLetters(parts[parts.length - 1]))) {
    parts.pop();
  }
  if (parts.length === 0) return null;
  // «Дольче из Вормса»: the last word is a city in the genitive case, not a name.
  if (parts.length > 1 && parts[parts.length - 2].toLowerCase() === "из") return null;
  const raw = parts[parts.length - 1];
  if (!/^[А-ЯЁа-яё]+$/.test(raw)) return null; // no hyphens, latin, digits
  const word = normalizeRussianLetters(raw);
  if (TRAILING_EPITHETS.has(word)) return null;
  if (word.length < MIN_WORD_LEN || word.length > MAX_WORD_LEN) return null;
  // Toponymic epithets ("Александрийский") of ancient/medieval figures are not surnames.
  if ((era === "Древний мир" || era === "Средние века") && /(СКИЙ|СКАЯ|ЦКИЙ)$/.test(word)) {
    return null;
  }
  // Must contain at least 3 distinct letters so the board is a real puzzle.
  if (new Set(word.split("")).size < 3) return null;
  return word;
}

/** Masks any token that shares a stem with the answer (handles Russian case endings). */
export function maskAnswerInText(text: string, answer: string): string {
  const stemLen = Math.max(4, answer.length - 2);
  const stem = answer.slice(0, Math.min(stemLen, answer.length));
  return text.replace(/[А-ЯЁа-яё]+/g, (token) => {
    const norm = normalizeRussianLetters(token);
    if (norm.length >= 4 && (norm.startsWith(stem) || norm === answer)) {
      return "▢".repeat(Math.min(token.length, 8));
    }
    return token;
  });
}

interface WheelCandidate {
  personId: string;
  fullName: string;
  answer: string;
  cardRarity: string;
  hint: WheelHint;
  quizDifficulty: number;
}

export async function listWheelCandidates(minDifficulty = 1): Promise<WheelCandidate[]> {
  const cacheKey = minDifficulty >= 4 ? "wheel:candidates:hard" : "wheel:candidates";
  return ttlCache(cacheKey, 15 * 60 * 1000, async () => {
    const rows = await db
      .select({
        id: persons.id,
        fullName: persons.fullName,
        era: persons.era,
        profession: persons.profession,
        primaryCategory: persons.primaryCategory,
        birthYear: persons.birthYear,
        deathYear: persons.deathYear,
        mainAchievement: persons.mainAchievement,
        verificationStatus: persons.verificationStatus,
        publicationStatus: persons.publicationStatus,
        cardRarity: personGameMetadata.cardRarity,
        quizDifficulty: persons.quizDifficulty,
      })
      .from(persons)
      .leftJoin(personGameMetadata, eq(personGameMetadata.personId, persons.id))
      .where(
        and(
          eq(persons.publicationStatus, "published"),
          eq(persons.verificationStatus, "Подтверждено")
        )
      )
      .all();

    const out: WheelCandidate[] = [];
    for (const r of rows) {
      if ((r.quizDifficulty ?? 1) < minDifficulty) continue;
      const answer = extractWord(r.fullName, r.era);
      if (!answer) continue;
      const death = (r.deathYear ?? "").trim();
      const lifespan = death && death !== "—" ? `${r.birthYear} — ${death}` : `род. ${r.birthYear}`;
      out.push({
        personId: r.id,
        fullName: r.fullName,
        answer,
        cardRarity: r.cardRarity ?? "Классическая",
        quizDifficulty: r.quizDifficulty ?? 1,
        hint: {
          profession: maskAnswerInText(r.profession, answer),
          era: r.era,
          lifespan,
          category: r.primaryCategory,
          achievement: maskAnswerInText(r.mainAchievement, answer),
        },
      });
    }
    return out;
  });
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function pickRandom<T>(arr: T[], count: number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, count);
}

async function loadOwnedSession(sessionId: string, userId: string | null, guestToken: string | null) {
  const session = await db.select().from(gameSessions).where(eq(gameSessions.id, sessionId)).get();
  if (!session || session.mode !== WHEEL_MODE) throw new Error("SESSION_NOT_FOUND");
  if (session.userId) {
    if (!userId || userId !== session.userId) throw new Error("SESSION_FORBIDDEN");
  } else if (session.guestToken) {
    if (!guestToken || guestToken !== session.guestToken) throw new Error("SESSION_FORBIDDEN");
  } else {
    throw new Error("SESSION_FORBIDDEN");
  }
  const state = JSON.parse(session.questionPayloadJson) as WheelState;
  if (!state || state.version !== 1 || !Array.isArray(state.rounds)) {
    throw new Error("SESSION_CORRUPTED");
  }
  return { session, state };
}

function toClientState(
  session: { id: string; status: string; currentIndex: number; score: number; correctCount: number },
  state: WheelState
): WheelClientState {
  const idx = Math.min(session.currentIndex, state.rounds.length - 1);
  const r = state.rounds[idx];
  const over = r.status !== "playing";
  return {
    sessionId: session.id,
    status: session.status === "completed" ? "completed" : "active",
    phase: state.phase,
    roundIndex: idx,
    totalRounds: state.rounds.length,
    totalScore: session.score,
    roundsWon: session.correctCount,
    pendingSector: state.pendingSector,
    lastSector: state.lastSector,
    round: {
      board: r.answer.split("").map((ch, i) => (over || r.opened[i] ? ch : null)),
      length: r.answer.length,
      hint: r.hint,
      guessedLetters: r.guessedLetters,
      wrongLetters: r.wrongLetters,
      lives: r.lives,
      maxLives: WHEEL_LIVES_PER_ROUND,
      roundScore: r.roundScore,
      status: r.status,
      solvedBy: r.solvedBy,
      reveal: over
        ? { answer: r.answer, fullName: r.fullName, personId: r.personId, cardRarity: r.cardRarity }
        : null,
    },
    history: state.rounds.map((round, i) => {
      const done = round.status !== "playing" && i <= idx;
      return {
        status: i <= idx ? round.status : "playing",
        roundScore: done && round.status === "won" ? round.roundScore : 0,
        fullName: done ? round.fullName : null,
        personId: done ? round.personId : null,
      };
    }),
  };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export async function createWheelGame(params: {
  userId: string | null;
  guestToken: string | null;
  rounds?: number;
  monthlyHard?: boolean;
}) {
  const roundsCount = Math.max(1, Math.min(5, params.rounds ?? WHEEL_ROUNDS_PER_GAME));
  const candidates = await listWheelCandidates(params.monthlyHard ? 4 : 1);
  // Avoid two rounds with the same word.
  const seen = new Set<string>();
  const unique = pickRandom(candidates, candidates.length).filter((c) => {
    if (seen.has(c.answer)) return false;
    seen.add(c.answer);
    return true;
  });
  const picked = unique.slice(0, roundsCount);
  if (picked.length === 0) throw new Error(params.monthlyHard ? "NO_HARD_WHEEL_CONTENT" : "NO_WHEEL_CONTENT");

  const state: WheelState = {
    version: 1,
    rounds: picked.map((c) => ({
      personId: c.personId,
      fullName: c.fullName,
      answer: c.answer,
      cardRarity: c.cardRarity,
      hint: c.hint,
      opened: c.answer.split("").map(() => false),
      guessedLetters: [],
      wrongLetters: [],
      lives: WHEEL_LIVES_PER_ROUND,
      roundScore: 0,
      status: "playing",
      solvedBy: null,
    })),
    phase: "spin",
    pendingSector: null,
    lastSector: null,
    totalSpins: 0,
  };

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const session = {
    id,
    userId: params.userId,
    guestToken: params.guestToken,
    mode: WHEEL_MODE,
    configJson: JSON.stringify({
      mode: WHEEL_MODE,
      rounds: picked.length,
      monthlyHard: Boolean(params.monthlyHard),
      minDifficulty: params.monthlyHard ? 4 : 1,
    }),
    questionPayloadJson: JSON.stringify(state),
    currentIndex: 0,
    score: 0,
    maxScore: picked.length * WHEEL_NOMINAL_MAX_PER_ROUND,
    correctCount: 0,
    totalQuestions: picked.length,
    status: "active",
    startedAt: now,
    completedAt: null,
  };
  await db.insert(gameSessions).values(session).run();

  if (params.monthlyHard) {
    try {
      await claimMonthlyWheelAttempt({
        userId: params.userId,
        guestToken: params.guestToken,
        sessionId: id,
      });
    } catch (err) {
      await db.delete(gameSessions).where(eq(gameSessions.id, id)).run();
      throw err;
    }
  }

  await trackEvent({
    eventName: "game_started",
    userId: params.userId,
    guestToken: params.guestToken,
    sessionId: id,
    mode: WHEEL_MODE,
    metadata: { rounds: picked.length, monthlyHard: Boolean(params.monthlyHard) },
  });

  return toClientState(session, state);
}

export async function getWheelGame(params: {
  sessionId: string;
  userId: string | null;
  guestToken: string | null;
}) {
  const { session, state } = await loadOwnedSession(params.sessionId, params.userId, params.guestToken);
  return toClientState(session, state);
}

export type WheelAction =
  | { type: "spin" }
  | { type: "letter"; letter: string }
  | { type: "open"; position: number }
  | { type: "word"; word: string }
  | { type: "next" };

export async function applyWheelAction(params: {
  sessionId: string;
  userId: string | null;
  guestToken: string | null;
  action: WheelAction;
  /** Test-only hook: force the spin outcome. Never wired to the HTTP API. */
  forceSectorIndex?: number;
}): Promise<{ state: WheelClientState; events: WheelActionEvent[] }> {
  const { session, state } = await loadOwnedSession(params.sessionId, params.userId, params.guestToken);
  if (session.status !== "active") throw new Error("SESSION_NOT_ACTIVE");

  const roundIdx = session.currentIndex;
  const round = state.rounds[roundIdx];
  if (!round) throw new Error("ROUND_NOT_FOUND");

  const events: WheelActionEvent[] = [];
  let sessionScore = session.score;
  let correctCount = session.correctCount;
  let currentIndex = session.currentIndex;
  let status: "active" | "completed" = "active";
  let completedAt: string | null = null;
  let gameFinished = false;
  const now = new Date().toISOString();

  const revealLetter = (letter: string): number => {
    let count = 0;
    round.answer.split("").forEach((ch, i) => {
      if (ch === letter && !round.opened[i]) {
        round.opened[i] = true;
        count++;
      }
    });
    if (!round.guessedLetters.includes(letter)) round.guessedLetters.push(letter);
    return count;
  };

  const finishRound = async (won: boolean, solvedBy: "letters" | "word" | null) => {
    round.status = won ? "won" : "lost";
    round.solvedBy = won ? solvedBy : null;
    if (won) {
      round.roundScore += WHEEL_SOLVE_BONUS;
      sessionScore += round.roundScore;
      correctCount += 1;
    } else {
      // A lost round banks nothing; show 0 so the scoreboard matches the total.
      round.roundScore = 0;
    }
    state.pendingSector = null;
    const isLast = roundIdx >= state.rounds.length - 1;
    state.phase = isLast ? "finished" : "round_over";
    if (isLast) {
      status = "completed";
      gameFinished = true;
      completedAt = now;
      // Mark every round as answered so leaderboard/profile accuracy
      // (correctCount / min(currentIndex, totalQuestions)) never exceeds 100 %.
      currentIndex = state.rounds.length;
    }

    await db
      .insert(gameAnswers)
      .values({
        id: crypto.randomUUID(),
        sessionId: session.id,
        questionIndex: roundIdx,
        questionId: `WHEEL-${round.personId}`,
        personId: round.personId,
        submittedPayloadJson: JSON.stringify({
          guessedLetters: round.guessedLetters,
          wrongLetters: round.wrongLetters,
          solvedBy,
        }),
        isCorrect: won,
        hintsUsed: 0,
        pointsAwarded: won ? round.roundScore : 0,
        timeMs: 0,
        answeredAt: now,
      })
      .run();

    let unlockedCard: WheelActionEvent["unlockedCard"] = null;
    const ownerKey = session.userId
      ? `user:${session.userId}`
      : session.guestToken
        ? `guest:${session.guestToken}`
        : null;
    if (won && ownerKey) {
      const existing = await db
        .select()
        .from(userCollection)
        .where(and(eq(userCollection.ownerKey, ownerKey), eq(userCollection.personId, round.personId)))
        .get();
      if (!existing) {
        await db
          .insert(userCollection)
          .values({
            id: crypto.randomUUID(),
            ownerKey,
            userId: session.userId,
            guestToken: session.guestToken,
            personId: round.personId,
            rarity: round.cardRarity,
            unlockedVia: WHEEL_MODE,
            unlockedAt: now,
          })
          .run();
        await trackEvent({
          eventName: "card_unlocked",
          userId: session.userId,
          guestToken: session.guestToken,
          sessionId: session.id,
          mode: WHEEL_MODE,
          personId: round.personId,
          metadata: { rarity: round.cardRarity },
        });
        unlockedCard = {
          personId: round.personId,
          personName: round.fullName,
          rarity: round.cardRarity,
          isNew: true,
        };
      }
    }

    events.push({
      type: won ? "round_won" : "round_lost",
      points: won ? round.roundScore : 0,
      unlockedCard,
    });

    trackEvent({
      eventName: "riddle_answered",
      userId: session.userId,
      guestToken: session.guestToken,
      sessionId: session.id,
      mode: WHEEL_MODE,
      personId: round.personId,
      metadata: { isCorrect: won, pointsAwarded: won ? round.roundScore : 0, solvedBy },
    });
    if (isLast) {
      trackEvent({
        eventName: "game_completed",
        userId: session.userId,
        guestToken: session.guestToken,
        sessionId: session.id,
        mode: WHEEL_MODE,
        metadata: {
          score: sessionScore,
          maxScore: session.maxScore,
          correctCount,
          totalQuestions: session.totalQuestions,
        },
      });
    }
  };

  const loseLife = async () => {
    round.lives = Math.max(0, round.lives - 1);
    if (round.lives <= 0) await finishRound(false, null);
  };

  const allOpened = () => round.opened.every(Boolean);

  const action = params.action;
  switch (action.type) {
    case "spin": {
      if (state.phase !== "spin") throw new Error("PHASE_MISMATCH");
      const sectorIndex =
        typeof params.forceSectorIndex === "number"
          ? ((params.forceSectorIndex % WHEEL_SECTORS.length) + WHEEL_SECTORS.length) %
            WHEEL_SECTORS.length
          : crypto.randomInt(WHEEL_SECTORS.length);
      const sector = WHEEL_SECTORS[sectorIndex];
      state.totalSpins += 1;
      state.lastSector = sectorIndex;
      events.push({ type: "spin", sectorIndex });
      if (sector.kind === "bankrupt") {
        events.push({ type: "bankrupt", points: -round.roundScore });
        round.roundScore = 0;
        state.pendingSector = null;
        state.phase = "spin";
      } else if (sector.kind === "zero") {
        events.push({ type: "zero" });
        state.pendingSector = null;
        state.phase = "spin";
        await loseLife();
      } else if (sector.kind === "plus") {
        state.pendingSector = sectorIndex;
        state.phase = "plus";
      } else {
        state.pendingSector = sectorIndex;
        state.phase = "letter";
      }
      break;
    }
    case "letter": {
      if (state.phase !== "letter" || state.pendingSector === null) throw new Error("PHASE_MISMATCH");
      const letter = normalizeRussianLetters(action.letter);
      if (letter.length !== 1) throw new Error("INVALID_LETTER");
      if (round.guessedLetters.includes(letter) || round.wrongLetters.includes(letter)) {
        throw new Error("LETTER_ALREADY_USED");
      }
      const sector = WHEEL_SECTORS[state.pendingSector];
      state.pendingSector = null;
      state.phase = "spin";
      const count = revealLetter(letter);
      if (count > 0) {
        let points: number;
        if (sector.kind === "double") {
          // (score + 20·n) × 2, but the doubling itself is capped so repeated
          // «×2» hits cannot grow the score exponentially (XP / leaderboard).
          const base = round.roundScore + WHEEL_DOUBLE_BASE * count;
          points = WHEEL_DOUBLE_BASE * count + Math.min(base, WHEEL_DOUBLE_MAX_GAIN);
          round.roundScore += points;
        } else {
          points = sector.value * count;
          round.roundScore += points;
        }
        events.push({ type: "letter_hit", letter, count, points });
        if (allOpened()) await finishRound(true, "letters");
      } else {
        round.guessedLetters = round.guessedLetters.filter((l) => l !== letter);
        round.wrongLetters.push(letter);
        events.push({ type: "letter_miss", letter });
        await loseLife();
      }
      break;
    }
    case "open": {
      if (state.phase !== "plus") throw new Error("PHASE_MISMATCH");
      const pos = action.position;
      if (!Number.isInteger(pos) || pos < 0 || pos >= round.answer.length) {
        throw new Error("INVALID_POSITION");
      }
      if (round.opened[pos]) throw new Error("POSITION_ALREADY_OPEN");
      const letter = round.answer[pos];
      const count = revealLetter(letter);
      state.pendingSector = null;
      state.phase = "spin";
      events.push({ type: "plus_opened", letter, count });
      if (allOpened()) await finishRound(true, "letters");
      break;
    }
    case "word": {
      if (state.phase !== "spin" && state.phase !== "letter") throw new Error("PHASE_MISMATCH");
      const guess = normalizeRussianLetters(action.word);
      if (guess.length < 2) throw new Error("INVALID_WORD");
      if (guess === round.answer) {
        const hidden = round.opened.filter((o) => !o).length;
        const points = hidden * WHEEL_WORD_BONUS_PER_HIDDEN;
        round.roundScore += points;
        round.opened = round.opened.map(() => true);
        events.push({ type: "word_correct", points, count: hidden });
        await finishRound(true, "word");
      } else {
        events.push({ type: "word_wrong" });
        round.roundScore = 0;
        round.lives = 0;
        await finishRound(false, null);
      }
      break;
    }
    case "next": {
      if (state.phase !== "round_over") throw new Error("PHASE_MISMATCH");
      currentIndex = roundIdx + 1;
      state.phase = "spin";
      state.pendingSector = null;
      state.lastSector = null;
      events.push({ type: "next_round" });
      break;
    }
    default:
      throw new Error("INVALID_ACTION");
  }

  await db
    .update(gameSessions)
    .set({
      questionPayloadJson: JSON.stringify(state),
      currentIndex,
      score: sessionScore,
      correctCount,
      status,
      completedAt,
    })
    .where(eq(gameSessions.id, session.id))
    .run();

  if (gameFinished) {
    try {
      const cfg = JSON.parse(session.configJson) as { monthlyHard?: boolean };
      if (cfg.monthlyHard) {
        await finalizeMonthlyWheelAttempt({
          sessionId: session.id,
          userId: session.userId,
          roundsWon: correctCount,
          totalRounds: state.rounds.length,
        });
      }
    } catch {
      // Prize recording must not break the completed game response.
    }
  }

  return {
    state: toClientState(
      { id: session.id, status, currentIndex, score: sessionScore, correctCount },
      state
    ),
    events,
  };
}
