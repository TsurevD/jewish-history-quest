"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  ExternalLink,
  Lightbulb,
  RotateCcw,
  Sparkles,
  Trophy,
  XCircle,
} from "lucide-react";
import { REBUS_PUZZLES } from "@/lib/detective-rebus-data";

function normalizeRu(s: string): string {
  return s.trim().toUpperCase().replace(/Ё/g, "Е").replace(/[^А-ЯA-Z]/g, "");
}

export function RebusGame({ onExit }: { onExit: () => void }) {
  const [pack, setPack] = useState<"all" | "persons" | "discoveries">("all");
  const [idx, setIdx] = useState(0);
  const [input, setInput] = useState("");
  const [hintShown, setHintShown] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [wrongMsg, setWrongMsg] = useState<string | null>(null);
  const [solvedIds, setSolvedIds] = useState<string[]>([]);
  const [score, setScore] = useState(0);

  const pool = useMemo(
    () => (pack === "all" ? REBUS_PUZZLES : REBUS_PUZZLES.filter((r) => r.pack === pack)),
    [pack]
  );

  const cur = pool[Math.min(idx, pool.length - 1)];
  const isSolved = solvedIds.includes(cur.id);
  const showOutcome = isSolved || revealed;

  function goTo(newIdx: number) {
    setIdx(newIdx);
    setInput("");
    setHintShown(false);
    setRevealed(false);
    setWrongMsg(null);
  }

  function changePack(nextPack: "all" | "persons" | "discoveries") {
    setPack(nextPack);
    setIdx(0);
    setInput("");
    setHintShown(false);
    setRevealed(false);
    setWrongMsg(null);
  }

  function checkAnswer(e: React.FormEvent) {
    e.preventDefault();
    if (showOutcome) return;
    const norm = normalizeRu(input);
    if (!norm) return;
    if (norm === normalizeRu(cur.answer)) {
      setSolvedIds((prev) => (prev.includes(cur.id) ? prev : [...prev, cur.id]));
      setScore((s) => s + (hintShown ? 70 : 100));
      setWrongMsg(null);
    } else {
      setWrongMsg("Пока неточно — проверьте запятые (они убирают буквы в начале или в конце слова)!");
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-3.5 py-5 sm:px-6 sm:py-8">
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
          <h1 className="font-display text-2xl font-bold text-[var(--color-ink)] sm:text-3xl">
            Исторические ребусы
          </h1>
          <p className="mt-1 text-xs text-[var(--color-ink-muted)] sm:text-sm">
            Расшифруйте имена, изобретения и понятия через картинки и символы. Запятые{" "}
            <strong className="text-[var(--color-ink)]">,</strong> слева или справа убирают соответствующее число букв.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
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
              {solvedIds.length}/{REBUS_PUZZLES.length}
            </div>
            <div className="text-[10px] uppercase tracking-wider text-[var(--color-ink-muted)]">
              разгадано
            </div>
          </div>
        </div>
      </div>

      {/* Pack Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {[
            { id: "all" as const, label: `Все ребусы (${REBUS_PUZZLES.length})` },
            { id: "persons" as const, label: "Личности (5)" },
            { id: "discoveries" as const, label: "Открытия и понятия (5)" },
          ].map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => changePack(p.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                pack === p.id
                  ? "bg-[var(--color-ink)] text-white"
                  : "border border-[var(--color-border-warm)] bg-white text-[var(--color-ink)] hover:border-[var(--color-brass)]"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="text-xs font-semibold text-[var(--color-ink-muted)]">
          Ребус {idx + 1} из {pool.length}
        </div>
      </div>

      {/* Rebus Stage */}
      <div className="card-surface rounded-3xl p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-950">
            {cur.categoryHint}
          </span>
          <span className="text-xs font-semibold text-[var(--color-brass-dark)]">
            {hintShown ? "+70 баллов" : "+100 баллов"}
          </span>
        </div>

        {/* Visual Rebus Cards */}
        <div className="my-6 flex flex-wrap items-center justify-center gap-3 rounded-3xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/65 p-5 sm:p-7">
          {cur.tiles.map((tile, ti) => {
            if (tile.kind === "op") {
              return (
                <span
                  key={ti}
                  className="font-display text-2xl font-bold text-[var(--color-brass-dark)]"
                >
                  {tile.text}
                </span>
              );
            }
            if (tile.kind === "text") {
              return (
                <div
                  key={ti}
                  className="flex min-h-[86px] min-w-[68px] flex-col items-center justify-center rounded-2xl border-2 border-[var(--color-ink)]/20 bg-white px-4 py-3 shadow-xs"
                >
                  <span className="font-display text-2xl font-bold tracking-widest text-[var(--color-ink)]">
                    {tile.text}
                  </span>
                </div>
              );
            }
            return (
              <div
                key={ti}
                className="flex min-h-[86px] min-w-[96px] flex-col items-center justify-center rounded-2xl border-2 border-[var(--color-brass)]/50 bg-white px-3.5 py-2.5 shadow-xs"
              >
                <div className="flex items-start gap-1.5">
                  {tile.dropLeft ? (
                    <span
                      className="font-mono text-2xl font-black leading-none text-rose-600"
                      title={`Убрать ${tile.dropLeft} букв(ы) в начале`}
                    >
                      {"‘".repeat(tile.dropLeft)}
                    </span>
                  ) : null}
                  <span className="text-4xl leading-none" role="img" aria-label="Символ ребуса">
                    {tile.symbol}
                  </span>
                  {tile.dropRight ? (
                    <span
                      className="font-mono text-2xl font-black leading-none text-rose-600"
                      title={`Убрать ${tile.dropRight} букв(ы) в конце`}
                    >
                      {"’".repeat(tile.dropRight)}
                    </span>
                  ) : null}
                </div>
                {tile.replaceRule && (
                  <span className="mt-1.5 rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-bold text-violet-900">
                    {tile.replaceRule}
                  </span>
                )}
                {(hintShown || showOutcome) && tile.baseWord && (
                  <span className="mt-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--color-brass-dark)]">
                    {tile.baseWord}
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {/* Answer Form */}
        {!showOutcome ? (
          <form onSubmit={checkAnswer} className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  setWrongMsg(null);
                }}
                placeholder={`Введите ответ (${cur.answer.length} букв)...`}
                className="min-w-[200px] flex-1 rounded-2xl border border-[var(--color-border-warm)] bg-white px-4 py-3 text-base font-semibold uppercase tracking-wider text-[var(--color-ink)] focus:border-[var(--color-brass-dark)] focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-2xl bg-[var(--color-ink)] px-6 py-3 text-sm font-semibold text-white hover:bg-[var(--color-brass-dark)]"
              >
                Проверить
              </button>
            </div>
            {wrongMsg && (
              <div className="flex items-center gap-1.5 text-xs font-medium text-rose-700">
                <XCircle className="h-4 w-4 shrink-0" /> {wrongMsg}
              </div>
            )}
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                disabled={hintShown}
                onClick={() => setHintShown(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3.5 py-1.5 text-xs font-semibold text-amber-950 hover:bg-amber-100 disabled:opacity-45"
              >
                <Lightbulb className="h-3.5 w-3.5" /> Подписать картинки (−30 б.)
              </button>
              <button
                type="button"
                onClick={() => setRevealed(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-border-warm)] bg-white px-3.5 py-1.5 text-xs font-semibold text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
              >
                <Eye className="h-3.5 w-3.5" /> Показать ответ
              </button>
            </div>
          </form>
        ) : (
          <div className="rounded-2xl border border-emerald-300 bg-emerald-50/90 p-4 text-emerald-950">
            <div className="flex items-center gap-2 font-display text-xl font-bold">
              {isSolved ? (
                <CheckCircle2 className="h-5 w-5 text-emerald-700" />
              ) : (
                <Sparkles className="h-5 w-5 text-amber-700" />
              )}
              Ответ: {cur.answer}
            </div>
            <p className="mt-1.5 text-xs font-semibold text-emerald-900">
              Расшифровка: {cur.breakdown}
            </p>
            <p className="mt-1 text-xs text-emerald-800">{cur.historicalFact}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Link
                href={`/personalities/${cur.personId}`}
                className="inline-flex items-center gap-1 rounded-full bg-emerald-800 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-900"
              >
                Досье: {cur.personName} ({cur.personId}) <ExternalLink className="h-3 w-3" />
              </Link>
              {idx + 1 < pool.length && (
                <button
                  type="button"
                  onClick={() => goTo(idx + 1)}
                  className="inline-flex items-center gap-1 rounded-full bg-[var(--color-ink)] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[var(--color-brass-dark)]"
                >
                  Следующий ребус <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Pagination Strip */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border-warm)]/60 pt-4">
          <div className="flex flex-wrap gap-1.5">
            {pool.map((r, i) => {
              const done = solvedIds.includes(r.id);
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => goTo(i)}
                  className={`h-8 w-8 rounded-full text-xs font-bold transition ${
                    i === idx
                      ? "bg-[var(--color-ink)] text-white"
                      : done
                        ? "bg-emerald-100 text-emerald-900 border border-emerald-300"
                        : "border border-[var(--color-border-warm)] bg-white text-[var(--color-ink-muted)] hover:border-[var(--color-brass)]"
                  }`}
                >
                  {i + 1}
                </button>
              );
            })}
          </div>
          {solvedIds.length === REBUS_PUZZLES.length && (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
              <Trophy className="h-4 w-4" /> Все 10 ребусов разгаданы!
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              setSolvedIds([]);
              setScore(0);
              goTo(0);
            }}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Сбросить прогресс
          </button>
        </div>
      </div>
    </div>
  );
}
