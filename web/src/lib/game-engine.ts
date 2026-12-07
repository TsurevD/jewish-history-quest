import crypto from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import {
  db,
  gameAnswers,
  gameSessions,
  personGameMetadata,
  persons,
  quests,
  riddles,
  userCollection,
} from "@/db";
import { trackEvent } from "@/lib/analytics";
import { getReadyVisualsMap } from "@/lib/media";

export type GameMode =
  | "classic"
  | "detective"
  | "timeline"
  | "who_among_them"
  | "geo"
  | "pilot_quest";

export interface StartGameConfig {
  mode: GameMode;
  era?: string;
  category?: string;
  difficulty?: number;
  count?: number;
  questId?: string;
}

interface ServerQuestionBase {
  questionId: string;
  kind: "choice" | "detective" | "timeline" | "pilot_quest";
  personId: string | null;
  personName?: string;
  era?: string;
  category?: string;
  cardRarity?: string;
  prompt: string;
  intro?: string;
  situation?: string;
  options?: string[];
  clues?: string[]; // detective or pilot quest progressive hints
  timelineItems?: Array<{
    personId: string;
    fullName: string;
    profession: string;
    eraSortYear: number;
    lifespan: string;
  }>;
  correctOptionIndex?: number;
  correctAnswer: string;
  explanation: string;
  littleKnownFact?: string;
  originConfirmation?: string;
  maxPoints: number;
  visualUrl?: string | null;
}

export interface ClientQuestion {
  index: number;
  questionId: string;
  kind: "choice" | "detective" | "timeline" | "pilot_quest";
  prompt: string;
  intro?: string;
  situation?: string;
  options?: string[];
  clues?: string[];
  timelineItems?: Array<{
    personId: string;
    fullName: string;
    profession: string;
  }>;
  maxPoints: number;
  visualUrl?: string | null;
  metaLabel?: string;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const COMMON_NAME_TOKENS = new Set([
  "великий",
  "младший",
  "старший",
  "римский",
  "первый",
  "второй",
  "александр",
  "александра",
  "иосиф",
  "йосеф",
  "давид",
  "дэвид",
  "авраам",
  "соломон",
  "самуил",
  "самуэль",
  "исаак",
  "ицхак",
  "мария",
  "елена",
  "михаил",
  "роберт",
  "альберт",
  "генрих",
  "карл",
  "людвиг",
  "джозеф",
  "артур",
  "мартин",
  "борис",
  "виктор",
  "эдуард",
  "франц",
  "альфред",
  "антон",
  "георг",
  "герман",
  "николай",
  "павел",
  "ричард",
  "стефан",
  "уильям",
  "эмиль",
  "якоб",
  "яков",
  "юлиус",
  "иегуда",
  "иехуда",
  "моше",
  "хаим",
  "рабби",
  "бенджамин",
  "джеймс",
  "томас",
  "чарльз",
  "фредерик",
  "генри",
]);

function isMentionedInTexts(candidateName: string, loweredText: string): boolean {
  if (!loweredText) return false;
  const tokens = candidateName.toLowerCase().match(/[а-яёa-z]{5,}/gi) ?? [];
  for (const tok of tokens) {
    if (COMMON_NAME_TOKENS.has(tok)) continue;
    const stem = tok.slice(0, Math.max(5, tok.length - 2));
    if (loweredText.includes(stem)) return true;
  }
  return false;
}

function loadPublishedDistractorsByPerson(): Map<string, string[]> {
  const rows = db
    .select({
      personId: riddles.personId,
      optionsJson: riddles.optionsJson,
      correctAnswer: riddles.correctAnswer,
    })
    .from(riddles)
    .where(eq(riddles.publicationStatus, "published"))
    .all();

  const map = new Map<string, Set<string>>();
  for (const row of rows) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(row.optionsJson);
    } catch {
      continue;
    }
    if (!Array.isArray(parsed)) continue;
    let bucket = map.get(row.personId);
    if (!bucket) {
      bucket = new Set<string>();
      map.set(row.personId, bucket);
    }
    const targetLower = row.correctAnswer.trim().toLowerCase();
    for (const opt of parsed) {
      if (typeof opt !== "string") continue;
      const trimmed = opt.trim();
      if (!trimmed || trimmed.toLowerCase() === targetLower) continue;
      bucket.add(trimmed);
    }
  }

  return new Map([...map.entries()].map(([pid, set]) => [pid, [...set]]));
}

function buildCuratedPersonOptions<
  T extends {
    person: { id: string; fullName: string; era: string; primaryCategory: string };
    meta: { eraSortYear: number };
  },
>(
  target: T,
  allPersonsRows: T[],
  distractorsByPersonId: Map<string, string[]>,
  promptTexts: string[]
): { options: string[]; correctOptionIndex: number } {
  const targetName = target.person.fullName.trim();
  const seenLower = new Set<string>([targetName.toLowerCase()]);
  const loweredPrompts = promptTexts.join(" ").toLowerCase();
  const picked: string[] = [];

  const curated = shuffle(distractorsByPersonId.get(target.person.id) ?? []);
  for (const cand of curated) {
    const key = cand.toLowerCase();
    if (seenLower.has(key)) continue;
    if (isMentionedInTexts(cand, loweredPrompts)) continue;
    seenLower.add(key);
    picked.push(cand);
    if (picked.length === 3) break;
  }

  if (picked.length < 3) {
    const others = allPersonsRows.filter((r) => r.person.id !== target.person.id);
    const byProximity = (a: T, b: T) =>
      Math.abs(a.meta.eraSortYear - target.meta.eraSortYear) -
      Math.abs(b.meta.eraSortYear - target.meta.eraSortYear);

    const tiers = [
      others
        .filter(
          (r) =>
            r.person.era === target.person.era &&
            r.person.primaryCategory === target.person.primaryCategory
        )
        .sort(byProximity),
      others.filter((r) => r.person.era === target.person.era).sort(byProximity),
      others
        .filter((r) => r.person.primaryCategory === target.person.primaryCategory)
        .sort(byProximity),
      [...others].sort(byProximity),
    ];

    for (const tier of tiers) {
      for (const candRow of tier) {
        const name = candRow.person.fullName.trim();
        const key = name.toLowerCase();
        if (seenLower.has(key)) continue;
        if (isMentionedInTexts(name, loweredPrompts)) continue;
        seenLower.add(key);
        picked.push(name);
        if (picked.length === 3) break;
      }
      if (picked.length === 3) break;
    }
  }

  const options = shuffle([targetName, ...picked]);
  const correctOptionIndex = options.indexOf(targetName);
  return { options, correctOptionIndex };
}

export function sanitizeQuestionForClient(
  q: ServerQuestionBase,
  index: number
): ClientQuestion {
  return {
    index,
    questionId: q.questionId,
    kind: q.kind,
    prompt: q.prompt,
    intro: q.intro,
    situation: q.situation,
    options: q.options,
    clues: q.clues,
    timelineItems: q.timelineItems?.map((item) => ({
      personId: item.personId,
      fullName: item.fullName,
      profession: item.profession,
    })),
    maxPoints: q.maxPoints,
    visualUrl: q.visualUrl ?? null,
    metaLabel: [q.era, q.category].filter(Boolean).join(" · ") || undefined,
  };
}

export function createGameSession(params: {
  config: StartGameConfig;
  userId: string | null;
  guestToken: string | null;
}) {
  const { config, userId, guestToken } = params;
  const { byPersonId } = getReadyVisualsMap();

  const allPersonsRows = db
    .select({
      person: persons,
      meta: personGameMetadata,
    })
    .from(persons)
    .innerJoin(personGameMetadata, eq(persons.id, personGameMetadata.personId))
    .where(eq(persons.publicationStatus, "published"))
    .all();

  const personById = new Map(allPersonsRows.map((r) => [r.person.id, r]));

  const filterPerson = (r: (typeof allPersonsRows)[number]) => {
    if (config.era && config.era !== "all" && r.person.era !== config.era) return false;
    if (config.category && config.category !== "all" && r.person.primaryCategory !== config.category)
      return false;
    if (config.difficulty && r.person.quizDifficulty !== config.difficulty) return false;
    return true;
  };

  let questions: ServerQuestionBase[] = [];

  if (config.mode === "classic") {
    const allRiddles = db
      .select()
      .from(riddles)
      .where(eq(riddles.publicationStatus, "published"))
      .all();

    let pool = allRiddles.filter((r) => {
      const pRow = personById.get(r.personId);
      if (!pRow) return false;
      if (config.era && config.era !== "all" && pRow.person.era !== config.era) return false;
      if (config.category && config.category !== "all" && pRow.person.primaryCategory !== config.category)
        return false;
      if (config.difficulty && r.difficulty !== config.difficulty) return false;
      return true;
    });

    if (pool.length === 0) pool = allRiddles;
    const selected = shuffle(pool).slice(0, Math.min(config.count ?? 10, 20));
    questions = selected.map((r) => {
      const pRow = personById.get(r.personId);
      return {
        questionId: r.riddleId,
        kind: "choice",
        personId: r.personId,
        personName: pRow?.person.fullName,
        era: pRow?.person.era,
        category: pRow?.person.primaryCategory,
        cardRarity: pRow?.meta.cardRarity,
        prompt: r.question,
        options: JSON.parse(r.optionsJson),
        correctOptionIndex: r.correctOptionIndex,
        correctAnswer: r.correctAnswer,
        explanation: r.explanation,
        littleKnownFact: pRow?.person.littleKnownFact,
        maxPoints: 100,
      };
    });
  } else if (config.mode === "detective") {
    let pool = allPersonsRows.filter(filterPerson);
    if (pool.length < 4) pool = allPersonsRows;
    const selected = shuffle(pool).slice(0, Math.min(config.count ?? 5, 10));
    const distractorsByPersonId = loadPublishedDistractorsByPerson();

    questions = selected.map((target) => {
      const clues: string[] = JSON.parse(target.meta.detectiveCluesJson || "[]");
      const { options, correctOptionIndex } = buildCuratedPersonOptions(
        target,
        allPersonsRows,
        distractorsByPersonId,
        clues
      );

      return {
        questionId: `DET-${target.person.id}`,
        kind: "detective",
        personId: target.person.id,
        personName: target.person.fullName,
        era: target.person.era,
        category: target.person.primaryCategory,
        cardRarity: target.meta.cardRarity,
        prompt:
          "Историческое расследование: определите личность по досье. Чем меньше улик откроете, тем больше баллов получите (100 / 70 / 40).",
        clues,
        options,
        correctOptionIndex,
        correctAnswer: target.person.fullName,
        explanation: `${target.person.fullName} (${target.meta.lifespan}) — ${target.person.mainAchievement}`,
        littleKnownFact: target.person.littleKnownFact,
        maxPoints: 100,
      };
    });
  } else if (config.mode === "who_among_them") {
    let pool = allPersonsRows.filter(filterPerson);
    if (pool.length < 4) pool = allPersonsRows;
    const selected = shuffle(pool).slice(0, Math.min(config.count ?? 8, 12));
    const distractorsByPersonId = loadPublishedDistractorsByPerson();

    questions = selected.map((target) => {
      const { options, correctOptionIndex } = buildCuratedPersonOptions(
        target,
        allPersonsRows,
        distractorsByPersonId,
        [target.meta.whoAmongThemPrompt]
      );

      return {
        questionId: `WAT-${target.person.id}`,
        kind: "choice",
        personId: target.person.id,
        personName: target.person.fullName,
        era: target.person.era,
        category: target.person.primaryCategory,
        cardRarity: target.meta.cardRarity,
        prompt: target.meta.whoAmongThemPrompt,
        options,
        correctOptionIndex,
        correctAnswer: target.person.fullName,
        explanation: `${target.person.fullName} (${target.meta.lifespan}) — ${target.person.mainAchievement}`,
        littleKnownFact: target.person.littleKnownFact,
        maxPoints: 100,
      };
    });
  } else if (config.mode === "geo") {
    let pool = allPersonsRows.filter(filterPerson);
    if (pool.length < 4) pool = allPersonsRows;
    const allRegions = [...new Set(allPersonsRows.map((r) => r.meta.geoMacroRegion))];
    const selected = shuffle(pool).slice(0, Math.min(config.count ?? 8, 12));

    questions = selected.map((target) => {
      const wrongRegions = shuffle(
        allRegions.filter((reg) => reg !== target.meta.geoMacroRegion)
      ).slice(0, 3);
      const opts = shuffle([target.meta.geoMacroRegion, ...wrongRegions]);
      const correctIdx = opts.indexOf(target.meta.geoMacroRegion);

      return {
        questionId: `GEO-${target.person.id}`,
        kind: "choice",
        personId: target.person.id,
        personName: target.person.fullName,
        era: target.person.era,
        category: target.person.primaryCategory,
        cardRarity: target.meta.cardRarity,
        prompt: `С каким историческим регионом связана биография: ${target.person.fullName} (${target.person.profession})?`,
        options: opts,
        correctOptionIndex: correctIdx,
        correctAnswer: target.meta.geoMacroRegion,
        explanation: `Место рождения: ${target.person.birthPlace} (${target.person.countryRegion}). ${target.person.mainAchievement}`,
        littleKnownFact: target.person.littleKnownFact,
        maxPoints: 100,
        visualUrl: byPersonId.get(target.person.id)?.mobileSrc ?? null,
      };
    });
  } else if (config.mode === "timeline") {
    const rounds = Math.min(config.count ?? 5, 8);
    const pool = allPersonsRows.filter(filterPerson);
    const usable = pool.length >= 4 ? pool : allPersonsRows;

    for (let i = 0; i < rounds; i++) {
      // Pick 4 persons with distinct eraSortYear
      const picked: (typeof allPersonsRows)[number][] = [];
      const seenYears = new Set<number>();
      for (const candidate of shuffle(usable)) {
        if (!seenYears.has(candidate.meta.eraSortYear)) {
          seenYears.add(candidate.meta.eraSortYear);
          picked.push(candidate);
        }
        if (picked.length === 4) break;
      }
      if (picked.length < 4) continue;

      const sorted = [...picked].sort((a, b) => a.meta.eraSortYear - b.meta.eraSortYear);
      const shuffledDisplay = shuffle(picked);

      questions.push({
        questionId: `TIME-${i + 1}-${crypto.randomBytes(2).toString("hex")}`,
        kind: "timeline",
        personId: sorted[0].person.id,
        cardRarity: sorted[0].meta.cardRarity,
        prompt: "Расположите исторических личностей в хронологическом порядке — от самой ранней эпохи к самой поздней.",
        timelineItems: shuffledDisplay.map((p) => ({
          personId: p.person.id,
          fullName: p.person.fullName,
          profession: p.person.profession,
          eraSortYear: p.meta.eraSortYear,
          lifespan: p.meta.lifespan,
        })),
        correctAnswer: sorted
          .map((p) => `${p.person.fullName} (${p.meta.lifespan})`)
          .join(" → "),
        explanation:
          "Правильная хронология: " +
          sorted
            .map((p, idx) => `${idx + 1}) ${p.person.fullName} [${p.meta.lifespan}]`)
            .join(" · "),
        maxPoints: 100,
      });
    }
  } else if (config.mode === "pilot_quest") {
    const allQuests = db
      .select()
      .from(quests)
      .where(eq(quests.publicationStatus, "published"))
      .orderBy(asc(quests.questNumber))
      .all();

    let selected = allQuests;
    if (config.questId) {
      selected = allQuests.filter((q) => q.questId === config.questId);
    } else {
      selected = shuffle(allQuests).slice(0, Math.min(config.count ?? 5, 20));
    }

    questions = selected.map((q) => {
      const pRow = q.personId ? personById.get(q.personId) : undefined;
      return {
        questionId: q.questId,
        kind: "pilot_quest",
        personId: q.personId,
        personName: pRow?.person.fullName,
        era: pRow?.person.era,
        category: pRow?.person.primaryCategory,
        cardRarity: pRow?.meta.cardRarity ?? "Редкая",
        prompt: `${q.title}: ${q.riddle}`,
        intro: q.intro,
        situation: q.situation,
        clues: JSON.parse(q.hintsJson),
        options: JSON.parse(q.optionsJson),
        correctOptionIndex: q.correctOptionIndex,
        correctAnswer: q.correctAnswer,
        explanation: q.explanation,
        littleKnownFact: q.littleKnownFact,
        originConfirmation: q.originConfirmation,
        maxPoints: 100,
      };
    });
  }

  if (questions.length === 0) {
    throw new Error("Недостаточно опубликованных данных для выбранного режима.");
  }

  const sessionId = crypto.randomUUID();
  const maxScore = questions.reduce((sum, q) => sum + q.maxPoints, 0);
  const now = new Date().toISOString();

  db.insert(gameSessions)
    .values({
      id: sessionId,
      userId,
      guestToken,
      mode: config.mode,
      configJson: JSON.stringify(config),
      questionPayloadJson: JSON.stringify(questions),
      currentIndex: 0,
      score: 0,
      maxScore,
      correctCount: 0,
      totalQuestions: questions.length,
      status: "active",
      startedAt: now,
    })
    .run();

  trackEvent({
    eventName: "game_started",
    userId,
    guestToken,
    sessionId,
    mode: config.mode,
    metadata: { totalQuestions: questions.length, era: config.era, category: config.category },
  });

  return {
    sessionId,
    mode: config.mode,
    totalQuestions: questions.length,
    maxScore,
    currentIndex: 0,
    score: 0,
    correctCount: 0,
    status: "active",
    currentQuestion: sanitizeQuestionForClient(questions[0], 0),
  };
}

export function submitGameAnswer(params: {
  sessionId: string;
  questionIndex: number;
  selectedOptionIndex?: number;
  orderedPersonIds?: string[];
  hintsUsed?: number;
  timeMs?: number;
  userId: string | null;
  guestToken: string | null;
}) {
  const session = db
    .select()
    .from(gameSessions)
    .where(eq(gameSessions.id, params.sessionId))
    .get();

  if (!session) {
    throw new Error("SESSION_NOT_FOUND");
  }

  if (session.status !== "active") {
    throw new Error("SESSION_NOT_ACTIVE");
  }

  if (params.questionIndex !== session.currentIndex) {
    throw new Error("QUESTION_INDEX_MISMATCH");
  }

  const questions: ServerQuestionBase[] = JSON.parse(session.questionPayloadJson);
  const q = questions[params.questionIndex];
  if (!q) {
    throw new Error("QUESTION_NOT_FOUND");
  }

  const hintsUsed = Math.max(0, Math.min(3, params.hintsUsed ?? 0));
  let isCorrect = false;
  let pointsAwarded = 0;

  if (q.kind === "timeline") {
    const submittedOrder = params.orderedPersonIds ?? [];
    const expectedOrder = [...(q.timelineItems ?? [])]
      .sort((a, b) => a.eraSortYear - b.eraSortYear)
      .map((item) => item.personId);

    const exactMatches = expectedOrder.filter(
      (id, idx) => submittedOrder[idx] === id
    ).length;

    if (exactMatches === expectedOrder.length && expectedOrder.length > 0) {
      isCorrect = true;
      pointsAwarded = 100;
    } else if (exactMatches >= 2) {
      isCorrect = false;
      pointsAwarded = 40;
    } else {
      isCorrect = false;
      pointsAwarded = 0;
    }
  } else {
    isCorrect = params.selectedOptionIndex === q.correctOptionIndex;
    if (isCorrect) {
      if (q.kind === "pilot_quest") {
        const table = [100, 70, 40, 20];
        pointsAwarded = table[Math.min(hintsUsed, 3)] ?? 20;
      } else if (q.kind === "detective") {
        // Clue 1 is shown initially (hintsUsed = 0 -> 100 pts, 1 extra -> 70, 2 extra -> 40)
        const table = [100, 70, 40];
        pointsAwarded = table[Math.min(hintsUsed, 2)] ?? 40;
      } else {
        pointsAwarded = 100;
      }
    }
  }

  const now = new Date().toISOString();
  const nextIndex = session.currentIndex + 1;
  const isCompleted = nextIndex >= session.totalQuestions;
  const newScore = session.score + pointsAwarded;
  const newCorrectCount = session.correctCount + (isCorrect ? 1 : 0);

  db.insert(gameAnswers)
    .values({
      id: crypto.randomUUID(),
      sessionId: session.id,
      questionIndex: params.questionIndex,
      questionId: q.questionId,
      personId: q.personId,
      submittedPayloadJson: JSON.stringify({
        selectedOptionIndex: params.selectedOptionIndex,
        orderedPersonIds: params.orderedPersonIds,
      }),
      isCorrect,
      hintsUsed,
      pointsAwarded,
      timeMs: params.timeMs ?? 0,
      answeredAt: now,
    })
    .run();

  db.update(gameSessions)
    .set({
      currentIndex: nextIndex,
      score: newScore,
      correctCount: newCorrectCount,
      status: isCompleted ? "completed" : "active",
      completedAt: isCompleted ? now : null,
    })
    .where(eq(gameSessions.id, session.id))
    .run();

  // Unlock collectible card on correct answer
  let unlockedCard: {
    personId: string;
    personName: string;
    rarity: string;
    isNew: boolean;
  } | null = null;

  const ownerKey = params.userId
    ? `user:${params.userId}`
    : params.guestToken
      ? `guest:${params.guestToken}`
      : session.userId
        ? `user:${session.userId}`
        : session.guestToken
          ? `guest:${session.guestToken}`
          : null;

  if (isCorrect && q.personId && ownerKey) {
    const existing = db
      .select()
      .from(userCollection)
      .where(
        and(
          eq(userCollection.ownerKey, ownerKey),
          eq(userCollection.personId, q.personId)
        )
      )
      .get();

    const rarity = q.cardRarity ?? "Классическая";
    if (!existing) {
      db.insert(userCollection)
        .values({
          id: crypto.randomUUID(),
          ownerKey,
          userId: params.userId ?? session.userId,
          guestToken: params.guestToken ?? session.guestToken,
          personId: q.personId,
          rarity,
          unlockedVia: session.mode,
          unlockedAt: now,
        })
        .run();

      trackEvent({
        eventName: "card_unlocked",
        userId: params.userId ?? session.userId,
        guestToken: params.guestToken ?? session.guestToken,
        sessionId: session.id,
        mode: session.mode,
        personId: q.personId,
        metadata: { rarity },
      });

      unlockedCard = {
        personId: q.personId,
        personName: q.personName ?? q.correctAnswer,
        rarity,
        isNew: true,
      };
    }
  }

  trackEvent({
    eventName: "riddle_answered",
    userId: params.userId ?? session.userId,
    guestToken: params.guestToken ?? session.guestToken,
    sessionId: session.id,
    mode: session.mode,
    personId: q.personId,
    metadata: { isCorrect, pointsAwarded, hintsUsed },
  });

  if (isCompleted) {
    trackEvent({
      eventName: "game_completed",
      userId: params.userId ?? session.userId,
      guestToken: params.guestToken ?? session.guestToken,
      sessionId: session.id,
      mode: session.mode,
      metadata: {
        score: newScore,
        maxScore: session.maxScore,
        correctCount: newCorrectCount,
        totalQuestions: session.totalQuestions,
      },
    });
  }

  return {
    isCorrect,
    pointsAwarded,
    correctOptionIndex: q.correctOptionIndex,
    correctAnswer: q.correctAnswer,
    explanation: q.explanation,
    littleKnownFact: q.littleKnownFact ?? null,
    originConfirmation: q.originConfirmation ?? null,
    personId: q.personId,
    unlockedCard,
    session: {
      sessionId: session.id,
      mode: session.mode,
      currentIndex: nextIndex,
      score: newScore,
      maxScore: session.maxScore,
      correctCount: newCorrectCount,
      totalQuestions: session.totalQuestions,
      status: isCompleted ? "completed" : "active",
    },
    nextQuestion: isCompleted
      ? null
      : sanitizeQuestionForClient(questions[nextIndex], nextIndex),
  };
}
