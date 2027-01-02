"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ShieldCheck, X } from "lucide-react";

const CONSENT_COOKIE = "jhq_analytics_consent";
const DAY_SENT_KEY = "jhq_anon_visit_day";

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
}

function writeConsent(value: "accepted" | "declined") {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${CONSENT_COOKIE}=${value}; Path=/; Max-Age=${60 * 60 * 24 * 180}; SameSite=Lax${secure}`;
}

function pingDailyVisit() {
  try {
    if (typeof navigator !== "undefined" && navigator.doNotTrack === "1") return;
    const today = new Date().toISOString().slice(0, 10);
    if (window.sessionStorage.getItem(DAY_SENT_KEY) === today) return;
    window.sessionStorage.setItem(DAY_SENT_KEY, today);
    void fetch("/api/analytics/visit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ consent: true }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Never break user browsing.
  }
}

export function AnalyticsConsentBeacon() {
  const pathname = usePathname();
  const hideOnLiveQuiz = /^\/quiz-night\/(play|host|screen)(\/|$)/.test(pathname);
  const [showBanner, setShowBanner] = useState(false);

  useEffect(() => {
    if (hideOnLiveQuiz) return;
    if (typeof navigator !== "undefined" && navigator.doNotTrack === "1") {
      return;
    }
    const existing = readCookie(CONSENT_COOKIE);
    if (existing === "accepted") {
      pingDailyVisit();
    } else if (existing !== "declined") {
      setShowBanner(true);
    }
  }, [hideOnLiveQuiz]);

  if (hideOnLiveQuiz || !showBanner) return null;

  return (
    <aside
      aria-label="Согласие на анонимную статистику"
      className="fixed inset-x-3 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-30 rounded-2xl border border-[#e5decb] bg-white p-3 text-sm text-[#132030] shadow-lg lg:inset-x-auto lg:bottom-4 lg:right-4 lg:w-[min(92vw,24rem)]"
    >
      <div className="flex items-start gap-2.5">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#966819]" />
        <div className="min-w-0 flex-1">
          <div className="font-semibold">Можно считать анонимные визиты?</div>
          <p className="mt-0.5 text-sm leading-relaxed text-[#3D4C5E]">
            Без IP и без почты. Это помогает понять, какие игры открывают чаще.
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                writeConsent("accepted");
                setShowBanner(false);
                pingDailyVisit();
              }}
              className="min-h-11 rounded-lg bg-[#132030] px-4 text-sm font-semibold text-white"
            >
              Разрешить
            </button>
            <button
              type="button"
              onClick={() => {
                writeConsent("declined");
                setShowBanner(false);
              }}
              className="min-h-11 rounded-lg border border-[#e5decb] bg-[#f9f7f2] px-4 text-sm font-semibold text-[#132030]"
            >
              Не нужно
            </button>
          </div>
        </div>
        <button
          type="button"
          aria-label="Закрыть уведомление"
          onClick={() => {
            writeConsent("declined");
            setShowBanner(false);
          }}
          className="rounded-lg p-1 text-[#46566b] hover:bg-[#f9f7f2]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </aside>
  );
}
