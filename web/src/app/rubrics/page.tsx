import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Calendar,
  Clapperboard,
  HelpCircle,
  Languages,
  Lightbulb,
  UtensilsCrossed,
} from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { ALL_RUBRICS } from "@/lib/rubrics";

export const metadata: Metadata = {
  title: "Спецрубрики: кухня, слова, кино, мифы, календарь, изобретения — Jewish History Quest",
  description:
    "Шесть тематических рубрик с интерактивными квизами, карточками «Правда или миф» и справочниками по еврейской культуре, языку, кухне, кино, праздникам и изобретениям.",
};

const ICON_BY_SLUG = {
  cuisine: UtensilsCrossed,
  words: Languages,
  cinema: Clapperboard,
  myths: HelpCircle,
  calendar: Calendar,
  inventions: Lightbulb,
} as const;

export default function RubricsHubPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
      <PageHeader
        eyebrow="6 тематических рубрик · 176 новых вопросов"
        title="Спецрубрики и новые форматы"
        description="Шесть тематических рубрик с интерактивными квизами, карточками «Правда или миф» и справочниками по еврейской культуре, языку, кухне, кино, праздникам и изобретениям."
      />

      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {ALL_RUBRICS.map((rubric) => {
          const Icon = ICON_BY_SLUG[rubric.slug as keyof typeof ICON_BY_SLUG] ?? Lightbulb;
          return (
            <Link
              key={rubric.slug}
              href={rubric.href}
              className={`group flex flex-col justify-between rounded-2xl border border-[var(--color-border-warm)] bg-gradient-to-br ${rubric.accent} bg-white/90 p-6 shadow-[var(--shadow-card)] transition-transform hover:-translate-y-0.5`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--color-ink)] text-white shadow-sm group-hover:bg-[var(--color-brass-dark)]">
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="rounded-full bg-white/90 px-3 py-1 font-mono text-xs font-semibold text-[var(--color-brass-dark)] ring-1 ring-[var(--color-border-warm)]">
                    {rubric.statsLabel}
                  </span>
                </div>

                <h2 className="mt-5 font-display text-xl font-bold text-[var(--color-ink)]">
                  {rubric.title}
                </h2>
                <p className="mt-1 text-xs font-semibold text-[var(--color-brass-dark)]">
                  {rubric.tagline}
                </p>
                <p className="mt-3 text-sm leading-relaxed text-[var(--color-ink-muted)]">
                  {rubric.description}
                </p>
              </div>

              <div className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--color-ink)] group-hover:text-[var(--color-brass-dark)]">
                Открыть рубрику
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
