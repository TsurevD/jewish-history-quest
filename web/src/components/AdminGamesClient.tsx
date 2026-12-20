"use client";

import { AlertTriangle, CheckCircle2, Database, Gamepad2, ShieldCheck } from "lucide-react";
import { useAdminI18n } from "@/components/AdminI18nProvider";
import type { getGameAnalyticsOverview } from "@/lib/game-analytics-service";

type GameAnalyticsData = Awaited<ReturnType<typeof getGameAnalyticsOverview>>;

const COPY = {
  ru: {
    title: "Аналитика игр и форматов",
    subtitle: "Реальный каталог форматов JHQ (DB, статические пазлы, рубрики, Quiz Night) без выдуманных значений.",
    serverGradedBadge: "rubrics/answer: серверная проверка активна",
    rowsLabel: "чтений (оценка)",
    rankingHeading: "Рейтинг популярности (по завершённым играм)",
    noCompleted: "Пока нет завершённых сессий для рейтинга.",
    catalogHeading: "Все форматы платформы",
    colFormat: "Формат",
    colSource: "Источник",
    colUnits: "Опубликовано / Всего",
    colPlayed: "Сыграно / Завершено",
    colUnique: "Игроки",
    colComp: "Доходимость",
    colAcc: "Точность",
    colDur: "Ср. время",
    colRepeat: "Повторы",
    colTelemetry: "Телеметрия",
    hardestHeading: "Сложные вопросы (≥3 попыток, высокий % ошибок)",
    noOutliers: "Недостаточно вопросов с ≥3 попытками для анализа ошибок.",
    statusLabels: {
      server_tracked: "Серверная БД",
      partial_ga4_or_telemetry: "GA4 / хук",
      no_plays_yet: "Нет игр",
    },
  },
  en: {
    title: "Game Analytics",
    subtitle: "Metrics across the real JHQ game catalog (DB modes, static puzzles, rubrics, Quiz Night) with zero fabricated values.",
    serverGradedBadge: "rubrics/answer: server-side grading active",
    rowsLabel: "est. rows read",
    rankingHeading: "Format Popularity Ranking (completed games)",
    noCompleted: "No completed sessions recorded yet.",
    catalogHeading: "Full Platform Game Catalog",
    colFormat: "Format",
    colSource: "Source",
    colUnits: "Published / Total",
    colPlayed: "Played / Done",
    colUnique: "Players",
    colComp: "Completion",
    colAcc: "Accuracy",
    colDur: "Avg Time",
    colRepeat: "Repeat %",
    colTelemetry: "Telemetry",
    hardestHeading: "Hardest Questions (≥3 attempts, highest error rate)",
    noOutliers: "Not enough questions with ≥3 attempts yet.",
    statusLabels: {
      server_tracked: "Server DB",
      partial_ga4_or_telemetry: "GA4 / hook",
      no_plays_yet: "No plays",
    },
  },
};

export function AdminGamesClient({ data }: { data: GameAnalyticsData }) {
  const { locale } = useAdminI18n();
  const c = COPY[locale];

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl font-bold text-[#0f1d30] sm:text-3xl">
            {c.title}
          </h1>
          <p className="mt-1 text-xs text-[#46566b]">{c.subtitle}</p>
        </div>
        <div className="flex flex-wrap gap-2 text-[11px] text-[#46566b]">
          <span className="inline-flex items-center gap-1 rounded-full border border-[#e5decb] bg-white px-2.5 py-1">
            <Database className="h-3 w-3 text-[#966819]" />~{data.meta.estimatedRowsRead}{" "}
            {c.rowsLabel}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-emerald-800">
            <ShieldCheck className="h-3 w-3" />
            {c.serverGradedBadge}
          </span>
        </div>
      </div>

      {/* Popularity ranking */}
      <section className="rounded-2xl border border-[#e5decb] bg-white p-5">
        <h2 className="flex items-center gap-2 font-serif text-lg font-bold text-[#0f1d30]">
          <Gamepad2 className="h-4 w-4 text-[#c08a2b]" />
          {c.rankingHeading}
        </h2>
        {data.ranking.length === 0 ? (
          <p className="mt-3 text-xs text-[#46566b]">{c.noCompleted}</p>
        ) : (
          <div className="mt-4 space-y-2.5">
            {data.ranking.map((r) => (
              <div key={r.format} className="space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="font-semibold text-[#0f1d30]">{r.format}</span>
                  <span className="tabular-nums text-[#46566b]">
                    <strong className="text-[#0f1d30]">{r.completedGames}</strong> (
                    {r.completedSharePct ?? 0}%)
                  </span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-[#f9f7f2]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#0f1d30] to-[#c08a2b]"
                    style={{ width: `${Math.max(4, r.completedSharePct ?? 0)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Full catalog table */}
      <section className="overflow-hidden rounded-2xl border border-[#e5decb] bg-white">
        <div className="border-b border-[#e5decb] px-5 py-3.5 font-serif text-base font-bold text-[#0f1d30]">
          {c.catalogHeading} ({data.meta.totalFormats})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-[11px]">
            <thead className="border-b border-[#e5decb] bg-[#f9f7f2] text-[10px] uppercase tracking-wider text-[#46566b]">
              <tr>
                <th className="px-2.5 py-2.5">{c.colFormat}</th>
                <th className="px-2 py-2.5">{c.colSource}</th>
                <th className="px-2 py-2.5">{c.colUnits}</th>
                <th className="px-2 py-2.5">{c.colPlayed}</th>
                <th className="px-2 py-2.5">{c.colUnique}</th>
                <th className="px-2 py-2.5">{c.colComp}</th>
                <th className="px-2 py-2.5">{c.colAcc}</th>
                <th className="px-2 py-2.5">{c.colDur}</th>
                <th className="px-2 py-2.5">{c.colRepeat}</th>
                <th className="px-2.5 py-2.5">{c.colTelemetry}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e5decb]/60">
              {data.formats.map((f) => (
                <tr key={f.format} className="hover:bg-[#fcf5e6]/45">
                  <td className="px-2.5 py-2 font-semibold text-[#0f1d30]">{f.format}</td>
                  <td className="px-2 py-2 font-mono text-[10px] text-[#46566b]">{f.source}</td>
                  <td className="px-2 py-2 tabular-nums text-[#46566b]">
                    {f.publishedUnits} / {f.availableUnits}{" "}
                    <span className="text-[10px]">{f.unitLabel}</span>
                  </td>
                  <td className="px-2 py-2 tabular-nums">
                    <strong className="text-[#0f1d30]">{f.gamesPlayed}</strong> / {f.completedGames}
                  </td>
                  <td className="px-2 py-2 tabular-nums">{f.uniquePlayers}</td>
                  <td className="px-2 py-2 tabular-nums">
                    {f.completionRatePct !== null ? `${f.completionRatePct}%` : "—"}
                  </td>
                  <td className="px-2 py-2 tabular-nums">
                    {f.accuracyPct !== null ? `${f.accuracyPct}%` : "—"}
                  </td>
                  <td className="px-2 py-2 tabular-nums">
                    {f.avgDurationSec !== null ? `${Math.round(f.avgDurationSec)}s` : "—"}
                  </td>
                  <td className="px-2 py-2 tabular-nums">
                    {f.repeatParticipationPct !== null ? `${f.repeatParticipationPct}%` : "—"}
                  </td>
                  <td className="px-2.5 py-2">
                    <span
                      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        f.telemetryStatus === "server_tracked"
                          ? "bg-emerald-50 text-emerald-800"
                          : f.telemetryStatus === "partial_ga4_or_telemetry"
                            ? "bg-amber-50 text-amber-900"
                            : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {f.telemetryStatus === "server_tracked" ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : (
                        <AlertTriangle className="h-3 w-3" />
                      )}
                      {c.statusLabels[f.telemetryStatus]}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Hardest questions */}
      <section className="rounded-2xl border border-[#e5decb] bg-white p-5">
        <h2 className="font-serif text-lg font-bold text-[#0f1d30]">{c.hardestHeading}</h2>
        {data.hardestQuestions.length === 0 ? (
          <p className="mt-2 text-xs text-[#46566b]">{c.noOutliers}</p>
        ) : (
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {data.hardestQuestions.map((q) => (
              <div
                key={q.questionId}
                className="flex items-center justify-between rounded-xl border border-[#e5decb] bg-[#f9f7f2] px-3 py-2 text-xs"
              >
                <span className="truncate font-mono text-[11px] font-semibold text-[#0f1d30]">
                  {q.questionId}
                </span>
                <span className="shrink-0 tabular-nums text-rose-700 font-semibold">
                  {q.errorRatePct}% err ({q.attempts})
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
