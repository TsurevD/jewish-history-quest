"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { STARTER_QUESTIONS } from "@/lib/home-content";
import { gaEvent } from "@/lib/gtag";

const LETTERS = ["А", "Б", "В", "Г"];

export function HomeStarterQuiz() {
  const questions = STARTER_QUESTIONS;
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [done, setDone] = useState(false);

  const question = questions[index];
  const answered = selected !== null;
  const showPhoto = Boolean(question.photoSrc) && answered;

  const progressLabel = useMemo(() => `Вопрос ${Math.min(index + 1, questions.length)} из ${questions.length}`, [index, questions.length]);

  const pick = (optionIndex: number) => {
    if (answered || done) return;
    if (index === 0 && selected === null) gaEvent("home_play_start", { source: "starter_quiz" });
    setSelected(optionIndex);
    if (optionIndex === question.correctIndex) setScore((s) => s + 1);
  };

  const next = () => {
    if (index + 1 >= questions.length) {
      gaEvent("home_starter_completed", { score });
      setDone(true);
      return;
    }
    setIndex((i) => i + 1);
    setSelected(null);
  };

  if (done) {
    return (
      <div id="starter-quiz" className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-5 sm:p-7">
        <p className="text-sm font-semibold text-[var(--color-brass-dark)]">Короткий квиз закончен</p>
        <h2 className="mt-2 font-display text-3xl font-bold text-[var(--color-ink)]">
          {score} из {questions.length}
        </h2>
        <p className="mt-2 text-base leading-relaxed text-[var(--color-ink-muted)]">
          Это были три простых вопроса. Дальше можно сыграть полную партию: 10 вопросов, без таймера.
        </p>
        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          <Link
            href="/play?mode=classic"
            className="btn-tactile inline-flex min-h-12 items-center justify-center rounded-xl bg-[var(--color-brass)] px-5 text-base font-semibold text-white"
          >
            Сыграть полную партию
          </Link>
          <button
            type="button"
            onClick={() => {
              setIndex(0);
              setSelected(null);
              setScore(0);
              setDone(false);
            }}
            className="btn-tactile inline-flex min-h-12 items-center justify-center rounded-xl border border-[var(--color-border-warm)] px-5 text-base font-semibold"
          >
            Пройти эти 3 вопроса ещё раз
          </button>
        </div>
      </div>
    );
  }

  return (
    <div id="starter-quiz" className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-5 shadow-[var(--shadow-card)] sm:p-7">
      <div className="flex items-center justify-between gap-3 text-sm font-semibold text-[var(--color-ink-muted)]">
        <span>Попробуйте прямо здесь · {question.topic}</span>
        <span className="text-[var(--color-brass-dark)]">{progressLabel}</span>
      </div>

      {showPhoto && question.photoSrc ? (
        <figure className="mt-4 overflow-hidden rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]">
          <img
            src={question.photoSrc}
            alt={question.photoAlt ?? ""}
            width={960}
            height={540}
            className="max-h-52 w-full object-contain object-top"
          />
          {question.photoCaption && (
            <figcaption className="px-3 py-2 text-sm text-[var(--color-ink-muted)]">{question.photoCaption}</figcaption>
          )}
        </figure>
      ) : question.photoSrc ? (
        <p className="mt-4 rounded-xl bg-[var(--color-parchment)] px-3 py-3 text-sm text-[var(--color-ink-muted)]">
          Фото откроется после ответа, чтобы снимок не подсказывал имя.
        </p>
      ) : null}

      <h2 className="mt-4 font-display text-xl font-bold leading-snug text-[var(--color-ink)] sm:text-2xl">
        {question.prompt}
      </h2>

      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        {question.options.map((option, optionIndex) => {
          let cls = "border-[var(--color-border-warm)] bg-[var(--color-parchment)] text-[var(--color-ink)]";
          if (answered) {
            if (optionIndex === question.correctIndex) cls = "border-emerald-600 bg-emerald-50 text-emerald-950";
            else if (optionIndex === selected) cls = "border-rose-400 bg-rose-50 text-rose-950";
            else cls = "border-[var(--color-border-warm)] bg-white text-[var(--color-ink-muted)]";
          }
          return (
            <button
              key={option}
              type="button"
              onClick={() => pick(optionIndex)}
              disabled={answered}
              className={`btn-tactile flex min-h-12 items-center gap-3 rounded-xl border px-3 py-3 text-left text-base font-medium ${cls}`}
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-sm font-bold">
                {LETTERS[optionIndex]}
              </span>
              {option}
            </button>
          );
        })}
      </div>

      {answered && (
        <div className="mt-4 rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)] p-4" aria-live="polite">
          <p className="text-base font-semibold text-[var(--color-ink)]">
            {selected === question.correctIndex ? "Верно." : `Пока нет. Правильный ответ: ${question.options[question.correctIndex]}.`}
          </p>
          <p className="mt-1 text-base leading-relaxed text-[var(--color-ink)]">{question.explanation}</p>
          <button
            type="button"
            onClick={next}
            className="btn-tactile mt-4 inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-[var(--color-ink)] px-5 text-base font-semibold text-white sm:w-auto"
          >
            {index + 1 >= questions.length ? "Посмотреть результат" : "Следующий вопрос"}
          </button>
        </div>
      )}

      {!answered && (
        <p className="mt-4 text-sm text-[var(--color-ink-muted)]">Нажмите вариант — сразу покажем объяснение. Регистрация не нужна.</p>
      )}
    </div>
  );
}
