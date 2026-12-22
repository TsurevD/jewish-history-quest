"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

interface MonthlyStatus {
  window: {
    yearMonth: string;
    open: boolean;
    forced: boolean;
    opensAt: string;
    closesAt: string;
  };
  attempt: {
    status: string;
    won: boolean;
    prizeGranted: boolean;
    bonusXp: number;
  } | null;
  prize: { label: string; status: string } | null;
}

export function MonthlyWheelBanner({
  onStartMonthly,
}: {
  onStartMonthly?: () => void;
}) {
  const [status, setStatus] = useState<MonthlyStatus | null>(null);

  useEffect(() => {
    fetch("/api/wheel/monthly", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setStatus(data as MonthlyStatus);
      })
      .catch(() => {});
  }, []);

  if (!status) return null;

  const opens = new Date(status.window.opensAt).toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "long",
  });

  return (
    <div className="mx-auto mb-6 max-w-4xl rounded-2xl border border-[var(--color-brass)]/40 bg-[var(--color-parchment)] p-5">
      <div className="text-xs font-semibold uppercase tracking-widest text-[var(--color-brass-dark)]">
        Поле чудес месяца
      </div>
      {status.prize ? (
        <p className="mt-2 text-sm text-[var(--color-ink)]">
          Вы выиграли приз: <strong>{status.prize.label}</strong>
          {status.attempt?.bonusXp ? ` и ${status.attempt.bonusXp} XP` : ""}. Награда сохранена в профиле для будущей подписки.
        </p>
      ) : status.attempt ? (
        <p className="mt-2 text-sm text-[var(--color-ink)]">
          Попытка этого месяца уже использована
          {status.attempt.won ? " — победа засчитана." : "."} Следующее «Поле чудес месяца» откроется в конце следующего месяца.
        </p>
      ) : status.window.open ? (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-[var(--color-ink)]">
            Суперфинал открыт: только сложные слова 4–5 уровня, одна попытка в календарный месяц.
            Победа даёт +1 бесплатный месяц Pro и бонусный XP.
            {status.window.forced ? " Сейчас включён тестовый режим." : ""}
          </p>
          {onStartMonthly ? (
            <button
              type="button"
              onClick={onStartMonthly}
              className="rounded-xl bg-[var(--color-ink)] px-4 py-2 text-xs font-semibold text-white"
            >
              Играть финал месяца
            </button>
          ) : (
            <Link
              href="/wheel?monthly=1"
              className="rounded-xl bg-[var(--color-ink)] px-4 py-2 text-xs font-semibold text-white"
            >
              Играть финал месяца
            </Link>
          )}
        </div>
      ) : (
        <p className="mt-2 text-sm text-[var(--color-ink-muted)]">
          Следующее «Поле чудес месяца» откроется {opens}. В финале — только сложные задания и одна попытка.
        </p>
      )}
    </div>
  );
}
