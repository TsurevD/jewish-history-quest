"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Clock, Send, Trophy } from "lucide-react";

interface TeamSnapshot {
  code: string;
  title: string;
  status: string;
  currentQuestionIndex: number;
  revealedAnswer: boolean;
  timerEndsAt: string | null;
  timerDurationSec: number;
  currentTeam: { id: string; name: string; score: number } | null;
  currentRound: {
    roundNumber: number;
    title: string;
    pointsPerQuestion: number;
    supportsBetX2: boolean;
    totalQuestionsInRound: number;
  } | null;
  currentQuestion: {
    id: string;
    prompt: string;
    options: string[] | null;
    hints: Array<{ step: number; points: number; text: string }> | null;
    answer: string | null;
    explanation: string | null;
  } | null;
  mySubmission: {
    answerText: string;
    betPoints: number;
    isCorrect: boolean | null;
    pointsAwarded: number;
  } | null;
}

export function QuizNightTeamClient({ code }: { code: string }) {
  const [data, setData] = useState<TeamSnapshot | null>(null);
  const [answerText, setAnswerText] = useState("");
  const [betPoints, setBetPoints] = useState(0);
  const [lastQuestionId, setLastQuestionId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [remainingSec, setRemainingSec] = useState(0);

  const load = useCallback(async () => {
    const res = await fetch(`/api/quiz-night/rooms/${code}?view=team`, {
      cache: "no-store",
    });
    if (res.ok) {
      const json: TeamSnapshot = await res.json();
      setData(json);
      if (json.currentQuestion?.id && json.currentQuestion.id !== lastQuestionId) {
        setLastQuestionId(json.currentQuestion.id);
        setAnswerText(json.mySubmission?.answerText ?? "");
        setBetPoints(json.mySubmission?.betPoints ?? 0);
        setMessage(null);
      }
    }
  }, [code, lastQuestionId]);

  useEffect(() => {
    load();
    const id = setInterval(load, 2500);
    return () => clearInterval(id);
  }, [load]);

  useEffect(() => {
    const tick = () => {
      if (!data?.timerEndsAt) {
        setRemainingSec(data?.timerDurationSec ?? 0);
        return;
      }
      setRemainingSec(
        Math.max(0, Math.ceil((new Date(data.timerEndsAt).getTime() - Date.now()) / 1000))
      );
    };
    tick();
    const id = setInterval(tick, 300);
    return () => clearInterval(id);
  }, [data?.timerEndsAt, data?.timerDurationSec]);

  const handleSubmit = async (e?: React.FormEvent, directAnswer?: string) => {
    if (e) e.preventDefault();
    const val = (directAnswer ?? answerText).trim();
    if (!val) return;
    setSubmitting(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/quiz-night/rooms/${code}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answerText: val, betPoints }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Не удалось отправить ответ");
      setAnswerText(val);
      setMessage("Ответ принят ведущим!");
      await load();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Ошибка отправки");
    } finally {
      setSubmitting(false);
    }
  };

  if (!data) {
    return (
      <div className="mx-auto max-w-lg px-4 py-12 text-center text-sm text-[var(--color-ink-muted)]">
        Подключение к комнате {code}...
      </div>
    );
  }

  if (!data.currentTeam) {
    return (
      <div className="mx-auto max-w-lg px-4 py-12 text-center">
        <div className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-6 shadow-sm">
          <h1 className="font-display text-xl font-bold text-[var(--color-ink)]">
            Команда не авторизована в комнате {code}
          </h1>
          <p className="mt-2 text-sm text-[var(--color-ink-muted)]">
            Подключитесь на странице Quiz Night, указав код комнаты и название вашей команды.
          </p>
          <Link
            href="/quiz-night"
            className="mt-4 inline-block rounded-xl bg-[var(--color-ink)] px-5 py-2.5 text-sm font-semibold text-white"
          >
            К подключению
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-6">
      {/* Team Header */}
      <div className="flex items-center justify-between rounded-2xl bg-[var(--color-ink)] p-4 text-white shadow-sm">
        <div>
          <div className="text-[11px] uppercase tracking-wider text-amber-300">
            Команда · Комната {data.code}
          </div>
          <div className="font-display text-xl font-bold">{data.currentTeam.name}</div>
        </div>
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-white/10 px-3 py-1.5 text-center">
            <div className="text-[10px] uppercase text-slate-300">Счёт</div>
            <div className="font-display text-lg font-bold text-amber-200">
              {data.currentTeam.score}
            </div>
          </div>
          <div className="flex items-center gap-1 rounded-xl bg-white/10 px-3 py-2 font-mono text-sm font-bold">
            <Clock className="h-4 w-4 text-amber-300" />
            {remainingSec}с
          </div>
        </div>
      </div>

      {/* Room Content */}
      <div className="mt-5 rounded-2xl border border-[var(--color-border-warm)] bg-white p-5 shadow-sm">
        {data.status === "lobby" ? (
          <div className="py-8 text-center">
            <Trophy className="mx-auto h-10 w-10 text-[var(--color-brass)]" />
            <h2 className="mt-3 font-display text-xl font-bold text-[var(--color-ink)]">
              Вы в игре!
            </h2>
            <p className="mt-1 text-sm text-[var(--color-ink-muted)]">
              Ожидайте, пока ведущий запустит Раунд 1. Страница обновится автоматически.
            </p>
          </div>
        ) : data.status === "finished" ? (
          <div className="py-8 text-center">
            <Trophy className="mx-auto h-12 w-12 text-amber-600" />
            <h2 className="mt-3 font-display text-2xl font-bold text-[var(--color-ink)]">
              Игра завершена!
            </h2>
            <p className="mt-1 text-base text-[var(--color-ink-muted)]">
              Итоговый счёт вашей команды:{" "}
              <strong className="text-[var(--color-ink)]">{data.currentTeam.score} б.</strong>
            </p>
          </div>
        ) : (
          data.currentRound &&
          data.currentQuestion && (
            <div>
              <div className="text-xs font-semibold uppercase text-[var(--color-brass-dark)]">
                Раунд {data.currentRound.roundNumber} · Вопрос{" "}
                {data.currentQuestionIndex + 1}/{data.currentRound.totalQuestionsInRound}
              </div>
              <h2 className="mt-2 font-display text-lg font-bold text-[var(--color-ink)]">
                {data.currentQuestion.prompt}
              </h2>

              {data.currentQuestion.hints && (
                <div className="mt-3 space-y-2">
                  {data.currentQuestion.hints.map((h) => (
                    <div
                      key={h.step}
                      className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950"
                    >
                      <strong>Улика {h.step}:</strong> {h.text}
                    </div>
                  ))}
                </div>
              )}

              {data.revealedAnswer && data.currentQuestion.answer ? (
                <div className="mt-5 rounded-xl border border-emerald-300 bg-emerald-50 p-4">
                  <div className="text-xs font-semibold uppercase text-emerald-900">
                    Правильный ответ
                  </div>
                  <div className="mt-1 font-display text-lg font-bold text-emerald-950">
                    {data.currentQuestion.answer}
                  </div>
                  {data.currentQuestion.explanation && (
                    <p className="mt-1 text-xs text-emerald-950/90">
                      {data.currentQuestion.explanation}
                    </p>
                  )}
                </div>
              ) : (
                <form onSubmit={(e) => handleSubmit(e)} className="mt-5 space-y-4">
                  {data.currentRound.supportsBetX2 && (
                    <div className="rounded-xl border border-amber-300 bg-amber-50/70 p-3">
                      <label className="block text-xs font-semibold text-amber-950">
                        Финальная ставка (от 0 до 5 доп. баллов — сгорает при ошибке):{" "}
                        <strong>{betPoints}</strong>
                      </label>
                      <input
                        type="range"
                        min={0}
                        max={5}
                        value={betPoints}
                        onChange={(e) => setBetPoints(Number(e.target.value))}
                        className="mt-2 w-full accent-[var(--color-brass-dark)]"
                      />
                    </div>
                  )}

                  {data.currentQuestion.options && data.currentQuestion.options.length > 0 ? (
                    <div className="grid gap-2">
                      {data.currentQuestion.options.map((opt, idx) => (
                        <button
                          key={idx}
                          type="button"
                          disabled={submitting}
                          onClick={() => handleSubmit(undefined, opt)}
                          className={`rounded-xl border p-3 text-left text-sm font-medium transition ${
                            data.mySubmission?.answerText === opt
                              ? "border-[var(--color-brass)] bg-[var(--color-brass-soft)] text-[var(--color-ink)]"
                              : "border-[var(--color-border-warm)] bg-white hover:border-[var(--color-brass)]"
                          }`}
                        >
                          <strong className="mr-2">{["A", "B", "C", "D"][idx]})</strong>
                          {opt}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <>
                      <input
                        type="text"
                        value={answerText}
                        onChange={(e) => setAnswerText(e.target.value)}
                        placeholder="Введите ответ вашей команды..."
                        className="w-full rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/50 px-3.5 py-3 text-sm focus:border-[var(--color-brass)] focus:bg-white focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={submitting || !answerText.trim()}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--color-ink)] py-3 text-sm font-semibold text-white hover:bg-[var(--color-brass-dark)] disabled:opacity-50"
                      >
                        <Send className="h-4 w-4" />
                        {data.mySubmission ? "Обновить ответ" : "Отправить ответ"}
                      </button>
                    </>
                  )}
                </form>
              )}

              {(message || data.mySubmission) && (
                <div className="mt-4 flex items-center gap-2 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                  <span>
                    {message ?? `Ваш текущий ответ: «${data.mySubmission?.answerText}»`}
                  </span>
                </div>
              )}
            </div>
          )
        )}
      </div>
    </div>
  );
}
