"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  Flame,
  RotateCcw,
  Scale,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import {
  TRUTH_OR_SATIRE_ITEMS,
  type TruthSatireEraFilter,
} from "@/lib/truth-satire-data";
import {
  playClickSound,
  playCorrectSound,
  playVictorySound,
  playWrongSound,
} from "@/lib/sound-effects";

interface Props {
  onExit: () => void;
}

interface ItemAnswer {
  choice: boolean; // true = "Правда", false = "Сатира / выдумка"
  isCorrect: boolean;
  pointsEarned: number;
}

const ERA_TABS: Array<{ id: TruthSatireEraFilter; label: string }> = [
  { id: "all", label: "Все эпохи" },
  { id: "ancient_medieval", label: "Древность и Средневековье" },
  { id: "modern", label: "XIX–XX века" },
];

export function TruthOrSatireGame({ onExit }: Props) {
  const [eraFilter, setEraFilter] = useState<TruthSatireEraFilter>("all");
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, ItemAnswer>>({});
  const [streak, setStreak] = useState(0);

  const visibleItems = useMemo(() => {
    if (eraFilter === "all") return TRUTH_OR_SATIRE_ITEMS;
    return TRUTH_OR_SATIRE_ITEMS.filter((item) => item.eraBucket === eraFilter);
  }, [eraFilter]);

  const item = visibleItems[Math.min(index, Math.max(0, visibleItems.length - 1))];
  const currentAnswer = answers[item.id];
  const answered = Boolean(currentAnswer);

  const totalScore = useMemo(
    () => Object.values(answers).reduce((sum, a) => sum + a.pointsEarned, 0),
    [answers]
  );
  const solvedCount = useMemo(
    () => Object.values(answers).filter((a) => a.isCorrect).length,
    [answers]
  );

  const handleSelectEra = (next: TruthSatireEraFilter) => {
    playClickSound();
    setEraFilter(next);
    setIndex(0);
  };

  const handleVote = (guessTrue: boolean) => {
    if (answered) return;
    const isCorrect = guessTrue === item.isTrue;
    const nextStreak = isCorrect ? streak + 1 : 0;
    const streakBonus = isCorrect && nextStreak >= 3 ? 20 : 0;
    const pointsEarned = isCorrect ? 100 + streakBonus : 0;

    setStreak(nextStreak);
    if (isCorrect) {
      if (solvedCount + 1 === TRUTH_OR_SATIRE_ITEMS.length) {
        playVictorySound();
      } else {
        playCorrectSound();
      }
    } else {
      playWrongSound();
    }

    setAnswers((prev) => ({
      ...prev,
      [item.id]: {
        choice: guessTrue,
        isCorrect,
        pointsEarned,
      },
    }));
  };

  const handleNext = () => {
    playClickSound();
    setIndex((i) => (i + 1) % visibleItems.length);
  };

  const handleReset = () => {
    playClickSound();
    setAnswers({});
    setStreak(0);
    setIndex(0);
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
      {/* Header */}
      <div className="rounded-2xl border border-[var(--color-border-warm)] bg-[var(--color-surface)] p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => {
                playClickSound();
                onExit();
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Ко всем режимам
            </button>
            <div className="flex items-center gap-2">
              <Scale className="h-5 w-5 text-[#2d6a8e]" />
              <h1 className="font-display text-xl font-bold text-[var(--color-ink)] sm:text-2xl">
                Исторический фельетон: Правда или сатира?
              </h1>
            </div>
            <p className="max-w-2xl text-sm text-[var(--color-ink-muted)]">
              Прочитайте короткую газетную заметку и решите: перед вами подлинный исторический курьёз или остроумная выдумка. Серия из 3+ верных ответов приносит бонус +20 б.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)] px-3.5 py-2 text-center">
              <div className="font-display text-lg font-bold text-[#2d6a8e]">{totalScore}</div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
                Баллов
              </div>
            </div>
            <div className="rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)] px-3.5 py-2 text-center">
              <div className="font-display text-lg font-bold text-[#1f8a65]">
                {solvedCount}/{TRUTH_OR_SATIRE_ITEMS.length}
              </div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
                Верно
              </div>
            </div>
            {streak >= 2 && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-center">
                <div className="flex items-center justify-center gap-1 font-display text-lg font-bold text-amber-700">
                  <Flame className="h-4 w-4" />
                  {streak}
                </div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-800">
                  Серия
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Era Filter */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {ERA_TABS.map((tab) => {
            const count =
              tab.id === "all"
                ? TRUTH_OR_SATIRE_ITEMS.length
                : TRUTH_OR_SATIRE_ITEMS.filter((i) => i.eraBucket === tab.id).length;
            const active = eraFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectEra(tab.id)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "bg-[var(--color-ink)] text-white"
                    : "border border-[var(--color-border-warm)] bg-white text-[var(--color-ink)] hover:border-[var(--color-brass)]"
                }`}
              >
                {tab.label} ({count})
              </button>
            );
          })}
        </div>
        <span className="text-xs font-medium text-[var(--color-ink-muted)]">
          Заметка {index + 1} из {visibleItems.length}
        </span>
      </div>

      {/* Vintage Newspaper Card */}
      <div className="mt-4 overflow-hidden rounded-2xl border border-[var(--color-border-warm)] bg-[#fcf9f2] shadow-sm">
        {/* Masthead */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-double border-[#c8b89a] bg-[#f4ebd8] px-5 py-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#4a3b2c]">
            <span>{item.issueNumber}</span>
            <span>·</span>
            <span>{item.newspaperTitle}</span>
          </div>
          <span className="rounded-full bg-white/85 px-2.5 py-0.5 text-xs font-semibold text-[#2d6a8e]">
            {item.eraLabel}
          </span>
        </div>

        {/* Body */}
        <div className="p-6">
          <h2 className="font-display text-xl font-bold leading-snug text-[var(--color-ink)] sm:text-2xl">
            «{item.headline}»
          </h2>
          <p className="mt-3.5 border-l-4 border-[#c08a2b] pl-4 text-base leading-relaxed text-[var(--color-ink)]">
            {item.feuilleton}
          </p>

          {/* Decision Stamps */}
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              disabled={answered}
              onClick={() => handleVote(true)}
              className={`flex items-center justify-center gap-2.5 rounded-xl border-2 px-5 py-4 text-sm font-bold transition ${
                answered
                  ? item.isTrue
                    ? "border-emerald-500 bg-emerald-50 text-emerald-900"
                    : currentAnswer?.choice === true
                      ? "border-rose-400 bg-rose-50 text-rose-900"
                      : "border-[var(--color-border-warm)] bg-white/50 text-[var(--color-ink-muted)] opacity-60"
                  : "border-emerald-700/30 bg-white text-emerald-950 hover:border-emerald-600 hover:bg-emerald-50/70"
              }`}
            >
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              <span>Документальная правда</span>
            </button>

            <button
              type="button"
              disabled={answered}
              onClick={() => handleVote(false)}
              className={`flex items-center justify-center gap-2.5 rounded-xl border-2 px-5 py-4 text-sm font-bold transition ${
                answered
                  ? !item.isTrue
                    ? "border-emerald-500 bg-emerald-50 text-emerald-900"
                    : currentAnswer?.choice === false
                      ? "border-rose-400 bg-rose-50 text-rose-900"
                      : "border-[var(--color-border-warm)] bg-white/50 text-[var(--color-ink-muted)] opacity-60"
                  : "border-amber-700/30 bg-white text-amber-950 hover:border-amber-600 hover:bg-amber-50/70"
              }`}
            >
              <Sparkles className="h-5 w-5 text-amber-600" />
              <span>Сатирическая выдумка</span>
            </button>
          </div>
        </div>

        {/* Verdict & Documentary Fact-Check */}
        {answered && currentAnswer && (
          <div
            className={`border-t px-6 py-5 ${
              currentAnswer.isCorrect
                ? "border-emerald-200 bg-emerald-50/80"
                : "border-rose-200 bg-rose-50/70"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-display text-base font-bold text-[var(--color-ink)]">
                {currentAnswer.isCorrect ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                ) : (
                  <XCircle className="h-5 w-5 text-rose-600" />
                )}
                <span>
                  {currentAnswer.isCorrect ? "Верно! " : "Мимо! "}
                  Штамп архива: {item.verdictBadge}
                </span>
              </div>
              <span className="rounded-full bg-white px-3 py-0.5 text-xs font-bold text-[#1f8a65]">
                +{currentAnswer.pointsEarned} баллов
              </span>
            </div>

            <p className="mt-3 text-sm leading-relaxed text-[var(--color-ink)]">
              <strong>Как было на самом деле:</strong> {item.realityCheck}
            </p>

            <div className="mt-3.5 rounded-xl border border-[var(--color-border-warm)] bg-white/90 p-3.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-bold text-[#1f8a65]">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Герой заметки: {item.personName} ({item.years})
                </span>
              </div>
              <p className="mt-1 leading-relaxed text-[var(--color-ink-muted)]">{item.originNote}</p>
              <div className="mt-2 flex items-start gap-1.5 text-[11px] text-[var(--color-ink-muted)]">
                <BookOpen className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  <strong>Источники:</strong> {item.sources.join(" · ")}
                </span>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <Link
                href={`/personalities/${item.personId}`}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#1f8a65] px-4 py-2 text-xs font-semibold text-white hover:bg-[#197253]"
              >
                Досье: {item.personName} ({item.personId})
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-ink)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
              >
                Следующая заметка
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Pagination & Reset */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {visibleItems.map((it, idx) => {
            const ans = answers[it.id];
            const isActive = idx === index;
            let cls = "border-[var(--color-border-warm)] bg-white text-[var(--color-ink)]";
            if (isActive) {
              cls = "border-[var(--color-ink)] bg-[var(--color-ink)] text-white";
            } else if (ans?.isCorrect) {
              cls = "border-emerald-300 bg-emerald-100 text-emerald-900";
            } else if (ans && !ans.isCorrect) {
              cls = "border-rose-300 bg-rose-100 text-rose-900";
            }
            return (
              <button
                key={it.id}
                type="button"
                onClick={() => {
                  playClickSound();
                  setIndex(idx);
                }}
                className={`h-8 w-8 rounded-full border text-xs font-bold transition ${cls}`}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Сбросить прогресс
        </button>
      </div>
    </div>
  );
}
