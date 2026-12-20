"use client";

import { Activity, AlertTriangle, CheckCircle2, Database, ShieldCheck } from "lucide-react";
import { useAdminI18n } from "@/components/AdminI18nProvider";
import type { getSystemHealthOverview } from "@/lib/reports-system-health-service";

type HealthData = Awaited<ReturnType<typeof getSystemHealthOverview>>;

export function AdminSystemHealthClient({ data }: { data: HealthData }) {
  const { locale } = useAdminI18n();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-bold text-[#0f1d30]">
          {locale === "ru" ? "Состояние системы" : "System Health"}
        </h1>
        <p className="mt-1 text-sm text-[#46566b]">
          {locale === "ru"
            ? "Живой пинг БД, готовность таблиц миграций, ошибки AI/Game Factory и статус Daily Quest без утечки секретов."
            : "Uncached live DB ping, migration table readiness, AI/Game Factory failures, and Daily Quest status — zero secrets exposed."}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-[#e5decb] bg-white p-4">
          <div className="flex items-center gap-1.5 text-xs text-[#46566b]">
            <Database className="h-3.5 w-3.5" /> {locale === "ru" ? "Статус БД" : "DB Status"}
          </div>
          <div
            className={`mt-1 font-serif text-2xl font-bold ${
              data.db.healthy ? "text-emerald-700" : "text-red-700"
            }`}
          >
            {data.db.healthy ? `OK (${data.db.pingMs}ms)` : "ERROR"}
          </div>
        </div>
        <div className="rounded-xl border border-[#e5decb] bg-white p-4">
          <div className="text-xs text-[#46566b]">{locale === "ru" ? "Таблицы схемы" : "Schema Tables"}</div>
          <div className="mt-1 font-serif text-2xl font-bold text-[#0f1d30]">
            {data.db.presentTables} / {data.db.expectedTables}
          </div>
        </div>
        <div className="rounded-xl border border-[#e5decb] bg-white p-4">
          <div className="text-xs text-[#46566b]">{locale === "ru" ? "Сбои AI / GF" : "AI / GF Failures"}</div>
          <div className="mt-1 font-serif text-2xl font-bold text-[#0f1d30]">
            {data.failures.aiJobsFailed + data.failures.aiUsageErrors} /{" "}
            {data.failures.gameFactoryRunsFailed}
          </div>
        </div>
        <div className="rounded-xl border border-[#e5decb] bg-white p-4">
          <div className="text-xs text-[#46566b]">{locale === "ru" ? "Пакеты дня" : "Daily Quest Today"}</div>
          <div className="mt-1 font-serif text-2xl font-bold text-[#0f1d30]">
            {data.dailyQuest.todayPackagesGenerated} pkg
          </div>
        </div>
      </div>

      {data.db.missingTables.length > 0 && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <strong>Pending migration tables:</strong> {data.db.missingTables.join(", ")}
          </div>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-[#e5decb] bg-white p-4 space-y-2 text-xs">
          <div className="flex items-center gap-2 font-serif text-base font-bold text-[#0f1d30]">
            <ShieldCheck className="h-4 w-4 text-[#966819]" />
            Security & Runtime Readiness (booleans only)
          </div>
          {[
            ["JHQ_ADMIN_PASSWORD configured (>=12 chars)", data.envReadiness.adminPasswordConfigured],
            ["Paid AI inference enabled", data.envReadiness.paidAiEnabled],
            ["Any GF_SERVER_MODE_* flag enabled", data.envReadiness.gameFactoryServerFlagsAny],
            ["External notification auto-send", data.dailyQuest.externalAutoSendEnabled],
          ].map(([lbl, flag]) => (
            <div key={String(lbl)} className="flex justify-between py-1 border-b border-[#e5decb]/50 last:border-0">
              <span className="text-[#46566b]">{lbl}</span>
              <span className="font-mono font-semibold text-[#0f1d30]">{flag ? "YES" : "NO"}</span>
            </div>
          ))}
        </div>

        <div className="rounded-2xl border border-[#e5decb] bg-white p-4 space-y-2 text-xs">
          <div className="flex items-center gap-2 font-serif text-base font-bold text-[#0f1d30]">
            <Activity className="h-4 w-4 text-[#966819]" />
            Component Error Counters
          </div>
          {[
            ["AI jobs failed", data.failures.aiJobsFailed],
            ["AI usage errors", data.failures.aiUsageErrors],
            ["Game Factory runs failed", data.failures.gameFactoryRunsFailed],
            ["Validation failures", data.failures.validationFailures],
            ["Notification delivery failures", data.failures.notificationDeliveryFailures],
            ["Today Daily Quest shortfalls", data.dailyQuest.todayPackagesWithShortfall],
          ].map(([lbl, val]) => (
            <div key={String(lbl)} className="flex justify-between py-1 border-b border-[#e5decb]/50 last:border-0">
              <span className="text-[#46566b]">{lbl}</span>
              <span className="font-semibold text-[#0f1d30]">{val}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-[#e5decb] bg-white p-4 space-y-2 text-xs">
        <div className="font-serif text-base font-bold text-[#0f1d30]">
          Recent Sanitized Health Events
        </div>
        {data.recentEvents.length === 0 ? (
          <div className="flex items-center gap-2 py-2 text-emerald-700">
            <CheckCircle2 className="h-4 w-4" /> No system health alerts recorded.
          </div>
        ) : (
          data.recentEvents.map((ev) => (
            <div key={ev.id} className="rounded-lg bg-[#f9f7f2] px-3 py-2">
              <span className="font-mono font-semibold text-[#0f1d30]">
                [{ev.severity}] {ev.component}:{ev.code}
              </span>{" "}
              — {ev.summary}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
