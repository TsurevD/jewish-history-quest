"use client";

import { AlertTriangle, BookOpen, Database, Layers } from "lucide-react";
import { useAdminI18n } from "@/components/AdminI18nProvider";
import type { getContentIntelligenceOverview } from "@/lib/content-intelligence-service";

type ContentData = Awaited<ReturnType<typeof getContentIntelligenceOverview>>;

const COPY = {
  ru: {
    title: "Библиотека контента и ёмкость",
    subtitle: "Раздельный учёт персон, досье, загадок, уникальных вопросов, инстансов игр и верификации.",
    rowsLabel: "чтений (оценка)",
    invHeading: "Инвентаризация контента (активная БД)",
    reconHeading: "Трёхсторонняя сверка источников",
    reconNote: "Репозиторий (партии 1–40) не синхронизировался в рамках PR 1–5; цифры витрины — снимок из PR 0.",
    capHeading: "Калькулятор ёмкости Daily Quest (уникальные опубликованные + верифицированные)",
    epochCapHeading: "Ёмкость по 6 эпохам JHQ",
    diffCapHeading: "Ёмкость по сложности (1–5)",
    staticCapHeading: "Статические игровые форматы",
    mismatchWarn: "Обнаружены записи со статусом «verified» вместо «Подтверждено»",
    colLabel: "Категория",
    colAvail: "Доступно",
    d5: "5/день",
    d10: "10/день",
    d15: "15/день",
    d20: "20/день",
  },
  en: {
    title: "Content Library & Capacity",
    subtitle: "Separate counts for persons, dossiers, riddles, unique questions, game instances and verification status.",
    rowsLabel: "est. rows read",
    invHeading: "Content Inventory (Active DB)",
    reconHeading: "Three-Way Source Reconciliation",
    reconNote: "Repo JSON (Batches 1–40) was kept outside PR 1–5; storefront figures reflect the PR 0 snapshot.",
    capHeading: "Daily Quest Capacity Calculator (unique published + verified)",
    epochCapHeading: "Capacity by 6 JHQ Epochs",
    diffCapHeading: "Capacity by Difficulty (1–5)",
    staticCapHeading: "Static Game Formats",
    mismatchWarn: "Legacy 'verified' status rows detected (vs canonical 'Подтверждено')",
    colLabel: "Bucket",
    colAvail: "Available",
    d5: "5/day",
    d10: "10/day",
    d15: "15/day",
    d20: "20/day",
  },
};

export function AdminContentClient({ data }: { data: ContentData }) {
  const { locale } = useAdminI18n();
  const c = COPY[locale];
  const inv = data.inventory;

  const kpiCards = [
    ["Persons / Dossiers", `${inv.totalPersons}`],
    ["Published Persons", `${inv.publishedPersons}`],
    ["Verified (Подтверждено)", `${inv.verifiedPersonsCanonical}`],
    ["Legacy 'verified' drift", `${inv.verifiedPersonsLegacyMismatch}`],
    ["Total Riddles", `${inv.totalRiddles}`],
    ["Unique Questions", `${inv.uniqueQuestions}`],
    ["Duplicate Questions", `${inv.duplicateQuestions}`],
    ["Published Questions", `${inv.publishedQuestions}`],
    ["Verified+Pub Questions", `${inv.verifiedPublishedQuestions}`],
    ["Draft / Pending Mod.", `${inv.pendingModeration}`],
    ["Quests / Quiz Packs", `${inv.totalQuests} / ${inv.totalQuizNightPacks}`],
    ["Visual / Audio Assets", `${inv.totalVisualAssets} / ${inv.audioAssetsCount ?? "N/A"}`],
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl font-bold text-[#0f1d30] sm:text-3xl">{c.title}</h1>
          <p className="mt-1 text-xs text-[#46566b]">{c.subtitle}</p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-[#e5decb] bg-white px-2.5 py-1 text-[11px] text-[#46566b]">
          <Database className="h-3 w-3 text-[#966819]" />~{data.meta.estimatedRowsRead} {c.rowsLabel}
        </span>
      </div>

      {inv.verifiedPersonsLegacyMismatch > 0 && (
        <div className="flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
          <span>
            {c.mismatchWarn}: <strong>{inv.verifiedPersonsLegacyMismatch}</strong>
          </span>
        </div>
      )}

      {/* Inventory grid */}
      <section className="rounded-2xl border border-[#e5decb] bg-white p-5">
        <h2 className="flex items-center gap-2 font-serif text-lg font-bold text-[#0f1d30]">
          <BookOpen className="h-4 w-4 text-[#c08a2b]" />
          {c.invHeading}
        </h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {kpiCards.map(([label, val]) => (
            <div key={label} className="rounded-xl border border-[#e5decb] bg-[#f9f7f2] p-3">
              <div className="text-[10px] font-medium text-[#46566b]">{label}</div>
              <div className="mt-1 tabular-nums font-serif text-xl font-bold text-[#0f1d30]">{val}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Three-way reconciliation */}
      <section className="rounded-2xl border border-[#e5decb] bg-white p-5">
        <h2 className="flex items-center gap-2 font-serif text-lg font-bold text-[#0f1d30]">
          <Layers className="h-4 w-4 text-[#c08a2b]" />
          {c.reconHeading}
        </h2>
        <p className="mt-1 text-[11px] text-[#46566b]">{c.reconNote}</p>
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          {[
            ["Active DB (this env)", data.reconciliation.activeDb.persons, data.reconciliation.activeDb.riddles, data.reconciliation.activeDb.visuals],
            ["Homepage Reported (PR 0)", data.reconciliation.storefrontReported.persons, data.reconciliation.storefrontReported.riddles, data.reconciliation.storefrontReported.portraits],
            ["Repo Canonical JSON (1–40)", data.reconciliation.repoCanonicalJson.persons, data.reconciliation.repoCanonicalJson.riddles, data.reconciliation.repoCanonicalJson.visuals],
          ].map(([title, p, r, v]) => (
            <div key={String(title)} className="rounded-xl border border-[#e5decb] bg-[#f9f7f2] p-4 text-xs">
              <div className="font-semibold text-[#966819]">{title}</div>
              <div className="mt-2 space-y-1 tabular-nums text-[#0f1d30]">
                <div>Persons / Dossiers: <strong>{p}</strong></div>
                <div>Riddles: <strong>{r}</strong></div>
                <div>Visuals / Portraits: <strong>{v}</strong></div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Overall Capacity Calculator */}
      <section className="rounded-2xl border border-[#e5decb] bg-white p-5">
        <h2 className="font-serif text-lg font-bold text-[#0f1d30]">{c.capHeading}</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-5">
          {[
            [c.colAvail, `${data.capacity.overall.availableUnique}`],
            [c.d5, `${data.capacity.overall.daysAt5}d`],
            [c.d10, `${data.capacity.overall.daysAt10}d`],
            [c.d15, `${data.capacity.overall.daysAt15}d`],
            [c.d20, `${data.capacity.overall.daysAt20}d`],
          ].map(([l, v]) => (
            <div key={l} className="rounded-xl border border-[#e5decb] bg-[#fcf5e6] p-3 text-center">
              <div className="text-[10px] font-semibold uppercase text-[#966819]">{l}</div>
              <div className="mt-1 tabular-nums font-serif text-2xl font-bold text-[#0f1d30]">{v}</div>
            </div>
          ))}
        </div>

        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <div>
            <h3 className="mb-2 text-xs font-semibold text-[#0f1d30]">{c.epochCapHeading}</h3>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#e5decb] text-[10px] uppercase text-[#46566b]">
                <tr><th className="py-2">{c.colLabel}</th><th className="py-2">{c.colAvail}</th><th className="py-2">{c.d5}</th><th className="py-2">{c.d10}</th><th className="py-2">{c.d15}</th><th className="py-2">{c.d20}</th></tr>
              </thead>
              <tbody className="divide-y divide-[#e5decb]/50 tabular-nums">
                {data.capacity.byEpoch.map((e) => (
                  <tr key={e.era}>
                    <td className="py-2 font-medium text-[#0f1d30]">{e.era}</td>
                    <td className="py-2">{e.availableUnique}</td>
                    <td className="py-2">{e.daysAt5}d</td>
                    <td className="py-2">{e.daysAt10}d</td>
                    <td className="py-2">{e.daysAt15}d</td>
                    <td className="py-2">{e.daysAt20}d</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div>
            <h3 className="mb-2 text-xs font-semibold text-[#0f1d30]">{c.diffCapHeading}</h3>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#e5decb] text-[10px] uppercase text-[#46566b]">
                <tr><th className="py-2">{c.colLabel}</th><th className="py-2">{c.colAvail}</th><th className="py-2">{c.d5}</th><th className="py-2">{c.d10}</th><th className="py-2">{c.d15}</th><th className="py-2">{c.d20}</th></tr>
              </thead>
              <tbody className="divide-y divide-[#e5decb]/50 tabular-nums">
                {data.capacity.byDifficulty.map((d) => (
                  <tr key={d.difficulty} className={d.daysAt5 < 45 ? "bg-amber-50/70" : ""}>
                    <td className="py-2 font-medium text-[#0f1d30]">D{d.difficulty}</td>
                    <td className="py-2">{d.availableUnique}</td>
                    <td className="py-2 font-semibold">{d.daysAt5}d</td>
                    <td className="py-2">{d.daysAt10}d</td>
                    <td className="py-2">{d.daysAt15}d</td>
                    <td className="py-2">{d.daysAt20}d</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Static formats capacity */}
      <section className="overflow-hidden rounded-2xl border border-[#e5decb] bg-white p-5">
        <h2 className="font-serif text-lg font-bold text-[#0f1d30]">{c.staticCapHeading}</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="border-b border-[#e5decb] text-[10px] uppercase text-[#46566b]">
              <tr><th className="py-2">Format</th><th className="py-2">{c.colAvail}</th><th className="py-2">{c.d5}</th><th className="py-2">{c.d10}</th><th className="py-2">{c.d15}</th><th className="py-2">{c.d20}</th></tr>
            </thead>
            <tbody className="divide-y divide-[#e5decb]/50 tabular-nums">
              {data.capacity.byStaticFormat.map((f) => (
                <tr key={f.format}>
                  <td className="py-2 font-medium text-[#0f1d30]">{f.format} <span className="text-[10px] text-[#46566b]">({f.detail})</span></td>
                  <td className="py-2">{f.availableUnique}</td>
                  <td className="py-2">{f.daysAt5}d</td>
                  <td className="py-2">{f.daysAt10}d</td>
                  <td className="py-2">{f.daysAt15}d</td>
                  <td className="py-2">{f.daysAt20}d</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
