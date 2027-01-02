"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { playJoinUrl, shortPlayUrl } from "@/lib/quiz-night-client";

export function QuizNightJoinQr({
  code,
  size = 240,
  tone = "light",
  showUrl = true,
}: {
  code: string;
  size?: number;
  tone?: "light" | "dark";
  showUrl?: boolean;
}) {
  const [src, setSrc] = useState<string | null>(null);
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const url = origin ? playJoinUrl(origin, code) : "";

  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    QRCode.toDataURL(url, {
      width: size,
      margin: 1,
      errorCorrectionLevel: "M",
      color: { dark: "#132030", light: "#ffffff" },
    })
      .then((dataUrl) => {
        if (!cancelled) setSrc(dataUrl);
      })
      .catch(() => {
        if (!cancelled) setSrc(null);
      });
    return () => {
      cancelled = true;
    };
  }, [url, size]);

  const muted = tone === "dark" ? "text-slate-300" : "text-[var(--color-ink-muted)]";
  const strong = tone === "dark" ? "text-amber-200" : "text-[var(--color-ink)]";

  return (
    <div className="flex flex-col items-center text-center">
      <div
        className={`rounded-2xl bg-white p-3 shadow-sm ${
          tone === "dark" ? "ring-1 ring-white/20" : "border border-[var(--color-border-warm)]"
        }`}
      >
        {src ? (
          <img
            src={src}
            alt={`QR-код для входа в комнату ${code}`}
            width={size}
            height={size}
            className="h-auto w-full max-w-full"
            style={{ width: size, height: size }}
          />
        ) : (
          <div
            className="flex items-center justify-center text-xs text-[var(--color-ink-muted)]"
            style={{ width: size, height: size }}
          >
            Готовим QR…
          </div>
        )}
      </div>
      {showUrl && origin && (
        <p className={`mt-3 break-all font-mono ${tone === "dark" ? "text-base" : "text-xs"} ${muted}`}>
          {shortPlayUrl(origin, code)}
        </p>
      )}
      <p className={`mt-1 text-sm ${muted}`}>
        Код комнаты: <span className={`font-mono text-lg font-bold tracking-widest ${strong}`}>{code}</span>
      </p>
    </div>
  );
}
