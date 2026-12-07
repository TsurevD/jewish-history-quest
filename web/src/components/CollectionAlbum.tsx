"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Gamepad2, Lock, Sparkles, Unlock } from "lucide-react";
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
    return entries.filter((e) => {
      if (rarity !== "all" && e.person.cardRarity !== rarity) return false;
      if (status === "unlocked" && !e.unlocked) return false;
      if (status === "locked" && e.unlocked) return false;
      return true;
    });
  }, [entries, rarity, status]);

  return (
    <div className="space-y-6">
      {/* Progress Overview */}
      <div className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-brass-dark)]">
              Прогресс коллекции
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-display text-3xl font-bold text-[var(--color-ink)]">
                {unlockedCount} / {entries.length}
              </span>
              <span className="text-sm font-medium text-[var(--color-ink-muted)]">
                ({pct}% открыто)
              </span>
            </div>
          </div>

          <Link
            href="/play"
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--color-ink)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[var(--color-brass-dark)]"
          >
            <Gamepad2 className="h-4 w-4" />
            Открывать карточки в игре
          </Link>
        </div>

        <div className="mt-4 h-3 w-full overflow-hidden rounded-full bg-[var(--color-parchment-deep)]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[var(--color-brass)] to-amber-500 transition-all"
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
                className={`rounded-xl border p-3 text-left transition ${
                  rarity === rs.rarity
                    ? "ring-2 ring-[var(--color-brass)] " + st.badge
                    : "border-[var(--color-border-warm)] bg-[var(--color-parchment)]/40 hover:bg-white"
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

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--color-border-warm)]/60 pt-4">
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
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                status === val
                  ? "bg-[var(--color-ink)] text-white"
                  : "bg-[var(--color-parchment)] text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
              }`}
            >
              {label}
            </button>
          ))}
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
                className="flex flex-col justify-between rounded-2xl border border-dashed border-[var(--color-border-warm)] bg-[var(--color-parchment)]/60 p-4 text-center"
              >
                <div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className={`rounded-full border px-2 py-0.5 font-medium ${st.badge}`}>
                      {person.cardRarity}
                    </span>
                    <span className="font-mono text-[var(--color-ink-muted)]">{person.id}</span>
                  </div>
                  <div className="my-8 flex flex-col items-center">
                    <div className="flex h-14 w-14 items-center justify-center rounded-full border border-[var(--color-border-warm)] bg-white text-[var(--color-ink-muted)]">
                      <Lock className="h-6 w-6" />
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
                  className="rounded-xl border border-[var(--color-border-warm)] bg-white py-2 text-xs font-semibold text-[var(--color-ink)] transition hover:border-[var(--color-brass)]"
                >
                  Открыть через игру →
                </Link>
              </div>
            );
          }

          return (
            <Link
              key={person.id}
              href={`/personalities/${person.id}`}
              className={`group flex flex-col overflow-hidden rounded-2xl border-2 bg-white p-3.5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${st.border}`}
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
                    Открыта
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
                    Режим открытия: {unlockedVia}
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
