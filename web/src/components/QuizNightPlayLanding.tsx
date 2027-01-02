"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PwaInstallHint } from "@/components/PwaInstallHint";
import { readLastRoomCode } from "@/lib/quiz-night-client";

export function QuizNightPlayLanding() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const last = readLastRoomCode();
    if (last) {
      router.replace(`/quiz-night/play/${last}`);
      return;
    }
    setReady(true);
  }, [router]);

  if (!ready) {
    return (
      <div className="mx-auto max-w-md px-4 py-12 text-center text-sm text-[var(--color-ink-muted)]">
        Возвращаем команду в комнату…
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md px-4 py-8">
      <PwaInstallHint />
      <form
        className="card-surface rounded-3xl p-6"
        onSubmit={(e) => {
          e.preventDefault();
          const next = code.trim().toUpperCase();
          if (next.length >= 4) router.push(`/quiz-night/play/${next}`);
        }}
      >
        <h1 className="font-display text-2xl font-bold text-[var(--color-ink)]">
          Войти в командный квиз
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--color-ink-muted)]">
          Введите код с экрана ведущего или отсканируйте QR. Если вы уже играли на этом
          телефоне, комната откроется сама.
        </p>
        <label htmlFor="room-code" className="mt-5 block text-sm font-semibold text-[var(--color-ink)]">
          Код комнаты
        </label>
        <input
          id="room-code"
          name="roomCode"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          maxLength={8}
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          autoComplete="off"
          enterKeyHint="go"
          placeholder="ABC123"
          className="mt-1 h-12 w-full rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/50 px-3.5 font-mono text-lg font-bold tracking-widest uppercase focus:border-[var(--color-brass)] focus:bg-white focus:outline-none"
        />
        <button
          type="submit"
          disabled={code.trim().length < 4}
          className="btn-tactile mt-5 min-h-12 w-full rounded-full bg-[var(--color-brass)] text-base font-semibold text-white disabled:opacity-50"
        >
          Продолжить
        </button>
      </form>
    </div>
  );
}
