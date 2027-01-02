"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRightLeft,
  CheckCircle2,
  Eye,
  Lightbulb,
  RotateCcw,
  Sparkles,
  Trophy,
} from "lucide-react";
import { CLASSIC_CROSSWORD_PUZZLE, type CrosswordDirection, type CrosswordWord } from "@/lib/crossword-data";
import { gaEvent } from "@/lib/gtag";

interface CellMeta {
  row: number;
  col: number;
  solution: string;
  number?: number;
  wordIds: string[];
}

const STORAGE_KEY = `jhq_classic_crossword_v1_${CLASSIC_CROSSWORD_PUZZLE.id}`;

function normalizeChar(ch: string): string {
  const upper = ch.toUpperCase().replace("Ё", "Е");
  return /^[А-Я]$/.test(upper) ? upper : "";
}

function keyOf(r: number, c: number): string {
  return `${r},${c}`;
}

export function ClassicCrosswordGame() {
  const puzzle = CLASSIC_CROSSWORD_PUZZLE;
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const completedRef = useRef(false);

  const { cellMap, wordCellsMap, sortedH, sortedV, totalCells } = useMemo(() => {
    const map = new Map<string, CellMeta>();
    const wCells = new Map<string, string[]>();

    for (const w of puzzle.words) {
      const cells: string[] = [];
      for (let i = 0; i < w.answer.length; i++) {
        const r = w.dir === "H" ? w.row : w.row + i;
        const c = w.dir === "H" ? w.col + i : w.col;
        const k = keyOf(r, c);
        cells.push(k);
        const existing = map.get(k);
        const sol = normalizeChar(w.answer[i]);
        if (existing) {
          if (!existing.wordIds.includes(w.id)) existing.wordIds.push(w.id);
          if (i === 0) existing.number = w.number;
        } else {
          map.set(k, {
            row: r,
            col: c,
            solution: sol,
            number: i === 0 ? w.number : undefined,
            wordIds: [w.id],
          });
        }
      }
      wCells.set(w.id, cells);
    }

    const h = puzzle.words.filter((w) => w.dir === "H").sort((a, b) => a.number - b.number);
    const v = puzzle.words.filter((w) => w.dir === "V").sort((a, b) => a.number - b.number);

    return { cellMap: map, wordCellsMap: wCells, sortedH: h, sortedV: v, totalCells: map.size };
  }, [puzzle]);

  const wordsById = useMemo(() => {
    const m = new Map<string, CrosswordWord>();
    for (const w of puzzle.words) m.set(w.id, w);
    return m;
  }, [puzzle]);

  const [values, setValues] = useState<Record<string, string>>({});
  const [checkedMarks, setCheckedMarks] = useState<Record<string, "ok" | "err">>({});
  const [activeCell, setActiveCell] = useState<string>(() => keyOf(sortedH[0].row, sortedH[0].col));
  const [activeDir, setActiveDir] = useState<CrosswordDirection>("H");
  const [hydrated, setHydrated] = useState(false);
  const [wordMode, setWordMode] = useState(false);
  const [wordDraft, setWordDraft] = useState("");

  useEffect(() => {
    if (window.matchMedia("(max-width: 640px)").matches) setWordMode(true);
  }, []);

  // Restore saved progress from localStorage
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, string>;
        if (parsed && typeof parsed === "object") {
          const clean: Record<string, string> = {};
          for (const [k, v] of Object.entries(parsed)) {
            if (cellMap.has(k) && typeof v === "string") {
              const ch = normalizeChar(v);
              if (ch) clean[k] = ch;
            }
          }
          setValues(clean);
        }
      }
    } catch {
      // ignore storage errors
    } finally {
      setHydrated(true);
    }
  }, [cellMap]);

  // Persist progress
  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(values));
    } catch {
      // ignore storage errors
    }
  }, [values, hydrated]);

  // Resolve active word based on active cell + preferred direction
  const activeWord = useMemo<CrosswordWord | null>(() => {
    const meta = cellMap.get(activeCell);
    if (!meta) return sortedH[0] ?? null;
    const sameDir = meta.wordIds
      .map((id) => wordsById.get(id)!)
      .find((w) => w && w.dir === activeDir);
    if (sameDir) return sameDir;
    const first = wordsById.get(meta.wordIds[0]);
    return first ?? null;
  }, [activeCell, activeDir, cellMap, wordsById, sortedH]);

  const activeWordCells = useMemo(
    () => new Set(activeWord ? wordCellsMap.get(activeWord.id) ?? [] : []),
    [activeWord, wordCellsMap]
  );

  // Compute solved words & correct letter count
  const { solvedWords, correctLetters, filledLetters } = useMemo(() => {
    const solved = new Set<string>();
    for (const w of puzzle.words) {
      const cells = wordCellsMap.get(w.id) ?? [];
      if (cells.length > 0 && cells.every((k) => values[k] === cellMap.get(k)?.solution)) {
        solved.add(w.id);
      }
    }
    let correct = 0;
    let filled = 0;
    for (const [k, meta] of cellMap.entries()) {
      const v = values[k];
      if (v) {
        filled++;
        if (v === meta.solution) correct++;
      }
    }
    return { solvedWords: solved, correctLetters: correct, filledLetters: filled };
  }, [puzzle, wordCellsMap, values, cellMap]);

  const allSolved = solvedWords.size === puzzle.words.length;

  useEffect(() => {
    if (allSolved && !completedRef.current && hydrated) {
      completedRef.current = true;
      gaEvent("game_completed", {
        game_mode: "classic_crossword",
        pack_id: puzzle.id,
        score: solvedWords.size,
        correct_answers: solvedWords.size,
        planned_questions: puzzle.words.length,
      });
    }
  }, [allSolved, hydrated, puzzle.id, puzzle.words.length, solvedWords.size]);

  const focusCell = (k: string) => {
    setActiveCell(k);
    const el = inputRefs.current[k];
    if (el) {
      el.focus();
      el.select();
    }
  };

  const handleCellClick = (k: string) => {
    const meta = cellMap.get(k);
    if (!meta) return;
    if (activeCell === k && meta.wordIds.length > 1) {
      setActiveDir((d) => (d === "H" ? "V" : "H"));
    } else if (!meta.wordIds.some((id) => wordsById.get(id)?.dir === activeDir)) {
      const fallback = wordsById.get(meta.wordIds[0]);
      if (fallback) setActiveDir(fallback.dir);
    }
    setActiveCell(k);
  };

  const selectWord = (w: CrosswordWord) => {
    setActiveDir(w.dir);
    const cells = wordCellsMap.get(w.id) ?? [];
    const firstEmpty = cells.find((k) => !values[k]) ?? cells[0];
    if (firstEmpty) focusCell(firstEmpty);
  };

  const moveWithinWord = (k: string, step: 1 | -1) => {
    if (!activeWord) return;
    const cells = wordCellsMap.get(activeWord.id) ?? [];
    const idx = cells.indexOf(k);
    if (idx === -1) return;
    const nextIdx = idx + step;
    if (nextIdx >= 0 && nextIdx < cells.length) {
      focusCell(cells[nextIdx]);
    }
  };

  const handleInputChange = (k: string, raw: string) => {
    const last = raw.slice(-1);
    if (!last) {
      setValues((prev) => {
        const next = { ...prev };
        delete next[k];
        return next;
      });
      setCheckedMarks((prev) => {
        const next = { ...prev };
        delete next[k];
        return next;
      });
      return;
    }
    const ch = normalizeChar(last);
    if (!ch) return;
    setValues((prev) => ({ ...prev, [k]: ch }));
    setCheckedMarks((prev) => {
      const next = { ...prev };
      delete next[k];
      return next;
    });
    moveWithinWord(k, 1);
  };

  const handleKeyDown = (k: string, e: React.KeyboardEvent<HTMLInputElement>) => {
    const meta = cellMap.get(k);
    if (!meta) return;

    if (e.key === "Backspace") {
      if (!values[k]) {
        e.preventDefault();
        moveWithinWord(k, -1);
      } else {
        setValues((prev) => {
          const next = { ...prev };
          delete next[k];
          return next;
        });
        setCheckedMarks((prev) => {
          const next = { ...prev };
          delete next[k];
          return next;
        });
        e.preventDefault();
      }
      return;
    }

    if (e.key === " " || e.key === "Enter") {
      if (meta.wordIds.length > 1) {
        e.preventDefault();
        setActiveDir((d) => (d === "H" ? "V" : "H"));
      }
      return;
    }

    const deltas: Record<string, [number, number, CrosswordDirection]> = {
      ArrowRight: [0, 1, "H"],
      ArrowLeft: [0, -1, "H"],
      ArrowDown: [1, 0, "V"],
      ArrowUp: [-1, 0, "V"],
    };
    const move = deltas[e.key];
    if (move) {
      e.preventDefault();
      const [dr, dc, dir] = move;
      setActiveDir(dir);
      const nk = keyOf(meta.row + dr, meta.col + dc);
      if (cellMap.has(nk)) focusCell(nk);
    }
  };

  const handleCheckAll = () => {
    const marks: Record<string, "ok" | "err"> = {};
    for (const [k, meta] of cellMap.entries()) {
      const v = values[k];
      if (!v) continue;
      marks[k] = v === meta.solution ? "ok" : "err";
    }
    setCheckedMarks(marks);
  };

  const handleHintLetter = () => {
    const meta = cellMap.get(activeCell);
    if (!meta) return;
    let target = activeCell;
    if (values[target] === meta.solution && activeWord) {
      const cells = wordCellsMap.get(activeWord.id) ?? [];
      const wrongOrEmpty = cells.find((k) => values[k] !== cellMap.get(k)?.solution);
      if (wrongOrEmpty) target = wrongOrEmpty;
    }
    const tMeta = cellMap.get(target);
    if (!tMeta) return;
    setValues((prev) => ({ ...prev, [target]: tMeta.solution }));
    setCheckedMarks((prev) => ({ ...prev, [target]: "ok" }));
    focusCell(target);
  };

  const handleRevealWord = () => {
    if (!activeWord) return;
    const cells = wordCellsMap.get(activeWord.id) ?? [];
    setValues((prev) => {
      const next = { ...prev };
      for (const k of cells) {
        const s = cellMap.get(k)?.solution;
        if (s) next[k] = s;
      }
      return next;
    });
    setCheckedMarks((prev) => {
      const next = { ...prev };
      for (const k of cells) next[k] = "ok";
      return next;
    });
  };

  const handleReset = () => {
    completedRef.current = false;
    setValues({});
    setCheckedMarks({});
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const solvedFacts = useMemo(
    () => puzzle.words.filter((w) => solvedWords.has(w.id)),
    [puzzle.words, solvedWords]
  );

  const progressPct = Math.round((correctLetters / totalCells) * 100);

  return (
    <div className="space-y-6">
      {/* Progress & Toolbar */}
      <div className="card-surface flex flex-col gap-4 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
            <span className="rounded-full bg-[var(--color-brass-soft)] px-3 py-1 text-[var(--color-brass-dark)]">
              Слова: {solvedWords.size} / {puzzle.words.length}
            </span>
            <span className="rounded-full bg-[var(--color-parchment)] px-3 py-1 text-[var(--color-ink)]">
              Букв: {filledLetters} / {totalCells}
            </span>
            <span className="font-mono text-[var(--color-ink-muted)]">{progressPct}% верно</span>
          </div>
          <div className="h-2 w-full max-w-md overflow-hidden rounded-full bg-[var(--color-border-warm)]/60">
            <div
              className="h-full rounded-full bg-[var(--color-brass)] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCheckAll}
            className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-ink)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--color-brass-dark)]"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            Проверить
          </button>
          <button
            type="button"
            onClick={handleHintLetter}
            className="btn-tactile inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-border-warm)] bg-white px-3.5 py-2 text-xs font-semibold text-[var(--color-ink)] hover:border-[var(--color-brass)] hover:bg-[var(--color-brass-soft)]"
          >
            <Lightbulb className="h-3.5 w-3.5 text-[var(--color-brass-dark)]" />
            Буква
          </button>
          <button
            type="button"
            onClick={handleRevealWord}
            className="btn-tactile inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-border-warm)] bg-white px-3.5 py-2 text-xs font-semibold text-[var(--color-ink)] hover:border-[var(--color-brass)]"
          >
            <Eye className="h-3.5 w-3.5 text-[var(--color-ink-muted)]" />
            Слово
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="btn-tactile inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-border-warm)] bg-white px-3 py-2 text-xs font-semibold text-[var(--color-ink-muted)] hover:border-red-300 hover:text-red-700"
            title="Сбросить кроссворд"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Сброс
          </button>
        </div>
      </div>

      {/* Victory Banner */}
      {allSolved && (
        <div className="rounded-3xl border border-emerald-300 bg-gradient-to-r from-emerald-50 via-amber-50 to-emerald-50 p-6 text-center shadow-[var(--shadow-card)]">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-sm">
            <Trophy className="h-6 w-6" />
          </div>
          <h2 className="mt-3 font-display text-2xl font-bold text-[var(--color-ink)]">
            Кроссворд полностью разгадан!
          </h2>
          <p className="mt-1 text-sm text-[var(--color-ink-muted)]">
            Все 23 слова открыты — ниже собраны все исторические факты выпуска.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-3">
            <Link
              href="/play?mode=cryptic_crossword"
              className="btn-tactile inline-flex items-center gap-2 rounded-full bg-[var(--color-ink)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-brass-dark)]"
            >
              <Sparkles className="h-4 w-4 text-amber-300" />
              Логический кроссворд
            </Link>
            <Link
              href="/rubrics"
              className="btn-tactile inline-flex items-center gap-2 rounded-full border border-[var(--color-border-warm)] bg-white px-5 py-2.5 text-sm font-semibold text-[var(--color-ink)] hover:bg-[var(--color-brass-soft)]"
            >
              К другим рубрикам
            </Link>
          </div>
        </div>
      )}

      {/* Main Split: Active Clue + Grid | Clue Lists */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="min-w-0 space-y-4 lg:col-span-7">
          {/* Active Clue Banner (always visible right above the grid) */}
          {activeWord && (
            <div className="flex items-start justify-between gap-3 rounded-2xl border border-[var(--color-brass)]/45 bg-[var(--color-brass-soft)] px-4 py-3.5 shadow-2xs">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[var(--color-brass-dark)]">
                  <span className="rounded-md bg-[var(--color-ink)] px-2 py-0.5 font-mono text-white">
                    {activeWord.number} {activeWord.dir === "H" ? "→" : "↓"}
                  </span>
                  <span>{activeWord.dir === "H" ? "По горизонтали" : "По вертикали"}</span>
                  <span className="font-mono">({activeWord.answer.length} букв)</span>
                  {solvedWords.has(activeWord.id) && (
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                      Верно ✓
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-sm font-medium leading-snug text-[var(--color-ink)]">
                  {activeWord.clue}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveDir((d) => (d === "H" ? "V" : "H"))}
                className="btn-tactile flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--color-brass)]/35 bg-white text-[var(--color-brass-dark)] hover:bg-[var(--color-ink)] hover:text-white"
                title="Сменить направление (Пробел)"
                aria-label="Сменить направление"
              >
                <ArrowRightLeft className="h-4 w-4" />
              </button>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setWordMode(true)}
              className={`min-h-11 rounded-xl px-4 text-base font-semibold ${wordMode ? "bg-[var(--color-ink)] text-white" : "border border-[var(--color-border-warm)] bg-white"}`}
            >
              Слово за словом
            </button>
            <button
              type="button"
              onClick={() => setWordMode(false)}
              className={`min-h-11 rounded-xl px-4 text-base font-semibold ${!wordMode ? "bg-[var(--color-ink)] text-white" : "border border-[var(--color-border-warm)] bg-white"}`}
            >
              Вся сетка
            </button>
          </div>

          {wordMode && activeWord && (
            <form
              className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-4"
              onSubmit={(e) => {
                e.preventDefault();
                const letters = wordDraft.toUpperCase().replace(/Ё/g, "Е").replace(/[^А-Я]/g, "");
                const cells = wordCellsMap.get(activeWord.id) ?? [];
                setValues((prev) => {
                  const next = { ...prev };
                  cells.forEach((cell, i) => {
                    if (letters[i]) next[cell] = letters[i];
                  });
                  return next;
                });
              }}
            >
              <label className="block text-base font-semibold text-[var(--color-ink)]">
                Впишите слово целиком
                <input
                  value={wordDraft}
                  onChange={(e) => setWordDraft(e.target.value)}
                  className="mt-2 min-h-12 w-full rounded-xl border border-[var(--color-border-warm)] px-3 text-lg uppercase"
                  autoCapitalize="characters"
                />
              </label>
              <button type="submit" className="btn-tactile mt-3 inline-flex min-h-12 items-center rounded-xl bg-[var(--color-brass)] px-5 text-base font-semibold text-white">
                Записать слово
              </button>
            </form>
          )}

          {/* 15x15 Grid */}
          <div className={`card-surface overflow-x-auto rounded-3xl p-3 sm:p-5 ${wordMode ? "hidden sm:block" : ""}`}>
            <div
              className="mx-auto grid gap-[2px] rounded-xl bg-[#1a283d] p-[3px] shadow-inner"
              style={{
                gridTemplateColumns: `repeat(${puzzle.cols}, minmax(0, 1fr))`,
                width: "100%",
                maxWidth: "580px",
                minWidth: wordMode ? undefined : "440px",
              }}
            >
              {Array.from({ length: puzzle.rows }).map((_, r) =>
                Array.from({ length: puzzle.cols }).map((__, c) => {
                  const k = keyOf(r, c);
                  const meta = cellMap.get(k);
                  if (!meta) {
                    return <div key={k} className="aspect-square bg-[#1a283d]" aria-hidden="true" />;
                  }
                  const isActive = activeCell === k;
                  const inActiveWord = activeWordCells.has(k);
                  const mark = checkedMarks[k];
                  const val = values[k] ?? "";
                  const isWordSolved = meta.wordIds.some((id) => solvedWords.has(id));

                  let bgClass = "bg-white";
                  if (mark === "err") bgClass = "bg-red-100";
                  else if (mark === "ok" || isWordSolved) bgClass = "bg-emerald-50";
                  else if (isActive) bgClass = "bg-amber-200";
                  else if (inActiveWord) bgClass = "bg-amber-50";

                  return (
                    <div
                      key={k}
                      className={`relative aspect-square transition-colors ${bgClass} ${
                        isActive ? "z-10 ring-2 ring-[var(--color-brass-dark)]" : ""
                      }`}
                      onClick={() => handleCellClick(k)}
                    >
                      {meta.number !== undefined && (
                        <span className="pointer-events-none absolute left-[2px] top-[1px] select-none font-mono text-[8px] font-bold leading-none text-[var(--color-ink-muted)] sm:text-[9px]">
                          {meta.number}
                        </span>
                      )}
                      <input
                        ref={(el) => {
                          inputRefs.current[k] = el;
                        }}
                        type="text"
                        inputMode="text"
                        autoCapitalize="characters"
                        autoComplete="off"
                        autoCorrect="off"
                        spellCheck={false}
                        maxLength={2}
                        value={val}
                        onFocus={() => handleCellClick(k)}
                        onChange={(e) => handleInputChange(k, e.target.value)}
                        onKeyDown={(e) => handleKeyDown(k, e)}
                        aria-label={`Клетка ${r + 1}:${c + 1}`}
                        className={`h-full w-full cursor-pointer bg-transparent pt-1 text-center font-display text-sm font-bold uppercase leading-none outline-none sm:text-base ${
                          mark === "err"
                            ? "text-red-700"
                            : mark === "ok" || isWordSolved
                              ? "text-emerald-800"
                              : "text-[var(--color-ink)]"
                        }`}
                      />
                    </div>
                  );
                })
              )}
            </div>
            <p className="mt-3 text-center text-xs leading-relaxed text-[var(--color-ink-muted)]">
              <span className="sm:hidden">Проведите пальцем по сетке влево/вправо для удобства нажатия. </span>
              Нажмите на клетку повторно (или <kbd className="rounded border border-[var(--color-border-warm)] px-1 font-mono">Пробел</kbd>), чтобы переключить направление. Прогресс сохраняется автоматически.
            </p>
          </div>
        </div>

        {/* Clue Lists */}
        <div className="space-y-4 lg:col-span-5">
          {[
            { title: "По горизонтали", dir: "H" as const, items: sortedH },
            { title: "По вертикали", dir: "V" as const, items: sortedV },
          ].map((group) => (
            <section key={group.dir} className="card-surface rounded-2xl p-4 sm:p-5">
              <h2 className="font-display text-lg font-bold text-[var(--color-ink)]">
                {group.title}{" "}
                <span className="font-mono text-xs font-semibold text-[var(--color-ink-muted)]">
                  ({group.items.filter((w) => solvedWords.has(w.id)).length}/{group.items.length})
                </span>
              </h2>
              <ul className="scroll-thin mt-3 max-h-[300px] space-y-1.5 overflow-y-auto pr-1">
                {group.items.map((w) => {
                  const isSel = activeWord?.id === w.id;
                  const isDone = solvedWords.has(w.id);
                  return (
                    <li key={w.id}>
                      <button
                        type="button"
                        onClick={() => selectWord(w)}
                        className={`flex w-full items-start gap-2.5 rounded-xl px-3 py-2 text-left text-xs transition-colors sm:text-[13px] ${
                          isSel
                            ? "bg-[var(--color-ink)] text-white"
                            : isDone
                              ? "bg-emerald-50 text-emerald-900 hover:bg-emerald-100"
                              : "bg-[var(--color-parchment)]/65 text-[var(--color-ink)] hover:bg-[var(--color-brass-soft)]"
                        }`}
                      >
                        <span
                          className={`mt-0.5 shrink-0 font-mono text-[11px] font-bold ${
                            isSel
                              ? "text-amber-300"
                              : isDone
                                ? "text-emerald-700"
                                : "text-[var(--color-brass-dark)]"
                          }`}
                        >
                          {w.number}.
                        </span>
                        <span className="flex-1 leading-snug">{w.clue}</span>
                        <span
                          className={`shrink-0 font-mono text-[10px] ${
                            isSel ? "text-slate-300" : isDone ? "text-emerald-700" : "text-[var(--color-ink-muted)]"
                          }`}
                        >
                          {isDone ? "✓" : w.answer.length}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      </div>

      {/* Unlocked Historical Facts */}
      {solvedFacts.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-xl font-bold text-[var(--color-ink)]">
            Открытые исторические факты ({solvedFacts.length} / {puzzle.words.length})
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {solvedFacts.map((w) => (
              <div
                key={w.id}
                className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-2xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-base font-bold text-[var(--color-ink)]">
                    {w.answer}
                  </span>
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-700">
                    {w.number} {w.dir === "H" ? "→" : "↓"}
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-ink-muted)]">
                  {w.fact}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="flex justify-center pt-2">
        <Link
          href="/rubrics"
          className="inline-flex items-center gap-2 rounded-full border border-[var(--color-border-warm)] bg-white/85 px-5 py-2.5 text-sm font-semibold text-[var(--color-ink)] hover:bg-[var(--color-brass-soft)]"
        >
          <ArrowLeft className="h-4 w-4 text-[var(--color-brass-dark)]" />
          Все спецрубрики и головоломки
        </Link>
      </div>
    </div>
  );
}
