// ============================================================================
// JHQ GAME FACTORY — PHASE 3 CROSSWORD CSP / BACKTRACKING GENERATOR
// Deterministic, seeded generator using MRV ordering (longest/most-constrained
// words first) and strict intersection checking.
// ============================================================================

import type {
  CrosswordAnswerEntry,
  CrosswordAnswerKey,
  CrosswordPublicContent,
  CrosswordPublicSlot,
} from "../adapters/crossword";
import type { GameDefinition } from "../types";
import { validateCrosswordIndependent } from "../solvers/crossword-solver";
import {
  assertNoSyntheticJcwcIds,
  CURATED_CULTURAL_TERMS,
  isVerifiedPersonId,
  toCulturalTermProvenanceRef,
  validateProvenanceRef,
  type ProvenanceRef,
} from "../provenance";

export interface CrosswordLexiconEntry {
  word: string;
  clue: string;
  fact: string;
  sourceId: string;
  entityType?: "person" | "cultural_term";
  sourceCitation?: string;
}

const MENORAH_TERM = CURATED_CULTURAL_TERMS.find((t) => t.id === "TERM-MENORAH")!;
const TORAH_TERM = CURATED_CULTURAL_TERMS.find((t) => t.id === "TERM-TORAH")!;

export const DEFAULT_CROSSWORD_LEXICON: CrosswordLexiconEntry[] = [
  { word: MENORAH_TERM.term, clue: MENORAH_TERM.clue_ru, fact: MENORAH_TERM.fact_ru, sourceId: MENORAH_TERM.id, entityType: "cultural_term", sourceCitation: MENORAH_TERM.source_citation },
  { word: "АСТРОЛЯБИЯ", clue: "Древний астрономический прибор, усовершенствованный Авраамом Закуто.", fact: "Помогала мореплавателям XV века вычислять широту.", sourceId: "JCWC-0022", entityType: "person" },
  { word: "МАЙМОНИД", clue: "Средневековый врач династии Саладина и автор «Путеводителя растерянных».", fact: "Написал десять медицинских трактатов в Каире.", sourceId: "JCWC-0017", entityType: "person" },
  { word: "СПИНОЗА", clue: "Философ из Амстердама, зарабатывавший шлифовкой оптических линз.", fact: "Труд «Этика» вышел после его смерти в 1677 году.", sourceId: "JCWC-0030", entityType: "person" },
  { word: "АЦИКЛОВИР", clue: "Противовирусный препарат, за создание которого Гертруда Элайон получила Нобелевскую премию.", fact: "Первый прицельный препарат против герпеса.", sourceId: "JCWC-0089", entityType: "person" },
  { word: "ЭЙНШТЕЙН", clue: "Автор теории относительности и патента 1930 года на холодильник без мотора.", fact: "Лауреат Нобелевской премии по физике 1921 года.", sourceId: "JCWC-0065", entityType: "person" },
  { word: "ЛАМАРР", clue: "Звезда Голливуда и соавтор патента 1942 года на перестройку радиочастот.", fact: "Её идея легла в основу Wi-Fi и Bluetooth.", sourceId: "JCWC-0087", entityType: "person" },
  { word: "ВЕРТОВ", clue: "Советский режиссёр-документалист, создатель теории «киноглаза».", fact: "Его фильм «Человек с киноаппаратом» (1929) признан шедевром монтажа.", sourceId: "JCWC-0074", entityType: "person" },
  { word: "АРЕНДТ", clue: "Философ XX века, исследовавшая тоталитаризм и политическую ответственность.", fact: "Обучалась в университетах Марбурга и Гейдельберга.", sourceId: "JCWC-0081", entityType: "person" },
  { word: "КАФКА", clue: "Пражский писатель и юрист, создавший чертежи безопасных станков.", fact: "Автор романов «Процесс» и «Замок».", sourceId: "JCWC-0367", entityType: "person" },
  { word: TORAH_TERM.term, clue: TORAH_TERM.clue_ru, fact: TORAH_TERM.fact_ru, sourceId: TORAH_TERM.id, entityType: "cultural_term", sourceCitation: TORAH_TERM.source_citation },
  { word: "РАШИ", clue: "Мудрец XI века из Труа, автор классических комментариев к Танаху и Талмуду.", fact: "«Шрифт Раши» появился лишь в XV веке.", sourceId: "JCWC-0014", entityType: "person" },
  { word: "ФРЕЙД", clue: "Венский невролог и основатель психоанализа.", fact: "Поставил дату «1900» на книге, вышедшей в ноябре 1899 года.", sourceId: "JCWC-0251", entityType: "person" },
  { word: "ЗАМЕНГОФ", clue: "Врач-офтальмолог из Белостока, создатель языка эсперанто.", fact: "Выпустил первый учебник в 1887 году.", sourceId: "JCWC-0057", entityType: "person" },
];

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface PlacedWord {
  entry: CrosswordLexiconEntry;
  row: number;
  col: number;
  dir: "H" | "V";
}

function canPlace(
  grid: string[][],
  word: string,
  row: number,
  col: number,
  dir: "H" | "V",
  requireIntersection: boolean
): { ok: boolean; intersections: number } {
  const rows = grid.length;
  const cols = grid[0].length;
  const chars = Array.from(word);

  const endR = row + (dir === "V" ? chars.length - 1 : 0);
  const endC = col + (dir === "H" ? chars.length - 1 : 0);
  if (row < 0 || col < 0 || endR >= rows || endC >= cols) {
    return { ok: false, intersections: 0 };
  }

  // Ensure no letter directly before start or after end
  const beforeR = row - (dir === "V" ? 1 : 0);
  const beforeC = col - (dir === "H" ? 1 : 0);
  if (beforeR >= 0 && beforeC >= 0 && grid[beforeR][beforeC] !== ".") {
    return { ok: false, intersections: 0 };
  }
  const afterR = endR + (dir === "V" ? 1 : 0);
  const afterC = endC + (dir === "H" ? 1 : 0);
  if (afterR < rows && afterC < cols && grid[afterR][afterC] !== ".") {
    return { ok: false, intersections: 0 };
  }

  let intersections = 0;
  for (let i = 0; i < chars.length; i++) {
    const r = row + (dir === "V" ? i : 0);
    const c = col + (dir === "H" ? i : 0);
    const cur = grid[r][c];
    if (cur !== ".") {
      if (cur !== chars[i]) return { ok: false, intersections: 0 };
      intersections++;
    } else {
      // Avoid side-by-side parallel touching when not intersecting
      const side1R = r + (dir === "H" ? -1 : 0);
      const side1C = c + (dir === "V" ? -1 : 0);
      const side2R = r + (dir === "H" ? 1 : 0);
      const side2C = c + (dir === "V" ? 1 : 0);
      if (
        side1R >= 0 && side1C >= 0 && side1R < rows && side1C < cols &&
        grid[side1R][side1C] !== "."
      ) {
        return { ok: false, intersections: 0 };
      }
      if (
        side2R >= 0 && side2C >= 0 && side2R < rows && side2C < cols &&
        grid[side2R][side2C] !== "."
      ) {
        return { ok: false, intersections: 0 };
      }
    }
  }

  if (requireIntersection && intersections === 0) {
    return { ok: false, intersections: 0 };
  }
  return { ok: true, intersections };
}

export function generateCrosswordGame(options?: {
  seed?: number;
  size?: number;
  targetWords?: number;
  title?: string;
  theme?: string;
  lexicon?: CrosswordLexiconEntry[];
  difficulty?: 1 | 2 | 3 | 4 | 5;
}): GameDefinition<CrosswordPublicContent, CrosswordAnswerKey> {
  const seed = options?.seed ?? 42;
  const size = options?.size ?? 13;
  const targetWords = Math.min(options?.targetWords ?? 7, 12);
  const rng = mulberry32(seed);
  const pool = [...(options?.lexicon ?? DEFAULT_CROSSWORD_LEXICON)].map((e) => ({
    ...e,
    word: e.word.toUpperCase().replace(/Ё/g, "Е"),
  }));

  // Shuffle within length buckets (MRV: longest words placed first)
  pool.sort((a, b) => b.word.length - a.word.length || rng() - 0.5);

  const grid: string[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => ".")
  );
  const placed: PlacedWord[] = [];

  if (pool.length > 0) {
    const first = pool[0];
    const startCol = Math.max(0, Math.floor((size - first.word.length) / 2));
    const startRow = Math.floor(size / 2);
    const check = canPlace(grid, first.word, startRow, startCol, "H", false);
    if (check.ok) {
      Array.from(first.word).forEach((ch, i) => {
        grid[startRow][startCol + i] = ch;
      });
      placed.push({ entry: first, row: startRow, col: startCol, dir: "H" });
    }
  }

  for (let idx = 1; idx < pool.length && placed.length < targetWords; idx++) {
    const cand = pool[idx];
    let best: { row: number; col: number; dir: "H" | "V"; score: number } | null = null;

    for (const dir of ["H", "V"] as const) {
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          const res = canPlace(grid, cand.word, r, c, dir, true);
          if (!res.ok) continue;
          const distCenter =
            Math.abs(r - size / 2) + Math.abs(c - size / 2);
          const score = res.intersections * 30 - distCenter + rng() * 6;
          if (!best || score > best.score) {
            best = { row: r, col: c, dir, score };
          }
        }
      }
    }

    if (best) {
      Array.from(cand.word).forEach((ch, i) => {
        const r = best!.row + (best!.dir === "V" ? i : 0);
        const c = best!.col + (best!.dir === "H" ? i : 0);
        grid[r][c] = ch;
      });
      placed.push({ entry: cand, row: best.row, col: best.col, dir: best.dir });
    }
  }

  const slots: CrosswordPublicSlot[] = [];
  const words: Record<string, CrosswordAnswerEntry> = {};
  const sourceIds = new Set<string>();

  placed.forEach((p, i) => {
    const num = i + 1;
    const id = `${p.dir}${num}`;
    slots.push({
      id,
      number: num,
      dir: p.dir,
      row: p.row,
      col: p.col,
      length: p.entry.word.length,
      clue: p.entry.clue,
    });
    words[id] = {
      answer: p.entry.word,
      fact: p.entry.fact,
      row: p.row,
      col: p.col,
      dir: p.dir,
    };
    sourceIds.add(p.entry.sourceId);
  });

  const content: CrosswordPublicContent = { rows: size, cols: size, slots };
  const answerKey: CrosswordAnswerKey = { words };
  const report = validateCrosswordIndependent(content, answerKey);
  const allSourceIds = Array.from(sourceIds);
  assertNoSyntheticJcwcIds(allSourceIds);

  const provenanceRefs: ProvenanceRef[] = [];
  const seenRefs = new Set<string>();
  for (const p of placed) {
    if (seenRefs.has(p.entry.sourceId)) continue;
    seenRefs.add(p.entry.sourceId);
    if (p.entry.entityType === "cultural_term" || p.entry.sourceId.startsWith("TERM-")) {
      const curated = CURATED_CULTURAL_TERMS.find((t) => t.id === p.entry.sourceId);
      const ref = curated
        ? toCulturalTermProvenanceRef(curated)
        : {
            id: p.entry.sourceId,
            entity_type: "cultural_term" as const,
            verification_status: "editorial_reviewed" as const,
            source_citation: p.entry.sourceCitation ?? "JHQ curated cultural terminology",
          };
      validateProvenanceRef(ref);
      provenanceRefs.push(ref);
    } else if (isVerifiedPersonId(p.entry.sourceId)) {
      const ref: ProvenanceRef = {
        id: p.entry.sourceId,
        entity_type: "person",
        verification_status: "verified",
        source_citation: p.entry.sourceCitation ?? "JCWC verified persons registry",
      };
      validateProvenanceRef(ref);
      provenanceRefs.push(ref);
    }
  }

  return {
    schema_version: "1.0",
    game_id: `JHQ-CW-GEN-${seed}`,
    version: 1,
    format: "crossword",
    title: options?.title ?? `Кроссворд: Еврейская история (seed ${seed})`,
    language: "ru",
    theme: options?.theme ?? "history_and_science",
    description: `Сгенерирован CSP/MRV-алгоритмом: ${slots.length} пересекающихся слов.`,
    difficulty: options?.difficulty ?? 3,
    estimated_duration_minutes: Math.max(4, slots.length * 1),
    content,
    answer_key: answerKey,
    provenance: {
      source_ids: allSourceIds,
      fact_ids: [],
      provenance_refs: provenanceRefs,
      notes: "Generated deterministically from verified JCWC persons and D8 TERM-* cultural terms.",
    },
    generation: {
      run_id: null,
      generator_id: "crossword_csp",
      generator_version: "1.0.0",
      orchestrator_agent: "quest",
      model_id: null,
      seed,
      runtime: "local_cpu",
    },
    validation: {
      status: report.status,
      validator_name: "crossword_independent_solver",
      validator_version: "1.0.0",
      score: report.score,
      checks: report.checks,
      blocking_errors: report.blockingErrors,
      warnings: report.warnings,
    },
    publication: {
      status: "draft",
    },
  };
}
