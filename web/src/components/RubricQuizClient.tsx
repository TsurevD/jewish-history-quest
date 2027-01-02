"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { gaEvent } from "@/lib/gtag";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Play,
  RotateCcw,
  Shuffle,
  Sparkles,
  Trophy,
  XCircle,
} from "lucide-react";
import type {
  RubricQuizPack,
  RubricQuizQuestion,
  RubricReferenceCard,
} from "@/lib/rubrics-types";
import { useRubricProgress } from "@/lib/use-rubric-progress";
import { GameRulesNote } from "@/components/GameRulesNote";
import { ResultsActions } from "@/components/ResultsActions";

interface Props {
  rubricSlug?: string;
  rubricTitle: string;
  referenceLabel: string;
  packs: RubricQuizPack[];
  cards: RubricReferenceCard[];
}

interface ShuffledQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  difficulty: RubricQuizQuestion["difficulty"];
  explanation: string;
  imageSrc?: string;
  imageAlt?: string;
}

const LETTERS = ["A", "B", "C", "D"];

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function prepareQuestions(questions: RubricQuizQuestion[]): ShuffledQuestion[] {
  return questions.map((q) => {
    const indexed = q.options.map((text, idx) => ({
      text,
      isCorrect: idx === q.correctIndex,
    }));
    const shuffled = shuffleArray(indexed);
    return {
      id: q.id,
      prompt: q.prompt,
      options: shuffled.map((x) => x.text),
      correctIndex: shuffled.findIndex((x) => x.isCorrect),
      difficulty: q.difficulty,
      explanation: q.explanation,
      imageSrc: q.imageSrc,
      imageAlt: q.imageAlt,
    };
  });
}

export function RubricQuizClient({
  rubricSlug = "rubric",
  rubricTitle,
  referenceLabel,
  packs,
  cards,
}: Props) {
  const { progress, recordAnswer } = useRubricProgress();
  const isSinglePack = packs.length === 1;
  const quizTopRef = useRef<HTMLDivElement | null>(null);
  const [view, setView] = useState<"quizzes" | "reference">("quizzes");
  const [activeTag, setActiveTag] = useState<string>("Все");

  const [activePackTitle, setActivePackTitle] = useState<string | null>(null);
  const [activeQuestions, setActiveQuestions] = useState<ShuffledQuestion[]>([]);
  const [timerSeconds, setTimerSeconds] = useState(30);
  const [questionIdx, setQuestionIdx] = useState(0);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);
  const [timerEnabled, setTimerEnabled] = useState(false);
  const [timeLeft, setTimeLeft] = useState(30);

  const tags = useMemo(() => {
    const unique = Array.from(new Set(cards.map((c) => c.tag)));
    return ["Все", ...unique];
  }, [cards]);

  const filteredCards = useMemo(
    () => (activeTag === "Все" ? cards : cards.filter((c) => c.tag === activeTag)),
    [cards, activeTag]
  );

  const question = activeQuestions[questionIdx] ?? null;
  const answered = selectedIdx !== null || (timerEnabled && timeLeft === 0);

  useEffect(() => {
    if (!activePackTitle || finished || !timerEnabled || answered) return;
    const id = setInterval(() => {
      setTimeLeft((t) => (t <= 1 ? 0 : t - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [activePackTitle, finished, timerEnabled, answered]);

  const startPack = (pack: RubricQuizPack, includeAnswered = false) => {
    const unseen = pack.questions.filter((q) => !progress.answeredIds.has(q.id));
    const list = !includeAnswered && unseen.length > 0 ? unseen : pack.questions;
    gaEvent("game_started", {
      game_mode: "rubric_quiz",
      rubric: rubricTitle,
      pack_id: pack.title,
      planned_questions: list.length,
    });
    setActivePackTitle(pack.title);
    setActiveQuestions(prepareQuestions(list));
    setTimerSeconds(pack.timerSeconds);
    setQuestionIdx(0);
    setSelectedIdx(null);
    setScore(0);
    setFinished(false);
    setTimeLeft(pack.timerSeconds);
    requestAnimationFrame(() => {
      quizTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  const startRandomBlitz = () => {
    const all = packs.flatMap((p) => p.questions);
    const unseen = all.filter((q) => !progress.answeredIds.has(q.id));
    const source = unseen.length > 0 ? unseen : all;
    const picked = shuffleArray(source).slice(0, Math.min(10, source.length));
    gaEvent("game_started", {
      game_mode: "rubric_quiz",
      rubric: rubricTitle,
      pack_id: `${rubricTitle}: случайный блиц`,
      planned_questions: picked.length,
    });
    setActivePackTitle(`${rubricTitle}: случайный блиц`);
    setActiveQuestions(prepareQuestions(picked));
    setTimerSeconds(30);
    setQuestionIdx(0);
    setSelectedIdx(null);
    setScore(0);
    setFinished(false);
    setTimeLeft(30);
    requestAnimationFrame(() => {
      quizTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  const handleSelect = (idx: number) => {
    if (answered || !question) return;
    const ok = idx === question.correctIndex;
    setSelectedIdx(idx);
    gaEvent("question_answered", {
      game_mode: "rubric_quiz",
      rubric: rubricTitle,
      pack_id: activePackTitle,
      question_position: questionIdx + 1,
      is_correct: ok,
      answer_result: ok ? "correct" : "wrong",
    });
    if (ok) {
      setScore((s) => s + 1);
    }
    recordAnswer(rubricSlug, question.id, ok, { selectedIndex: idx });
  };

  const handleNext = () => {
    if (selectedIdx === null && question) {
      gaEvent("question_answered", {
        game_mode: "rubric_quiz",
        rubric: rubricTitle,
        pack_id: activePackTitle,
        question_position: questionIdx + 1,
        is_correct: false,
        answer_result: "timeout",
      });
    }
    if (questionIdx + 1 >= activeQuestions.length) {
      gaEvent("game_completed", {
        game_mode: "rubric_quiz",
        rubric: rubricTitle,
        pack_id: activePackTitle,
        score,
        correct_answers: score,
        planned_questions: activeQuestions.length,
      });
      setFinished(true);
    } else {
      setQuestionIdx((i) => i + 1);
      setSelectedIdx(null);
      setTimeLeft(timerSeconds);
    }
  };

  // Active Quiz Results Screen
  if (activePackTitle && finished) {
    const total = activeQuestions.length;
    const pct = total > 0 ? Math.round((score / total) * 100) : 0;
    const rank =
      pct >= 88
        ? "Знаток высшей лиги"
        : pct >= 63
          ? "Уверенный исследователь"
          : pct >= 38
            ? "Любознательный участник"
            : "Первые шаги в теме";

    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)] p-6 text-center shadow-[var(--shadow-card)] sm:p-10">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--color-brass)] text-white shadow-sm">
          <Trophy className="h-7 w-7" />
        </div>
        <div className="mt-4 text-xs font-semibold uppercase tracking-widest text-[var(--color-brass-dark)]">
          {activePackTitle} · Завершено
        </div>
        <h2 className="mt-2 font-display text-3xl font-bold text-[var(--color-ink)]">
          {score} из {total} ({pct}%)
        </h2>
        <p className="mt-2 text-base font-medium text-[var(--color-ink-muted)]">
          Ваш результат: <strong className="text-[var(--color-ink)]">{rank}</strong>
        </p>

        <div className="mt-8 flex flex-wrap justify-center gap-3">
          {isSinglePack && packs[0] ? (
            <button
              type="button"
              onClick={() => startPack(packs[0], true)}
              className="btn-tactile inline-flex items-center gap-2 rounded-xl bg-[var(--color-ink)] px-5 py-3 text-sm font-semibold text-white hover:bg-[var(--color-brass-dark)]"
            >
              <RotateCcw className="h-4 w-4" />
              Пройти квиз ещё раз
            </button>
          ) : (
            <button
              type="button"
              onClick={startRandomBlitz}
              className="btn-tactile inline-flex items-center gap-2 rounded-xl bg-[var(--color-ink)] px-5 py-3 text-sm font-semibold text-white hover:bg-[var(--color-brass-dark)]"
            >
              <RotateCcw className="h-4 w-4" />
              Ещё один блиц
            </button>
          )}
          <button
            type="button"
            onClick={() => setActivePackTitle(null)}
            className="btn-tactile inline-flex items-center gap-2 rounded-xl border border-[var(--color-border-warm)] bg-white px-5 py-3 text-sm font-semibold text-[var(--color-ink)] hover:bg-[var(--color-brass-soft)]"
          >
            {isSinglePack ? "К квизу и справочнику" : "К раундам и справочнику"}
          </button>
        </div>
        <ResultsActions scoreLabel={`${score} из ${total}`} detail={activePackTitle} />
      </div>
    );
  }

  // Active Quiz Question Screen
  if (activePackTitle && question) {
    return (
      <div ref={quizTopRef} className="mx-auto max-w-3xl scroll-mt-20 space-y-6">
        {questionIdx === 0 && !answered && <GameRulesNote mode={rubricSlug === "parasha" ? "parasha" : "rubric"} />}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setActivePackTitle(null)}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
          >
            <ArrowLeft className="h-4 w-4" />
            Назад к рубрике
          </button>

          <div className="flex items-center gap-3 text-xs font-semibold">
            <span className="rounded-full bg-[var(--color-brass-soft)] px-3 py-1 text-[var(--color-brass-dark)]">
              Вопрос {questionIdx + 1} / {activeQuestions.length}
            </span>
            <span className="rounded-full bg-white px-3 py-1 text-[var(--color-ink)] ring-1 ring-[var(--color-border-warm)]">
              Счёт: {score}
            </span>
            {timerEnabled && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-mono ${
                  timeLeft <= 7 && !answered
                    ? "bg-red-100 text-red-700"
                    : "bg-white text-[var(--color-ink-muted)] ring-1 ring-[var(--color-border-warm)]"
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                {timeLeft}с
              </span>
            )}
          </div>
        </div>

        <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--color-border-warm)]/60">
          <div
            className="h-full rounded-full bg-[var(--color-brass)] transition-all"
            style={{
              width: `${((questionIdx + (answered ? 1 : 0)) / activeQuestions.length) * 100}%`,
            }}
          />
        </div>

        <div className="rounded-2xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)] p-5 shadow-[var(--shadow-card)] sm:p-8">
          <div className="flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--color-brass-dark)]">
            <span>{activePackTitle}</span>
            <span>Сложность: {question.difficulty}</span>
          </div>

          {question.imageSrc && (
            <div className="mt-4 overflow-hidden rounded-2xl border border-[var(--color-border-warm)] bg-[#141b29] shadow-sm">
              <img
                src={question.imageSrc}
                alt={question.imageAlt ?? "Иллюстрация к вопросу"}
                className="mx-auto max-h-[340px] w-full object-cover"
              />
            </div>
          )}

          <h2 className="mt-4 font-display text-xl font-bold leading-snug text-[var(--color-ink)] sm:text-2xl">
            {question.prompt}
          </h2>

          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            {question.options.map((opt, idx) => {
              const isCorrect = idx === question.correctIndex;
              const isSelected = idx === selectedIdx;

              let cls =
                "border-[var(--color-border-warm)] bg-white/85 text-[var(--color-ink)] hover:border-[var(--color-brass)] hover:bg-[var(--color-brass-soft)]/40";
              if (answered) {
                if (isCorrect) {
                  cls = "border-emerald-500 bg-emerald-50 text-emerald-950";
                } else if (isSelected) {
                  cls = "border-red-400 bg-red-50 text-red-950";
                } else {
                  cls = "border-[var(--color-border-warm)] bg-white/50 text-[var(--color-ink-muted)] opacity-70";
                }
              }

              return (
                <button
                  key={`${question.id}-${idx}`}
                  type="button"
                  disabled={answered}
                  onClick={() => handleSelect(idx)}
                  className={`flex items-start gap-3 rounded-xl border p-4 text-left text-[15px] font-medium transition-all ${cls}`}
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[var(--color-parchment)] font-mono text-xs font-bold text-[var(--color-ink)] ring-1 ring-[var(--color-border-warm)]">
                    {LETTERS[idx]}
                  </span>
                  <span className="flex-1 leading-[1.45]">{opt}</span>
                  {answered && isCorrect && <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />}
                  {answered && isSelected && !isCorrect && <XCircle className="h-5 w-5 shrink-0 text-red-500" />}
                </button>
              );
            })}
          </div>

          {answered && (
            <div className="mt-6 rounded-xl border border-[var(--color-border-warm)] bg-white/90 p-4 sm:p-5">
              <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-brass-dark)]">
                {selectedIdx === question.correctIndex
                  ? "Верно!"
                  : selectedIdx === null
                    ? "Время вышло"
                    : "Историческая справка"}
              </div>
              <p className="mt-1.5 max-w-[65ch] text-[15px] leading-[1.6] text-[var(--color-ink)]/90">
                {question.explanation}
              </p>
              <div className="mt-4 flex justify-end">
                <button
                  type="button"
                  onClick={handleNext}
                  className="btn-tactile inline-flex items-center gap-2 rounded-xl bg-[var(--color-ink)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-brass-dark)]"
                >
                  {questionIdx + 1 >= activeQuestions.length ? "Показать результат" : "Следующий вопрос"}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Lobby: Switch between Quiz Packs & Reference Cards
  return (
    <div className="space-y-6">
      {/* Player Rating & Zero-Repeat Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--color-border-warm)] bg-white/90 px-4 py-3 text-xs shadow-2xs sm:px-5">
        {progress.isAuthenticated ? (
          <>
            <div className="flex flex-wrap items-center gap-2 text-[var(--color-ink)]">
              <Trophy className="h-4 w-4 text-[var(--color-brass-dark)]" />
              <span>
                <strong>{progress.displayName}</strong> · Отгадано всего:{" "}
                <strong className="text-emerald-700">{progress.totalCorrect}</strong>
                {progress.rank ? (
                  <>
                    {" "}
                    · Место в рейтинге:{" "}
                    <strong className="text-[var(--color-brass-dark)]">#{progress.rank}</strong>
                  </>
                ) : null}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-[var(--color-ink-muted)]">Пройденные вопросы не повторяются</span>
              <Link href="/leaderboard" className="font-semibold text-[var(--color-brass-dark)] hover:underline">
                Рейтинг →
              </Link>
            </div>
          </>
        ) : (
          <>
            <div className="text-[var(--color-ink-muted)]">
              <strong className="text-[var(--color-ink)]">Вопросы не повторяются.</strong>{" "}
              Хотите участвовать в общем рейтинге по отгаданным вопросам?
            </div>
            <Link
              href="/profile"
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-ink)] px-3.5 py-1.5 font-semibold text-white hover:bg-[var(--color-brass-dark)]"
            >
              Войти через Google / Кабинет →
            </Link>
          </>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)] p-4 sm:px-6">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setView("quizzes")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
              view === "quizzes"
                ? "bg-[var(--color-ink)] text-white"
                : "border border-[var(--color-border-warm)] bg-white text-[var(--color-ink-muted)] hover:bg-[var(--color-brass-soft)]"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            {isSinglePack ? "Квиз" : `Квиз-раунды (${packs.length})`}
          </button>
          <button
            type="button"
            onClick={() => setView("reference")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
              view === "reference"
                ? "bg-[var(--color-ink)] text-white"
                : "border border-[var(--color-border-warm)] bg-white text-[var(--color-ink-muted)] hover:bg-[var(--color-brass-soft)]"
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            {referenceLabel} ({cards.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!isSinglePack && (
            <button
              type="button"
              onClick={startRandomBlitz}
              className="btn-tactile inline-flex items-center gap-2 rounded-xl bg-[var(--color-brass)] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[var(--color-brass-dark)]"
            >
              <Shuffle className="h-3.5 w-3.5" />
              Случайный блиц (10 вопросов)
            </button>
          )}
          <button
            type="button"
            onClick={() => setTimerEnabled((v) => !v)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              timerEnabled
                ? "bg-[var(--color-ink)] text-white"
                : "border border-[var(--color-border-warm)] bg-white text-[var(--color-ink-muted)]"
            }`}
          >
            {timerEnabled ? "Таймер: ВКЛ" : "Таймер: ВЫКЛ"}
          </button>
        </div>
      </div>

      {view === "quizzes" ? (
        <div className={isSinglePack ? "mx-auto max-w-2xl" : "grid gap-5 md:grid-cols-3"}>
          {packs.map((pack, idx) => {
            const unseenCount = pack.questions.filter((q) => !progress.answeredIds.has(q.id)).length;
            const allDone = unseenCount === 0;
            return (
              <div
                key={pack.id}
                className="flex flex-col justify-between rounded-2xl border border-[var(--color-border-warm)] bg-white/85 p-6 shadow-[var(--shadow-card)] transition-transform hover:-translate-y-0.5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-brass-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--color-brass-dark)]">
                      <Sparkles className="h-3.5 w-3.5" />
                      {pack.badge}
                    </span>
                    <span className="font-mono text-xs text-[var(--color-ink-muted)]">
                      {allDone
                        ? "Пройдено ✓"
                        : unseenCount < pack.questions.length
                          ? `Новых: ${unseenCount}/${pack.questions.length}`
                          : isSinglePack
                            ? `${pack.questions.length} вопросов`
                            : `Раунд ${idx + 1}`}
                    </span>
                  </div>
                  <h2 className="mt-4 font-display text-xl font-bold text-[var(--color-ink)]">
                    {pack.title}
                  </h2>
                  <p className="mt-1 text-xs font-semibold text-[var(--color-brass-dark)]">
                    {pack.subtitle}
                  </p>
                  <p className="mt-3 text-sm leading-relaxed text-[var(--color-ink-muted)]">
                    {pack.description}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => startPack(pack, allDone)}
                  className="btn-tactile mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--color-ink)] px-4 py-3 text-sm font-semibold text-white hover:bg-[var(--color-brass-dark)]"
                >
                  <Play className="h-4 w-4" />
                  {allDone
                    ? "Пройти заново (тренировка)"
                    : unseenCount < pack.questions.length
                      ? `Продолжить (${unseenCount} новых)`
                      : isSinglePack
                        ? "Начать квиз"
                        : "Начать раунд"}
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2">
            {tags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setActiveTag(tag)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  activeTag === tag
                    ? "bg-[var(--color-ink)] text-white"
                    : "border border-[var(--color-border-warm)] bg-white/80 text-[var(--color-ink-muted)] hover:bg-[var(--color-brass-soft)]"
                }`}
              >
                {tag}
              </button>
            ))}
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {filteredCards.map((card) => (
              <article
                key={card.id}
                className="rounded-2xl border border-[var(--color-border-warm)] bg-white/85 p-5 shadow-[var(--shadow-card)]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-lg font-bold text-[var(--color-ink)]">
                      {card.title}
                    </h3>
                    <p className="mt-0.5 text-xs font-semibold text-[var(--color-brass-dark)]">
                      {card.subtitle}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-[var(--color-brass-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--color-brass-dark)]">
                    {card.tag}
                  </span>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-[var(--color-ink-muted)]">
                  {card.summary}
                </p>
                <div className="mt-3.5 rounded-xl border border-[var(--color-border-warm)]/70 bg-[var(--color-parchment)]/80 px-3.5 py-2.5 text-xs leading-relaxed text-[var(--color-ink)]">
                  <strong className="text-[var(--color-brass-dark)]">Факт:</strong> {card.fact}
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      <div className="flex justify-center pt-2">
        <Link
          href="/rubrics"
          className="inline-flex items-center gap-2 rounded-full border border-[var(--color-border-warm)] bg-white/80 px-5 py-2.5 text-sm font-semibold text-[var(--color-ink)] hover:bg-[var(--color-brass-soft)]"
        >
          <ArrowLeft className="h-4 w-4 text-[var(--color-brass-dark)]" />
          Все спецрубрики и игры
        </Link>
      </div>
    </div>
  );
}
