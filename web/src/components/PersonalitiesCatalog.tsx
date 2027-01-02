"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  LayoutGrid,
  List,
  Loader2,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { RARITY_STYLES, type CatalogItem } from "@/lib/ui-tokens";
import { PersonVisual } from "@/components/PersonVisual";

type SortKey = "featured" | "era_asc" | "era_desc" | "name_asc" | "difficulty_desc" | "rarity";

export interface CatalogFilters {
  q: string;
  era: string;
  category: string;
  rarity: string;
  difficulty: string;
  onlyPortraits: boolean;
  sort: SortKey;
}

interface PersonalitiesCatalogProps {
  /** First server-rendered page for `initialFilters`. */
  initialItems: CatalogItem[];
  /** Number of matches for `initialFilters`. */
  initialTotal: number;
  /** Size of the whole published catalog. */
  grandTotal: number;
  eraCounts: Record<string, number>;
  pageSize: number;
  eras: readonly string[];
  categories: readonly string[];
  rarities: readonly string[];
  initialFilters: CatalogFilters;
}

const DEFAULT_FILTERS: CatalogFilters = {
  q: "",
  era: "all",
  category: "all",
  rarity: "all",
  difficulty: "all",
  onlyPortraits: true,
  sort: "featured",
};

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
    <div className="relative min-w-0">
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

/** Query string shared by the API request and the shareable page URL. */
function filtersToParams(f: CatalogFilters, forApi: boolean): URLSearchParams {
  const sp = new URLSearchParams();
  const q = f.q.trim();
  if (q) sp.set("q", q);
  if (f.era !== "all") sp.set("era", f.era);
  if (f.category !== "all") sp.set("category", f.category);
  if (f.rarity !== "all") sp.set("rarity", f.rarity);
  if (f.difficulty !== "all") sp.set("difficulty", f.difficulty);
  if (f.onlyPortraits) sp.set(forApi ? "hasPortrait" : "portrait", forApi ? "true" : "1");
  if (forApi || f.sort !== "featured") sp.set("sort", f.sort);
  return sp;
}

const SORT_KEYS: readonly SortKey[] = ["featured", "era_asc", "era_desc", "name_asc", "difficulty_desc", "rarity"];

/** Mirror of the server-side parser in app/personalities/page.tsx. */
function parseFiltersFromSearch(
  search: string,
  allowed: { eras: readonly string[]; categories: readonly string[]; rarities: readonly string[] }
): CatalogFilters {
  const sp = new URLSearchParams(search);
  const get = (k: string) => {
    const v = sp.get(k);
    return v && v.length <= 120 ? v : undefined;
  };
  const pick = (v: string | undefined, list: readonly string[]) => (v && list.includes(v) ? v : "all");
  const diff = get("difficulty");
  const sort = get("sort");
  return {
    q: get("q") ?? "",
    era: pick(get("era"), allowed.eras),
    category: pick(get("category"), allowed.categories),
    rarity: pick(get("rarity"), allowed.rarities),
    difficulty: diff && /^[1-5]$/.test(diff) ? diff : "all",
    onlyPortraits: get("portrait") !== "0",
    sort: sort && (SORT_KEYS as readonly string[]).includes(sort) ? (sort as SortKey) : "featured",
  };
}

export function PersonalitiesCatalog({
  initialItems,
  initialTotal,
  grandTotal,
  eraCounts,
  pageSize,
  eras,
  categories,
  rarities,
  initialFilters,
}: PersonalitiesCatalogProps) {
  const [filters, setFilters] = useState<CatalogFilters>(initialFilters);
  // Search text is debounced so we don't fire a request per keystroke.
  const [debouncedQ, setDebouncedQ] = useState(initialFilters.q);
  const [items, setItems] = useState<CatalogItem[]>(initialItems);
  const [total, setTotal] = useState(initialTotal);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const { q, era, category, rarity, difficulty, onlyPortraits, sort } = filters;
  const effective: CatalogFilters = { ...filters, q: debouncedQ };
  const effectiveKey = filtersToParams(effective, true).toString();
  const loadedKey = useRef(filtersToParams(initialFilters, true).toString());
  const requestSeq = useRef(0);
  const urlChecked = useRef(false);

  const set = <K extends keyof CatalogFilters>(key: K, value: CatalogFilters[K]) =>
    setFilters((prev) => ({ ...prev, [key]: value }));

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(q), q.trim() === "" ? 0 : 280);
    return () => clearTimeout(t);
  }, [q]);

  const fetchPage = useCallback(async (key: string, offset: number) => {
    const res = await fetch(`/api/persons?${key}&offset=${offset}&limit=${pageSize}`, {
      headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as { total: number; offset: number; items: CatalogItem[] };
  }, [pageSize]);

  // Refetch the first page whenever the effective filters change.
  useEffect(() => {
    if (!urlChecked.current) {
      // On back/forward Next restores a cached server render whose props may be
      // older than the address bar (filters are synced via replaceState). The
      // URL is the source of truth: adopt it instead of overwriting it.
      urlChecked.current = true;
      const fromUrl = parseFiltersFromSearch(window.location.search, { eras, categories, rarities });
      if (filtersToParams(fromUrl, true).toString() !== effectiveKey) {
        setFilters(fromUrl);
        setDebouncedQ(fromUrl.q);
        return;
      }
    }
    // Keep the address bar shareable without triggering a server navigation.
    const pageQs = filtersToParams({ ...filters, q: debouncedQ }, false).toString();
    const nextUrl = `${window.location.pathname}${pageQs ? `?${pageQs}` : ""}`;
    if (nextUrl !== `${window.location.pathname}${window.location.search}`) {
      window.history.replaceState(window.history.state, "", nextUrl);
    }

    if (effectiveKey === loadedKey.current) {
      // The list on screen already matches (server-rendered first page, or the
      // user returned to it). Invalidate any in-flight request for other filters.
      requestSeq.current += 1;
      setLoading(false);
      return;
    }
    const seq = ++requestSeq.current;
    setLoading(true);
    setError(null);
    fetchPage(effectiveKey, 0)
      .then((data) => {
        if (seq !== requestSeq.current) return;
        loadedKey.current = effectiveKey;
        setItems(data.items);
        setTotal(data.total);
      })
      .catch(() => {
        if (seq === requestSeq.current) setError("Не удалось загрузить список. Проверьте соединение.");
      })
      .finally(() => {
        if (seq === requestSeq.current) setLoading(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveKey]);

  const loadMore = async () => {
    if (loadingMore) return;
    const seq = requestSeq.current;
    setLoadingMore(true);
    setError(null);
    try {
      // Page the list that is actually on screen (if the last filter request
      // failed, `effectiveKey` no longer matches `items`).
      const data = await fetchPage(loadedKey.current, items.length);
      if (seq !== requestSeq.current) return;
      setItems((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        return [...prev, ...data.items.filter((p) => !seen.has(p.id))];
      });
      setTotal(data.total);
    } catch {
      setError("Не удалось загрузить ещё. Попробуйте снова.");
    } finally {
      setLoadingMore(false);
    }
  };

  const secondaryActive =
    (category !== "all" ? 1 : 0) +
    (rarity !== "all" ? 1 : 0) +
    (difficulty !== "all" ? 1 : 0) +
    (sort !== "featured" ? 1 : 0);

  const hasActiveFilters =
    q.trim() !== "" || era !== "all" || onlyPortraits || secondaryActive > 0;

  const resetFilters = () => {
    setFilters(DEFAULT_FILTERS);
    setDebouncedQ("");
  };

  const sortOptions = (
    <>
      <option value="featured">Сначала с портретом</option>
      <option value="era_asc">От древности</option>
      <option value="era_desc">От современности</option>
      <option value="name_asc">А → Я</option>
      <option value="rarity">По редкости</option>
      <option value="difficulty_desc">По сложности</option>
    </>
  );

  const secondaryFilters = (
    <>
      <SelectPill value={category} onChange={(v) => set("category", v)} label="Область вклада" active={category !== "all"}>
        <option value="all">Все области</option>
        {categories.map((c) => (
          <option key={c} value={c}>{c}</option>
        ))}
      </SelectPill>
      <SelectPill value={rarity} onChange={(v) => set("rarity", v)} label="Редкость" active={rarity !== "all"}>
        <option value="all">Любая редкость</option>
        {rarities.map((r) => (
          <option key={r} value={r}>{r}</option>
        ))}
      </SelectPill>
      <SelectPill value={difficulty} onChange={(v) => set("difficulty", v)} label="Сложность" active={difficulty !== "all"}>
        <option value="all">Сложность</option>
        {[1, 2, 3, 4, 5].map((l) => (
          <option key={l} value={String(l)}>Уровень {l}</option>
        ))}
      </SelectPill>
      <SelectPill value={sort} onChange={(v) => set("sort", v as SortKey)} label="Сортировка">
        {sortOptions}
      </SelectPill>
    </>
  );

  const remaining = Math.max(0, total - items.length);

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Sticky compact toolbar */}
      <div className="sticky top-16 z-20 -mx-4 border-b border-[var(--color-border-warm)]/70 bg-[var(--color-parchment)]/95 px-4 py-2.5 backdrop-blur-md sm:-mx-6 sm:px-6 sm:py-3">
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-ink-muted)]" />
            <input
              type="search"
              inputMode="search"
              enterKeyHint="search"
              value={q}
              onChange={(e) => set("q", e.target.value)}
              placeholder="Имя, город, открытие…"
              aria-label="Поиск по каталогу личностей"
              className="h-11 w-full rounded-full border border-[var(--color-border-warm)] bg-white pl-10 pr-10 text-base text-[var(--color-ink)] shadow-[var(--shadow-card)] placeholder:text-[var(--color-ink-muted)] focus:border-[var(--color-brass)] focus:outline-none sm:h-10 sm:text-sm"
            />
            {q && (
              <button
                type="button"
                onClick={() => set("q", "")}
                className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-[var(--color-ink-muted)] hover:bg-[var(--color-parchment)] hover:text-[var(--color-ink)]"
                aria-label="Очистить поиск"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Desktop inline secondary filters */}
          <div className="hidden items-center gap-2 lg:flex">{secondaryFilters}</div>

          {/* Phone / tablet filters toggle */}
          <button
            type="button"
            onClick={() => setMobileFiltersOpen((v) => !v)}
            className={`btn-tactile relative inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold sm:h-10 lg:hidden ${
              mobileFiltersOpen
                ? "border-[var(--color-ink)] bg-[var(--color-ink)] text-white"
                : "border-[var(--color-border-warm)] bg-white text-[var(--color-ink)]"
            }`}
            aria-expanded={mobileFiltersOpen}
            aria-controls="catalog-filters"
            aria-label="Фильтры и сортировка"
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span className="hidden min-[400px]:inline">Фильтры</span>
            {secondaryActive > 0 && (
              <span className="flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-[var(--color-brass)] px-1 text-[10px] font-bold text-white">
                {secondaryActive}
              </span>
            )}
          </button>

          <div
            className="hidden h-11 shrink-0 items-center rounded-full border border-[var(--color-border-warm)] bg-white p-1 min-[360px]:inline-flex sm:h-10"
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
                aria-pressed={viewMode === mode}
                className={`btn-tactile flex h-9 w-9 items-center justify-center rounded-full lg:h-8 lg:w-8 ${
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

        {/* Phone / tablet expanded filters */}
        {mobileFiltersOpen && (
          <div id="catalog-filters" className="animate-enter mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:hidden">
            {secondaryFilters}
          </div>
        )}

        {/* Era chips rail */}
        <div className="fade-x no-scrollbar -mx-4 mt-2.5 flex items-center gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:mt-3 sm:px-0">
          {[["all", "Все эпохи", grandTotal] as const, ...eras.map((e) => [e, e, eraCounts[e] ?? 0] as const)].map(
            ([value, label, count]) => {
              const active = era === value;
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => set("era", active && value !== "all" ? "all" : value)}
                  className={`btn-tactile inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium lg:min-h-0 ${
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
            aria-pressed={onlyPortraits}
            onClick={() => set("onlyPortraits", !onlyPortraits)}
            className={`btn-tactile min-h-[36px] shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium lg:min-h-0 ${
              onlyPortraits
                ? "bg-[var(--color-brass)] text-white shadow-sm"
                : "text-[var(--color-ink-muted)] hover:bg-white hover:text-[var(--color-ink)]"
            }`}
          >
            Только с подлинным фото
          </button>
        </div>
      </div>

      {/* Result meta */}
      <div className="flex min-h-8 items-center justify-between gap-3 text-sm" aria-live="polite">
        <span className="inline-flex items-center gap-2 tabular-nums text-[var(--color-ink-muted)]">
          {loading && <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--color-brass-dark)]" aria-hidden="true" />}
          <span>
            Найдено <strong className="font-semibold text-[var(--color-ink)]">{total}</strong> из {grandTotal}
          </span>
        </span>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={resetFilters}
            className="btn-tactile inline-flex min-h-9 items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold text-[var(--color-brass-dark)] hover:bg-[var(--color-brass-soft)]"
          >
            <X className="h-3.5 w-3.5" />
            Сбросить
          </button>
        )}
      </div>

      {error && (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      <div className={`transition-opacity duration-200 ${loading ? "opacity-50" : "opacity-100"}`} aria-busy={loading}>
        {items.length === 0 && !loading ? (
          <div className="card-surface rounded-3xl px-6 py-12 text-center sm:p-14">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--color-parchment)]">
              <Search className="h-5 w-5 text-[var(--color-ink-muted)]" />
            </div>
            <p className="mt-4 font-display text-xl font-bold text-[var(--color-ink)]">Ничего не найдено</p>
            <p className="mt-1 text-sm text-[var(--color-ink-muted)]">Измените запрос или сбросьте фильтры.</p>
            <button
              type="button"
              onClick={resetFilters}
              className="btn-tactile mt-5 rounded-full bg-[var(--color-ink)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-brass-dark)]"
            >
              Показать всех ({grandTotal})
            </button>
          </div>
        ) : viewMode === "list" ? (
          <div className="card-surface divide-y divide-[var(--color-border-warm)]/70 overflow-hidden rounded-3xl">
            {items.map((person) => {
              const rarityStyle = RARITY_STYLES[person.cardRarity] ?? RARITY_STYLES["Классическая"];
              return (
                <Link
                  key={person.id}
                  href={`/personalities/${person.id}`}
                  prefetch={false}
                  className="group flex items-center gap-3 px-3.5 py-3 transition-colors hover:bg-[var(--color-brass-soft)]/40 sm:gap-4 sm:px-5"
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
                      <span className="font-display text-[15px] font-bold leading-snug text-[var(--color-ink)] group-hover:text-[var(--color-brass-dark)] sm:text-base">
                        {person.fullName}
                      </span>
                      <span className="tabular-nums text-xs text-[var(--color-ink-muted)]">{person.lifespan}</span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-xs text-[var(--color-ink-muted)] sm:line-clamp-1">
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
                  <ArrowUpRight className="hidden h-4 w-4 shrink-0 text-[var(--color-ink-muted)] transition-colors group-hover:text-[var(--color-brass-dark)] min-[400px]:block" />
                </Link>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-2 sm:gap-x-5 sm:gap-y-8 lg:grid-cols-3 xl:grid-cols-4">
            {items.map((person) => {
              const rarityStyle = RARITY_STYLES[person.cardRarity] ?? RARITY_STYLES["Классическая"];
              return (
                <Link key={person.id} href={`/personalities/${person.id}`} prefetch={false} className="group flex min-w-0 flex-col">
                  <div className="relative transition-transform duration-300 [transition-timing-function:var(--ease-out-strong)] group-hover:-translate-y-1">
                    <PersonVisual
                      fullName={person.fullName}
                      era={person.era}
                      primaryCategory={person.primaryCategory}
                      cardRarity={person.cardRarity}
                      visual={person.visual}
                      size="tile"
                    />
                    <span
                      className={`absolute right-2.5 top-2.5 hidden rounded-full border px-2 py-0.5 text-[10px] font-semibold shadow-sm sm:inline-block ${rarityStyle.badge}`}
                    >
                      {person.cardRarity}
                    </span>
                  </div>
                  <div className="mt-2.5 flex flex-1 flex-col px-0.5 sm:mt-3.5">
                    <div className="flex min-w-0 items-center gap-1.5 text-[10.5px] font-medium text-[var(--color-ink-muted)] sm:gap-2 sm:text-[11px]">
                      <span className="truncate text-[var(--color-brass-dark)]">{person.era}</span>
                      <span className="hidden h-1 w-1 shrink-0 rounded-full bg-[var(--color-border-warm)] min-[400px]:block" />
                      <span className="hidden truncate tabular-nums min-[400px]:block">{person.lifespan}</span>
                    </div>
                    <h3 className="mt-1 line-clamp-2 font-display text-[15px] font-bold leading-snug text-[var(--color-ink)] transition-colors group-hover:text-[var(--color-brass-dark)] sm:text-lg">
                      {person.fullName}
                    </h3>
                    <p className="mt-0.5 line-clamp-1 text-[11.5px] font-medium text-[var(--color-ink-muted)] sm:text-xs">
                      {person.profession}
                    </p>
                    <p className="mt-2 hidden text-[13px] leading-relaxed text-[var(--color-ink)]/80 sm:line-clamp-2">
                      {person.mainAchievement}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {remaining > 0 && items.length > 0 && (
        <div className="flex flex-col items-center gap-2 pt-2">
          <button
            type="button"
            onClick={loadMore}
            disabled={loadingMore || loading}
            className="btn-tactile inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-[var(--color-border-warm)] bg-white px-6 py-2.5 text-sm font-semibold text-[var(--color-ink)] shadow-xs hover:border-[var(--color-brass)] hover:bg-[var(--color-parchment)] disabled:opacity-60 sm:w-auto"
          >
            {loadingMore && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            Показать ещё ({Math.min(pageSize, remaining)} из {remaining})
          </button>
          <span className="text-xs text-[var(--color-ink-muted)]">
            Показано {items.length} из {total}
          </span>
        </div>
      )}
    </div>
  );
}
