"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Clock, Send, Trophy, Users, XCircle } from "lucide-react";
import { gaEvent } from "@/lib/gtag";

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
  const [notFound, setNotFound] = useState(false);
  const [answerText, setAnswerText] = useState("");
  const [betPoints, setBetPoints] = useState(0);
  const [lastQuestionId, setLastQuestionId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [remainingSec, setRemainingSec] = useState(0);

  // Inline 1-step join state when opening a direct invite link (/quiz-night/play/CODE)
  const [joinTeamName, setJoinTeamName] = useState("");
  const [joinCaptain, setJoinCaptain] = useState("");
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/quiz-night/rooms/${code}?view=team`, {
      cache: "no-store",
    });
    if (res.status === 404) {
      setNotFound(true);
      return;
    }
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

  const handleQuickJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinTeamName.trim()) return;
    setJoining(true);
    setJoinError(null);
    try {
      const res = await fetch(`/api/quiz-night/rooms/${code}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teamName: joinTeamName.trim(),
          captainName: joinCaptain.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Не удалось подключиться");
      gaEvent("quiz_night_team_joined", { game_mode: "quiz_night", room_code: code });
      await load();
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : "Ошибка входа");
    } finally {
      setJoining(false);
    }
  };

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
      gaEvent("quiz_night_answer_submitted", {
        game_mode: "quiz_night",
        room_code: code,
        bet_points: betPoints || undefined,
      });
      setAnswerText(val);
      setMessage("Ответ принят ведущим!");
      await load();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Ошибка отправки");
    } finally {
      setSubmitting(false);
    }
  };

  if (notFound) {
    return (
      <div className="mx-auto max-w-md px-4 py-12 text-center">
        <div className="card-surface rounded-3xl p-6">
          <h1 className="font-display text-xl font-bold text-[var(--color-ink)]">
            Комната {code} не найдена
          </h1>
          <p className="mt-2 text-sm text-[var(--color-ink-muted)]">
            Проверьте 6-значный код у ведущего или создайте новую комнату.
          </p>
          <Link
            href="/quiz-night"
            className="btn-tactile mt-4 inline-flex items-center justify-center rounded-full bg-[var(--color-ink)] px-5 py-2.5 text-sm font-semibold text-white"
          >
            Перейти в Quiz Night
          </Link>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-lg px-4 py-12 text-center text-sm text-[var(--color-ink-muted)]">
        Подключение к комнате {code}...
      </div>
    );
  }

  // Inline 1-step join form right inside /quiz-night/play/CODE
  if (!data.currentTeam) {
    return (
      <div className="mx-auto max-w-md px-4 py-8">
        <form onSubmit={handleQuickJoin} className="card-surface rounded-3xl p-6">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--color-brass-soft)] text-[var(--color-brass-dark)]">
            <Users className="h-5 w-5" />
          </div>
          <div className="mt-3 text-xs font-semibold uppercase tracking-wider text-[var(--color-brass-dark)]">
            Комната {data.code} · {data.title}
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold text-[var(--color-ink)]">
            Быстрый вход команды
          </h1>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-ink-muted)]">
            Введите название вашей команды, чтобы сразу подключиться и отвечать со смартфона.
          </p>

          {joinError && (
            <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {joinError}
            </div>
          )}

          <div className="mt-4 space-y-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-muted)]">
                Название команды
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={joinTeamName}
                onChange={(e) => setJoinTeamName(e.target.value)}
                placeholder="Например: Мудрецы Александрии"
                className="mt-1 h-11 w-full rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/50 px-3.5 text-sm focus:border-[var(--color-brass)] focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-muted)]">
                Капитан (опционально)
              </label>
              <input
                type="text"
                value={joinCaptain}
                onChange={(e) => setJoinCaptain(e.target.value)}
                placeholder="Имя капитана"
                className="mt-1 h-11 w-full rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/50 px-3.5 text-sm focus:border-[var(--color-brass)] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={joining || joinTeamName.trim().length < 2}
            className="btn-tactile mt-5 w-full rounded-full bg-[var(--color-brass)] py-3 text-sm font-semibold text-white shadow-sm hover:bg-[var(--color-brass-dark)] disabled:opacity-50"
          >
            {joining ? "Подключаем..." : `Войти в комнату ${data.code}`}
          </button>
        </form>
      </div>
    );
  }

  const isTimerUrgent = Boolean(data.timerEndsAt) && remainingSec <= 10 && remainingSec > 0;

  return (
    <div className="mx-auto max-w-xl px-3.5 py-4 sm:px-4 sm:py-6">
      {/* Team Header */}
      <div className="flex items-center justify-between gap-2 rounded-2xl bg-[var(--color-ink)] p-4 text-white shadow-md">
        <div className="min-w-0">
          <div className="text-[11px] uppercase tracking-wider text-amber-300">
            Команда · {data.code}
          </div>
          <div className="line-clamp-2 break-words font-display text-lg font-bold leading-tight sm:text-xl">{data.currentTeam.name}</div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <div className="rounded-xl bg-white/10 px-3 py-1.5 text-center">
            <div className="text-[10px] uppercase text-slate-300">Счёт</div>
            <div className="tabular-nums font-display text-lg font-bold text-amber-200">
              {data.currentTeam.score}
            </div>
          </div>
          <div
            className={`flex items-center gap-1 rounded-xl px-3 py-2 font-mono text-sm font-bold ${
              isTimerUrgent
                ? "animate-pulse bg-rose-500/30 text-rose-200 ring-1 ring-rose-400"
                : "bg-white/10 text-white"
            }`}
          >
            <Clock className="h-4 w-4 text-amber-300" />
            {remainingSec}с
          </div>
        </div>
      </div>

      {/* Room Content */}
      <div className="card-surface mt-4 rounded-3xl p-4 sm:p-5">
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
              <h2 className="mt-2 font-display text-lg font-bold leading-snug text-[var(--color-ink)] sm:text-xl">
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
                <div className="mt-4 space-y-3">
                  {data.mySubmission && data.mySubmission.isCorrect !== null && (
                    <div
                      className={`flex items-center gap-2.5 rounded-2xl border p-3.5 text-sm font-semibold ${
                        data.mySubmission.isCorrect
                          ? "border-emerald-400 bg-emerald-50 text-emerald-950"
                          : "border-rose-300 bg-rose-50 text-rose-950"
                      }`}
                    >
                      {data.mySubmission.isCorrect ? (
                        <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                      ) : (
                        <XCircle className="h-5 w-5 shrink-0 text-rose-500" />
                      )}
                      <span>
                        {data.mySubmission.isCorrect
                          ? `Верно! +${data.mySubmission.pointsAwarded} б.`
                          : data.mySubmission.pointsAwarded < 0
                            ? `Неверно (${data.mySubmission.pointsAwarded} б. по ставке)`
                            : "Неверно — идём к следующему вопросу!"}
                      </span>
                    </div>
                  )}

                  <div className="rounded-2xl border border-emerald-300 bg-emerald-50/75 p-4">
                    <div className="text-xs font-semibold uppercase text-emerald-900">
                      Правильный ответ
                    </div>
                    <div className="mt-1 font-display text-lg font-bold text-emerald-950">
                      {data.currentQuestion.answer}
                    </div>
                    {data.currentQuestion.explanation && (
                      <p className="mt-1 text-xs leading-relaxed text-emerald-950/90">
                        {data.currentQuestion.explanation}
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                <form onSubmit={(e) => handleSubmit(e)} className="mt-4 space-y-3.5">
                  {data.currentRound.supportsBetX2 && (
                    <div className="rounded-2xl border border-amber-300 bg-amber-50/70 p-3.5">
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
                      {data.currentQuestion.options.map((opt, idx) => {
                        const isPicked = data.mySubmission?.answerText === opt;
                        return (
                          <button
                            key={idx}
                            type="button"
                            disabled={submitting}
                            onClick={() => handleSubmit(undefined, opt)}
                            className={`btn-tactile flex min-h-[52px] items-center justify-between gap-2 rounded-2xl border px-3.5 py-3 text-left text-sm font-medium ${
                              isPicked
                                ? "border-[var(--color-brass)] bg-[var(--color-brass-soft)] font-semibold text-[var(--color-ink)] ring-2 ring-[var(--color-brass)]/25"
                                : "border-[var(--color-border-warm)] bg-white hover:border-[var(--color-brass)]"
                            }`}
                          >
                            <span className="flex items-center gap-2.5">
                              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--color-parchment)] font-mono text-xs font-bold text-[var(--color-ink)]">
                                {["A", "B", "C", "D"][idx]}
                              </span>
                              <span>{opt}</span>
                            </span>
                            {isPicked && (
                              <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--color-brass-dark)]" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <>
                      <input
                        type="text"
                        value={answerText}
                        onChange={(e) => setAnswerText(e.target.value)}
                        placeholder="Введите ответ вашей команды..."
                        className="h-12 w-full rounded-2xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/50 px-4 text-sm focus:border-[var(--color-brass)] focus:bg-white focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={submitting || !answerText.trim()}
                        className="btn-tactile inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[var(--color-ink)] text-sm font-semibold text-white hover:bg-[var(--color-brass-dark)] disabled:opacity-50"
                      >
                        <Send className="h-4 w-4" />
                        {data.mySubmission ? "Обновить ответ" : "Отправить ответ"}
                      </button>
                    </>
                  )}
                </form>
              )}

              {!data.revealedAnswer && (message || data.mySubmission) && (
                <div className="mt-4 flex items-center gap-2 rounded-2xl bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900">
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
