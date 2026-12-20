// ============================================================================
// JHQ GAME FACTORY — BUILT-IN ALLOWLIST CONTENT SANITIZERS (Phases 1–5)
// Pure module (zero DB / Next.js imports).
// Every sanitizer builds brand-new objects strictly from allowlisted public
// fields — NEVER spreads `...raw`.
// `music_quiz` intentionally remains UNREGISTERED (fail-closed) until
// `audio_assets` rights/provenance records are verified and published.
// ============================================================================

import type { ContentSanitizer, GameFormat } from "./types";

function asString(value: unknown, field: string): string {
  if (typeof value !== "string") {
    throw new Error(`SANITIZER_INVALID_FIELD: expected string for ${field}`);
  }
  return value;
}

function asFiniteNumber(value: unknown, field: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`SANITIZER_INVALID_FIELD: expected number for ${field}`);
  }
  return value;
}

function asBoolean(value: unknown, field: string): boolean {
  if (typeof value !== "boolean") {
    throw new Error(`SANITIZER_INVALID_FIELD: expected boolean for ${field}`);
  }
  return value;
}

function asStringArray(value: unknown, field: string): string[] {
  if (!Array.isArray(value)) {
    throw new Error(`SANITIZER_INVALID_FIELD: expected string[] for ${field}`);
  }
  return value.map((item, i) => asString(item, `${field}[${i}]`));
}

/** Classic crossword public payload */
export const sanitizeCrosswordContent: ContentSanitizer<Record<string, unknown>> = (
  raw
) => {
  const rows = asFiniteNumber(raw.rows, "crossword.rows");
  const cols = asFiniteNumber(raw.cols, "crossword.cols");
  if (!Array.isArray(raw.slots)) {
    throw new Error("SANITIZER_INVALID_FIELD: expected array for crossword.slots");
  }

  const slots = raw.slots.map((entry, idx) => {
    const s = (entry ?? {}) as Record<string, unknown>;
    const dir = s.dir === "H" || s.dir === "V" ? s.dir : null;
    if (!dir) {
      throw new Error(`SANITIZER_INVALID_FIELD: invalid dir at crossword.slots[${idx}]`);
    }
    return {
      id: asString(s.id, `crossword.slots[${idx}].id`),
      number: asFiniteNumber(s.number, `crossword.slots[${idx}].number`),
      dir,
      row: asFiniteNumber(s.row, `crossword.slots[${idx}].row`),
      col: asFiniteNumber(s.col, `crossword.slots[${idx}].col`),
      length: asFiniteNumber(s.length, `crossword.slots[${idx}].length`),
      clue: asString(s.clue, `crossword.slots[${idx}].clue`),
    };
  });

  return { rows, cols, slots };
};

/** Quiz public payload (mirrors game-engine.ts ClientQuestion) */
export const sanitizeQuizContent: ContentSanitizer<Record<string, unknown>> = (raw) => {
  const mode = asString(raw.mode, "quiz.mode");
  if (!Array.isArray(raw.questions)) {
    throw new Error("SANITIZER_INVALID_FIELD: expected array for quiz.questions");
  }

  const validKinds = new Set(["choice", "detective", "timeline", "pilot_quest"]);
  const questions = raw.questions.map((entry, idx) => {
    const q = (entry ?? {}) as Record<string, unknown>;
    const kind = asString(q.kind, `quiz.questions[${idx}].kind`);
    if (!validKinds.has(kind)) {
      throw new Error(`SANITIZER_INVALID_FIELD: invalid kind at quiz.questions[${idx}]`);
    }

    const out: Record<string, unknown> = {
      index: asFiniteNumber(q.index, `quiz.questions[${idx}].index`),
      questionId: asString(q.questionId, `quiz.questions[${idx}].questionId`),
      kind,
      prompt: asString(q.prompt, `quiz.questions[${idx}].prompt`),
      maxPoints: asFiniteNumber(q.maxPoints, `quiz.questions[${idx}].maxPoints`),
      visualUrl: typeof q.visualUrl === "string" ? q.visualUrl : null,
    };

    if (typeof q.intro === "string") out.intro = q.intro;
    if (typeof q.situation === "string") out.situation = q.situation;
    if (Array.isArray(q.options)) {
      out.options = asStringArray(q.options, `quiz.questions[${idx}].options`);
    }
    if (Array.isArray(q.clues)) {
      out.clues = asStringArray(q.clues, `quiz.questions[${idx}].clues`);
    }
    if (Array.isArray(q.timelineItems)) {
      out.timelineItems = q.timelineItems.map((item, tIdx) => {
        const ti = (item ?? {}) as Record<string, unknown>;
        return {
          personId: asString(ti.personId, `quiz.questions[${idx}].timelineItems[${tIdx}].personId`),
          fullName: asString(ti.fullName, `quiz.questions[${idx}].timelineItems[${tIdx}].fullName`),
          profession: asString(
            ti.profession,
            `quiz.questions[${idx}].timelineItems[${tIdx}].profession`
          ),
        };
      });
    }
    if (typeof q.metaLabel === "string") out.metaLabel = q.metaLabel;
    if (typeof q.timeLimitSec === "number" && Number.isFinite(q.timeLimitSec)) {
      out.timeLimitSec = q.timeLimitSec;
    }

    return out;
  });

  return { mode, questions };
};

/** Word Search (Tafzoret) public payload — strips placements/coords/cells/fact */
export const sanitizeWordSearchContent: ContentSanitizer<Record<string, unknown>> = (
  raw
) => {
  const size = asFiniteNumber(raw.size, "word_search.size");
  const language =
    raw.language === "ru" || raw.language === "he" || raw.language === "en"
      ? raw.language
      : null;
  if (!language) {
    throw new Error("SANITIZER_INVALID_FIELD: invalid word_search.language");
  }
  if (!Array.isArray(raw.grid)) {
    throw new Error("SANITIZER_INVALID_FIELD: expected matrix for word_search.grid");
  }
  const grid = raw.grid.map((row, rIdx) => asStringArray(row, `word_search.grid[${rIdx}]`));

  if (!Array.isArray(raw.targetWords)) {
    throw new Error("SANITIZER_INVALID_FIELD: expected array for word_search.targetWords");
  }
  const targetWords = raw.targetWords.map((item, idx) => {
    const t = (item ?? {}) as Record<string, unknown>;
    const clean: Record<string, unknown> = {
      hint: asString(t.hint, `word_search.targetWords[${idx}].hint`),
    };
    if (typeof t.id === "string") clean.id = t.id;
    if (typeof t.word === "string") clean.word = t.word;
    if (typeof t.display === "string") clean.display = t.display;
    if (typeof t.length === "number" && Number.isFinite(t.length)) clean.length = t.length;
    return clean;
  });

  const out: Record<string, unknown> = { size, language, grid, targetWords };
  if (typeof raw.allowDiagonal === "boolean") out.allowDiagonal = raw.allowDiagonal;
  if (typeof raw.allowReverse === "boolean") out.allowReverse = raw.allowReverse;
  return out;
};

/** Rebus public payload — supports generator `operations` AND static `tiles` shapes */
export const sanitizeRebusContent: ContentSanitizer<Record<string, unknown>> = (raw) => {
  const answerLength = asFiniteNumber(raw.answerLength, "rebus.answerLength");
  const out: Record<string, unknown> = { answerLength };

  if (typeof raw.clueTitle === "string") out.clueTitle = raw.clueTitle;
  if (typeof raw.categoryHint === "string") out.categoryHint = raw.categoryHint;
  if (typeof raw.pack === "string") out.pack = raw.pack;

  if (Array.isArray(raw.operations)) {
    out.operations = raw.operations.map((entry, idx) => {
      const op = (entry ?? {}) as Record<string, unknown>;
      if (op.kind === "literal") {
        return {
          kind: "literal",
          text: asString(op.text, `rebus.operations[${idx}].text`),
        };
      }
      if (op.kind === "image") {
        const clean: Record<string, unknown> = {
          kind: "image",
          symbol: asString(op.symbol, `rebus.operations[${idx}].symbol`),
        };
        if (typeof op.dropLeading === "number" && Number.isFinite(op.dropLeading)) {
          clean.dropLeading = op.dropLeading;
        }
        if (typeof op.dropTrailing === "number" && Number.isFinite(op.dropTrailing)) {
          clean.dropTrailing = op.dropTrailing;
        }
        if (
          Array.isArray(op.replace) &&
          op.replace.length === 2 &&
          typeof op.replace[0] === "string" &&
          typeof op.replace[1] === "string"
        ) {
          clean.replace = [op.replace[0], op.replace[1]];
        }
        return clean;
      }
      throw new Error(`SANITIZER_INVALID_FIELD: invalid kind at rebus.operations[${idx}]`);
    });
  }

  if (Array.isArray(raw.tiles)) {
    out.tiles = raw.tiles.map((entry, idx) => {
      const tile = (entry ?? {}) as Record<string, unknown>;
      const kind =
        tile.kind === "picture" || tile.kind === "text" || tile.kind === "op"
          ? tile.kind
          : null;
      if (!kind) {
        throw new Error(`SANITIZER_INVALID_FIELD: invalid kind at rebus.tiles[${idx}]`);
      }
      const clean: Record<string, unknown> = { kind };
      if (typeof tile.symbol === "string") clean.symbol = tile.symbol;
      if (typeof tile.dropLeft === "number" && Number.isFinite(tile.dropLeft)) {
        clean.dropLeft = tile.dropLeft;
      }
      if (typeof tile.dropRight === "number" && Number.isFinite(tile.dropRight)) {
        clean.dropRight = tile.dropRight;
      }
      if (typeof tile.replaceRule === "string") clean.replaceRule = tile.replaceRule;
      if (typeof tile.text === "string") clean.text = tile.text;
      // Intentionally NEVER copies `baseWord` or `resultChunk`!
      return clean;
    });
  }

  if (!out.operations && !out.tiles) {
    throw new Error("SANITIZER_INVALID_FIELD: expected rebus.operations or rebus.tiles");
  }

  return out;
};

/** Logic Grid CSP puzzle public payload — strips assignment/solutionCount */
export const sanitizeLogicPuzzleContent: ContentSanitizer<Record<string, unknown>> = (
  raw
) => {
  const entities = asStringArray(raw.entities, "logic_puzzle.entities");
  const attributeLabel = asString(raw.attributeLabel, "logic_puzzle.attributeLabel");
  const values = asStringArray(raw.values, "logic_puzzle.values");
  if (!Array.isArray(raw.clues)) {
    throw new Error("SANITIZER_INVALID_FIELD: expected array for logic_puzzle.clues");
  }
  const clues = raw.clues.map((entry, idx) => {
    const c = (entry ?? {}) as Record<string, unknown>;
    return {
      id: asString(c.id, `logic_puzzle.clues[${idx}].id`),
      text: asString(c.text, `logic_puzzle.clues[${idx}].text`),
    };
  });

  return { entities, attributeLabel, values, clues };
};

/** Documentary Satire public payload — Tier 1 */
export const sanitizeSatireContent: ContentSanitizer<Record<string, unknown>> = (raw) => {
  const out: Record<string, unknown> = {
    cardId: asString(raw.cardId, "satire.cardId"),
    issueNumber: asString(raw.issueNumber, "satire.issueNumber"),
    section: asString(raw.section, "satire.section"),
    sectionLabel: asString(raw.sectionLabel, "satire.sectionLabel"),
    artId: asString(raw.artId, "satire.artId"),
    newspaperHeading: asString(raw.newspaperHeading, "satire.newspaperHeading"),
    caption: asString(raw.caption, "satire.caption"),
    feuilleton: asString(raw.feuilleton, "satire.feuilleton"),
    options: asStringArray(raw.options, "satire.options"),
    hintCount: asFiniteNumber(raw.hintCount, "satire.hintCount"),
  };
  if (typeof raw.caricatureImageUrl === "string") {
    out.caricatureImageUrl = raw.caricatureImageUrl;
  }
  if (typeof raw.caricatureCredit === "string") {
    out.caricatureCredit = raw.caricatureCredit;
  }
  if (typeof raw.caricatureIsAi === "boolean") {
    out.caricatureIsAi = raw.caricatureIsAi;
  }
  return out;
};

/** Truth or Satire public payload — Tier 1 */
export const sanitizeTruthOrSatireContent: ContentSanitizer<Record<string, unknown>> = (
  raw
) => ({
  itemId: asString(raw.itemId, "truth_or_satire.itemId"),
  issueNumber: asString(raw.issueNumber, "truth_or_satire.issueNumber"),
  newspaperTitle: asString(raw.newspaperTitle, "truth_or_satire.newspaperTitle"),
  eraBucket: asString(raw.eraBucket, "truth_or_satire.eraBucket"),
  eraLabel: asString(raw.eraLabel, "truth_or_satire.eraLabel"),
  headline: asString(raw.headline, "truth_or_satire.headline"),
  feuilleton: asString(raw.feuilleton, "truth_or_satire.feuilleton"),
});

/** Cryptic Crossword (Tashbetz Higayon) public payload — Tier 3 */
export const sanitizeCrypticCrosswordContent: ContentSanitizer<Record<string, unknown>> = (
  raw
) => {
  const lang = raw.lang === "ru" || raw.lang === "he" || raw.lang === "en" ? raw.lang : null;
  if (!lang) {
    throw new Error("SANITIZER_INVALID_FIELD: invalid cryptic_crossword.lang");
  }
  const rows = asFiniteNumber(raw.rows, "cryptic_crossword.rows");
  const cols = asFiniteNumber(raw.cols, "cryptic_crossword.cols");
  if (!Array.isArray(raw.slots)) {
    throw new Error("SANITIZER_INVALID_FIELD: expected array for cryptic_crossword.slots");
  }
  const slots = raw.slots.map((entry, idx) => {
    const s = (entry ?? {}) as Record<string, unknown>;
    const dir = s.dir === "across" || s.dir === "down" ? s.dir : null;
    if (!dir) {
      throw new Error(`SANITIZER_INVALID_FIELD: invalid dir at cryptic_crossword.slots[${idx}]`);
    }
    return {
      id: asString(s.id, `cryptic_crossword.slots[${idx}].id`),
      number: asFiniteNumber(s.number, `cryptic_crossword.slots[${idx}].number`),
      dir,
      row: asFiniteNumber(s.row, `cryptic_crossword.slots[${idx}].row`),
      col: asFiniteNumber(s.col, `cryptic_crossword.slots[${idx}].col`),
      length: asFiniteNumber(s.length, `cryptic_crossword.slots[${idx}].length`),
      clue: asString(s.clue, `cryptic_crossword.slots[${idx}].clue`),
      wordplayType: asString(s.wordplayType, `cryptic_crossword.slots[${idx}].wordplayType`),
    };
  });

  return { lang, rows, cols, slots };
};

/** Detective Investigation & Visual Clue Dossiers public payload — Tier 3 */
export const sanitizeDetectiveContent: ContentSanitizer<Record<string, unknown>> = (
  raw
) => {
  if (raw.variant === "case") {
    if (
      !Array.isArray(raw.documents) ||
      !Array.isArray(raw.photos) ||
      !Array.isArray(raw.witnesses) ||
      !Array.isArray(raw.questions)
    ) {
      throw new Error("SANITIZER_INVALID_FIELD: incomplete detective case arrays");
    }
    return {
      variant: "case",
      caseNumber: asString(raw.caseNumber, "detective.caseNumber"),
      era: asString(raw.era, "detective.era"),
      region: asString(raw.region, "detective.region"),
      difficultyLabel: asString(raw.difficultyLabel, "detective.difficultyLabel"),
      brief: asString(raw.brief, "detective.brief"),
      documents: raw.documents.map((d, idx) => {
        const doc = (d ?? {}) as Record<string, unknown>;
        return {
          id: asString(doc.id, `detective.documents[${idx}].id`),
          title: asString(doc.title, `detective.documents[${idx}].title`),
          datePlace: asString(doc.datePlace, `detective.documents[${idx}].datePlace`),
          archiveTag: asString(doc.archiveTag, `detective.documents[${idx}].archiveTag`),
          excerpt: asString(doc.excerpt, `detective.documents[${idx}].excerpt`),
        };
      }),
      photos: raw.photos.map((p, idx) => {
        const ph = (p ?? {}) as Record<string, unknown>;
        return {
          id: asString(ph.id, `detective.photos[${idx}].id`),
          imageUrl: asString(ph.imageUrl, `detective.photos[${idx}].imageUrl`),
          captionBeforeSolve: asString(
            ph.captionBeforeSolve,
            `detective.photos[${idx}].captionBeforeSolve`
          ),
          isAiReconstruction: asBoolean(
            ph.isAiReconstruction,
            `detective.photos[${idx}].isAiReconstruction`
          ),
          licenseNote: asString(ph.licenseNote, `detective.photos[${idx}].licenseNote`),
        };
      }),
      witnesses: raw.witnesses.map((w, idx) => {
        const wit = (w ?? {}) as Record<string, unknown>;
        return {
          id: asString(wit.id, `detective.witnesses[${idx}].id`),
          name: asString(wit.name, `detective.witnesses[${idx}].name`),
          role: asString(wit.role, `detective.witnesses[${idx}].role`),
          era: asString(wit.era, `detective.witnesses[${idx}].era`),
          testimony: asString(wit.testimony, `detective.witnesses[${idx}].testimony`),
        };
      }),
      questions: raw.questions.map((q, idx) => {
        const qq = (q ?? {}) as Record<string, unknown>;
        return {
          id: asString(qq.id, `detective.questions[${idx}].id`),
          prompt: asString(qq.prompt, `detective.questions[${idx}].prompt`),
          options: asStringArray(qq.options, `detective.questions[${idx}].options`),
        };
      }),
    };
  }

  if (raw.variant === "visual_dossier") {
    if (!Array.isArray(raw.revealedClues)) {
      throw new Error("SANITIZER_INVALID_FIELD: expected detective.revealedClues array");
    }
    return {
      variant: "visual_dossier",
      dossierNumber: asString(raw.dossierNumber, "detective.dossierNumber"),
      difficultyLabel: asString(raw.difficultyLabel, "detective.difficultyLabel"),
      intro: asString(raw.intro, "detective.intro"),
      options: asStringArray(raw.options, "detective.options"),
      totalClues: asFiniteNumber(raw.totalClues, "detective.totalClues"),
      revealedClues: raw.revealedClues.map((c, idx) => {
        const clue = (c ?? {}) as Record<string, unknown>;
        const clean: Record<string, unknown> = {
          number: asFiniteNumber(clue.number, `detective.revealedClues[${idx}].number`),
          title: asString(clue.title, `detective.revealedClues[${idx}].title`),
          description: asString(
            clue.description,
            `detective.revealedClues[${idx}].description`
          ),
          imageUrl: asString(clue.imageUrl, `detective.revealedClues[${idx}].imageUrl`),
          imageAlt: asString(clue.imageAlt, `detective.revealedClues[${idx}].imageAlt`),
          objectPosition: asString(
            clue.objectPosition,
            `detective.revealedClues[${idx}].objectPosition`
          ),
          zoomScale: asFiniteNumber(
            clue.zoomScale,
            `detective.revealedClues[${idx}].zoomScale`
          ),
          detailBadge: asString(
            clue.detailBadge,
            `detective.revealedClues[${idx}].detailBadge`
          ),
        };
        if (typeof clue.isAiReconstruction === "boolean") {
          clean.isAiReconstruction = clue.isAiReconstruction;
        }
        return clean;
      }),
    };
  }

  throw new Error("SANITIZER_INVALID_FIELD: detective.variant must be 'case' or 'visual_dossier'");
};

/** Quiz Night public view sanitizer (strips answers, correct_indices, explanations, sources, person_ids) */
export const sanitizeQuizNightContent: ContentSanitizer<Record<string, unknown>> = (
  raw
) => {
  if (!Array.isArray(raw.rounds)) {
    throw new Error("SANITIZER_INVALID_FIELD: expected quiz_night.rounds array");
  }
  const rounds = raw.rounds.map((r, rIdx) => {
    const round = (r ?? {}) as Record<string, unknown>;
    if (!Array.isArray(round.questions)) {
      throw new Error(`SANITIZER_INVALID_FIELD: expected quiz_night.rounds[${rIdx}].questions`);
    }
    return {
      round_number: asFiniteNumber(round.round_number, `quiz_night.rounds[${rIdx}].round_number`),
      title: asString(round.title, `quiz_night.rounds[${rIdx}].title`),
      questions: round.questions.map((q, qIdx) => {
        const qq = (q ?? {}) as Record<string, unknown>;
        const clean: Record<string, unknown> = {
          id: asString(qq.id, `quiz_night.rounds[${rIdx}].questions[${qIdx}].id`),
          question_type: asString(
            qq.question_type,
            `quiz_night.rounds[${rIdx}].questions[${qIdx}].question_type`
          ),
          difficulty: asString(
            qq.difficulty,
            `quiz_night.rounds[${rIdx}].questions[${qIdx}].difficulty`
          ),
          prompt: asString(
            qq.prompt ?? qq.question ?? "",
            `quiz_night.rounds[${rIdx}].questions[${qIdx}].prompt`
          ),
        };
        if (Array.isArray(qq.options)) {
          clean.options = asStringArray(
            qq.options,
            `quiz_night.rounds[${rIdx}].questions[${qIdx}].options`
          );
        }
        return clean;
      }),
    };
  });
  return { rounds };
};

export const BUILT_IN_CONTENT_SANITIZERS: ReadonlyArray<{
  format: GameFormat;
  sanitizer: ContentSanitizer<Record<string, unknown>>;
}> = [
  { format: "crossword", sanitizer: sanitizeCrosswordContent },
  { format: "quiz", sanitizer: sanitizeQuizContent },
  { format: "quiz_night", sanitizer: sanitizeQuizNightContent },
  { format: "word_search", sanitizer: sanitizeWordSearchContent },
  { format: "rebus", sanitizer: sanitizeRebusContent },
  { format: "logic_puzzle", sanitizer: sanitizeLogicPuzzleContent },
  { format: "satire", sanitizer: sanitizeSatireContent },
  { format: "truth_or_satire", sanitizer: sanitizeTruthOrSatireContent },
  { format: "cryptic_crossword", sanitizer: sanitizeCrypticCrosswordContent },
  { format: "detective", sanitizer: sanitizeDetectiveContent },
  { format: "photo_quiz", sanitizer: sanitizeDetectiveContent },
];
