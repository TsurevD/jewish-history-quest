import crypto from "node:crypto";
import { and, asc, eq, inArray } from "drizzle-orm";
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
import { ttlCache } from "@/lib/ttl-cache";
import {
  DAILY_QUIZ_TASK_COUNT,
  normalizeDailyQuizFormats,
  type DailyQuizFormatId,
} from "@/lib/daily-quiz-formats";
import { PHOTO_QUIZ_PACKS } from "@/lib/photo-quizzes";
import { PARASHA_QUIZZES } from "@/lib/rubrics/parasha";
import { getUserDailyQuestPreferences } from "@/lib/daily-quest-prefs-service";

const GAME_CACHE_TTL_MS = 15 * 60 * 1000;

export type GameMode =
  | "classic"
  | "detective"
  | "timeline"
  | "who_among_them"
  | "geo"
  | "pilot_quest"
  | "blitz"
  | "daily";

export interface StartGameConfig {
  mode: GameMode;
  era?: string;
  category?: string;
  difficulty?: number;
  count?: number;
  questId?: string;
  dailyDate?: string; // optional YYYY-MM-DD override for deterministic testing
  preferredFormats?: string[];
}

export interface ServerQuestionBase {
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
  timeLimitSec?: number;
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
  timeLimitSec?: number;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function createSeededRng(seedStr: string): () => number {
  let counter = 0;
  return () => {
    const hash = crypto
      .createHash("sha256")
      .update(`${seedStr}:${counter++}`)
      .digest();
    return hash.readUInt32BE(0) / 0x100000000;
  };
}

function seededShuffle<T>(arr: T[], rng: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function ensureNotSorted<T extends { meta: { eraSortYear: number } }>(
  shuffled: T[],
  sorted: T[]
): T[] {
  if (shuffled.length < 2) return shuffled;
  const isSame = shuffled.every((item, idx) => item.meta.eraSortYear === sorted[idx].meta.eraSortYear);
  if (!isSame) return shuffled;
  const copy = [...shuffled];
  [copy[0], copy[copy.length - 1]] = [copy[copy.length - 1], copy[0]];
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

const GENERIC_GEO_WORDS = new Set([
  "европа",
  "западная",
  "восточная",
  "центральная",
  "северная",
  "южная",
  "юго",
  "америка",
  "латинская",
  "ближний",
  "восток",
  "средний",
  "средиземноморье",
  "пиренейский",
  "полуостров",
  "прибалтика",
  "азия",
  "африка",
  "океания",
  "античность",
  "империя",
  "королевство",
  "государство",
  "республика",
  "область",
  "губерния",
  "современная",
  "современный",
  "ныне",
]);

const GEO_SYNONYM_GROUPS: Array<[string, RegExp]> = [
  ["syn:germany", /герман|прусс|бавар|саксон|веймар|\bфрг\b/i],
  ["syn:mesopotamia", /вавилон|месопотам|ирак|багдад/i],
  ["syn:levant", /израил|палестин|иуде[яи]|галиле|самари|эрец/i],
  ["syn:russia", /росси[яий]|ссср|советск/i],
  ["syn:uk", /великобритан|британ|англи[яий]|шотланд/i],
  ["syn:persia", /иран|перси[яий]|хорасан/i],
  ["syn:netherlands", /нидерланд|голланд/i],
  ["syn:iberia", /испани|кастили|арагон|андалус/i],
  ["syn:ottoman", /турци|османск/i],
  ["syn:bohemia", /чехи[яи]|богеми|морави|чехословак/i],
];

function extractGeoStems(text: string): string[] {
  const lowered = text.toLowerCase();
  const tokens = lowered.match(/[а-яёa-z]{3,}/gi) ?? [];
  const stems: string[] = [];
  for (const [groupTag, pattern] of GEO_SYNONYM_GROUPS) {
    if (pattern.test(lowered)) {
      stems.push(groupTag);
    }
  }
  for (const tok of tokens) {
    if (GENERIC_GEO_WORDS.has(tok)) continue;
    if (tok === "сша" || tok === "юар" || tok === "ссср" || tok === "фрг") {
      stems.push(tok);
      continue;
    }
    if (tok.length >= 4) {
      stems.push(tok.slice(0, Math.min(5, tok.length)));
    }
  }
  return stems;
}

function buildDistinctGeoOptions(
  targetMacroRegion: string,
  targetBirthPlace: string,
  targetCountryRegion: string,
  allRegions: string[],
  shuffler: <T>(arr: T[]) => T[]
): { options: string[]; correctOptionIndex: number } {
  const forbiddenStems = new Set<string>([
    ...extractGeoStems(targetMacroRegion),
    ...extractGeoStems(targetBirthPlace),
    ...extractGeoStems(targetCountryRegion),
  ]);

  // Prefer clean macro-region labels without city-level colons or multi-slash migration chains
  const cleanPool = allRegions.filter(
    (r) => r !== targetMacroRegion && !r.includes(":") && (r.match(/\//g)?.length ?? 0) <= 1
  );
  const fallbackPool = allRegions.filter((r) => r !== targetMacroRegion);

  const picked: string[] = [];
  for (const pool of [shuffler(cleanPool), shuffler(fallbackPool)]) {
    for (const candidate of pool) {
      if (picked.includes(candidate)) continue;
      const candStems = extractGeoStems(candidate);
      if (candStems.length === 0) continue;
      const overlaps = candStems.some((s) => forbiddenStems.has(s));
      if (overlaps) continue;
      picked.push(candidate);
      candStems.forEach((s) => forbiddenStems.add(s));
      if (picked.length === 3) break;
    }
    if (picked.length === 3) break;
  }

  // Emergency fallback if dataset is tiny
  if (picked.length < 3) {
    for (const candidate of shuffler(fallbackPool)) {
      if (!picked.includes(candidate)) picked.push(candidate);
      if (picked.length === 3) break;
    }
  }

  const options = shuffler([targetMacroRegion, ...picked.slice(0, 3)]);
  return {
    options,
    correctOptionIndex: options.indexOf(targetMacroRegion),
  };
}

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

async function loadPublishedPersonsRows() {
  return ttlCache("game:persons", GAME_CACHE_TTL_MS, async () => {
    return db
      .select({
        person: {
          id: persons.id,
          fullName: persons.fullName,
          era: persons.era,
          profession: persons.profession,
          primaryCategory: persons.primaryCategory,
          mainAchievement: persons.mainAchievement,
          littleKnownFact: persons.littleKnownFact,
          quizDifficulty: persons.quizDifficulty,
          birthPlace: persons.birthPlace,
          countryRegion: persons.countryRegion,
        },
        meta: {
          lifespan: personGameMetadata.lifespan,
          eraSortYear: personGameMetadata.eraSortYear,
          geoMacroRegion: personGameMetadata.geoMacroRegion,
          cardRarity: personGameMetadata.cardRarity,
          detectiveCluesJson: personGameMetadata.detectiveCluesJson,
          whoAmongThemPrompt: personGameMetadata.whoAmongThemPrompt,
        },
      })
      .from(persons)
      .innerJoin(personGameMetadata, eq(persons.id, personGameMetadata.personId))
      .where(eq(persons.publicationStatus, "published"))
      .orderBy(asc(persons.id))
      .all();
  });
}

async function loadPublishedRiddlesIndex() {
  return ttlCache("game:riddles-index", GAME_CACHE_TTL_MS, async () => {
    return db
      .select({
        riddleId: riddles.riddleId,
        personId: riddles.personId,
        difficulty: riddles.difficulty,
      })
      .from(riddles)
      .where(eq(riddles.publicationStatus, "published"))
      .orderBy(asc(riddles.riddleId))
      .all();
  });
}

async function loadPublishedDistractorsByPerson(): Promise<Map<string, string[]>> {
  return ttlCache("game:distractors", GAME_CACHE_TTL_MS, async () => {
    const rows = await db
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
  });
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
  promptTexts: string[],
  shuffler: <U>(arr: U[]) => U[] = shuffle
): { options: string[]; correctOptionIndex: number } {
  const targetName = target.person.fullName.trim();
  const seenLower = new Set<string>([targetName.toLowerCase()]);
  const loweredPrompts = promptTexts.join(" ").toLowerCase();
  const picked: string[] = [];

  const curated = shuffler(distractorsByPersonId.get(target.person.id) ?? []);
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

  const options = shuffler([targetName, ...picked]);
  const correctOptionIndex = options.indexOf(targetName);
  return { options, correctOptionIndex };
}

export function getTodayUtcDateKey(): string {
  return new Date().toISOString().slice(0, 10);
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
    timeLimitSec: q.timeLimitSec,
  };
}

export const BLITZ_MAX_LIVES = 3;
export const BLITZ_TIME_LIMIT_SEC = 20;

export async function createGameSession(params: {
  config: StartGameConfig;
  userId: string | null;
  guestToken: string | null;
}) {
  const { config, userId, guestToken } = params;
  const { byPersonId } = await getReadyVisualsMap();

  const allPersonsRows = await loadPublishedPersonsRows();

  const personById = new Map(allPersonsRows.map((r) => [r.person.id, r]));

  const filterPerson = (r: (typeof allPersonsRows)[number]) => {
    if (config.era && config.era !== "all" && r.person.era !== config.era) return false;
    if (config.category && config.category !== "all" && r.person.primaryCategory !== config.category)
      return false;
    if (config.difficulty && r.person.quizDifficulty !== config.difficulty) return false;
    return true;
  };

  let questions: ServerQuestionBase[] = [];
  let dailyDateKey: string | undefined;
  let dailyFormats: string[] | undefined;

  if (config.mode === "classic" || config.mode === "blitz") {
    const isBlitz = config.mode === "blitz";
    const allRiddleRefs = await loadPublishedRiddlesIndex();

    let pool = allRiddleRefs.filter((r) => {
      const pRow = personById.get(r.personId);
      if (!pRow) return false;
      if (config.era && config.era !== "all" && pRow.person.era !== config.era) return false;
      if (config.category && config.category !== "all" && pRow.person.primaryCategory !== config.category)
        return false;
      if (config.difficulty && r.difficulty !== config.difficulty) return false;
      return true;
    });

    if (pool.length === 0) pool = allRiddleRefs;
    const defaultCount = isBlitz ? 15 : 10;
    const maxCap = isBlitz ? 25 : 20;
    const targetCount = Math.min(config.count ?? defaultCount, maxCap);
    // Prefer at most 1 riddle per historical personality so the same person doesn't repeat in one session
    const shuffledPool = shuffle(pool);
    const seenPersons = new Set<string>();
    const uniqueByPerson: typeof pool = [];
    const extraRiddles: typeof pool = [];
    for (const r of shuffledPool) {
      if (!seenPersons.has(r.personId)) {
        seenPersons.add(r.personId);
        uniqueByPerson.push(r);
      } else {
        extraRiddles.push(r);
      }
    }
    const selectedIds = [...uniqueByPerson, ...extraRiddles]
      .slice(0, targetCount)
      .map((r) => r.riddleId);
    const fetchedRows =
      selectedIds.length > 0
        ? await db.select().from(riddles).where(inArray(riddles.riddleId, selectedIds)).all()
        : [];
    const rowById = new Map(fetchedRows.map((row) => [row.riddleId, row]));
    const selected = selectedIds
      .map((rid) => rowById.get(rid))
      .filter((row): row is NonNullable<typeof row> => Boolean(row));
    questions = selected.map((r) => {
      const pRow = personById.get(r.personId);
      return {
        questionId: isBlitz ? `BLZ-${r.riddleId}` : r.riddleId,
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
        maxPoints: isBlitz ? 150 : 100,
        timeLimitSec: isBlitz ? BLITZ_TIME_LIMIT_SEC : undefined,
      };
    });
  } else if (config.mode === "daily") {
    dailyDateKey =
      config.dailyDate && /^\d{4}-\d{2}-\d{2}$/.test(config.dailyDate)
        ? config.dailyDate
        : getTodayUtcDateKey();

    let preferredFormats = config.preferredFormats;
    if ((!preferredFormats || preferredFormats.length === 0) && userId) {
      try {
        const prefs = await getUserDailyQuestPreferences(userId);
        preferredFormats = prefs.preferredFormats;
      } catch {
        preferredFormats = undefined;
      }
    }
    const formats = normalizeDailyQuizFormats(preferredFormats);
    dailyFormats = formats;
    const rng = createSeededRng(`jhq-daily-v2:${dailyDateKey}:${formats.join(",")}`);
    const sShuffle = <T>(arr: T[]) => seededShuffle(arr, rng);

    const allRiddleRefs = await loadPublishedRiddlesIndex();
    const distractorsByPersonId = await loadPublishedDistractorsByPerson();
    const allRegions = [...new Set(allPersonsRows.map((r) => r.meta.geoMacroRegion))].sort();
    const usedPersonIds = new Set<string>();
    const shuffledRiddleRefs = sShuffle(allRiddleRefs);
    const remainingPersons = () =>
      sShuffle(allPersonsRows.filter((p) => !usedPersonIds.has(p.person.id)));

    const photoQuestions = sShuffle(PHOTO_QUIZ_PACKS.flatMap((p) => p.questions));
    const parashaQuestions = sShuffle(PARASHA_QUIZZES.flatMap((p) => p.questions));
    let photoIdx = 0;
    let parashaIdx = 0;
    let riddleCursor = 0;
    let timelineSeq = 0;

    const takeClassicRiddle = async (prefix: string, timeLimitSec?: number) => {
      while (riddleCursor < shuffledRiddleRefs.length) {
        const ref = shuffledRiddleRefs[riddleCursor++];
        const pRow = personById.get(ref.personId);
        if (!pRow || usedPersonIds.has(ref.personId)) continue;
        const row = await db.select().from(riddles).where(eq(riddles.riddleId, ref.riddleId)).get();
        if (!row) continue;
        usedPersonIds.add(ref.personId);
        questions.push({
          questionId: `DLY-${dailyDateKey}-${prefix}-${row.riddleId}`,
          kind: "choice",
          personId: row.personId,
          personName: pRow.person.fullName,
          era: pRow.person.era,
          category: pRow.person.primaryCategory,
          cardRarity: pRow.meta.cardRarity,
          prompt: row.question,
          options: JSON.parse(row.optionsJson),
          correctOptionIndex: row.correctOptionIndex,
          correctAnswer: row.correctAnswer,
          explanation: row.explanation,
          littleKnownFact: pRow.person.littleKnownFact,
          maxPoints: timeLimitSec ? 150 : 100,
          timeLimitSec,
        });
        return true;
      }
      return false;
    };

    const takePerson = () => remainingPersons()[0] ?? null;

    const targetCount = DAILY_QUIZ_TASK_COUNT;
    for (let slot = 0; slot < targetCount; slot++) {
      const format: DailyQuizFormatId = formats[slot % formats.length];
      let built = false;

      if (format === "classic") {
        built = await takeClassicRiddle("CLS");
      } else if (format === "blitz") {
        built = await takeClassicRiddle("BLZ", 20);
      } else if (format === "who_among_them") {
        const watTarget = takePerson();
        if (watTarget) {
          usedPersonIds.add(watTarget.person.id);
          const { options, correctOptionIndex } = buildCuratedPersonOptions(
            watTarget,
            allPersonsRows,
            distractorsByPersonId,
            [watTarget.meta.whoAmongThemPrompt],
            sShuffle
          );
          questions.push({
            questionId: `DLY-${dailyDateKey}-WAT-${watTarget.person.id}`,
            kind: "choice",
            personId: watTarget.person.id,
            personName: watTarget.person.fullName,
            era: watTarget.person.era,
            category: watTarget.person.primaryCategory,
            cardRarity: watTarget.meta.cardRarity,
            prompt: watTarget.meta.whoAmongThemPrompt,
            options,
            correctOptionIndex,
            correctAnswer: watTarget.person.fullName,
            explanation: `${watTarget.person.fullName} (${watTarget.meta.lifespan}) — ${watTarget.person.mainAchievement}`,
            littleKnownFact: watTarget.person.littleKnownFact,
            maxPoints: 100,
          });
          built = true;
        }
      } else if (format === "geo") {
        const geoTarget = takePerson();
        if (geoTarget) {
          usedPersonIds.add(geoTarget.person.id);
          const { options, correctOptionIndex } = buildDistinctGeoOptions(
            geoTarget.meta.geoMacroRegion,
            geoTarget.person.birthPlace,
            geoTarget.person.countryRegion,
            allRegions,
            sShuffle
          );
          questions.push({
            questionId: `DLY-${dailyDateKey}-GEO-${geoTarget.person.id}`,
            kind: "choice",
            personId: geoTarget.person.id,
            personName: geoTarget.person.fullName,
            era: geoTarget.person.era,
            category: geoTarget.person.primaryCategory,
            cardRarity: geoTarget.meta.cardRarity,
            prompt: `С каким историческим регионом связана биография: ${geoTarget.person.fullName} (${geoTarget.person.profession})?`,
            options,
            correctOptionIndex,
            correctAnswer: geoTarget.meta.geoMacroRegion,
            explanation: `Место рождения: ${geoTarget.person.birthPlace} (${geoTarget.person.countryRegion}). ${geoTarget.person.mainAchievement}`,
            littleKnownFact: geoTarget.person.littleKnownFact,
            maxPoints: 100,
            visualUrl: byPersonId.get(geoTarget.person.id)?.mobileSrc ?? null,
          });
          built = true;
        }
      } else if (format === "detective") {
        const detTarget = takePerson();
        if (detTarget) {
          usedPersonIds.add(detTarget.person.id);
          const clues: string[] = JSON.parse(detTarget.meta.detectiveCluesJson || "[]");
          const { options, correctOptionIndex } = buildCuratedPersonOptions(
            detTarget,
            allPersonsRows,
            distractorsByPersonId,
            clues,
            sShuffle
          );
          questions.push({
            questionId: `DLY-${dailyDateKey}-DET-${detTarget.person.id}`,
            kind: "detective",
            personId: detTarget.person.id,
            personName: detTarget.person.fullName,
            era: detTarget.person.era,
            category: detTarget.person.primaryCategory,
            cardRarity: detTarget.meta.cardRarity,
            prompt:
              "Расследование дня: определите историческую личность по архивному досье (100 / 70 / 40 баллов).",
            clues,
            options,
            correctOptionIndex,
            correctAnswer: detTarget.person.fullName,
            explanation: `${detTarget.person.fullName} (${detTarget.meta.lifespan}) — ${detTarget.person.mainAchievement}`,
            littleKnownFact: detTarget.person.littleKnownFact,
            maxPoints: 100,
          });
          built = true;
        }
      } else if (format === "timeline") {
        const pool = remainingPersons();
        const timePicked: (typeof allPersonsRows)[number][] = [];
        const seenYears = new Set<number>();
        for (const cand of pool) {
          if (!seenYears.has(cand.meta.eraSortYear)) {
            seenYears.add(cand.meta.eraSortYear);
            timePicked.push(cand);
          }
          if (timePicked.length === 4) break;
        }
        if (timePicked.length === 4) {
          for (const p of timePicked) usedPersonIds.add(p.person.id);
          const sorted = [...timePicked].sort((a, b) => a.meta.eraSortYear - b.meta.eraSortYear);
          const shuffledDisplay = ensureNotSorted(sShuffle(timePicked), sorted);
          timelineSeq += 1;
          questions.push({
            questionId: `DLY-${dailyDateKey}-TIME-${timelineSeq}`,
            kind: "timeline",
            personId: sorted[0].person.id,
            personName: sorted[0].person.fullName,
            era: "Хронология эпох",
            category: "Мой дневной квиз",
            cardRarity: sorted[0].meta.cardRarity,
            prompt:
              "Расположите исторических личностей в хронологическом порядке — от самой ранней эпохи к самой поздней.",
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
          built = true;
        }
      } else if (format === "photo-quiz") {
        const photo = photoQuestions[photoIdx++];
        if (photo) {
          questions.push({
            questionId: `DLY-${dailyDateKey}-PHT-${photo.id}`,
            kind: "choice",
            personId: null,
            prompt: photo.prompt,
            options: photo.options,
            correctOptionIndex: photo.correctIndex,
            correctAnswer: photo.options[photo.correctIndex] ?? "",
            explanation: photo.explanation,
            maxPoints: 100,
            visualUrl: photo.imageSrc,
          });
          built = true;
        }
      } else if (format === "parasha") {
        const par = parashaQuestions[parashaIdx++];
        if (par) {
          questions.push({
            questionId: `DLY-${dailyDateKey}-PAR-${par.id}`,
            kind: "choice",
            personId: null,
            prompt: par.prompt,
            options: [...par.options],
            correctOptionIndex: par.correctIndex,
            correctAnswer: par.options[par.correctIndex] ?? "",
            explanation: par.explanation,
            maxPoints: 100,
          });
          built = true;
        }
      }

      if (!built) {
        await takeClassicRiddle("FILL");
      }
    }

    if (config.count && config.count < questions.length) {
      questions = questions.slice(0, config.count);
    }
  } else if (config.mode === "detective") {
    let pool = allPersonsRows.filter(filterPerson);
    if (pool.length < 4) pool = allPersonsRows;
    const selected = shuffle(pool).slice(0, Math.min(config.count ?? 5, 10));
    const distractorsByPersonId = await loadPublishedDistractorsByPerson();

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
    const distractorsByPersonId = await loadPublishedDistractorsByPerson();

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
      const { options: opts, correctOptionIndex: correctIdx } = buildDistinctGeoOptions(
        target.meta.geoMacroRegion,
        target.person.birthPlace,
        target.person.countryRegion,
        allRegions,
        shuffle
      );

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
      const shuffledDisplay = ensureNotSorted(shuffle(picked), sorted);

      questions.push({
        questionId: `TIME-${i + 1}-${crypto.randomBytes(2).toString("hex")}`,
        kind: "timeline",
        personId: sorted[0].person.id,
        personName: sorted[0].person.fullName,
        cardRarity: sorted[0].meta.cardRarity,
        prompt:
          "Расположите исторических личностей в хронологическом порядке — от самой ранней эпохи к самой поздней.",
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
    const allQuests = await db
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

  let dailyAlreadyCompleted = false;
  if (config.mode === "daily" && dailyDateKey && (userId || guestToken)) {
    const priorDaily = userId
      ? await db
          .select({ configJson: gameSessions.configJson })
          .from(gameSessions)
          .where(
            and(
              eq(gameSessions.userId, userId),
              eq(gameSessions.mode, "daily"),
              eq(gameSessions.status, "completed")
            )
          )
          .all()
      : await db
          .select({ configJson: gameSessions.configJson })
          .from(gameSessions)
          .where(
            and(
              eq(gameSessions.guestToken, guestToken!),
              eq(gameSessions.mode, "daily"),
              eq(gameSessions.status, "completed")
            )
          )
          .all();

    dailyAlreadyCompleted = priorDaily.some((row) => {
      try {
        const cfg = JSON.parse(row.configJson) as { dailyDate?: string };
        return cfg.dailyDate === dailyDateKey;
      } catch {
        return false;
      }
    });
  }

  await db
    .insert(gameSessions)
    .values({
      id: sessionId,
      userId,
      guestToken,
      mode: config.mode,
      configJson: JSON.stringify({
        ...config,
        ...(dailyDateKey ? { dailyDate: dailyDateKey } : {}),
        ...(dailyFormats ? { preferredFormats: dailyFormats } : {}),
      }),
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

  await trackEvent({
    eventName: "game_started",
    userId,
    guestToken,
    sessionId,
    mode: config.mode,
    metadata: {
      totalQuestions: questions.length,
      era: config.era,
      category: config.category,
      ...(dailyDateKey ? { dailyDate: dailyDateKey } : {}),
    },
  });

  return {
    sessionId,
    mode: config.mode,
    dailyDate: dailyDateKey ?? null,
    dailyAlreadyCompleted,
    livesRemaining: config.mode === "blitz" ? BLITZ_MAX_LIVES : null,
    maxLives: config.mode === "blitz" ? BLITZ_MAX_LIVES : null,
    totalQuestions: questions.length,
    maxScore,
    currentIndex: 0,
    score: 0,
    correctCount: 0,
    status: "active" as const,
    currentQuestion: sanitizeQuestionForClient(questions[0], 0),
  };
}

export async function submitGameAnswer(params: {
  sessionId: string;
  questionIndex: number;
  selectedOptionIndex?: number;
  orderedPersonIds?: string[];
  hintsUsed?: number;
  timeMs?: number;
  timedOut?: boolean;
  userId: string | null;
  guestToken: string | null;
}) {
  const session = await db
    .select()
    .from(gameSessions)
    .where(eq(gameSessions.id, params.sessionId))
    .get();

  if (!session) {
    throw new Error("SESSION_NOT_FOUND");
  }

  // Strict session ownership verification:
  // - Once bound to a userId (at creation or after migrateGuestProgressToUser), only that userId may submit.
  // - Otherwise, if bound to a guestToken, only that exact guestToken may submit.
  if (session.userId) {
    if (!params.userId || params.userId !== session.userId) {
      throw new Error("SESSION_FORBIDDEN");
    }
  } else if (session.guestToken) {
    if (!params.guestToken || params.guestToken !== session.guestToken) {
      throw new Error("SESSION_FORBIDDEN");
    }
  } else {
    throw new Error("SESSION_FORBIDDEN");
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
  const timeMs = Math.max(0, params.timeMs ?? 0);
  // Enforce timeLimitSec on server (+2s network/render grace) so background-tab throttling cannot bypass Blitz timer
  const exceededTimeLimit =
    typeof q.timeLimitSec === "number" && timeMs > (q.timeLimitSec + 2) * 1000;
  const effectiveTimedOut = Boolean(params.timedOut) || exceededTimeLimit;
  let isCorrect = false;
  let pointsAwarded = 0;
  let speedBonus = 0;
  let comboBonus = 0;
  let timelineSolution:
    | Array<{ personId: string; fullName: string; lifespan: string; profession: string }>
    | undefined;

  if (q.kind === "timeline") {
    const submittedOrder = params.orderedPersonIds ?? [];
    const sortedItems = [...(q.timelineItems ?? [])].sort(
      (a, b) => a.eraSortYear - b.eraSortYear
    );
    timelineSolution = sortedItems.map((item) => ({
      personId: item.personId,
      fullName: item.fullName,
      lifespan: item.lifespan,
      profession: item.profession,
    }));
    const expectedOrder = sortedItems.map((item) => item.personId);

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
    isCorrect =
      !effectiveTimedOut &&
      typeof params.selectedOptionIndex === "number" &&
      params.selectedOptionIndex === q.correctOptionIndex;

    if (isCorrect) {
      if (q.kind === "pilot_quest") {
        const table = [100, 70, 40, 20];
        pointsAwarded = table[Math.min(hintsUsed, 3)] ?? 20;
      } else if (q.kind === "detective") {
        const table = [100, 70, 40];
        pointsAwarded = table[Math.min(hintsUsed, 2)] ?? 40;
      } else if (session.mode === "blitz") {
        // Base 100 + up to +30 speed bonus + up to +20 streak combo bonus (capped at q.maxPoints = 150)
        if (timeMs > 0 && timeMs < BLITZ_TIME_LIMIT_SEC * 1000) {
          const remainingRatio = Math.max(
            0,
            (BLITZ_TIME_LIMIT_SEC * 1000 - timeMs) / (BLITZ_TIME_LIMIT_SEC * 1000)
          );
          speedBonus = Math.round(remainingRatio * 30);
        }
        // Compute current consecutive streak from previous answers in this blitz session
        const prevAnswers = await db
          .select({ isCorrect: gameAnswers.isCorrect })
          .from(gameAnswers)
          .where(eq(gameAnswers.sessionId, session.id))
          .orderBy(asc(gameAnswers.questionIndex))
          .all();
        let currentStreak = 0;
        for (let i = prevAnswers.length - 1; i >= 0; i--) {
          if (prevAnswers[i].isCorrect) currentStreak++;
          else break;
        }
        comboBonus = Math.min(20, currentStreak * 5);
        pointsAwarded = Math.min(q.maxPoints, 100 + speedBonus + comboBonus);
      } else {
        pointsAwarded = 100;
      }
    }
  }

  const now = new Date().toISOString();
  const nextIndex = session.currentIndex + 1;
  const newScore = session.score + pointsAwarded;
  const newCorrectCount = session.correctCount + (isCorrect ? 1 : 0);
  const wrongCount = nextIndex - newCorrectCount;
  const livesRemaining =
    session.mode === "blitz" ? Math.max(0, BLITZ_MAX_LIVES - wrongCount) : null;
  const outOfLives = session.mode === "blitz" && (livesRemaining ?? 1) <= 0;
  const isCompleted = nextIndex >= session.totalQuestions || outOfLives;

  await db
    .insert(gameAnswers)
    .values({
      id: crypto.randomUUID(),
      sessionId: session.id,
      questionIndex: params.questionIndex,
      questionId: q.questionId,
      personId: q.personId,
      submittedPayloadJson: JSON.stringify({
        selectedOptionIndex: params.selectedOptionIndex,
        orderedPersonIds: params.orderedPersonIds,
        timedOut: effectiveTimedOut,
      }),
      isCorrect,
      hintsUsed,
      pointsAwarded,
      timeMs,
      answeredAt: now,
    })
    .run();

  await db
    .update(gameSessions)
    .set({
      currentIndex: nextIndex,
      score: newScore,
      correctCount: newCorrectCount,
      status: isCompleted ? "completed" : "active",
      lastActivityAt: now,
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
    const existing = await db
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
      await db
        .insert(userCollection)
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

      await trackEvent({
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

  await trackEvent({
    eventName: "riddle_answered",
    userId: params.userId ?? session.userId,
    guestToken: params.guestToken ?? session.guestToken,
    sessionId: session.id,
    mode: session.mode,
    personId: q.personId,
    metadata: { isCorrect, pointsAwarded, hintsUsed, timedOut: effectiveTimedOut },
  });

  if (isCompleted) {
    await trackEvent({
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
        outOfLives,
      },
    });
  }

  return {
    isCorrect,
    pointsAwarded,
    speedBonus,
    comboBonus,
    timedOut: effectiveTimedOut,
    outOfLives,
    correctOptionIndex: q.correctOptionIndex,
    correctAnswer: q.correctAnswer,
    explanation: q.explanation,
    littleKnownFact: q.littleKnownFact ?? null,
    originConfirmation: q.originConfirmation ?? null,
    timelineSolution: timelineSolution ?? null,
    personId: q.personId,
    unlockedCard,
    session: {
      sessionId: session.id,
      mode: session.mode,
      livesRemaining,
      maxLives: session.mode === "blitz" ? BLITZ_MAX_LIVES : null,
      currentIndex: nextIndex,
      score: newScore,
      maxScore: session.maxScore,
      correctCount: newCorrectCount,
      totalQuestions: session.totalQuestions,
      status: isCompleted ? ("completed" as const) : ("active" as const),
    },
    nextQuestion: isCompleted
      ? null
      : sanitizeQuestionForClient(questions[nextIndex], nextIndex),
  };
}
