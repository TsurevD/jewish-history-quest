"use client";

import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  Clock,
  MapPin,
  Play,
  RotateCcw,
  Shuffle,
  Trophy,
  X,
  XCircle,
  ZoomIn,
} from "lucide-react";
import type { PhotoQuizPack } from "@/lib/photo-quizzes";
import { gaEvent } from "@/lib/gtag";
import { useRubricProgress } from "@/lib/use-rubric-progress";
import { GameRulesNote } from "@/components/GameRulesNote";
import { ResultsActions } from "@/components/ResultsActions";

const LETTERS = ["A", "B", "C", "D"] as const;

interface PhotoQuizClientProps {
  packs: PhotoQuizPack[];
}

export function PhotoQuizClient({ packs }: PhotoQuizClientProps) {
  const { progress, recordAnswer } = useRubricProgress();
  const [activePack, setActivePack] = useState<PhotoQuizPack | null>(null);
  const [questionIdx, setQuestionIdx] = useState(0);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);
  const [zoomOpen, setZoomOpen] = useState(false);

  const [timerEnabled, setTimerEnabled] = useState(true);
  const [timeLeft, setTimeLeft] = useState(30);
  const [sectionFilter, setSectionFilter] = useState<"all" | "moments" | "classic">("all");

  const question = activePack ? activePack.questions[questionIdx] : null;
  const answered = selectedIdx !== null || (timerEnabled && timeLeft === 0);

  useEffect(() => {
    if (!activePack || !question || finished || !timerEnabled || selectedIdx !== null) return;
    if (timeLeft <= 0) return;
    const id = window.setInterval(() => {
      setTimeLeft((t) => (t > 0 ? t - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [activePack, question, finished, timerEnabled, selectedIdx, timeLeft]);

  const startPack = (pack: PhotoQuizPack) => {
    const unseen = pack.questions.filter((q) => !progress.answeredIds.has(q.id));
    const pool = unseen.length > 0 ? unseen : pack.questions;
    const picked =
      pool.length > 20
        ? [...pool].sort(() => Math.random() - 0.5).slice(0, 15)
        : pool;
    const questions = picked.map((q) => {
      const indexed = q.options.map((text, i) => ({ text, ok: i === q.correctIndex }));
      indexed.sort(() => Math.random() - 0.5);
      return {
        ...q,
        options: indexed.map((x) => x.text),
        correctIndex: indexed.findIndex((x) => x.ok),
      };
    });
    gaEvent("game_started", {
      game_mode: "photo_quiz",
      pack_id: pack.id.startsWith("photo-mix-") ? pack.title : pack.id,
      planned_questions: questions.length,
    });
    setActivePack({ ...pack, questions });
    setQuestionIdx(0);
    setSelectedIdx(null);
    setScore(0);
    setFinished(false);
    setZoomOpen(false);
    setTimeLeft(pack.timerSeconds);
  };

  const startRandomMix = (count = 10) => {
    const all = packs.flatMap((p) => p.questions);
    const unseen = all.filter((q) => !progress.answeredIds.has(q.id));
    const source = unseen.length >= count ? unseen : all;
    const shuffled = [...source].sort(() => Math.random() - 0.5).slice(0, count);
    startPack({
      id: `photo-mix-${count}-${Date.now()}`,
      title: count >= 20 ? "Фото-марафон (20 случайных фото)" : "Случайный фото-микс (10 фото)",
      subtitle: "Места, синагоги, события, артефакты и личности",
      description: `Случайная подборка из ${count} исторических фотографий.`,
      badge: count >= 20 ? "Фото-марафон" : "Случайный микс",
      coverSrc: shuffled[0]?.imageSrc ?? packs[0].coverSrc,
      timerSeconds: 30,
      questions: shuffled,
    });
  };

  const handleSelect = (idx: number) => {
    if (!question || answered) return;
    const ok = idx === question.correctIndex;
    setSelectedIdx(idx);
    gaEvent("question_answered", {
      game_mode: "photo_quiz",
      pack_id: activePack?.title,
      question_position: questionIdx + 1,
      is_correct: ok,
      answer_result: ok ? "correct" : "wrong",
    });
    if (ok) {
      setScore((s) => s + 1);
    }
    recordAnswer("photo-quiz", question.id, ok, { selectedIndex: idx });
  };

  const handleNext = () => {
    if (!activePack) return;
    setZoomOpen(false);
    if (selectedIdx === null && question) {
      gaEvent("question_answered", {
        game_mode: "photo_quiz",
        pack_id: activePack.title,
        question_position: questionIdx + 1,
        is_correct: false,
        answer_result: "timeout",
      });
    }
    if (questionIdx + 1 >= activePack.questions.length) {
      gaEvent("game_completed", {
        game_mode: "photo_quiz",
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

  // Lobby view
  if (!activePack) {
    return (
      <div className="space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)] p-4 sm:px-6">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => startRandomMix(10)}
              className="btn-tactile inline-flex items-center gap-2 rounded-xl bg-[var(--color-brass)] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[var(--color-brass-dark)]"
            >
              <Shuffle className="h-3.5 w-3.5" />
              Случайный микс (10 фото)
            </button>
            <button
              type="button"
              onClick={() => startRandomMix(20)}
              className="btn-tactile inline-flex items-center gap-2 rounded-xl bg-[var(--color-ink)] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[var(--color-brass-dark)]"
            >
              <Camera className="h-3.5 w-3.5" />
              Фото-марафон (20 фото)
            </button>
            <div className="flex items-center gap-1.5 text-sm text-[var(--color-ink-muted)]">
              <Clock className="h-4 w-4 text-[var(--color-brass-dark)]" />
              <span>Таймер (25–30 сек):</span>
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

        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: "all" as const, label: `Все раунды (${packs.length})` },
            { id: "moments" as const, label: `Места и моменты (${packs.filter((p) => p.id.startsWith("moments-")).length})` },
            { id: "classic" as const, label: `Классика и личности (${packs.filter((p) => !p.id.startsWith("moments-")).length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSectionFilter(tab.id)}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                sectionFilter === tab.id
                  ? "bg-[var(--color-ink)] text-white"
                  : "border border-[var(--color-border-warm)] bg-white/80 text-[var(--color-ink-muted)] hover:bg-[var(--color-brass-soft)] hover:text-[var(--color-ink)]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {packs
            .filter((p) =>
              sectionFilter === "all"
                ? true
                : sectionFilter === "moments"
                  ? p.id.startsWith("moments-")
                  : !p.id.startsWith("moments-")
            )
            .map((pack, idx) => (
            <div
              key={pack.id}
              className="group flex flex-col overflow-hidden rounded-2xl border border-[var(--color-border-warm)] bg-white/85 shadow-[var(--shadow-card)] transition-transform hover:-translate-y-0.5"
            >
              <div className="relative h-48 w-full overflow-hidden bg-[#1a2232]">
                <img
                  src={pack.coverSrc}
                  alt={pack.title}
                  loading="lazy"
                  decoding="async"
                  width={960}
                  height={640}
                  onError={(event) => {
                    const img = event.currentTarget;
                    if (img.src.endsWith(".webp")) img.src = img.src.replace(/\.webp$/, ".jpg");
                  }}
                  className="h-full w-full object-contain object-top"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent" />
                <div className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-black/60 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur-sm">
                  <Camera className="h-3.5 w-3.5 text-[var(--color-brass)]" />
                  {pack.badge}
                </div>
                <div className="absolute bottom-3 right-3 rounded-full bg-white/90 px-2.5 py-0.5 font-mono text-xs font-bold text-[var(--color-ink)]">
                  Раунд {idx + 1} · {pack.questions.length} фото
                </div>
              </div>

              <div className="flex flex-1 flex-col justify-between p-5">
                <div>
                  <h2 className="font-display text-xl font-bold text-[var(--color-ink)]">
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
                  className="btn-tactile mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--color-ink)] px-4 py-3 text-sm font-semibold text-white hover:bg-[var(--color-brass-dark)]"
                >
                  <Play className="h-4 w-4" />
                  Начать фото-квиз
                </button>
              </div>
            </div>
          ))}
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
        ? "Хранитель исторического архива"
        : pct >= 63
          ? "Опытный фото-исследователь"
          : pct >= 38
            ? "Любознательный путешественник"
            : "Начинающий архивист";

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
            className="btn-tactile inline-flex min-h-12 items-center gap-2 rounded-xl bg-[var(--color-ink)] px-5 text-base font-semibold text-white"
          >
            <RotateCcw className="h-4 w-4" />
            Пройти ещё раз
          </button>
          <button
            type="button"
            onClick={() => setActivePack(null)}
            className="btn-tactile inline-flex min-h-12 items-center gap-2 rounded-xl border border-[var(--color-border-warm)] bg-white px-5 text-base font-semibold text-[var(--color-ink)]"
          >
            Выбрать другой фото-квиз
          </button>
        </div>
        <ResultsActions scoreLabel={`${score} из ${total}`} detail="Фото-квиз." playAgainHref="/photo-quiz" />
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
          onClick={() => setActivePack(null)}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
        >
          <ArrowLeft className="h-4 w-4" />
          Все фото-квизы
        </button>

        <div className="flex items-center gap-3 text-xs font-semibold">
          <span className="rounded-full bg-[var(--color-brass-soft)] px-3 py-1 text-[var(--color-brass-dark)]">
            Фото {questionIdx + 1} / {activePack.questions.length}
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

      {questionIdx === 0 && !answered && <GameRulesNote mode="photo" />}

      {/* Question Card */}
      <div className="overflow-hidden rounded-2xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)] shadow-[var(--shadow-card)]">
        {/* Archival Photograph Frame */}
        <div className="relative bg-[#141b29]">
          <img
            src={question.imageSrc}
            alt={question.imageAlt}
            loading={questionIdx === 0 ? "eager" : "lazy"}
            decoding="async"
            width={960}
            height={720}
            onError={(event) => {
              const img = event.currentTarget;
              if (img.src.endsWith(".webp")) img.src = img.src.replace(/\.webp$/, ".jpg");
            }}
            onClick={() => setZoomOpen(true)}
            className="mx-auto max-h-[420px] w-full cursor-zoom-in object-contain object-top"
          />
          <button
            type="button"
            onClick={() => setZoomOpen(true)}
            className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-black/65 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm hover:bg-black/80"
          >
            <ZoomIn className="h-3.5 w-3.5" />
            Увеличить
          </button>
          {answered && (
            <div className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-black/70 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-sm">
              <MapPin className="h-3.5 w-3.5 text-[var(--color-brass)]" />
              {question.photoLocation} · {question.photoYear}
            </div>
          )}
        </div>

        <div className="p-5 sm:p-8">
          <div className="flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--color-brass-dark)]">
            <span>{activePack.title}</span>
            <span>Сложность: {question.difficulty}</span>
          </div>

          <h2 className="mt-3 font-display text-xl font-bold leading-snug text-[var(--color-ink)] sm:text-2xl">
            {question.prompt}
          </h2>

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
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-brass-dark)]">
                  {selectedIdx === question.correctIndex
                    ? "Верно!"
                    : selectedIdx === null
                      ? "Время вышло"
                      : "Историческая справка"}
                </span>
                <span className="text-xs text-[var(--color-ink-muted)]">
                  {question.sourceLabel}
                </span>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-[var(--color-ink-muted)]">
                {question.explanation}
              </p>
              <div className="mt-4 flex justify-end">
                <button
                  type="button"
                  onClick={handleNext}
                  className="btn-tactile inline-flex items-center gap-2 rounded-xl bg-[var(--color-ink)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-brass-dark)]"
                >
                  {questionIdx + 1 >= activePack.questions.length ? "Показать результат" : "Следующее фото"}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Lightbox Zoom Modal */}
      {zoomOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          onClick={() => setZoomOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <button
            type="button"
            onClick={() => setZoomOpen(false)}
            className="absolute right-4 top-4 rounded-full bg-white/15 p-2 text-white hover:bg-white/25"
            aria-label="Закрыть"
          >
            <X className="h-6 w-6" />
          </button>
          <img
            src={question.imageSrc}
            alt={question.imageAlt}
            className="max-h-[90vh] max-w-[95vw] rounded-xl object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
