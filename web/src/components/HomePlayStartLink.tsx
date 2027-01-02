"use client";

import { gaEvent } from "@/lib/gtag";

export function HomePlayStartLink() {
  return (
    <a
      href="#starter-quiz"
      onClick={() => gaEvent("home_play_start", { source: "home_cta" })}
      className="btn-tactile inline-flex min-h-12 items-center justify-center rounded-xl bg-[var(--color-brass)] px-6 text-base font-semibold text-white"
    >
      Сыграть 3 вопроса
    </a>
  );
}
