import type { Metadata } from "next";
import { BookOpen, ScrollText } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { RubricQuizClient } from "@/components/RubricQuizClient";
import { ParashaPlayArea } from "@/components/ParashaPlayArea";
import { getCurrentWeeklyParasha } from "@/lib/rubrics/parasha";
import {
  getWeeklyParashaPacks,
  VAYECHI_REFERENCE_CARDS,
} from "@/lib/rubrics/parasha-weekly-30";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Недельная глава Торы: квиз с объяснениями — Jewish History Quiz",
  description:
    "Квиз по текущей недельной главе Торы с короткими объяснениями.",
};

export default function ParashaPage() {
  const current = getCurrentWeeklyParasha();
  const weeklyPacks = getWeeklyParashaPacks(current);

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
      <PageHeader
        eyebrow={`Глава недели · ${current.hebrewDateRu}`}
        title={`Глава недели: ${current.nameRu}`}
        description="Прочитайте вопрос и выберите ответ. После старта описание главы свернётся, чтобы вопрос был сразу на экране."
      />

      <ParashaPlayArea
        intro={
          <section className="rounded-3xl border border-[var(--color-border-warm)] bg-white p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--color-brass-dark)]">
                <ScrollText className="h-4 w-4" />
                Глава этой недели · Книга {current.bookRu}
              </div>
              <span className="text-sm text-[var(--color-ink-muted)]">{current.hebrewDateRu}</span>
            </div>
            <h2 className="mt-3 font-display text-3xl font-bold text-[var(--color-ink)]">{current.nameRu}</h2>
            <p className="mt-1 text-base text-[var(--color-ink-muted)]">{current.meaning}</p>
            <p className="mt-3 max-w-3xl text-base leading-relaxed text-[var(--color-ink)]">{current.summary}</p>
            <div className="mt-5 grid gap-4 md:grid-cols-2">
              <div className="rounded-2xl bg-[var(--color-parchment)] p-4">
                <div className="flex items-center gap-1.5 text-sm font-semibold text-[var(--color-ink)]">
                  <BookOpen className="h-4 w-4" />
                  Комментарий Раши
                </div>
                <p className="mt-2 text-base leading-relaxed text-[var(--color-ink)]">{current.rashiHighlight}</p>
              </div>
              <div className="rounded-2xl bg-[var(--color-parchment)] p-4">
                <div className="text-sm font-semibold text-[var(--color-ink)]">Из Мидраша</div>
                <p className="mt-2 text-base leading-relaxed text-[var(--color-ink)]">{current.midrashHighlight}</p>
              </div>
            </div>
          </section>
        }
      >
        <RubricQuizClient
          rubricSlug="parasha"
          rubricTitle={`Глава «${current.nameRu}»`}
          referenceLabel="Главные идеи, Раши и Мидраш"
          packs={weeklyPacks}
          cards={VAYECHI_REFERENCE_CARDS}
        />
      </ParashaPlayArea>
    </div>
  );
}
