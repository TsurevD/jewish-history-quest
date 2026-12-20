"use client";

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
  const [showBanner, setShowBanner] = useState(false);

  useEffect(() => {
    if (typeof navigator !== "undefined" && navigator.doNotTrack === "1") {
      return;
    }
    const existing = readCookie(CONSENT_COOKIE);
    if (existing === "accepted") {
      pingDailyVisit();
    } else if (existing !== "declined") {
      setShowBanner(true);
    }
  }, []);

  if (!showBanner) return null;

  return (
    <aside
      aria-label="Согласие на анонимную статистику"
      className="fixed bottom-4 right-4 z-40 w-[min(92vw,23rem)] rounded-2xl border border-[#e5decb] bg-white/95 p-3.5 text-xs text-[#0f1d30] shadow-xl backdrop-blur-sm"
    >
      <div className="flex items-start gap-2.5">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#966819]" />
        <div className="min-w-0 flex-1">
          <div className="font-semibold">Приватная статистика посещений</div>
          <p className="mt-0.5 text-[11px] leading-relaxed text-[#46566b]">
            Мы считаем анонимные визиты без IP, email и отслеживания между сайтами,
            чтобы улучшать игры и подборки.
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                writeConsent("accepted");
                setShowBanner(false);
                pingDailyVisit();
              }}
              className="rounded-lg bg-[#0f1d30] px-3 py-1.5 text-[11px] font-semibold text-amber-100 hover:bg-[#966819]"
            >
              Разрешить
            </button>
            <button
              type="button"
              onClick={() => {
                writeConsent("declined");
                setShowBanner(false);
              }}
              className="rounded-lg border border-[#e5decb] bg-[#f9f7f2] px-3 py-1.5 text-[11px] font-semibold text-[#46566b] hover:text-[#0f1d30]"
            >
              Отклонить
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
