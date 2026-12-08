import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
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

const ERA_ACCENT: Record<string, string> = {
  "Древний мир": "#c08a2b",
  "Средние века": "#2f8f83",
  "Раннее Новое время": "#4f6fd1",
  "XIX век": "#9a5cc7",
  "XX век": "#c9485f",
  "XXI век": "#3d8bd6",
};

const ERA_ARTWORK: Record<string, string> = {
  "Древний мир": "/api/media/derived/webp/environments/JQV-ENV-0001_tablet_768w.webp",
  "Средние века": "/api/media/derived/webp/environments/JQV-ENV-0002_tablet_768w.webp",
  "Раннее Новое время": "/api/media/derived/webp/environments/JQV-ENV-0009_tablet_768w.webp",
  "XIX век": "/api/media/derived/webp/environments/JQV-ENV-0005_tablet_768w.webp",
  "XX век": "/api/media/derived/webp/environments/JQV-ENV-0006_tablet_768w.webp",
  "XXI век": "/api/media/derived/webp/mystery_backgrounds/JQV-MYS-0004_tablet_768w.webp",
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
    <>
    <PageHeader
      icon={Compass}
      eyebrow="Навигатор по эпохам"
      title="Исследовать архив цивилизации"
      description="Выберите эпоху, сферу знаний или тематическую подборку — каждый путь ведёт к подтверждённым досье и связанным квестам."
      actions={
        <Link
          href="/map"
          className="btn-tactile inline-flex items-center gap-2 rounded-full bg-[var(--color-ink)] px-5 py-3 text-sm font-semibold text-white hover:bg-[var(--color-brass-dark)]"
        >
          <MapIcon className="h-4 w-4" />
          Открыть карту мира
        </Link>
      }
    />
    <div className="mx-auto max-w-7xl px-4 py-2 sm:px-6">
      {/* 6 Historical Eras */}
      <section className="mt-10">
        <div className="flex items-center gap-2">
          <Clock className="h-5 w-5 text-[var(--color-brass-dark)]" />
          <h2 className="font-display text-2xl font-bold text-[var(--color-ink)]">
            Шесть исторических эпох
          </h2>
        </div>

        <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {ERA_ORDER.map((era, idx) => {
            const count = facets.byEra[era] ?? 0;
            const accent = ERA_ACCENT[era] ?? "#c08a2b";
            return (
              <Link
                key={era}
                href={`/personalities?era=${encodeURIComponent(era)}`}
                className="card-surface card-interactive group relative flex flex-col justify-between overflow-hidden rounded-3xl"
              >
                <div className="card-sheen relative h-36 w-full overflow-hidden bg-[#101e33]">
                  <img
                    src={ERA_ARTWORK[era]}
                    alt={era}
                    loading="lazy"
                    className="img-zoom h-full w-full object-cover opacity-85"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0b1524]/85 via-[#0b1524]/25 to-transparent" />
                  <div className="absolute inset-x-4 top-3.5 flex items-center justify-between">
                    <span
                      className="rounded-full px-2.5 py-0.5 font-mono text-xs font-bold text-white shadow-xs backdrop-blur-md"
                      style={{ backgroundColor: `${accent}dd` }}
                    >
                      0{idx + 1}
                    </span>
                    <span className="rounded-full bg-white/90 px-2.5 py-0.5 text-xs font-semibold text-[var(--color-ink)] shadow-xs backdrop-blur-md">
                      {count} личностей
                    </span>
                  </div>
                  <h3 className="absolute bottom-3 left-4 right-4 font-display text-xl font-bold text-white drop-shadow-xs">
                    {era}
                  </h3>
                </div>

                <div className="flex flex-1 flex-col justify-between p-5">
                  <p className="text-sm leading-relaxed text-[var(--color-ink-muted)]">
                    {ERA_DESCRIPTIONS[era]}
                  </p>
                  <div className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-brass-dark)]">
                    Смотреть эпоху <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </div>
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
    </>
  );
}
