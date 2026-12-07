"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  LayoutGrid,
  List,
  Search,
  ShieldCheck,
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
  const [sort, setSort] = useState<
    "era_asc" | "era_desc" | "name_asc" | "difficulty_desc" | "rarity"
  >("era_asc");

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
  }, [
    initialPersons,
    q,
    era,
    category,
    rarity,
    difficulty,
    onlyPortraits,
    sort,
    rarities,
  ]);

  const hasActiveFilters =
    q.trim() !== "" ||
    era !== "all" ||
    category !== "all" ||
    rarity !== "all" ||
    difficulty !== "all" ||
    onlyPortraits;

  const resetFilters = () => {
    setQ("");
    setEra("all");
    setCategory("all");
    setRarity("all");
    setDifficulty("all");
    setOnlyPortraits(false);
    setSort("era_asc");
  };

  return (
    <div className="space-y-5">
      {/* 1-Tap Quick Era Chips Rail */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
        <button
          type="button"
          onClick={() => setEra("all")}
          className={`btn-tactile shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold ${
            era === "all"
              ? "bg-[var(--color-ink)] text-white shadow-xs"
              : "border border-[var(--color-border-warm)] bg-white text-[var(--color-ink-muted)] hover:border-[var(--color-brass)] hover:text-[var(--color-ink)]"
          }`}
        >
          Все эпохи ({initialPersons.length})
        </button>
        {eras.map((item) => {
          const active = era === item;
          return (
            <button
              key={item}
              type="button"
              onClick={() => setEra(active ? "all" : item)}
              className={`btn-tactile shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium ${
                active
                  ? "bg-[var(--color-brass)] font-semibold text-white shadow-xs"
                  : "border border-[var(--color-border-warm)] bg-white text-[var(--color-ink)] hover:border-[var(--color-brass)]"
              }`}
            >
              {item}
            </button>
          );
        })}
      </div>

      {/* Filter & Search Toolbar */}
      <div className="card-surface rounded-3xl p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-ink-muted)]" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Имя, профессия, город рождения, открытие или код (JCWC-0001)..."
              className="w-full rounded-2xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/55 py-2.5 pl-10 pr-9 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-ink-muted)] focus:border-[var(--color-brass)] focus:bg-white focus:outline-none"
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

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as typeof sort)}
              aria-label="Сортировка"
              className="rounded-2xl border border-[var(--color-border-warm)] bg-white px-3.5 py-2.5 text-xs font-medium text-[var(--color-ink)] focus:border-[var(--color-brass)] focus:outline-none"
            >
              <option value="era_asc">Хронология: от древности</option>
              <option value="era_desc">Хронология: от XXI века</option>
              <option value="name_asc">По алфавиту (А–Я)</option>
              <option value="rarity">По редкости карточки</option>
              <option value="difficulty_desc">По сложности загадок</option>
            </select>

            <button
              type="button"
              onClick={() => setOnlyPortraits((v) => !v)}
              className={`btn-tactile rounded-2xl border px-3.5 py-2.5 text-xs font-semibold ${
                onlyPortraits
                  ? "border-[var(--color-ink)] bg-[var(--color-ink)] text-white"
                  : "border-[var(--color-border-warm)] bg-[var(--color-parchment)]/50 text-[var(--color-ink)] hover:border-[var(--color-brass)]"
              }`}
            >
              С портретом
            </button>

            {/* View Toggle: Grid vs Compact List */}
            <div
              className="inline-flex rounded-2xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/60 p-1"
              role="group"
              aria-label="Режим отображения"
            >
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                className={`btn-tactile rounded-xl p-1.5 ${
                  viewMode === "grid"
                    ? "bg-white text-[var(--color-ink)] shadow-2xs"
                    : "text-[var(--color-ink-muted)]"
                }`}
                aria-label="Плитка карточек"
                title="Плитка карточек"
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("list")}
                className={`btn-tactile rounded-xl p-1.5 ${
                  viewMode === "list"
                    ? "bg-white text-[var(--color-ink)] shadow-2xs"
                    : "text-[var(--color-ink-muted)]"
                }`}
                aria-label="Компактный список"
                title="Компактный список"
              >
                <List className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-label="Категория"
            className="rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/40 px-3 py-2 text-xs font-medium text-[var(--color-ink)]"
          >
            <option value="all">Все области вклада (8)</option>
            {categories.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>

          <select
            value={rarity}
            onChange={(e) => setRarity(e.target.value)}
            aria-label="Редкость"
            className="rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/40 px-3 py-2 text-xs font-medium text-[var(--color-ink)]"
          >
            <option value="all">Любая редкость карточки</option>
            {rarities.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>

          <select
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value)}
            aria-label="Сложность"
            className="rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/40 px-3 py-2 text-xs font-medium text-[var(--color-ink)]"
          >
            <option value="all">Любая сложность загадок (1–5)</option>
            {[1, 2, 3, 4, 5].map((lvl) => (
              <option key={lvl} value={lvl}>
                Уровень {lvl} / 5
              </option>
            ))}
          </select>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border-warm)]/60 pt-3 text-xs text-[var(--color-ink-muted)]">
          <div className="inline-flex items-center gap-1.5">
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span className="tabular-nums">
              Показано: <strong className="text-[var(--color-ink)]">{filtered.length}</strong>{" "}
              из {initialPersons.length} личностей
            </span>
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="btn-tactile inline-flex items-center gap-1 rounded-full bg-[var(--color-brass-soft)] px-3 py-1 font-semibold text-[var(--color-brass-dark)] hover:bg-amber-100"
            >
              <X className="h-3.5 w-3.5" />
              Сбросить все фильтры
            </button>
          )}
        </div>
      </div>

      {/* Empty State */}
      {filtered.length === 0 ? (
        <div className="card-surface rounded-3xl p-12 text-center">
          <p className="font-display text-xl font-bold text-[var(--color-ink)]">
            По выбранным условиям записей не найдено
          </p>
          <p className="mt-1 text-sm text-[var(--color-ink-muted)]">
            Попробуйте изменить поисковый запрос или сбросить активные фильтры.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="btn-tactile mt-4 rounded-full bg-[var(--color-ink)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-brass-dark)]"
          >
            Показать все досье ({initialPersons.length})
          </button>
        </div>
      ) : viewMode === "list" ? (
        /* Compact Researcher List View */
        <div className="card-surface divide-y divide-[var(--color-border-warm)]/70 overflow-hidden rounded-3xl">
          {filtered.map((person) => {
            const rarityStyle =
              RARITY_STYLES[person.cardRarity] ?? RARITY_STYLES["Классическая"];
            return (
              <Link
                key={person.id}
                href={`/personalities/${person.id}`}
                className="group flex flex-col justify-between gap-3 px-5 py-4 transition-colors hover:bg-[var(--color-brass-soft)]/35 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-[var(--color-ink-muted)]">
                      {person.id}
                    </span>
                    <span className="font-display text-base font-bold text-[var(--color-ink)] group-hover:text-[var(--color-brass-dark)]">
                      {person.fullName}
                    </span>
                    <span className="text-xs text-[var(--color-ink-muted)]">
                      ({person.lifespan})
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-[var(--color-ink-muted)]">
                    {person.profession} · {person.birthPlace} — {person.mainAchievement}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="rounded-full bg-[var(--color-parchment)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--color-ink-muted)]">
                    {person.era}
                  </span>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${rarityStyle.badge}`}
                  >
                    {person.cardRarity}
                  </span>
                  <ArrowUpRight className="h-4 w-4 text-[var(--color-brass-dark)]" />
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        /* Visual Cards Grid */
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map((person) => {
            const rarityStyle =
              RARITY_STYLES[person.cardRarity] ?? RARITY_STYLES["Классическая"];

            return (
              <Link
                key={person.id}
                href={`/personalities/${person.id}`}
                className="card-surface card-interactive group flex flex-col overflow-hidden rounded-2xl p-3.5"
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
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${rarityStyle.badge}`}
                    >
                      {person.cardRarity}
                    </span>
                    <span className="tabular-nums rounded-full bg-[var(--color-parchment)] px-2 py-0.5 text-[11px] font-medium text-[var(--color-ink-muted)]">
                      {person.lifespan}
                    </span>
                  </div>

                  <h3 className="mt-2 font-display text-lg font-bold leading-snug text-[var(--color-ink)] group-hover:text-[var(--color-brass-dark)]">
                    {person.fullName}
                  </h3>
                  <p className="mt-0.5 text-xs font-medium text-[var(--color-ink-muted)]">
                    {person.profession}
                  </p>
                  <p className="mt-2 line-clamp-3 flex-1 text-xs leading-relaxed text-[var(--color-ink)]/85">
                    {person.mainAchievement}
                  </p>

                  <div className="mt-3 flex items-center justify-between border-t border-[var(--color-border-warm)]/70 pt-2.5 text-[11px] text-[var(--color-ink-muted)]">
                    <span className="inline-flex items-center gap-1 text-emerald-800">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      {person.id}
                    </span>
                    <span className="inline-flex items-center gap-0.5 font-semibold text-[var(--color-brass-dark)]">
                      Открыть досье <ArrowUpRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
