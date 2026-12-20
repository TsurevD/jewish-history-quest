"use client";

import { useState } from "react";
import { Database, Info, ShieldCheck, Sparkles } from "lucide-react";
import { useAdminI18n } from "@/components/AdminI18nProvider";
import type { getIntelligenceOverview } from "@/lib/users-intelligence-service";
import type { KnowledgeLevelSlug, UserSegmentSlug } from "@/lib/knowledge-intelligence";

type IntelligenceData = Awaited<ReturnType<typeof getIntelligenceOverview>>;

const COPY = {
  ru: {
    title: "Аналитика знаний и удержания",
    subtitle: "Оценка исторических знаний по 6 эпохам и 8 категориям JHQ, сегментация и когортное удержание.",
    rubricBadge: "rubric_attempts исключены",
    rowsLabel: "чтений (оценка)",
    knowledgeHeading: "Распределение по 5 уровням знаний",
    methodologyNote:
      "Предварительные эвристические пороги (не верифицированные образовательные стандарты): минимум 15 уникальных server-graded вопросов и ≥2 эпохи; Historian требует ≥25 вопросов и ≥3 эпохи; Expert требует ≥40 вопросов, ≥4 эпохи и среднюю сложность ≥3.0.",
    heatmapHeading: "Тепловая карта знаний по 6 эпохам JHQ",
    colEpoch: "Эпоха",
    colAvail: "Досье / Загадки",
    colAns: "Ответов",
    colAcc: "Точность",
    topicHeading: "Интеллект тем (8 категорий JHQ)",
    colCat: "Категория",
    prefsHeading: "Явные предпочтения vs поведение",
    explicitLabel: "Явные подписки (My Daily Quest PR 8A)",
    explicitEmpty: "Активных явных предпочтений пока нет — пользователи настроят их в PR 8A.",
    inferredLabel: "Фактические форматы (из сессий)",
    segmentsHeading: "8 поведенческих сегментов",
    retentionHeading: "Когортное удержание D1 / D7 / D14 / D30",
    retentionModeClassic: "Classic Exact-Day (D0+N)",
    retentionModeRolling: "Rolling On-or-After (≥D0+N)",
    retentionNote:
      "Classic — активность строго в день D0+N. Rolling — возврат в любой день ≥D0+N. Незрелые когорты (D0+N > сегодня) помечены как «—».",
    cohortWeek: "Неделя когорты",
    cohortSize: "Размер",
    matureShort: "зрел.",
    noData: "Недостаточно данных",
    levels: {
      beginner: "Новичок (0–20%)",
      explorer: "Исследователь (21–40%)",
      student: "Ученик (41–60%)",
      historian: "Историк (61–80%)",
      expert: "Эксперт (81–100%)",
      insufficient_data: "Недостаточно данных",
    } as Record<KnowledgeLevelSlug, string>,
    segments: {
      new_user: "Новые пользователи",
      active_player: "Активные игроки",
      daily_player: "Ежедневные игроки",
      casual_player: "Эпизодические",
      learning_enthusiast: "Энтузиасты обучения",
      high_knowledge: "Высокий уровень",
      at_risk: "В группе риска",
      dormant: "Неактивные",
    } as Record<UserSegmentSlug, string>,
  },
  en: {
    title: "User Intelligence & Learning Analytics",
    subtitle: "Historical knowledge evaluation across JHQ's 6 epochs and 8 categories, behavioral segments, and cohort retention.",
    rubricBadge: "rubric_attempts excluded",
    rowsLabel: "est. rows read",
    knowledgeHeading: "5-Tier Knowledge Level Distribution",
    methodologyNote:
      "Proposed initial thresholds (NOT verified educational standards): minimum 15 unique server-graded questions and ≥2 epochs; Historian requires ≥25 questions & ≥3 epochs; Expert requires ≥40 questions, ≥4 epochs & avg difficulty ≥3.0.",
    heatmapHeading: "6-Epoch Historical Knowledge Heatmap",
    colEpoch: "Epoch",
    colAvail: "Dossiers / Riddles",
    colAns: "Answers",
    colAcc: "Accuracy",
    topicHeading: "Topic Intelligence (8 JHQ Categories)",
    colCat: "Category",
    prefsHeading: "Explicit Preferences vs Behavioral Interest",
    explicitLabel: "Explicit Preferences (My Daily Quest PR 8A)",
    explicitEmpty: "No configured explicit preferences yet — users will set them in PR 8A.",
    inferredLabel: "Inferred Formats (from sessions)",
    segmentsHeading: "8 Behavioral User Segments",
    retentionHeading: "Cohort Retention Matrix (D1 / D7 / D14 / D30)",
    retentionModeClassic: "Classic Exact-Day (D0+N)",
    retentionModeRolling: "Rolling On-or-After (≥D0+N)",
    retentionNote:
      "Classic = active strictly on day D0+N. Rolling = returned on any day ≥D0+N. Immature cohorts (D0+N > today) display '—'.",
    cohortWeek: "Cohort Week",
    cohortSize: "Size",
    matureShort: "mat.",
    noData: "Not enough data",
    levels: {
      beginner: "Beginner (0–20%)",
      explorer: "Explorer (21–40%)",
      student: "Student (41–60%)",
      historian: "Historian (61–80%)",
      expert: "Expert (81–100%)",
      insufficient_data: "Not enough data",
    } as Record<KnowledgeLevelSlug, string>,
    segments: {
      new_user: "New Users",
      active_player: "Active Players",
      daily_player: "Daily Players",
      casual_player: "Casual Players",
      learning_enthusiast: "Learning Enthusiasts",
      high_knowledge: "High Knowledge",
      at_risk: "At-Risk Users",
      dormant: "Dormant Users",
    } as Record<UserSegmentSlug, string>,
  },
};

function heatColor(pct: number | null): string {
  if (pct === null) return "bg-slate-100 text-slate-500";
  if (pct >= 80) return "bg-emerald-700 text-white";
  if (pct >= 60) return "bg-emerald-100 text-emerald-900";
  if (pct >= 40) return "bg-amber-100 text-amber-900";
  return "bg-rose-100 text-rose-900";
}

export function AdminIntelligenceClient({ data }: { data: IntelligenceData }) {
  const { locale } = useAdminI18n();
  const c = COPY[locale];
  const [retMode, setRetMode] = useState<"classic" | "rolling">("classic");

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
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-amber-900">
            <ShieldCheck className="h-3 w-3" />
            {c.rubricBadge}
          </span>
        </div>
      </div>

      {/* 5-tier Knowledge Level Distribution */}
      <section className="rounded-2xl border border-[#e5decb] bg-white p-5">
        <h2 className="flex items-center gap-2 font-serif text-lg font-bold text-[#0f1d30]">
          <Sparkles className="h-4 w-4 text-[#c08a2b]" />
          {c.knowledgeHeading}
        </h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {(
            [
              "beginner",
              "explorer",
              "student",
              "historian",
              "expert",
              "insufficient_data",
            ] as KnowledgeLevelSlug[]
          ).map((lvl) => (
            <div
              key={lvl}
              className="rounded-xl border border-[#e5decb] bg-[#f9f7f2] p-3.5 text-center"
            >
              <div className="text-[10px] font-semibold text-[#46566b]">{c.levels[lvl]}</div>
              <div className="mt-1.5 tabular-nums font-serif text-2xl font-bold text-[#0f1d30]">
                {data.knowledge.distribution[lvl]}
              </div>
            </div>
          ))}
        </div>
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#e5decb]/80 bg-[#fcf5e6]/60 px-3 py-2 text-[11px] text-[#0f1d30]">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#966819]" />
          <span>{c.methodologyNote}</span>
        </div>
      </section>

      {/* 6-Epoch Knowledge Heatmap */}
      <section className="overflow-hidden rounded-2xl border border-[#e5decb] bg-white p-5">
        <h2 className="font-serif text-lg font-bold text-[#0f1d30]">{c.heatmapHeading}</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="border-b border-[#e5decb] bg-[#f9f7f2] text-[10px] uppercase tracking-wider text-[#46566b]">
              <tr>
                <th className="px-3 py-2.5">{c.colEpoch}</th>
                <th className="px-3 py-2.5">{c.colAvail}</th>
                <th className="px-3 py-2.5">{c.colAns}</th>
                <th className="px-3 py-2.5">{c.colAcc}</th>
                {[1, 2, 3, 4, 5].map((d) => (
                  <th key={d} className="px-2 py-2.5 text-center">
                    D{d}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e5decb]/60">
              {data.epochHeatmap.map((row) => (
                <tr key={row.era}>
                  <td className="px-3 py-2.5 font-semibold text-[#0f1d30]">{row.era}</td>
                  <td className="px-3 py-2.5 tabular-nums text-[#46566b]">
                    {row.availablePersons} / {row.availableRiddles}
                  </td>
                  <td className="px-3 py-2.5 tabular-nums text-[#0f1d30]">{row.answered}</td>
                  <td className="px-3 py-2.5">
                    <span
                      className={`inline-block rounded-lg px-2.5 py-1 text-[11px] font-semibold tabular-nums ${heatColor(row.accuracyPct)}`}
                    >
                      {row.accuracyPct !== null ? `${row.accuracyPct}%` : c.noData}
                    </span>
                  </td>
                  {[1, 2, 3, 4, 5].map((d) => {
                    const cnt = row.difficultyMix[d] ?? 0;
                    const shade =
                      cnt === 0
                        ? "bg-slate-50 text-slate-400"
                        : cnt >= 300
                          ? "bg-[#0f1d30] text-amber-200"
                          : cnt >= 100
                            ? "bg-[#c08a2b]/25 text-[#0f1d30]"
                            : "bg-[#fcf5e6] text-[#966819]";
                    return (
                      <td key={d} className="px-1.5 py-2 text-center">
                        <span
                          className={`inline-block min-w-[2.5rem] rounded-md px-1.5 py-1 text-[10px] font-semibold tabular-nums ${shade}`}
                        >
                          {cnt}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 8-Category Topics + Explicit vs Inferred */}
      <div className="grid items-start gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-[#e5decb] bg-white p-5 lg:col-span-7">
          <h2 className="font-serif text-lg font-bold text-[#0f1d30]">{c.topicHeading}</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#e5decb] text-[10px] uppercase text-[#46566b]">
                <tr>
                  <th className="py-2">{c.colCat}</th>
                  <th className="py-2">{c.colAvail}</th>
                  <th className="py-2">{c.colAns}</th>
                  <th className="py-2">{c.colAcc}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5decb]/50">
                {data.topicIntelligence.map((t) => (
                  <tr key={t.category}>
                    <td className="py-2 font-medium text-[#0f1d30]">{t.category}</td>
                    <td className="py-2 tabular-nums text-[#46566b]">{t.availablePersons}</td>
                    <td className="py-2 tabular-nums">{t.answered}</td>
                    <td className="py-2">
                      <span
                        className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-semibold tabular-nums ${heatColor(t.accuracyPct)}`}
                      >
                        {t.accuracyPct !== null ? `${t.accuracyPct}%` : "—"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="rounded-2xl border border-[#e5decb] bg-white p-5 lg:col-span-5">
          <h2 className="font-serif text-lg font-bold text-[#0f1d30]">{c.prefsHeading}</h2>
          <div className="mt-3 space-y-4">
            <div>
              <div className="text-xs font-semibold text-[#966819]">{c.explicitLabel}</div>
              {data.preferencesComparison.explicitFormats.length === 0 ? (
                <p className="mt-1.5 rounded-xl bg-[#f9f7f2] p-3 text-[11px] text-[#46566b]">
                  {c.explicitEmpty}
                </p>
              ) : (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {data.preferencesComparison.explicitFormats.map((f) => (
                    <span key={f.format} className="rounded-lg bg-[#fcf5e6] px-2.5 py-1 text-xs font-medium text-[#0f1d30]">
                      {f.format}: {f.count}
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div>
              <div className="text-xs font-semibold text-[#0f1d30]">{c.inferredLabel}</div>
              <div className="mt-1.5 space-y-1.5">
                {data.preferencesComparison.inferredModes.map((m) => (
                  <div key={m.mode} className="flex items-center justify-between text-xs">
                    <span className="text-[#0f1d30]">{m.mode}</span>
                    <span className="tabular-nums font-semibold text-[#46566b]">{m.sessions}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* 8 Segments */}
      <section className="rounded-2xl border border-[#e5decb] bg-white p-5">
        <h2 className="font-serif text-lg font-bold text-[#0f1d30]">{c.segmentsHeading}</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {data.segments.map((seg) => (
            <div key={seg.slug} className="rounded-xl border border-[#e5decb] bg-[#f9f7f2] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#0f1d30]">{c.segments[seg.slug]}</span>
                <span className="tabular-nums font-serif text-xl font-bold text-[#966819]">
                  {seg.count}
                </span>
              </div>
              <p className="mt-1 text-[11px] leading-snug text-[#46566b]">
                {locale === "en" ? seg.ruleEn : seg.ruleRu}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* D1 / D7 / D14 / D30 Cohort Retention Matrix */}
      <section className="rounded-2xl border border-[#e5decb] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-lg font-bold text-[#0f1d30]">{c.retentionHeading}</h2>
            <p className="mt-0.5 text-[11px] text-[#46566b]">{c.retentionNote}</p>
          </div>
          <div className="inline-flex rounded-xl border border-[#e5decb] bg-[#f9f7f2] p-0.5 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setRetMode("classic")}
              className={`rounded-lg px-3 py-1.5 ${
                retMode === "classic" ? "bg-[#0f1d30] text-amber-200" : "text-[#46566b]"
              }`}
            >
              {c.retentionModeClassic}
            </button>
            <button
              type="button"
              onClick={() => setRetMode("rolling")}
              className={`rounded-lg px-3 py-1.5 ${
                retMode === "rolling" ? "bg-[#0f1d30] text-amber-200" : "text-[#46566b]"
              }`}
            >
              {c.retentionModeRolling}
            </button>
          </div>
        </div>

        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-xs">
            <thead className="border-b border-[#e5decb] bg-[#f9f7f2] text-[10px] uppercase text-[#46566b]">
              <tr>
                <th className="px-3 py-2.5">{c.cohortWeek}</th>
                <th className="px-3 py-2.5">{c.cohortSize}</th>
                <th className="px-3 py-2.5 text-center">D1</th>
                <th className="px-3 py-2.5 text-center">D7</th>
                <th className="px-3 py-2.5 text-center">D14</th>
                <th className="px-3 py-2.5 text-center">D30</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e5decb]/50">
              {data.retention.weeklyCohorts.map((row) => (
                <tr key={row.cohortWeekStart}>
                  <td className="px-3 py-2.5 font-mono text-[11px] font-semibold text-[#0f1d30]">
                    {row.cohortWeekStart}
                  </td>
                  <td className="px-3 py-2.5 tabular-nums">{row.cohortSize}</td>
                  {(["d1", "d7", "d14", "d30"] as const).map((hk) => {
                    const h = row.horizons[hk];
                    const val = retMode === "classic" ? h.classicExactPct : h.rollingReturnPct;
                    return (
                      <td key={hk} className="px-2 py-2 text-center">
                        {h.matureCount > 0 && val !== null ? (
                          <span className={`inline-block rounded-md px-2 py-1 text-[11px] font-semibold tabular-nums ${heatColor(val)}`}>
                            {val}% <span className="text-[9px] opacity-75">({h.matureCount} {c.matureShort})</span>
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
