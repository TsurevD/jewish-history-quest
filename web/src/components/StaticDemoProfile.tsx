"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Gamepad2, Trophy, User } from "lucide-react";

const PROGRESS_KEY = "jhq_static_demo_progress_v1";
const COLLECTION_KEY = "jhq_static_demo_collection_v1";

export function StaticDemoProfile() {
  const [progress, setProgress] = useState({ games: 0, score: 0, correct: 0, cards: 0 });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(PROGRESS_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      const cards = JSON.parse(localStorage.getItem(COLLECTION_KEY) || "[]");
      setProgress({
        games: Number(parsed.games || 0),
        score: Number(parsed.score || 0),
        correct: Number(parsed.correct || 0),
        cards: Array.isArray(cards) ? cards.length : 0,
      });
    } catch {
      /* ignore */
    }
  }, []);

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <div className="rounded-3xl border border-[var(--color-border-warm)] bg-white p-8 shadow-[var(--shadow-card)]">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--color-ink)] text-amber-200">
          <User className="h-7 w-7" />
        </div>
        <h1 className="mt-4 text-center font-display text-3xl font-bold text-[var(--color-ink)]">Кабинет гостя</h1>
        <p className="mt-2 text-center text-sm text-[var(--color-ink-muted)]">
          Это статическое демо Jewish History Quiz на GitHub Pages. Прогресс квиза и открытые карточки сохраняются в
          браузере, без сервера и регистрации.
        </p>
        <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: "партий", value: progress.games },
            { label: "очков", value: progress.score },
            { label: "верных", value: progress.correct },
            { label: "карточек", value: progress.cards },
          ].map((item) => (
            <div key={item.label} className="rounded-2xl bg-[var(--color-parchment)] px-3 py-4 text-center">
              <div className="font-display text-2xl font-bold text-[var(--color-ink)]">{item.value}</div>
              <div className="text-xs text-[var(--color-ink-muted)]">{item.label}</div>
            </div>
          ))}
        </div>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link
            href="/play"
            className="btn-tactile inline-flex items-center gap-2 rounded-xl bg-[var(--color-ink)] px-5 py-2.5 text-sm font-semibold text-white"
          >
            <Gamepad2 className="h-4 w-4" />
            Играть в квиз
          </Link>
          <Link
            href="/personalities"
            className="inline-flex items-center gap-2 rounded-xl border border-[var(--color-border-warm)] px-5 py-2.5 text-sm font-semibold text-[var(--color-ink)]"
          >
            <Trophy className="h-4 w-4" />
            Открыть базу личностей
          </Link>
        </div>
      </div>
    </div>
  );
}
