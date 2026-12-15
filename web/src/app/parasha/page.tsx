import type { Metadata } from "next";
import { BookOpen, ScrollText, Sparkles } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { RubricQuizClient } from "@/components/RubricQuizClient";
import {
  getCurrentWeeklyParasha,
  PARASHA_CARDS,
  PARASHA_QUIZZES,
} from "@/lib/rubrics/parasha";
import { getWeeklyParasha30Pack } from "@/lib/rubrics/parasha-weekly-30";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Недельная глава Торы: квизы с комментариями Раши и Мидраша — Jewish History Quest",
  description:
    "Текущая недельная глава Торы (Парашат ха-Шавуа), комментарии Раши, великие Мидраши и 50 вопросов в 5 квизах по Пятикнижию.",
};

export default function ParashaPage() {
  const current = getCurrentWeeklyParasha();
  const weekly30Pack = getWeeklyParasha30Pack(current);
  const allParashaPacks = [weekly30Pack, ...PARASHA_QUIZZES];

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
      <PageHeader
        eyebrow={`Недельная глава Торы · ${current.hebrewDateRu}`}
        title="Недельная глава, Раши и Мидраш"
        description="Узнайте, какую главу Торы читают на этой неделе, познакомьтесь с классическими комментариями Раши и притчами Мидраша и пройдите 50 вопросов в 5 тематических квизах."
      />

      {/* Live This Week's Parasha Card */}
      <section className="overflow-hidden rounded-3xl border border-[var(--color-brass)]/50 bg-gradient-to-br from-[#101e33] via-[#172a45] to-[#101e33] p-6 text-white shadow-[var(--shadow-card-hover)] sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-300/35 bg-amber-400/15 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-amber-200">
            <ScrollText className="h-3.5 w-3.5" />
            Глава этой недели · Книга {current.bookRu}
          </div>
          <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1 font-mono text-xs text-slate-200">
            {current.hebrewDateRu}
          </span>
        </div>

        <div className="mt-4 flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h2 className="font-display text-3xl font-bold text-white sm:text-4xl">
            {current.nameRu}
          </h2>
          <span className="font-display text-2xl font-bold text-amber-300" dir="rtl">
            {current.nameHe}
          </span>
          <span className="text-sm font-medium text-slate-300">{current.meaning}</span>
        </div>

        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-200 sm:text-base">
          {current.summary}
        </p>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-amber-300/25 bg-white/8 p-4 backdrop-blur-sm">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-300">
              <BookOpen className="h-3.5 w-3.5" />
              Комментарий Раши
            </div>
            <p className="mt-2 text-sm leading-relaxed text-slate-100">
              {current.rashiHighlight}
            </p>
          </div>
          <div className="rounded-2xl border border-sky-300/25 bg-white/8 p-4 backdrop-blur-sm">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-sky-300">
              <Sparkles className="h-3.5 w-3.5" />
              Из Мидраша
            </div>
            <p className="mt-2 text-sm leading-relaxed text-slate-100">
              {current.midrashHighlight}
            </p>
          </div>
        </div>
      </section>

      <RubricQuizClient
        rubricSlug="parasha"
        rubricTitle="Недельная глава, Раши и Мидраш"
        referenceLabel="Справочник по Торе, Раши и Мидрашу"
        packs={allParashaPacks}
        cards={PARASHA_CARDS}
      />
    </div>
  );
}
