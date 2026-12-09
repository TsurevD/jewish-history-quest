"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Gamepad2, Lock, Search, Sparkles, Unlock, X } from "lucide-react";
import { RARITY_STYLES, type CardVisual } from "@/lib/ui-tokens";
import { PersonVisual } from "@/components/PersonVisual";

/**
 * Compact album entry. `e`/`c`/`r` index into the `eras`/`categories`/`rarities`
 * tables passed alongside; `u` is present only for unlocked cards, so locked
 * cards never ship names or art (and the page stays small on phones).
 */
export interface CollectionCardEntry {
  id: string;
  e: number;
  c: number;
  r: number;
  /** Has custom collector art (revealed on unlock). */
  art?: 1;
  u?: {
    fullName: string;
    cardTagline: string;
    visual: CardVisual | null;
    cardArtSrc: string | null;
    unlockedVia: string | null;
  };
}

interface CollectionAlbumProps {
  entries: CollectionCardEntry[];
  eras: readonly string[];
  categories: readonly string[];
  rarities: readonly string[];
  /** Rarity tiers shown as progress counters (in display order). */
  rarityOrder: readonly string[];
}

const PAGE_SIZE = 40;

const RARITY_GLOW: Record<string, string> = {
  "Классическая": "#94a3b8",
  "Редкая": "#3b82f6",
  "Эпическая": "#a855f7",
  "Архивная редкость": "#d4a03a",
};

const ERA_BACKDROP: Record<string, string> = {
  "Древний мир": "/api/media/derived/webp/environments/JQV-ENV-0001_tablet_768w.webp",
  "Средние века": "/api/media/derived/webp/environments/JQV-ENV-0002_tablet_768w.webp",
  "Раннее Новое время": "/api/media/derived/webp/environments/JQV-ENV-0009_tablet_768w.webp",
  "XIX век": "/api/media/derived/webp/environments/JQV-ENV-0005_tablet_768w.webp",
  "XX век": "/api/media/derived/webp/environments/JQV-ENV-0006_tablet_768w.webp",
  "XXI век": "/api/media/derived/webp/mystery_backgrounds/JQV-MYS-0004_tablet_768w.webp",
};

function getLockedBackdrop(era: string, category: string): string {
  const cat = category.toLowerCase();
  if (cat.includes("медицин") || cat.includes("биолог")) {
    return era === "Древний мир" || era === "Средние века"
      ? "/api/media/derived/webp/quiz_illustrations/JQV-QIZ-0001_tablet_768w.webp"
      : "/api/media/derived/webp/quiz_illustrations/JQV-QIZ-0005_tablet_768w.webp";
  }
  if (cat.includes("музык") || cat.includes("искусств") || cat.includes("культур") || cat.includes("кино")) {
    return "/api/media/derived/webp/quiz_illustrations/JQV-QIZ-0004_tablet_768w.webp";
  }
  if (cat.includes("философ") || cat.includes("лит") || cat.includes("религ") || cat.includes("мысл")) {
    return "/api/media/derived/webp/illustrations/JQV-ILL-0004_tablet_768w.webp";
  }
  if (cat.includes("математ") || cat.includes("физик") || cat.includes("астроном") || cat.includes("наук")) {
    return era === "XX век" || era === "XXI век"
      ? "/api/media/derived/webp/illustrations/JQV-ILL-0003_tablet_768w.webp"
      : "/api/media/derived/webp/quiz_illustrations/JQV-QIZ-0003_tablet_768w.webp";
  }
  return ERA_BACKDROP[era] ?? "/api/media/derived/webp/mystery_backgrounds/JQV-MYS-0001_tablet_768w.webp";
}

const SHOWCASE_CARDS = [
  {
    src: "/api/media/derived/webp/character_cards/JQV-CRD-0006_card_600x840.webp",
    alt: "Шмуэль ха-Нагид",
    cls: "-rotate-6 translate-y-2 hidden sm:block",
  },
  {
    src: "/api/media/derived/webp/character_cards/JQV-CRD-0005_card_600x840.webp",
    alt: "Мария Профетисса",
    cls: "z-10 ring-2 ring-amber-300/80 shadow-2xl",
  },
  {
    src: "/api/media/derived/webp/character_cards/JQV-CRD-0010_card_600x840.webp",
    alt: "Самуэль Паллаче",
    cls: "rotate-6 translate-y-2",
  },
];

export function CollectionAlbum({ entries: compactEntries, eras, categories, rarities, rarityOrder }: CollectionAlbumProps) {
  const [rarity, setRarity] = useState("all");
  const [status, setStatus] = useState<"all" | "unlocked" | "locked">("all");
  const [q, setQ] = useState("");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  // Expand the compact wire format into the shape the cards render.
  const entries = useMemo(
    () =>
      compactEntries.map((en) => ({
        person: {
          id: en.id,
          era: eras[en.e] ?? "",
          primaryCategory: categories[en.c] ?? "",
          cardRarity: rarities[en.r] ?? "Классическая",
          fullName: en.u?.fullName ?? "",
          cardTagline: en.u?.cardTagline ?? "",
          visual: en.u?.visual ?? null,
        },
        unlocked: Boolean(en.u),
        unlockedVia: en.u?.unlockedVia ?? null,
        cardArtSrc: en.u?.cardArtSrc ?? null,
        hasCustomArt: Boolean(en.art),
      })),
    [compactEntries, eras, categories, rarities]
  );

  const unlockedCount = entries.filter((e) => e.unlocked).length;
  const pct = Math.round((unlockedCount / Math.max(1, entries.length)) * 100);

  const rarityStats = useMemo(() => {
    return rarityOrder.map((r) => {
      const subset = entries.filter((e) => e.person.cardRarity === r);
      const owned = subset.filter((e) => e.unlocked).length;
      return { rarity: r, owned, total: subset.length };
    });
  }, [entries, rarityOrder]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return entries.filter((e) => {
      if (rarity !== "all" && e.person.cardRarity !== rarity) return false;
      if (status === "unlocked" && !e.unlocked) return false;
      if (status === "locked" && e.unlocked) return false;
      if (needle) {
        const hay = `${e.person.id} ${e.person.era} ${e.person.primaryCategory} ${
          e.unlocked ? e.person.fullName : ""
        }`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [entries, rarity, status, q]);

  return (
    <div className="space-y-6">
      {/* Illustrated Collector Showcase & Progress Overview */}
      <div className="card-surface overflow-hidden rounded-3xl">
        {/* Top Collector Banner with Fanned Real Character Cards */}
        <div className="relative overflow-hidden bg-[#0c1726] px-5 py-6 text-white sm:px-7">
          <img
            src="/api/media/derived/webp/mystery_backgrounds/JQV-MYS-0001_tablet_768w.webp"
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25 mix-blend-luminosity"
          />
          <div className="aurora-glow pointer-events-none absolute -right-10 -top-12 h-56 w-56 rounded-full bg-amber-400/25 blur-3xl" />

          <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="max-w-xl">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/30 bg-amber-400/12 px-3 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-amber-200">
                <Sparkles className="h-3 w-3" />
                Прогресс вашего альбома
              </div>
              <div className="mt-2 flex items-baseline gap-2.5">
                <span className="font-display text-3xl font-bold text-white sm:text-4xl">
                  {unlockedCount} / {entries.length}
                </span>
                <span className="tabular-nums text-sm font-medium text-amber-200/90">
                  ({pct}% открыто)
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300 sm:text-sm">
                Отвечайте верно в квестах и викторинах, чтобы снимать печать с закрытых карт и открывать уникальные иллюстрированные арты.
              </p>
              <div className="mt-4">
                <Link
                  href="/play"
                  className="btn-tactile card-sheen inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#c08a2b] to-[#d69e38] px-5 py-2.5 text-sm font-semibold text-white shadow-[0_10px_28px_-6px_rgba(224,171,67,0.65)] hover:brightness-105"
                >
                  <Gamepad2 className="h-4 w-4" />
                  Открывать карточки в игре
                </Link>
              </div>
            </div>

            {/* Fanned Preview of Collectible Character Cards */}
            <div className="flex shrink-0 items-center justify-center -space-x-4 pt-1 sm:pr-2">
              {SHOWCASE_CARDS.map((c) => (
                <img
                  key={c.alt}
                  src={c.src}
                  alt={c.alt}
                  className={`h-24 w-[4.25rem] rounded-xl object-cover shadow-xl ring-1 ring-white/25 transition-transform duration-300 hover:-translate-y-2 sm:h-36 sm:w-26 ${c.cls}`}
                />
              ))}
            </div>
          </div>

          <div className="relative mt-5 h-2.5 w-full overflow-hidden rounded-full bg-white/12">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-400 via-[#e0ab43] to-amber-200 transition-all duration-300"
              style={{ width: `${Math.max(pct, unlockedCount > 0 ? 2 : 0)}%` }}
            />
          </div>
        </div>

        {/* Rarity Counters & Filters */}
        <div className="p-4 sm:p-6">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
            {rarityStats.map((rs) => {
              const st = RARITY_STYLES[rs.rarity] ?? RARITY_STYLES["Классическая"];
              const glow = RARITY_GLOW[rs.rarity] ?? RARITY_GLOW["Классическая"];
              const isActive = rarity === rs.rarity;
              return (
                <button
                  key={rs.rarity}
                  type="button"
                  onClick={() => {
                    setRarity(isActive ? "all" : rs.rarity);
                    setVisibleCount(PAGE_SIZE);
                  }}
                  className={`btn-tactile rounded-2xl border p-3 text-left ${
                    isActive
                      ? "ring-2 ring-[var(--color-brass)] " + st.badge
                      : "border-[var(--color-border-warm)] bg-[var(--color-parchment)]/45 hover:bg-white"
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: glow }}
                    />
                    <span className="truncate">{rs.rarity}</span>
                  </div>
                  <div className="mt-1 tabular-nums font-display text-lg font-bold text-[var(--color-ink)]">
                    {rs.owned} / {rs.total}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="mt-4 flex flex-col justify-between gap-3 border-t border-[var(--color-border-warm)]/60 pt-4 sm:flex-row sm:items-center">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  ["all", `Все (${entries.length})`],
                  ["unlocked", `Открытые (${unlockedCount})`],
                  ["locked", `Закрытые (${entries.length - unlockedCount})`],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => {
                    setStatus(val);
                    setVisibleCount(PAGE_SIZE);
                  }}
                  className={`btn-tactile min-h-[36px] rounded-full px-3.5 py-1.5 text-xs font-semibold lg:min-h-0 ${
                    status === val
                      ? "bg-[var(--color-ink)] text-white"
                      : "bg-[var(--color-parchment)] text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="relative sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-ink-muted)]" />
              <input
                type="search"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setVisibleCount(PAGE_SIZE);
                }}
                placeholder="Фильтр по эпохе, теме или ID…"
                className="h-10 w-full rounded-full border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/55 pl-8 pr-7 text-xs focus:border-[var(--color-brass)] focus:bg-white focus:outline-none sm:h-9"
              />
              {q && (
                <button
                  type="button"
                  onClick={() => setQ("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--color-ink-muted)]"
                  aria-label="Очистить"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Illustrated Trading-Card Grid */}
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
        {filtered.slice(0, visibleCount).map(({ person, unlocked, unlockedVia, cardArtSrc, hasCustomArt }) => {
          const st = RARITY_STYLES[person.cardRarity] ?? RARITY_STYLES["Классическая"];
          const glow = RARITY_GLOW[person.cardRarity] ?? RARITY_GLOW["Классическая"];
          const isRare = person.cardRarity === "Архивная редкость" || person.cardRarity === "Эпическая";

          if (!unlocked) {
            const backdropSrc = getLockedBackdrop(person.era, person.primaryCategory);
            return (
              <Link
                key={person.id}
                href={`/play?mode=classic&category=${encodeURIComponent(person.primaryCategory)}`}
                prefetch={false}
                className={`card-sheen group relative flex aspect-[3/4] flex-col items-center justify-between overflow-hidden rounded-2xl bg-[#0e1b2e] p-3 text-center transition-transform duration-300 [transition-timing-function:var(--ease-out-strong)] hover:-translate-y-1.5 ${
                  isRare ? "foil-rare-ring" : "ring-1 ring-white/10"
                }`}
              >
                {/* Atmospheric Era/Artifact Engraving behind locked seal */}
                <img
                  src={backdropSrc}
                  alt=""
                  loading="lazy"
                  aria-hidden="true"
                  className="img-zoom pointer-events-none absolute inset-0 h-full w-full object-cover opacity-[0.38] saturate-[0.75]"
                />
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background: `radial-gradient(110% 80% at 50% 10%, ${glow}42, rgba(12, 23, 38, 0.72) 60%, rgba(9, 17, 29, 0.94) 100%)`,
                  }}
                />
                <div
                  className="pointer-events-none absolute inset-2 rounded-xl border"
                  style={{ borderColor: `${glow}55` }}
                />

                <div className="relative flex w-full items-center justify-between gap-1 text-[10px]">
                  <span className="font-mono text-white/60">{person.id}</span>
                  <span
                    className="truncate rounded-full border px-1.5 py-0.5 font-semibold backdrop-blur-xs"
                    style={{
                      color: "#fff",
                      borderColor: `${glow}77`,
                      background: `${glow}44`,
                    }}
                  >
                    {person.cardRarity}
                  </span>
                </div>

                <div className="relative flex flex-col items-center">
                  <div
                    className="flex h-12 w-12 items-center justify-center rounded-full border border-white/25 bg-slate-950/60 text-amber-200 shadow-lg backdrop-blur-md transition-all group-hover:scale-105 group-hover:bg-[var(--color-brass)] group-hover:text-white"
                    style={{ boxShadow: `0 0 22px -4px ${glow}` }}
                  >
                    <Lock className="h-5 w-5" />
                  </div>
                  <div className="mt-2.5 rounded-full bg-black/40 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-amber-200 backdrop-blur-xs">
                    {person.era}
                  </div>
                  <div className="mt-1 line-clamp-2 px-1.5 text-[11px] font-medium text-white/80 drop-shadow-xs">
                    {person.primaryCategory}
                  </div>
                </div>

                <div className="relative flex flex-col items-center gap-1">
                  {hasCustomArt && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2 py-0.5 text-[9.5px] font-semibold text-amber-200 ring-1 ring-amber-300/35 backdrop-blur-xs">
                      <Sparkles className="h-2.5 w-2.5" />
                      Коллекционный арт
                    </span>
                  )}
                  <span className="text-[11px] font-semibold text-white/75 transition-colors group-hover:text-amber-200">
                    Открыть в игре →
                  </span>
                </div>
              </Link>
            );
          }

          return (
            <Link
              key={person.id}
              href={`/personalities/${person.id}`}
              prefetch={false}
              className="card-sheen group relative flex aspect-[3/4] flex-col overflow-hidden rounded-2xl bg-white transition-transform duration-300 [transition-timing-function:var(--ease-out-strong)] hover:-translate-y-1.5"
              style={{ boxShadow: `0 0 0 2px ${glow}, 0 14px 32px -14px ${glow}` }}
            >
              {cardArtSrc ? (
                <img src={cardArtSrc} alt={person.fullName} loading="lazy" className="img-zoom h-full w-full object-cover" />
              ) : (
                <>
                  <div className="p-2 pb-0">
                    <PersonVisual
                      fullName={person.fullName}
                      era={person.era}
                      primaryCategory={person.primaryCategory}
                      cardRarity={person.cardRarity}
                      visual={person.visual}
                      size="thumb"
                    />
                  </div>
                  <div className="flex flex-1 flex-col p-3">
                    <h3 className="line-clamp-2 font-display text-sm font-bold leading-snug text-[var(--color-ink)]">
                      {person.fullName}
                    </h3>
                    <p className="mt-1 line-clamp-2 text-[11px] italic text-[var(--color-ink-muted)]">
                      «{person.cardTagline}»
                    </p>
                  </div>
                </>
              )}
              {!cardArtSrc && (
                <span
                  className={`absolute left-2 top-2 inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-semibold shadow-sm ${st.badge}`}
                >
                  <Sparkles className="h-2.5 w-2.5" />
                  {person.cardRarity}
                </span>
              )}
              {unlockedVia && (
                <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold text-white shadow-sm">
                  <Unlock className="h-2.5 w-2.5" />
                </span>
              )}
            </Link>
          );
        })}
      </div>

      {/* Pagination Load More */}
      {visibleCount < filtered.length && (
        <div className="flex flex-col items-center gap-2 pt-2">
          <button
            type="button"
            onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
            className="btn-tactile rounded-full border border-[var(--color-border-warm)] bg-white px-6 py-2.5 text-sm font-semibold text-[var(--color-ink)] shadow-xs hover:border-[var(--color-brass)] hover:bg-[var(--color-parchment)]"
          >
            Показать ещё ({Math.min(PAGE_SIZE, filtered.length - visibleCount)} из {filtered.length - visibleCount})
          </button>
          <span className="text-xs text-[var(--color-ink-muted)]">
            Показано {Math.min(visibleCount, filtered.length)} из {filtered.length}
          </span>
        </div>
      )}
    </div>
  );
}
