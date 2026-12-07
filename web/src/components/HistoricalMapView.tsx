"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  Compass,
  MapPin,
  Navigation,
  Search,
  X,
} from "lucide-react";
import type { PersonCardData } from "@/lib/ui-tokens";

export interface MapPersonItem extends PersonCardData {
  lat: number;
  lng: number;
  regionGroup: "europe" | "mediterranean" | "americas" | "asia_oceania";
}

interface HistoricalMapViewProps {
  items: MapPersonItem[];
  eras: readonly string[];
  categories: readonly string[];
}

const ERA_COLORS: Record<string, string> = {
  "Древний мир": "#b45309",
  "Средние века": "#0f766e",
  "Раннее Новое время": "#1d4ed8",
  "XIX век": "#7e22ce",
  "XX век": "#be123c",
  "XXI век": "#132238",
};

const VIEWPORTS: Record<string, { label: string; viewBox: string }> = {
  world: { label: "Весь мир", viewBox: "0 0 1000 500" },
  europe: { label: "Европа", viewBox: "450 65 180 120" },
  mediterranean: { label: "Средиземноморье и Восток", viewBox: "465 115 215 115" },
  americas: { label: "Северная Америка", viewBox: "155 75 215 140" },
  asia_oceania: { label: "Азия и Океания", viewBox: "590 120 350 280" },
};

const ROUTES = [
  {
    id: "none",
    label: "Все точки",
    personIds: [] as string[],
    description: "",
  },
  {
    id: "mediterranean",
    label: "Средиземноморье",
    personIds: ["JCWC-0001", "JCWC-0006", "JCWC-0012", "JCWC-0016", "JCWC-0017"],
    description:
      "От античной Александрии через Кордову и Туделу к Каиру — научный и культурный мост Средиземноморья.",
  },
  {
    id: "east_bridge",
    label: "Восточный мост",
    personIds: ["JCWC-0008", "JCWC-0009", "JCWC-0019", "JCWC-0052"],
    description:
      "Общины мизрахи и багдадских евреев от Месопотамии до Бомбея и глобальной торговли.",
  },
  {
    id: "science_bridge",
    label: "Научный мост Европа → США",
    personIds: ["JCWC-0061", "JCWC-0065", "JCWC-0071", "JCWC-0080"],
    description:
      "Учёные, чьи открытия в физике, математике и медицине соединили европейские университеты и США.",
  },
];

function project(lat: number, lng: number) {
  const x = Number((((lng + 180) / 360) * 1000).toFixed(2));
  const y = Number((((90 - lat) / 180) * 500).toFixed(2));
  return { x, y };
}

function clusterKeyFor(lat: number, lng: number) {
  return `${lat.toFixed(1)},${lng.toFixed(1)}`;
}

export function HistoricalMapView({
  items,
  eras,
  categories,
}: HistoricalMapViewProps) {
  const [era, setEra] = useState("all");
  const [category, setCategory] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [viewport, setViewport] = useState<keyof typeof VIEWPORTS>("world");
  const [activeRouteId, setActiveRouteId] = useState("none");
  const [selectedClusterKey, setSelectedClusterKey] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (era !== "all" && item.era !== era) return false;
      if (category !== "all" && item.primaryCategory !== category) return false;
      if (needle) {
        const hay = `${item.birthPlace} ${item.countryRegion} ${item.fullName} ${item.profession}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [items, era, category, searchQuery]);

  const isZoomed = viewport !== "world";
  const pinScale = isZoomed ? 0.55 : 1;

  // Screen-space clustering: merge pins that would visually overlap at the current zoom
  const clusters = useMemo(() => {
    const grid = isZoomed ? 4 : 16;
    const map = new Map<
      string,
      { key: string; x: number; y: number; lat: number; lng: number; label: string; people: MapPersonItem[]; cities: Set<string> }
    >();
    for (const p of filtered) {
      const { x, y } = project(p.lat, p.lng);
      const key = `${Math.round(x / grid)}:${Math.round(y / grid)}`;
      const existing = map.get(key);
      if (existing) {
        existing.people.push(p);
        existing.cities.add(clusterKeyFor(p.lat, p.lng));
        const n = existing.people.length;
        existing.x = Number(((existing.x * (n - 1) + x) / n).toFixed(2));
        existing.y = Number(((existing.y * (n - 1) + y) / n).toFixed(2));
      } else {
        map.set(key, {
          key,
          x,
          y,
          lat: p.lat,
          lng: p.lng,
          label: p.birthPlace,
          people: [p],
          cities: new Set([clusterKeyFor(p.lat, p.lng)]),
        });
      }
    }
    return [...map.values()].map((c) => ({
      ...c,
      label: c.cities.size > 1 ? `${c.cities.size} городов рядом` : c.label,
    }));
  }, [filtered, isZoomed]);

  const activeCluster =
    clusters.find((c) => c.key === selectedClusterKey) ??
    clusters.find((c) => selectedClusterKey && c.cities.has(selectedClusterKey)) ??
    clusters[0] ??
    null;

  const activeRoute = ROUTES.find((r) => r.id === activeRouteId) ?? ROUTES[0];
  const routePoints = useMemo(() => {
    if (!activeRoute || activeRoute.personIds.length === 0) return [];
    return activeRoute.personIds
      .map((id) => items.find((i) => i.id === id))
      .filter((i): i is MapPersonItem => Boolean(i))
      .map((p) => ({ person: p, ...project(p.lat, p.lng) }));
  }, [activeRoute, items]);

  return (
    <div className="space-y-5">
      {/* Modern Map Controls Toolbar */}
      <div className="card-surface rounded-3xl p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Region Zoom Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {Object.entries(VIEWPORTS).map(([key, cfg]) => (
              <button
                key={key}
                type="button"
                onClick={() => setViewport(key as keyof typeof VIEWPORTS)}
                className={`btn-tactile shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                  viewport === key
                    ? "bg-[var(--color-ink)] text-white shadow-2xs"
                    : "bg-[var(--color-parchment)] text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
                }`}
              >
                {cfg.label}
              </button>
            ))}
          </div>

          {/* Search & Filters */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[190px] flex-1 sm:flex-initial">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-ink-muted)]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Город или имя…"
                className="w-full rounded-full border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/55 py-1.5 pl-8 pr-7 text-xs text-[var(--color-ink)] focus:border-[var(--color-brass)] focus:bg-white focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
                  aria-label="Очистить"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <select
              value={era}
              onChange={(e) => setEra(e.target.value)}
              aria-label="Фильтр по эпохе"
              className="rounded-full border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/50 px-3 py-1.5 text-xs font-medium"
            >
              <option value="all">Все эпохи</option>
              {eras.map((e) => (
                <option key={e} value={e}>
                  {e}
                </option>
              ))}
            </select>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              aria-label="Фильтр по категории"
              className="rounded-full border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/50 px-3 py-1.5 text-xs font-medium"
            >
              <option value="all">Все категории</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Routes Selector + Interactive Step-by-Step Route Stops */}
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--color-border-warm)]/60 pt-3">
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-brass-dark)]">
            <Navigation className="h-3.5 w-3.5" />
            Маршруты:
          </span>
          {ROUTES.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => {
                setActiveRouteId(r.id);
                if (r.personIds.length > 0) {
                  setEra("all");
                  setCategory("all");
                  const first = items.find((i) => i.id === r.personIds[0]);
                  if (first) {
                    setSelectedClusterKey(clusterKeyFor(first.lat, first.lng));
                  }
                }
              }}
              className={`btn-tactile rounded-full border px-3 py-1 text-xs font-medium ${
                activeRouteId === r.id
                  ? "border-[var(--color-brass)] bg-[var(--color-brass-soft)] font-semibold text-[var(--color-brass-dark)]"
                  : "border-[var(--color-border-warm)] bg-white text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>

        {activeRoute.description && (
          <div className="mt-3 rounded-2xl bg-[var(--color-parchment)]/70 p-3">
            <p className="text-xs text-[var(--color-ink-muted)]">
              {activeRoute.description}
            </p>
            {routePoints.length > 0 && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {routePoints.map((pt, idx) => {
                  const key = clusterKeyFor(pt.person.lat, pt.person.lng);
                  const isStopActive = Boolean(activeCluster?.cities.has(key));
                  return (
                    <button
                      key={pt.person.id}
                      type="button"
                      onClick={() => setSelectedClusterKey(key)}
                      className={`btn-tactile inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                        isStopActive
                          ? "border-[var(--color-ink)] bg-[var(--color-ink)] text-white"
                          : "border-[var(--color-border-warm)] bg-white text-[var(--color-ink)] hover:border-[var(--color-brass)]"
                      }`}
                    >
                      <span className="tabular-nums text-[var(--color-brass)]">
                        {idx + 1}.
                      </span>
                      <span>{pt.person.birthPlace}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Map Canvas + Side Location Dossier */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <div className="card-surface relative overflow-hidden rounded-3xl">
            <svg
              viewBox={VIEWPORTS[viewport].viewBox}
              className="h-[360px] w-full sm:h-[480px]"
              role="img"
              aria-label="Интерактивная историческая карта мира"
            >
              <defs>
                <radialGradient id="oceanGlow" cx="50%" cy="40%" r="75%">
                  <stop offset="0%" stopColor="#E9F0F3" />
                  <stop offset="100%" stopColor="#D7E2E8" />
                </radialGradient>
                <filter id="pinShadow" x="-50%" y="-50%" width="200%" height="200%">
                  <feDropShadow dx="0" dy="1" stdDeviation="1.2" floodColor="#0f1d30" floodOpacity="0.35" />
                </filter>
              </defs>
              <rect x="0" y="0" width="1000" height="500" fill="url(#oceanGlow)" />
              {[83.3, 166.7, 250, 333.3, 416.7].map((y) => (
                <line key={`lat-${y}`} x1="0" y1={y} x2="1000" y2={y} stroke="#B9C9D3" strokeWidth="0.35" strokeDasharray="2 3" />
              ))}
              {[166.7, 333.3, 500, 666.7, 833.3].map((x) => (
                <line key={`lng-${x}`} x1={x} y1="0" x2={x} y2="500" stroke="#B9C9D3" strokeWidth="0.35" strokeDasharray="2 3" />
              ))}

              {/* Real Natural Earth 110m landmass (static asset, zero JS cost) */}
              <image href="/world-land.svg" x="0" y="0" width="1000" height="500" />

              {routePoints.length > 1 && (
                <polyline
                  points={routePoints.map((pt) => `${pt.x},${pt.y}`).join(" ")}
                  fill="none"
                  stroke="#C08A2B"
                  strokeWidth={Number((2.2 * pinScale).toFixed(2))}
                  strokeDasharray="5 4"
                  strokeLinecap="round"
                />
              )}

              {clusters.map((cluster) => {
                const { x, y } = cluster;
                const isSelected = activeCluster?.key === cluster.key;
                const primaryEra = cluster.people[0].era;
                const color = ERA_COLORS[primaryEra] ?? "#132238";
                const n = cluster.people.length;
                const radius = Number(
                  ((n > 1 ? Math.min(11, 6 + Math.sqrt(n) * 1.4) : 4.6) * pinScale).toFixed(2)
                );

                return (
                  <g
                    key={cluster.key}
                    onClick={() => setSelectedClusterKey(cluster.key)}
                    className="cursor-pointer"
                    filter="url(#pinShadow)"
                  >
                    {isSelected && (
                      <circle cx={x} cy={y} r={Number((radius * 2).toFixed(2))} fill={color} opacity={0.22} />
                    )}
                    <circle
                      cx={x}
                      cy={y}
                      r={radius}
                      fill={color}
                      stroke="#FFFFFF"
                      strokeWidth={Number((1.5 * pinScale).toFixed(2))}
                    />
                    {n > 1 && (
                      <text
                        x={x}
                        y={Number((y + radius * 0.36).toFixed(2))}
                        textAnchor="middle"
                        fill="#FFFFFF"
                        fontSize={Number((radius * 1.02).toFixed(2))}
                        fontWeight="700"
                      >
                        {n}
                      </text>
                    )}
                    <title>{`${cluster.label} (${n})`}</title>
                  </g>
                );
              })}
            </svg>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[var(--color-border-warm)] bg-white px-4 py-3 text-[11px] text-[var(--color-ink-muted)]">
              <span className="tabular-nums font-semibold text-[var(--color-ink)]">
                {filtered.length} личностей
              </span>
              {Object.entries(ERA_COLORS).map(([label, hex]) => (
                <span key={label} className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: hex }} />
                  {label}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Selected Location Panel */}
        <div className="lg:col-span-4">
          <div className="card-surface flex h-full flex-col rounded-3xl p-5">
            {activeCluster ? (
              <>
                <div className="flex items-start justify-between gap-2 border-b border-[var(--color-border-warm)]/70 pb-3">
                  <div>
                    <div className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-[var(--color-brass-dark)]">
                      <MapPin className="h-3.5 w-3.5" />
                      Выбранная локация
                    </div>
                    <h2 className="mt-0.5 font-display text-xl font-bold text-[var(--color-ink)]">
                      {activeCluster.label}
                    </h2>
                    <div className="tabular-nums text-xs text-[var(--color-ink-muted)]">
                      {activeCluster.lat.toFixed(2)}° N, {activeCluster.lng.toFixed(2)}° E ·{" "}
                      {activeCluster.people.length} досье
                    </div>
                  </div>
                </div>

                <div className="mt-3 scroll-thin max-h-[420px] flex-1 space-y-2.5 overflow-y-auto pr-1">
                  {activeCluster.people.map((person) => (
                    <Link
                      key={person.id}
                      href={`/personalities/${person.id}`}
                      className="group block rounded-2xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/45 p-3.5 transition-colors hover:border-[var(--color-brass)] hover:bg-white"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--color-ink-muted)]">
                        <span>{person.era}</span>
                        <span className="tabular-nums">{person.lifespan}</span>
                      </div>
                      <div className="mt-1 flex items-center justify-between gap-1 font-display text-base font-bold text-[var(--color-ink)] group-hover:text-[var(--color-brass-dark)]">
                        <span>{person.fullName}</span>
                        <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--color-brass-dark)]" />
                      </div>
                      <div className="mt-0.5 text-xs font-medium text-[var(--color-brass-dark)]">
                        {person.profession}
                      </div>
                      <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[var(--color-ink-muted)]">
                        {person.mainAchievement}
                      </p>
                    </Link>
                  ))}
                </div>
              </>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center py-10 text-center text-sm text-[var(--color-ink-muted)]">
                <Compass className="h-8 w-8 text-[var(--color-brass)]" />
                <p className="mt-2">Выберите точку на карте или измените фильтр.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
