"use client";

import { useEffect, useState } from "react";
import { Share, Smartphone, X } from "lucide-react";

const DISMISS_KEY = "jhq_pwa_hint_dismissed";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function isStandalone() {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    nav.standalone === true
  );
}

function isIos() {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent;
  const iOS = /iPad|iPhone|iPod/.test(ua);
  const iPadOs = window.navigator.platform === "MacIntel" && window.navigator.maxTouchPoints > 1;
  return iOS || iPadOs;
}

export function PwaInstallHint() {
  const [visible, setVisible] = useState(false);
  const [ios, setIos] = useState(false);
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(DISMISS_KEY) === "1") return;
    } catch {
      return;
    }
    if (isStandalone()) return;

    const phone = window.matchMedia("(max-width: 820px)").matches || isIos();
    setIos(isIos());
    if (phone) setVisible(true);

    const onPrompt = (event: Event) => {
      event.preventDefault();
      setDeferred(event as BeforeInstallPromptEvent);
      setVisible(true);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  const dismiss = () => {
    try {
      window.localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // ignore
    }
    setVisible(false);
  };

  const install = async () => {
    if (!deferred) return;
    await deferred.prompt();
    try {
      await deferred.userChoice;
    } catch {
      // ignore
    }
    dismiss();
  };

  if (!visible) return null;

  return (
    <div className="mb-3 rounded-2xl border border-[var(--color-border-warm)] bg-white px-3.5 py-3 text-left shadow-sm">
      <div className="flex items-start gap-2.5">
        <Smartphone className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-brass-dark)]" />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-[var(--color-ink)]">
            Можно открывать квиз как приложение
          </div>
          {ios ? (
            <p className="mt-1 text-sm leading-relaxed text-[var(--color-ink-muted)]">
              На iPhone: нажмите «Поделиться» <Share className="inline h-3.5 w-3.5" /> и выберите
              «На экран Домой». Потом команда вернётся в ту же комнату с иконки.
            </p>
          ) : (
            <p className="mt-1 text-sm leading-relaxed text-[var(--color-ink-muted)]">
              В Chrome откройте меню и выберите «Установить приложение» или «На главный экран».
              Страница откроется на весь экран, как обычное приложение.
            </p>
          )}
          <div className="mt-2.5 flex flex-wrap gap-2">
            {!ios && deferred && (
              <button
                type="button"
                onClick={install}
                className="btn-tactile inline-flex min-h-11 items-center rounded-full bg-[var(--color-ink)] px-4 text-sm font-semibold text-white"
              >
                Установить
              </button>
            )}
            <button
              type="button"
              onClick={dismiss}
              className="btn-tactile inline-flex min-h-11 items-center rounded-full border border-[var(--color-border-warm)] px-4 text-sm font-semibold text-[var(--color-ink)]"
            >
              Понятно
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={dismiss}
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--color-ink-muted)]"
          aria-label="Закрыть подсказку"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
