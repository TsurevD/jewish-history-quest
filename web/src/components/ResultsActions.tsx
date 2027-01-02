"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { buildShareText, shareLinks } from "@/lib/share-result";
import { gaEvent } from "@/lib/gtag";

export function ResultsActions({
  scoreLabel,
  detail,
  playAgainHref = "/play",
}: {
  scoreLabel: string;
  detail: string;
  playAgainHref?: string;
}) {
  const [guest, setGuest] = useState(true);
  const [copied, setCopied] = useState(false);
  const [url, setUrl] = useState("https://jewishquiz.gtags.link/play");

  useEffect(() => {
    setUrl(window.location.origin + "/play");
    fetch("/api/auth/me")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setGuest(!data?.user))
      .catch(() => setGuest(true));
  }, []);

  const text = buildShareText({ scoreLabel, detail, url });
  const links = shareLinks(text, url);

  const share = async () => {
    gaEvent("quiz_result_shared", { channel: "share" });
    try {
      if (navigator.share) {
        await navigator.share({ title: "Jewish History Quiz", text, url });
        return;
      }
    } catch {
      // Fall through to copy.
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="mt-8 w-full space-y-4 text-left">
      <div className="rounded-2xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)] p-4">
        <h3 className="font-display text-xl font-bold text-[var(--color-ink)]">Что дальше</h3>
        <p className="mt-1 text-base text-[var(--color-ink-muted)]">
          Можно сыграть ещё раз, выбрать другую игру или сохранить результат.
        </p>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <button
            type="button"
            onClick={share}
            className="btn-tactile inline-flex min-h-12 items-center justify-center rounded-xl bg-[var(--color-ink)] px-5 text-base font-semibold text-white"
          >
            {copied ? "Текст скопирован" : "Поделиться результатом"}
          </button>
          <a
            href={links.whatsapp}
            onClick={() => gaEvent("quiz_result_shared", { channel: "whatsapp" })}
            target="_blank"
            rel="noreferrer"
            className="btn-tactile inline-flex min-h-12 items-center justify-center rounded-xl border border-[var(--color-border-warm)] bg-white px-5 text-base font-semibold text-[var(--color-ink)]"
          >
            Отправить в WhatsApp
          </a>
          <a
            href={links.telegram}
            onClick={() => gaEvent("quiz_result_shared", { channel: "telegram" })}
            target="_blank"
            rel="noreferrer"
            className="btn-tactile inline-flex min-h-12 items-center justify-center rounded-xl border border-[var(--color-border-warm)] bg-white px-5 text-base font-semibold text-[var(--color-ink)]"
          >
            Отправить в Telegram
          </a>
          <Link
            href={playAgainHref}
            className="btn-tactile inline-flex min-h-12 items-center justify-center rounded-xl border border-[var(--color-border-warm)] bg-white px-5 text-base font-semibold text-[var(--color-ink)]"
          >
            Выбрать другую игру
          </Link>
        </div>
      </div>

      {guest && (
        <div className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-4">
          <h3 className="font-display text-xl font-bold text-[var(--color-ink)]">Сохраните свои баллы</h3>
          <p className="mt-1 text-base leading-relaxed text-[var(--color-ink-muted)]">
            Сейчас результат хранится только в этом браузере. Войдите через Google — это один шаг, без оплаты.
            Баллы, карточки и ранг перенесутся в ваш кабинет.
          </p>
          <Link
            href="/profile"
            onClick={() => gaEvent("guest_signup_clicked")}
            className="btn-tactile mt-4 inline-flex min-h-12 items-center justify-center rounded-xl bg-[var(--color-brass)] px-5 text-base font-semibold text-white"
          >
            Войти и сохранить прогресс
          </Link>
        </div>
      )}
    </div>
  );
}
