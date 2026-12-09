"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  LayoutGrid,
  List,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { RARITY_STYLES, type PersonCardData as PersonListItem } from "@/lib/ui-tokens";
import { PersonVisual } from "@/components/PersonVisual";

interface PersonalitiesCatalogProps {
  initialPersons: PersonListItem[];
  eras: readonly string[];
  categories: readonly string[];
  rarities: readonly string[];
  initialFilters?: {
    q?: string;
    era?: string;
    category?: string;
    rarity?: string;
  };
}

type SortKey = "featured" | "era_asc" | "era_desc" | "name_asc" | "difficulty_desc" | "rarity";

const selectCls =
  "h-11 w-full rounded-xl border border-[var(--color-border-warm)] bg-white px-3 text-sm font-medium text-[var(--color-ink)] transition-colors hover:border-[var(--color-brass)] focus:border-[var(--color-brass)] focus:outline-none lg:h-10 lg:w-auto lg:text-xs";

function SelectPill({
  value,
  onChange,
  label,
  children,
  active,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
  children: React.ReactNode;
  active?: boolean;
}) {
  return (
    <div className="relative">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label}
        className={`${selectCls} ${active ? "border-[var(--color-ink)] bg-[var(--color-ink)] text-white hover:border-[var(--color-ink)]" : ""}`}
      >
        {children}
      </select>
    </div>
  );
}

const PAGE_SIZE = 36;

export function PersonalitiesCatalog({
  initialPersons,
  eras,
  categories,
  rarities,
  initialFilters,
}: PersonalitiesCatalogProps) {
  const [q, setQ] = useState(initialFilters?.q ?? "");
  const [era, setEra] = useState(initialFilters?.era ?? "all");
  const [category, setCategory] = useState(initialFilters?.category ?? "all");
  const [rarity, setRarity] = useState(initialFilters?.rarity ?? "all");
  const [difficulty, setDifficulty] = useState<string>("all");
  const [onlyPortraits, setOnlyPortraits] = useState(false);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [sort, setSort] = useState<SortKey>("featured");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = initialPersons.filter((p) => {
      if (needle) {
        const hay = [
          p.fullName,
          ...p.alternativeNames,
          p.profession,
          p.mainAchievement,
          p.birthPlace,
          p.countryRegion,
          p.id,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      if (era !== "all" && p.era !== era) return false;
      if (category !== "all" && p.primaryCategory !== category) return false;
      if (rarity !== "all" && p.cardRarity !== rarity) return false;
      if (difficulty !== "all" && p.quizDifficulty !== Number(difficulty)) return false;
      if (onlyPortraits && !p.visual) return false;
      return true;
    });

    const rarityRank = (r: string) => {
      const idx = rarities.indexOf(r);
      return idx === -1 ? 99 : idx;
    };

    return [...list].sort((a, b) => {
      switch (sort) {
        case "featured": {
          const aHas = a.visual ? 0 : 1;
          const bHas = b.visual ? 0 : 1;
          if (aHas !== bHas) return aHas - bHas;
          return a.eraSortYear - b.eraSortYear || a.fullName.localeCompare(b.fullName, "ru");
        }
        case "era_desc":
          return b.eraSortYear - a.eraSortYear;
        case "name_asc":
          return a.fullName.localeCompare(b.fullName, "ru");
        case "difficulty_desc":
          return b.quizDifficulty - a.quizDifficulty || a.eraSortYear - b.eraSortYear;
        case "rarity":
          return rarityRank(a.cardRarity) - rarityRank(b.cardRarity) || a.eraSortYear - b.eraSortYear;
        case "era_asc":
        default:
          return a.eraSortYear - b.eraSortYear || a.fullName.localeCompare(b.fullName, "ru");
      }
    });
  }, [initialPersons, q, era, category, rarity, difficulty, onlyPortraits, sort, rarities]);

  const secondaryActive =
    (category !== "all" ? 1 : 0) +
    (rarity !== "all" ? 1 : 0) +
    (difficulty !== "all" ? 1 : 0) +
    (onlyPortraits ? 1 : 0);

  const hasActiveFilters = q.trim() !== "" || era !== "all" || secondaryActive > 0;

  const resetFilters = () => {
    setQ("");
    setEra("all");
    setCategory("all");
    setRarity("all");
    setDifficulty("all");
    setOnlyPortraits(false);
    setSort("era_asc");
  };

  const eraCount = (e: string) => initialPersons.filter((p) => p.era === e).length;

  return (
    <div className="space-y-6">
      {/* Sticky compact toolbar */}
      <div className="sticky top-16 z-20 -mx-4 border-b border-[var(--color-border-warm)]/70 bg-[var(--color-parchment)]/90 px-4 py-3 backdrop-blur-md sm:-mx-6 sm:px-6">
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-ink-muted)]" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Поиск по имени, городу…"
              className="h-11 w-full rounded-full border border-[var(--color-border-warm)] bg-white pl-10 pr-9 text-sm text-[var(--color-ink)] shadow-[var(--shadow-card)] placeholder:text-[var(--color-ink-muted)] focus:border-[var(--color-brass)] focus:outline-none sm:h-10"
            />
            {q && (
              <button
                type="button"
                onClick={() => setQ("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-[var(--color-ink-muted)] hover:bg-[var(--color-parchment)] hover:text-[var(--color-ink)]"
                aria-label="Очистить поиск"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Desktop inline secondary filters */}
          <div className="hidden items-center gap-2 lg:flex">
            <SelectPill value={category} onChange={setCategory} label="Область вклада" active={category !== "all"}>
              <option value="all">Все области</option>
              {categories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </SelectPill>
            <SelectPill value={rarity} onChange={setRarity} label="Редкость" active={rarity !== "all"}>
              <option value="all">Любая редкость</option>
              {rarities.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </SelectPill>
            <SelectPill value={difficulty} onChange={setDifficulty} label="Сложность" active={difficulty !== "all"}>
              <option value="all">Сложность</option>
              {[1, 2, 3, 4, 5].map((l) => (
                <option key={l} value={l}>Уровень {l}</option>
              ))}
            </SelectPill>
            <SelectPill value={sort} onChange={(v) => setSort(v as SortKey)} label="Сортировка">
              <option value="featured">Сначала с портретом</option>
              <option value="era_asc">От древности</option>
              <option value="era_desc">От современности</option>
              <option value="name_asc">А → Я</option>
              <option value="rarity">По редкости</option>
              <option value="difficulty_desc">По сложности</option>
            </SelectPill>
          </div>

          {/* Mobile filters toggle */}
          <button
            type="button"
            onClick={() => setMobileFiltersOpen((v) => !v)}
            className="btn-tactile relative inline-flex h-10 items-center gap-1.5 rounded-full border border-[var(--color-border-warm)] bg-white px-3.5 text-xs font-semibold text-[var(--color-ink)] lg:hidden"
            aria-expanded={mobileFiltersOpen}
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span className="hidden sm:inline">Фильтры</span>
            {secondaryActive > 0 && (
              <span className="flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-[var(--color-brass)] px-1 text-[10px] font-bold text-white">
                {secondaryActive}
              </span>
            )}
          </button>

          <div
            className="hidden h-10 items-center rounded-full border border-[var(--color-border-warm)] bg-white p-1 sm:inline-flex"
            role="group"
            aria-label="Режим отображения"
          >
            {(
              [
                ["grid", LayoutGrid, "Плитка"],
                ["list", List, "Список"],
              ] as const
            ).map(([mode, Icon, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                className={`btn-tactile flex h-8 w-8 items-center justify-center rounded-full ${
                  viewMode === mode
                    ? "bg-[var(--color-ink)] text-white"
                    : "text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
                }`}
                aria-label={label}
                title={label}
              >
                <Icon className="h-4 w-4" />
              </button>
            ))}
          </div>
        </div>

        {/* Mobile expanded filters */}
        {mobileFiltersOpen && (
          <div className="animate-enter mt-3 grid grid-cols-2 gap-2 lg:hidden">
            <SelectPill value={category} onChange={setCategory} label="Область вклада" active={category !== "all"}>
              <option value="all">Все области</option>
              {categories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </SelectPill>
            <SelectPill value={rarity} onChange={setRarity} label="Редкость" active={rarity !== "all"}>
              <option value="all">Любая редкость</option>
              {rarities.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </SelectPill>
            <SelectPill value={difficulty} onChange={setDifficulty} label="Сложность" active={difficulty !== "all"}>
              <option value="all">Сложность</option>
              {[1, 2, 3, 4, 5].map((l) => (
                <option key={l} value={l}>Уровень {l}</option>
              ))}
            </SelectPill>
            <SelectPill value={sort} onChange={(v) => setSort(v as SortKey)} label="Сортировка">
              <option value="featured">Сначала с портретом</option>
              <option value="era_asc">От древности</option>
              <option value="era_desc">От современности</option>
              <option value="name_asc">А → Я</option>
              <option value="rarity">По редкости</option>
              <option value="difficulty_desc">По сложности</option>
            </SelectPill>
          </div>
        )}

        {/* Era chips rail */}
        <div className="fade-x no-scrollbar mt-3 flex items-center gap-1.5 overflow-x-auto">
          {[["all", "Все эпохи", initialPersons.length] as const, ...eras.map((e) => [e, e, eraCount(e)] as const)].map(
            ([value, label, count]) => {
              const active = era === value;
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => setEra(active && value !== "all" ? "all" : value)}
                  className={`btn-tactile inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium sm:min-h-0 ${
                    active
                      ? "bg-[var(--color-ink)] text-white shadow-sm"
                      : "text-[var(--color-ink-muted)] hover:bg-white hover:text-[var(--color-ink)]"
                  }`}
                >
                  {label}
                  <span
                    className={`tabular-nums rounded-full px-1.5 text-[10px] ${
                      active ? "bg-white/15 text-white" : "bg-[var(--color-parchment-deep)] text-[var(--color-ink-muted)]"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            }
          )}
          <span className="mx-1 h-4 w-px shrink-0 bg-[var(--color-border-warm)]" />
          <button
            type="button"
            onClick={() => setOnlyPortraits((v) => !v)}
            className={`btn-tactile min-h-[36px] shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium sm:min-h-0 ${
              onlyPortraits
                ? "bg-[var(--color-brass)] text-white shadow-sm"
                : "text-[var(--color-ink-muted)] hover:bg-white hover:text-[var(--color-ink)]"
            }`}
          >
            Только с портретом
          </button>
        </div>
      </div>

      {/* Result meta */}
      <div className="flex items-center justify-between text-sm">
        <span className="tabular-nums text-[var(--color-ink-muted)]">
          Найдено <strong className="font-semibold text-[var(--color-ink)]">{filtered.length}</strong> из{" "}
          {initialPersons.length}
        </span>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={resetFilters}
            className="btn-tactile inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold text-[var(--color-brass-dark)] hover:bg-[var(--color-brass-soft)]"
          >
            <X className="h-3.5 w-3.5" />
            Сбросить
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="card-surface rounded-3xl p-14 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--color-parchment)]">
            <Search className="h-5 w-5 text-[var(--color-ink-muted)]" />
          </div>
          <p className="mt-4 font-display text-xl font-bold text-[var(--color-ink)]">
            Ничего не найдено
          </p>
          <p className="mt-1 text-sm text-[var(--color-ink-muted)]">
            Измените запрос или сбросьте фильтры.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="btn-tactile mt-5 rounded-full bg-[var(--color-ink)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-brass-dark)]"
          >
            Показать всех ({initialPersons.length})
          </button>
        </div>
      ) : viewMode === "list" ? (
        <div className="card-surface divide-y divide-[var(--color-border-warm)]/70 overflow-hidden rounded-3xl">
          {filtered.slice(0, visibleCount).map((person) => {
            const rarityStyle = RARITY_STYLES[person.cardRarity] ?? RARITY_STYLES["Классическая"];
            return (
              <Link
                key={person.id}
                href={`/personalities/${person.id}`}
                prefetch={false}
                className="group flex items-center gap-4 px-4 py-3 transition-colors hover:bg-[var(--color-brass-soft)]/40 sm:px-5"
              >
                <div className="w-12 shrink-0">
                  <PersonVisual
                    fullName={person.fullName}
                    era={person.era}
                    primaryCategory={person.primaryCategory}
                    cardRarity={person.cardRarity}
                    visual={person.visual}
                    size="thumb"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <span className="font-display text-base font-bold text-[var(--color-ink)] group-hover:text-[var(--color-brass-dark)]">
                      {person.fullName}
                    </span>
                    <span className="tabular-nums text-xs text-[var(--color-ink-muted)]">{person.lifespan}</span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-[var(--color-ink-muted)]">
                    {person.profession} · {person.mainAchievement}
                  </p>
                </div>
                <div className="hidden shrink-0 items-center gap-2 md:flex">
                  <span className="rounded-full bg-[var(--color-parchment)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--color-ink-muted)]">
                    {person.era}
                  </span>
                  <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${rarityStyle.badge}`}>
                    {person.cardRarity}
                  </span>
                </div>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--color-ink-muted)] transition-colors group-hover:text-[var(--color-brass-dark)]" />
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.slice(0, visibleCount).map((person) => {
            const rarityStyle = RARITY_STYLES[person.cardRarity] ?? RARITY_STYLES["Классическая"];
            return (
              <Link key={person.id} href={`/personalities/${person.id}`} prefetch={false} className="group flex flex-col">
                <div className="relative transition-transform duration-300 [transition-timing-function:var(--ease-out-strong)] group-hover:-translate-y-1">
                  <PersonVisual
                    fullName={person.fullName}
                    era={person.era}
                    primaryCategory={person.primaryCategory}
                    cardRarity={person.cardRarity}
                    visual={person.visual}
                    size="card"
                  />
                  <span
                    className={`absolute right-2.5 top-2.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold shadow-sm ${rarityStyle.badge}`}
                  >
                    {person.cardRarity}
                  </span>
                </div>
                <div className="mt-3.5 flex flex-1 flex-col px-0.5">
                  <div className="flex items-center gap-2 text-[11px] font-medium text-[var(--color-ink-muted)]">
                    <span className="text-[var(--color-brass-dark)]">{person.era}</span>
                    <span className="h-1 w-1 rounded-full bg-[var(--color-border-warm)]" />
                    <span className="tabular-nums">{person.lifespan}</span>
                  </div>
                  <h3 className="mt-1 line-clamp-2 font-display text-lg font-bold leading-snug text-[var(--color-ink)] transition-colors group-hover:text-[var(--color-brass-dark)]">
                    {person.fullName}
                  </h3>
                  <p className="mt-0.5 line-clamp-1 text-xs font-medium text-[var(--color-ink-muted)]">
                    {person.profession}
                  </p>
                  <p className="mt-2 line-clamp-2 text-[13px] leading-relaxed text-[var(--color-ink)]/80">
                    {person.mainAchievement}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      )}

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
