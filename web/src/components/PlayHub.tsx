"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Clock,
  Flame,
  Gamepad2,
  HelpCircle,
  Keyboard,
  Lightbulb,
  MapPin,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Users,
  XCircle,
  Zap,
} from "lucide-react";

type GameMode =
  | "classic"
  | "detective"
  | "timeline"
  | "who_among_them"
  | "geo"
  | "pilot_quest";

interface ClientQuestion {
  index: number;
  questionId: string;
  kind: "choice" | "detective" | "timeline" | "pilot_quest";
  prompt: string;
  intro?: string;
  situation?: string;
  options?: string[];
  clues?: string[];
  timelineItems?: Array<{
    personId: string;
    fullName: string;
    profession: string;
  }>;
  maxPoints: number;
  visualUrl?: string | null;
  metaLabel?: string;
}

interface SessionState {
  sessionId: string;
  mode: GameMode;
  currentIndex: number;
  score: number;
  maxScore: number;
  correctCount: number;
  totalQuestions: number;
  status: "active" | "completed";
}

interface AnswerFeedback {
  isCorrect: boolean;
  pointsAwarded: number;
  correctOptionIndex?: number;
  correctAnswer: string;
  explanation: string;
  littleKnownFact: string | null;
  originConfirmation: string | null;
  personId: string | null;
  unlockedCard: {
    personId: string;
    personName: string;
    rarity: string;
    isNew: boolean;
  } | null;
  nextQuestion: ClientQuestion | null;
}

interface PilotQuestSummary {
  questId: string;
  questNumber: number;
  title: string;
  difficulty: number;
}

interface PlayHubProps {
  eras: readonly string[];
  categories: readonly string[];
  pilotQuests: PilotQuestSummary[];
  initialMode?: GameMode;
  initialCategory?: string;
}

const MODE_ACCENT: Record<GameMode, { color: string; tint: string; img: string }> = {
  classic: {
    color: "#c08a2b",
    tint: "rgba(192,138,43,0.12)",
    img: "/api/media/derived/webp/quiz_illustrations/JQV-QIZ-0003_tablet_768w.webp",
  },
  detective: {
    color: "#4f6fd1",
    tint: "rgba(79,111,209,0.12)",
    img: "/api/media/derived/webp/mystery_backgrounds/JQV-MYS-0003_tablet_768w.webp",
  },
  pilot_quest: {
    color: "#9a5cc7",
    tint: "rgba(154,92,199,0.12)",
    img: "/api/media/derived/webp/environments/JQV-ENV-0002_tablet_768w.webp",
  },
  timeline: {
    color: "#2f8f83",
    tint: "rgba(47,143,131,0.12)",
    img: "/api/media/derived/webp/illustrations/JQV-ILL-0001_tablet_768w.webp",
  },
  who_among_them: {
    color: "#c9485f",
    tint: "rgba(201,72,95,0.12)",
    img: "/api/media/derived/webp/environments/JQV-ENV-0003_tablet_768w.webp",
  },
  geo: {
    color: "#3d8bd6",
    tint: "rgba(61,139,214,0.12)",
    img: "/api/media/derived/webp/maps/JQV-MAP-0001_tablet_768w.webp",
  },
};

const MODES: Array<{
  id: GameMode;
  title: string;
  tag: string;
  subtitle: string;
  rounds: string;
  icon: typeof Gamepad2;
}> = [
  {
    id: "classic",
    title: "Классическая викторина",
    tag: "Рекомендуем",
    subtitle: "Динамичная партия из 10 загадок с 4 вариантами ответа и мгновенным разбором фактов.",
    rounds: "10 вопросов · ~3 мин",
    icon: Gamepad2,
  },
  {
    id: "detective",
    title: "Исторический детектив",
    tag: "Улики 100/70/40",
    subtitle: "3 ступенчатые улики от сложной к очевидной. Чем раньше угадаете — тем выше награда.",
    rounds: "5 дел · ~4 мин",
    icon: Search,
  },
  {
    id: "pilot_quest",
    title: "20 сюжетных квестов",
    tag: "Истории",
    subtitle: "Погружение в историческую ситуацию с 3 подсказками и подтверждением источников K1–K5.",
    rounds: "1 или 5 квестов",
    icon: BookOpen,
  },
  {
    id: "timeline",
    title: "Машина времени",
    tag: "Хронология",
    subtitle: "Выстройте 4 исторических личностей в точном порядке от древности к XXI веку.",
    rounds: "5 раундов · ~3 мин",
    icon: Clock,
  },
  {
    id: "who_among_them",
    title: "Кто из них?",
    tag: "Сопоставление",
    subtitle: "Определите, кому из 4 кандидатов принадлежит выдающееся открытие или биографический факт.",
    rounds: "8 раундов · ~3 мин",
    icon: Users,
  },
  {
    id: "geo",
    title: "География открытий",
    tag: "Регионы",
    subtitle: "Свяжите учёных, философов и первооткрывателей с историческим регионом их рождения.",
    rounds: "8 раундов · ~3 мин",
    icon: MapPin,
  },
];

export function PlayHub({
  eras,
  categories,
  pilotQuests,
  initialMode,
  initialCategory,
}: PlayHubProps) {
  const [selectedMode, setSelectedMode] = useState<GameMode>(initialMode ?? "classic");
  const [era, setEra] = useState("all");
  const [category, setCategory] = useState(initialCategory ?? "all");
  const [difficulty, setDifficulty] = useState("all");
  const [selectedQuestId, setSelectedQuestId] = useState<string>("random");
  const [showFilters, setShowFilters] = useState(
    Boolean(initialCategory && initialCategory !== "all")
  );

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<SessionState | null>(null);
  const [question, setQuestion] = useState<ClientQuestion | null>(null);
  const [feedback, setFeedback] = useState<AnswerFeedback | null>(null);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [revealedHints, setRevealedHints] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [historyDots, setHistoryDots] = useState<Array<"correct" | "wrong">>([]);
  const [timelineOrder, setTimelineOrder] = useState<
    Array<{ personId: string; fullName: string; profession: string }>
  >([]);
  const [unlockedCards, setUnlockedCards] = useState<
    Array<{ personId: string; personName: string; rarity: string }>
  >([]);
  const [questionStartTs, setQuestionStartTs] = useState<number>(Date.now());

  const startGame = async (
    overrideMode?: GameMode,
    overrideQuestId?: string,
    quickDefaults?: boolean
  ) => {
    const modeToRun = overrideMode ?? selectedMode;
    setLoading(true);
    setError(null);
    setFeedback(null);
    setSelectedOption(null);
    setUnlockedCards([]);
    setStreak(0);
    setBestStreak(0);
    setHistoryDots([]);

    try {
      const payload: Record<string, unknown> = { mode: modeToRun };
      if (!quickDefaults) {
        if (modeToRun !== "pilot_quest") {
          if (era !== "all") payload.era = era;
          if (category !== "all") payload.category = category;
          if (difficulty !== "all") payload.difficulty = Number(difficulty);
        } else {
          const qid = overrideQuestId ?? selectedQuestId;
          if (qid !== "random") payload.questId = qid;
        }
      }

      const res = await fetch("/api/game/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Не удалось запустить игру");
      }

      setSession({
        sessionId: data.sessionId,
        mode: data.mode,
        currentIndex: data.currentIndex,
        score: data.score,
        maxScore: data.maxScore,
        correctCount: data.correctCount,
        totalQuestions: data.totalQuestions,
        status: data.status,
      });
      setQuestion(data.currentQuestion);
      setRevealedHints(0);
      setTimelineOrder(data.currentQuestion?.timelineItems ?? []);
      setQuestionStartTs(Date.now());
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка запуска");
    } finally {
      setLoading(false);
    }
  };

  const applyAnswerResult = (data: AnswerFeedback & { session: SessionState }) => {
    setSession(data.session);
    setFeedback(data);
    setHistoryDots((prev) => [...prev, data.isCorrect ? "correct" : "wrong"]);
    if (data.isCorrect) {
      setStreak((prev) => {
        const next = prev + 1;
        setBestStreak((b) => Math.max(b, next));
        return next;
      });
    } else {
      setStreak(0);
    }
    if (data.unlockedCard?.isNew) {
      setUnlockedCards((prev) => [...prev, data.unlockedCard!]);
    }
  };

  const submitChoice = useCallback(
    async (optionIndex: number) => {
      if (!session || !question || feedback || loading) return;
      setSelectedOption(optionIndex);
      setLoading(true);
      setError(null);

      try {
        const res = await fetch(`/api/game/sessions/${session.sessionId}/answer`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            questionIndex: question.index,
            selectedOptionIndex: optionIndex,
            hintsUsed: revealedHints,
            timeMs: Date.now() - questionStartTs,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Ошибка проверки ответа");
        applyAnswerResult(data);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Ошибка отправки ответа");
      } finally {
        setLoading(false);
      }
    },
    [session, question, feedback, loading, revealedHints, questionStartTs]
  );

  const submitTimeline = useCallback(async () => {
    if (!session || !question || feedback || loading) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch(`/api/game/sessions/${session.sessionId}/answer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questionIndex: question.index,
          orderedPersonIds: timelineOrder.map((i) => i.personId),
          timeMs: Date.now() - questionStartTs,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Ошибка проверки хронологии");
      applyAnswerResult(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка отправки");
    } finally {
      setLoading(false);
    }
  }, [session, question, feedback, loading, timelineOrder, questionStartTs]);

  const goNextQuestion = useCallback(() => {
    if (!feedback) return;
    if (feedback.nextQuestion) {
      setQuestion(feedback.nextQuestion);
      setTimelineOrder(feedback.nextQuestion.timelineItems ?? []);
      setFeedback(null);
      setSelectedOption(null);
      setRevealedHints(0);
      setQuestionStartTs(Date.now());
    } else {
      setQuestion(null);
      setFeedback(null);
    }
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [feedback]);

  // Desktop keyboard ergonomics: 1-4 / A-D to answer, H for hint, Enter/Space for next
  useEffect(() => {
    if (!session || !question) return;
    const maxExtraHints =
      question.kind === "detective"
        ? Math.max(0, (question.clues?.length ?? 0) - 1)
        : question.clues?.length ?? 0;

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (feedback) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          goNextQuestion();
        }
        return;
      }

      if (question.kind !== "timeline" && question.options) {
        const keyMap: Record<string, number> = {
          "1": 0,
          "2": 1,
          "3": 2,
          "4": 3,
          a: 0,
          b: 1,
          c: 2,
          d: 3,
        };
        const idx = keyMap[e.key.toLowerCase()];
        if (idx !== undefined && idx < question.options.length) {
          e.preventDefault();
          submitChoice(idx);
          return;
        }
      }

      if (e.key.toLowerCase() === "h" && revealedHints < maxExtraHints) {
        e.preventDefault();
        setRevealedHints((h) => h + 1);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [session, question, feedback, revealedHints, submitChoice, goNextQuestion]);

  const moveTimelineItem = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= timelineOrder.length) return;
    const copy = [...timelineOrder];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    setTimelineOrder(copy);
  };

  const exitToLobby = () => {
    setSession(null);
    setQuestion(null);
    setFeedback(null);
    setSelectedOption(null);
    setError(null);
  };

  // ============================================================================
  // COMPLETED SUMMARY SCREEN
  // ============================================================================
  if (session && session.status === "completed" && !question) {
    const accuracy = Math.round(
      (session.correctCount / Math.max(1, session.totalQuestions)) * 100
    );
    return (
      <div className="mx-auto max-w-3xl px-3.5 py-4 sm:px-6 sm:py-8">
        <div className="animate-enter card-surface rounded-3xl p-5 sm:p-10">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--color-brass-soft)] text-[var(--color-brass-dark)]">
            <Award className="h-9 w-9" />
          </div>
          <h2 className="mt-4 font-display text-3xl font-bold text-[var(--color-ink)]">
            Партия завершена!
          </h2>
          <p className="mt-1 text-sm text-[var(--color-ink-muted)]">
            Результаты проверены сервером и сохранены в вашем игровом прогрессе.
          </p>

          <div className="mt-6 grid w-full grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl bg-[var(--color-parchment)] p-4">
              <div className="tabular-nums font-display text-3xl font-bold text-[var(--color-brass-dark)]">
                {session.score}
              </div>
              <div className="text-xs text-[var(--color-ink-muted)]">
                из {session.maxScore} б.
              </div>
            </div>
            <div className="rounded-2xl bg-[var(--color-parchment)] p-4">
              <div className="tabular-nums font-display text-3xl font-bold text-[var(--color-ink)]">
                {session.correctCount}/{session.totalQuestions}
              </div>
              <div className="text-xs text-[var(--color-ink-muted)]">верных ответов</div>
            </div>
            <div className="rounded-2xl bg-[var(--color-parchment)] p-4">
              <div className="tabular-nums font-display text-3xl font-bold text-emerald-700">
                {accuracy}%
              </div>
              <div className="text-xs text-[var(--color-ink-muted)]">точность</div>
            </div>
            <div className="rounded-2xl bg-[var(--color-parchment)] p-4">
              <div className="tabular-nums font-display text-3xl font-bold text-amber-700">
                {bestStreak}
              </div>
              <div className="text-xs text-[var(--color-ink-muted)]">лучшая серия</div>
            </div>
          </div>

          {unlockedCards.length > 0 && (
            <div className="mt-6 w-full rounded-2xl border border-amber-300 bg-amber-50/70 p-4 text-left">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-900">
                <Sparkles className="h-4 w-4" />
                Новые карточки в вашей коллекции ({unlockedCards.length})
              </div>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {unlockedCards.map((c) => (
                  <Link
                    key={c.personId}
                    href={`/personalities/${c.personId}`}
                    className="btn-tactile rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-[var(--color-ink)] hover:border-amber-500"
                  >
                    {c.personName} · <span className="text-amber-800">{c.rarity}</span>
                  </Link>
                ))}
              </div>
            </div>
          )}

          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => startGame(session.mode)}
              className="btn-tactile inline-flex items-center gap-2 rounded-full bg-[var(--color-ink)] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-brass-dark)]"
            >
              <RotateCcw className="h-4 w-4" />
              Сыграть ещё раз
            </button>
            <button
              type="button"
              onClick={exitToLobby}
              className="btn-tactile rounded-full border border-[var(--color-border-warm)] bg-white px-5 py-2.5 text-sm font-semibold text-[var(--color-ink)] hover:border-[var(--color-brass)]"
            >
              Другой режим
            </button>
            <Link
              href="/collection"
              className="btn-tactile inline-flex items-center gap-2 rounded-full border border-amber-300 bg-amber-50 px-5 py-2.5 text-sm font-semibold text-amber-900 hover:bg-amber-100"
            >
              <Sparkles className="h-4 w-4" />
              Открыть коллекцию
            </Link>
          </div>
        </div>
      </div>
      </div>
    );
  }

  // ============================================================================
  // ACTIVE GAME STAGE
  // ============================================================================
  if (session && question) {
    const potentialPoints =
      question.kind === "pilot_quest"
        ? [100, 70, 40, 20][Math.min(revealedHints, 3)]
        : question.kind === "detective"
          ? [100, 70, 40][Math.min(revealedHints, 2)]
          : question.maxPoints;

    const visibleCluesCount =
      question.kind === "detective" ? 1 + revealedHints : revealedHints;
    const maxExtraHints =
      question.kind === "detective"
        ? Math.max(0, (question.clues?.length ?? 0) - 1)
        : question.clues?.length ?? 0;

    return (
      <div className="mx-auto max-w-3xl space-y-3 px-3.5 py-3 sm:space-y-4 sm:px-6 sm:py-6">
        {/* Session HUD Header */}
        <div className="card-surface flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3 py-2 sm:px-4 sm:py-3">
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={exitToLobby}
              className="btn-tactile inline-flex min-h-[38px] items-center rounded-xl px-2.5 text-xs font-semibold text-[var(--color-ink-muted)] hover:bg-[var(--color-parchment)] hover:text-[var(--color-ink)]"
            >
              ← Режимы
            </button>
            <span className="tabular-nums text-xs font-semibold text-[var(--color-ink)] sm:text-sm">
              {question.index + 1} / {session.totalQuestions}
            </span>
          </div>

          <div className="flex items-center gap-1.5 text-xs sm:gap-2.5 sm:text-sm">
            {streak >= 2 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900 sm:px-2.5 sm:text-xs">
                <Flame className="h-3 w-3 text-amber-600 sm:h-3.5 sm:w-3.5" />
                {streak}
              </span>
            )}
            <span className="tabular-nums hidden rounded-full bg-[var(--color-parchment)] px-2.5 py-1 text-xs font-semibold text-[var(--color-ink-muted)] sm:inline-block">
              На кону: {potentialPoints} б.
            </span>
            <span className="tabular-nums rounded-full bg-[var(--color-ink)] px-2.5 py-1 text-xs font-bold text-amber-200 sm:px-3">
              Счёт: {session.score}
            </span>
          </div>
        </div>

        {/* Segmented Step Dots */}
        <div
          className="grid gap-1"
          style={{
            gridTemplateColumns: `repeat(${session.totalQuestions}, minmax(0, 1fr))`,
          }}
          aria-hidden="true"
        >
          {Array.from({ length: session.totalQuestions }).map((_, i) => {
            const state = historyDots[i];
            const isCurrent = i === question.index && !feedback;
            return (
              <div
                key={i}
                className={`h-1.5 rounded-full transition-colors sm:h-2 ${
                  state === "correct"
                    ? "bg-emerald-500"
                    : state === "wrong"
                      ? "bg-rose-400"
                      : isCurrent
                        ? "bg-[var(--color-brass)]"
                        : "bg-[var(--color-parchment-deep)]"
                }`}
              />
            );
          })}
        </div>

        {/* Question Surface */}
        <div key={question.questionId} className="animate-enter card-surface rounded-3xl p-4 sm:p-8">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 sm:mb-3">
            {question.metaLabel ? (
              <span className="inline-flex rounded-full bg-[var(--color-parchment)] px-2.5 py-1 text-[11px] font-semibold text-[var(--color-ink-muted)] sm:px-3 sm:text-xs">
                {question.metaLabel}
              </span>
            ) : (
              <span />
            )}
            {question.kind !== "timeline" && (
              <span className="hidden items-center gap-1 text-[11px] text-[var(--color-ink-muted)] sm:inline-flex">
                <Keyboard className="h-3.5 w-3.5" />
                Клавиши 1–4 для ответа
              </span>
            )}
          </div>

          {question.intro && (
            <p className="mb-2.5 text-xs leading-relaxed text-[var(--color-ink-muted)] sm:mb-3 sm:text-sm">
              {question.intro}
            </p>
          )}

          {question.situation && (
            <div className="mb-3 rounded-2xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/60 p-3 text-xs leading-relaxed text-[var(--color-ink)] sm:mb-4 sm:p-4 sm:text-sm">
              <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-brass-dark)]">
                Историческая ситуация
              </div>
              {question.situation}
            </div>
          )}

          <h2 className="font-display text-[1.125rem] font-bold leading-snug text-[var(--color-ink)] sm:text-2xl">
            {question.prompt}
          </h2>

          {/* Clues / Hints */}
          {question.clues && question.clues.length > 0 && (
            <div className="mt-5 space-y-2.5">
              {question.clues.slice(0, visibleCluesCount).map((clue, i) => (
                <div
                  key={i}
                  className="animate-enter rounded-xl border border-amber-200 bg-amber-50/75 p-3.5 text-sm leading-relaxed text-amber-950"
                >
                  <span className="font-semibold text-amber-900">
                    {question.kind === "detective" ? `Улика ${i + 1}: ` : `Подсказка ${i + 1}: `}
                  </span>
                  {clue}
                </div>
              ))}

              {!feedback && revealedHints < maxExtraHints && (
                <button
                  type="button"
                  onClick={() => setRevealedHints((h) => h + 1)}
                  className="btn-tactile inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-white px-4 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-50"
                >
                  <HelpCircle className="h-4 w-4" />
                  Открыть подсказку ({revealedHints + 1}/{maxExtraHints})
                  <kbd className="ml-1 hidden rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 font-mono text-[10px] sm:inline">
                    H
                  </kbd>
                </button>
              )}
            </div>
          )}

          {/* Multiple Choice Options */}
          {question.kind !== "timeline" && question.options && (
            <div className="mt-4 grid gap-2 sm:mt-6 sm:gap-2.5">
              {question.options.map((opt, idx) => {
                const letter = ["A", "B", "C", "D"][idx];
                let btnStyle =
                  "border-[var(--color-border-warm)] bg-white hover:border-[var(--color-brass)] hover:bg-[var(--color-brass-soft)]/45 text-[var(--color-ink)]";

                if (feedback) {
                  if (idx === feedback.correctOptionIndex) {
                    btnStyle = "border-emerald-500 bg-emerald-50 text-emerald-950 font-semibold";
                  } else if (idx === selectedOption && !feedback.isCorrect) {
                    btnStyle = "border-rose-400 bg-rose-50 text-rose-950";
                  } else {
                    btnStyle = "border-[var(--color-border-warm)]/60 bg-slate-50/70 text-slate-400";
                  }
                }

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={Boolean(feedback) || loading}
                    onClick={() => submitChoice(idx)}
                    className={`btn-tactile flex min-h-[50px] items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 text-left text-sm sm:p-4 sm:text-base ${btnStyle}`}
                  >
                    <div className="flex items-start gap-3">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--color-parchment)] font-mono text-xs font-bold text-[var(--color-ink)]">
                        {letter}
                      </span>
                      <span className="pt-0.5 leading-snug">{opt}</span>
                    </div>
                    {!feedback && (
                      <kbd className="hidden shrink-0 rounded border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/60 px-1.5 py-0.5 font-mono text-[11px] text-[var(--color-ink-muted)] sm:inline">
                        {idx + 1}
                      </kbd>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Timeline Reordering UI */}
          {question.kind === "timeline" && (
            <div className="mt-6 space-y-2.5">
              <div className="text-xs font-medium text-[var(--color-ink-muted)]">
                От самой ранней эпохи (1) → к самой поздней (4):
              </div>
              {timelineOrder.map((item, idx) => (
                <div
                  key={item.personId}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/45 px-4 py-3"
                >
                  <div className="flex items-center gap-3">
                    <span className="tabular-nums flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--color-ink)] text-xs font-bold text-white">
                      {idx + 1}
                    </span>
                    <div>
                      <div className="font-semibold text-[var(--color-ink)]">
                        {item.fullName}
                      </div>
                      <div className="text-xs text-[var(--color-ink-muted)]">
                        {item.profession}
                      </div>
                    </div>
                  </div>
                  {!feedback && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveTimelineItem(idx, -1)}
                        className="btn-tactile rounded-xl border border-[var(--color-border-warm)] bg-white p-2 text-[var(--color-ink)] hover:border-[var(--color-brass)] disabled:opacity-30"
                        aria-label="Переместить выше"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === timelineOrder.length - 1}
                        onClick={() => moveTimelineItem(idx, 1)}
                        className="btn-tactile rounded-xl border border-[var(--color-border-warm)] bg-white p-2 text-[var(--color-ink)] hover:border-[var(--color-brass)] disabled:opacity-30"
                        aria-label="Переместить ниже"
                      >
                        <ArrowDown className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              ))}

              {!feedback && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={submitTimeline}
                  className="btn-tactile mt-2 w-full rounded-2xl bg-[var(--color-ink)] py-3.5 text-sm font-semibold text-white hover:bg-[var(--color-brass-dark)]"
                >
                  Проверить хронологический порядок
                </button>
              )}
            </div>
          )}

          {error && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800">
              {error}
            </div>
          )}

          {/* Post-Answer Verified Debrief */}
          {feedback && (
            <div
              className={`animate-enter mt-6 rounded-2xl border p-5 ${
                feedback.isCorrect
                  ? "border-emerald-300 bg-emerald-50/75"
                  : "border-rose-300 bg-rose-50/65"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-display text-lg font-bold">
                  {feedback.isCorrect ? (
                    <>
                      <CheckCircle2 className="h-5 w-5 text-emerald-700" />
                      <span className="text-emerald-900">
                        Верно! +{feedback.pointsAwarded} баллов
                      </span>
                    </>
                  ) : (
                    <>
                      <XCircle className="h-5 w-5 text-rose-700" />
                      <span className="text-rose-900">
                        {feedback.pointsAwarded > 0
                          ? `Частичное совпадение (+${feedback.pointsAwarded} б.)`
                          : "Неточный ответ"}
                      </span>
                    </>
                  )}
                </div>
                {feedback.personId && (
                  <Link
                    href={`/personalities/${feedback.personId}`}
                    target="_blank"
                    className="text-xs font-semibold text-[var(--color-brass-dark)] hover:underline"
                  >
                    Полное досье ({feedback.personId}) ↗
                  </Link>
                )}
              </div>

              <p className="mt-2 text-sm font-semibold text-[var(--color-ink)]">
                Правильный ответ: {feedback.correctAnswer}
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-ink)]/90">
                {feedback.explanation}
              </p>

              {feedback.littleKnownFact && (
                <div className="mt-3 rounded-xl bg-white/85 p-3 text-xs leading-relaxed text-[var(--color-ink-muted)]">
                  <span className="inline-flex items-center gap-1 font-semibold text-[var(--color-ink)]">
                    <Lightbulb className="h-3.5 w-3.5 text-amber-600" /> Малоизвестный факт:
                  </span>{" "}
                  {feedback.littleKnownFact}
                </div>
              )}

              {feedback.originConfirmation && (
                <div className="mt-2 rounded-xl bg-white/85 p-3 text-xs leading-relaxed text-emerald-950">
                  <strong>Подтверждение K1–K5:</strong> {feedback.originConfirmation}
                </div>
              )}

              {feedback.unlockedCard?.isNew && (
                <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-950">
                  <Sparkles className="h-3.5 w-3.5" />
                  Новая карточка в коллекции: {feedback.unlockedCard.personName} (
                  {feedback.unlockedCard.rarity})!
                </div>
              )}

              <div className="mt-4">
                <button
                  type="button"
                  onClick={goNextQuestion}
                  className="btn-tactile flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--color-ink)] py-3.5 text-sm font-semibold text-white hover:bg-[var(--color-brass-dark)]"
                >
                  <span>
                    {feedback.nextQuestion ? "Следующий вопрос" : "Посмотреть итоги сессии"}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                  <kbd className="ml-1 hidden rounded bg-white/15 px-1.5 py-0.5 font-mono text-[10px] text-white/90 sm:inline">
                    Enter ↵
                  </kbd>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ============================================================================
  // MODE SELECTOR LOBBY (with 1-Click Quick Start)
  // ============================================================================
  const currentModeMeta = MODES.find((m) => m.id === selectedMode) ?? MODES[0];

  return (
    <>
      <PageHeader
        icon={Gamepad2}
        eyebrow="Игровая арена"
        title="Выберите, как играть"
        description="6 режимов — от быстрой викторины до исторических расследований. Ответы проверяются на сервере, каждая победа открывает карточку в коллекции."
      />
      <div className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:space-y-6 sm:px-6 sm:py-8">
      {/* Compact 1-click quick start with atmospheric engraving */}
      <div className="card-sheen relative overflow-hidden rounded-3xl bg-[#0c1726] p-5 text-white shadow-lg sm:p-6">
        <img
          src="/api/media/derived/webp/mystery_backgrounds/JQV-MYS-0001_tablet_768w.webp"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-30 mix-blend-luminosity"
        />
        <div className="pointer-events-none absolute inset-0 [background-image:radial-gradient(60%_120%_at_0%_0%,rgba(224,171,67,0.32),rgba(12,23,38,0.85)_65%)]" />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-300 ring-1 ring-amber-300/25">
              <Zap className="h-5 w-5" />
            </span>
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-amber-300">
                Быстрый старт
              </div>
              <h2 className="font-display text-lg font-bold leading-snug sm:text-xl">
                10 случайных загадок из всех эпох
              </h2>
            </div>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => startGame("classic", undefined, true)}
            className="btn-tactile inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[var(--color-brass)] px-6 py-3 text-sm font-semibold text-white shadow-[0_10px_30px_-8px_rgba(192,138,43,0.7)] hover:bg-[#d29a35] disabled:opacity-50"
          >
            Играть сразу
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex items-end justify-between">
        <h2 className="font-display text-xl font-bold text-[var(--color-ink)]">
          Или выберите режим
        </h2>
        <span className="text-xs text-[var(--color-ink-muted)]">6 режимов</span>
      </div>

      {/* 6 Illustrated Mode Cards with distinct accents */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {MODES.map((m) => {
          const Icon = m.icon;
          const active = selectedMode === m.id;
          const accent = MODE_ACCENT[m.id];
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setSelectedMode(m.id)}
              aria-pressed={active}
              className={`btn-tactile group relative flex flex-col justify-between overflow-hidden rounded-3xl border bg-white text-left transition-shadow ${
                active
                  ? "shadow-[var(--shadow-card-hover)]"
                  : "border-[var(--color-border-warm)] shadow-[var(--shadow-card)] hover:shadow-[var(--shadow-card-hover)]"
              }`}
              style={
                active
                  ? { borderColor: accent.color, boxShadow: `0 0 0 3px ${accent.tint}, var(--shadow-card-hover)` }
                  : undefined
              }
            >
              {/* Illustrated Mode Banner */}
              <div className="card-sheen relative h-28 w-full overflow-hidden bg-[#101e33]">
                <img
                  src={accent.img}
                  alt=""
                  loading="lazy"
                  className="img-zoom h-full w-full object-cover opacity-80"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0c1726]/85 via-[#0c1726]/30 to-transparent" />
                <div className="absolute inset-x-4 top-3 flex items-center justify-between gap-2">
                  <span
                    className="flex h-10 w-10 items-center justify-center rounded-2xl text-white shadow-md ring-1 ring-white/25 backdrop-blur-xs"
                    style={{ background: accent.color }}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="rounded-full bg-white/92 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--color-ink)] shadow-xs backdrop-blur-md">
                    {m.tag}
                  </span>
                </div>
              </div>

              <div className="flex flex-1 flex-col justify-between p-5 pt-4">
                <div>
                  <h3 className="font-display text-lg font-bold text-[var(--color-ink)] group-hover:text-[var(--color-brass-dark)]">
                    {m.title}
                  </h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--color-ink-muted)]">
                    {m.subtitle}
                  </p>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-[var(--color-border-warm)]/50 pt-3">
                  <span className="text-[11px] font-medium text-[var(--color-ink-muted)]">{m.rounds}</span>
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full border transition-colors ${
                      active ? "text-white" : "border-[var(--color-border-warm)] text-transparent"
                    }`}
                    style={active ? { background: accent.color, borderColor: accent.color } : undefined}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Sticky launch bar — primary CTA always in reach */}
      <div className="card-surface sticky bottom-[68px] z-20 rounded-3xl p-3.5 shadow-[0_-8px_32px_-12px_rgba(15,29,48,0.22)] sm:p-5 lg:bottom-4 lg:shadow-[0_-8px_40px_-12px_rgba(15,29,48,0.25)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span
              className="flex h-10 w-10 items-center justify-center rounded-xl text-white"
              style={{ background: MODE_ACCENT[selectedMode].color }}
            >
              <currentModeMeta.icon className="h-5 w-5" />
            </span>
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
                Выбран режим
              </div>
              <h3 className="font-display text-base font-bold text-[var(--color-ink)] sm:text-lg">
                {currentModeMeta.title}
              </h3>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {selectedMode !== "pilot_quest" && (
              <button
                type="button"
                onClick={() => setShowFilters((v) => !v)}
                className="btn-tactile inline-flex items-center gap-1.5 rounded-full border border-[var(--color-border-warm)] bg-white px-4 py-2.5 text-xs font-semibold text-[var(--color-ink)] hover:border-[var(--color-brass)]"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Настроить
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${
                    showFilters ? "rotate-180" : ""
                  }`}
                />
              </button>
            )}

            <button
              type="button"
              disabled={loading}
              onClick={() => startGame()}
              className="btn-tactile inline-flex items-center gap-2 rounded-full bg-[var(--color-ink)] px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[var(--color-brass-dark)] disabled:opacity-50"
            >
              <Gamepad2 className="h-4 w-4" />
              {loading ? "Готовим партию…" : "Начать игру"}
            </button>
          </div>
        </div>

        {selectedMode === "pilot_quest" && (
          <div className="mt-4 border-t border-[var(--color-border-warm)]/60 pt-4">
            <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
              Выберите конкретный сюжет или случайный марафон из 5 квестов
            </label>
            <select
              value={selectedQuestId}
              onChange={(e) => setSelectedQuestId(e.target.value)}
              className="mt-2 w-full rounded-2xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/50 px-3.5 py-2.5 text-sm text-[var(--color-ink)]"
            >
              <option value="random">Случайный марафон (5 из {pilotQuests.length} квестов)</option>
              {pilotQuests.map((q) => (
                <option key={q.questId} value={q.questId}>
                  Квест {q.questNumber}. {q.title} (уровень {q.difficulty}/5)
                </option>
              ))}
            </select>
          </div>
        )}

        {selectedMode !== "pilot_quest" && showFilters && (
          <div className="animate-enter mt-4 grid gap-3 border-t border-[var(--color-border-warm)]/60 pt-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-muted)]">
                Историческая эпоха
              </label>
              <select
                value={era}
                onChange={(e) => setEra(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/50 px-3 py-2 text-sm"
              >
                <option value="all">Все эпохи</option>
                {eras.map((e) => (
                  <option key={e} value={e}>
                    {e}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-muted)]">
                Область вклада
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/50 px-3 py-2 text-sm"
              >
                <option value="all">Все категории</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-muted)]">
                Уровень сложности
              </label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/50 px-3 py-2 text-sm"
              >
                <option value="all">Любая (1–5)</option>
                {[1, 2, 3, 4, 5].map((lvl) => (
                  <option key={lvl} value={lvl}>
                    Уровень {lvl}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800">
            {error}
          </div>
        )}
      </div>
    </div>
    </>
  );
}
