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
  cardArtSrc?: string | null;
}

interface CollectionAlbumProps {
  entries: CollectionCardEntry[];
  rarities: readonly string[];
}

const RARITY_GLOW: Record<string, string> = {
  "Классическая": "#94a3b8",
  "Редкая": "#3b82f6",
  "Эпическая": "#a855f7",
  "Архивная редкость": "#d4a03a",
};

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
              <span className="font-display text-3xl font-bold text-[var(--color-ink)]">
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
                <div className="mt-1 font-display text-lg font-bold text-[var(--color-ink)]">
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

      {/* Trading-card grid */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {filtered.map(({ person, unlocked, unlockedVia, cardArtSrc }) => {
          const st = RARITY_STYLES[person.cardRarity] ?? RARITY_STYLES["Классическая"];
          const glow = RARITY_GLOW[person.cardRarity] ?? RARITY_GLOW["Классическая"];

          if (!unlocked) {
            return (
              <Link
                key={person.id}
                href={`/play?mode=classic&category=${encodeURIComponent(person.primaryCategory)}`}
                className="group relative flex aspect-[3/4] flex-col items-center justify-between overflow-hidden rounded-2xl bg-[#13233a] p-3 text-center ring-1 ring-white/5 transition-transform duration-300 [transition-timing-function:var(--ease-out-strong)] hover:-translate-y-1"
                style={{
                  backgroundImage:
                    "radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1px), radial-gradient(100% 70% at 50% 0%, rgba(192,138,43,0.18), transparent 60%)",
                  backgroundSize: "12px 12px, auto",
                }}
              >
                <div className="pointer-events-none absolute inset-2 rounded-xl border border-white/10" />
                <div className="relative flex w-full items-center justify-between text-[10px]">
                  <span className="font-mono text-white/35">{person.id}</span>
                  <span className="rounded-full px-1.5 py-0.5 font-semibold" style={{ color: glow, background: `${glow}22` }}>
                    {person.cardRarity}
                  </span>
                </div>
                <div className="relative flex flex-col items-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white/5 text-white/50 ring-1 ring-white/10 transition-colors group-hover:bg-[var(--color-brass)] group-hover:text-white">
                    <Lock className="h-5 w-5" />
                  </div>
                  <div className="mt-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--color-brass)]">
                    {person.era}
                  </div>
                  <div className="mt-1 line-clamp-2 px-2 text-[11px] text-white/45">{person.primaryCategory}</div>
                </div>
                <div className="relative text-[11px] font-semibold text-white/40 transition-colors group-hover:text-amber-200">
                  Открыть в игре →
                </div>
              </Link>
            );
          }

          return (
            <Link
              key={person.id}
              href={`/personalities/${person.id}`}
              className="group relative flex aspect-[3/4] flex-col overflow-hidden rounded-2xl bg-white transition-transform duration-300 [transition-timing-function:var(--ease-out-strong)] hover:-translate-y-1"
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
    </div>
  );
}
