"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, Clock, Send, Trophy, Users, WifiOff, XCircle } from "lucide-react";
import { gaEvent } from "@/lib/gtag";
import { PwaInstallHint } from "@/components/PwaInstallHint";
import { QuizNightTeamMark } from "@/components/QuizNightTeamMark";
import { QUIZ_NIGHT_COLORS, QUIZ_NIGHT_EMBLEMS } from "@/lib/quiz-night-marks";
import {
  isAbortError,
  qnFetch,
  quizNightPollMs,
  readTeamSession,
  saveTeamSession,
  teamAuthHeaders,
} from "@/lib/quiz-night-client";

interface TeamSnapshot {
  code: string;
  title: string;
  status: string;
  currentQuestionIndex: number;
  revealedAnswer: boolean;
  timerEndsAt: string | null;
  timerDurationSec: number;
  currentTeam: {
    id: string;
    name: string;
    score: number;
    place?: number | null;
    gapToLeader?: number;
    teamCount?: number;
    color?: string | null;
    emblem?: string | null;
  } | null;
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

function statusLabel(data: TeamSnapshot) {
  if (data.status === "lobby") return "Ожидаем начала";
  if (data.status === "finished") return "Итоги";
  if (data.revealedAnswer) return "Итоги вопроса";
  if (data.mySubmission) return "Ответ принят";
  const n = (data.currentQuestionIndex ?? 0) + 1;
  return `Вопрос ${n}`;
}

export function QuizNightTeamClient({ code }: { code: string }) {
  const [data, setData] = useState<TeamSnapshot | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [answerText, setAnswerText] = useState("");
  const [betPoints, setBetPoints] = useState(0);
  const [lastQuestionId, setLastQuestionId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [remainingSec, setRemainingSec] = useState(0);
  const dataRef = useRef<TeamSnapshot | null>(null);
  dataRef.current = data;

  const [joinTeamName, setJoinTeamName] = useState("");
  const [joinCaptain, setJoinCaptain] = useState("");
  const [joinColor, setJoinColor] = useState("navy");
  const [joinEmblem, setJoinEmblem] = useState("📜");
  const [showCaptain, setShowCaptain] = useState(false);
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await qnFetch(`/api/quiz-night/rooms/${code}?view=team`, {
        headers: teamAuthHeaders(code),
      });
      if (res.status === 404) {
        setNotFound(true);
        setLoadError(null);
        return;
      }
      if (!res.ok) {
        setLoadError("Не удалось открыть комнату. Проверьте код и попробуйте ещё раз.");
        return;
      }
      const json: TeamSnapshot = await res.json();
      setNotFound(false);
      setLoadError(null);
      setOffline(false);
      setData(json);
      if (json.currentTeam) {
        const stored = readTeamSession(code);
        if (stored) {
          saveTeamSession(code, { token: stored.token, teamName: json.currentTeam.name });
        }
      }
      if (json.currentQuestion?.id && json.currentQuestion.id !== lastQuestionId) {
        setLastQuestionId(json.currentQuestion.id);
        setAnswerText(json.mySubmission?.answerText ?? "");
        setBetPoints(json.mySubmission?.betPoints ?? 0);
        setMessage(null);
      }
    } catch (err) {
      setOffline(true);
      if (!dataRef.current) {
        setLoadError(
          isAbortError(err)
            ? "Комната не отвечает. Проверьте код или интернет и попробуйте снова."
            : "Нет связи. Проверьте интернет и попробуйте снова."
        );
      }
    }
  }, [code, lastQuestionId]);

  const tryRejoin = useCallback(async () => {
    const stored = readTeamSession(code);
    if (!stored) return false;
    try {
      const res = await qnFetch(`/api/quiz-night/rooms/${code}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...teamAuthHeaders(code) },
        body: JSON.stringify({ rejoin: true }),
      });
      return res.ok;
    } catch {
      return false;
    }
  }, [code]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await tryRejoin();
      if (!cancelled) await load();
    })();
    const id = setInterval(() => {
      if (quizNightPollMs(dataRef.current?.status, "team") > 0) void load();
    }, 2500);
    const onVis = () => {
      if (!document.hidden) void load();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      cancelled = true;
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [load, tryRejoin]);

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
      const res = await qnFetch(`/api/quiz-night/rooms/${code}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...teamAuthHeaders(code) },
        body: JSON.stringify({
          teamName: joinTeamName.trim(),
          captainName: joinCaptain.trim() || undefined,
          color: joinColor,
          emblem: joinEmblem,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Не удалось подключиться");
      if (json.joinToken) {
        saveTeamSession(code, { token: json.joinToken, teamName: json.teamName });
      }
      gaEvent("quiz_night_team_joined", { game_mode: "quiz_night", room_code: code });
      await load();
    } catch (err) {
      setJoinError(
        isAbortError(err)
          ? "Сервер не ответил. Проверьте интернет и нажмите ещё раз."
          : err instanceof Error
            ? err.message
            : "Ошибка входа"
      );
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
      const res = await qnFetch(`/api/quiz-night/rooms/${code}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...teamAuthHeaders(code) },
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
      setMessage("Ответ принят");
      await load();
    } catch (err) {
      setMessage(
        isAbortError(err)
          ? "Ответ не ушёл — нет связи. Нажмите ещё раз."
          : err instanceof Error
            ? err.message
            : "Ошибка отправки"
      );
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
          <p className="mt-2 text-sm leading-relaxed text-[var(--color-ink-muted)]">
            Такого кода нет или игра уже закрыта. Проверьте 6 символов на экране ведущего
            и отсканируйте QR ещё раз.
          </p>
          <Link
            href="/quiz-night/play"
            className="btn-tactile mt-4 inline-flex min-h-12 items-center justify-center rounded-full bg-[var(--color-ink)] px-5 text-sm font-semibold text-white"
          >
            Ввести другой код
          </Link>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-lg px-4 py-12 text-center">
        <p className="text-sm text-[var(--color-ink-muted)]">
          {loadError ?? `Подключение к комнате ${code}...`}
        </p>
        {loadError && (
          <button
            type="button"
            onClick={() => {
              setLoadError(null);
              void load();
            }}
            className="btn-tactile mt-4 inline-flex min-h-12 items-center rounded-full bg-[var(--color-ink)] px-5 text-sm font-semibold text-white"
          >
            Попробовать снова
          </button>
        )}
      </div>
    );
  }

  if (!data.currentTeam) {
    return (
      <div className="mx-auto max-w-md px-4 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <PwaInstallHint />
        <form onSubmit={handleQuickJoin} className="card-surface rounded-3xl p-5 sm:p-6" aria-labelledby="join-title">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--color-brass-soft)] text-[var(--color-brass-dark)]">
            <Users className="h-5 w-5" />
          </div>
          <p className="mt-3 text-sm font-semibold text-[var(--color-brass-dark)]">Комната {data.code}</p>
          <h1 id="join-title" className="mt-1 font-display text-2xl font-bold text-[var(--color-ink)]">
            Вход команды
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-ink-muted)]">
            Код уже подставлен. Напишите название команды — и можно отвечать с телефона.
          </p>
          <p className="mt-2 text-sm font-medium text-[var(--color-ink)]">{data.title}</p>

          {joinError && (
            <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800" role="alert">
              {joinError}
            </div>
          )}

          <div className="mt-4 space-y-3">
            <div>
              <label htmlFor="team-name" className="block text-sm font-semibold text-[var(--color-ink)]">
                Название команды
              </label>
              <input
                id="team-name"
                name="teamName"
                type="text"
                required
                minLength={2}
                maxLength={40}
                autoFocus
                autoComplete="organization"
                enterKeyHint="done"
                value={joinTeamName}
                onChange={(e) => setJoinTeamName(e.target.value)}
                placeholder="Например: Мудрецы Александрии"
                className="mt-1 h-12 w-full rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/50 px-3.5 text-base focus:border-[var(--color-brass)] focus:bg-white focus:outline-none"
              />
            </div>
            <fieldset>
              <legend className="text-sm font-semibold text-[var(--color-ink)]">Цвет команды</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {QUIZ_NIGHT_COLORS.map((color) => (
                  <button
                    key={color.id}
                    type="button"
                    onClick={() => setJoinColor(color.id)}
                    className={`h-11 w-11 rounded-xl border-2 ${
                      joinColor === color.id ? "border-[var(--color-ink)]" : "border-transparent"
                    }`}
                    style={{ backgroundColor: color.hex }}
                    aria-label={color.label}
                    aria-pressed={joinColor === color.id}
                  />
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend className="text-sm font-semibold text-[var(--color-ink)]">Знак команды</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {QUIZ_NIGHT_EMBLEMS.map((emblem) => (
                  <button
                    key={emblem}
                    type="button"
                    onClick={() => setJoinEmblem(emblem)}
                    className={`flex h-11 w-11 items-center justify-center rounded-xl border text-xl ${
                      joinEmblem === emblem
                        ? "border-[var(--color-ink)] bg-[var(--color-parchment)]"
                        : "border-[var(--color-border-warm)] bg-white"
                    }`}
                    aria-pressed={joinEmblem === emblem}
                  >
                    {emblem}
                  </button>
                ))}
              </div>
            </fieldset>
            {showCaptain ? (
              <div>
                <label htmlFor="captain-name" className="block text-sm font-semibold text-[var(--color-ink)]">
                  Капитан (по желанию)
                </label>
                <input
                  id="captain-name"
                  name="captainName"
                  type="text"
                  maxLength={40}
                  autoComplete="name"
                  value={joinCaptain}
                  onChange={(e) => setJoinCaptain(e.target.value)}
                  placeholder="Имя капитана"
                  className="mt-1 h-12 w-full rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/50 px-3.5 text-base focus:border-[var(--color-brass)] focus:bg-white focus:outline-none"
                />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowCaptain(true)}
                className="min-h-11 text-sm font-semibold text-[var(--color-brass-dark)]"
              >
                Добавить имя капитана
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={joining || joinTeamName.trim().length < 2}
            className="btn-tactile mt-5 min-h-12 w-full rounded-full bg-[var(--color-brass)] py-3 text-base font-semibold text-white shadow-sm hover:bg-[var(--color-brass-dark)] disabled:opacity-50"
          >
            {joining ? "Подключаем..." : `Войти в комнату ${data.code}`}
          </button>
        </form>
      </div>
    );
  }

  const isTimerUrgent = Boolean(data.timerEndsAt) && remainingSec <= 10 && remainingSec > 0;
  const timeUp = Boolean(data.timerEndsAt) && remainingSec === 0;
  const label = statusLabel(data);

  return (
    <div className="mx-auto max-w-xl px-3.5 py-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-4 sm:py-6">
      <PwaInstallHint />
      {offline && (
        <div className="mb-3 flex items-center gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-950">
          <WifiOff className="h-4 w-4 shrink-0" />
          Нет связи. Как только интернет вернётся, страница обновится сама.
        </div>
      )}

      <div className="qn-enter flex items-center justify-between gap-2 rounded-2xl border border-[var(--color-border-warm)] bg-white p-4">
        <div className="flex min-w-0 items-center gap-3">
          <QuizNightTeamMark
            name={data.currentTeam.name}
            color={data.currentTeam.color}
            emblem={data.currentTeam.emblem}
          />
          <div className="min-w-0">
            <div className="text-sm font-semibold text-[var(--color-brass-dark)]">
              {label} · {data.code}
            </div>
            <div className="line-clamp-2 break-words font-display text-lg font-bold leading-tight sm:text-xl">
              {data.currentTeam.name}
            </div>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <div className="rounded-xl bg-[var(--color-parchment)] px-3 py-1.5 text-center">
            <div className="text-xs text-[var(--color-ink-muted)]">Счёт</div>
            <div className="tabular-nums font-display text-lg font-bold text-[var(--color-ink)]">
              {data.currentTeam.score}
            </div>
            {data.currentTeam.place ? (
              <div className="text-xs text-[var(--color-ink-muted)]">
                {data.currentTeam.place} место
                {data.currentTeam.teamCount ? ` из ${data.currentTeam.teamCount}` : ""}
              </div>
            ) : null}
          </div>
          {data.status === "live" && data.timerEndsAt && (
            <div
              className={`flex min-h-11 items-center gap-1 rounded-xl px-3 py-2 font-mono text-sm font-bold ${
                isTimerUrgent
                  ? "animate-pulse bg-rose-500/30 text-rose-200 ring-1 ring-rose-400"
                  : "bg-[var(--color-parchment)] text-[var(--color-ink)]"
              }`}
            >
              <Clock className="h-4 w-4 text-[var(--color-brass-dark)]" />
              {remainingSec}с
            </div>
          )}
        </div>
      </div>

      <div className="card-surface mt-4 rounded-3xl p-4 sm:p-5">
        {data.status === "lobby" ? (
          <div className="py-8 text-center">
            <Trophy className="mx-auto h-10 w-10 text-[var(--color-brass)]" />
            <h2 className="mt-3 font-display text-xl font-bold text-[var(--color-ink)]">
              Ожидаем начала
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-[var(--color-ink-muted)]">
              Вы в игре. Когда ведущий запустит первый вопрос, он появится здесь сам.
              Можно закрыть вкладку — команда и счёт сохранятся.
            </p>
          </div>
        ) : data.status === "finished" ? (
          <div className="py-8 text-center">
            <Trophy className="mx-auto h-12 w-12 text-amber-600" />
            <h2 className="mt-3 font-display text-2xl font-bold text-[var(--color-ink)]">
              Итоги
            </h2>
            <p className="mt-1 text-base text-[var(--color-ink-muted)]">
              Итоговый счёт вашей команды:{" "}
              <strong className="text-[var(--color-ink)]">{data.currentTeam.score} б.</strong>
              {data.currentTeam.place ? (
                <>
                  {" "}
                  · {data.currentTeam.place} место
                  {data.currentTeam.gapToLeader
                    ? ` · до лидера ${data.currentTeam.gapToLeader} б.`
                    : " · вы лидируете"}
                </>
              ) : null}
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
                      className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950"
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
                      <p className="mt-1 text-sm leading-relaxed text-emerald-950/90">
                        {data.currentQuestion.explanation}
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                <form onSubmit={(e) => handleSubmit(e)} className="mt-4 space-y-3.5">
                  {timeUp && (
                    <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-950">
                      Время вышло. Если ведущий ещё принимает ответы, можно отправить сейчас.
                    </p>
                  )}
                  {data.currentRound.supportsBetX2 && (
                    <div className="rounded-2xl border border-amber-300 bg-amber-50/70 p-3.5">
                      <label htmlFor="bet-points" className="block text-sm font-semibold text-amber-950">
                        Финальная ставка (от 0 до 5 доп. баллов — сгорает при ошибке):{" "}
                        <strong>{betPoints}</strong>
                      </label>
                      <input
                        id="bet-points"
                        type="range"
                        min={0}
                        max={5}
                        value={betPoints}
                        onChange={(e) => setBetPoints(Number(e.target.value))}
                        className="mt-2 h-11 w-full accent-[var(--color-brass-dark)]"
                      />
                    </div>
                  )}

                  {data.currentQuestion.options && data.currentQuestion.options.length > 0 ? (
                    <div className="grid gap-2.5">
                      {data.currentQuestion.options.map((opt, idx) => {
                        const isPicked = data.mySubmission?.answerText === opt;
                        return (
                          <button
                            key={idx}
                            type="button"
                            disabled={submitting}
                            onClick={() => handleSubmit(undefined, opt)}
                            className={`btn-tactile flex min-h-14 items-center justify-between gap-2 rounded-2xl border px-3.5 py-3 text-left text-base font-medium ${
                              isPicked
                                ? "border-[var(--color-brass)] bg-[var(--color-brass-soft)] font-semibold text-[var(--color-ink)] ring-2 ring-[var(--color-brass)]/25"
                                : "border-[var(--color-border-warm)] bg-white hover:border-[var(--color-brass)]"
                            }`}
                          >
                            <span className="flex items-center gap-2.5">
                              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--color-parchment)] font-mono text-sm font-bold text-[var(--color-ink)]">
                                {["A", "B", "C", "D"][idx]}
                              </span>
                              <span>{opt}</span>
                            </span>
                            {isPicked && (
                              <CheckCircle2 className="h-5 w-5 shrink-0 text-[var(--color-brass-dark)]" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <>
                      <label htmlFor="team-answer" className="sr-only">
                        Ответ команды
                      </label>
                      <input
                        id="team-answer"
                        type="text"
                        value={answerText}
                        onChange={(e) => setAnswerText(e.target.value)}
                        placeholder="Введите ответ вашей команды..."
                        enterKeyHint="send"
                        className="h-12 w-full rounded-2xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/50 px-4 text-base focus:border-[var(--color-brass)] focus:bg-white focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={submitting || !answerText.trim()}
                        className="btn-tactile inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[var(--color-ink)] text-base font-semibold text-white hover:bg-[var(--color-brass-dark)] disabled:opacity-50"
                      >
                        <Send className="h-4 w-4" />
                        {data.mySubmission ? "Обновить ответ" : "Отправить ответ"}
                      </button>
                    </>
                  )}
                </form>
              )}

              {!data.revealedAnswer && (message || data.mySubmission) && (
                <div className="mt-4 flex items-center gap-2 rounded-2xl bg-emerald-50 px-3.5 py-3 text-sm font-medium text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                  <span>
                    {message ?? "Ответ принят"}
                    {data.mySubmission ? ` · «${data.mySubmission.answerText}»` : ""}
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
