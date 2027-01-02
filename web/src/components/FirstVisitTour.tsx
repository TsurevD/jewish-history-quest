"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const STORAGE_KEY = "jhq_first_visit_tour_v1";

const STEPS = [
  {
    title: "Это квиз про еврейскую историю",
    body: "Здесь короткие вопросы про людей, традиции и Израиль. Играть можно сразу, без регистрации.",
  },
  {
    title: "Как играть",
    body: "Нажмите вариант ответа. Мы сразу скажем, верно ли это, и коротко объясним. Потом будет следующий вопрос.",
  },
  {
    title: "Баллы и ранг",
    body: "За верные ответы копятся баллы. Ранг — это звание, которое растёт вместе с баллами. Сохранить прогресс можно после игры.",
  },
];

export function FirstVisitTour() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const skipTour = /^\/quiz-night\/(play|host|screen)(\/|$)/.test(pathname);

  useEffect(() => {
    if (skipTour) return;
    try {
      if (window.localStorage.getItem(STORAGE_KEY) === "1") return;
      setOpen(true);
    } catch {
      // If storage is blocked, skip the tour rather than nag.
    }
  }, [skipTour]);

  if (skipTour) return null;

  const close = () => {
    try {
      window.localStorage.setItem(STORAGE_KEY, "1");
    } catch {
      // ignore
    }
    setOpen(false);
  };

  if (!open) return null;
  const current = STEPS[step];

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-[#132030]/45 p-4 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="tour-title">
      <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
        <p className="text-sm font-semibold text-[var(--color-brass-dark)]">
          Шаг {step + 1} из {STEPS.length}
        </p>
        <h2 id="tour-title" className="mt-2 font-display text-2xl font-bold text-[var(--color-ink)]">
          {current.title}
        </h2>
        <p className="mt-2 text-base leading-relaxed text-[var(--color-ink)]">{current.body}</p>
        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          {step < STEPS.length - 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s + 1)}
              className="btn-tactile inline-flex min-h-12 flex-1 items-center justify-center rounded-xl bg-[var(--color-brass)] px-4 text-base font-semibold text-white"
            >
              Дальше
            </button>
          ) : (
            <button
              type="button"
              onClick={close}
              className="btn-tactile inline-flex min-h-12 flex-1 items-center justify-center rounded-xl bg-[var(--color-brass)] px-4 text-base font-semibold text-white"
            >
              Понятно, начать
            </button>
          )}
          <button
            type="button"
            onClick={close}
            className="btn-tactile inline-flex min-h-12 items-center justify-center rounded-xl border border-[var(--color-border-warm)] px-4 text-base font-semibold"
          >
            Пропустить
          </button>
        </div>
      </div>
    </div>
  );
}
