"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Play, Sparkles } from "lucide-react";
import {
  DAILY_QUIZ_FORMATS,
  DEFAULT_DAILY_QUIZ_FORMATS,
  normalizeDailyQuizFormats,
} from "@/lib/daily-quiz-formats";

const LS_KEY = "jhq_daily_quiz_formats_v1";

export function DailyQuizGuestClient() {
  const [formats, setFormats] = useState<string[]>([...DEFAULT_DAILY_QUIZ_FORMATS]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(LS_KEY);
      if (raw) setFormats(normalizeDailyQuizFormats(JSON.parse(raw)));
    } catch {
      // ignore
    }
  }, []);

  function toggle(id: string) {
    setFormats((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      const normalized = next.length > 0 ? next : [...DEFAULT_DAILY_QUIZ_FORMATS];
      try {
        window.localStorage.setItem(LS_KEY, JSON.stringify(normalized));
      } catch {
        // ignore
      }
      return normalized;
    });
  }

  async function startDaily() {
    setBusy(true);
    setErr(null);
    try {
      window.localStorage.setItem(LS_KEY, JSON.stringify(formats));
    } catch {
      // ignore
    }
    window.location.href = `/play?mode=daily`;
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-10 sm:px-6">
      <div className="text-center">
        <Sparkles className="mx-auto h-10 w-10 text-[var(--color-brass)]" />
        <h1 className="mt-4 font-display text-3xl font-bold text-[var(--color-ink)]">
          Мой дневной квиз
        </h1>
        <p className="mt-2 text-sm text-[var(--color-ink-muted)]">
          10 заданий в день. Гости играют со стандартным миксом; войдите, чтобы сохранить свои форматы.
        </p>
      </div>

      <div className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-5">
        <h2 className="font-display text-lg font-bold text-[var(--color-ink)]">Форматы на сегодня</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {DAILY_QUIZ_FORMATS.map((f) => {
            const active = formats.includes(f.id) || (f.id === "classic" && formats.includes("quiz"));
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => toggle(f.id)}
                aria-pressed={active}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? "border-[var(--color-ink)] bg-[var(--color-ink)] text-white"
                    : "border-[var(--color-border-warm)] bg-[var(--color-parchment)] text-[var(--color-ink)]"
                }`}
              >
                {f.labelRu}
              </button>
            );
          })}
        </div>
        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => void startDaily()}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--color-ink)] px-5 py-2.5 text-sm font-semibold text-white"
          >
            <Play className="h-4 w-4" />
            Начать дневной квиз
          </button>
          <Link
            href="/profile"
            className="inline-flex items-center rounded-xl border border-[var(--color-border-warm)] bg-white px-5 py-2.5 text-sm font-semibold text-[var(--color-ink)]"
          >
            Войти и сохранить форматы
          </Link>
        </div>
        {err && <p className="mt-3 text-xs text-red-700">{err}</p>}
      </div>
    </div>
  );
}
