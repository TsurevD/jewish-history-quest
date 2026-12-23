import { withBasePath } from "@/lib/runtime-mode";

const CATALOG_PAGE_SIZE = 36;
const RARITY_ORDER = ["Архивная редкость", "Эпическая", "Редкая", "Классическая"] as const;
import {
  WHEEL_DOUBLE_BASE,
  WHEEL_DOUBLE_MAX_GAIN,
  WHEEL_LIVES_PER_ROUND,
  WHEEL_ROUNDS_PER_GAME,
  WHEEL_SECTORS,
  WHEEL_SOLVE_BONUS,
  WHEEL_WORD_BONUS_PER_HIDDEN,
  normalizeRussianLetters,
} from "@/lib/wheel-sectors";

type Visual = {
  mobileSrc: string;
  thumbSrc: string;
  isAiReconstruction: boolean;
};

type CatalogPerson = {
  id: string;
  fullName: string;
  alternativeNames: string[];
  lifespan: string;
  birthPlace: string;
  countryRegion: string;
  era: string;
  eraSortYear: number;
  profession: string;
  primaryCategory: string;
  mainAchievement: string;
  cardRarity: string;
  quizDifficulty: number;
  visual: Visual | null;
};

type PlayPerson = {
  id: string;
  fullName: string;
  lifespan: string;
  birthPlace: string;
  countryRegion: string;
  geoMacroRegion: string;
  era: string;
  eraSortYear: number;
  profession: string;
  primaryCategory: string;
  mainAchievement: string;
  littleKnownFact: string;
  quizDifficulty: number;
  cardRarity: string;
  jewishOriginConfirmation: string;
  visual: Visual | null;
  detectiveClues: string[];
  whoAmongThemPrompt: string;
};

type Riddle = {
  riddleId: string;
  personId: string;
  angle: string;
  question: string;
  options: string[];
  correctOptionIndex: number;
  correctAnswer: string;
  explanation: string;
  difficulty: number;
};

type CatalogBundle = { personCount: number; items: CatalogPerson[] };
type PlayPersonsBundle = { personCount: number; persons: PlayPerson[] };
type RiddlesBundle = { riddleCount: number; riddles: Riddle[] };
type PlayBundle = { personCount: number; riddleCount: number; persons: PlayPerson[]; riddles: Riddle[] };

type ServerQuestion = {
  questionId: string;
  kind: "choice" | "detective" | "timeline" | "pilot_quest";
  personId: string | null;
  prompt: string;
  intro?: string;
  options?: string[];
  clues?: string[];
  timelineItems?: Array<{ personId: string; fullName: string; profession: string; eraSortYear: number; lifespan: string }>;
  correctOptionIndex?: number;
  correctAnswer: string;
  explanation: string;
  littleKnownFact?: string;
  originConfirmation?: string;
  maxPoints: number;
  visualUrl?: string | null;
  timeLimitSec?: number;
  era?: string;
  category?: string;
};

type GameSession = {
  sessionId: string;
  mode: string;
  questions: ServerQuestion[];
  currentIndex: number;
  score: number;
  maxScore: number;
  correctCount: number;
  livesRemaining: number | null;
  status: "active" | "completed";
  dailyDate: string | null;
};

type WheelRound = {
  personId: string;
  fullName: string;
  answer: string;
  cardRarity: string;
  hint: { profession: string; era: string; lifespan: string; category: string; achievement: string };
  opened: boolean[];
  guessedLetters: string[];
  wrongLetters: string[];
  lives: number;
  roundScore: number;
  status: "playing" | "won" | "lost";
  solvedBy: "letters" | "word" | null;
};

type WheelSession = {
  sessionId: string;
  status: "active" | "completed";
  phase: "spin" | "letter" | "plus" | "round_over" | "finished";
  roundIndex: number;
  pendingSector: number | null;
  lastSector: number | null;
  totalScore: number;
  roundsWon: number;
  rounds: WheelRound[];
};

const PROGRESS_KEY = "jhq_static_demo_progress_v1";
const SESSIONS_KEY = "jhq_static_demo_sessions_v1";
const WHEEL_KEY = "jhq_static_demo_wheel_v1";
const COLLECTION_KEY = "jhq_static_demo_collection_v1";

let catalogPromise: Promise<CatalogBundle> | null = null;
let playPersonsPromise: Promise<PlayPersonsBundle> | null = null;
let riddlesPromise: Promise<RiddlesBundle> | null = null;
let playPromise: Promise<PlayBundle> | null = null;
const personDetailCache = new Map<string, Promise<unknown>>();

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function readStore<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeStore(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore quota */
  }
}

async function loadJson<T>(path: string, errorMessage: string): Promise<T> {
  const res = await fetch(withBasePath(path));
  if (!res.ok) throw new Error(errorMessage);
  return (await res.json()) as T;
}

async function loadCatalog(): Promise<CatalogBundle> {
  if (!catalogPromise) {
    catalogPromise = loadJson<CatalogBundle>("/demo-data/catalog.json", "Не удалось загрузить каталог личностей");
  }
  return catalogPromise;
}

async function loadPlayPersons(): Promise<PlayPersonsBundle> {
  if (!playPersonsPromise) {
    playPersonsPromise = loadJson<PlayPersonsBundle>("/demo-data/play.json", "Не удалось загрузить демо-базу квиза");
  }
  return playPersonsPromise;
}

async function loadRiddles(): Promise<RiddlesBundle> {
  if (!riddlesPromise) {
    riddlesPromise = loadJson<RiddlesBundle>("/demo-data/riddles.json", "Не удалось загрузить банк загадок");
  }
  return riddlesPromise;
}

async function loadPlayBundle(): Promise<PlayBundle> {
  if (!playPromise) {
    playPromise = Promise.all([loadPlayPersons(), loadRiddles()]).then(([play, riddles]) => ({
      personCount: play.personCount,
      riddleCount: riddles.riddleCount,
      persons: play.persons,
      riddles: riddles.riddles,
    }));
  }
  return playPromise;
}

async function loadPersonDetail(id: string): Promise<unknown | null> {
  if (!personDetailCache.has(id)) {
    personDetailCache.set(
      id,
      fetch(withBasePath(`/demo-data/persons/${encodeURIComponent(id)}.json`)).then(async (res) => {
        if (res.status === 404) return null;
        if (!res.ok) throw new Error("Не удалось загрузить досье");
        return res.json();
      })
    );
  }
  return personDetailCache.get(id) ?? null;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function catalogItem(p: CatalogPerson) {
  return {
    id: p.id,
    fullName: p.fullName,
    lifespan: p.lifespan,
    era: p.era,
    profession: p.profession,
    primaryCategory: p.primaryCategory,
    mainAchievement: p.mainAchievement.length > 220 ? `${p.mainAchievement.slice(0, 217).trimEnd()}…` : p.mainAchievement,
    cardRarity: p.cardRarity,
    visual: p.visual
      ? { mobileSrc: p.visual.mobileSrc, thumbSrc: p.visual.thumbSrc, isAiReconstruction: p.visual.isAiReconstruction }
      : null,
  };
}

function filterPersons(persons: CatalogPerson[], params: URLSearchParams): CatalogPerson[] {
  let list = [...persons];
  const q = (params.get("q") || "").trim().toLowerCase();
  if (q) {
    list = list.filter(
      (p) =>
        p.fullName.toLowerCase().includes(q) ||
        p.alternativeNames.some((n) => n.toLowerCase().includes(q)) ||
        p.profession.toLowerCase().includes(q) ||
        p.mainAchievement.toLowerCase().includes(q) ||
        p.birthPlace.toLowerCase().includes(q) ||
        p.countryRegion.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q)
    );
  }
  const era = params.get("era");
  if (era && era !== "all") list = list.filter((p) => p.era === era);
  const category = params.get("category");
  if (category && category !== "all") list = list.filter((p) => p.primaryCategory === category);
  const rarity = params.get("rarity");
  if (rarity && rarity !== "all") list = list.filter((p) => p.cardRarity === rarity);
  const difficulty = params.get("difficulty");
  if (difficulty && /^[1-5]$/.test(difficulty)) list = list.filter((p) => p.quizDifficulty === Number(difficulty));
  if (params.get("hasPortrait") === "true") list = list.filter((p) => p.visual);
  const sort = params.get("sort") || "featured";
  const rarityRank = (r: string) => {
    const idx = RARITY_ORDER.indexOf(r as (typeof RARITY_ORDER)[number]);
    return idx === -1 ? 99 : idx;
  };
  switch (sort) {
    case "era_desc":
      list.sort((a, b) => b.eraSortYear - a.eraSortYear);
      break;
    case "name_asc":
      list.sort((a, b) => a.fullName.localeCompare(b.fullName, "ru"));
      break;
    case "difficulty_desc":
      list.sort((a, b) => b.quizDifficulty - a.quizDifficulty || a.eraSortYear - b.eraSortYear);
      break;
    case "rarity":
      list.sort((a, b) => rarityRank(a.cardRarity) - rarityRank(b.cardRarity) || a.eraSortYear - b.eraSortYear);
      break;
    case "era_asc":
      list.sort((a, b) => a.eraSortYear - b.eraSortYear || a.fullName.localeCompare(b.fullName, "ru"));
      break;
    default:
      list.sort(
        (a, b) =>
          (a.visual ? 0 : 1) - (b.visual ? 0 : 1) ||
          a.eraSortYear - b.eraSortYear ||
          a.fullName.localeCompare(b.fullName, "ru")
      );
  }
  return list;
}

function clientQuestion(q: ServerQuestion, index: number) {
  return {
    index,
    questionId: q.questionId,
    kind: q.kind,
    prompt: q.prompt,
    intro: q.intro,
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
    timeLimitSec: q.timeLimitSec,
  };
}

function pickPersons(persons: PlayPerson[], body: { era?: string; category?: string; difficulty?: number }) {
  return persons.filter((p) => {
    if (body.era && body.era !== "all" && p.era !== body.era) return false;
    if (body.category && body.category !== "all" && p.primaryCategory !== body.category) return false;
    if (body.difficulty && p.quizDifficulty !== body.difficulty) return false;
    return true;
  });
}

function buildQuestions(bundle: PlayBundle, body: Record<string, unknown>): { questions: ServerQuestion[]; dailyDate: string | null } {
  const mode = String(body.mode || "classic");
  const pool = pickPersons(bundle.persons, {
    era: typeof body.era === "string" ? body.era : undefined,
    category: typeof body.category === "string" ? body.category : undefined,
    difficulty: typeof body.difficulty === "number" ? body.difficulty : undefined,
  });
  const persons = pool.length ? pool : bundle.persons;
  const riddles = bundle.riddles.filter((r) => persons.some((p) => p.id === r.personId));
  const byId = new Map(bundle.persons.map((p) => [p.id, p]));

  if (mode === "classic" || mode === "blitz" || mode === "daily" || mode === "pilot_quest") {
    const isBlitz = mode === "blitz";
    const count = mode === "daily" ? 7 : Math.min(Number(body.count) || (isBlitz ? 15 : 10), isBlitz ? 25 : 20);
    const selected = shuffle(riddles).filter((r, idx, arr) => arr.findIndex((x) => x.personId === r.personId) === idx).slice(0, count);
    const fallback = selected.length ? selected : shuffle(riddles).slice(0, count);
    return {
      dailyDate: mode === "daily" ? new Date().toISOString().slice(0, 10) : null,
      questions: fallback.map((r) => {
        const p = byId.get(r.personId);
        return {
          questionId: r.riddleId,
          kind: "choice" as const,
          personId: r.personId,
          prompt: r.question,
          options: r.options,
          correctOptionIndex: r.correctOptionIndex,
          correctAnswer: r.correctAnswer,
          explanation: r.explanation,
          littleKnownFact: p?.littleKnownFact,
          originConfirmation: p?.jewishOriginConfirmation,
          maxPoints: isBlitz ? 150 : 100,
          visualUrl: p?.visual?.mobileSrc ?? null,
          timeLimitSec: isBlitz ? 20 : undefined,
          era: p?.era,
          category: p?.primaryCategory,
        };
      }),
    };
  }

  if (mode === "detective") {
    const selected = shuffle(persons.filter((p) => p.detectiveClues.length >= 3)).slice(0, 5);
    return {
      dailyDate: null,
      questions: selected.map((p) => {
        const others = shuffle(persons.filter((x) => x.id !== p.id)).slice(0, 3).map((x) => x.fullName);
        const options = shuffle([p.fullName, ...others]);
        return {
          questionId: `DET-${p.id}`,
          kind: "detective" as const,
          personId: p.id,
          prompt: "Кто эта историческая личность?",
          clues: p.detectiveClues.slice(0, 3),
          options,
          correctOptionIndex: options.indexOf(p.fullName),
          correctAnswer: p.fullName,
          explanation: p.mainAchievement,
          littleKnownFact: p.littleKnownFact,
          originConfirmation: p.jewishOriginConfirmation,
          maxPoints: 100,
          era: p.era,
          category: p.primaryCategory,
        };
      }),
    };
  }

  if (mode === "who_among_them") {
    const selected = shuffle(persons).slice(0, 8);
    return {
      dailyDate: null,
      questions: selected.map((p) => {
        const others = shuffle(persons.filter((x) => x.id !== p.id)).slice(0, 3);
        const options = shuffle([p, ...others]).map((x) => x.fullName);
        return {
          questionId: `WHO-${p.id}`,
          kind: "choice" as const,
          personId: p.id,
          prompt: p.whoAmongThemPrompt || p.mainAchievement,
          options,
          correctOptionIndex: options.indexOf(p.fullName),
          correctAnswer: p.fullName,
          explanation: p.mainAchievement,
          maxPoints: 100,
          era: p.era,
          category: p.primaryCategory,
        };
      }),
    };
  }

  if (mode === "geo") {
    const regions = [...new Set(bundle.persons.map((p) => p.geoMacroRegion))];
    const selected = shuffle(persons).slice(0, 8);
    return {
      dailyDate: null,
      questions: selected.map((p) => {
        const distractors = shuffle(regions.filter((r) => r !== p.geoMacroRegion)).slice(0, 3);
        const options = shuffle([p.geoMacroRegion, ...distractors]);
        return {
          questionId: `GEO-${p.id}`,
          kind: "choice" as const,
          personId: p.id,
          prompt: `Где родился(ась) ${p.fullName}?`,
          options,
          correctOptionIndex: options.indexOf(p.geoMacroRegion),
          correctAnswer: p.geoMacroRegion,
          explanation: `${p.fullName}: ${p.birthPlace}, ${p.countryRegion}.`,
          maxPoints: 100,
          era: p.era,
          category: p.primaryCategory,
        };
      }),
    };
  }

  if (mode === "timeline") {
    const questions: ServerQuestion[] = [];
    for (let i = 0; i < 5; i++) {
      const group = shuffle(persons).slice(0, 4);
      const ordered = [...group].sort((a, b) => a.eraSortYear - b.eraSortYear);
      questions.push({
        questionId: `TIME-${i}-${group.map((p) => p.id).join("-")}`,
        kind: "timeline",
        personId: null,
        prompt: "Расположите личности от более ранней эпохи к более поздней.",
        timelineItems: shuffle(group).map((p) => ({
          personId: p.id,
          fullName: p.fullName,
          profession: p.profession,
          eraSortYear: p.eraSortYear,
          lifespan: p.lifespan,
        })),
        correctAnswer: ordered.map((p) => p.id).join(","),
        explanation: ordered.map((p) => `${p.fullName} (${p.lifespan})`).join(" → "),
        maxPoints: 100,
      });
    }
    return { dailyDate: null, questions };
  }

  return buildQuestions(bundle, { ...body, mode: "classic" });
}

function saveProgress(session: GameSession) {
  const progress = readStore<{ games: number; score: number; correct: number; cards: string[] }>(PROGRESS_KEY, {
    games: 0,
    score: 0,
    correct: 0,
    cards: [],
  });
  if (session.status === "completed") {
    progress.games += 1;
    progress.score += session.score;
    progress.correct += session.correctCount;
    writeStore(PROGRESS_KEY, progress);
  }
}

function unlockCard(personId: string | null, bundle: { persons: PlayPerson[] }) {
  if (!personId) return null;
  const person = bundle.persons.find((p) => p.id === personId);
  if (!person) return null;
  const owned = new Set(readStore<string[]>(COLLECTION_KEY, []));
  const isNew = !owned.has(personId);
  owned.add(personId);
  writeStore(COLLECTION_KEY, [...owned]);
  return { personId, personName: person.fullName, rarity: person.cardRarity, isNew };
}

function wheelClientState(session: WheelSession) {
  const idx = Math.min(session.roundIndex, session.rounds.length - 1);
  const r = session.rounds[idx];
  const over = r.status !== "playing";
  return {
    sessionId: session.sessionId,
    status: session.status,
    phase: session.phase,
    roundIndex: idx,
    totalRounds: session.rounds.length,
    totalScore: session.totalScore,
    roundsWon: session.roundsWon,
    pendingSector: session.pendingSector,
    lastSector: session.lastSector,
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
      reveal: over ? { answer: r.answer, fullName: r.fullName, personId: r.personId, cardRarity: r.cardRarity } : null,
    },
    history: session.rounds.map((round, i) => {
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

function surnameOf(fullName: string): string {
  const cleaned = fullName.replace(/\([^)]*\)/g, "").trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  return normalizeRussianLetters(parts[parts.length - 1] || cleaned);
}

async function handleWheel(pathname: string, method: string, body: Record<string, unknown> | null) {
  const play = await loadPlayPersons();
  const bundle = { persons: play.persons };
  const sessions = readStore<Record<string, WheelSession>>(WHEEL_KEY, {});
  if (pathname === "/api/wheel" && method === "POST") {
    const candidates = bundle.persons
      .map((p) => ({ person: p, answer: surnameOf(p.fullName) }))
      .filter((c) => c.answer.length >= 5 && c.answer.length <= 11);
    const picked = shuffle(candidates).slice(0, WHEEL_ROUNDS_PER_GAME);
    if (!picked.length) return jsonResponse({ error: "NO_WHEEL_CONTENT" }, 400);
    const session: WheelSession = {
      sessionId: crypto.randomUUID(),
      status: "active",
      phase: "spin",
      roundIndex: 0,
      pendingSector: null,
      lastSector: null,
      totalScore: 0,
      roundsWon: 0,
      rounds: picked.map(({ person, answer }) => ({
        personId: person.id,
        fullName: person.fullName,
        answer,
        cardRarity: person.cardRarity,
        hint: {
          profession: person.profession,
          era: person.era,
          lifespan: person.lifespan,
          category: person.primaryCategory,
          achievement: person.mainAchievement,
        },
        opened: answer.split("").map(() => false),
        guessedLetters: [],
        wrongLetters: [],
        lives: WHEEL_LIVES_PER_ROUND,
        roundScore: 0,
        status: "playing",
        solvedBy: null,
      })),
    };
    sessions[session.sessionId] = session;
    writeStore(WHEEL_KEY, sessions);
    return jsonResponse(wheelClientState(session), 201);
  }

  const id = decodeURIComponent(pathname.slice("/api/wheel/".length));
  const session = sessions[id];
  if (!session) return jsonResponse({ error: "SESSION_NOT_FOUND" }, 404);
  if (method === "GET") return jsonResponse(wheelClientState(session));

  const round = session.rounds[session.roundIndex];
  const events: Array<Record<string, unknown>> = [];
  const type = String(body?.type || "");
  if (type === "spin") {
    if (session.phase !== "spin") return jsonResponse({ error: "PHASE_MISMATCH" }, 409);
    const sectorIndex = Math.floor(Math.random() * WHEEL_SECTORS.length);
    session.lastSector = sectorIndex;
    session.pendingSector = sectorIndex;
    const sector = WHEEL_SECTORS[sectorIndex];
    events.push({ type: "spin", sectorIndex });
    if (sector.kind === "bankrupt") {
      round.roundScore = 0;
      session.phase = "spin";
      events.push({ type: "bankrupt" });
    } else if (sector.kind === "zero") {
      session.phase = "spin";
      events.push({ type: "zero" });
    } else if (sector.kind === "plus") {
      session.phase = "plus";
    } else {
      session.phase = "letter";
    }
  } else if (type === "letter") {
    if (session.phase !== "letter") return jsonResponse({ error: "PHASE_MISMATCH" }, 409);
    const letter = normalizeRussianLetters(String(body?.letter || "")).slice(0, 1);
    if (!letter) return jsonResponse({ error: "INVALID_LETTER" }, 400);
    if (round.guessedLetters.includes(letter) || round.wrongLetters.includes(letter)) {
      return jsonResponse({ error: "LETTER_ALREADY_USED" }, 400);
    }
    const sector = session.pendingSector !== null ? WHEEL_SECTORS[session.pendingSector] : WHEEL_SECTORS[0];
    let count = 0;
    round.answer.split("").forEach((ch, i) => {
      if (ch === letter) {
        round.opened[i] = true;
        count += 1;
      }
    });
    if (count > 0) {
      round.guessedLetters.push(letter);
      const per = sector.kind === "double" ? WHEEL_DOUBLE_BASE * 2 : sector.value || 10;
      const gained = sector.kind === "double" ? Math.min(per * count, WHEEL_DOUBLE_MAX_GAIN + per * count) : per * count;
      round.roundScore += gained;
      events.push({ type: "letter_hit", letter, count, points: gained });
      if (round.opened.every(Boolean)) {
        round.status = "won";
        round.solvedBy = "letters";
        round.roundScore += WHEEL_SOLVE_BONUS;
        session.totalScore += round.roundScore;
        session.roundsWon += 1;
        session.phase = "round_over";
        events.push({ type: "round_won", unlockedCard: unlockCard(round.personId, bundle) });
      } else {
        session.phase = "spin";
      }
    } else {
      round.wrongLetters.push(letter);
      round.lives -= 1;
      events.push({ type: "letter_miss", letter });
      if (round.lives <= 0) {
        round.status = "lost";
        session.phase = "round_over";
        events.push({ type: "round_lost" });
      } else {
        session.phase = "spin";
      }
    }
  } else if (type === "open") {
    if (session.phase !== "plus") return jsonResponse({ error: "PHASE_MISMATCH" }, 409);
    const position = Number(body?.position);
    if (!Number.isInteger(position) || position < 0 || position >= round.answer.length) {
      return jsonResponse({ error: "INVALID_POSITION" }, 400);
    }
    round.opened[position] = true;
    events.push({ type: "plus_opened" });
    session.phase = round.opened.every(Boolean) ? "round_over" : "spin";
    if (round.opened.every(Boolean)) {
      round.status = "won";
      round.solvedBy = "letters";
      session.totalScore += round.roundScore + WHEEL_SOLVE_BONUS;
      session.roundsWon += 1;
    }
  } else if (type === "word") {
    const guess = normalizeRussianLetters(String(body?.word || ""));
    if (guess === round.answer) {
      const hidden = round.opened.filter((v) => !v).length;
      round.opened = round.opened.map(() => true);
      round.status = "won";
      round.solvedBy = "word";
      round.roundScore += hidden * WHEEL_WORD_BONUS_PER_HIDDEN + WHEEL_SOLVE_BONUS;
      session.totalScore += round.roundScore;
      session.roundsWon += 1;
      session.phase = "round_over";
      events.push({ type: "word_correct", unlockedCard: unlockCard(round.personId, bundle) });
    } else {
      round.lives -= 1;
      events.push({ type: "word_wrong" });
      if (round.lives <= 0) {
        round.status = "lost";
        session.phase = "round_over";
      }
    }
  } else if (type === "next") {
    if (session.phase !== "round_over") return jsonResponse({ error: "PHASE_MISMATCH" }, 409);
    if (session.roundIndex >= session.rounds.length - 1) {
      session.status = "completed";
      session.phase = "finished";
    } else {
      session.roundIndex += 1;
      session.phase = "spin";
      session.pendingSector = null;
    }
  } else {
    return jsonResponse({ error: "UNKNOWN" }, 400);
  }

  sessions[id] = session;
  writeStore(WHEEL_KEY, sessions);
  return jsonResponse({ state: wheelClientState(session), events });
}

export async function handleStaticDemoApi(input: RequestInfo | URL, init?: RequestInit): Promise<Response | null> {
  const rawUrl = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
  const url = new URL(rawUrl, window.location.origin);
  let pathname = url.pathname;
  const base = withBasePath("");
  if (base && pathname.startsWith(base)) pathname = pathname.slice(base.length) || "/";
  if (!pathname.startsWith("/api/")) return null;

  const method = (init?.method || (typeof input !== "string" && !(input instanceof URL) ? input.method : "GET")).toUpperCase();
  let body: Record<string, unknown> | null = null;
  const rawBody = init?.body ?? (typeof input !== "string" && !(input instanceof URL) ? undefined : undefined);
  if (typeof rawBody === "string" && rawBody) {
    try {
      body = JSON.parse(rawBody) as Record<string, unknown>;
    } catch {
      body = null;
    }
  }

  if (pathname === "/api/persons" && method === "GET") {
    const catalog = await loadCatalog();
    const filtered = filterPersons(catalog.items, url.searchParams);
    if (url.searchParams.get("limit")) {
      const offset = Number(url.searchParams.get("offset") || 0);
      const limit = Math.min(120, Number(url.searchParams.get("limit") || CATALOG_PAGE_SIZE));
      return jsonResponse({
        total: filtered.length,
        offset,
        items: filtered.slice(offset, offset + limit).map(catalogItem),
      });
    }
    return jsonResponse({ total: filtered.length, items: filtered, facets: { total: catalog.items.length } });
  }

  const personMatch = pathname.match(/^\/api\/persons\/([^/]+)$/);
  if (personMatch && method === "GET") {
    const detail = (await loadPersonDetail(decodeURIComponent(personMatch[1]))) as { person?: unknown } | null;
    if (!detail?.person) return jsonResponse({ error: "NOT_FOUND" }, 404);
    return jsonResponse(detail);
  }

  if (pathname === "/api/search" && method === "GET") {
    const catalog = await loadCatalog();
    const q = (url.searchParams.get("q") || "").trim().toLowerCase();
    const matched = q
      ? catalog.items.filter((p) =>
          `${p.id} ${p.fullName} ${p.alternativeNames.join(" ")} ${p.profession} ${p.era} ${p.primaryCategory} ${p.birthPlace}`
            .toLowerCase()
            .includes(q)
        )
      : catalog.items.filter((p) => p.visual);
    return jsonResponse({
      items: matched.slice(0, 12).map((p) => ({
        id: p.id,
        fullName: p.fullName,
        profession: p.profession,
        era: p.era,
        lifespan: p.lifespan,
        primaryCategory: p.primaryCategory,
        cardRarity: p.cardRarity,
        thumbSrc: p.visual?.thumbSrc ?? null,
      })),
    });
  }

  if (pathname === "/api/game/sessions" && method === "POST") {
    const bundle = await loadPlayBundle();
    const built = buildQuestions(bundle, body || {});
    if (!built.questions.length) return jsonResponse({ error: "Недостаточно данных для этой игры" }, 400);
    const session: GameSession = {
      sessionId: crypto.randomUUID(),
      mode: String(body?.mode || "classic"),
      questions: built.questions,
      currentIndex: 0,
      score: 0,
      maxScore: built.questions.reduce((sum, q) => sum + q.maxPoints, 0),
      correctCount: 0,
      livesRemaining: body?.mode === "blitz" ? 3 : null,
      status: "active",
      dailyDate: built.dailyDate,
    };
    const sessions = readStore<Record<string, GameSession>>(SESSIONS_KEY, {});
    sessions[session.sessionId] = session;
    writeStore(SESSIONS_KEY, sessions);
    return jsonResponse(
      {
        sessionId: session.sessionId,
        mode: session.mode,
        dailyDate: session.dailyDate,
        dailyAlreadyCompleted: false,
        livesRemaining: session.livesRemaining,
        maxLives: session.livesRemaining,
        totalQuestions: session.questions.length,
        maxScore: session.maxScore,
        currentIndex: 0,
        score: 0,
        correctCount: 0,
        status: "active",
        currentQuestion: clientQuestion(session.questions[0], 0),
      },
      201
    );
  }

  const answerMatch = pathname.match(/^\/api\/game\/sessions\/([^/]+)\/answer$/);
  if (answerMatch && method === "POST") {
    const bundle = await loadPlayBundle();
    const sessions = readStore<Record<string, GameSession>>(SESSIONS_KEY, {});
    const session = sessions[answerMatch[1]];
    if (!session) return jsonResponse({ error: "SESSION_NOT_FOUND" }, 404);
    const q = session.questions[session.currentIndex];
    if (!q) return jsonResponse({ error: "QUESTION_NOT_FOUND" }, 404);
    let isCorrect = false;
    if (q.kind === "timeline") {
      const ordered = Array.isArray(body?.orderedPersonIds) ? (body?.orderedPersonIds as string[]) : [];
      isCorrect = ordered.join(",") === q.correctAnswer;
    } else if (body?.timedOut) {
      isCorrect = false;
    } else {
      isCorrect = Number(body?.selectedOptionIndex) === q.correctOptionIndex;
    }
    const pointsAwarded = isCorrect ? q.maxPoints : 0;
    session.score += pointsAwarded;
    if (isCorrect) session.correctCount += 1;
    if (!isCorrect && session.livesRemaining !== null) session.livesRemaining -= 1;
    const outOfLives = session.livesRemaining !== null && session.livesRemaining <= 0;
    session.currentIndex += 1;
    const completed = outOfLives || session.currentIndex >= session.questions.length;
    session.status = completed ? "completed" : "active";
    sessions[session.sessionId] = session;
    writeStore(SESSIONS_KEY, sessions);
    if (completed) saveProgress(session);
    const unlockedCard = isCorrect ? unlockCard(q.personId, bundle) : null;
    return jsonResponse({
      isCorrect,
      pointsAwarded,
      speedBonus: 0,
      comboBonus: 0,
      timedOut: Boolean(body?.timedOut),
      outOfLives,
      correctOptionIndex: q.correctOptionIndex,
      correctAnswer: q.correctAnswer,
      explanation: q.explanation,
      littleKnownFact: q.littleKnownFact ?? null,
      originConfirmation: q.originConfirmation ?? null,
      timelineSolution: q.kind === "timeline" ? q.correctAnswer.split(",") : null,
      personId: q.personId,
      unlockedCard,
      session: {
        sessionId: session.sessionId,
        mode: session.mode,
        livesRemaining: session.livesRemaining,
        maxLives: session.mode === "blitz" ? 3 : null,
        currentIndex: session.currentIndex,
        score: session.score,
        maxScore: session.maxScore,
        correctCount: session.correctCount,
        totalQuestions: session.questions.length,
        status: session.status,
      },
      nextQuestion: completed ? null : clientQuestion(session.questions[session.currentIndex], session.currentIndex),
    });
  }

  if (pathname === "/api/wheel" || pathname.startsWith("/api/wheel/")) {
    return handleWheel(pathname, method, body);
  }

  if (pathname === "/api/auth/me") {
    return jsonResponse({ user: null, guest: true, staticDemo: true });
  }
  if (pathname.startsWith("/api/auth/")) {
    return jsonResponse({ error: "В статическом демо вход не требуется — прогресс хранится в браузере." }, 200);
  }
  if (pathname === "/api/leaderboard") {
    const progress = readStore<{ games: number; score: number; correct: number }>(PROGRESS_KEY, { games: 0, score: 0, correct: 0 });
    return jsonResponse({
      items: progress.games
        ? [{ rank: 1, displayName: "Гость", score: progress.score, games: progress.games }]
        : [],
    });
  }
  if (pathname.startsWith("/api/analytics/") || pathname.startsWith("/api/rubrics/") || pathname.startsWith("/api/daily-quest/")) {
    if (pathname === "/api/rubrics/progress") {
      return jsonResponse({ answeredIds: [], totalCorrect: 0, totalAnswered: 0, rank: null, totalPlayers: 0 });
    }
    return jsonResponse({ ok: true, staticDemo: true });
  }
  if (pathname.startsWith("/api/quiz-night") || pathname.startsWith("/api/admin") || pathname.startsWith("/api/game/factory")) {
    return jsonResponse({ error: "Этот режим недоступен в статическом демо на GitHub Pages." }, 404);
  }

  return jsonResponse({ ok: true, staticDemo: true, path: pathname });
}

export function installStaticDemoFetch() {
  if (typeof window === "undefined") return;
  const flag = window as Window & { __jhqStaticDemoFetch?: boolean };
  if (flag.__jhqStaticDemoFetch) return;
  flag.__jhqStaticDemoFetch = true;
  const original = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    try {
      const handled = await handleStaticDemoApi(input, init);
      if (handled) return handled;
    } catch (err) {
      return jsonResponse({ error: err instanceof Error ? err.message : "STATIC_DEMO_ERROR" }, 500);
    }
    if (typeof input === "string" && input.startsWith("/") && !input.startsWith("//")) {
      return original(withBasePath(input), init);
    }
    return original(input, init);
  };
}
