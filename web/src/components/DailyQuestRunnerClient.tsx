"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, Play, Sparkles, XCircle } from "lucide-react";
import type { PublicDailyPackage } from "@/lib/personal-game-director";
import type { ScheduleEvaluation } from "@/lib/daily-quest-schedule";

export function DailyQuestRunnerClient({
  initialPackage,
  initialReason = null,
  initialSchedule = null,
}: {
  initialPackage: PublicDailyPackage | null;
  initialReason?: "SUBSCRIPTION_NOT_ACTIVE" | "NOT_SCHEDULED_TODAY" | null;
  initialSchedule?: ScheduleEvaluation | null;
}) {
  const [pkg, setPkg] = useState<PublicDailyPackage | null>(initialPackage);
  const [reason, setReason] = useState<string | null>(initialReason);
  const [schedule, setSchedule] = useState<ScheduleEvaluation | null>(initialSchedule);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function generateToday(preview = false) {
    setBusy(true);
    setErr(null);
    const res = await fetch(preview ? "/api/daily-quest/today?preview=1" : "/api/daily-quest/today");
    const out = await res.json();
    setBusy(false);
    if (!res.ok) {
      setErr(out.error || "Ошибка");
      return;
    }
    if (!out.package) {
      setReason(out.reason ?? null);
      setSchedule(out.schedule ?? null);
      if (out.reason !== "NOT_SCHEDULED_TODAY") {
        setErr("Сначала активируйте подписку ниже.");
      }
      return;
    }
    setReason(null);
    setSchedule(out.package.deliveryMeta?.schedule ?? null);
    setPkg(out.package);
  }

  async function answerTask(taskId: string, selectedIndex: number) {
    if (!pkg) return;
    setBusy(true);
    setErr(null);
    const res = await fetch("/api/daily-quest/today", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "answer",
        packageId: pkg.id,
        taskId,
        selectedIndex,
      }),
    });
    const out = await res.json();
    setBusy(false);
    if (!res.ok) {
      setErr(out.error || "Ошибка проверки ответа");
      return;
    }
    setPkg(out.package);
  }

  if (!pkg) {
    if (reason === "NOT_SCHEDULED_TODAY" && schedule) {
      return (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--color-border-warm)] bg-white p-5">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--color-brass-dark)]">
              <Sparkles className="h-3.5 w-3.5" />
              Сегодня выходной по вашему расписанию
            </div>
            <p className="mt-1 text-xs text-[var(--color-ink-muted)]">
              Локальная дата ({schedule.timezone}): <strong>{schedule.userLocalDay}</strong>. Следующий запланированный пакет: <strong>{schedule.nextScheduledLocalDay}</strong> ({schedule.frequency}).
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => generateToday(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-brass)] bg-[var(--color-parchment)] px-4 py-2 text-xs font-semibold text-[var(--color-ink)]"
          >
            <Play className="h-3.5 w-3.5" />
            Открыть превью вне расписания
          </button>
          {err && <div className="w-full text-xs text-red-700">{err}</div>}
        </div>
      );
    }

    return (
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--color-brass)]/40 bg-white p-5">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--color-brass-dark)]">
            <Sparkles className="h-3.5 w-3.5" />
            Подборка на сегодня
          </div>
          <p className="mt-1 text-xs text-[var(--color-ink-muted)]">
            Активируйте программу ниже и нажмите кнопку, чтобы собрать сегодняшнюю подборку из подтверждённого контента.
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => generateToday(false)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-ink)] px-4 py-2 text-xs font-semibold text-white"
        >
          <Play className="h-3.5 w-3.5" />
          Открыть сегодняшний квест
        </button>
        {err && <div className="w-full text-xs text-red-700">{err}</div>}
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-[var(--color-brass)]/50 bg-white p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wide text-[var(--color-brass-dark)]">
            Пакет дня · {pkg.dayUtc}
          </div>
          <div className="font-display text-xl font-bold text-[var(--color-ink)]">
            Выполнено {pkg.completedCount} / {pkg.totalTasks} · Верно {pkg.correctCount}
          </div>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-xs font-semibold ${
            pkg.status === "completed"
              ? "bg-emerald-100 text-emerald-800"
              : "bg-amber-100 text-amber-800"
          }`}
        >
          {pkg.status}
        </span>
      </div>

      {pkg.deliveryMeta?.languageFallbackUsed && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Запрошен язык <strong>{pkg.deliveryMeta.languageRequested.toUpperCase()}</strong>, фактически выдано на{" "}
            <strong>{pkg.deliveryMeta.languageDelivered.toUpperCase()}</strong>.{" "}
            {pkg.deliveryMeta.languageFallbackReason}
          </span>
        </div>
      )}

      {pkg.deliveryMeta?.unsupportedRequestedFormats?.length > 0 && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Неподдерживаемые в «Дневном квесте» форматы не были подменены викториной:{" "}
            <span className="font-mono">{pkg.deliveryMeta.unsupportedRequestedFormats.join(", ")}</span>.
          </span>
        </div>
      )}

      {pkg.shortfallCount > 0 && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{pkg.shortfallReason}</span>
        </div>
      )}

      {err && <div className="text-xs text-red-700">{err}</div>}

      <div className="space-y-3">
        {pkg.items.map((item, idx) => {
          const res = pkg.results[item.taskId];
          return (
            <div
              key={item.taskId}
              className="rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/50 p-4 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--color-ink-muted)]">
                <span>
                  #{idx + 1} · {item.era} · {item.category} · D{item.difficulty}
                </span>
                <span className="font-mono">{item.format}</span>
              </div>
              <div className="text-sm font-semibold text-[var(--color-ink)]">{item.question}</div>
              <div className="grid gap-2 sm:grid-cols-2">
                {item.options.map((opt, optIdx) => {
                  let cls =
                    "border-[var(--color-border-warm)] bg-white text-[var(--color-ink)] hover:border-[var(--color-brass)]";
                  if (res) {
                    if (optIdx === res.correctOptionIndex) {
                      cls = "border-emerald-400 bg-emerald-50 text-emerald-900";
                    } else if (optIdx === res.selectedIndex && !res.isCorrect) {
                      cls = "border-red-300 bg-red-50 text-red-900";
                    }
                  }
                  return (
                    <button
                      key={`${item.taskId}-${optIdx}`}
                      type="button"
                      disabled={busy || Boolean(res)}
                      onClick={() => answerTask(item.taskId, optIdx)}
                      className={`rounded-xl border px-3 py-2 text-left text-xs font-medium transition ${cls}`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
              {res && (
                <div className="flex items-start gap-1.5 text-xs text-[var(--color-ink-muted)]">
                  {res.isCorrect ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  ) : (
                    <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                  )}
                  <span>{res.explanation}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
