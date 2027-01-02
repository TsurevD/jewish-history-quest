"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { gaEvent } from "@/lib/gtag";
import { QuizNightJoinQr } from "@/components/QuizNightJoinQr";
import { isAbortError, qnFetch, quizNightPollMs } from "@/lib/quiz-night-client";
import { QuizNightStandings, type QuizNightStatsView } from "@/components/QuizNightStandings";
import { QuizNightTeamMark } from "@/components/QuizNightTeamMark";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Eye,
  EyeOff,
  Flag,
  HelpCircle,
  Monitor,
  Play,
  Square,
  Trophy,
  Users,
  X,
} from "lucide-react";

interface RoomSnapshot {
  code: string;
  title: string;
  status: string;
  currentRoundIndex: number;
  currentQuestionIndex: number;
  revealedAnswer: boolean;
  hintStepShown: number;
  timerEndsAt: string | null;
  timerDurationSec: number;
  isHost: boolean;
  roundsSummary: Array<{
    index: number;
    roundNumber: number;
    title: string;
    questionsCount: number;
    pointsPerQuestion: number;
    supportsBetX2: boolean;
  }>;
  currentRound: {
    roundNumber: number;
    title: string;
    subtitle: string;
    timerSeconds: number;
    pointsPerQuestion: number;
    roundBonus: string | null;
    supportsBetX2: boolean;
    totalQuestionsInRound: number;
  } | null;
  currentQuestion: {
    id: string;
    questionType: string;
    difficulty: string;
    prompt: string;
    mediaNote: string | null;
    options: string[] | null;
    hints: Array<{ step: number; points: number; text: string }> | null;
    totalHintsCount: number;
    answer: string | null;
    explanation: string | null;
    sources: string[] | null;
  } | null;
  hostInstructions: string[] | null;
  teams: Array<{
    id: string;
    name: string;
    captainName: string | null;
    score: number;
    color?: string | null;
    emblem?: string | null;
  }>;
  submissions: Array<{
    id: string;
    teamId: string;
    teamName: string;
    answerText: string;
    betPoints: number;
    isCorrect: boolean | null;
    pointsAwarded: number;
    submittedAt: string;
    answerSeconds: number | null;
  }> | null;
  stats: QuizNightStatsView | null;
}

export function QuizNightHostClient({ code }: { code: string }) {
  const [data, setData] = useState<RoomSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [remainingSec, setRemainingSec] = useState<number>(0);

  const fetchSnapshot = useCallback(async () => {
    try {
      const res = await qnFetch(`/api/quiz-night/rooms/${code}`);
      const json = await res.json();
      if (res.status === 404) throw new Error("Комната не найдена. Проверьте код.");
      if (!res.ok) throw new Error(json.error || "Ошибка загрузки комнаты");
      setData(json);
      setError(null);
    } catch (e) {
      setError(
        isAbortError(e)
          ? "Комната не отвечает. Проверьте код или интернет."
          : e instanceof Error
            ? e.message
            : "Ошибка связи"
      );
    }
  }, [code]);

  useEffect(() => {
    fetchSnapshot();
    const tick = () => {
      const wait = quizNightPollMs(data?.status, "host");
      if (wait > 0) void fetchSnapshot();
    };
    const id = setInterval(tick, 2500);
    const onVis = () => {
      if (!document.hidden) void fetchSnapshot();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [fetchSnapshot, data?.status]);

  useEffect(() => {
    const tick = () => {
      if (!data?.timerEndsAt) {
        setRemainingSec(data?.timerDurationSec ?? 0);
        return;
      }
      const left = Math.max(
        0,
        Math.ceil((new Date(data.timerEndsAt).getTime() - Date.now()) / 1000)
      );
      setRemainingSec(left);
    };
    tick();
    const id = setInterval(tick, 300);
    return () => clearInterval(id);
  }, [data?.timerEndsAt, data?.timerDurationSec]);

  const sendAction = async (payload: Record<string, unknown>) => {
    setBusy(true);
    try {
      const res = await qnFetch(`/api/quiz-night/rooms/${code}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Команда отклонена");
      setData(json);
      if (payload.action === "start" || payload.action === "finish") {
        gaEvent(payload.action === "start" ? "quiz_night_started" : "quiz_night_finished", {
          game_mode: "quiz_night",
          room_code: code,
        });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка");
    } finally {
      setBusy(false);
    }
  };

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const copyInviteLink = async () => {
    try {
      const url = `${window.location.origin}/quiz-night/play/${code}`;
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  // Host keyboard shortcuts (Space = timer, Arrows = prev/next question, R = reveal answer)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!data?.isHost || busy) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        sendAction({ action: "next_question" });
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        sendAction({ action: "prev_question" });
      } else if (e.key.toLowerCase() === "r") {
        e.preventDefault();
        sendAction({ action: "toggle_reveal" });
      } else if (e.key === " ") {
        e.preventDefault();
        if (data.timerEndsAt) {
          sendAction({ action: "stop_timer" });
        } else {
          sendAction({
            action: "start_timer",
            seconds: data.currentRound?.timerSeconds ?? 45,
          });
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const statusLabel =
    data?.status === "live"
      ? "В эфире LIVE"
      : data?.status === "finished"
        ? "Завершена"
        : "Ожидание команд";

  if (!data) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12 text-center text-sm text-[var(--color-ink-muted)]">
        {error ? (
          <>
            <p>{error}</p>
            <button
              type="button"
              onClick={() => {
                setError(null);
                void fetchSnapshot();
              }}
              className="mt-4 inline-flex min-h-12 items-center rounded-xl bg-[var(--color-ink)] px-5 text-sm font-semibold text-white"
            >
              Попробовать снова
            </button>
          </>
        ) : (
          "Загрузка пульта ведущего..."
        )}
      </div>
    );
  }

  if (!data.isHost) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12 text-center">
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-6">
          <h1 className="font-display text-xl font-bold text-[var(--color-ink)]">
            Нет прав ведущего для комнаты {data.code}
          </h1>
          <p className="mt-2 text-sm text-[var(--color-ink-muted)]">
            Откройте эту страницу в браузере, из которого была создана комната, или войдите
            под учётной записью администратора.
          </p>
          <div className="mt-4 flex justify-center gap-3">
            <Link
              href={`/quiz-night/screen/${data.code}`}
              className="rounded-xl bg-[var(--color-ink)] px-4 py-2 text-sm font-semibold text-white"
            >
              Экран проектора
            </Link>
            <Link
              href="/quiz-night"
              className="rounded-xl border border-[var(--color-border-warm)] bg-white px-4 py-2 text-sm font-semibold"
            >
              Назад
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const q = data.currentQuestion;
  const r = data.currentRound;

  const downloadCsv = () => {
    const rows = [["Место", "Команда", "Баллы"]];
    (data.stats?.standings ?? data.teams.map((t, i) => ({ place: i + 1, name: t.name, score: t.score }))).forEach(
      (row) => rows.push([String(row.place), row.name, String(row.score)])
    );
    const csv = rows.map((line) => line.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `quiz-night-${data.code}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const shareResults = async () => {
    const lines = [
      data.title,
      `Код ${data.code}`,
      ...(data.stats?.standings ?? []).map((row) => `${row.place}. ${row.name} — ${row.score} б.`),
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--color-border-warm)] bg-white p-5">
        <div>
          <p className="text-sm font-semibold text-[var(--color-brass-dark)]">
            Пульт ведущего · {statusLabel}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold">{data.title}</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={copyCode}
            className="btn-tactile inline-flex items-center gap-2 rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)] px-3.5 py-2 font-mono text-base font-bold tracking-widest text-[var(--color-ink)]"
            title="Скопировать код комнаты"
          >
            <span>{data.code}</span>
            <Copy className="h-4 w-4" />
            {copied && <span className="font-sans text-xs font-normal">Код скопирован</span>}
          </button>

          <button
            type="button"
            onClick={copyInviteLink}
            className="btn-tactile inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-border-warm)] bg-white px-3.5 py-2 text-xs font-semibold text-[var(--color-ink)]"
            title="Скопировать прямую ссылку для входа команд с телефона"
          >
            <Users className="h-4 w-4 text-[var(--color-brass-dark)]" />
            {copiedLink ? "Ссылка скопирована!" : "Ссылка командам"}
          </button>

          <Link
            href={`/quiz-night/screen/${data.code}`}
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-ink)] px-4 py-2 text-xs font-semibold text-white"
          >
            <Monitor className="h-4 w-4" />
            Экран проектора ↗
          </Link>

          <button
            type="button"
            disabled={busy}
            onClick={() => sendAction({ action: "finish" })}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-border-warm)] px-3.5 py-2 text-xs font-semibold text-[var(--color-ink)]"
          >
            <Flag className="h-4 w-4" />
            Завершить игру
          </button>
          <button
            type="button"
            onClick={downloadCsv}
            className="inline-flex min-h-11 items-center rounded-xl border border-[var(--color-border-warm)] px-3.5 py-2 text-xs font-semibold"
          >
            Скачать CSV
          </button>
          <button
            type="button"
            onClick={() => void shareResults()}
            className="inline-flex min-h-11 items-center rounded-xl border border-[var(--color-border-warm)] px-3.5 py-2 text-xs font-semibold"
          >
            Скопировать итоги
          </button>
        </div>
      </div>

      {/* Round Strip */}
      <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
        {data.roundsSummary.map((rs) => (
          <button
            key={rs.index}
            type="button"
            disabled={busy}
            onClick={() => sendAction({ action: "goto_round", roundIndex: rs.index })}
            className={`shrink-0 rounded-xl border px-3.5 py-2 text-left text-xs font-semibold transition ${
              rs.index === data.currentRoundIndex
                ? "border-[var(--color-brass)] bg-[var(--color-brass-soft)] text-[var(--color-ink)]"
                : "border-[var(--color-border-warm)] bg-white text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
            }`}
          >
            <div>Раунд {rs.roundNumber}</div>
            <div className="max-w-[140px] truncate font-normal">{rs.title}</div>
          </button>
        ))}
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-sm text-rose-800">
          {error}
        </div>
      )}

      {/* Main Workspace */}
      <div className="mt-5 grid gap-6 lg:grid-cols-12">
        {/* Left: Active Question & Host Controls */}
        <div className="space-y-5 lg:col-span-7">
          <div className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-6 shadow-sm">
            {r && q && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border-warm)] pb-3">
                  <div>
                    <div className="text-sm font-semibold text-[var(--color-brass-dark)]">
                      Раунд {r.roundNumber}: {r.title}
                    </div>
                    <div className="text-xs text-[var(--color-ink-muted)]">
                      Вопрос {data.currentQuestionIndex + 1} из {r.totalQuestionsInRound} ·{" "}
                      {r.pointsPerQuestion} б. {r.supportsBetX2 ? "· Ставки ×2 активны" : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 rounded-xl bg-[var(--color-parchment)] px-3.5 py-2 font-mono text-lg font-bold text-[var(--color-ink)]">
                    <Clock className="h-4 w-4 text-[var(--color-brass-dark)]" />
                    {remainingSec}с
                  </div>
                </div>

                {/* Controls Bar */}
                <div className="mt-4 flex flex-wrap gap-2">
                  {data.status === "lobby" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => sendAction({ action: "start" })}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                    >
                      <Play className="h-4 w-4" />
                      Начать игру
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => sendAction({ action: "prev_question" })}
                    className="inline-flex items-center gap-1 rounded-xl border border-[var(--color-border-warm)] bg-white px-3 py-2 text-xs font-semibold hover:bg-[var(--color-parchment)]"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Назад
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => sendAction({ action: "next_question" })}
                    className="inline-flex items-center gap-1 rounded-xl bg-[var(--color-ink)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--color-brass-dark)]"
                  >
                    Пропустить / дальше
                    <ChevronRight className="h-4 w-4" />
                  </button>

                  {data.timerEndsAt && remainingSec > 0 ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => sendAction({ action: "stop_timer" })}
                      className="inline-flex items-center gap-1 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800"
                    >
                      <Square className="h-3.5 w-3.5" />
                      Пауза
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        sendAction({ action: "start_timer", seconds: r.timerSeconds })
                      }
                      className="inline-flex items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900"
                    >
                      <Clock className="h-3.5 w-3.5" />
                      Таймер ({r.timerSeconds}с)
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => sendAction({ action: "toggle_reveal" })}
                    className={`inline-flex items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-semibold ${
                      data.revealedAnswer
                        ? "bg-emerald-700 text-white"
                        : "border border-emerald-400 bg-emerald-50 text-emerald-900"
                    }`}
                  >
                    {data.revealedAnswer ? (
                      <>
                        <EyeOff className="h-4 w-4" /> Скрыть ответ на проекторе
                      </>
                    ) : (
                      <>
                        <Eye className="h-4 w-4" /> Показать ответ на проекторе
                      </>
                    )}
                  </button>

                  {q.totalHintsCount > 0 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => sendAction({ action: "reveal_hint" })}
                      className="inline-flex items-center gap-1 rounded-xl border border-indigo-300 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-900"
                    >
                      <HelpCircle className="h-4 w-4" />
                      Подсказка ({Math.max(1, data.hintStepShown)}/{q.totalHintsCount})
                    </button>
                  )}
                </div>

                {/* Question Prompt */}
                <div className="mt-5">
                  <p className="font-display text-xl font-bold leading-snug text-[var(--color-ink)]">
                    {q.prompt}
                  </p>
                  {q.mediaNote && (
                    <p className="mt-2 rounded-lg bg-[var(--color-parchment)] p-2.5 text-xs text-[var(--color-ink-muted)]">
                      Медиа-пометка: {q.mediaNote}
                    </p>
                  )}
                  {q.options && q.options.length > 0 && (
                    <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                      {q.options.map((opt, idx) => (
                        <li
                          key={idx}
                          className="rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/40 px-3 py-2 text-sm"
                        >
                          <strong className="mr-1.5">{["A", "B", "C", "D"][idx]})</strong>
                          {opt}
                        </li>
                      ))}
                    </ul>
                  )}
                  {q.hints && q.hints.length > 0 && (
                    <div className="mt-3 space-y-2">
                      {q.hints.map((h) => (
                        <div
                          key={h.step}
                          className={`rounded-xl border p-3 text-xs ${
                            h.step <= Math.max(1, data.hintStepShown)
                              ? "border-amber-300 bg-amber-50 text-amber-950"
                              : "border-dashed border-slate-200 bg-slate-50 text-slate-500"
                          }`}
                        >
                          <strong>
                            Подсказка {h.step} ({h.points} б.):
                          </strong>{" "}
                          {h.text}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Private Host Answer Card */}
                <div className="mt-5 rounded-xl border border-emerald-300 bg-emerald-50/70 p-4">
                  <div className="text-xs font-semibold uppercase tracking-wider text-emerald-900">
                    Секретная карточка ведущего (скрыто от зала до раскрытия)
                  </div>
                  <div className="mt-1 font-display text-lg font-bold text-emerald-950">
                    Ответ: {q.answer}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-emerald-950/90">
                    {q.explanation}
                  </p>
                  {q.sources && q.sources.length > 0 && (
                    <div className="mt-2 text-[11px] text-emerald-900/80">
                      Источники: {q.sources.join(" · ")}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Incoming Team Submissions Queue */}
          <div className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold text-[var(--color-ink)]">
                  Ответили {data.submissions?.length ?? 0} из {data.teams.length}
                </h2>
                <p className="text-[11px] text-[var(--color-ink-muted)]">
                  Горячие клавиши: Пробел — таймер · ← / → — вопрос · R — ответ на проекторе
                </p>
              </div>
              {data.submissions && data.submissions.length > 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => sendAction({ action: "auto_grade_current" })}
                  className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-brass)] px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[var(--color-brass-dark)] disabled:opacity-50"
                >
                  <Check className="h-3.5 w-3.5" />
                  Автопроверка всех
                </button>
              )}
            </div>
            {data.teams.length === 0 ? (
              <p className="mt-2 text-xs text-[var(--color-ink-muted)]">
                Команды ещё не подключились. Код для входа:{" "}
                <strong className="font-mono text-[var(--color-ink)]">{data.code}</strong>
              </p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {data.teams.map((team) => {
                  const sub = data.submissions?.find((s) => s.teamId === team.id);
                  if (!sub) {
                    return (
                      <div
                        key={team.id}
                        className="rounded-xl border border-dashed border-[var(--color-border-warm)] bg-white px-3 py-2.5 text-sm text-[var(--color-ink-muted)]"
                      >
                        <span className="font-semibold text-[var(--color-ink)]">{team.name}</span>
                        {" · "}подключена, ответа ещё нет
                      </div>
                    );
                  }
                  return (
                  <div
                    key={sub.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/40 p-3"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[var(--color-ink)]">
                          {sub.teamName}
                        </span>
                        {sub.betPoints > 0 && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                            Ставка: {sub.betPoints} б.
                          </span>
                        )}
                        <span className="text-[11px] text-[var(--color-ink-muted)]">
                          {sub.answerSeconds !== null ? `${sub.answerSeconds} с` : new Date(sub.submittedAt).toLocaleTimeString("ru-RU")}
                          {sub.isCorrect === true ? " · верно" : sub.isCorrect === false ? " · неверно" : " · ждёт проверки"}
                        </span>
                      </div>
                      <div className="mt-0.5 text-sm text-[var(--color-ink)]">
                        «{sub.answerText}»
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          sendAction({
                            action: "grade_submission",
                            submissionId: sub.id,
                            isCorrect: true,
                          })
                        }
                        className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                          sub.isCorrect === true
                            ? "bg-emerald-700 text-white"
                            : "border border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-50"
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" />
                        Верно
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          sendAction({
                            action: "grade_submission",
                            submissionId: sub.id,
                            isCorrect: false,
                          })
                        }
                        className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                          sub.isCorrect === false
                            ? "bg-rose-600 text-white"
                            : "border border-rose-300 bg-white text-rose-700 hover:bg-rose-50"
                        }`}
                      >
                        <X className="h-3.5 w-3.5" />
                        Неверно
                      </button>
                    </div>
                  </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right: Live Teams Scoreboard */}
        <div className="space-y-5 lg:col-span-5">
          <div className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-6 text-center shadow-sm">
            <h2 className="font-display text-lg font-bold text-[var(--color-ink)]">
              Вход команд по QR
            </h2>
            <p className="mt-1 text-xs text-[var(--color-ink-muted)]">
              Покажите этот код залу или откройте экран проектора. Команде останется только название.
            </p>
            <div className="mt-4 flex justify-center">
              <QuizNightJoinQr code={data.code} size={200} />
            </div>
          </div>
          {data.stats && (
            <div className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-6 shadow-sm">
              <h2 className="font-display text-lg font-bold text-[var(--color-ink)]">
                Кто сейчас впереди
              </h2>
              <div className="mt-4">
                <QuizNightStandings stats={data.stats} showRounds={data.status === "finished" || data.revealedAnswer} />
              </div>
            </div>
          )}
          <div className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-display text-lg font-bold text-[var(--color-ink)]">
                <Trophy className="h-5 w-5 text-[var(--color-brass-dark)]" />
                Турнирная таблица ({data.teams.length})
              </h2>
              <span className="inline-flex items-center gap-1 text-xs text-[var(--color-ink-muted)]">
                <Users className="h-3.5 w-3.5" />
                Live
              </span>
            </div>

            {data.teams.length === 0 ? (
              <p className="mt-3 text-xs text-[var(--color-ink-muted)]">
                Пока нет подключённых команд. Пусть зал отсканирует QR или откроет ссылку с кодом{" "}
                <strong className="font-mono">{data.code}</strong>.
              </p>
            ) : (
              <div className="mt-4 space-y-2.5">
                {data.teams.map((t, idx) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/35 px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-xs font-bold text-[var(--color-brass-dark)]">
                        #{idx + 1}
                      </span>
                      <QuizNightTeamMark name={t.name} color={t.color} emblem={t.emblem} size="sm" />
                      <div>
                        <div className="text-sm font-bold text-[var(--color-ink)]">
                          {t.name}
                        </div>
                        {t.captainName && (
                          <div className="text-[11px] text-[var(--color-ink-muted)]">
                            Капитан: {t.captainName}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          sendAction({
                            action: "adjust_team_score",
                            teamId: t.id,
                            delta: -1,
                          })
                        }
                        className="btn-tactile h-10 w-10 rounded-lg border border-[var(--color-border-warm)] bg-white text-sm font-bold hover:bg-rose-50 lg:h-7 lg:w-7 lg:text-xs"
                      >
                        -1
                      </button>
                      <span className="min-w-[36px] text-center font-display text-lg font-bold text-[var(--color-ink)]">
                        {t.score}
                      </span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          sendAction({
                            action: "adjust_team_score",
                            teamId: t.id,
                            delta: 1,
                          })
                        }
                        className="btn-tactile h-10 w-10 rounded-lg border border-[var(--color-border-warm)] bg-white text-sm font-bold hover:bg-emerald-50 lg:h-7 lg:w-7 lg:text-xs"
                      >
                        +1
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          if (window.confirm(`Убрать команду «${t.name}» из комнаты?`)) {
                            void sendAction({ action: "kick_team", teamId: t.id });
                          }
                        }}
                        className="btn-tactile min-h-10 rounded-lg border border-[var(--color-border-warm)] bg-white px-2 text-xs font-semibold text-[var(--color-ink-muted)]"
                      >
                        Убрать
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {data.hostInstructions && (
            <div className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-5 shadow-sm">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
                Памятка ведущему
              </h3>
              <ul className="mt-2.5 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-[var(--color-ink-muted)]">
                {data.hostInstructions.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
