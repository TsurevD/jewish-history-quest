"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Clock, Trophy, Users } from "lucide-react";
import { QuizNightJoinQr } from "@/components/QuizNightJoinQr";
import { isAbortError, qnFetch } from "@/lib/quiz-night-client";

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
  teams: Array<{ id: string; name: string; score: number }>;
  submissionsCount: number;
}

export function QuizNightScreenClient({ code }: { code: string }) {
  const [data, setData] = useState<ScreenSnapshot | null>(null);
  const [remainingSec, setRemainingSec] = useState(0);
  const [missing, setMissing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const dataRef = useRef<ScreenSnapshot | null>(null);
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
    load();
    if (missing) return;
    const id = setInterval(load, 2000);
    return () => clearInterval(id);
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

  if (missing) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center px-4 text-center">
        <h1 className="font-display text-3xl font-bold text-[var(--color-ink)]">Комната не найдена</h1>
        <p className="mt-3 text-base leading-relaxed text-[var(--color-ink-muted)]">
          Код {code} не открыл квиз. Такого кода нет или комната уже закрыта. Проверьте код у ведущего.
        </p>
        <a href="/quiz-night" className="mt-5 inline-flex min-h-12 items-center rounded-xl bg-[var(--color-brass)] px-5 text-base font-semibold text-white">
          К странице Квиз-найт
        </a>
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
            className="mt-4 inline-flex min-h-12 items-center rounded-xl bg-[var(--color-brass)] px-5 text-base font-semibold text-white"
          >
            Попробовать снова
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-[82vh] bg-gradient-to-b from-[#0F1A2C] via-[#132238] to-[#1A2D4A] px-4 py-8 text-white sm:px-8">
      <div className="mx-auto max-w-7xl">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/15 pb-5">
          <div>
            <div className="text-xs font-semibold uppercase tracking-widest text-amber-300">
              Jewish History Quiz · Квиз-найт
            </div>
            <h1 className="mt-1 font-display text-2xl font-bold sm:text-3xl">
              {data.title}
            </h1>
          </div>

          <div className="flex items-center gap-4">
            <div className="rounded-2xl border border-amber-300/40 bg-amber-400/15 px-5 py-2.5 text-center">
              <div className="text-[10px] uppercase tracking-wider text-amber-200">
                Код входа
              </div>
              <div className="font-mono text-2xl font-bold tracking-widest text-amber-100">
                {data.code}
              </div>
            </div>

            <div
              className={`flex items-center gap-2 rounded-2xl border px-5 py-2.5 font-mono text-3xl font-bold ${
                remainingSec <= 10 && data.timerEndsAt
                  ? "border-rose-400 bg-rose-500/20 text-rose-200"
                  : "border-white/20 bg-white/10 text-white"
              }`}
            >
              <Clock className="h-6 w-6 text-amber-300" />
              {remainingSec}с
            </div>
          </div>
        </div>

        {/* Main Screen Body */}
        <div className="mt-8 grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-8">
            {data.status === "lobby" ? (
              <div className="rounded-3xl border border-white/15 bg-white/5 p-6 text-center sm:p-10">
                <div className="text-sm uppercase tracking-widest text-amber-300">
                  Ожидание старта квиза
                </div>
                <h2 className="mt-3 font-display text-4xl font-bold">
                  Наведите камеру на QR-код
                </h2>
                <p className="mt-3 text-lg text-slate-300">
                  Команда попадёт в комнату сразу — останется только вписать название.
                </p>
                <div className="mt-6 flex justify-center">
                  <QuizNightJoinQr code={data.code} size={280} tone="dark" />
                </div>
                <div className="mt-6 inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm">
                  <Users className="h-4 w-4 text-amber-300" />
                  Команд в зале: <strong>{data.teams.length}</strong>
                </div>
              </div>
            ) : data.status === "finished" ? (
              <div className="rounded-3xl border border-amber-300/40 bg-amber-400/10 p-10 text-center">
                <Trophy className="mx-auto h-16 w-16 text-amber-300" />
                <h2 className="mt-4 font-display text-4xl font-bold">
                  Итоги квиза!
                </h2>
                {data.teams[0] && (
                  <p className="mt-3 text-2xl text-amber-200">
                    Победитель: <strong>{data.teams[0].name}</strong> ({data.teams[0].score} б.)
                  </p>
                )}
              </div>
            ) : (
              data.currentRound &&
              data.currentQuestion && (
                <div className="rounded-3xl border border-white/15 bg-white/5 p-6 sm:p-9">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-amber-300">
                    <span className="font-semibold uppercase tracking-wider">
                      Раунд {data.currentRound.roundNumber} · {data.currentRound.title}
                    </span>
                    <span>
                      Вопрос {data.currentQuestionIndex + 1} /{" "}
                      {data.currentRound.totalQuestionsInRound} · Принято ответов:{" "}
                      {data.submissionsCount}
                    </span>
                  </div>

                  <h2 className="mt-5 font-display text-2xl font-bold leading-snug sm:text-4xl">
                    {data.currentQuestion.prompt}
                  </h2>

                  {data.currentQuestion.options && (
                    <div className="mt-6 grid gap-3 sm:grid-cols-2">
                      {data.currentQuestion.options.map((opt, idx) => (
                        <div
                          key={idx}
                          className="rounded-2xl border border-white/15 bg-white/10 px-5 py-4 text-lg"
                        >
                          <span className="mr-2 font-mono font-bold text-amber-300">
                            {["A", "B", "C", "D"][idx]})
                          </span>
                          {opt}
                        </div>
                      ))}
                    </div>
                  )}

                  {data.currentQuestion.hints && (
                    <div className="mt-6 space-y-3">
                      {data.currentQuestion.hints.map((h) => (
                        <div
                          key={h.step}
                          className="rounded-2xl border border-amber-300/35 bg-amber-400/10 px-5 py-3.5 text-base text-amber-100"
                        >
                          <strong className="text-amber-300">
                            Улика {h.step} ({h.points} б.):
                          </strong>{" "}
                          {h.text}
                        </div>
                      ))}
                    </div>
                  )}

                  {data.revealedAnswer && data.currentQuestion.answer && (
                    <div className="mt-7 rounded-2xl border border-emerald-400/50 bg-emerald-500/20 p-6">
                      <div className="text-xs font-semibold uppercase tracking-widest text-emerald-300">
                        Правильный ответ
                      </div>
                      <div className="mt-1 font-display text-3xl font-bold text-white">
                        {data.currentQuestion.answer}
                      </div>
                      {data.currentQuestion.explanation && (
                        <p className="mt-2 text-base leading-relaxed text-emerald-100">
                          {data.currentQuestion.explanation}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )
            )}
          </div>

          {/* Live Standings Column */}
          <div className="lg:col-span-4">
            {data.status !== "lobby" && data.status !== "finished" && (
              <div className="mb-5 rounded-3xl border border-white/15 bg-white/5 p-5 text-center">
                <div className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                  Поздний вход
                </div>
                <div className="mt-3 flex justify-center">
                  <QuizNightJoinQr code={data.code} size={148} tone="dark" />
                </div>
              </div>
            )}
            <div className="rounded-3xl border border-white/15 bg-white/5 p-6">
              <div className="flex items-center gap-2 font-display text-xl font-bold text-amber-200">
                <Trophy className="h-5 w-5" />
                Турнирная таблица
              </div>

              {data.teams.length === 0 ? (
                <p className="mt-4 text-sm text-slate-300">Ожидаем команды...</p>
              ) : (
                <div className="mt-4 space-y-2.5">
                  {data.teams.map((t, idx) => (
                    <div
                      key={t.id}
                      className={`flex items-center justify-between rounded-2xl px-4 py-3 ${
                        idx === 0
                          ? "border border-amber-300/50 bg-amber-400/20"
                          : "bg-white/10"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-sm font-bold text-amber-300">
                          #{idx + 1}
                        </span>
                        <span className="text-base font-semibold">{t.name}</span>
                      </div>
                      <span className="font-display text-2xl font-bold text-white">
                        {t.score}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
