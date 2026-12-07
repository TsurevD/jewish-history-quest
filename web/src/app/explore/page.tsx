import Link from "next/link";
import { ArrowRight, Compass, Clock, Layers, Sparkles, Map as MapIcon } from "lucide-react";
import {
  CATEGORY_LIST,
  ERA_ORDER,
  getAllPublishedPersons,
  getCatalogFacets,
} from "@/lib/persons-repo";
import { PersonVisual } from "@/components/PersonVisual";

export const dynamic = "force-dynamic";

const ERA_DESCRIPTIONS: Record<string, string> = {
  "Древний мир": "От античной Александрии и Иудеи до практической алхимии и эллинистической мысли.",
  "Средние века": "Золотой век Аль-Андалуса, картография Майорки, медицина, философия и поэзия.",
  "Раннее Новое время": "Эпоха великих открытий, книгопечатания, астрономии, оптики и дипломатии.",
  "XIX век": "Прорывы в микробиологии, математике, музыке, индустрии и общественной мысли.",
  "XX век": "Нобелевские открытия, квантовая физика, киноиндустрия, IT и глобальная культура.",
  "XXI век": "Современные алгоритмы, биотехнологии, ИИ и передовые научные прорывы.",
};

export default function ExplorePage() {
  const all = getAllPublishedPersons();
  const facets = getCatalogFacets(all);

  const archivalGems = all
    .filter((p) => p.cardRarity === "Архивная редкость")
    .slice(0, 4);

  const unexpectedHeroes = all
    .filter((p) => p.primaryCategory === "Необычные и неожиданные категории")
    .slice(0, 4);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-[var(--color-brass-dark)]">
            <Compass className="h-4 w-4" />
            Навигатор по эпохам и открытиям
          </div>
          <h1 className="mt-1 font-display text-3xl font-bold text-[var(--color-ink)] sm:text-4xl">
            Исследовать архив цивилизации
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--color-ink-muted)] sm:text-base">
            Выбирайте историческую эпоху, сферу человеческих знаний или тематическую
            подборку — каждый маршрут ведёт к подтверждённым досье и связанным квестам.
          </p>
        </div>

        <Link
          href="/map"
          className="inline-flex items-center gap-2 self-start rounded-xl border border-[var(--color-border-warm)] bg-white px-4 py-2.5 text-sm font-medium text-[var(--color-ink)] shadow-sm hover:border-[var(--color-brass)]"
        >
          <MapIcon className="h-4 w-4 text-[var(--color-brass-dark)]" />
          Открыть историческую карту
        </Link>
      </div>

      {/* 6 Historical Eras */}
      <section className="mt-10">
        <div className="flex items-center gap-2">
          <Clock className="h-5 w-5 text-[var(--color-brass-dark)]" />
          <h2 className="font-display text-2xl font-bold text-[var(--color-ink)]">
            Шесть исторических эпох
          </h2>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {ERA_ORDER.map((era, idx) => {
            const count = facets.byEra[era] ?? 0;
            return (
              <Link
                key={era}
                href={`/personalities?era=${encodeURIComponent(era)}`}
                className="group relative flex flex-col justify-between rounded-2xl border border-[var(--color-border-warm)] bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-[var(--color-brass)] hover:shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-semibold text-[var(--color-brass-dark)]">
                      0{idx + 1}
                    </span>
                    <span className="rounded-full bg-[var(--color-parchment)] px-2.5 py-0.5 text-xs font-semibold text-[var(--color-ink)]">
                      {count} личностей
                    </span>
                  </div>
                  <h3 className="mt-2 font-display text-xl font-bold text-[var(--color-ink)] group-hover:text-[var(--color-brass-dark)]">
                    {era}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-ink-muted)]">
                    {ERA_DESCRIPTIONS[era]}
                  </p>
                </div>
                <div className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-brass-dark)]">
                  Смотреть эпоху <ArrowRight className="h-3.5 w-3.5" />
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* 8 Categories */}
      <section className="mt-12">
        <div className="flex items-center gap-2">
          <Layers className="h-5 w-5 text-[var(--color-brass-dark)]" />
          <h2 className="font-display text-2xl font-bold text-[var(--color-ink)]">
            Области вклада в цивилизацию
          </h2>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {CATEGORY_LIST.map((cat) => {
            const count = facets.byCategory[cat] ?? 0;
            return (
              <Link
                key={cat}
                href={`/personalities?category=${encodeURIComponent(cat)}`}
                className="group flex items-center justify-between rounded-xl border border-[var(--color-border-warm)] bg-white px-4 py-3.5 shadow-sm transition hover:border-[var(--color-brass)]"
              >
                <span className="text-sm font-semibold text-[var(--color-ink)] group-hover:text-[var(--color-brass-dark)]">
                  {cat}
                </span>
                <span className="ml-2 shrink-0 rounded-full bg-[var(--color-brass-soft)] px-2.5 py-0.5 text-xs font-bold text-[var(--color-brass-dark)]">
                  {count}
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Curated Shelf: Archival Rarity */}
      <section className="mt-12">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-amber-700" />
            <h2 className="font-display text-2xl font-bold text-[var(--color-ink)]">
              Подборка: Архивная редкость
            </h2>
          </div>
          <Link
            href={`/personalities?rarity=${encodeURIComponent("Архивная редкость")}`}
            className="text-sm font-medium text-[var(--color-brass-dark)] hover:underline"
          >
            Все ({facets.byRarity["Архивная редкость"] ?? 0}) →
          </Link>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {archivalGems.map((p) => (
            <Link
              key={p.id}
              href={`/personalities/${p.id}`}
              className="group rounded-2xl border border-amber-300/70 bg-white p-3.5 shadow-sm transition hover:border-amber-500"
            >
              <PersonVisual
                fullName={p.fullName}
                era={p.era}
                primaryCategory={p.primaryCategory}
                cardRarity={p.cardRarity}
                visual={p.visual}
                size="card"
              />
              <div className="mt-2.5 text-xs font-medium text-amber-800">{p.lifespan}</div>
              <div className="mt-0.5 font-display text-base font-bold text-[var(--color-ink)] group-hover:text-[var(--color-brass-dark)]">
                {p.fullName}
              </div>
              <p className="mt-1 line-clamp-2 text-xs text-[var(--color-ink-muted)]">
                {p.mainAchievement}
              </p>
            </Link>
          ))}
        </div>
      </section>

      {/* Curated Shelf: Unexpected Discoveries */}
      <section className="mt-12">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-bold text-[var(--color-ink)]">
            Неожиданные категории и первооткрыватели
          </h2>
          <Link
            href={`/personalities?category=${encodeURIComponent("Необычные и неожиданные категории")}`}
            className="text-sm font-medium text-[var(--color-brass-dark)] hover:underline"
          >
            Все ({facets.byCategory["Необычные и неожиданные категории"] ?? 0}) →
          </Link>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {unexpectedHeroes.map((p) => (
            <Link
              key={p.id}
              href={`/personalities/${p.id}`}
              className="group rounded-2xl border border-[var(--color-border-warm)] bg-white p-3.5 shadow-sm transition hover:border-[var(--color-brass)]"
            >
              <PersonVisual
                fullName={p.fullName}
                era={p.era}
                primaryCategory={p.primaryCategory}
                cardRarity={p.cardRarity}
                visual={p.visual}
                size="card"
              />
              <div className="mt-2.5 text-xs text-[var(--color-ink-muted)]">{p.era}</div>
              <div className="mt-0.5 font-display text-base font-bold text-[var(--color-ink)] group-hover:text-[var(--color-brass-dark)]">
                {p.fullName}
              </div>
              <p className="mt-1 line-clamp-2 text-xs text-[var(--color-ink-muted)]">
                {p.littleKnownFact}
              </p>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
