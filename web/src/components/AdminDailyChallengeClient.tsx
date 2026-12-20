"use client";

import { useState } from "react";
import { AlertTriangle, Ban, CalendarCheck, Trash2 } from "lucide-react";
import { useAdminI18n } from "@/components/AdminI18nProvider";
import type { getDailyChallengeAdminOverview } from "@/lib/admin-subscriptions-service";

type DailyAdminData = Awaited<ReturnType<typeof getDailyChallengeAdminOverview>>;

const COPY = {
  ru: {
    title: "Мой дневной квест — управление подписками (PR 8C)",
    subtitle: "Аналитика подписок, спрос vs ёмкость проверенного контента, пакеты дня и исключения.",
    exclTitle: "Исключить контент из ежедневных пакетов",
    addBtn: "Исключить",
  },
  en: {
    title: "My Daily Quest — Subscription Management (PR 8C)",
    subtitle: "Subscription analytics, demand vs verified content capacity, daily packages, and exclusions.",
    exclTitle: "Exclude content from daily packages",
    addBtn: "Exclude",
  },
};

export function AdminDailyChallengeClient({ initialData }: { initialData: DailyAdminData }) {
  const { locale } = useAdminI18n();
  const c = COPY[locale];
  const [data, setData] = useState(initialData);
  const [entityType, setEntityType] = useState<"person" | "riddle" | "game">("riddle");
  const [entityId, setEntityId] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  async function refresh() {
    const res = await fetch("/api/admin/daily-challenge");
    if (res.ok) setData(await res.json());
  }

  async function addExclusion(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    await fetch("/api/admin/daily-challenge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entityType, entityId, reason }),
    });
    setEntityId("");
    setReason("");
    setBusy(false);
    await refresh();
  }

  async function removeExclusion(t: string, id: string) {
    setBusy(true);
    await fetch("/api/admin/daily-challenge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "remove_exclusion", entityType: t, entityId: id }),
    });
    setBusy(false);
    await refresh();
  }

  const s = data.subscriptions;
  const p = data.packages;
  const cap = data.capacityVsDemand;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-bold text-[#0f1d30]">{c.title}</h1>
        <p className="mt-1 text-sm text-[#46566b]">{c.subtitle}</p>
      </div>

      {cap.warning && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{cap.warning}</span>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          [locale === "ru" ? "Активные подписки" : "Active subs", s.counts.active],
          [locale === "ru" ? "Пауза / Отменено" : "Paused / Cancelled", `${s.counts.paused} / ${s.counts.cancelled}`],
          [locale === "ru" ? "Спрос в день (задач)" : "Daily demand (tasks)", s.totalDailyDemandTasks],
          [locale === "ru" ? "Дней запаса (ср.)" : "Days capacity (avg)", cap.daysAtAvgDemand],
          [locale === "ru" ? "Сгенерировано пакетов" : "Packages generated", p.totalPackages],
          [locale === "ru" ? "Завершаемость" : "Completion rate", p.completionRatePct === null ? "—" : `${p.completionRatePct}%`],
        ].map(([lbl, val]) => (
          <div key={String(lbl)} className="rounded-xl border border-[#e5decb] bg-white p-3.5">
            <div className="text-[11px] text-[#46566b]">{lbl}</div>
            <div className="mt-1 font-serif text-2xl font-bold text-[#0f1d30]">{val}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-[#e5decb] bg-white p-4 space-y-2 text-xs">
          <div className="flex items-center gap-2 font-serif text-base font-bold text-[#0f1d30]">
            <CalendarCheck className="h-4 w-4 text-[#966819]" />
            Capacity vs Demand
          </div>
          <div>Verified published unique pool: <strong>{cap.availableUniqueVerified}</strong></div>
          <div>Legacy &lsquo;verified&rsquo; drift excluded: <strong>{cap.legacyDriftExcluded}</strong></div>
          <div className="grid grid-cols-4 gap-2 pt-2">
            {[
              ["5/d", cap.daysAt5],
              ["10/d", cap.daysAt10],
              ["15/d", cap.daysAt15],
              ["20/d", cap.daysAt20],
            ].map(([l, d]) => (
              <div key={String(l)} className="rounded-lg bg-[#f9f7f2] p-2 text-center">
                <div className="text-[10px] text-[#46566b]">{l}</div>
                <div className="font-bold text-[#0f1d30]">{d}d</div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-[#e5decb] bg-white p-4 space-y-2 text-xs">
          <div className="font-serif text-base font-bold text-[#0f1d30]">Format Preferences</div>
          {data.distributions.formats.length === 0 ? (
            <p className="text-[#46566b]">No subscribers configured yet.</p>
          ) : (
            <div className="space-y-1">
              {data.distributions.formats.slice(0, 8).map((f) => (
                <div key={f.key} className="flex justify-between">
                  <span className="font-mono text-[#0f1d30]">{f.key}</span>
                  <span className="text-[#966819] font-semibold">{f.count}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <form
        onSubmit={addExclusion}
        className="rounded-2xl border border-[#e5decb] bg-white p-4 space-y-3 text-xs"
      >
        <div className="flex items-center gap-2 font-serif text-base font-bold text-[#0f1d30]">
          <Ban className="h-4 w-4 text-[#966819]" />
          {c.exclTitle}
        </div>
        <div className="grid gap-2 sm:grid-cols-4">
          <select
            value={entityType}
            onChange={(e) => setEntityType(e.target.value as "person" | "riddle" | "game")}
            className="rounded-lg border border-[#e5decb] px-2.5 py-2"
          >
            <option value="riddle">riddle</option>
            <option value="person">person</option>
            <option value="game">game</option>
          </select>
          <input
            value={entityId}
            onChange={(e) => setEntityId(e.target.value)}
            required
            placeholder="Entity ID..."
            className="rounded-lg border border-[#e5decb] px-2.5 py-2 font-mono"
          />
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason..."
            className="rounded-lg border border-[#e5decb] px-2.5 py-2"
          />
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-[#0f1d30] px-3 py-2 font-medium text-white"
          >
            {c.addBtn}
          </button>
        </div>
        {data.exclusions.length > 0 && (
          <div className="space-y-1 pt-2">
            {data.exclusions.map((ex) => (
              <div
                key={ex.id}
                className="flex items-center justify-between rounded-lg bg-[#f9f7f2] px-3 py-1.5"
              >
                <span>
                  <span className="font-mono">{ex.entityType}:{ex.entityId}</span> — {ex.reason}
                </span>
                <button
                  type="button"
                  aria-label={locale === "ru" ? "Удалить исключение" : "Remove exclusion"}
                  onClick={() => removeExclusion(ex.entityType, ex.entityId)}
                  className="text-red-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </form>

      <div className="overflow-x-auto rounded-2xl border border-[#e5decb] bg-white p-4">
        <table className="w-full min-w-[680px] text-left text-xs">
          <thead className="border-b border-[#e5decb] text-[#46566b]">
            <tr>
              <th className="py-2">User (minimal PII)</th>
              <th className="py-2">Status</th>
              <th className="py-2">Volume</th>
              <th className="py-2">Repeat</th>
              <th className="py-2">Formats</th>
              <th className="py-2">Channels</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e5decb]/50">
            {data.subscribers.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-6 text-center text-[#46566b]">
                  No configured subscriptions yet.
                </td>
              </tr>
            ) : (
              data.subscribers.map((sub) => (
                <tr key={sub.userId}>
                  <td className="py-2 font-medium text-[#0f1d30]">{sub.label}</td>
                  <td className="py-2">{sub.subscriptionStatus}</td>
                  <td className="py-2">{sub.dailyTaskVolume}/day</td>
                  <td className="py-2">{sub.repeatMode}</td>
                  <td className="py-2 font-mono text-[11px]">{sub.formats.join(", ") || "—"}</td>
                  <td className="py-2">{sub.channels.join(", ") || "—"}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
