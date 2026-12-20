"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  Lightbulb,
  Newspaper,
  RotateCcw,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { SATIRE_CARDS, type SatireSection } from "@/lib/satire-data";
import { EditorialCaricatureSvg } from "@/components/EditorialCaricatureSvg";
import {
  playClickSound,
  playCorrectSound,
  playHintSound,
  playVictorySound,
  playWrongSound,
} from "@/lib/sound-effects";

interface Props {
  onExit: () => void;
}

type SectionFilter = "all" | SatireSection;

interface CardState {
  selectedOption: number | null;
  revealedHints: number;
  pointsEarned: number;
  isCorrect: boolean;
}

const SECTION_TABS: Array<{ id: SectionFilter; label: string }> = [
  { id: "all", label: "Все шаржи" },
  { id: "science", label: "Наука и патенты" },
  { id: "literature", label: "Литература и пресса" },
  { id: "cinema_comics", label: "Кино и комиксы" },
];

export function DocumentarySatireGame({ onExit }: Props) {
  const [section, setSection] = useState<SectionFilter>("all");
  const [index, setIndex] = useState(0);
  const [states, setStates] = useState<Record<string, CardState>>({});

  const visibleCards = useMemo(() => {
    if (section === "all") return SATIRE_CARDS;
    return SATIRE_CARDS.filter((c) => c.section === section);
  }, [section]);

  const card = visibleCards[Math.min(index, Math.max(0, visibleCards.length - 1))];
  const currentState: CardState = states[card.id] ?? {
    selectedOption: null,
    revealedHints: 0,
    pointsEarned: 0,
    isCorrect: false,
  };

  const answered = currentState.selectedOption !== null;
  const potentialPoints = Math.max(50, 100 - currentState.revealedHints * 25);

  const totalScore = useMemo(
    () => Object.values(states).reduce((sum, s) => sum + s.pointsEarned, 0),
    [states]
  );
  const solvedCount = useMemo(
    () => Object.values(states).filter((s) => s.isCorrect).length,
    [states]
  );

  const handleSelectSection = (next: SectionFilter) => {
    playClickSound();
    setSection(next);
    setIndex(0);
  };

  const handleRevealHint = () => {
    if (answered || currentState.revealedHints >= card.hints.length) return;
    playHintSound();
    setStates((prev) => ({
      ...prev,
      [card.id]: {
        ...currentState,
        revealedHints: currentState.revealedHints + 1,
      },
    }));
  };

  const handleAnswer = (optIdx: number) => {
    if (answered) return;
    const isCorrect = optIdx === card.correctIndex;
    const earned = isCorrect ? potentialPoints : 0;

    if (isCorrect) {
      const nextSolved = solvedCount + 1;
      if (nextSolved === SATIRE_CARDS.length) {
        playVictorySound();
      } else {
        playCorrectSound();
      }
    } else {
      playWrongSound();
    }

    setStates((prev) => ({
      ...prev,
      [card.id]: {
        ...currentState,
        selectedOption: optIdx,
        pointsEarned: earned,
        isCorrect,
      },
    }));
  };

  const handleReset = () => {
    playClickSound();
    setStates({});
    setIndex(0);
  };

  const goNext = () => {
    playClickSound();
    setIndex((i) => (i + 1) % visibleCards.length);
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
      {/* Header card */}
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
              <Newspaper className="h-5 w-5 text-[#9e472a]" />
              <h1 className="font-display text-xl font-bold text-[var(--color-ink)] sm:text-2xl">
                Документальная сатира и шаржи
              </h1>
            </div>
            <p className="max-w-2xl text-sm text-[var(--color-ink-muted)]">
              Угадайте выдающуюся личность по редакционному шаржу и реальному документальному курьёзу из биографии. Все сюжеты основаны на подтверждённых фактах и архивных источниках.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)] px-3.5 py-2 text-center">
              <div className="font-display text-lg font-bold text-[#9e472a]">{totalScore}</div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
                Баллов
              </div>
            </div>
            <div className="rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)] px-3.5 py-2 text-center">
              <div className="font-display text-lg font-bold text-[#1f8a65]">
                {solvedCount}/{SATIRE_CARDS.length}
              </div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
                Разгадано
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Section tabs */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {SECTION_TABS.map((tab) => {
            const count =
              tab.id === "all"
                ? SATIRE_CARDS.length
                : SATIRE_CARDS.filter((c) => c.section === tab.id).length;
            const active = section === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectSection(tab.id)}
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
          Шарж {index + 1} из {visibleCards.length}
        </span>
      </div>

      {/* Main editorial satire card */}
      <div className="mt-4 overflow-hidden rounded-2xl border border-[var(--color-border-warm)] bg-[var(--color-surface)] shadow-sm">
        {/* Newspaper masthead */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border-warm)] bg-[#f7f0e2] px-5 py-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#6e3a20]">
            <span>{card.issueNumber}</span>
            <span>·</span>
            <span>{card.newspaperHeading}</span>
          </div>
          <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-xs font-semibold text-[#9e472a]">
            {answered
              ? currentState.isCorrect
                ? `+${currentState.pointsEarned} баллов`
                : "0 баллов"
              : `Награда: +${potentialPoints} б.`}
          </span>
        </div>

        <div className="grid gap-6 p-5 lg:grid-cols-[1.1fr_1fr] lg:items-start">
          {/* Left: Real historical caricature (when available) or editorial schematic SVG */}
          <div className="space-y-3">
            {card.caricatureImageUrl ? (
              <div className="overflow-hidden rounded-xl border border-[var(--color-border-warm)] bg-[#fbf7ee] p-2 shadow-inner">
                <div className="relative overflow-hidden rounded-lg bg-[#f3ead8]">
                  <img
                    src={card.caricatureImageUrl}
                    alt={card.caricatureCredit ?? `Архивная карикатура (${card.issueNumber})`}
                    className="mx-auto max-h-[340px] w-full object-contain"
                  />
                  <span className="absolute left-2 top-2 rounded-full bg-emerald-950/85 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-100 backdrop-blur-sm">
                    ✓ Архивная карикатура
                  </span>
                </div>
                {card.caricatureCredit && (
                  <div className="mt-2 px-1 text-center text-[11px] text-[var(--color-ink-muted)]">
                    {answered ? card.caricatureCredit : "Архивное изображение (атрибуция откроется после ответа)"}
                  </div>
                )}
              </div>
            ) : (
              <div className="overflow-hidden rounded-xl border border-[var(--color-border-warm)] bg-[#fbf7ee] p-2 shadow-inner">
                <EditorialCaricatureSvg artId={card.artId} />
                <div className="mt-1.5 text-center text-[11px] text-[var(--color-ink-muted)]">
                  Редакционная схема сюжета
                </div>
              </div>
            )}
            <p className="text-center font-display text-sm italic text-[var(--color-ink)]">
              {card.caption}
            </p>
          </div>

          {/* Right: Feuilleton + hints + 4 options */}
          <div className="space-y-4">
            <div className="rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/60 p-4">
              <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--color-ink-muted)]">
                Документальный фельетон
              </div>
              <p className="text-sm leading-relaxed text-[var(--color-ink)]">{card.feuilleton}</p>
            </div>

            {/* Hints */}
            {currentState.revealedHints > 0 && (
              <div className="space-y-2">
                {card.hints.slice(0, currentState.revealedHints).map((hint, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-950"
                  >
                    <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                    <span>
                      <strong>Подсказка {idx + 1}:</strong> {hint}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {!answered && currentState.revealedHints < card.hints.length && (
              <button
                type="button"
                onClick={handleRevealHint}
                className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
              >
                <Lightbulb className="h-3.5 w-3.5" />
                Открыть подсказку {currentState.revealedHints + 1} (−25 б.)
              </button>
            )}

            {/* Answer choices */}
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-[var(--color-ink-muted)]">
                О ком этот шарж?
              </div>
              <div className="grid gap-2">
                {card.options.map((opt, optIdx) => {
                  const isChosen = currentState.selectedOption === optIdx;
                  const isRight = optIdx === card.correctIndex;
                  let style =
                    "border-[var(--color-border-warm)] bg-white text-[var(--color-ink)] hover:border-[var(--color-brass)] hover:bg-[var(--color-parchment)]/50";
                  if (answered) {
                    if (isRight) {
                      style = "border-emerald-500 bg-emerald-50 text-emerald-950 font-semibold";
                    } else if (isChosen && !isRight) {
                      style = "border-rose-400 bg-rose-50 text-rose-950";
                    } else {
                      style = "border-[var(--color-border-warm)] bg-white/60 text-[var(--color-ink-muted)] opacity-70";
                    }
                  }

                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={answered}
                      onClick={() => handleAnswer(optIdx)}
                      className={`flex items-center justify-between rounded-xl border px-4 py-3 text-left text-sm transition ${style}`}
                    >
                      <span>{opt}</span>
                      {answered && isRight && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
                      {answered && isChosen && !isRight && <XCircle className="h-4 w-4 text-rose-600" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Post-answer documentary breakdown */}
        {answered && (
          <div
            className={`border-t px-5 py-4 ${
              currentState.isCorrect
                ? "border-emerald-200 bg-emerald-50/70"
                : "border-amber-200 bg-amber-50/70"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-display text-base font-bold text-[var(--color-ink)]">
                {currentState.isCorrect ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                ) : (
                  <XCircle className="h-5 w-5 text-rose-600" />
                )}
                <span>
                  {currentState.isCorrect ? "Точно в цель! " : "Правильный ответ: "}
                  {card.personName} ({card.years})
                </span>
              </div>
              <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-xs font-semibold text-[var(--color-ink-muted)]">
                {card.era} · {card.sectionLabel}
              </span>
            </div>

            <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-start">
              {card.revealPhotoUrl && (
                <div className="w-full shrink-0 sm:w-40">
                  <div className="overflow-hidden rounded-xl border border-[var(--color-border-warm)] bg-white p-1 shadow-sm">
                    <img
                      src={card.revealPhotoUrl}
                      alt={`${card.personName} — ${card.revealPhotoCredit ?? "архив"}`}
                      className="h-44 w-full rounded-lg object-cover object-top"
                    />
                  </div>
                  <div className="mt-1.5 text-center">
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        card.revealPhotoIsAi
                          ? "bg-amber-100 text-amber-900"
                          : "bg-emerald-100 text-emerald-900"
                      }`}
                    >
                      {card.revealPhotoIsAi ? "✦ AI-реконструкция" : "✓ Архивное фото"}
                    </span>
                    {card.revealPhotoCredit && (
                      <div className="mt-1 text-[10px] leading-snug text-[var(--color-ink-muted)]">
                        {card.revealPhotoCredit}
                      </div>
                    )}
                  </div>
                </div>
              )}
              <div className="flex-1 space-y-2.5">
                <p className="text-sm leading-relaxed text-[var(--color-ink)]">
                  <strong>Документальный факт:</strong> {card.documentaryFact}
                </p>

                <div className="rounded-xl border border-[var(--color-border-warm)] bg-white/85 p-3 text-xs text-[var(--color-ink)]">
                  <div className="flex items-center gap-1.5 font-bold text-[#1f8a65]">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Подтверждение еврейского происхождения
                  </div>
                  <p className="mt-1 leading-relaxed text-[var(--color-ink-muted)]">{card.originNote}</p>
                  <div className="mt-2 flex items-start gap-1.5 text-[11px] text-[var(--color-ink-muted)]">
                    <BookOpen className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>
                      <strong>Источники:</strong> {card.sources.join(" · ")}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <Link
                href={`/personalities/${card.personId}`}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#1f8a65] px-4 py-2 text-xs font-semibold text-white hover:bg-[#197253]"
              >
                Досье: {card.personName} ({card.personId})
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
              <button
                type="button"
                onClick={goNext}
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-ink)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
              >
                Следующий шарж
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Pagination + Reset */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {visibleCards.map((c, idx) => {
            const st = states[c.id];
            const isActive = idx === index;
            let cls = "border-[var(--color-border-warm)] bg-white text-[var(--color-ink)]";
            if (isActive) {
              cls = "border-[var(--color-ink)] bg-[var(--color-ink)] text-white";
            } else if (st?.isCorrect) {
              cls = "border-emerald-300 bg-emerald-100 text-emerald-900";
            } else if (st && st.selectedOption !== null) {
              cls = "border-rose-300 bg-rose-100 text-rose-900";
            }
            return (
              <button
                key={c.id}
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
