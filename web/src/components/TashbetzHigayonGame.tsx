"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  ExternalLink,
  Lightbulb,
  RotateCcw,
  Sparkles,
  Trophy,
} from "lucide-react";
import {
  CRYPTIC_CROSSWORD_PACKS,
  type CrypticClue,
} from "@/lib/word-puzzles-data";

function normalizeLetter(ch: string, lang: "ru" | "he"): string {
  const s = ch.trim().toUpperCase();
  if (!s) return "";
  const last = Array.from(s).pop() ?? "";
  if (lang === "ru") {
    return last === "Ё" ? "Е" : last;
  }
  // Hebrew final forms normalized only when comparing if needed, keep exact letter in cell
  return last;
}

function hebrewEqual(a: string, b: string): boolean {
  const map: Record<string, string> = { ך: "כ", ם: "מ", ן: "נ", ף: "פ", ץ: "צ" };
  return (map[a] ?? a) === (map[b] ?? b);
}

function lettersMatch(a: string, b: string, lang: "ru" | "he"): boolean {
  if (!a || !b) return false;
  if (lang === "he") return hebrewEqual(a, b);
  return normalizeLetter(a, "ru") === normalizeLetter(b, "ru");
}

function clueCells(c: CrypticClue): Array<{ r: number; c: number; ch: string }> {
  return Array.from(c.answer).map((ch, i) => ({
    r: c.row + (c.dir === "down" ? i : 0),
    c: c.col + (c.dir === "across" ? i : 0),
    ch,
  }));
}

export function TashbetzHigayonGame({ onExit }: { onExit: () => void }) {
  const [packIdx, setPackIdx] = useState(0);
  const [entries, setEntries] = useState<Record<string, string>>({});
  const [activeClueKey, setActiveClueKey] = useState<string>(
    `${CRYPTIC_CROSSWORD_PACKS[0].clues[0].number}-${CRYPTIC_CROSSWORD_PACKS[0].clues[0].dir}`
  );
  const [shownHints, setShownHints] = useState<Record<string, boolean>>({});
  const [checkedStatus, setCheckedStatus] = useState<Record<string, "ok" | "bad">>({});
  const [revealsUsed, setRevealsUsed] = useState(0);
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const pack = CRYPTIC_CROSSWORD_PACKS[packIdx];
  const isRtl = pack.lang === "he";

  // Build cell metadata map
  const { solutionMap, numberMap, cellToClues } = useMemo(() => {
    const sol = new Map<string, string>();
    const nums = new Map<string, number>();
    const c2c = new Map<string, string[]>();
    for (const cl of pack.clues) {
      const ck = `${cl.number}-${cl.dir}`;
      const startKey = `${cl.row},${cl.col}`;
      if (!nums.has(startKey)) nums.set(startKey, cl.number);
      for (const cell of clueCells(cl)) {
        const k = `${cell.r},${cell.c}`;
        sol.set(k, cell.ch);
        const list = c2c.get(k) ?? [];
        if (!list.includes(ck)) list.push(ck);
        c2c.set(k, list);
      }
    }
    return { solutionMap: sol, numberMap: nums, cellToClues: c2c };
  }, [pack]);

  const activeClue =
    pack.clues.find((c) => `${c.number}-${c.dir}` === activeClueKey) ?? pack.clues[0];

  const activeCellSet = useMemo(() => {
    return new Set(clueCells(activeClue).map(({ r, c }) => `${r},${c}`));
  }, [activeClue]);

  const solvedClueKeys = useMemo(() => {
    const solved = new Set<string>();
    for (const cl of pack.clues) {
      const cells = clueCells(cl);
      const allRight = cells.every(({ r, c, ch }) =>
        lettersMatch(entries[`${r},${c}`] ?? "", ch, pack.lang)
      );
      if (allRight) solved.add(`${cl.number}-${cl.dir}`);
    }
    return solved;
  }, [entries, pack]);

  const allSolved = solvedClueKeys.size === pack.clues.length;
  const score = Math.max(0, solvedClueKeys.size * 150 - Object.keys(shownHints).length * 25 - revealsUsed * 20);

  function switchPack(nextIdx: number) {
    const next = CRYPTIC_CROSSWORD_PACKS[nextIdx];
    setPackIdx(nextIdx);
    setEntries({});
    setShownHints({});
    setCheckedStatus({});
    setRevealsUsed(0);
    setActiveClueKey(`${next.clues[0].number}-${next.clues[0].dir}`);
  }

  function focusCell(r: number, c: number) {
    inputRefs.current[`${r},${c}`]?.focus();
  }

  function selectClue(cl: CrypticClue) {
    setActiveClueKey(`${cl.number}-${cl.dir}`);
    const cells = clueCells(cl);
    const firstEmpty = cells.find(({ r, c }) => !(entries[`${r},${c}`] ?? "").trim()) ?? cells[0];
    focusCell(firstEmpty.r, firstEmpty.c);
  }

  function handleCellClick(r: number, c: number) {
    const list = cellToClues.get(`${r},${c}`) ?? [];
    if (list.length === 0) return;
    if (list.includes(activeClueKey) && list.length > 1) {
      const next = list.find((k) => k !== activeClueKey) ?? list[0];
      setActiveClueKey(next);
    } else if (!list.includes(activeClueKey)) {
      setActiveClueKey(list[0]);
    }
  }

  function handleInputChange(r: number, c: number, raw: string) {
    const key = `${r},${c}`;
    const letter = normalizeLetter(raw, pack.lang);
    setEntries((prev) => ({ ...prev, [key]: letter }));
    setCheckedStatus((prev) => {
      if (!prev[key]) return prev;
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });

    if (letter) {
      const cells = clueCells(activeClue);
      const idx = cells.findIndex((x) => x.r === r && x.c === c);
      if (idx >= 0 && idx + 1 < cells.length) {
        focusCell(cells[idx + 1].r, cells[idx + 1].c);
      }
    }
  }

  function handleKeyDown(r: number, c: number, e: React.KeyboardEvent<HTMLInputElement>) {
    const cells = clueCells(activeClue);
    const idx = cells.findIndex((x) => x.r === r && x.c === c);
    if (e.key === "Backspace" && !(entries[`${r},${c}`] ?? "") && idx > 0) {
      e.preventDefault();
      focusCell(cells[idx - 1].r, cells[idx - 1].c);
    } else if (e.key === "ArrowDown" && solutionMap.has(`${r + 1},${c}`)) {
      e.preventDefault();
      focusCell(r + 1, c);
    } else if (e.key === "ArrowUp" && solutionMap.has(`${r - 1},${c}`)) {
      e.preventDefault();
      focusCell(r - 1, c);
    } else if (e.key === "ArrowRight") {
      const nc = isRtl ? c - 1 : c + 1;
      if (solutionMap.has(`${r},${nc}`)) {
        e.preventDefault();
        focusCell(r, nc);
      }
    } else if (e.key === "ArrowLeft") {
      const nc = isRtl ? c + 1 : c - 1;
      if (solutionMap.has(`${r},${nc}`)) {
        e.preventDefault();
        focusCell(r, nc);
      }
    }
  }

  function checkAllCells() {
    const next: Record<string, "ok" | "bad"> = {};
    for (const [k, expected] of solutionMap.entries()) {
      const val = entries[k] ?? "";
      if (!val) continue;
      next[k] = lettersMatch(val, expected, pack.lang) ? "ok" : "bad";
    }
    setCheckedStatus(next);
  }

  function revealOneLetter() {
    const cells = clueCells(activeClue);
    const target = cells.find(
      ({ r, c, ch }) => !lettersMatch(entries[`${r},${c}`] ?? "", ch, pack.lang)
    );
    if (!target) return;
    const k = `${target.r},${target.c}`;
    setEntries((prev) => ({ ...prev, [k]: target.ch }));
    setCheckedStatus((prev) => ({ ...prev, [k]: "ok" }));
    setRevealsUsed((n) => n + 1);
  }

  const acrossClues = pack.clues.filter((c) => c.dir === "across");
  const downClues = pack.clues.filter((c) => c.dir === "down");

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-3.5 py-5 sm:px-6 sm:py-8">
      {/* Header */}
      <div className="card-surface flex flex-wrap items-center justify-between gap-3 rounded-3xl p-4 sm:p-5">
        <div>
          <button
            type="button"
            onClick={onExit}
            className="mb-1.5 inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-brass-dark)] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Назад к режимам игры
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-2xl font-bold text-[var(--color-ink)] sm:text-3xl">
              Логический кроссворд
            </h1>
          </div>
          <p className="mt-1 text-xs text-[var(--color-ink-muted)] sm:text-sm">
            {pack.subtitle}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="rounded-2xl bg-[var(--color-parchment)] px-3.5 py-2 text-center">
            <div className="tabular-nums font-display text-xl font-bold text-[var(--color-brass-dark)]">
              {score}
            </div>
            <div className="text-[10px] uppercase tracking-wider text-[var(--color-ink-muted)]">
              баллов
            </div>
          </div>
          <div className="rounded-2xl bg-[var(--color-parchment)] px-3.5 py-2 text-center">
            <div className="tabular-nums font-display text-xl font-bold text-emerald-700">
              {solvedClueKeys.size}/{pack.clues.length}
            </div>
            <div className="text-[10px] uppercase tracking-wider text-[var(--color-ink-muted)]">
              разгадано
            </div>
          </div>
        </div>
      </div>

      {/* Pack Switcher & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {CRYPTIC_CROSSWORD_PACKS.map((p, i) => (
            <button
              key={p.id}
              type="button"
              onClick={() => switchPack(i)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                i === packIdx
                  ? "bg-[var(--color-ink)] text-white"
                  : "border border-[var(--color-border-warm)] bg-white text-[var(--color-ink)] hover:border-[var(--color-brass)]"
              }`}
            >
              {p.title}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={checkAllCells}
            className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-3.5 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
          >
            <CheckCircle2 className="h-3.5 w-3.5" /> Проверить
          </button>
          <button
            type="button"
            onClick={revealOneLetter}
            disabled={allSolved}
            className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3.5 py-1.5 text-xs font-semibold text-amber-950 hover:bg-amber-100 disabled:opacity-40"
          >
            <Eye className="h-3.5 w-3.5" /> Открыть букву (−20)
          </button>
          <button
            type="button"
            onClick={() => switchPack(packIdx)}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-border-warm)] bg-white px-3.5 py-1.5 text-xs font-semibold text-[var(--color-ink)] hover:border-[var(--color-brass)]"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Сброс
          </button>
        </div>
      </div>

      {/* Victory Banner */}
      {allSolved && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-emerald-300 bg-emerald-50 p-4 text-emerald-950">
          <div className="flex items-center gap-3">
            <Trophy className="h-8 w-8 text-emerald-700" />
            <div>
              <div className="font-display text-lg font-bold">
                Превосходная логика! Кроссворд полностью разгадан!
              </div>
              <div className="text-xs text-emerald-800">
                Счёт: <strong>{score} баллов</strong> · Нажмите на любое слово ниже, чтобы прочитать разбор и открыть досье JCWC.
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => switchPack((packIdx + 1) % CRYPTIC_CROSSWORD_PACKS.length)}
            className="rounded-full bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
          >
            Следующий кроссворд →
          </button>
        </div>
      )}

      {/* Main Grid + Active Clue & Clue Lists */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start">
        <div className="min-w-0 space-y-4">
          {/* Active Clue Banner */}
          <div className="rounded-3xl border border-[var(--color-brass)]/50 bg-[var(--color-parchment)]/80 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-full bg-[var(--color-ink)] px-2.5 py-0.5 text-xs font-semibold text-white">
                {activeClue.number} ·{" "}
                {activeClue.dir === "across" ? "По горизонтали" : "По вертикали"}
              </span>
              <button
                type="button"
                onClick={() =>
                  setShownHints((prev) => ({ ...prev, [activeClueKey]: true }))
                }
                disabled={Boolean(shownHints[activeClueKey]) || solvedClueKeys.has(activeClueKey)}
                className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-white px-3 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-50 disabled:opacity-45"
              >
                <Lightbulb className="h-3.5 w-3.5" /> Подсказка логики (−25)
              </button>
            </div>
            <p
              dir={isRtl ? "rtl" : "ltr"}
              className="mt-2 font-display text-lg font-bold leading-snug text-[var(--color-ink)]"
            >
              {activeClue.clue}
            </p>
            {shownHints[activeClueKey] && !solvedClueKeys.has(activeClueKey) && (
              <div className="mt-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
                <strong>Механизм ({activeClue.wordplayType}):</strong> {activeClue.logicHint}
              </div>
            )}
            {solvedClueKeys.has(activeClueKey) && (
              <div className="mt-2.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2.5 text-xs text-emerald-950">
                <div className="flex items-center gap-1 font-bold text-emerald-800">
                  <Sparkles className="h-3.5 w-3.5" /> Разбор логики ({activeClue.wordplayType})
                </div>
                <p className="mt-1">{activeClue.logicExplanation}</p>
                <Link
                  href={`/personalities/${activeClue.personId}`}
                  className="mt-1.5 inline-flex items-center gap-1 font-semibold text-emerald-800 underline"
                >
                  Досье {activeClue.personName} ({activeClue.personId}){" "}
                  <ExternalLink className="h-3 w-3" />
                </Link>
              </div>
            )}
          </div>

          {/* Crossword Grid */}
          <div className="card-surface overflow-x-auto rounded-3xl p-4 sm:p-6">
            <div
              dir={isRtl ? "rtl" : "ltr"}
              className="mx-auto grid gap-1.5"
              style={{
                gridTemplateColumns: `repeat(${pack.cols}, minmax(34px, 50px))`,
                width: "fit-content",
              }}
            >
              {Array.from({ length: pack.rows }).map((_, r) =>
                Array.from({ length: pack.cols }).map((__, c) => {
                  const key = `${r},${c}`;
                  if (!solutionMap.has(key)) {
                    return (
                      <div
                        key={key}
                        className="aspect-square rounded-lg bg-[var(--color-ink)]/10"
                        aria-hidden="true"
                      />
                    );
                  }
                  const num = numberMap.get(key);
                  const isInActive = activeCellSet.has(key);
                  const status = checkedStatus[key];
                  const isSolvedCell = (cellToClues.get(key) ?? []).some((ck) =>
                    solvedClueKeys.has(ck)
                  );
                  return (
                    <div
                      key={key}
                      className={`relative aspect-square rounded-lg border-2 transition ${
                        isSolvedCell
                          ? "border-emerald-500 bg-emerald-50"
                          : status === "bad"
                            ? "border-rose-500 bg-rose-50"
                            : isInActive
                              ? "border-[var(--color-brass-dark)] bg-amber-50/90"
                              : "border-[var(--color-border-warm)] bg-white"
                      }`}
                    >
                      {num !== undefined && (
                        <span
                          className={`pointer-events-none absolute top-0.5 text-[9px] font-bold leading-none text-[var(--color-ink-muted)] ${
                            isRtl ? "right-1" : "left-1"
                          }`}
                        >
                          {num}
                        </span>
                      )}
                      <input
                        ref={(el) => {
                          inputRefs.current[key] = el;
                        }}
                        type="text"
                        inputMode="text"
                        autoComplete="off"
                        value={entries[key] ?? ""}
                        onClick={() => handleCellClick(r, c)}
                        onFocus={() => handleCellClick(r, c)}
                        onChange={(e) => handleInputChange(r, c, e.target.value)}
                        onKeyDown={(e) => handleKeyDown(r, c, e)}
                        aria-label={`Строка ${r + 1}, столбец ${c + 1}`}
                        className="h-full w-full bg-transparent text-center font-display text-lg font-bold uppercase text-[var(--color-ink)] focus:outline-none sm:text-xl"
                      />
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Clues Sidebar */}
        <div className="space-y-4">
          {[
            {
              heading: "По горизонтали",
              list: acrossClues,
            },
            {
              heading: "По вертикали",
              list: downClues,
            },
          ].map((group) => (
            <div key={group.heading} className="card-surface rounded-3xl p-4">
              <h2 className="font-display text-base font-bold text-[var(--color-ink)]">
                {group.heading}
              </h2>
              <div className="mt-2.5 space-y-2">
                {group.list.map((cl) => {
                  const ck = `${cl.number}-${cl.dir}`;
                  const isActive = ck === activeClueKey;
                  const isSolved = solvedClueKeys.has(ck);
                  return (
                    <button
                      key={ck}
                      type="button"
                      onClick={() => selectClue(cl)}
                      className={`flex w-full items-start justify-between gap-2 rounded-2xl border p-2.5 text-left text-xs transition ${
                        isSolved
                          ? "border-emerald-300 bg-emerald-50/80"
                          : isActive
                            ? "border-[var(--color-brass-dark)] bg-amber-50/80"
                            : "border-[var(--color-border-warm)]/70 bg-white hover:border-[var(--color-brass)]"
                      }`}
                    >
                      <div dir={isRtl ? "rtl" : "ltr"} className="leading-relaxed">
                        <span className="font-bold text-[var(--color-ink)]">{cl.number}.</span>{" "}
                        <span className={isSolved ? "text-emerald-900" : "text-[var(--color-ink)]"}>
                          {cl.clue}
                        </span>
                      </div>
                      {isSolved && <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
