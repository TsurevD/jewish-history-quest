// ============================================================================
// JHQ GAME FACTORY — PHASE 5 WORD SEARCH (תפזורת) GENERATOR & SOLVER
// Public client payload contains ONLY the grid + target words list (NO coords!).
// Server answer_key stores exact placed coordinates.
// ============================================================================

import type { GameDefinition } from "../types";

export interface WordSearchPublicContent {
  size: number;
  language: "ru" | "he";
  grid: string[][];
  targetWords: Array<{ word: string; hint: string }>;
}

export interface WordSearchCoord {
  r: number;
  c: number;
}

export interface WordSearchAnswerKey {
  placements: Record<string, WordSearchCoord[]>;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const RU_ALPHA = "АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЭЮЯ";
const HE_ALPHA = "אבגדהוזחטיכלמנסעפצקרשת";

export function solveWordSearchIndependent(
  grid: string[][],
  word: string
): WordSearchCoord[] | null {
  const dirs = [
    [0, 1], [1, 0], [1, 1], [1, -1],
    [0, -1], [-1, 0], [-1, -1], [-1, 1],
  ];
  const chars = Array.from(word);
  const rows = grid.length;
  const cols = grid[0]?.length ?? 0;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r][c] !== chars[0]) continue;
      for (const [dr, dc] of dirs) {
        const coords: WordSearchCoord[] = [];
        let ok = true;
        for (let i = 0; i < chars.length; i++) {
          const nr = r + dr * i;
          const nc = c + dc * i;
          if (nr < 0 || nr >= rows || nc < 0 || nc >= cols || grid[nr][nc] !== chars[i]) {
            ok = false;
            break;
          }
          coords.push({ r: nr, c: nc });
        }
        if (ok) return coords;
      }
    }
  }
  return null;
}

export function generateWordSearchGame(options: {
  seed?: number;
  size?: number;
  language?: "ru" | "he";
  title?: string;
  words: Array<{ word: string; hint: string; sourceId?: string }>;
}): GameDefinition<WordSearchPublicContent, WordSearchAnswerKey> {
  const seed = options.seed ?? 101;
  const size = options.size ?? 12;
  const language = options.language ?? "ru";
  const alpha = language === "he" ? HE_ALPHA : RU_ALPHA;
  const rng = mulberry32(seed);

  const grid: string[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => "")
  );
  const placements: Record<string, WordSearchCoord[]> = {};
  const dirs = language === "he"
    ? [[0, -1], [1, 0], [1, -1]]
    : [[0, 1], [1, 0], [1, 1]];

  const sorted = [...options.words]
    .map((w) => ({
      ...w,
      word: w.word.toUpperCase().replace(/Ё/g, "Е"),
    }))
    .sort((a, b) => Array.from(b.word).length - Array.from(a.word).length);

  for (const item of sorted) {
    const chars = Array.from(item.word);
    let placed = false;
    for (let attempt = 0; attempt < 200 && !placed; attempt++) {
      const [dr, dc] = dirs[Math.floor(rng() * dirs.length)];
      const r0 = Math.floor(rng() * size);
      const c0 = Math.floor(rng() * size);
      const coords: WordSearchCoord[] = [];
      let ok = true;
      for (let i = 0; i < chars.length; i++) {
        const nr = r0 + dr * i;
        const nc = c0 + dc * i;
        if (nr < 0 || nr >= size || nc < 0 || nc >= size) {
          ok = false;
          break;
        }
        if (grid[nr][nc] !== "" && grid[nr][nc] !== chars[i]) {
          ok = false;
          break;
        }
        coords.push({ r: nr, c: nc });
      }
      if (ok) {
        for (let i = 0; i < chars.length; i++) {
          grid[coords[i].r][coords[i].c] = chars[i];
        }
        placements[item.word] = coords;
        placed = true;
      }
    }
  }

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (grid[r][c] === "") {
        grid[r][c] = alpha[Math.floor(rng() * alpha.length)];
      }
    }
  }

  const targetWords = sorted
    .filter((w) => Boolean(placements[w.word]))
    .map((w) => ({ word: w.word, hint: w.hint }));

  const allSolved = targetWords.every((t) => solveWordSearchIndependent(grid, t.word) !== null);

  return {
    schema_version: "1.0",
    game_id: `JHQ-WS-GEN-${seed}`,
    version: 1,
    format: "word_search",
    title: options.title ?? `תפזורת: Поиск слов (seed ${seed})`,
    language,
    theme: "history_word_search",
    description: `Сетка ${size}×${size}, ${targetWords.length} слов.`,
    difficulty: 2,
    estimated_duration_minutes: 5,
    content: { size, language, grid, targetWords },
    answer_key: { placements },
    provenance: {
      source_ids: options.words.map((w) => w.sourceId).filter((s): s is string => Boolean(s)),
      fact_ids: [],
    },
    generation: {
      run_id: null,
      generator_id: "word_search_grid",
      generator_version: "1.0.0",
      model_id: null,
      seed,
      runtime: "local_cpu",
    },
    validation: {
      status: allSolved && targetWords.length === sorted.length ? "passed" : "failed",
      validator_version: "1.0.0",
      checks: [
        {
          name: "independent_grid_solver",
          status: allSolved ? "passed" : "failed",
          blocking: true,
          message: `${targetWords.length}/${sorted.length} words placed and independently verified`,
        },
      ],
    },
    publication: { status: "draft" },
  };
}
