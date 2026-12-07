"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Compass, MapPin, Navigation, ArrowUpRight, Filter } from "lucide-react";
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

const VIEWPORTS: Record<
  string,
  { label: string; viewBox: string }
> = {
  world: { label: "Весь мир", viewBox: "0 0 1000 500" },
  europe: { label: "Европа", viewBox: "450 65 180 120" },
  mediterranean: { label: "Средиземноморье и Восток", viewBox: "465 115 215 115" },
  americas: { label: "Северная Америка", viewBox: "155 75 215 140" },
  asia_oceania: { label: "Азия и Океания", viewBox: "590 120 350 280" },
};

const ROUTES = [
  {
    id: "none",
    label: "Без маршрута",
    personIds: [] as string[],
    description: "",
  },
  {
    id: "mediterranean",
    label: "Путь Средиземноморья (Античность → Средние века)",
    personIds: ["JCWC-0001", "JCWC-0006", "JCWC-0012", "JCWC-0016", "JCWC-0017"],
    description: "От античной Александрии через Кордову и Туделу к Каиру — научный и культурный мост Средиземноморья.",
  },
  {
    id: "east_bridge",
    label: "Восточный мост (Вавилония → Индия → Австралия)",
    personIds: ["JCWC-0008", "JCWC-0009", "JCWC-0019", "JCWC-0052"],
    description: "Общины мизрахи и багдадских евреев от Месопотамии до Бомбея и глобальной торговли.",
  },
  {
    id: "science_bridge",
    label: "Научный прорыв XIX–XX вв. (Европа → США)",
    personIds: ["JCWC-0061", "JCWC-0065", "JCWC-0071", "JCWC-0080"],
    description: "Учёные, чьи открытия в физике, математике и медицине соединили европейские университеты и США.",
  },
];

function project(lat: number, lng: number) {
  const x = Number((((lng + 180) / 360) * 1000).toFixed(2));
  const y = Number((((90 - lat) / 180) * 500).toFixed(2));
  return { x, y };
}

// Clean simplified archival world landmass silhouettes in 1000x500 equirectangular coordinates
const CONTINENT_PATHS = [
  // North America
  "M 85 75 L 170 60 L 250 72 L 325 105 L 315 155 L 270 190 L 235 215 L 205 188 L 160 155 L 120 118 Z",
  // Greenland
  "M 340 28 L 415 24 L 425 58 L 368 72 Z",
  // South America
  "M 275 230 L 345 245 L 395 295 L 365 375 L 320 432 L 295 412 L 288 330 L 265 270 Z",
  // Europe
  "M 472 138 L 485 108 L 515 88 L 558 68 L 605 72 L 620 112 L 598 135 L 560 148 L 525 142 L 495 146 Z",
  // UK & Ireland
  "M 476 105 L 492 98 L 496 116 L 478 118 Z",
  // Africa
  "M 470 165 L 545 158 L 592 175 L 628 228 L 605 315 L 558 365 L 526 355 L 502 280 L 465 225 Z",
  // Arabian Peninsula & Middle East
  "M 588 158 L 642 152 L 665 185 L 645 215 L 602 205 Z",
  // Asia
  "M 605 72 L 735 58 L 865 72 L 905 110 L 855 170 L 805 205 L 745 218 L 712 248 L 688 212 L 642 185 L 605 148 Z",
  // Southeast Asia islands
  "M 795 245 L 855 258 L 865 274 L 795 268 Z",
  // Australia
  "M 815 305 L 902 298 L 930 345 L 892 385 L 822 365 Z",
];

export function HistoricalMapView({ items, eras, categories }: HistoricalMapViewProps) {
  const [era, setEra] = useState("all");
  const [category, setCategory] = useState("all");
  const [viewport, setViewport] = useState<keyof typeof VIEWPORTS>("world");
  const [activeRouteId, setActiveRouteId] = useState("none");
  const [selectedClusterKey, setSelectedClusterKey] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (era !== "all" && item.era !== era) return false;
      if (category !== "all" && item.primaryCategory !== category) return false;
      return true;
    });
  }, [items, era, category]);

  // Cluster by rounded coordinates so overlapping cities stay cleanly clickable
  const clusters = useMemo(() => {
    const map = new Map<
      string,
      { key: string; lat: number; lng: number; label: string; people: MapPersonItem[] }
    >();
    for (const p of filtered) {
      const key = `${p.lat.toFixed(1)},${p.lng.toFixed(1)}`;
      const existing = map.get(key);
      if (existing) {
        existing.people.push(p);
      } else {
        map.set(key, {
          key,
          lat: p.lat,
          lng: p.lng,
          label: p.birthPlace,
          people: [p],
        });
      }
    }
    return [...map.values()];
  }, [filtered]);

  const activeCluster =
    clusters.find((c) => c.key === selectedClusterKey) ?? clusters[0] ?? null;

  const activeRoute = ROUTES.find((r) => r.id === activeRouteId) ?? ROUTES[0];
  const routePoints = useMemo(() => {
    if (!activeRoute || activeRoute.personIds.length === 0) return [];
    return activeRoute.personIds
      .map((id) => items.find((i) => i.id === id))
      .filter((i): i is MapPersonItem => Boolean(i))
      .map((p) => ({ person: p, ...project(p.lat, p.lng) }));
  }, [activeRoute, items]);

  const isZoomed = viewport !== "world";
  const pinScale = isZoomed ? 0.55 : 1;

  return (
    <div className="space-y-5">
      {/* Controls Bar */}
      <div className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {Object.entries(VIEWPORTS).map(([key, cfg]) => (
              <button
                key={key}
                type="button"
                onClick={() => setViewport(key as keyof typeof VIEWPORTS)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  viewport === key
                    ? "bg-[var(--color-ink)] text-white"
                    : "bg-[var(--color-parchment)] text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
                }`}
              >
                {cfg.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Filter className="h-4 w-4 text-[var(--color-ink-muted)]" />
            <select
              value={era}
              onChange={(e) => setEra(e.target.value)}
              className="rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/50 px-3 py-1.5 text-xs font-medium"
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
              className="rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/50 px-3 py-1.5 text-xs font-medium"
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

        {/* Routes Selector */}
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--color-border-warm)]/60 pt-3">
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-brass-dark)]">
            <Navigation className="h-3.5 w-3.5" />
            Маршруты:
          </span>
          {ROUTES.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setActiveRouteId(r.id)}
              className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                activeRouteId === r.id
                  ? "border-[var(--color-brass)] bg-[var(--color-brass-soft)] text-[var(--color-brass-dark)]"
                  : "border-[var(--color-border-warm)] bg-white text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
        {activeRoute.description && (
          <p className="mt-2 text-xs text-[var(--color-ink-muted)]">
            {activeRoute.description}
          </p>
        )}
      </div>

      {/* Map + Side Dossier Panel */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <div className="overflow-hidden rounded-2xl border border-[var(--color-border-warm)] bg-[#EDE5D5] shadow-sm">
            <svg
              viewBox={VIEWPORTS[viewport].viewBox}
              className="h-[340px] w-full sm:h-[460px]"
              role="img"
              aria-label="Интерактивная историческая карта мира"
            >
              {/* Subtle archival graticule grid */}
              <rect x="0" y="0" width="1000" height="500" fill="#E6EEF2" />
              {[100, 200, 300, 400].map((y) => (
                <line
                  key={`lat-${y}`}
                  x1="0"
                  y1={y}
                  x2="1000"
                  y2={y}
                  stroke="#CBD5E1"
                  strokeWidth="0.6"
                  strokeDasharray="3 3"
                />
              ))}
              {[200, 400, 500, 600, 800].map((x) => (
                <line
                  key={`lng-${x}`}
                  x1={x}
                  y1="0"
                  x2={x}
                  y2="500"
                  stroke="#CBD5E1"
                  strokeWidth="0.6"
                  strokeDasharray="3 3"
                />
              ))}

              {/* Landmasses */}
              {CONTINENT_PATHS.map((d, idx) => (
                <path
                  key={idx}
                  d={d}
                  fill="#F5EFE2"
                  stroke="#C9BEA7"
                  strokeWidth="1.2"
                />
              ))}

              {/* Historical Route Line */}
              {routePoints.length > 1 && (
                <polyline
                  points={routePoints.map((pt) => `${pt.x},${pt.y}`).join(" ")}
                  fill="none"
                  stroke="#B8862D"
                  strokeWidth={2.2 * pinScale}
                  strokeDasharray="5 4"
                />
              )}

              {/* City / Person Pins */}
              {clusters.map((cluster) => {
                const { x, y } = project(cluster.lat, cluster.lng);
                const isSelected = activeCluster?.key === cluster.key;
                const primaryEra = cluster.people[0].era;
                const color = ERA_COLORS[primaryEra] ?? "#132238";
                const radius =
                  (cluster.people.length > 1 ? 7.5 : 5.2) * pinScale;

                return (
                  <g
                    key={cluster.key}
                    onClick={() => setSelectedClusterKey(cluster.key)}
                    className="cursor-pointer"
                  >
                    {isSelected && (
                      <circle
                        cx={x}
                        cy={y}
                        r={radius * 1.9}
                        fill={color}
                        opacity={0.22}
                      />
                    )}
                    <circle
                      cx={x}
                      cy={y}
                      r={radius}
                      fill={color}
                      stroke="#FFFFFF"
                      strokeWidth={1.6 * pinScale}
                    />
                    {cluster.people.length > 1 && (
                      <text
                        x={x}
                        y={y + 2.6 * pinScale}
                        textAnchor="middle"
                        fill="#FFFFFF"
                        fontSize={7.5 * pinScale}
                        fontWeight="bold"
                      >
                        {cluster.people.length}
                      </text>
                    )}
                    <title>{`${cluster.label} (${cluster.people.length})`}</title>
                  </g>
                );
              })}
            </svg>

            {/* Legend */}
            <div className="flex flex-wrap items-center gap-3 border-t border-[var(--color-border-warm)] bg-white px-4 py-2.5 text-[11px] text-[var(--color-ink-muted)]">
              <span className="font-semibold text-[var(--color-ink)]">
                Точек на карте: {clusters.length} ({filtered.length} личностей)
              </span>
              {Object.entries(ERA_COLORS).map(([label, hex]) => (
                <span key={label} className="inline-flex items-center gap-1">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: hex }}
                  />
                  {label}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Selected Location Panel */}
        <div className="lg:col-span-4">
          <div className="flex h-full flex-col rounded-2xl border border-[var(--color-border-warm)] bg-white p-5 shadow-sm">
            {activeCluster ? (
              <>
                <div className="flex items-start justify-between gap-2 border-b border-[var(--color-border-warm)]/70 pb-3">
                  <div>
                    <div className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-[var(--color-brass-dark)]">
                      <MapPin className="h-3.5 w-3.5" />
                      Локация архива
                    </div>
                    <h2 className="mt-0.5 font-display text-xl font-bold text-[var(--color-ink)]">
                      {activeCluster.label}
                    </h2>
                    <div className="text-xs text-[var(--color-ink-muted)]">
                      {activeCluster.lat.toFixed(2)}° N, {activeCluster.lng.toFixed(2)}° E ·{" "}
                      {activeCluster.people.length} записей
                    </div>
                  </div>
                </div>

                <div className="mt-3 max-h-[380px] flex-1 space-y-3 overflow-y-auto pr-1">
                  {activeCluster.people.map((person) => (
                    <Link
                      key={person.id}
                      href={`/personalities/${person.id}`}
                      className="block rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/40 p-3.5 transition hover:border-[var(--color-brass)] hover:bg-white"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--color-ink-muted)]">
                        <span>{person.era}</span>
                        <span>{person.lifespan}</span>
                      </div>
                      <div className="mt-1 flex items-center justify-between gap-1 font-display text-base font-bold text-[var(--color-ink)]">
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
              <div className="flex flex-1 flex-col items-center justify-center text-center text-sm text-[var(--color-ink-muted)]">
                <Compass className="h-8 w-8 text-[var(--color-brass)]" />
                <p className="mt-2">Нажмите на любую точку на карте, чтобы увидеть досье.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
