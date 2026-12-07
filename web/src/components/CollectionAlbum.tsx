"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Gamepad2, Lock, Search, Sparkles, Unlock, X } from "lucide-react";
import { RARITY_STYLES, type PersonCardData } from "@/lib/ui-tokens";
import { PersonVisual } from "@/components/PersonVisual";

export interface CollectionCardEntry {
  person: PersonCardData;
  unlocked: boolean;
  unlockedAt: string | null;
  unlockedVia: string | null;
}

interface CollectionAlbumProps {
  entries: CollectionCardEntry[];
  rarities: readonly string[];
}

export function CollectionAlbum({ entries, rarities }: CollectionAlbumProps) {
  const [rarity, setRarity] = useState("all");
  const [status, setStatus] = useState<"all" | "unlocked" | "locked">("all");
  const [q, setQ] = useState("");

  const unlockedCount = entries.filter((e) => e.unlocked).length;
  const pct = Math.round((unlockedCount / Math.max(1, entries.length)) * 100);

  const rarityStats = useMemo(() => {
    return rarities.map((r) => {
      const subset = entries.filter((e) => e.person.cardRarity === r);
      const owned = subset.filter((e) => e.unlocked).length;
      return { rarity: r, owned, total: subset.length };
    });
  }, [entries, rarities]);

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
      {/* Progress Overview */}
      <div className="card-surface rounded-3xl p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-brass-dark)]">
              Прогресс вашего альбома
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="tabular-nums font-display text-3xl font-bold text-[var(--color-ink)]">
                {unlockedCount} / {entries.length}
              </span>
              <span className="tabular-nums text-sm font-medium text-[var(--color-ink-muted)]">
                ({pct}% открыто)
              </span>
            </div>
          </div>

          <Link
            href="/play"
            className="btn-tactile inline-flex items-center gap-2 rounded-full bg-[var(--color-ink)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-brass-dark)]"
          >
            <Gamepad2 className="h-4 w-4" />
            Открывать карточки в игре
          </Link>
        </div>

        <div className="mt-4 h-3 w-full overflow-hidden rounded-full bg-[var(--color-parchment-deep)]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[var(--color-brass)] to-amber-500 transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {rarityStats.map((rs) => {
            const st = RARITY_STYLES[rs.rarity] ?? RARITY_STYLES["Классическая"];
            return (
              <button
                key={rs.rarity}
                type="button"
                onClick={() => setRarity(rarity === rs.rarity ? "all" : rs.rarity)}
                className={`btn-tactile rounded-2xl border p-3 text-left ${
                  rarity === rs.rarity
                    ? "ring-2 ring-[var(--color-brass)] " + st.badge
                    : "border-[var(--color-border-warm)] bg-[var(--color-parchment)]/45 hover:bg-white"
                }`}
              >
                <div className="text-xs font-semibold">{rs.rarity}</div>
                <div className="tabular-nums mt-1 font-display text-lg font-bold text-[var(--color-ink)]">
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
                onClick={() => setStatus(val)}
                className={`btn-tactile rounded-full px-3.5 py-1.5 text-xs font-semibold ${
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
              onChange={(e) => setQ(e.target.value)}
              placeholder="Фильтр по эпохе, теме или ID..."
              className="w-full rounded-full border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/55 py-1.5 pl-8 pr-7 text-xs focus:border-[var(--color-brass)] focus:bg-white focus:outline-none"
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

      {/* Cards Grid */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {filtered.map(({ person, unlocked, unlockedVia }) => {
          const st = RARITY_STYLES[person.cardRarity] ?? RARITY_STYLES["Классическая"];

          if (!unlocked) {
            return (
              <div
                key={person.id}
                className="flex flex-col justify-between rounded-2xl border border-dashed border-[var(--color-border-warm)] bg-white/70 p-4 text-center"
              >
                <div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className={`rounded-full border px-2 py-0.5 font-medium ${st.badge}`}>
                      {person.cardRarity}
                    </span>
                    <span className="font-mono text-[var(--color-ink-muted)]">{person.id}</span>
                  </div>
                  <div className="my-7 flex flex-col items-center">
                    <div className="flex h-13 w-13 items-center justify-center rounded-2xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)] text-[var(--color-ink-muted)]">
                      <Lock className="h-5 w-5" />
                    </div>
                    <div className="mt-3 text-xs font-semibold uppercase tracking-wider text-[var(--color-brass-dark)]">
                      {person.era}
                    </div>
                    <div className="mt-1 text-xs text-[var(--color-ink-muted)]">
                      {person.primaryCategory}
                    </div>
                  </div>
                </div>
                <Link
                  href={`/play?mode=classic&category=${encodeURIComponent(person.primaryCategory)}`}
                  className="btn-tactile rounded-full border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/70 py-2 text-xs font-semibold text-[var(--color-ink)] hover:border-[var(--color-brass)] hover:bg-white"
                >
                  Открыть в теме «{person.primaryCategory.split(" ")[0]}» →
                </Link>
              </div>
            );
          }

          return (
            <Link
              key={person.id}
              href={`/personalities/${person.id}`}
              className={`card-surface card-interactive group flex flex-col overflow-hidden rounded-2xl border-2 p-3.5 ${st.border}`}
            >
              <PersonVisual
                fullName={person.fullName}
                era={person.era}
                primaryCategory={person.primaryCategory}
                cardRarity={person.cardRarity}
                visual={person.visual}
                size="card"
              />
              <div className="mt-3 flex flex-1 flex-col">
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${st.badge}`}
                  >
                    <Sparkles className="h-3 w-3" />
                    {person.cardRarity}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                    <Unlock className="h-3 w-3" />
                    В коллекции
                  </span>
                </div>
                <h3 className="mt-2 font-display text-lg font-bold text-[var(--color-ink)] group-hover:text-[var(--color-brass-dark)]">
                  {person.fullName}
                </h3>
                <p className="mt-1 line-clamp-2 flex-1 text-xs italic text-[var(--color-ink-muted)]">
                  «{person.cardTagline}»
                </p>
                {unlockedVia && (
                  <div className="mt-2.5 border-t border-[var(--color-border-warm)]/60 pt-2 text-[11px] text-[var(--color-ink-muted)]">
                    Открыта в режиме: {unlockedVia}
                  </div>
                )}
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
