import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Calendar,
  Camera,
  Clapperboard,
  FileSearch,
  Flag,
  Grid3X3,
  Headphones,
  HelpCircle,
  Images,
  Languages,
  Lightbulb,
  Music,
  Newspaper,
  Puzzle,
  Scale,
  ScrollText,
  UtensilsCrossed,
} from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { ALL_RUBRICS } from "@/lib/rubrics";

export const metadata: Metadata = {
  title: "Рубрики, кроссворды и конкурсы — Jewish History Quest",
  description:
    "Компактный каталог разделов на русском языке: кроссворды и ребусы, детектив и сатира, фото- и музыкальные конкурсы, традиция и Израиль, культура и наука.",
};

const ICON_BY_SLUG = {
  crossword: Grid3X3,
  "cryptic-crossword": Puzzle,
  "word-search": Grid3X3,
  rebus: Images,
  investigation: FileSearch,
  satire: Newspaper,
  "truth-or-satire": Scale,
  parasha: ScrollText,
  israel: Flag,
  "photo-contest": Camera,
  "klezmer-contest": Music,
  cuisine: UtensilsCrossed,
  words: Languages,
  cinema: Clapperboard,
  myths: HelpCircle,
  calendar: Calendar,
  inventions: Lightbulb,
} as const;

const NEW_SLUGS = new Set([
  "crossword",
  "cryptic-crossword",
  "word-search",
  "rebus",
  "investigation",
  "satire",
  "truth-or-satire",
]);

const RUBRIC_GROUPS = [
  {
    id: "puzzles",
    title: "Кроссворды и слова",
    short: "Кроссворды",
    subtitle: "Классический и логический кроссворды, поиск слов и ребусы",
    slugs: ["crossword", "cryptic-crossword", "word-search", "rebus"],
  },
  {
    id: "stories",
    title: "Детектив, сатира и факты",
    short: "Детектив и сатира",
    subtitle: "Архивные расследования, шаржи и проверка фактов",
    slugs: ["investigation", "satire", "truth-or-satire", "myths"],
  },
  {
    id: "media",
    title: "Фото и музыка",
    short: "Фото и музыка",
    subtitle: "Подлинные фотографии, музыкальные квизы и архив записей",
    slugs: ["photo-contest", "klezmer-contest"],
  },
  {
    id: "tradition",
    title: "Традиция и Израиль",
    short: "Традиция и Израиль",
    subtitle: "Недельная глава, народы страны, календарь и кухня",
    slugs: ["parasha", "israel", "calendar", "cuisine"],
  },
  {
    id: "culture",
    title: "Язык, культура и наука",
    short: "Культура и наука",
    subtitle: "Иврит и идиш, кино и театр, изобретения и открытия",
    slugs: ["words", "cinema", "inventions"],
  },
];

export default function RubricsHubPage() {
  const bySlug = new Map(ALL_RUBRICS.map((r) => [r.slug, r]));

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-6 sm:px-6 sm:py-8">
      <PageHeader
        eyebrow="5 объединённых разделов"
        title="Рубрики, игры и кроссворды"
        description="Похожие темы собраны вместе — выберите раздел и сразу переходите к игре."
      />

      {/* Compact Jump Bar */}
      <nav
        aria-label="Быстрый переход к разделам"
        className="flex flex-wrap gap-2"
      >
        {RUBRIC_GROUPS.map((g) => (
          <a
            key={g.id}
            href={`#${g.id}`}
            className="btn-tactile rounded-full border border-[var(--color-border-warm)] bg-white px-3.5 py-1.5 text-xs font-semibold text-[var(--color-ink)] shadow-2xs hover:border-[var(--color-brass)] hover:bg-[var(--color-brass-soft)]"
          >
            {g.short}
          </a>
        ))}
      </nav>

      {RUBRIC_GROUPS.map((group) => {
        const items = group.slugs
          .map((slug) => bySlug.get(slug))
          .filter((r): r is NonNullable<typeof r> => Boolean(r));

        return (
          <section key={group.id} id={group.id} className="scroll-mt-20 space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-[var(--color-border-warm)]/80 pb-2">
              <h2 className="font-display text-xl font-bold text-[var(--color-ink)] sm:text-2xl">
                {group.title}
              </h2>
              <p className="text-xs text-[var(--color-ink-muted)] sm:text-sm">
                {group.subtitle}
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {items.map((rubric) => {
                const Icon = ICON_BY_SLUG[rubric.slug as keyof typeof ICON_BY_SLUG] ?? Lightbulb;
                const isNew = NEW_SLUGS.has(rubric.slug);
                return (
                  <Link
                    key={rubric.slug}
                    href={rubric.href}
                    className={`card-surface card-interactive group flex flex-col justify-between rounded-2xl bg-gradient-to-br ${rubric.accent} bg-white/95 p-4`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--color-ink)] text-white shadow-2xs transition-colors group-hover:bg-[var(--color-brass-dark)]">
                          <Icon className="h-4 w-4" />
                        </span>
                        {isNew ? (
                          <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                            Новое
                          </span>
                        ) : (
                          <ArrowRight className="h-3.5 w-3.5 text-[var(--color-ink-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--color-brass-dark)]" />
                        )}
                      </div>

                      <h3 className="mt-3 font-display text-base font-bold leading-snug text-[var(--color-ink)] group-hover:text-[var(--color-brass-dark)]">
                        {rubric.shortTitle}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--color-ink-muted)]">
                        {rubric.tagline}
                      </p>
                    </div>

                    <div className="mt-3 inline-flex self-start rounded-full bg-white/92 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--color-brass-dark)] ring-1 ring-[var(--color-border-warm)]">
                      {rubric.statsLabel}
                    </div>
                  </Link>
                );
              })}

              {/* Merge Klezmer Music Archive right inside "Фото и музыка" */}
              {group.id === "media" && (
                <Link
                  href="/klezmer"
                  className="card-surface card-interactive group flex flex-col justify-between rounded-2xl bg-gradient-to-br from-[#101e33] to-[#1d3557] p-4 text-white sm:col-span-2 lg:col-span-2"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-400/20 text-amber-200 ring-1 ring-amber-300/35">
                        <Headphones className="h-4 w-4" />
                      </span>
                      <ArrowRight className="h-4 w-4 text-amber-300 transition-transform group-hover:translate-x-0.5" />
                    </div>
                    <h3 className="mt-3 font-display text-base font-bold text-white">
                      Фонотека клезмеров (1911–2023)
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-200/90">
                      Слушайте очищенные архивные записи и читайте истории песен прямо в браузере.
                    </p>
                  </div>
                  <div className="mt-3 inline-flex self-start rounded-full bg-white/12 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-amber-200">
                    294 записи
                  </div>
                </Link>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
