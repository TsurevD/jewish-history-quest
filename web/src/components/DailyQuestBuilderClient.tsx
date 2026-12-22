"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Bell,
  Calendar,
  CheckCircle2,
  PauseCircle,
  PlayCircle,
  Save,
  Sparkles,
  XCircle,
} from "lucide-react";
import {
  ALLOWED_CHANNELS,
  ALLOWED_DAILY_VOLUMES,
  ALLOWED_FREQUENCIES,
  ALLOWED_REPEAT_MODES,
  DAILY_QUEST_FORMATS,
  JHQ_CATEGORIES,
  JHQ_EPOCHS,
  type DailyQuestPreferences,
  type NotificationChannel,
} from "@/lib/daily-quest-constants";

const WEEKDAY_BUTTONS: ReadonlyArray<{ day: number; label: string }> = [
  { day: 1, label: "Пн" },
  { day: 2, label: "Вт" },
  { day: 3, label: "Ср" },
  { day: 4, label: "Чт" },
  { day: 5, label: "Пт" },
  { day: 6, label: "Сб" },
  { day: 0, label: "Вс" },
];

const FREQ_LABELS: Record<string, string> = {
  daily: "Ежедневно",
  weekdays: "По будням",
  weekends: "По выходным",
  "3x_week": "3 раза в неделю",
  weekly: "Раз в неделю",
  custom: "Своё расписание",
};

const REPEAT_LABELS: Record<string, string> = {
  no_repeats: "Без повторов",
  allow_review: "Разрешить повторы",
  spaced_repetition: "Интервальное повторение",
};

const CHANNEL_LABELS: Record<string, string> = {
  in_app: "В приложении (по умолчанию)",
  email: "Email (согласие, без автоотправки)",
  telegram: "Telegram (после подключения)",
  push: "Push-уведомления (согласие)",
};

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  not_configured: { label: "Не активирована", cls: "bg-slate-100 text-slate-700" },
  active: { label: "Активна", cls: "bg-emerald-100 text-emerald-800" },
  paused: { label: "На паузе", cls: "bg-amber-100 text-amber-800" },
  cancelled: { label: "Отменена", cls: "bg-red-100 text-red-700" },
};

export function DailyQuestBuilderClient({
  initialPrefs,
  todaySection,
}: {
  initialPrefs: DailyQuestPreferences;
  todaySection?: React.ReactNode;
}) {
  const [prefs, setPrefs] = useState<DailyQuestPreferences>(initialPrefs);
  const [topicsText, setTopicsText] = useState(initialPrefs.preferredTopics.join(", "));
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  function toggleItem(list: string[], value: string): string[] {
    return list.includes(value) ? list.filter((x) => x !== value) : [...list, value];
  }

  async function savePrefs() {
    setBusy(true);
    setNotice(null);
    const topics = topicsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    try {
      window.localStorage.setItem(
        "jhq_daily_quiz_formats_v1",
        JSON.stringify(prefs.preferredFormats)
      );
    } catch {
      // ignore
    }
    const res = await fetch("/api/daily-quest/preferences", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...prefs, preferredTopics: topics }),
    });
    const out = await res.json();
    setBusy(false);
    if (!res.ok) {
      setNotice({ kind: "err", text: out.error || "Ошибка сохранения" });
      return;
    }
    setPrefs(out);
    setNotice({ kind: "ok", text: "Настройки «Моего дневного квиза» сохранены." });
  }

  async function transition(action: "activate" | "pause" | "resume" | "cancel") {
    setBusy(true);
    setNotice(null);
    // Persist latest edits first if activating
    if (action === "activate") {
      const topics = topicsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      try {
        window.localStorage.setItem(
          "jhq_daily_quiz_formats_v1",
          JSON.stringify(prefs.preferredFormats)
        );
      } catch {
        // ignore
      }
      const saveRes = await fetch("/api/daily-quest/preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...prefs, preferredTopics: topics }),
      });
      if (!saveRes.ok) {
        const err = await saveRes.json().catch(() => ({}));
        setBusy(false);
        setNotice({ kind: "err", text: err.error || "Не удалось сохранить настройки" });
        return;
      }
    }

    const res = await fetch("/api/daily-quest/subscription", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const out = await res.json();
    setBusy(false);
    if (!res.ok) {
      setNotice({ kind: "err", text: out.error || "Не удалось обновить подписку" });
      return;
    }
    setPrefs(out);
    setNotice({ kind: "ok", text: `Статус программы: ${STATUS_BADGE[out.subscriptionStatus]?.label ?? out.subscriptionStatus}.` });
  }

  const badge = STATUS_BADGE[prefs.subscriptionStatus] ?? STATUS_BADGE.not_configured;

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[var(--color-brass-dark)]">
            <Sparkles className="h-3.5 w-3.5" />
            Личная программа обучения
          </div>
          <h1 className="mt-1 font-display text-3xl font-bold text-[var(--color-ink)]">
            Мой дневной квиз
          </h1>
          <p className="mt-1 text-sm text-[var(--color-ink-muted)]">
            Каждый день — 10 заданий. Выберите форматы, эпохи и сложность: сервер соберёт детерминированную подборку.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${badge.cls}`}>
            {badge.label}
          </span>
          <Link
            href="/profile"
            className="rounded-xl border border-[var(--color-border-warm)] bg-white px-3 py-1.5 text-xs font-medium text-[var(--color-ink)] hover:bg-[var(--color-parchment)]"
          >
            ← В кабинет
          </Link>
        </div>
      </div>

      {todaySection}

      {notice && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-medium ${
            notice.kind === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-800"
          }`}
        >
          {notice.text}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Formats */}
        <div className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-5 space-y-3">
          <h2 className="font-display text-lg font-bold text-[var(--color-ink)]">
            1. Игровые форматы
          </h2>
          <p className="text-xs text-[var(--color-ink-muted)]">
            В ежедневный пакет входят только форматы с серверной проверкой и верифицированным пулом. Остальные доступны как отдельные игры ниже.
          </p>
          <div className="flex flex-wrap gap-2">
            {DAILY_QUEST_FORMATS.filter((f) => f.dailyQuestSupported).map((f) => {
              const active = prefs.preferredFormats.includes(f.id);
              return (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    setPrefs((p) => ({
                      ...p,
                      preferredFormats: toggleItem(p.preferredFormats, f.id),
                    }))
                  }
                  className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                    active
                      ? "border-[var(--color-ink)] bg-[var(--color-ink)] text-white"
                      : "border-[var(--color-border-warm)] bg-[var(--color-parchment)] text-[var(--color-ink)] hover:border-[var(--color-brass)]"
                  }`}
                >
                  {f.labelRu}
                </button>
              );
            })}
          </div>
          <div className="space-y-1.5 pt-2 border-t border-[var(--color-border-warm)]/60">
            <div className="text-[11px] font-medium text-[var(--color-ink-muted)]">
              Пока недоступны внутри «Дневного квеста» (играются отдельно, не подменяются викториной):
            </div>
            <div className="flex flex-wrap gap-1.5">
              {DAILY_QUEST_FORMATS.filter((f) => !f.dailyQuestSupported).map((f) => (
                <Link
                  key={f.id}
                  href={f.standaloneHref}
                  className="inline-flex items-center gap-1 rounded-full border border-dashed border-[var(--color-border-warm)] bg-[var(--color-parchment)]/50 px-2.5 py-1 text-[11px] text-[var(--color-ink-muted)] hover:border-[var(--color-brass)] hover:text-[var(--color-ink)]"
                  title="Отдельный режим — пока не поддерживается в ежедневных пакетах"
                >
                  <span>{f.labelRu}</span>
                  <span className="text-[10px] opacity-75">↗ отдельно</span>
                </Link>
              ))}
            </div>
          </div>
        </div>

        {/* Volume, difficulty, language */}
        <div className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-5 space-y-4">
          <h2 className="font-display text-lg font-bold text-[var(--color-ink)]">
            2. Объём, сложность и язык
          </h2>
          <div className="space-y-1.5">
            <div className="text-xs font-medium text-[var(--color-ink-muted)]">
              Заданий в день
            </div>
            <div className="grid grid-cols-4 gap-2">
              {ALLOWED_DAILY_VOLUMES.map((vol) => (
                <button
                  key={vol}
                  type="button"
                  onClick={() => setPrefs((p) => ({ ...p, dailyTaskVolume: vol }))}
                  className={`rounded-xl border py-2 text-sm font-bold ${
                    prefs.dailyTaskVolume === vol
                      ? "border-[var(--color-brass-dark)] bg-[var(--color-brass)]/15 text-[var(--color-ink)]"
                      : "border-[var(--color-border-warm)] bg-white text-[var(--color-ink-muted)]"
                  }`}
                >
                  {vol}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-[var(--color-ink-muted)]">Сложность</span>
              <select
                value={prefs.difficultyPreference === null ? "adaptive" : String(prefs.difficultyPreference)}
                onChange={(e) =>
                  setPrefs((p) => ({
                    ...p,
                    difficultyPreference:
                      e.target.value === "adaptive" ? null : Number(e.target.value),
                  }))
                }
                className="w-full rounded-xl border border-[var(--color-border-warm)] bg-white px-3 py-2"
              >
                <option value="adaptive">Адаптивная</option>
                {[1, 2, 3, 4, 5].map((d) => (
                  <option key={d} value={d}>
                    Уровень {d}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[var(--color-ink-muted)]">Язык</span>
              <select
                value={prefs.preferredLanguage}
                onChange={(e) =>
                  setPrefs((p) => ({
                    ...p,
                    preferredLanguage: e.target.value as "ru" | "en" | "he",
                  }))
                }
                className="w-full rounded-xl border border-[var(--color-border-warm)] bg-white px-3 py-2"
              >
                <option value="ru">Русский</option>
                <option value="en">English (задания пока на RU)</option>
                <option value="he">עברית (задания пока на RU)</option>
              </select>
            </label>
          </div>
          {prefs.preferredLanguage !== "ru" && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
              Верифицированная база загадок сейчас опубликована только на русском языке. Выбранный язык сохраняется в профиле, а фактический язык выданных заданий (RU) явно отображается в карточке пакета дня.
            </div>
          )}
        </div>

        {/* 6 Epochs */}
        <div className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-5 space-y-3">
          <h2 className="font-display text-lg font-bold text-[var(--color-ink)]">
            3. Исторические эпохи (6)
          </h2>
          <p className="text-xs text-[var(--color-ink-muted)]">
            Если ничего не выбрано — включаются все эпохи.
          </p>
          <div className="flex flex-wrap gap-2">
            {JHQ_EPOCHS.map((epoch) => {
              const active = prefs.preferredEpochs.includes(epoch);
              return (
                <button
                  key={epoch}
                  type="button"
                  onClick={() =>
                    setPrefs((p) => ({
                      ...p,
                      preferredEpochs: toggleItem(p.preferredEpochs, epoch),
                    }))
                  }
                  className={`rounded-full border px-3 py-1.5 text-xs font-medium ${
                    active
                      ? "border-[var(--color-brass-dark)] bg-[var(--color-brass)] text-white"
                      : "border-[var(--color-border-warm)] bg-[var(--color-parchment)] text-[var(--color-ink)]"
                  }`}
                >
                  {epoch}
                </button>
              );
            })}
          </div>
        </div>

        {/* 8 Categories + topics */}
        <div className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-5 space-y-3">
          <h2 className="font-display text-lg font-bold text-[var(--color-ink)]">
            4. Категории и темы (8)
          </h2>
          <div className="flex flex-wrap gap-2">
            {JHQ_CATEGORIES.map((cat) => {
              const active = prefs.preferredCategories.includes(cat);
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() =>
                    setPrefs((p) => ({
                      ...p,
                      preferredCategories: toggleItem(p.preferredCategories, cat),
                    }))
                  }
                  className={`rounded-full border px-3 py-1.5 text-xs font-medium ${
                    active
                      ? "border-[var(--color-ink)] bg-[var(--color-ink)] text-white"
                      : "border-[var(--color-border-warm)] bg-[var(--color-parchment)] text-[var(--color-ink)]"
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
          <label className="block space-y-1 text-xs">
            <span className="text-[var(--color-ink-muted)]">Дополнительные темы (через запятую)</span>
            <input
              value={topicsText}
              onChange={(e) => setTopicsText(e.target.value)}
              placeholder="Например: сионизм, Иерусалим, медицина"
              className="w-full rounded-xl border border-[var(--color-border-warm)] px-3 py-2"
            />
          </label>
        </div>

        {/* Schedule & Repeats */}
        <div className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-5 space-y-3 text-xs">
          <div className="flex items-center gap-2 font-display text-lg font-bold text-[var(--color-ink)]">
            <Calendar className="h-4 w-4 text-[var(--color-brass-dark)]" />
            5. Расписание и повторы
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-[var(--color-ink-muted)]">Частота</span>
              <select
                value={prefs.frequency}
                onChange={(e) =>
                  setPrefs((p) => ({ ...p, frequency: e.target.value as DailyQuestPreferences["frequency"] }))
                }
                className="w-full rounded-xl border border-[var(--color-border-warm)] bg-white px-3 py-2"
              >
                {ALLOWED_FREQUENCIES.map((f) => (
                  <option key={f} value={f}>
                    {FREQ_LABELS[f]}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[var(--color-ink-muted)]">Время доставки (UTC)</span>
              <input
                type="time"
                value={prefs.deliveryTimeUtc ?? "08:00"}
                onChange={(e) => setPrefs((p) => ({ ...p, deliveryTimeUtc: e.target.value }))}
                className="w-full rounded-xl border border-[var(--color-border-warm)] px-3 py-2"
              />
            </label>
          </div>
          <label className="block space-y-1">
            <span className="text-[var(--color-ink-muted)]">Часовой пояс (IANA)</span>
            <input
              value={prefs.timezone}
              onChange={(e) => setPrefs((p) => ({ ...p, timezone: e.target.value }))}
              placeholder="UTC, Europe/Berlin, Asia/Jerusalem"
              className="w-full rounded-xl border border-[var(--color-border-warm)] px-3 py-2"
            />
            <span className="block text-[11px] text-[var(--color-ink-muted)]">
              Используется для расчёта локального дня недели (с учётом летнего/зимнего времени DST).
            </span>
          </label>
          {prefs.frequency === "3x_week" && (
            <p className="rounded-lg bg-[var(--color-parchment)]/70 px-2.5 py-1.5 text-[11px] text-[var(--color-ink-muted)]">
              Для режима «3 раза в неделю» система детерминированно закрепляет 3 фиксированных дня (например Пн/Ср/Пт) на основе вашего аккаунта.
            </p>
          )}
          {prefs.frequency === "custom" && (
            <div className="space-y-1.5">
              <span className="text-[var(--color-ink-muted)]">Выберите дни недели</span>
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAY_BUTTONS.map(({ day, label }) => {
                  const selected = (prefs.customDays ?? []).includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() =>
                        setPrefs((p) => {
                          const cur = p.customDays ?? [];
                          const next = cur.includes(day)
                            ? cur.filter((x) => x !== day)
                            : [...cur, day].sort((a, b) => a - b);
                          return { ...p, customDays: next };
                        })
                      }
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                        selected
                          ? "border-[var(--color-ink)] bg-[var(--color-ink)] text-white"
                          : "border-[var(--color-border-warm)] bg-[var(--color-parchment)] text-[var(--color-ink)]"
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <label className="block space-y-1">
            <span className="text-[var(--color-ink-muted)]">Правило повторов</span>
            <select
              value={prefs.repeatMode}
              onChange={(e) =>
                setPrefs((p) => ({ ...p, repeatMode: e.target.value as DailyQuestPreferences["repeatMode"] }))
              }
              className="w-full rounded-xl border border-[var(--color-border-warm)] bg-white px-3 py-2"
            >
              {ALLOWED_REPEAT_MODES.map((rm) => (
                <option key={rm} value={rm}>
                  {REPEAT_LABELS[rm]}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Notifications */}
        <div className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-5 space-y-3 text-xs">
          <div className="flex items-center gap-2 font-display text-lg font-bold text-[var(--color-ink)]">
            <Bell className="h-4 w-4 text-[var(--color-brass-dark)]" />
            6. Каналы уведомлений (по согласию)
          </div>
          <div className="space-y-2">
            {ALLOWED_CHANNELS.map((ch) => {
              const checked = prefs.notificationChannels.includes(ch);
              return (
                <label key={ch} className="flex items-center gap-2.5 text-[var(--color-ink)]">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      setPrefs((p) => ({
                        ...p,
                        notificationChannels: toggleItem(
                          p.notificationChannels,
                          ch
                        ) as NotificationChannel[],
                      }))
                    }
                  />
                  {CHANNEL_LABELS[ch]}
                </label>
              );
            })}
          </div>
          <p className="text-[11px] text-[var(--color-ink-muted)]">
            Внешние рассылки сейчас отключены и никогда не отправляются без вашего согласия и подтверждённой интеграции.
          </p>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--color-border-warm)] bg-white p-5">
        <button
          type="button"
          disabled={busy}
          onClick={savePrefs}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)] px-4 py-2.5 text-xs font-semibold text-[var(--color-ink)]"
        >
          <Save className="h-3.5 w-3.5" />
          Сохранить черновик
        </button>

        {prefs.subscriptionStatus !== "active" && (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              transition(prefs.subscriptionStatus === "paused" ? "resume" : "activate")
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-ink)] px-4 py-2.5 text-xs font-semibold text-white"
          >
            <PlayCircle className="h-3.5 w-3.5" />
            {prefs.subscriptionStatus === "paused" ? "Возобновить подписку" : "Активировать квест"}
          </button>
        )}

        {prefs.subscriptionStatus === "active" && (
          <button
            type="button"
            disabled={busy}
            onClick={() => transition("pause")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-800"
          >
            <PauseCircle className="h-3.5 w-3.5" />
            Поставить на паузу
          </button>
        )}

        {prefs.subscriptionStatus !== "cancelled" &&
          prefs.subscriptionStatus !== "not_configured" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => transition("cancel")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 px-4 py-2.5 text-xs font-semibold text-red-700"
            >
              <XCircle className="h-3.5 w-3.5" />
              Отменить программу
            </button>
          )}

        {prefs.subscriptionStatus === "active" && (
          <span className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
            <CheckCircle2 className="h-4 w-4" />
            Подписка активна
          </span>
        )}
      </div>
    </div>
  );
}
