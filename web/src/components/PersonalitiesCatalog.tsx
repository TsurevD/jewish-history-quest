"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Search, SlidersHorizontal, ShieldCheck, X, ArrowUpRight } from "lucide-react";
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
  const [sort, setSort] = useState<"era_asc" | "era_desc" | "name_asc" | "difficulty_desc" | "rarity">("era_asc");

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
  }, [initialPersons, q, era, category, rarity, difficulty, onlyPortraits, sort, rarities]);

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
    <div className="space-y-6">
      {/* Filter Toolbar */}
      <div className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-ink-muted)]" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Поиск по имени, профессии, стране, открытию или ID (JCWC-0001)..."
              className="w-full rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/50 py-2.5 pl-10 pr-4 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-ink-muted)] focus:border-[var(--color-brass)] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as typeof sort)}
              aria-label="Сортировка"
              className="rounded-xl border border-[var(--color-border-warm)] bg-white px-3 py-2.5 text-sm text-[var(--color-ink)] focus:border-[var(--color-brass)] focus:outline-none"
            >
              <option value="era_asc">Хронология: от древности</option>
              <option value="era_desc">Хронология: от XXI века</option>
              <option value="name_asc">По алфавиту (А–Я)</option>
              <option value="rarity">По редкости карточки</option>
              <option value="difficulty_desc">По сложности загадок</option>
            </select>

            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/50 px-3 py-2.5 text-sm text-[var(--color-ink)]">
              <input
                type="checkbox"
                checked={onlyPortraits}
                onChange={(e) => setOnlyPortraits(e.target.checked)}
                className="h-4 w-4 rounded accent-[var(--color-brass-dark)]"
              />
              <span>С архивным портретом</span>
            </label>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <select
            value={era}
            onChange={(e) => setEra(e.target.value)}
            aria-label="Эпоха"
            className="rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/40 px-3 py-2 text-sm text-[var(--color-ink)]"
          >
            <option value="all">Все эпохи (6)</option>
            {eras.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>

          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-label="Категория"
            className="rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/40 px-3 py-2 text-sm text-[var(--color-ink)]"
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
            className="rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/40 px-3 py-2 text-sm text-[var(--color-ink)]"
          >
            <option value="all">Любая редкость</option>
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
            className="rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/40 px-3 py-2 text-sm text-[var(--color-ink)]"
          >
            <option value="all">Любая сложность (1–5)</option>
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
            <span>
              Найдено: <strong className="text-[var(--color-ink)]">{filtered.length}</strong> из{" "}
              {initialPersons.length} верифицированных личностей
            </span>
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 font-medium text-[var(--color-brass-dark)] hover:underline"
            >
              <X className="h-3.5 w-3.5" />
              Сбросить фильтры
            </button>
          )}
        </div>
      </div>

      {/* Results Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--color-border-warm)] bg-white p-12 text-center">
          <p className="font-display text-lg font-semibold text-[var(--color-ink)]">
            По выбранным фильтрам ничего не найдено
          </p>
          <p className="mt-1 text-sm text-[var(--color-ink-muted)]">
            Попробуйте ослабить условия поиска или сбросить фильтры.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-4 rounded-xl bg-[var(--color-ink)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--color-brass-dark)]"
          >
            Показать всех ({initialPersons.length})
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map((person) => {
            const rarityStyle =
              RARITY_STYLES[person.cardRarity] ?? RARITY_STYLES["Классическая"];

            return (
              <Link
                key={person.id}
                href={`/personalities/${person.id}`}
                className="group flex flex-col overflow-hidden rounded-2xl border border-[var(--color-border-warm)] bg-white p-3.5 shadow-sm transition hover:-translate-y-0.5 hover:border-[var(--color-brass)] hover:shadow-md"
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
                    <span className="rounded-full bg-[var(--color-parchment)] px-2 py-0.5 text-[11px] font-medium text-[var(--color-ink-muted)]">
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
                    <span className="inline-flex items-center gap-0.5 font-medium text-[var(--color-brass-dark)]">
                      Досье <ArrowUpRight className="h-3.5 w-3.5" />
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
