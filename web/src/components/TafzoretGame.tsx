"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Lightbulb,
  RotateCcw,
  Sparkles,
  Trophy,
} from "lucide-react";
import {
  generateWordSearchGrid,
  WORD_SEARCH_PACKS,
  type WordSearchTarget,
} from "@/lib/word-puzzles-data";

const WORD_COLORS = [
  "bg-amber-200/90 text-amber-950 border-amber-400",
  "bg-emerald-200/90 text-emerald-950 border-emerald-400",
  "bg-sky-200/90 text-sky-950 border-sky-400",
  "bg-violet-200/90 text-violet-950 border-violet-400",
  "bg-rose-200/90 text-rose-950 border-rose-400",
  "bg-teal-200/90 text-teal-950 border-teal-400",
  "bg-orange-200/90 text-orange-950 border-orange-400",
  "bg-indigo-200/90 text-indigo-950 border-indigo-400",
  "bg-lime-200/90 text-lime-950 border-lime-400",
  "bg-fuchsia-200/90 text-fuchsia-950 border-fuchsia-400",
];

function getLineCells(
  start: { r: number; c: number },
  end: { r: number; c: number }
): Array<{ r: number; c: number }> {
  const dr = end.r - start.r;
  const dc = end.c - start.c;
  const absR = Math.abs(dr);
  const absC = Math.abs(dc);
  if (dr === 0 && dc === 0) return [start];
  // Only straight horizontal, vertical, or 45-degree diagonal lines
  if (absR !== 0 && absC !== 0 && absR !== absC) return [start];
  const steps = Math.max(absR, absC);
  const stepR = dr === 0 ? 0 : dr / absR;
  const stepC = dc === 0 ? 0 : dc / absC;
  const cells: Array<{ r: number; c: number }> = [];
  for (let i = 0; i <= steps; i++) {
    cells.push({ r: start.r + stepR * i, c: start.c + stepC * i });
  }
  return cells;
}

export function TafzoretGame({ onExit }: { onExit: () => void }) {
  const [packIdx, setPackIdx] = useState(0);
  const [seedOffset, setSeedOffset] = useState(0);
  const [foundWords, setFoundWords] = useState<string[]>([]);
  const [score, setScore] = useState(0);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [hintCell, setHintCell] = useState<string | null>(null);
  const [selectedWordInfo, setSelectedWordInfo] = useState<WordSearchTarget | null>(null);

  // Selection state (supports both click-drag AND tap-start -> tap-end for mobile)
  const [anchor, setAnchor] = useState<{ r: number; c: number } | null>(null);
  const [hover, setHover] = useState<{ r: number; c: number } | null>(null);
  const [dragging, setDragging] = useState(false);

  const pack = WORD_SEARCH_PACKS[packIdx];
  const isRtl = pack.lang === "he";

  const generated = useMemo(
    () => generateWordSearchGrid(pack, seedOffset),
    [pack, seedOffset]
  );

  // Map cellKey -> color class index for found words
  const foundCellColor = useMemo(() => {
    const map = new Map<string, string>();
    foundWords.forEach((w, wi) => {
      const p = generated.placed.find((x) => x.word === w);
      if (!p) return;
      const cls = WORD_COLORS[wi % WORD_COLORS.length];
      p.cells.forEach(({ r, c }) => map.set(`${r},${c}`, cls));
    });
    return map;
  }, [foundWords, generated.placed]);

  const previewSet = useMemo(() => {
    if (!anchor) return new Set<string>();
    const target = hover ?? anchor;
    const cells = getLineCells(anchor, target);
    return new Set(cells.map(({ r, c }) => `${r},${c}`));
  }, [anchor, hover]);

  useEffect(() => {
    const onUp = () => {
      if (dragging && anchor && hover) {
        evaluateSelection(anchor, hover);
      }
      setDragging(false);
    };
    window.addEventListener("pointerup", onUp);
    return () => window.removeEventListener("pointerup", onUp);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dragging, anchor, hover, foundWords, generated]);

  function resetPuzzle(newPackIdx = packIdx, newOffset = seedOffset) {
    setPackIdx(newPackIdx);
    setSeedOffset(newOffset);
    setFoundWords([]);
    setScore(0);
    setHintsUsed(0);
    setHintCell(null);
    setSelectedWordInfo(null);
    setAnchor(null);
    setHover(null);
    setDragging(false);
  }

  function evaluateSelection(start: { r: number; c: number }, end: { r: number; c: number }) {
    const cells = getLineCells(start, end);
    if (cells.length < 2) return;
    const forward = cells.map(({ r, c }) => generated.grid[r][c]).join("");
    const backward = [...cells]
      .reverse()
      .map(({ r, c }) => generated.grid[r][c])
      .join("");

    const match = pack.words.find(
      (w) => !foundWords.includes(w.word) && (w.word === forward || w.word === backward)
    );
    if (match) {
      setFoundWords((prev) => [...prev, match.word]);
      setScore((s) => s + 100);
      setSelectedWordInfo(match);
      setHintCell(null);
    }
    setAnchor(null);
    setHover(null);
  }

  function handleCellPointerDown(r: number, c: number) {
    // Tap-to-tap support: if user already tapped an anchor cell and taps a different cell, check line
    if (anchor && !dragging && (anchor.r !== r || anchor.c !== c)) {
      const cells = getLineCells(anchor, { r, c });
      if (cells.length >= 2) {
        evaluateSelection(anchor, { r, c });
        return;
      }
    }
    setAnchor({ r, c });
    setHover({ r, c });
    setDragging(true);
  }

  function handleCellPointerEnter(r: number, c: number) {
    if (dragging && anchor) {
      setHover({ r, c });
    }
  }

  function giveHint() {
    const remaining = generated.placed.filter((p) => !foundWords.includes(p.word));
    if (remaining.length === 0) return;
    const pick = remaining[0];
    setHintCell(`${pick.startRow},${pick.startCol}`);
    setHintsUsed((h) => h + 1);
    setScore((s) => Math.max(0, s - 20));
  }

  const allFound = foundWords.length === generated.placed.length && generated.placed.length > 0;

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
              Поиск слов
            </h1>
          </div>
          <p className="mt-1 text-xs text-[var(--color-ink-muted)] sm:text-sm">
            {pack.subtitle} Проведите мышкой от первой до последней буквы (или нажмите первую и последнюю букву).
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
              {foundWords.length}/{generated.placed.length}
            </div>
            <div className="text-[10px] uppercase tracking-wider text-[var(--color-ink-muted)]">
              найдено
            </div>
          </div>
        </div>
      </div>

      {/* Pack switcher & actions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {WORD_SEARCH_PACKS.map((p, i) => (
            <button
              key={p.id}
              type="button"
              onClick={() => resetPuzzle(i, 0)}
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
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={giveHint}
            disabled={allFound}
            className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3.5 py-1.5 text-xs font-semibold text-amber-950 hover:bg-amber-100 disabled:opacity-40"
          >
            <Lightbulb className="h-3.5 w-3.5" /> Подсказка (−20 б.)
          </button>
          <button
            type="button"
            onClick={() => resetPuzzle(packIdx, seedOffset + 1)}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-border-warm)] bg-white px-3.5 py-1.5 text-xs font-semibold text-[var(--color-ink)] hover:border-[var(--color-brass)]"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Перемешать сетку
          </button>
        </div>
      </div>

      {/* Victory Banner */}
      {allFound && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-emerald-300 bg-emerald-50 p-4 text-emerald-950">
          <div className="flex items-center gap-3">
            <Trophy className="h-8 w-8 text-emerald-700" />
            <div>
              <div className="font-display text-lg font-bold">
                Отлично! Все {generated.placed.length} слов найдены!
              </div>
              <div className="text-xs text-emerald-800">
                Итоговый счёт: <strong>{score} баллов</strong> · Подсказок использовано: {hintsUsed}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => resetPuzzle((packIdx + 1) % WORD_SEARCH_PACKS.length, 0)}
            className="rounded-full bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
          >
            Следующая сетка →
          </button>
        </div>
      )}

      {/* Main Grid + Word List */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        <div className="card-surface overflow-x-auto rounded-3xl p-3 sm:p-5">
          <div
            dir={isRtl ? "rtl" : "ltr"}
            className="mx-auto grid select-none touch-none gap-1"
            style={{
              gridTemplateColumns: `repeat(${pack.size}, minmax(0, 1fr))`,
              maxWidth: "560px",
            }}
          >
            {generated.grid.map((row, r) =>
              row.map((letter, c) => {
                const key = `${r},${c}`;
                const isPreview = previewSet.has(key);
                const foundCls = foundCellColor.get(key);
                const isHint = hintCell === key && !foundCls;
                return (
                  <button
                    key={key}
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      handleCellPointerDown(r, c);
                    }}
                    onPointerEnter={() => handleCellPointerEnter(r, c)}
                    className={`flex aspect-square items-center justify-center rounded-lg border text-sm font-bold transition-transform sm:text-base ${
                      isPreview
                        ? "scale-105 border-[var(--color-ink)] bg-[var(--color-ink)] text-white shadow-sm"
                        : foundCls
                          ? foundCls
                          : isHint
                            ? "animate-pulse border-amber-500 bg-amber-100 text-amber-950 ring-2 ring-amber-400"
                            : "border-[var(--color-border-warm)]/70 bg-white text-[var(--color-ink)] hover:border-[var(--color-brass)]"
                    }`}
                  >
                    {letter}
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Word bank & discovered bio */}
        <div className="space-y-4">
          {selectedWordInfo && (
            <div className="rounded-3xl border border-amber-300 bg-amber-50/80 p-4">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-900">
                <Sparkles className="h-3.5 w-3.5" /> Найдена личность · {selectedWordInfo.personId}
              </div>
              <div className="mt-1 font-display text-lg font-bold text-[var(--color-ink)]">
                {selectedWordInfo.display}
              </div>
              <p className="mt-1 text-xs text-[var(--color-ink-muted)]">{selectedWordInfo.fact}</p>
              <Link
                href={`/personalities/${selectedWordInfo.personId}`}
                className="mt-2.5 inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-brass-dark)] hover:underline"
              >
                Открыть досье в архиве JCWC <ExternalLink className="h-3 w-3" />
              </Link>
            </div>
          )}

          <div className="card-surface rounded-3xl p-4">
            <h2 className="font-display text-lg font-bold text-[var(--color-ink)]">
              Спрятанные слова ({foundWords.length}/{generated.placed.length})
            </h2>
            <div className="mt-3 space-y-2">
              {pack.words.map((w) => {
                const isFound = foundWords.includes(w.word);
                return (
                  <button
                    key={w.word}
                    type="button"
                    onClick={() => isFound && setSelectedWordInfo(w)}
                    className={`flex w-full items-start justify-between gap-2 rounded-2xl border p-2.5 text-left transition ${
                      isFound
                        ? "border-emerald-300 bg-emerald-50/80 cursor-pointer"
                        : "border-[var(--color-border-warm)]/70 bg-white/80 cursor-default"
                    }`}
                  >
                    <div className="min-w-0">
                      <div
                        dir={isRtl ? "rtl" : "ltr"}
                        className={`text-sm font-bold ${
                          isFound ? "text-emerald-900 line-through" : "text-[var(--color-ink)]"
                        }`}
                      >
                        {w.word}
                      </div>
                      <div className="text-[11px] text-[var(--color-ink-muted)]">{w.clue}</div>
                    </div>
                    {isFound && <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
