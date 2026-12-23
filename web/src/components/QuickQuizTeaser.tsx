"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Gamepad2,
  RefreshCw,
  Sparkles,
  XCircle,
  Zap,
} from "lucide-react";
import {
  playCardUnlockSound,
  playCorrectSound,
  playWrongSound,
} from "@/lib/sound-effects";
import { gaEvent } from "@/lib/gtag";

interface MiniQuestion {
  index: number;
  questionId: string;
  prompt: string;
  options?: string[];
  metaLabel?: string;
}

interface MiniFeedback {
  isCorrect: boolean;
  pointsAwarded: number;
  correctOptionIndex?: number;
  correctAnswer: string;
  explanation: string;
  personId: string | null;
  unlockedCard: {
    personId: string;
    personName: string;
    rarity: string;
    isNew: boolean;
  } | null;
}

export function QuickQuizTeaser() {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [question, setQuestion] = useState<MiniQuestion | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<MiniFeedback | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const startedRef = useRef(false);

  const loadTeaser = useCallback(async () => {
    setLoading(true);
    setFeedback(null);
    setSelected(null);
    try {
      const res = await fetch("/api/game/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "classic", count: 1 }),
      });
      if (res.ok) {
        const data = await res.json();
        setSessionId(data.sessionId);
        setQuestion(data.currentQuestion);
      }
    } catch {
      // silent fallback
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const node = rootRef.current;
    if (!node) return;
    const start = () => {
      if (startedRef.current) return;
      startedRef.current = true;
      void loadTeaser();
    };
    if (typeof IntersectionObserver === "undefined") {
      start();
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          start();
          observer.disconnect();
        }
      },
      { rootMargin: "160px" }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [loadTeaser]);

  const handlePick = async (idx: number) => {
    if (!sessionId || !question || feedback || submitting) return;
    setSelected(idx);
    setSubmitting(true);
    try {
      const res = await fetch(`/api/game/sessions/${sessionId}/answer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questionIndex: 0,
          selectedOptionIndex: idx,
        }),
      });
      if (res.ok) {
        const data: MiniFeedback = await res.json();
        setFeedback(data);
        // Homepage teaser: the session is auto-created on page load, so only real answers are tracked.
        gaEvent("question_answered", {
          game_mode: "home_teaser",
          session_id: sessionId,
          person_id: data.personId,
          is_correct: data.isCorrect,
          answer_result: data.isCorrect ? "correct" : "wrong",
          points_awarded: data.pointsAwarded,
        });
        if (data.unlockedCard?.isNew) {
          gaEvent("card_unlocked", {
            game_mode: "home_teaser",
            person_id: data.unlockedCard.personId,
            card_rarity: data.unlockedCard.rarity,
          });
        }
        if (data.isCorrect) {
          playCorrectSound(1);
          if (data.unlockedCard?.isNew) {
            setTimeout(() => playCardUnlockSound(data.unlockedCard?.rarity), 180);
          }
        } else {
          playWrongSound();
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div ref={rootRef} className="card-surface overflow-hidden rounded-3xl p-4 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-brass-soft)] px-3 py-1 text-xs font-semibold text-[var(--color-brass-dark)]">
          <Zap className="h-3.5 w-3.5 shrink-0" />
          <span className="sm:hidden">Блиц за 15 сек</span>
          <span className="hidden sm:inline">Блиц-загадка за 15 секунд · Попробуйте без регистрации</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {question?.metaLabel && (
            <span className="hidden rounded-full bg-[var(--color-parchment)] px-2.5 py-1 text-xs font-medium text-[var(--color-ink-muted)] sm:inline-block">
              {question.metaLabel}
            </span>
          )}
          <button
            type="button"
            onClick={loadTeaser}
            disabled={loading || submitting}
            className="btn-tactile inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--color-border-warm)] bg-white px-3 py-1 text-xs font-medium text-[var(--color-ink-muted)] hover:border-[var(--color-brass)] hover:text-[var(--color-ink)] sm:min-h-0"
            title="Другая загадка"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Другой вопрос
          </button>
        </div>
      </div>

      {loading || !question ? (
        <div className="mt-5 space-y-3">
          <div className="h-6 w-3/4 animate-pulse rounded-lg bg-[var(--color-parchment-deep)]" />
          <div className="grid gap-2.5 pt-2 sm:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-13 animate-pulse rounded-2xl bg-[var(--color-parchment)]"
              />
            ))}
          </div>
        </div>
      ) : (
        <>
          <h3 className="mt-4 font-display text-lg font-bold leading-snug text-[var(--color-ink)] sm:text-xl">
            {question.prompt}
          </h3>

          <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
            {(question.options ?? []).map((opt, idx) => {
              const letter = ["A", "B", "C", "D"][idx];
              let cls =
                "border-[var(--color-border-warm)] bg-[var(--color-parchment)]/40 text-[var(--color-ink)] hover:border-[var(--color-brass)] hover:bg-[var(--color-brass-soft)]/50";

              if (feedback) {
                if (idx === feedback.correctOptionIndex) {
                  cls = "border-emerald-500 bg-emerald-50 text-emerald-950 font-semibold";
                } else if (idx === selected && !feedback.isCorrect) {
                  cls = "border-rose-400 bg-rose-50 text-rose-950";
                } else {
                  cls = "border-[var(--color-border-warm)]/60 bg-slate-50/70 text-slate-400";
                }
              }

              return (
                <button
                  key={idx}
                  type="button"
                  disabled={Boolean(feedback) || submitting}
                  onClick={() => handlePick(idx)}
                  className={`btn-tactile flex items-center gap-3 rounded-2xl border p-3.5 text-left text-sm ${cls}`}
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white font-mono text-xs font-bold text-[var(--color-ink)] shadow-2xs">
                    {letter}
                  </span>
                  <span className="leading-snug">{opt}</span>
                </button>
              );
            })}
          </div>

          {feedback && (
            <div
              className={`animate-enter mt-5 rounded-2xl border p-4 sm:p-5 ${
                feedback.isCorrect
                  ? "border-emerald-300 bg-emerald-50/80"
                  : "border-amber-300 bg-amber-50/70"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-display text-base font-bold">
                  {feedback.isCorrect ? (
                    <>
                      <CheckCircle2 className="h-5 w-5 text-emerald-700" />
                      <span className="text-emerald-950">
                        Точно! +{feedback.pointsAwarded} баллов в ваш зачёт
                      </span>
                    </>
                  ) : (
                    <>
                      <XCircle className="h-5 w-5 text-amber-700" />
                      <span className="text-amber-950">
                        Правильный ответ: {feedback.correctAnswer}
                      </span>
                    </>
                  )}
                </div>

                {feedback.unlockedCard?.isNew && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-950">
                    <Sparkles className="h-3.5 w-3.5" />
                    Открыта карточка: {feedback.unlockedCard.rarity}
                  </span>
                )}
              </div>

              <p className="mt-2 text-xs leading-relaxed text-[var(--color-ink)]/90 sm:text-sm">
                {feedback.explanation}
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-3">
                <Link
                  href="/play"
                  className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-ink)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--color-brass-dark)]"
                >
                  <Gamepad2 className="h-3.5 w-3.5" />
                  Сыграть полную партию (8 режимов)
                </Link>
                <button
                  type="button"
                  onClick={loadTeaser}
                  className="btn-tactile rounded-xl border border-[var(--color-border-warm)] bg-white px-3.5 py-2 text-xs font-semibold text-[var(--color-ink)] hover:border-[var(--color-brass)]"
                >
                  Ещё блиц-вопрос
                </button>
                {feedback.personId && (
                  <Link
                    href={`/personalities/${feedback.personId}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-brass-dark)] hover:underline"
                  >
                    Открыть историческое досье <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
