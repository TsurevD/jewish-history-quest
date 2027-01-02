"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { QuizNightJoinQr } from "@/components/QuizNightJoinQr";
import { QuizNightStandings, type QuizNightStatsView } from "@/components/QuizNightStandings";
import { QuizNightTeamMark } from "@/components/QuizNightTeamMark";
import { isAbortError, qnFetch, quizNightPollMs } from "@/lib/quiz-night-client";
import {
  playQuizNightCue,
  readQuizNightSound,
  writeQuizNightSound,
} from "@/lib/quiz-night-sound";

interface ScreenSnapshot {
  code: string;
  title: string;
  status: string;
  currentQuestionIndex: number;
  revealedAnswer: boolean;
  timerEndsAt: string | null;
  timerDurationSec: number;
  currentRound: {
    roundNumber: number;
    title: string;
    subtitle: string;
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
  teams: Array<{
    id: string;
    name: string;
    score: number;
    color?: string | null;
    emblem?: string | null;
  }>;
  submissionsCount: number;
  stats: QuizNightStatsView | null;
}

export function QuizNightScreenClient({ code }: { code: string }) {
  const [data, setData] = useState<ScreenSnapshot | null>(null);
  const [remainingSec, setRemainingSec] = useState(0);
  const [missing, setMissing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [soundOn, setSoundOn] = useState(true);
  const dataRef = useRef<ScreenSnapshot | null>(null);
  const prevTeams = useRef(0);
  const prevReveal = useRef(false);
  const prevStatus = useRef<string | null>(null);
  const warned = useRef(false);
  dataRef.current = data;

  const load = useCallback(async () => {
    try {
      const res = await qnFetch(`/api/quiz-night/rooms/${code}?view=screen`);
      if (res.status === 404) {
        setMissing(true);
        setLoadError(null);
        return;
      }
      if (res.ok) {
        setMissing(false);
        setLoadError(null);
        setData(await res.json());
      }
    } catch (err) {
      if (!dataRef.current) {
        setLoadError(
          isAbortError(err)
            ? "Комната не отвечает. Проверьте код и обновите экран."
            : "Нет связи с комнатой. Проверьте интернет."
        );
      }
    }
  }, [code]);

  useEffect(() => {
    setSoundOn(readQuizNightSound());
  }, []);

  useEffect(() => {
    load();
    if (missing) return;
    const id = setInterval(() => {
      if (quizNightPollMs(dataRef.current?.status, "screen") > 0) void load();
    }, 2000);
    const onVis = () => {
      if (!document.hidden) void load();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [load, missing]);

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

  useEffect(() => {
    if (!data) return;
    if (data.teams.length > prevTeams.current && prevTeams.current > 0) {
      playQuizNightCue("join");
    }
    prevTeams.current = data.teams.length;
    if (data.revealedAnswer && !prevReveal.current) playQuizNightCue("reveal");
    prevReveal.current = data.revealedAnswer;
    if (data.status === "finished" && prevStatus.current !== "finished") {
      playQuizNightCue("win");
    }
    prevStatus.current = data.status;
  }, [data]);

  useEffect(() => {
    if (remainingSec === 10 && data?.timerEndsAt && !warned.current) {
      warned.current = true;
      playQuizNightCue("tick");
    }
    if (remainingSec > 10) warned.current = false;
  }, [remainingSec, data?.timerEndsAt]);

  if (missing) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center px-4 text-center">
        <h1 className="font-display text-3xl font-bold text-[var(--color-ink)]">Комната не найдена</h1>
        <p className="mt-3 text-base leading-relaxed text-[var(--color-ink-muted)]">
          Код {code} не открыл квиз. Такого кода нет или комната уже закрыта. Проверьте код у ведущего.
        </p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex min-h-[75vh] flex-col items-center justify-center px-4 text-center text-[var(--color-ink)]">
        <p>{loadError ?? `Подключаемся к комнате ${code}…`}</p>
        {loadError && (
          <button
            type="button"
            onClick={() => {
              setLoadError(null);
              void load();
            }}
            className="mt-4 inline-flex min-h-12 items-center rounded-xl bg-[var(--color-ink)] px-5 text-base font-semibold text-white"
          >
            Попробовать снова
          </button>
        )}
      </div>
    );
  }

  const urgent = Boolean(data.timerEndsAt) && remainingSec <= 10;
  const stateKey = `${data.status}-${data.currentQuestion?.id ?? "none"}-${data.revealedAnswer ? "reveal" : "ask"}`;

  return (
    <div className="min-h-screen bg-[var(--color-parchment)] text-[var(--color-ink)]">
      <div className="relative overflow-hidden border-b border-[var(--color-border-warm)]">
        <img
          src="/media/photo-quiz/israel/02-declaration-1948.webp"
          alt=""
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-[0.12]"
        />
        <div className="relative mx-auto flex max-w-7xl flex-wrap items-end justify-between gap-4 px-6 py-5">
          <div>
            <p className="text-sm font-semibold text-[var(--color-brass-dark)]">Jewish History Quiz</p>
            <h1 className="mt-1 font-display text-3xl font-bold sm:text-4xl">{data.title}</h1>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                const next = !soundOn;
                setSoundOn(next);
                writeQuizNightSound(next);
              }}
              className="inline-flex h-12 w-12 items-center justify-center rounded-xl border border-[var(--color-border-warm)] bg-white"
              aria-label={soundOn ? "Выключить звук" : "Включить звук"}
            >
              {soundOn ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
            </button>
            <div className="rounded-2xl border border-[var(--color-border-warm)] bg-white px-5 py-2 text-center">
              <div className="text-xs text-[var(--color-ink-muted)]">Код входа</div>
              <div className="font-mono text-3xl font-bold tracking-widest">{data.code}</div>
            </div>
            {data.status === "live" && data.timerEndsAt && (
              <div
                className={`min-w-[7.5rem] rounded-2xl px-5 py-2 text-center font-display text-5xl font-bold tabular-nums ${
                  urgent ? "bg-[#8c3a3a] text-white" : "bg-[var(--color-ink)] text-white"
                }`}
              >
                {remainingSec}
              </div>
            )}
          </div>
        </div>
      </div>

      <div key={stateKey} className="qn-enter mx-auto grid max-w-7xl gap-6 px-6 py-6 lg:grid-cols-12">
        <div className={data.status === "finished" ? "lg:col-span-12" : "lg:col-span-8"}>
          {data.status === "lobby" ? (
            <div className="rounded-3xl border border-[var(--color-border-warm)] bg-white p-8 text-center">
              <h2 className="font-display text-5xl font-bold">Наведите камеру на QR-код</h2>
              <p className="mt-3 text-xl text-[var(--color-ink-muted)]">
                Команда попадёт в комнату сразу. Останется только название.
              </p>
              <div className="mt-6 flex justify-center">
                <QuizNightJoinQr code={data.code} size={300} />
              </div>
              <div className="mt-8 grid gap-3 sm:grid-cols-2">
                {data.teams.map((team) => (
                  <div
                    key={team.id}
                    className="qn-join flex items-center gap-3 rounded-2xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)] px-4 py-3 text-left"
                  >
                    <QuizNightTeamMark name={team.name} color={team.color} emblem={team.emblem} />
                    <span className="text-xl font-semibold">{team.name}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : data.status === "finished" ? (
            <div className="rounded-3xl border border-[var(--color-border-warm)] bg-white p-8">
              <h2 className="text-center font-display text-5xl font-bold">Итоги квиза</h2>
              {data.stats?.standings?.length ? (
                <div className="mt-6 grid items-end gap-4 sm:grid-cols-3">
                  {[data.stats.standings[1], data.stats.standings[0], data.stats.standings[2]]
                    .filter(Boolean)
                    .map((row) => (
                      <div
                        key={row!.teamId}
                        className={`rounded-2xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)] p-4 text-center ${
                          row!.place === 1 ? "sm:order-2 sm:pb-8" : row!.place === 2 ? "sm:order-1" : "sm:order-3"
                        }`}
                      >
                        <div className="font-display text-4xl font-bold">{row!.place}</div>
                        <div className="mt-2 text-xl font-semibold">{row!.name}</div>
                        <div className="mt-1 text-2xl font-bold">{row!.score} б.</div>
                      </div>
                    ))}
                </div>
              ) : null}
              {data.stats && (
                <div className="mt-6 grid gap-3 sm:grid-cols-2">
                  {data.stats.rounds
                    .filter((round) => round.answered > 0)
                    .map((round) => (
                      <div key={round.roundNumber} className="rounded-2xl border border-[var(--color-border-warm)] px-4 py-3">
                        <div className="font-semibold">
                          Раунд {round.roundNumber}. {round.title}
                        </div>
                        <div className="mt-1 text-sm text-[var(--color-ink-muted)]">
                          {round.winners.length
                            ? `Победитель: ${round.winners.join(", ")} · ${round.winnerPoints} б.`
                            : "Победитель ещё не определён"}
                          {round.percentCorrect !== null ? ` · верных ${round.percentCorrect}%` : ""}
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>
          ) : (
            data.currentRound &&
            data.currentQuestion && (
              <div className="rounded-3xl border border-[var(--color-border-warm)] bg-white p-6">
                <div className="flex flex-wrap items-baseline justify-between gap-2 text-lg text-[var(--color-ink-muted)]">
                  <span>
                    Раунд {data.currentRound.roundNumber} · {data.currentRound.title}
                  </span>
                  <span>
                    Вопрос {data.currentQuestionIndex + 1} / {data.currentRound.totalQuestionsInRound}
                    {" · "}
                    ответили {data.submissionsCount} из {data.teams.length}
                  </span>
                </div>
                {data.revealedAnswer && data.currentQuestion.answer && (
                  <div className="mt-5 rounded-2xl border border-emerald-300 bg-emerald-50 p-6">
                    <div className="text-sm font-semibold text-emerald-900">Правильный ответ</div>
                    <div className="mt-1 font-display text-5xl font-bold text-emerald-950">
                      {data.currentQuestion.answer}
                    </div>
                    {data.stats?.correctTeams && data.stats.correctTeams.length > 0 && (
                      <p className="mt-3 text-xl text-emerald-950">
                        Верно ответили: {data.stats.correctTeams.join(", ")}
                      </p>
                    )}
                  </div>
                )}
                <h2 className={`mt-4 font-display font-bold leading-tight ${data.revealedAnswer ? "text-2xl" : "text-3xl sm:text-5xl"}`}>
                  {data.currentQuestion.prompt}
                </h2>
                {data.currentQuestion.options && !data.revealedAnswer && (
                  <div className="mt-6 grid gap-3 sm:grid-cols-2">
                    {data.currentQuestion.options.map((opt, idx) => (
                      <div
                        key={idx}
                        className="rounded-2xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)] px-5 py-4 text-2xl"
                      >
                        <span className="mr-2 font-bold text-[var(--color-brass-dark)]">
                          {["A", "B", "C", "D"][idx]}
                        </span>
                        {opt}
                      </div>
                    ))}
                  </div>
                )}
                {data.currentQuestion.hints && (
                  <div className="mt-6 space-y-3">
                    {data.currentQuestion.hints.map((h) => (
                      <div key={h.step} className="rounded-2xl bg-[var(--color-parchment)] px-5 py-3 text-xl">
                        <strong>Улика {h.step}.</strong> {h.text}
                      </div>
                    ))}
                  </div>
                )}
                {data.revealedAnswer && data.currentQuestion.explanation && (
                  <p className="mt-4 line-clamp-3 text-lg leading-relaxed text-[var(--color-ink-muted)]">
                    {data.currentQuestion.explanation}
                  </p>
                )}
              </div>
            )
          )}
        </div>

        <aside className={`lg:col-span-4 ${data.status === "finished" ? "hidden" : ""}`}>
          {data.status === "live" && !data.revealedAnswer && (
            <div className="mb-5 rounded-3xl border border-[var(--color-border-warm)] bg-white p-5 text-center">
              <p className="text-sm font-semibold text-[var(--color-ink-muted)]">Поздний вход</p>
              <div className="mt-3 flex justify-center">
                <QuizNightJoinQr code={data.code} size={180} />
              </div>
            </div>
          )}
          {data.revealedAnswer && data.stats && (
            <div className="mb-5 rounded-3xl border border-[var(--color-border-warm)] bg-white p-5">
              <h2 className="font-display text-2xl font-bold">Положение после вопроса</h2>
              <div className="mt-4">
                <QuizNightStandings stats={data.stats} />
              </div>
            </div>
          )}
          <div className={`rounded-3xl border border-[var(--color-border-warm)] bg-white p-5 ${data.revealedAnswer ? "hidden" : ""}`}>
            <h2 className="font-display text-2xl font-bold">Турнирная таблица</h2>
            {data.stats?.leader && (
              <p className="mt-2 text-base text-[var(--color-ink-muted)]">
                Лидирует {data.stats.leader.name}
                {data.stats.leader.leadBy > 0 ? ` · отрыв ${data.stats.leader.leadBy} б.` : ""}
              </p>
            )}
            <div className="mt-4 space-y-2">
              {data.teams.length === 0 ? (
                <p className="text-[var(--color-ink-muted)]">Ожидаем команды...</p>
              ) : (
                (data.stats?.standings ?? data.teams.map((team, idx) => ({
                  place: idx + 1,
                  teamId: team.id,
                  name: team.name,
                  score: team.score,
                }))).map((row) => {
                  const team = data.teams.find((t) => t.id === row.teamId);
                  return (
                    <div
                      key={row.teamId}
                      className="qn-join flex items-center justify-between rounded-2xl border border-[var(--color-border-warm)] px-3 py-2"
                    >
                      <div className="flex items-center gap-3">
                        <span className="w-6 font-mono text-sm font-bold text-[var(--color-brass-dark)]">
                          {row.place}
                        </span>
                        <QuizNightTeamMark
                          name={row.name}
                          color={team?.color}
                          emblem={team?.emblem}
                          size="sm"
                        />
                        <span className="text-lg font-semibold">{row.name}</span>
                      </div>
                      <span className="font-display text-2xl font-bold">{row.score}</span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
