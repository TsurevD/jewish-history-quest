"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  RotateCcw,
  Search,
  ShieldCheck,
  Shuffle,
  Sparkles,
  Trophy,
  XCircle,
} from "lucide-react";
import { VISUAL_CLUE_MYSTERIES } from "@/lib/visual-mysteries-data";
import {
  playClickSound,
  playCorrectSound,
  playHintSound,
  playVictorySound,
  playWrongSound,
} from "@/lib/sound-effects";

interface MysteryState {
  revealedCount: number; // 1..5
  pickedOption: number | null;
  pointsEarned: number;
  isCorrect: boolean;
}

const DEFAULT_STATE: MysteryState = {
  revealedCount: 1,
  pickedOption: null,
  pointsEarned: 0,
  isCorrect: false,
};

const POINTS_BY_CLUE = [100, 80, 60, 40, 20];

type DifficultyFilter = "all" | "эксперт" | "высокая" | "средняя";

const DIFF_TABS: Array<{ id: DifficultyFilter; label: string }> = [
  { id: "all", label: "Все" },
  { id: "эксперт", label: "Эксперт" },
  { id: "высокая", label: "Высокая" },
  { id: "средняя", label: "Средняя" },
];

export function VisualClueMysteryGame() {
  const [diffFilter, setDiffFilter] = useState<DifficultyFilter>("all");
  const [idx, setIdx] = useState(0);
  const [states, setStates] = useState<Record<string, MysteryState>>({});

  const visibleMysteries = useMemo(() => {
    if (diffFilter === "all") return VISUAL_CLUE_MYSTERIES;
    return VISUAL_CLUE_MYSTERIES.filter((m) => m.difficulty === diffFilter);
  }, [diffFilter]);

  const safeIdx = Math.min(idx, Math.max(0, visibleMysteries.length - 1));
  const mystery = visibleMysteries[safeIdx];
  const st = states[mystery.id] ?? DEFAULT_STATE;
  const activeClue = mystery.clues[Math.min(st.revealedCount - 1, mystery.clues.length - 1)];
  const answered = st.pickedOption !== null;
  const potentialPoints = POINTS_BY_CLUE[Math.min(st.revealedCount - 1, POINTS_BY_CLUE.length - 1)];

  const totalScore = useMemo(
    () => Object.values(states).reduce((sum, s) => sum + s.pointsEarned, 0),
    [states]
  );
  const solvedCount = useMemo(
    () => Object.values(states).filter((s) => s.isCorrect).length,
    [states]
  );

  const pickRandomUnsolved = () => {
    playClickSound();
    const candidates = visibleMysteries
      .map((m, i) => ({ m, i }))
      .filter(({ m, i }) => !states[m.id]?.isCorrect && i !== safeIdx);
    const pool = candidates.length > 0 ? candidates : visibleMysteries.map((m, i) => ({ m, i }));
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (pick) setIdx(pick.i);
  };

  const revealNextClue = () => {
    if (answered || st.revealedCount >= mystery.clues.length) return;
    playHintSound();
    setStates((prev) => ({
      ...prev,
      [mystery.id]: {
        ...st,
        revealedCount: st.revealedCount + 1,
      },
    }));
  };

  const handleGuess = (optIdx: number) => {
    if (answered) return;
    const isCorrect = optIdx === mystery.correctIndex;
    const earned = isCorrect ? potentialPoints : 0;

    if (isCorrect) {
      if (solvedCount + 1 === VISUAL_CLUE_MYSTERIES.length) {
        playVictorySound();
      } else {
        playCorrectSound();
      }
    } else {
      playWrongSound();
    }

    setStates((prev) => ({
      ...prev,
      [mystery.id]: {
        ...st,
        pickedOption: optIdx,
        pointsEarned: earned,
        isCorrect,
      },
    }));
  };

  const resetCurrent = () => {
    playClickSound();
    setStates((prev) => ({
      ...prev,
      [mystery.id]: { ...DEFAULT_STATE },
    }));
  };

  const goTo = (nextIdx: number) => {
    playClickSound();
    setIdx(nextIdx);
  };

  return (
    <div className="space-y-5">
      {/* Difficulty filter, randomizer & score bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {DIFF_TABS.map((tab) => {
            const count =
              tab.id === "all"
                ? VISUAL_CLUE_MYSTERIES.length
                : VISUAL_CLUE_MYSTERIES.filter((m) => m.difficulty === tab.id).length;
            const active = diffFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  playClickSound();
                  setDiffFilter(tab.id);
                  setIdx(0);
                }}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "bg-[var(--color-ink)] text-white shadow-sm"
                    : "border border-[var(--color-border-warm)] bg-white text-[var(--color-ink)] hover:border-[var(--color-brass)]"
                }`}
              >
                {tab.label} ({count})
              </button>
            );
          })}

          <button
            type="button"
            onClick={pickRandomUnsolved}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#c9b48f] bg-[#f7efe0] px-3.5 py-1.5 text-xs font-semibold text-[#6e3a20] hover:bg-[#efe3cd]"
          >
            <Shuffle className="h-3.5 w-3.5" />
            Случайное досье
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs font-semibold">
          <span className="rounded-full bg-amber-100 px-3 py-1 text-amber-950">
            Очки: {totalScore}
          </span>
          <span className="rounded-full bg-emerald-100 px-3 py-1 text-emerald-950">
            Раскрыто: {solvedCount}/{VISUAL_CLUE_MYSTERIES.length}
          </span>
        </div>
      </div>

      {/* Prev / Next compact navigation bar */}
      <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#e5d9c2] bg-white px-3 py-2 text-xs">
        <button
          type="button"
          onClick={() => goTo((safeIdx - 1 + visibleMysteries.length) % visibleMysteries.length)}
          className="inline-flex items-center gap-1 rounded-full border border-[var(--color-border-warm)] px-3 py-1 font-semibold text-[var(--color-ink)] hover:border-[var(--color-brass)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Предыдущее
        </button>
        <span className="font-semibold text-[var(--color-ink)]">
          {mystery.dossierNumber} · <span className="text-[var(--color-ink-muted)]">{safeIdx + 1} из {visibleMysteries.length}</span>
        </span>
        <button
          type="button"
          onClick={() => goTo((safeIdx + 1) % visibleMysteries.length)}
          className="inline-flex items-center gap-1 rounded-full border border-[var(--color-border-warm)] px-3 py-1 font-semibold text-[var(--color-ink)] hover:border-[var(--color-brass)]"
        >
          Следующее <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Main Mystery Card */}
      <div className="overflow-hidden rounded-3xl border border-[#d6c7aa] bg-[#fffdf8] shadow-sm">
        <div className="border-b border-[#e5d9c2] bg-[#faf4e8] px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-emerald-100 px-3 py-0.5 text-xs font-semibold text-emerald-900">
                Сложность: {mystery.difficulty}
              </span>
              <span className="text-xs font-semibold text-[#7a4b2a]">
                {mystery.dossierNumber}
              </span>
            </div>
            <span className="rounded-full bg-white px-3 py-0.5 text-xs font-bold text-[#8b3a2b] ring-1 ring-[#e2d4bc]">
              {answered ? (st.isCorrect ? `+${st.pointsEarned} б.` : "0 б.") : `Награда: +${potentialPoints} б.`}
            </span>
          </div>
          <h2 className="mt-2 font-display text-2xl font-bold text-[var(--color-ink)]">
            {mystery.title}
          </h2>
          <p className="mt-1 text-sm text-[var(--color-ink-muted)]">{mystery.intro}</p>
        </div>

        <div className="grid gap-6 p-5 lg:grid-cols-[1.05fr_1fr] lg:items-start">
          {/* LEFT: Cropped Visual Clue Image (uncrops on solve!) */}
          <div className="space-y-3">
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-[#d6c7aa] bg-[#1a1612] shadow-inner">
              <img
                src={answered ? mystery.revealImageUrl : activeClue.imageUrl}
                alt={answered ? mystery.personName : activeClue.imageAlt}
                className={`h-full w-full transition-all duration-700 ease-out ${
                  answered ? "object-contain bg-[#1a1612]" : "object-cover"
                }`}
                style={
                  answered
                    ? { objectPosition: "50% 50%", transform: "scale(1)", transformOrigin: "50% 50%" }
                    : {
                        objectPosition: activeClue.objectPosition,
                        transform: `scale(${activeClue.zoomScale})`,
                        transformOrigin: activeClue.objectPosition,
                      }
                }
              />
              <span
                className={`absolute left-3 top-3 inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold shadow backdrop-blur-sm ${
                  answered
                    ? "bg-emerald-950/90 text-emerald-100"
                    : "bg-black/75 text-amber-200"
                }`}
              >
                <Search className="h-3 w-3" />
                {answered ? `✓ Архив · ${mystery.personName}` : activeClue.detailBadge}
              </span>
              {!answered && (
                <span className="absolute bottom-3 right-3 rounded-full bg-black/70 px-2.5 py-0.5 text-[11px] font-semibold text-white/90">
                  Улика {st.revealedCount} / {mystery.clues.length}
                </span>
              )}
            </div>

            {/* Thumbnail strip of unlocked clues */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {mystery.clues.map((c) => {
                  const unlocked = c.number <= st.revealedCount || answered;
                  return (
                    <span
                      key={c.number}
                      className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold transition ${
                        c.number === activeClue.number && !answered
                          ? "bg-[#8b3a2b] text-white ring-2 ring-[#8b3a2b]/30"
                          : unlocked
                            ? "bg-amber-200 text-amber-950"
                            : "bg-[#ede4d3] text-[#9b8c76]"
                      }`}
                    >
                      {c.number}
                    </span>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={resetCurrent}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Сбросить
              </button>
            </div>
          </div>

          {/* RIGHT: Progressive Clue Card + Guess Options */}
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#dfd3bc] bg-[#fbf6ec] p-4 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[#6e3a20]">
                  {mystery.dossierNumber}
                </span>
                <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-bold text-sky-900">
                  {st.revealedCount} / {mystery.clues.length}
                </span>
              </div>
              <h3 className="mt-2 font-display text-lg font-bold text-[var(--color-ink)]">
                {activeClue.title}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-ink)]">
                {activeClue.description}
              </p>

              {/* Previously unlocked clues summary */}
              {st.revealedCount > 1 && (
                <div className="mt-3 space-y-1.5 border-t border-[#e5d9c2] pt-2.5">
                  {mystery.clues.slice(0, st.revealedCount - 1).map((prevClue) => (
                    <div
                      key={prevClue.number}
                      className="text-[11px] leading-snug text-[var(--color-ink-muted)]"
                    >
                      <strong className="text-[#6e3a20]">{prevClue.title}:</strong>{" "}
                      {prevClue.description}
                    </div>
                  ))}
                </div>
              )}

              {!answered && st.revealedCount < mystery.clues.length && (
                <button
                  type="button"
                  onClick={revealNextClue}
                  className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full border border-[#c9b48f] bg-white px-4 py-2.5 text-sm font-semibold text-[#5a321a] shadow-sm transition hover:border-[#8b3a2b] hover:bg-[#f7efe0]"
                >
                  Получить следующую улику
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* 4 Guess Options */}
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-[var(--color-ink-muted)]">
                Кто изображён в этом досье?
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {mystery.options.map((opt, optIdx) => {
                  const isPicked = st.pickedOption === optIdx;
                  const isRight = optIdx === mystery.correctIndex;
                  let cls =
                    "border-[var(--color-border-warm)] bg-white text-[var(--color-ink)] hover:border-[var(--color-brass)] hover:bg-[var(--color-parchment)]/40";
                  if (answered) {
                    if (isRight) {
                      cls = "border-emerald-500 bg-emerald-50 text-emerald-950 font-semibold";
                    } else if (isPicked && !isRight) {
                      cls = "border-rose-400 bg-rose-50 text-rose-900";
                    } else {
                      cls = "border-[var(--color-border-warm)] bg-white/60 text-[var(--color-ink-muted)] opacity-65";
                    }
                  }
                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={answered}
                      onClick={() => handleGuess(optIdx)}
                      className={`flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-3 text-left text-sm transition ${cls}`}
                    >
                      <span>{opt}</span>
                      {answered && isRight && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />}
                      {answered && isPicked && !isRight && <XCircle className="h-4 w-4 shrink-0 text-rose-600" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Full Reveal Banner */}
        {answered && (
          <div
            className={`border-t px-5 py-5 ${
              st.isCorrect
                ? "border-emerald-200 bg-emerald-50/85 text-emerald-950"
                : "border-amber-200 bg-amber-50/85 text-amber-950"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-display text-lg font-bold">
                <Trophy className="h-5 w-5 text-emerald-700" />
                <span>
                  {st.isCorrect ? "Точно! " : "Правильный ответ: "}
                  {mystery.personName} ({mystery.years})
                </span>
              </div>
              <span className="rounded-full bg-white px-3 py-0.5 text-xs font-bold text-emerald-800">
                +{st.pointsEarned} баллов (на улике {st.revealedCount}/5)
              </span>
            </div>
            <p className="mt-2 text-sm leading-relaxed">{mystery.summary}</p>
            <div className="mt-3 rounded-xl bg-white/85 p-3 text-xs leading-relaxed text-[var(--color-ink)]">
              <div className="flex items-center gap-1.5 font-bold text-[#1f8a65]">
                <ShieldCheck className="h-3.5 w-3.5" />
                Подтверждение еврейского происхождения
              </div>
              <p className="mt-1 text-[var(--color-ink-muted)]">{mystery.originNote}</p>
              <div className="mt-1.5 flex items-start gap-1.5 text-[11px] text-[var(--color-ink-muted)]">
                <BookOpen className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  <strong>Источники:</strong> {mystery.sources.join(" · ")} · {mystery.revealCredit}
                </span>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2.5">
              <Link
                href={`/personalities/${mystery.personId}`}
                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Досье: {mystery.personName} ({mystery.personId})
                <ExternalLink className="h-3 w-3" />
              </Link>
              <button
                type="button"
                onClick={() => goTo((safeIdx + 1) % visibleMysteries.length)}
                className="rounded-full border border-emerald-700 bg-white px-4 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
              >
                Следующее досье →
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Compact 1..50 dossier index grid */}
      <div className="rounded-2xl border border-[#e5d9c2] bg-[#fcf8ef] p-3.5">
        <div className="mb-2 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#6e3a20]">
          <span>Картотека досье ({visibleMysteries.length})</span>
          <span className="font-medium normal-case text-[var(--color-ink-muted)]">
            Зелёный — раскрыто · Тёмный — текущее
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {visibleMysteries.map((m, i) => {
            const ms = states[m.id];
            const active = i === safeIdx;
            const solved = Boolean(ms?.isCorrect);
            const wrong = ms && ms.pickedOption !== null && !ms.isCorrect;
            let cls = "border-[#dfd3bc] bg-white text-[var(--color-ink)] hover:border-[#8b3a2b]";
            if (active) cls = "border-[var(--color-ink)] bg-[var(--color-ink)] text-white";
            else if (solved) cls = "border-emerald-400 bg-emerald-100 text-emerald-900";
            else if (wrong) cls = "border-rose-300 bg-rose-100 text-rose-900";
            return (
              <button
                key={m.id}
                type="button"
                title={`${m.dossierNumber}: ${m.title}`}
                onClick={() => goTo(i)}
                className={`h-8 w-8 rounded-lg border text-xs font-bold transition ${cls}`}
              >
                {i + 1}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
