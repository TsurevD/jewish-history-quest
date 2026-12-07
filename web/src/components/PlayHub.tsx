"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Compass,
  Gamepad2,
  HelpCircle,
  Lightbulb,
  MapPin,
  RotateCcw,
  Search,
  Sparkles,
  Users,
  XCircle,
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

const MODES: Array<{
  id: GameMode;
  title: string;
  subtitle: string;
  rounds: string;
  icon: typeof Gamepad2;
}> = [
  {
    id: "classic",
    title: "Классическая викторина",
    subtitle: "300 авторских загадок с 4 вариантами ответа, фильтрами по эпохам и категориям.",
    rounds: "10 вопросов",
    icon: Gamepad2,
  },
  {
    id: "detective",
    title: "Исторический детектив",
    subtitle: "3 ступенчатые улики от сложной к очевидной. Меньше подсказок — выше награда (100/70/40).",
    rounds: "5 дел",
    icon: Search,
  },
  {
    id: "pilot_quest",
    title: "20 сюжетных квестов",
    subtitle: "Полноценные исторические мини-истории с контекстом, 3 подсказками и подтверждением K1–K5.",
    rounds: "1 или 5 квестов",
    icon: BookOpen,
  },
  {
    id: "timeline",
    title: "Машина времени",
    subtitle: "Выстройте 4 исторических личностей в точном хронологическом порядке от древности к XXI веку.",
    rounds: "5 раундов",
    icon: Clock,
  },
  {
    id: "who_among_them",
    title: "Кто из них?",
    subtitle: "Сопоставьте выдающийся исторический факт с правильной личностью среди 4 кандидатов.",
    rounds: "8 раундов",
    icon: Users,
  },
  {
    id: "geo",
    title: "География открытий",
    subtitle: "Определите исторический регион и страну происхождения выдающихся учёных и деятелей.",
    rounds: "8 раундов",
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

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<SessionState | null>(null);
  const [question, setQuestion] = useState<ClientQuestion | null>(null);
  const [feedback, setFeedback] = useState<AnswerFeedback | null>(null);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [revealedHints, setRevealedHints] = useState(0);
  const [timelineOrder, setTimelineOrder] = useState<
    Array<{ personId: string; fullName: string; profession: string }>
  >([]);
  const [unlockedCards, setUnlockedCards] = useState<
    Array<{ personId: string; personName: string; rarity: string }>
  >([]);
  const [questionStartTs, setQuestionStartTs] = useState<number>(Date.now());

  const startGame = async (overrideMode?: GameMode, overrideQuestId?: string) => {
    const modeToRun = overrideMode ?? selectedMode;
    setLoading(true);
    setError(null);
    setFeedback(null);
    setSelectedOption(null);
    setUnlockedCards([]);

    try {
      const payload: Record<string, unknown> = { mode: modeToRun };
      if (modeToRun !== "pilot_quest") {
        if (era !== "all") payload.era = era;
        if (category !== "all") payload.category = category;
        if (difficulty !== "all") payload.difficulty = Number(difficulty);
      } else {
        const qid = overrideQuestId ?? selectedQuestId;
        if (qid !== "random") payload.questId = qid;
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
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка запуска");
    } finally {
      setLoading(false);
    }
  };

  const submitChoice = async (optionIndex: number) => {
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

      setSession(data.session);
      setFeedback(data);
      if (data.unlockedCard?.isNew) {
        setUnlockedCards((prev) => [...prev, data.unlockedCard]);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка отправки ответа");
    } finally {
      setLoading(false);
    }
  };

  const submitTimeline = async () => {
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

      setSession(data.session);
      setFeedback(data);
      if (data.unlockedCard?.isNew) {
        setUnlockedCards((prev) => [...prev, data.unlockedCard]);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка отправки");
    } finally {
      setLoading(false);
    }
  };

  const goNextQuestion = () => {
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
  };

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
      <div className="mx-auto max-w-3xl rounded-3xl border border-[var(--color-border-warm)] bg-white p-6 shadow-md sm:p-10">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--color-brass-soft)] text-[var(--color-brass-dark)]">
            <Award className="h-9 w-9" />
          </div>
          <h2 className="mt-4 font-display text-3xl font-bold text-[var(--color-ink)]">
            Игровая сессия завершена!
          </h2>
          <p className="mt-1 text-sm text-[var(--color-ink-muted)]">
            Все результаты проверены сервером и сохранены в вашем профиле прогресса.
          </p>

          <div className="mt-6 grid w-full grid-cols-3 gap-3">
            <div className="rounded-2xl bg-[var(--color-parchment)] p-4">
              <div className="font-display text-3xl font-bold text-[var(--color-brass-dark)]">
                {session.score}
              </div>
              <div className="text-xs text-[var(--color-ink-muted)]">
                из {session.maxScore} баллов
              </div>
            </div>
            <div className="rounded-2xl bg-[var(--color-parchment)] p-4">
              <div className="font-display text-3xl font-bold text-[var(--color-ink)]">
                {session.correctCount}/{session.totalQuestions}
              </div>
              <div className="text-xs text-[var(--color-ink-muted)]">точных ответов</div>
            </div>
            <div className="rounded-2xl bg-[var(--color-parchment)] p-4">
              <div className="font-display text-3xl font-bold text-emerald-700">
                {accuracy}%
              </div>
              <div className="text-xs text-[var(--color-ink-muted)]">точность</div>
            </div>
          </div>

          {unlockedCards.length > 0 && (
            <div className="mt-6 w-full rounded-2xl border border-amber-300 bg-amber-50/70 p-4 text-left">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-900">
                <Sparkles className="h-4 w-4" />
                Новые карточки открыты в коллекции ({unlockedCards.length})
              </div>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {unlockedCards.map((c) => (
                  <Link
                    key={c.personId}
                    href={`/personalities/${c.personId}`}
                    className="rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-[var(--color-ink)] hover:border-amber-500"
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
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--color-ink)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-brass-dark)]"
            >
              <RotateCcw className="h-4 w-4" />
              Сыграть ещё раз
            </button>
            <button
              type="button"
              onClick={exitToLobby}
              className="rounded-xl border border-[var(--color-border-warm)] bg-white px-5 py-2.5 text-sm font-semibold text-[var(--color-ink)] hover:border-[var(--color-brass)]"
            >
              Выбрать другой режим
            </button>
            <Link
              href="/collection"
              className="inline-flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-5 py-2.5 text-sm font-semibold text-amber-900 hover:bg-amber-100"
            >
              <Sparkles className="h-4 w-4" />
              Перейти в коллекцию
            </Link>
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
      <div className="mx-auto max-w-3xl space-y-5">
        {/* Session Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--color-border-warm)] bg-white px-4 py-3 shadow-sm">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={exitToLobby}
              className="text-xs font-semibold text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
            >
              ← К режимам
            </button>
            <span className="text-xs text-[var(--color-border-warm)]">|</span>
            <span className="text-sm font-semibold text-[var(--color-ink)]">
              Вопрос {question.index + 1} из {session.totalQuestions}
            </span>
          </div>
          <div className="flex items-center gap-4 text-sm">
            <span className="font-semibold text-[var(--color-brass-dark)]">
              Счёт: {session.score}
            </span>
            <span className="rounded-full bg-[var(--color-parchment)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-ink-muted)]">
              На кону: {potentialPoints} б.
            </span>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--color-parchment-deep)]">
          <div
            className="h-full rounded-full bg-[var(--color-brass)] transition-all duration-300"
            style={{
              width: `${((question.index + (feedback ? 1 : 0)) / session.totalQuestions) * 100}%`,
            }}
          />
        </div>

        {/* Question Card */}
        <div className="rounded-3xl border border-[var(--color-border-warm)] bg-white p-6 shadow-sm sm:p-8">
          {question.metaLabel && (
            <div className="mb-3 inline-flex rounded-full bg-[var(--color-parchment)] px-3 py-1 text-xs font-semibold text-[var(--color-ink-muted)]">
              {question.metaLabel}
            </div>
          )}

          {question.intro && (
            <p className="mb-3 text-sm leading-relaxed text-[var(--color-ink-muted)]">
              {question.intro}
            </p>
          )}

          {question.situation && (
            <div className="mb-4 rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/60 p-4 text-sm leading-relaxed text-[var(--color-ink)]">
              <div className="mb-1 text-xs font-semibold uppercase tracking-wider text-[var(--color-brass-dark)]">
                Исторический контекст
              </div>
              {question.situation}
            </div>
          )}

          <h2 className="font-display text-xl font-bold leading-snug text-[var(--color-ink)] sm:text-2xl">
            {question.prompt}
          </h2>

          {/* Clues / Hints Area for Detective & Pilot Quests */}
          {question.clues && question.clues.length > 0 && (
            <div className="mt-5 space-y-2.5">
              {question.clues.slice(0, visibleCluesCount).map((clue, i) => (
                <div
                  key={i}
                  className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-sm leading-relaxed text-amber-950"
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
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3.5 py-2 text-xs font-semibold text-amber-900 transition hover:bg-amber-50"
                >
                  <HelpCircle className="h-4 w-4" />
                  Открыть следующую подсказку ({revealedHints + 1}/{maxExtraHints})
                </button>
              )}
            </div>
          )}

          {/* Multiple Choice Options */}
          {question.kind !== "timeline" && question.options && (
            <div className="mt-6 grid gap-3">
              {question.options.map((opt, idx) => {
                const letter = ["A", "B", "C", "D"][idx];
                let btnStyle =
                  "border-[var(--color-border-warm)] bg-white hover:border-[var(--color-brass)] hover:bg-[var(--color-brass-soft)]/40 text-[var(--color-ink)]";

                if (feedback) {
                  if (idx === feedback.correctOptionIndex) {
                    btnStyle = "border-emerald-500 bg-emerald-50 text-emerald-950 font-semibold";
                  } else if (idx === selectedOption && !feedback.isCorrect) {
                    btnStyle = "border-rose-400 bg-rose-50 text-rose-950";
                  } else {
                    btnStyle = "border-[var(--color-border-warm)] bg-slate-50 text-slate-400";
                  }
                }

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={Boolean(feedback) || loading}
                    onClick={() => submitChoice(idx)}
                    className={`flex items-start gap-3 rounded-2xl border p-4 text-left text-sm transition sm:text-base ${btnStyle}`}
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--color-parchment)] font-mono text-xs font-bold text-[var(--color-ink)]">
                      {letter}
                    </span>
                    <span className="pt-0.5 leading-snug">{opt}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Timeline Reordering UI */}
          {question.kind === "timeline" && (
            <div className="mt-6 space-y-3">
              <div className="text-xs font-medium text-[var(--color-ink-muted)]">
                От самой ранней эпохи (сверху) → к самой поздней (снизу):
              </div>
              {timelineOrder.map((item, idx) => (
                <div
                  key={item.personId}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/40 px-4 py-3"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--color-ink)] text-xs font-bold text-white">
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
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveTimelineItem(idx, -1)}
                        className="rounded-lg border border-[var(--color-border-warm)] bg-white p-1.5 text-[var(--color-ink)] disabled:opacity-30"
                        aria-label="Переместить выше"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === timelineOrder.length - 1}
                        onClick={() => moveTimelineItem(idx, 1)}
                        className="rounded-lg border border-[var(--color-border-warm)] bg-white p-1.5 text-[var(--color-ink)] disabled:opacity-30"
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
                  className="mt-2 w-full rounded-xl bg-[var(--color-ink)] py-3 text-sm font-semibold text-white hover:bg-[var(--color-brass-dark)]"
                >
                  Проверить хронологию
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
              className={`mt-6 rounded-2xl border p-5 ${
                feedback.isCorrect
                  ? "border-emerald-300 bg-emerald-50/70"
                  : "border-rose-300 bg-rose-50/60"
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
                    Открыть досье ({feedback.personId}) →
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
                <div className="mt-3 rounded-xl bg-white/80 p-3 text-xs leading-relaxed text-[var(--color-ink-muted)]">
                  <span className="inline-flex items-center gap-1 font-semibold text-[var(--color-ink)]">
                    <Lightbulb className="h-3.5 w-3.5 text-amber-600" /> Факт:
                  </span>{" "}
                  {feedback.littleKnownFact}
                </div>
              )}

              {feedback.originConfirmation && (
                <div className="mt-2 rounded-xl bg-white/80 p-3 text-xs leading-relaxed text-emerald-950">
                  <strong>Подтверждение происхождения:</strong> {feedback.originConfirmation}
                </div>
              )}

              {feedback.unlockedCard?.isNew && (
                <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-950">
                  <Sparkles className="h-3.5 w-3.5" />
                  Открыта новая карточка: {feedback.unlockedCard.personName} (
                  {feedback.unlockedCard.rarity})!
                </div>
              )}

              <div className="mt-4">
                <button
                  type="button"
                  onClick={goNextQuestion}
                  className="w-full rounded-xl bg-[var(--color-ink)] py-3 text-sm font-semibold text-white transition hover:bg-[var(--color-brass-dark)]"
                >
                  {feedback.nextQuestion ? "Следующий вопрос →" : "Посмотреть итоги сессии"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ============================================================================
  // MODE SELECTOR LOBBY
  // ============================================================================
  return (
    <div className="space-y-8">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {MODES.map((m) => {
          const Icon = m.icon;
          const active = selectedMode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setSelectedMode(m.id)}
              className={`flex flex-col justify-between rounded-2xl border p-5 text-left transition ${
                active
                  ? "border-[var(--color-brass)] bg-[var(--color-brass-soft)]/60 ring-2 ring-[var(--color-brass)]/30"
                  : "border-[var(--color-border-warm)] bg-white hover:border-[var(--color-brass)]"
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <span
                    className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                      active
                        ? "bg-[var(--color-ink)] text-amber-200"
                        : "bg-[var(--color-parchment)] text-[var(--color-ink)]"
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-[var(--color-ink-muted)]">
                    {m.rounds}
                  </span>
                </div>
                <h2 className="mt-3 font-display text-lg font-bold text-[var(--color-ink)]">
                  {m.title}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[var(--color-ink-muted)]">
                  {m.subtitle}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Mode Settings & Start CTA */}
      <div className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-6 shadow-sm">
        <div className="flex items-center gap-2">
          <Compass className="h-5 w-5 text-[var(--color-brass-dark)]" />
          <h3 className="font-display text-xl font-bold text-[var(--color-ink)]">
            Настройки партии: {MODES.find((m) => m.id === selectedMode)?.title}
          </h3>
        </div>

        {selectedMode === "pilot_quest" ? (
          <div className="mt-4">
            <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
              Выберите сюжетный квест или случайный марафон из 5 квестов
            </label>
            <select
              value={selectedQuestId}
              onChange={(e) => setSelectedQuestId(e.target.value)}
              className="mt-2 w-full rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/50 px-3.5 py-2.5 text-sm text-[var(--color-ink)]"
            >
              <option value="random">Случайный марафон (5 из {pilotQuests.length} квестов)</option>
              {pilotQuests.map((q) => (
                <option key={q.questId} value={q.questId}>
                  Квест {q.questNumber}. {q.title} (сложность {q.difficulty}/5)
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-muted)]">
                Эпоха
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
                Сложность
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

        <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
          <p className="text-xs text-[var(--color-ink-muted)]">
            За каждый верный ответ вы получаете очки и открываете коллекционную карточку
            соответствующей исторической личности.
          </p>
          <button
            type="button"
            disabled={loading}
            onClick={() => startGame()}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--color-ink)] px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[var(--color-brass-dark)] disabled:opacity-50"
          >
            <Gamepad2 className="h-4 w-4" />
            {loading ? "Готовим партию..." : "Запустить игру"}
          </button>
        </div>
      </div>
    </div>
  );
}
