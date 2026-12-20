"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Flame,
  Play,
  RotateCcw,
  Shuffle,
  Sparkles,
  Trophy,
  X,
} from "lucide-react";
import type { TrueFalseCard, TrueFalseDeck } from "@/lib/rubrics-types";
import { useRubricProgress } from "@/lib/use-rubric-progress";
import { gaEvent } from "@/lib/gtag";

interface Props {
  decks: TrueFalseDeck[];
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function TrueFalseGameClient({ decks }: Props) {
  const { progress, recordAnswer } = useRubricProgress();
  const [activeTitle, setActiveTitle] = useState<string | null>(null);
  const [cards, setCards] = useState<TrueFalseCard[]>([]);
  const [idx, setIdx] = useState(0);
  const [choice, setChoice] = useState<boolean | null>(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [finished, setFinished] = useState(false);

  const card = cards[idx] ?? null;
  const answered = choice !== null;

  const startDeck = (title: string, list: TrueFalseCard[]) => {
    const unseen = list.filter((c) => !progress.answeredIds.has(c.id));
    const chosen = unseen.length > 0 ? unseen : list;
    gaEvent("game_started", { game_mode: "true_false", pack_id: title, planned_questions: chosen.length });
    setActiveTitle(title);
    setCards(shuffle(chosen));
    setIdx(0);
    setChoice(null);
    setScore(0);
    setStreak(0);
    setBestStreak(0);
    setFinished(false);
  };

  const totalAllCards = decks.reduce((sum, d) => sum + d.cards.length, 0);

  const startMega = () => {
    const all = decks.flatMap((d) => d.cards);
    startDeck(`Мега-колода: все ${all.length} фактов`, all);
  };

  const handleAnswer = (val: boolean) => {
    if (answered || !card) return;
    const ok = val === card.isTrue;
    setChoice(val);
    gaEvent("question_answered", {
      game_mode: "true_false",
      pack_id: activeTitle,
      question_position: idx + 1,
      is_correct: ok,
      answer_result: ok ? "correct" : "wrong",
    });
    if (ok) {
      setScore((s) => s + 1);
      setStreak((st) => {
        const next = st + 1;
        setBestStreak((b) => Math.max(b, next));
        return next;
      });
    } else {
      setStreak(0);
    }
    recordAnswer("myths", card.id, ok, { selectedBoolean: val });
  };

  const handleNext = () => {
    if (idx + 1 >= cards.length) {
      gaEvent("game_completed", {
        game_mode: "true_false",
        pack_id: activeTitle,
        score,
        correct_answers: score,
        planned_questions: cards.length,
        best_streak: bestStreak,
      });
      setFinished(true);
    } else {
      setIdx((i) => i + 1);
      setChoice(null);
    }
  };

  if (activeTitle && finished) {
    const total = cards.length;
    const pct = total > 0 ? Math.round((score / total) * 100) : 0;
    const rank =
      pct >= 88
        ? "Разрушитель мифов"
        : pct >= 65
          ? "Внимательный фактчекер"
          : pct >= 40
            ? "Охотник за истиной"
            : "Начало расследования";

    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)] p-6 text-center shadow-[var(--shadow-card)] sm:p-10">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--color-brass)] text-white shadow-sm">
          <Trophy className="h-7 w-7" />
        </div>
        <div className="mt-4 text-xs font-semibold uppercase tracking-widest text-[var(--color-brass-dark)]">
          {activeTitle}
        </div>
        <h2 className="mt-2 font-display text-3xl font-bold text-[var(--color-ink)]">
          {score} из {total} ({pct}%)
        </h2>
        <p className="mt-2 text-sm font-medium text-[var(--color-ink-muted)]">
          Титул: <strong className="text-[var(--color-ink)]">{rank}</strong> · Лучшая серия:{" "}
          <strong className="text-[var(--color-brass-dark)]">{bestStreak}</strong>
        </p>

        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={startMega}
            className="btn-tactile inline-flex items-center gap-2 rounded-xl bg-[var(--color-ink)] px-5 py-3 text-sm font-semibold text-white hover:bg-[var(--color-brass-dark)]"
          >
            <RotateCcw className="h-4 w-4" />
            Сыграть ещё раз
          </button>
          <button
            type="button"
            onClick={() => setActiveTitle(null)}
            className="btn-tactile inline-flex items-center gap-2 rounded-xl border border-[var(--color-border-warm)] bg-white px-5 py-3 text-sm font-semibold text-[var(--color-ink)] hover:bg-[var(--color-brass-soft)]"
          >
            Выбрать другую колоду
          </button>
        </div>
      </div>
    );
  }

  if (activeTitle && card) {
    const isCorrect = answered && choice === card.isTrue;

    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setActiveTitle(null)}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
          >
            <ArrowLeft className="h-4 w-4" />
            Все колоды
          </button>

          <div className="flex items-center gap-2.5 text-xs font-semibold">
            <span className="rounded-full bg-[var(--color-brass-soft)] px-3 py-1 text-[var(--color-brass-dark)]">
              Карточка {idx + 1} / {cards.length}
            </span>
            <span className="rounded-full bg-white px-3 py-1 text-[var(--color-ink)] ring-1 ring-[var(--color-border-warm)]">
              Счёт: {score}
            </span>
            {streak > 1 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-amber-900">
                <Flame className="h-3.5 w-3.5 text-amber-600" />
                Серия: {streak}
              </span>
            )}
          </div>
        </div>

        <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--color-border-warm)]/60">
          <div
            className="h-full rounded-full bg-[var(--color-brass)] transition-all"
            style={{ width: `${((idx + (answered ? 1 : 0)) / cards.length) * 100}%` }}
          />
        </div>

        <div className="rounded-2xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)] p-6 shadow-[var(--shadow-card)] sm:p-9">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[var(--color-brass-dark)]">
            <span>{card.category}</span>
            <span>Правда или миф?</span>
          </div>

          <h2 className="mt-5 font-display text-xl font-bold leading-snug text-[var(--color-ink)] sm:text-2xl">
            «{card.statement}»
          </h2>

          <div className="mt-7 grid grid-cols-2 gap-3.5">
            <button
              type="button"
              disabled={answered}
              onClick={() => handleAnswer(true)}
              className={`btn-tactile flex items-center justify-center gap-2 rounded-2xl border px-4 py-4 text-base font-bold transition-all ${
                answered
                  ? card.isTrue
                    ? "border-emerald-500 bg-emerald-50 text-emerald-950"
                    : choice === true
                      ? "border-red-400 bg-red-50 text-red-950"
                      : "border-[var(--color-border-warm)] bg-white/50 text-[var(--color-ink-muted)] opacity-60"
                  : "border-emerald-300 bg-white text-emerald-900 hover:border-emerald-500 hover:bg-emerald-50"
              }`}
            >
              <Check className="h-5 w-5" />
              Правда
            </button>

            <button
              type="button"
              disabled={answered}
              onClick={() => handleAnswer(false)}
              className={`btn-tactile flex items-center justify-center gap-2 rounded-2xl border px-4 py-4 text-base font-bold transition-all ${
                answered
                  ? !card.isTrue
                    ? "border-emerald-500 bg-emerald-50 text-emerald-950"
                    : choice === false
                      ? "border-red-400 bg-red-50 text-red-950"
                      : "border-[var(--color-border-warm)] bg-white/50 text-[var(--color-ink-muted)] opacity-60"
                  : "border-rose-300 bg-white text-rose-900 hover:border-rose-500 hover:bg-rose-50"
              }`}
            >
              <X className="h-5 w-5" />
              Миф
            </button>
          </div>

          {answered && (
            <div
              className={`mt-6 rounded-xl border p-4 sm:p-5 ${
                isCorrect
                  ? "border-emerald-200 bg-emerald-50/70"
                  : "border-amber-200 bg-white/90"
              }`}
            >
              <div className="text-xs font-bold uppercase tracking-wider text-[var(--color-brass-dark)]">
                {isCorrect ? "Точно в цель!" : "Разбор факта"} ·{" "}
                {card.isTrue ? "Это ПРАВДА" : "Это МИФ"}
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-ink)]">
                {card.explanation}
              </p>
              <div className="mt-4 flex justify-end">
                <button
                  type="button"
                  onClick={handleNext}
                  className="btn-tactile inline-flex items-center gap-2 rounded-xl bg-[var(--color-ink)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-brass-dark)]"
                >
                  {idx + 1 >= cards.length ? "Итоги колоды" : "Следующая карточка"}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Deck selection lobby
  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)] p-4 sm:px-6">
        <div className="text-sm text-[var(--color-ink-muted)]">
          Выберите тематическую колоду или проверьте интуицию на всех <strong className="text-[var(--color-ink)]">{totalAllCards} карточках</strong> сразу.
        </div>
        <button
          type="button"
          onClick={startMega}
          className="btn-tactile inline-flex items-center gap-2 rounded-xl bg-[var(--color-brass)] px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-[var(--color-brass-dark)]"
        >
          <Shuffle className="h-3.5 w-3.5" />
          Играть все {totalAllCards} карточек
        </button>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        {decks.map((deck, i) => (
          <div
            key={deck.id}
            className="flex flex-col justify-between rounded-2xl border border-[var(--color-border-warm)] bg-white/85 p-6 shadow-[var(--shadow-card)] transition-transform hover:-translate-y-0.5"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-brass-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--color-brass-dark)]">
                  <Sparkles className="h-3.5 w-3.5" />
                  {deck.badge}
                </span>
                <span className="font-mono text-xs text-[var(--color-ink-muted)]">
                  Колода {i + 1}
                </span>
              </div>
              <h2 className="mt-4 font-display text-xl font-bold text-[var(--color-ink)]">
                {deck.title}
              </h2>
              <p className="mt-1 text-xs font-semibold text-[var(--color-brass-dark)]">
                {deck.subtitle}
              </p>
              <p className="mt-3 text-sm leading-relaxed text-[var(--color-ink-muted)]">
                {deck.description}
              </p>
            </div>

            <button
              type="button"
              onClick={() => startDeck(deck.title, deck.cards)}
              className="btn-tactile mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--color-ink)] px-4 py-3 text-sm font-semibold text-white hover:bg-[var(--color-brass-dark)]"
            >
              <Play className="h-4 w-4" />
              Открыть колоду
            </button>
          </div>
        ))}
      </div>

      <div className="flex justify-center pt-2">
        <Link
          href="/rubrics"
          className="inline-flex items-center gap-2 rounded-full border border-[var(--color-border-warm)] bg-white/80 px-5 py-2.5 text-sm font-semibold text-[var(--color-ink)] hover:bg-[var(--color-brass-soft)]"
        >
          <ArrowLeft className="h-4 w-4 text-[var(--color-brass-dark)]" />
          Все 6 спецрубрик
        </Link>
      </div>
    </div>
  );
}
