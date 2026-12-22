"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Headphones,
  Music,
  Pause,
  Play,
  RotateCcw,
  Shuffle,
  Sparkles,
  Trophy,
  Volume2,
  XCircle,
} from "lucide-react";
import type { KlezmerQuizPack } from "@/lib/klezmer-quizzes";
import { gaEvent } from "@/lib/gtag";
import { useRubricProgress } from "@/lib/use-rubric-progress";

const LETTERS = ["A", "B", "C", "D"] as const;

interface KlezmerQuizClientProps {
  packs: KlezmerQuizPack[];
}

export function KlezmerQuizClient({ packs }: KlezmerQuizClientProps) {
  const { recordAnswer } = useRubricProgress();
  const [activePack, setActivePack] = useState<KlezmerQuizPack | null>(null);
  const [questionIdx, setQuestionIdx] = useState(0);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);

  // Audio controls for musical questions
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  // Optional timer per question
  const [timerEnabled, setTimerEnabled] = useState(true);
  const [timeLeft, setTimeLeft] = useState(30);

  const question = activePack ? activePack.questions[questionIdx] : null;
  const answered = selectedIdx !== null || (timerEnabled && timeLeft === 0);
  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;

  const syncDuration = () => {
    const d = audioRef.current?.duration;
    if (d !== undefined && Number.isFinite(d) && d > 0) {
      setDuration(d);
    }
  };

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    if (audioRef.current) {
      audioRef.current.load();
    }
  }, [question?.id]);

  // Countdown timer
  useEffect(() => {
    if (!activePack || !question || finished || !timerEnabled || selectedIdx !== null) return;
    if (timeLeft <= 0) return;
    const id = window.setInterval(() => {
      setTimeLeft((t) => (t > 0 ? t - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [activePack, question, finished, timerEnabled, selectedIdx, timeLeft]);

  const stopAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
  };

  const startPack = (pack: KlezmerQuizPack) => {
    stopAudio();
    gaEvent("game_started", {
      game_mode: "klezmer_quiz",
      pack_id: pack.id.startsWith("random-") ? pack.title : pack.id,
      planned_questions: pack.questions.length,
    });
    setActivePack(pack);
    setQuestionIdx(0);
    setSelectedIdx(null);
    setScore(0);
    setFinished(false);
    setTimeLeft(pack.timerSeconds);
  };

  const startRandomAudioRound = () => {
    const pool = packs.flatMap((p) => p.questions).filter((q) => Boolean(q.audioSrc));
    const shuffled = [...pool].sort(() => Math.random() - 0.5).slice(0, 10);
    startPack({
      id: `random-${Date.now()}`,
      title: "Случайный мега-раунд (10 мелодий)",
      subtitle: "Микс из всех 40 аудио-вопросов",
      description: "Случайная выборка из 10 архивных клезмерских мелодий для живой игры.",
      badge: "Случайный микс",
      hasAudio: true,
      timerSeconds: 30,
      questions: shuffled,
    });
  };

  const handleSelect = (idx: number) => {
    if (!question || answered) return;
    setSelectedIdx(idx);
    gaEvent("question_answered", {
      game_mode: "klezmer_quiz",
      pack_id: activePack?.title,
      question_position: questionIdx + 1,
      is_correct: idx === question.correctIndex,
      answer_result: idx === question.correctIndex ? "correct" : "wrong",
    });
    if (idx === question.correctIndex) {
      setScore((s) => s + 1);
    }
    recordAnswer("klezmer", question.id, idx === question.correctIndex, { selectedIndex: idx });
  };

  const handleNext = () => {
    if (!activePack) return;
    stopAudio();
    if (selectedIdx === null && question) {
      gaEvent("question_answered", {
        game_mode: "klezmer_quiz",
        pack_id: activePack.title,
        question_position: questionIdx + 1,
        is_correct: false,
        answer_result: "timeout",
      });
    }
    if (questionIdx + 1 >= activePack.questions.length) {
      gaEvent("game_completed", {
        game_mode: "klezmer_quiz",
        pack_id: activePack.title,
        score,
        correct_answers: score,
        planned_questions: activePack.questions.length,
      });
      setFinished(true);
    } else {
      setQuestionIdx((i) => i + 1);
      setSelectedIdx(null);
      setTimeLeft(activePack.timerSeconds);
    }
  };

  const toggleAudio = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      audio.play().catch(() => {
        audio.load();
        audio.play().catch(() => {});
      });
    } else {
      audio.pause();
    }
  };

  const formatTime = (s: number) => {
    if (!Number.isFinite(s) || s < 0) return "0:00";
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${sec < 10 ? "0" : ""}${sec}`;
  };

  // Lobby: choose one of the 3 klezmer quizzes
  if (!activePack) {
    return (
      <div className="space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)] p-4 sm:px-6">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={startRandomAudioRound}
              className="btn-tactile inline-flex items-center gap-2 rounded-xl bg-[var(--color-brass)] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[var(--color-brass-dark)]"
            >
              <Shuffle className="h-3.5 w-3.5" />
              Случайный мега-раунд (10 мелодий)
            </button>
            <div className="flex items-center gap-1.5 text-sm text-[var(--color-ink-muted)]">
              <Clock className="h-4 w-4 text-[var(--color-brass-dark)]" />
              <span>Таймер (25–35 сек):</span>
            </div>
          </div>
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

        <div className="grid gap-5 md:grid-cols-3">
          {packs.map((pack, idx) => (
            <div
              key={pack.id}
              className="flex flex-col justify-between rounded-2xl border border-[var(--color-border-warm)] bg-white/80 p-6 shadow-[var(--shadow-card)] transition-transform hover:-translate-y-0.5"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-brass-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--color-brass-dark)]">
                    {pack.hasAudio ? <Headphones className="h-3.5 w-3.5" /> : <Sparkles className="h-3.5 w-3.5" />}
                    {pack.badge}
                  </span>
                  <span className="font-mono text-xs text-[var(--color-ink-muted)]">
                    Раунд {idx + 1}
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
                onClick={() => startPack(pack)}
                className="btn-tactile mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--color-ink)] px-4 py-3 text-sm font-semibold text-white hover:bg-[var(--color-brass-dark)]"
              >
                <Play className="h-4 w-4" />
                Начать квиз
              </button>
            </div>
          ))}
        </div>

        <div className="flex justify-center pt-2">
          <Link
            href="/klezmer"
            className="inline-flex items-center gap-2 rounded-full border border-[var(--color-border-warm)] bg-white/80 px-5 py-2.5 text-sm font-semibold text-[var(--color-ink)] hover:bg-[var(--color-brass-soft)]"
          >
            <Music className="h-4 w-4 text-[var(--color-brass-dark)]" />
            Перейти к фонотеке и истории клезмера
          </Link>
        </div>
      </div>
    );
  }

  // Results screen
  if (finished) {
    const total = activePack.questions.length;
    const pct = Math.round((score / total) * 100);
    const rank =
      pct >= 88
        ? "Маэстро клезмерской капеллы"
        : pct >= 63
          ? "Знаток золотого века"
          : pct >= 38
            ? "Ценитель штетл-мелодий"
            : "Ученик капеллы";

    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)] p-6 text-center shadow-[var(--shadow-card)] sm:p-10">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--color-brass)] text-white shadow-sm">
          <Trophy className="h-7 w-7" />
        </div>
        <div className="mt-4 text-xs font-semibold uppercase tracking-widest text-[var(--color-brass-dark)]">
          {activePack.title} · Завершено
        </div>
        <h2 className="mt-2 font-display text-3xl font-bold text-[var(--color-ink)]">
          {score} из {total} ({pct}%)
        </h2>
        <p className="mt-2 text-base font-medium text-[var(--color-ink-muted)]">
          Ваш титул: <strong className="text-[var(--color-ink)]">{rank}</strong>
        </p>

        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => startPack(activePack)}
            className="btn-tactile inline-flex items-center gap-2 rounded-xl bg-[var(--color-ink)] px-5 py-3 text-sm font-semibold text-white hover:bg-[var(--color-brass-dark)]"
          >
            <RotateCcw className="h-4 w-4" />
            Пройти ещё раз
          </button>
          <button
            type="button"
            onClick={() => {
              stopAudio();
              setActivePack(null);
            }}
            className="btn-tactile inline-flex items-center gap-2 rounded-xl border border-[var(--color-border-warm)] bg-white px-5 py-3 text-sm font-semibold text-[var(--color-ink)] hover:bg-[var(--color-brass-soft)]"
          >
            Выбрать другой квиз
          </button>
        </div>
      </div>
    );
  }

  if (!question) return null;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {/* Top status bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => {
            stopAudio();
            setActivePack(null);
          }}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
        >
          <ArrowLeft className="h-4 w-4" />
          Все клезмер-квизы
        </button>

        <div className="flex items-center gap-3 text-xs font-semibold">
          <span className="rounded-full bg-[var(--color-brass-soft)] px-3 py-1 text-[var(--color-brass-dark)]">
            Вопрос {questionIdx + 1} / {activePack.questions.length}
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

      {/* Progress bar */}
      <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--color-border-warm)]/60">
        <div
          className="h-full rounded-full bg-[var(--color-brass)] transition-all"
          style={{ width: `${((questionIdx + (answered ? 1 : 0)) / activePack.questions.length) * 100}%` }}
        />
      </div>

      {/* Question Card */}
      <div className="rounded-2xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)] p-5 shadow-[var(--shadow-card)] sm:p-8">
        <div className="flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--color-brass-dark)]">
          <span>{activePack.title}</span>
          <span>Сложность: {question.difficulty}</span>
        </div>

        <h2 className="mt-3 font-display text-xl font-bold leading-snug text-[var(--color-ink)] sm:text-2xl">
          {question.prompt}
        </h2>

        {/* Audio Player inside Question */}
        {question.audioSrc && (
          <div className="mt-5 rounded-xl border border-[var(--color-border-warm)] bg-white/85 p-4">
            <audio
              ref={audioRef}
              key={question.id}
              src={question.audioSrc}
              preload="auto"
              onTimeUpdate={() => {
                setCurrentTime(audioRef.current?.currentTime ?? 0);
                syncDuration();
              }}
              onLoadedMetadata={syncDuration}
              onDurationChange={syncDuration}
              onCanPlay={syncDuration}
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              onEnded={() => setIsPlaying(false)}
            />
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={toggleAudio}
                className="btn-tactile flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--color-ink)] text-white hover:bg-[var(--color-brass-dark)]"
                aria-label={isPlaying ? "Пауза" : "Включить фрагмент"}
              >
                {isPlaying ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5 translate-x-0.5" />}
              </button>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between text-xs font-medium text-[var(--color-ink-muted)]">
                  <span className="inline-flex items-center gap-1.5">
                    <Volume2 className="h-3.5 w-3.5 text-[var(--color-brass-dark)]" />
                    {isPlaying ? "Звучит архивная запись..." : "Нажмите Play, чтобы прослушать мелодию"}
                  </span>
                  <span className="font-mono">
                    {safeDuration > 0
                      ? `${formatTime(currentTime)} / ${formatTime(safeDuration)}`
                      : formatTime(currentTime)}
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max={safeDuration > 0 ? safeDuration : 75}
                  step="0.5"
                  value={Math.min(currentTime, safeDuration > 0 ? safeDuration : 75)}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    if (audioRef.current && Number.isFinite(next)) {
                      audioRef.current.currentTime = next;
                      setCurrentTime(next);
                    }
                  }}
                  aria-label="Перемотка аудио"
                  className="mt-2 h-1.5 w-full cursor-pointer accent-[var(--color-brass)]"
                />
              </div>
            </div>
          </div>
        )}

        {/* Answer Options */}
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
                key={opt}
                type="button"
                disabled={answered}
                onClick={() => handleSelect(idx)}
                className={`flex items-start gap-3 rounded-xl border p-4 text-left text-sm font-medium transition-all ${cls}`}
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[var(--color-parchment)] font-mono text-xs font-bold text-[var(--color-ink)] ring-1 ring-[var(--color-border-warm)]">
                  {LETTERS[idx]}
                </span>
                <span className="flex-1 leading-snug">{opt}</span>
                {answered && isCorrect && <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />}
                {answered && isSelected && !isCorrect && <XCircle className="h-5 w-5 shrink-0 text-red-500" />}
              </button>
            );
          })}
        </div>

        {/* Explanation & Next */}
        {answered && (
          <div className="mt-6 rounded-xl border border-[var(--color-border-warm)] bg-white/90 p-4 sm:p-5">
            <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-brass-dark)]">
              {selectedIdx === question.correctIndex
                ? "Верно!"
                : selectedIdx === null
                  ? "Время вышло"
                  : "Историческая справка"}
            </div>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-ink-muted)]">
              {question.explanation}
            </p>
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={handleNext}
                className="btn-tactile inline-flex items-center gap-2 rounded-xl bg-[var(--color-ink)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-brass-dark)]"
              >
                {questionIdx + 1 >= activePack.questions.length ? "Показать результат" : "Следующий вопрос"}
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
