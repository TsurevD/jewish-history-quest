"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  Compass,
  LocateFixed,
  MapPin,
  Minus,
  Navigation,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  X,
  ZoomIn,
} from "lucide-react";
import { WORLD_110M_BORDERS, WORLD_110M_LAND } from "@/lib/world-110m-paths";
import { cleanCityLabel, decodeMapItems, type MapPayload, type MapPersonItem } from "@/lib/map-payload";

export type { MapPersonItem } from "@/lib/map-payload";

interface HistoricalMapViewProps {
  /** Compact marker payload (see lib/map-payload) — keeps /map light on phones. */
  data: MapPayload;
  eras: readonly string[];
  categories: readonly string[];
}

const ERA_COLORS: Record<string, string> = {
  "Древний мир": "#c26a1b",
  "Средние века": "#0f766e",
  "Раннее Новое время": "#2563eb",
  "XIX век": "#7c3aed",
  "XX век": "#be123c",
  "XXI век": "#0f1d30",
};

interface Camera {
  cx: number; // center X in 0..1000 map space
  cy: number; // center Y in 0..500 map space
  zoom: number; // 1 = cropped world (width 860, height 430)
}

const BASE_W = 860;
const BASE_H = 445;

const PRESETS: Record<string, { label: string; cam: Camera }> = {
  world: { label: "Весь мир", cam: { cx: 515, cy: 175, zoom: 1 } },
  europe_west: { label: "Западная Европа", cam: { cx: 525, cy: 108, zoom: 5.2 } },
  europe_east: { label: "Восточная Европа", cam: { cx: 572, cy: 106, zoom: 5.0 } },
  mediterranean: { label: "Средиземноморье", cam: { cx: 560, cy: 152, zoom: 3.6 } },
  americas: { label: "Сев. Америка", cam: { cx: 268, cy: 138, zoom: 3.4 } },
  asia: { label: "Азия и Океания", cam: { cx: 740, cy: 215, zoom: 2.1 } },
};

const ROUTES = [
  {
    id: "none",
    label: "Без маршрута",
    personIds: [] as string[],
    description: "",
    cam: PRESETS.world.cam,
  },
  {
    id: "mediterranean",
    label: "Средиземноморье",
    personIds: ["JCWC-0001", "JCWC-0006", "JCWC-0012", "JCWC-0016", "JCWC-0017"],
    description:
      "От античной Александрии через Кордову и Туделу к Каиру — научный и философский мост Средиземноморья.",
    cam: { cx: 540, cy: 152, zoom: 3.8 },
  },
  {
    id: "east_bridge",
    label: "Восточный мост",
    personIds: ["JCWC-0008", "JCWC-0009", "JCWC-0019", "JCWC-0052"],
    description:
      "Общины мизрахи и багдадских евреев: от древней Вавилонии и Басры до Бомбея.",
    cam: { cx: 655, cy: 178, zoom: 3.3 },
  },
  {
    id: "science_bridge",
    label: "Мост науки Европа → США",
    personIds: ["JCWC-0061", "JCWC-0065", "JCWC-0071", "JCWC-0080"],
    description:
      "Учёные XIX–XX веков, соединившие европейские университетские центры и науку США.",
    cam: { cx: 415, cy: 125, zoom: 2.1 },
  },
];

function project(lat: number, lng: number) {
  const x = Number((((lng + 180) / 360) * 1000).toFixed(2));
  const y = Number((((90 - lat) / 180) * 500).toFixed(2));
  return { x, y };
}

function clampCamera(cam: Camera): Camera {
  const zoom = Math.max(1, Math.min(14, Number(cam.zoom.toFixed(3))));
  const halfW = BASE_W / zoom / 2;
  const halfH = BASE_H / zoom / 2;
  const cx = Math.max(halfW + 15, Math.min(985 - halfW, cam.cx));
  const cy = Math.max(halfH + 18, Math.min(415 - halfH, cam.cy));
  return { cx: Number(cx.toFixed(2)), cy: Number(cy.toFixed(2)), zoom };
}

interface CitySite {
  siteKey: string;
  cityLabel: string;
  lat: number;
  lng: number;
  x: number;
  y: number;
  people: MapPersonItem[];
}

interface ScreenCluster {
  id: string;
  siteKeys: string[];
  cities: string[];
  label: string;
  sublabel: string;
  lat: number;
  lng: number;
  anchorX: number; // true geographic X in SVG units
  anchorY: number; // true geographic Y in SVG units
  sx: number; // collision-resolved screen X in px (900x465 space)
  sy: number; // collision-resolved screen Y in px
  rPx: number; // visual radius in screen px
  color: string;
  eraBreakdown: Array<{ era: string; count: number; color: string }>;
  people: MapPersonItem[];
}

const STAGE_W = 900;
const STAGE_H = 465;
const PEOPLE_PAGE = 24;

export function HistoricalMapView({
  data,
  eras,
  categories,
}: HistoricalMapViewProps) {
  const items = useMemo(() => decodeMapItems(data), [data]);
  const [era, setEra] = useState("all");
  const [category, setCategory] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [activePreset, setActivePreset] = useState<string>("world");
  const [activeRouteId, setActiveRouteId] = useState("none");
  const [camera, setCamera] = useState<Camera>(PRESETS.world.cam);
  const [selectedSiteKeys, setSelectedSiteKeys] = useState<string[]>([]);
  const [hoveredClusterId, setHoveredClusterId] = useState<string | null>(null);
  const [hiResPaths, setHiResPaths] = useState<{
    landD: string;
    bordersD: string;
  } | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragState = useRef<{
    active: boolean;
    moved: boolean;
    startClientX: number;
    startClientY: number;
    startCam: Camera;
  } | null>(null);

  // Lazy-upgrade to high-detail 50m coastlines & borders once zoomed in (or after idle)
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/world-50m.json");
        if (res.ok && !cancelled) {
          const data = await res.json();
          if (data?.landD && data?.bordersD) {
            setHiResPaths(data);
          }
        }
      } catch {
        // 110m inline remains active
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);

  // Attach non-passive wheel handler on SVG so wheel zooms the map instead of scrolling the page
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const rx = (e.clientX - rect.left) / rect.width;
      const ry = (e.clientY - rect.top) / rect.height;

      setCamera((prev) => {
        const factor = e.deltaY < 0 ? 1.26 : 1 / 1.26;
        const nextZoom = Math.max(1, Math.min(14, prev.zoom * factor));
        const prevW = BASE_W / prev.zoom;
        const prevH = BASE_H / prev.zoom;
        const cursorMapX = prev.cx - prevW / 2 + rx * prevW;
        const cursorMapY = prev.cy - prevH / 2 + ry * prevH;
        const nextW = BASE_W / nextZoom;
        const nextH = BASE_H / nextZoom;
        const nextCx = cursorMapX - (rx - 0.5) * nextW;
        const nextCy = cursorMapY - (ry - 0.5) * nextH;
        return clampCamera({ cx: nextCx, cy: nextCy, zoom: nextZoom });
      });
      setActivePreset("custom");
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const eraCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const item of items) {
      counts[item.era] = (counts[item.era] ?? 0) + 1;
    }
    return counts;
  }, [items]);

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

  // Step 1: Exact city sites (merges identical coordinates, keeps clean city names)
  const citySites = useMemo<CitySite[]>(() => {
    const byKey = new Map<string, CitySite>();
    for (const p of filtered) {
      const key = `${p.lat.toFixed(2)},${p.lng.toFixed(2)}`;
      const existing = byKey.get(key);
      if (existing) {
        existing.people.push(p);
      } else {
        const { x, y } = project(p.lat, p.lng);
        byKey.set(key, {
          siteKey: key,
          cityLabel: cleanCityLabel(p.birthPlace),
          lat: p.lat,
          lng: p.lng,
          x,
          y,
          people: [p],
        });
      }
    }
    return [...byKey.values()].sort((a, b) => b.people.length - a.people.length);
  }, [filtered]);

  // Top historical hub cities for quick 1-click jump
  const topCities = useMemo(() => citySites.slice(0, 6), [citySites]);

  // Current viewBox dimensions
  const viewW = BASE_W / camera.zoom;
  const viewH = BASE_H / camera.zoom;
  const viewMinX = camera.cx - viewW / 2;
  const viewMinY = camera.cy - viewH / 2;

  const mapToStage = useCallback(
    (mx: number, my: number) => ({
      sx: ((mx - viewMinX) / viewW) * STAGE_W,
      sy: ((my - viewMinY) / viewH) * STAGE_H,
    }),
    [viewMinX, viewMinY, viewW, viewH]
  );

  // Step 2: Distance-based clustering in current screen pixels + pairwise repulsion (0 overlaps!)
  const clusters = useMemo<ScreenCluster[]>(() => {
    // At high zoom (>= 6x), only merge virtually identical spots (<14px); at world zoom merge within 32px
    const mergeDistPx = camera.zoom >= 7 ? 12 : camera.zoom >= 3.5 ? 22 : 32;

    type Working = {
      siteKeys: string[];
      cities: string[];
      latSum: number;
      lngSum: number;
      xSum: number;
      ySum: number;
      weight: number;
      people: MapPersonItem[];
      sx: number;
      sy: number;
    };

    const groups: Working[] = [];

    for (const site of citySites) {
      const { sx, sy } = mapToStage(site.x, site.y);
      let best: Working | null = null;
      let bestDist = Infinity;
      for (const g of groups) {
        const dx = g.sx - sx;
        const dy = g.sy - sy;
        const d = Math.hypot(dx, dy);
        if (d < mergeDistPx && d < bestDist) {
          best = g;
          bestDist = d;
        }
      }

      if (best) {
        const w = site.people.length;
        const total = best.weight + w;
        best.sx = (best.sx * best.weight + sx * w) / total;
        best.sy = (best.sy * best.weight + sy * w) / total;
        best.xSum += site.x * w;
        best.ySum += site.y * w;
        best.latSum += site.lat * w;
        best.lngSum += site.lng * w;
        best.weight = total;
        best.siteKeys.push(site.siteKey);
        if (!best.cities.includes(site.cityLabel)) {
          best.cities.push(site.cityLabel);
        }
        best.people.push(...site.people);
      } else {
        const w = site.people.length;
        groups.push({
          siteKeys: [site.siteKey],
          cities: [site.cityLabel],
          latSum: site.lat * w,
          lngSum: site.lng * w,
          xSum: site.x * w,
          ySum: site.y * w,
          weight: w,
          people: [...site.people],
          sx,
          sy,
        });
      }
    }

    const nodes: ScreenCluster[] = groups.map((g) => {
      const n = g.people.length;
      const rPx = n === 1 ? 7.5 : Math.min(18, 9.5 + Math.sqrt(n) * 2.3);

      // Dominant era color + breakdown
      const byEra = new Map<string, number>();
      for (const p of g.people) {
        byEra.set(p.era, (byEra.get(p.era) ?? 0) + 1);
      }
      const eraBreakdown = [...byEra.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([e, count]) => ({
          era: e,
          count,
          color: ERA_COLORS[e] ?? "#0f1d30",
        }));

      const primaryCity = g.cities[0] ?? "Локация";
      const label =
        g.cities.length === 1
          ? primaryCity
          : `${primaryCity} +${g.cities.length - 1}`;
      const sublabel =
        g.cities.length === 1
          ? `${n} ${n === 1 ? "личность" : n < 5 ? "личности" : "личностей"}`
          : `${g.cities.slice(0, 3).join(", ")}${g.cities.length > 3 ? "…" : ""}`;

      return {
        id: g.siteKeys.sort().join("|"),
        siteKeys: g.siteKeys,
        cities: g.cities,
        label,
        sublabel,
        lat: g.latSum / g.weight,
        lng: g.lngSum / g.weight,
        anchorX: Number((g.xSum / g.weight).toFixed(2)),
        anchorY: Number((g.ySum / g.weight).toFixed(2)),
        sx: g.sx,
        sy: g.sy,
        rPx,
        color: eraBreakdown[0]?.color ?? "#0f1d30",
        eraBreakdown,
        people: g.people,
      };
    });

    // Pairwise screen-space repulsion pass so NO two circles ever touch or overlap!
    for (let iter = 0; iter < 18; iter++) {
      let moved = false;
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const a = nodes[i];
          const b = nodes[j];
          const minGap = a.rPx + b.rPx + 6;
          let dx = b.sx - a.sx;
          let dy = b.sy - a.sy;
          let dist = Math.hypot(dx, dy);
          if (dist < minGap) {
            if (dist < 0.01) {
              dx = 1;
              dy = 0.3;
              dist = 1;
            }
            const push = ((minGap - dist) / 2) * 0.88;
            const ux = dx / dist;
            const uy = dy / dist;
            a.sx -= ux * push;
            a.sy -= uy * push;
            b.sx += ux * push;
            b.sy += uy * push;
            moved = true;
          }
        }
      }
      if (!moved) break;
    }

    return nodes.sort((a, b) => b.people.length - a.people.length);
  }, [citySites, camera.zoom, mapToStage]);

  const activeCluster = useMemo(() => {
    if (selectedSiteKeys.length > 0) {
      const exact = clusters.find((c) =>
        c.siteKeys.some((k) => selectedSiteKeys.includes(k))
      );
      if (exact) return exact;
    }
    return clusters[0] ?? null;
  }, [clusters, selectedSiteKeys]);

  // Dossier list is paginated: big hubs (e.g. Europe at world zoom) hold
  // hundreds of people, which used to be rendered — and server-rendered — at once.
  const [peopleLimit, setPeopleLimit] = useState(PEOPLE_PAGE);
  const activeClusterId = activeCluster?.id ?? "";
  useEffect(() => {
    setPeopleLimit(PEOPLE_PAGE);
  }, [activeClusterId]);

  // Multi-direction collision-free city labels (right -> left -> bottom -> top)
  const visibleLabels = useMemo(() => {
    type LabelSide = "right" | "left" | "bottom" | "top";
    const placements = new Map<string, LabelSide>();
    const boxes: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];

    // Reserve circle bounding boxes first so labels NEVER draw across another pin!
    for (const c of clusters) {
      if (c.sx < -20 || c.sx > STAGE_W + 20 || c.sy < -20 || c.sy > STAGE_H + 20) continue;
      boxes.push({
        x1: c.sx - c.rPx - 3,
        y1: c.sy - c.rPx - 3,
        x2: c.sx + c.rPx + 3,
        y2: c.sy + c.rPx + 3,
      });
    }

    // Prioritize activeCluster first so the selected pin gets first choice of non-colliding side
    const ordered = activeCluster
      ? [activeCluster, ...clusters.filter((c) => c.id !== activeCluster.id)]
      : clusters;

    for (const c of ordered) {
      if (c.sx < 18 || c.sx > STAGE_W - 18 || c.sy < 16 || c.sy > STAGE_H - 16) continue;
      const isSelected = activeCluster?.id === c.id;
      if (camera.zoom < 1.8 && c.people.length < 2 && !isSelected) continue;

      const charW = isSelected ? 6.8 : 6.3;
      const labelW = Math.min(138, c.label.length * charW + 10);
      const labelH = 15;

      const candidates: Array<{
        side: LabelSide;
        box: { x1: number; y1: number; x2: number; y2: number };
      }> = [
        {
          side: "right",
          box: {
            x1: c.sx + c.rPx + 5,
            y1: c.sy - labelH / 2,
            x2: c.sx + c.rPx + 5 + labelW,
            y2: c.sy + labelH / 2,
          },
        },
        {
          side: "left",
          box: {
            x1: c.sx - c.rPx - 5 - labelW,
            y1: c.sy - labelH / 2,
            x2: c.sx - c.rPx - 5,
            y2: c.sy + labelH / 2,
          },
        },
        {
          side: "bottom",
          box: {
            x1: c.sx - labelW / 2,
            y1: c.sy + c.rPx + 4,
            x2: c.sx + labelW / 2,
            y2: c.sy + c.rPx + 4 + labelH,
          },
        },
        {
          side: "top",
          box: {
            x1: c.sx - labelW / 2,
            y1: c.sy - c.rPx - 4 - labelH,
            x2: c.sx + labelW / 2,
            y2: c.sy - c.rPx - 4,
          },
        },
      ];

      for (const cand of candidates) {
        const { box, side } = cand;
        if (
          box.x1 < 8 ||
          box.x2 > STAGE_W - 8 ||
          box.y1 < 6 ||
          box.y2 > STAGE_H - 6
        ) {
          continue;
        }
        const collides = boxes.some(
          (b) =>
            box.x1 < b.x2 &&
            box.x2 > b.x1 &&
            box.y1 < b.y2 &&
            box.y2 > b.y1
        );
        if (!collides) {
          placements.set(c.id, side);
          boxes.push(box);
          break;
        }
      }
    }
    return placements;
  }, [clusters, camera.zoom, activeCluster]);

  const hoveredCluster = useMemo(
    () => clusters.find((c) => c.id === hoveredClusterId) ?? null,
    [clusters, hoveredClusterId]
  );

  const activeRoute = ROUTES.find((r) => r.id === activeRouteId) ?? ROUTES[0];
  const routeStops = useMemo(() => {
    if (!activeRoute || activeRoute.personIds.length === 0) return [];
    return activeRoute.personIds
      .map((id) => items.find((i) => i.id === id))
      .filter((i): i is MapPersonItem => Boolean(i))
      .map((person, idx) => {
        const { x, y } = project(person.lat, person.lng);
        const { sx, sy } = mapToStage(x, y);
        return {
          step: idx + 1,
          person,
          cityLabel: cleanCityLabel(person.birthPlace),
          siteKey: `${person.lat.toFixed(2)},${person.lng.toFixed(2)}`,
          x,
          y,
          sx,
          sy,
        };
      });
  }, [activeRoute, items, mapToStage]);

  // Curved quadratic Bezier path across route stops in screen space
  const routeArcPath = useMemo(() => {
    if (routeStops.length < 2) return "";
    let d = `M ${routeStops[0].sx.toFixed(1)} ${routeStops[0].sy.toFixed(1)}`;
    for (let i = 1; i < routeStops.length; i++) {
      const prev = routeStops[i - 1];
      const cur = routeStops[i];
      const mx = (prev.sx + cur.sx) / 2;
      const my = (prev.sy + cur.sy) / 2;
      const dist = Math.hypot(cur.sx - prev.sx, cur.sy - prev.sy);
      const lift = Math.min(48, dist * 0.22);
      d += ` Q ${mx.toFixed(1)} ${(my - lift).toFixed(1)} ${cur.sx.toFixed(1)} ${cur.sy.toFixed(1)}`;
    }
    return d;
  }, [routeStops]);

  const applyPreset = (key: string) => {
    const preset = PRESETS[key];
    if (!preset) return;
    setActivePreset(key);
    setCamera(clampCamera(preset.cam));
  };

  const zoomBy = (factor: number) => {
    setActivePreset("custom");
    setCamera((prev) =>
      clampCamera({ ...prev, zoom: prev.zoom * factor })
    );
  };

  const focusCluster = (cluster: ScreenCluster, autoZoomIfMulti = true) => {
    setSelectedSiteKeys(cluster.siteKeys);
    if (autoZoomIfMulti && cluster.cities.length > 1 && camera.zoom < 8) {
      setActivePreset("custom");
      setCamera(
        clampCamera({
          cx: cluster.anchorX,
          cy: cluster.anchorY,
          zoom: Math.min(9.5, Math.max(camera.zoom * 2.1, 3.8)),
        })
      );
    }
  };

  const focusCitySite = (site: CitySite) => {
    setSelectedSiteKeys([site.siteKey]);
    setActivePreset("custom");
    setCamera(
      clampCamera({
        cx: site.x,
        cy: site.y,
        zoom: Math.max(camera.zoom, 4.6),
      })
    );
  };

  // Pointer drag pan handlers (+ two-finger pinch zoom on touch screens)
  const activePointers = useRef(new Map<number, { x: number; y: number }>());
  const pinchState = useRef<{ startDist: number; startCam: Camera } | null>(null);

  const pointerDistance = () => {
    const pts = [...activePointers.current.values()];
    if (pts.length < 2) return 0;
    return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activePointers.current.size === 2) {
      const dist = pointerDistance();
      if (dist > 0) {
        pinchState.current = { startDist: dist, startCam: camera };
        // A pinch is never a tap: suppress cluster click on release.
        dragState.current = {
          active: false,
          moved: true,
          startClientX: e.clientX,
          startClientY: e.clientY,
          startCam: camera,
        };
      }
      return;
    }
    dragState.current = {
      active: true,
      moved: false,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startCam: camera,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (activePointers.current.has(e.pointerId)) {
      activePointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    const pinch = pinchState.current;
    if (pinch && activePointers.current.size >= 2) {
      const dist = pointerDistance();
      if (dist > 0) {
        setActivePreset("custom");
        setCamera(clampCamera({ ...pinch.startCam, zoom: pinch.startCam.zoom * (dist / pinch.startDist) }));
      }
      return;
    }
    const st = dragState.current;
    if (!st || !st.active || !svgRef.current) return;
    const dxPx = e.clientX - st.startClientX;
    const dyPx = e.clientY - st.startClientY;
    if (!st.moved && Math.hypot(dxPx, dyPx) < 4) return;
    st.moved = true;

    const rect = svgRef.current.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const mapUnitsPerPxX = BASE_W / st.startCam.zoom / rect.width;
    const mapUnitsPerPxY = BASE_H / st.startCam.zoom / rect.height;

    setActivePreset("custom");
    setCamera(
      clampCamera({
        cx: st.startCam.cx - dxPx * mapUnitsPerPxX,
        cy: st.startCam.cy - dyPx * mapUnitsPerPxY,
        zoom: st.startCam.zoom,
      })
    );
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    activePointers.current.delete(e.pointerId);
    if (activePointers.current.size < 2) pinchState.current = null;
    if (dragState.current) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      // Clear on next tick so click handler knows if it was a drag
      const wasMoved = dragState.current.moved;
      if (wasMoved) {
        setTimeout(() => {
          dragState.current = null;
        }, 30);
      } else {
        dragState.current = null;
      }
    }
  };

  const landPath = hiResPaths?.landD ?? WORLD_110M_LAND;
  const bordersPath = hiResPaths?.bordersD ?? WORLD_110M_BORDERS;

  return (
    <div className="min-w-0 space-y-4 sm:space-y-5">
      {/* Top Toolbar: Region Camera Presets + Search & Category Filter */}
      <div className="card-surface min-w-0 rounded-3xl p-3.5 sm:p-5">
        <div className="flex flex-col gap-2.5 sm:gap-3 xl:flex-row xl:items-center xl:justify-between">
          {/* Region Camera Pills */}
          <div className="fade-x no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible">
            {Object.entries(PRESETS).map(([key, cfg]) => (
              <button
                key={key}
                type="button"
                onClick={() => applyPreset(key)}
                className={`btn-tactile min-h-[36px] shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold lg:min-h-0 sm:px-3 ${
                  activePreset === key
                    ? "bg-[var(--color-ink)] text-white shadow-xs"
                    : "bg-[var(--color-parchment)] text-[var(--color-ink-muted)] hover:bg-[var(--color-parchment-deep)] hover:text-[var(--color-ink)]"
                }`}
              >
                {cfg.label}
              </button>
            ))}
          </div>

          {/* Search & Category */}
          <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center">
            <div className="relative min-w-0 flex-1 sm:min-w-[210px] sm:flex-initial">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-ink-muted)] sm:h-3.5 sm:w-3.5" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Город, страна или личность…"
                className="h-11 w-full rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/60 pl-10 pr-9 text-sm text-[var(--color-ink)] focus:border-[var(--color-brass)] focus:bg-white focus:outline-none sm:h-9 sm:rounded-full sm:pl-9 sm:pr-8 sm:text-xs"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
                  aria-label="Очистить поиск"
                >
                  <X className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                </button>
              )}
            </div>

            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              aria-label="Фильтр по области вклада"
              className="h-11 w-full rounded-xl border border-[var(--color-border-warm)] bg-white px-3.5 text-sm font-medium text-[var(--color-ink)] focus:border-[var(--color-brass)] focus:outline-none sm:h-9 sm:w-auto sm:rounded-xl sm:text-xs"
            >
              <option value="all">Все области вклада</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Curated Historical Routes Bar */}
        <div className="fade-x no-scrollbar mt-3 flex items-center gap-1.5 overflow-x-auto border-t border-[var(--color-border-warm)]/60 pt-3 sm:flex-wrap sm:gap-2 sm:overflow-visible">
          <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold text-[var(--color-brass-dark)]">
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
                  setActivePreset("custom");
                  setCamera(clampCamera(r.cam));
                  const first = items.find((i) => i.id === r.personIds[0]);
                  if (first) {
                    setSelectedSiteKeys([
                      `${first.lat.toFixed(2)},${first.lng.toFixed(2)}`,
                    ]);
                  }
                }
              }}
              className={`btn-tactile min-h-[34px] shrink-0 rounded-full border px-3 py-1 text-xs font-medium lg:min-h-0 ${
                activeRouteId === r.id
                  ? "border-[var(--color-brass)] bg-[var(--color-brass-soft)] font-semibold text-[var(--color-brass-dark)]"
                  : "border-[var(--color-border-warm)] bg-white text-[var(--color-ink-muted)] hover:border-[var(--color-brass)] hover:text-[var(--color-ink)]"
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>

        {activeRoute.description && (
          <div className="animate-enter mt-3 rounded-2xl border border-[var(--color-brass)]/25 bg-[var(--color-brass-soft)]/55 p-3.5">
            <p className="text-xs leading-relaxed text-[var(--color-ink)]">
              {activeRoute.description}
            </p>
            {routeStops.length > 0 && (
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                {routeStops.map((stop) => {
                  const isActive = selectedSiteKeys.includes(stop.siteKey);
                  return (
                    <button
                      key={stop.person.id}
                      type="button"
                      onClick={() => {
                        setSelectedSiteKeys([stop.siteKey]);
                        setCamera(
                          clampCamera({
                            cx: stop.x,
                            cy: stop.y,
                            zoom: Math.max(camera.zoom, 4.2),
                          })
                        );
                      }}
                      className={`btn-tactile inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold lg:min-h-0 ${
                        isActive
                          ? "border-[var(--color-ink)] bg-[var(--color-ink)] text-white"
                          : "border-[var(--color-border-warm)] bg-white text-[var(--color-ink)] hover:border-[var(--color-brass)]"
                      }`}
                    >
                      <span className="tabular-nums text-[var(--color-brass)]">
                        {stop.step}.
                      </span>
                      <span>{stop.cityLabel}</span>
                      <span className="text-[10px] font-normal opacity-75">
                        ({stop.person.fullName.split(" ")[0]})
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Main Workspace: Interactive Pan/Zoom Atlas + Rich Side Dossier Panel */}
      <div className="grid min-w-0 items-start gap-4 sm:gap-5 lg:grid-cols-12">
        {/* Left: Map Stage */}
        <div className="min-w-0 lg:col-span-8">
          <div className="card-surface relative max-w-full overflow-hidden rounded-3xl">
            {/* Floating Zoom & Reset Controls */}
            <div className="absolute right-2.5 top-2.5 z-20 flex flex-col gap-1 rounded-2xl border border-white/60 bg-white/92 p-1 shadow-lg backdrop-blur-md sm:right-3.5 sm:top-3.5 sm:gap-1.5 sm:p-1.5">
              <button
                type="button"
                onClick={() => zoomBy(1.45)}
                disabled={camera.zoom >= 13.9}
                className="btn-tactile flex h-10 w-10 items-center justify-center rounded-xl text-[var(--color-ink)] hover:bg-[var(--color-parchment)] disabled:opacity-35 lg:h-8 lg:w-8"
                title="Приблизить"
                aria-label="Приблизить карту"
              >
                <Plus className="h-4.5 w-4.5 sm:h-4 sm:w-4" />
              </button>
              <div className="tabular-nums select-none py-0.5 text-center font-mono text-[10px] font-bold text-[var(--color-ink-muted)]">
                {camera.zoom.toFixed(1)}×
              </div>
              <button
                type="button"
                onClick={() => zoomBy(1 / 1.45)}
                disabled={camera.zoom <= 1.01}
                className="btn-tactile flex h-10 w-10 items-center justify-center rounded-xl text-[var(--color-ink)] hover:bg-[var(--color-parchment)] disabled:opacity-35 lg:h-8 lg:w-8"
                title="Отдалить"
                aria-label="Отдалить карту"
              >
                <Minus className="h-4.5 w-4.5 sm:h-4 sm:w-4" />
              </button>
              <div className="my-0.5 h-px bg-[var(--color-border-warm)]" />
              <button
                type="button"
                onClick={() => applyPreset("world")}
                className="btn-tactile flex h-10 w-10 items-center justify-center rounded-xl text-[var(--color-ink-muted)] hover:bg-[var(--color-parchment)] hover:text-[var(--color-ink)] lg:h-8 lg:w-8"
                title="Показать весь мир"
                aria-label="Сбросить масштаб"
              >
                <RotateCcw className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              </button>
            </div>

            {/* Subtle Navigation Hint Badge (top-left) */}
            <div className="pointer-events-none absolute left-3.5 top-3.5 z-20 hidden items-center gap-1.5 rounded-full border border-white/50 bg-white/85 px-3 py-1 text-[11px] font-medium text-[var(--color-ink-muted)] shadow-sm backdrop-blur-md sm:inline-flex">
              <LocateFixed className="h-3 w-3 text-[var(--color-brass-dark)]" />
              <span>Перетаскивайте карту · Нажмите на кластер, чтобы раскрыть города</span>
            </div>

            {/* Floating Hover Tooltip */}
            {hoveredCluster && (
              <div
                className="pointer-events-none absolute z-30 max-w-[240px] -translate-x-1/2 -translate-y-full rounded-2xl border border-[var(--color-border-warm)] bg-[#0f1d30]/95 px-3.5 py-2.5 text-white shadow-xl backdrop-blur-md"
                style={{
                  left: `${Math.max(14, Math.min(86, (hoveredCluster.sx / STAGE_W) * 100))}%`,
                  top: `${Math.max(14, ((hoveredCluster.sy - hoveredCluster.rPx - 10) / STAGE_H) * 100)}%`,
                }}
              >
                <div className="font-display text-xs font-bold text-amber-200">
                  {hoveredCluster.cities.length === 1
                    ? hoveredCluster.cities[0]
                    : `${hoveredCluster.cities.length} городов в регионе`}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-200">
                  {hoveredCluster.people
                    .slice(0, 3)
                    .map((p) => p.fullName)
                    .join(" · ")}
                  {hoveredCluster.people.length > 3
                    ? ` и ещё ${hoveredCluster.people.length - 3}`
                    : ""}
                </div>
                {hoveredCluster.cities.length > 1 && camera.zoom < 8 && (
                  <div className="mt-1 text-[10px] font-semibold text-amber-300">
                    Нажмите, чтобы приблизить и разделить →
                  </div>
                )}
              </div>
            )}

            {/* Dual-Layer SVG: Geographic Base in map coordinates + Crisp Screen-Space Overlay */}
            <div className="relative aspect-[4/3] w-full max-w-full overflow-hidden select-none bg-[#C8DBE7] sm:aspect-[900/465]">
              <svg
                ref={svgRef}
                viewBox={`0 0 ${STAGE_W} ${STAGE_H}`}
                preserveAspectRatio="xMidYMid slice"
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
                onDoubleClick={() => zoomBy(1.75)}
                className="block h-full w-full max-w-full cursor-grab touch-none active:cursor-grabbing"
                role="img"
                aria-label="Интерактивная историческая карта мира"
              >
                <defs>
                  <radialGradient id="atlasOcean" cx="48%" cy="38%" r="72%">
                    <stop offset="0%" stopColor="#DCEAF2" />
                    <stop offset="65%" stopColor="#C7DCE8" />
                    <stop offset="100%" stopColor="#B3CCD9" />
                  </radialGradient>
                  <filter id="markerShadow" x="-40%" y="-40%" width="180%" height="180%">
                    <feDropShadow
                      dx="0"
                      dy="1.5"
                      stdDeviation="1.8"
                      floodColor="#0f1d30"
                      floodOpacity="0.32"
                    />
                  </filter>
                </defs>

                {/* Ocean Backdrop */}
                <rect x="0" y="0" width={STAGE_W} height={STAGE_H} fill="url(#atlasOcean)" />

                {/* Nested Geographic Viewport (Country Borders + Coastlines scale smoothly!) */}
                <svg
                  x="0"
                  y="0"
                  width={STAGE_W}
                  height={STAGE_H}
                  viewBox={`${viewMinX} ${viewMinY} ${viewW} ${viewH}`}
                  preserveAspectRatio="none"
                >
                  {/* Subtle Cartographic Graticules every 20 deg */}
                  {[90, 150, 210, 250, 290, 350].map((gy) => (
                    <line
                      key={`gy-${gy}`}
                      x1="0"
                      y1={gy}
                      x2="1000"
                      y2={gy}
                      stroke={gy === 250 ? "#8FAEC0" : "#A9C2D1"}
                      strokeWidth={gy === 250 ? "0.9" : "0.55"}
                      strokeDasharray={gy === 250 ? "4 3" : "2 4"}
                      vectorEffect="non-scaling-stroke"
                    />
                  ))}
                  {[150, 275, 400, 500, 600, 725, 850].map((gx) => (
                    <line
                      key={`gx-${gx}`}
                      x1={gx}
                      y1="0"
                      x2={gx}
                      y2="460"
                      stroke="#A9C2D1"
                      strokeWidth="0.55"
                      strokeDasharray="2 4"
                      vectorEffect="non-scaling-stroke"
                    />
                  ))}

                  {/* Soft Coastal Water Glow Ring */}
                  <path
                    d={landPath}
                    fill="none"
                    stroke="#A3BFD0"
                    strokeWidth="4"
                    opacity="0.5"
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                  />

                  {/* Warm Archival Parchment Landmass */}
                  <path
                    d={landPath}
                    fill="#F5EFE2"
                    stroke="#A89A7E"
                    strokeWidth="1"
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                  />

                  {/* Crisp Country Borders (50m when loaded, non-scaling stroke at ALL zoom levels!) */}
                  <path
                    d={bordersPath}
                    fill="none"
                    stroke="#CFC2A6"
                    strokeWidth="0.75"
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                  />

                  {/* Subtle Cartographic Sea Labels */}
                  {camera.zoom < 3.2 && (
                    <g
                      fill="#6D8EA2"
                      opacity="0.65"
                      fontStyle="italic"
                      fontFamily="Georgia, serif"
                      pointerEvents="none"
                    >
                      <text x="392" y="168" fontSize="9" letterSpacing="2.5" textAnchor="middle">
                        АТЛАНТИКА
                      </text>
                      <text x="728" y="275" fontSize="9" letterSpacing="2.5" textAnchor="middle">
                        ИНДИЙСКИЙ ОКЕАН
                      </text>
                    </g>
                  )}
                </svg>

                {/* Curved Golden Historical Route Arc (Screen Space) */}
                {routeArcPath && (
                  <g pointerEvents="none">
                    <path
                      d={routeArcPath}
                      fill="none"
                      stroke="#E0AB43"
                      strokeWidth="6"
                      opacity="0.28"
                      strokeLinecap="round"
                    />
                    <path
                      d={routeArcPath}
                      fill="none"
                      stroke="#B87E1B"
                      strokeWidth="2.4"
                      strokeDasharray="6 5"
                      strokeLinecap="round"
                    />
                  </g>
                )}

                {/* Subtle Leader Lines when a pin was nudged away from its true anchor */}
                {clusters.map((c) => {
                  const trueStage = mapToStage(c.anchorX, c.anchorY);
                  const offset = Math.hypot(c.sx - trueStage.sx, c.sy - trueStage.sy);
                  if (offset < 4) return null;
                  return (
                    <g key={`leader-${c.id}`} pointerEvents="none" opacity="0.55">
                      <line
                        x1={trueStage.sx}
                        y1={trueStage.sy}
                        x2={c.sx}
                        y2={c.sy}
                        stroke="#64748B"
                        strokeWidth="1"
                        strokeDasharray="2 2"
                      />
                      <circle cx={trueStage.sx} cy={trueStage.sy} r="1.8" fill="#475569" />
                    </g>
                  );
                })}

                {/* Collision-Free City & Cluster Markers */}
                {clusters.map((cluster) => {
                  if (
                    cluster.sx < -30 ||
                    cluster.sx > STAGE_W + 30 ||
                    cluster.sy < -30 ||
                    cluster.sy > STAGE_H + 30
                  ) {
                    return null;
                  }
                  const isSelected = activeCluster?.id === cluster.id;
                  const isHovered = hoveredClusterId === cluster.id;
                  const n = cluster.people.length;

                  return (
                    <g
                      key={cluster.id}
                      transform={`translate(${cluster.sx.toFixed(1)}, ${cluster.sy.toFixed(1)})`}
                      onMouseEnter={() => setHoveredClusterId(cluster.id)}
                      onMouseLeave={() =>
                        setHoveredClusterId((cur) => (cur === cluster.id ? null : cur))
                      }
                      onClick={(e) => {
                        e.stopPropagation();
                        if (dragState.current?.moved) return;
                        focusCluster(cluster, true);
                      }}
                      className="cursor-pointer"
                    >
                      {/* Active / Hover Halo */}
                      {(isSelected || isHovered) && (
                        <circle
                          r={cluster.rPx + 6}
                          fill={cluster.color}
                          opacity={isSelected ? 0.25 : 0.16}
                        />
                      )}
                      {isSelected && (
                        <circle
                          r={cluster.rPx + 3}
                          fill="none"
                          stroke={cluster.color}
                          strokeWidth="1.5"
                        />
                      )}

                      {/* Multi-city ring indicator vs Single-city pin */}
                      <circle
                        r={cluster.rPx}
                        fill={cluster.color}
                        stroke="#FFFFFF"
                        strokeWidth={isSelected ? "2.4" : "1.8"}
                        filter="url(#markerShadow)"
                      />

                      {n > 1 ? (
                        <text
                          y="0.5"
                          dominantBaseline="central"
                          textAnchor="middle"
                          fill="#FFFFFF"
                          fontSize={cluster.rPx > 13 ? "10.5" : "9.5"}
                          fontWeight="700"
                        >
                          {n}
                        </text>
                      ) : (
                        <circle r="2.2" fill="#FFFFFF" opacity="0.9" />
                      )}
                    </g>
                  );
                })}

                {/* Top-Layer Collision-Free Haloed City Labels */}
                <g pointerEvents="none">
                  {clusters.map((cluster) => {
                    const side = visibleLabels.get(cluster.id);
                    if (!side) return null;
                    const isSelected = activeCluster?.id === cluster.id;
                    const lx =
                      side === "right"
                        ? cluster.sx + cluster.rPx + 5
                        : side === "left"
                          ? cluster.sx - cluster.rPx - 5
                          : cluster.sx;
                    const ly =
                      side === "bottom"
                        ? cluster.sy + cluster.rPx + 11
                        : side === "top"
                          ? cluster.sy - cluster.rPx - 9
                          : cluster.sy + 0.5;
                    const anchor =
                      side === "right"
                        ? "start"
                        : side === "left"
                          ? "end"
                          : "middle";

                    return (
                      <text
                        key={`lbl-${cluster.id}`}
                        x={lx.toFixed(1)}
                        y={ly.toFixed(1)}
                        textAnchor={anchor}
                        dominantBaseline="central"
                        fontSize={isSelected ? "11.5" : "10.5"}
                        fontWeight={isSelected ? "700" : "600"}
                        fill="#0F1D30"
                        stroke="#F8F5EC"
                        strokeWidth="3.2"
                        paintOrder="stroke"
                      >
                        {cluster.label}
                      </text>
                    );
                  })}
                </g>

                {/* Route Step Medallions on top */}
                {routeStops.map((stop) => (
                  <g
                    key={`stop-${stop.person.id}`}
                    transform={`translate(${stop.sx.toFixed(1)}, ${(stop.sy - 14).toFixed(1)})`}
                    pointerEvents="none"
                  >
                    <circle
                      r="8.5"
                      fill="#0F1D30"
                      stroke="#E0AB43"
                      strokeWidth="1.8"
                    />
                    <text
                      y="0.5"
                      dominantBaseline="central"
                      textAnchor="middle"
                      fill="#FDE68A"
                      fontSize="9.5"
                      fontWeight="800"
                    >
                      {stop.step}
                    </text>
                  </g>
                ))}
              </svg>
            </div>

            {/* Interactive Era Filter Legend Bar */}
            <div className="fade-x no-scrollbar flex items-center gap-1.5 overflow-x-auto border-t border-[var(--color-border-warm)] bg-white px-3.5 py-2.5 sm:flex-wrap sm:overflow-visible sm:px-4 sm:py-3">
              <button
                type="button"
                onClick={() => setEra("all")}
                className={`btn-tactile min-h-[34px] shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold lg:min-h-0 ${
                  era === "all"
                    ? "bg-[var(--color-ink)] text-white"
                    : "bg-[var(--color-parchment)] text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
                }`}
              >
                Все эпохи ({items.length})
              </button>
              {eras.map((label) => {
                const hex = ERA_COLORS[label] ?? "#0f1d30";
                const active = era === label;
                const count = eraCounts[label] ?? 0;
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setEra(active ? "all" : label)}
                    className={`btn-tactile inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium lg:min-h-0 ${
                      active
                        ? "border-transparent text-white shadow-xs"
                        : "border-[var(--color-border-warm)] bg-white text-[var(--color-ink)] hover:border-[var(--color-brass)]"
                    }`}
                    style={active ? { backgroundColor: hex } : undefined}
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{
                        backgroundColor: active ? "#FFFFFF" : hex,
                      }}
                    />
                    <span>{label}</span>
                    <span
                      className={`tabular-nums text-[10px] ${
                        active ? "text-white/85" : "text-[var(--color-ink-muted)]"
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Rich Location Explorer & Portraits Drawer */}
        <div className="min-w-0 space-y-4 lg:col-span-4">
          {/* Quick Historical Hub Chips */}
          {topCities.length > 0 && (
            <div className="card-surface rounded-3xl p-4">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-brass-dark)]">
                <Sparkles className="h-3.5 w-3.5" />
                Ключевые исторические центры
              </div>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {topCities.map((site) => {
                  const isCurrent = selectedSiteKeys.includes(site.siteKey);
                  return (
                    <button
                      key={site.siteKey}
                      type="button"
                      onClick={() => focusCitySite(site)}
                      className={`btn-tactile inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium lg:min-h-0 ${
                        isCurrent
                          ? "border-[var(--color-ink)] bg-[var(--color-ink)] text-white"
                          : "border-[var(--color-border-warm)] bg-[var(--color-parchment)]/60 text-[var(--color-ink)] hover:border-[var(--color-brass)] hover:bg-white"
                      }`}
                    >
                      <span>{site.cityLabel}</span>
                      <span
                        className={`tabular-nums rounded-full px-1.5 text-[10px] font-bold ${
                          isCurrent
                            ? "bg-white/20 text-white"
                            : "bg-white text-[var(--color-brass-dark)]"
                        }`}
                      >
                        {site.people.length}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Active Cluster / City Dossiers */}
          <div className="card-surface flex flex-col rounded-3xl p-5">
            {activeCluster ? (
              <>
                <div className="flex items-start justify-between gap-3 border-b border-[var(--color-border-warm)]/70 pb-3.5">
                  <div className="min-w-0">
                    <div className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-brass-dark)]">
                      <MapPin className="h-3.5 w-3.5" />
                      {activeCluster.cities.length === 1
                        ? "Город рождения"
                        : `Региональный кластер (${activeCluster.cities.length} гор.)`}
                    </div>
                    <h2 className="mt-0.5 truncate font-display text-xl font-bold text-[var(--color-ink)]">
                      {activeCluster.cities.length === 1
                        ? activeCluster.cities[0]
                        : activeCluster.cities.slice(0, 2).join(", ") +
                          (activeCluster.cities.length > 2
                            ? ` +${activeCluster.cities.length - 2}`
                            : "")}
                    </h2>
                    <div className="tabular-nums mt-0.5 text-xs text-[var(--color-ink-muted)]">
                      {activeCluster.people.length}{" "}
                      {activeCluster.people.length === 1
                        ? "подтверждённое досье"
                        : activeCluster.people.length < 5
                          ? "подтверждённых досье"
                          : "подтверждённых досье"}
                    </div>
                  </div>

                  {camera.zoom < 6 && (
                    <button
                      type="button"
                      onClick={() => {
                        setActivePreset("custom");
                        setCamera(
                          clampCamera({
                            cx: activeCluster.anchorX,
                            cy: activeCluster.anchorY,
                            zoom: Math.min(9.5, Math.max(camera.zoom * 2.2, 4.8)),
                          })
                        );
                      }}
                      className="btn-tactile inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-full border border-[var(--color-border-warm)] bg-[var(--color-parchment)] px-3 py-1.5 text-xs lg:min-h-0 font-semibold text-[var(--color-ink)] hover:border-[var(--color-brass)] hover:bg-white"
                      title="Приблизить на карте"
                    >
                      <ZoomIn className="h-3.5 w-3.5 text-[var(--color-brass-dark)]" />
                      Вблизи
                    </button>
                  )}
                </div>

                {/* People Cards with Portrait Thumbnails */}
                <div className="scroll-thin mt-3.5 max-h-[60vh] space-y-2.5 overflow-y-auto overscroll-contain pr-1 lg:max-h-[370px]">
                  {activeCluster.people.slice(0, peopleLimit).map((person) => {
                    const eraColor = ERA_COLORS[person.era] ?? "#0f1d30";
                    return (
                      <Link
                        key={person.id}
                        href={`/personalities/${person.id}`}
                        prefetch={false}
                        className="group flex items-start gap-3 rounded-2xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/45 p-3 transition-colors hover:border-[var(--color-brass)] hover:bg-white"
                      >
                        {person.visual ? (
                          <img
                            src={person.visual.thumbSrc}
                            alt={person.fullName}
                            loading="lazy"
                            className="h-12 w-12 shrink-0 rounded-xl object-cover object-top ring-1 ring-[var(--color-ink)]/10"
                          />
                        ) : (
                          <div
                            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl font-display text-sm font-bold text-white"
                            style={{ backgroundColor: eraColor }}
                          >
                            {person.fullName.slice(0, 2).toUpperCase()}
                          </div>
                        )}

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1 text-[11px] text-[var(--color-ink-muted)]">
                            <span className="truncate font-medium" style={{ color: eraColor }}>
                              {cleanCityLabel(person.birthPlace)} · {person.era}
                            </span>
                            <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[var(--color-brass-dark)] opacity-70 transition-opacity group-hover:opacity-100" />
                          </div>
                          <div className="mt-0.5 truncate font-display text-sm font-bold text-[var(--color-ink)] group-hover:text-[var(--color-brass-dark)]">
                            {person.fullName}
                          </div>
                          <div className="tabular-nums truncate text-[11px] text-[var(--color-ink-muted)]">
                            {person.lifespan} · {person.profession}
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                  {activeCluster.people.length > peopleLimit && (
                    <button
                      type="button"
                      onClick={() => setPeopleLimit((n) => n + PEOPLE_PAGE)}
                      className="btn-tactile flex min-h-11 w-full items-center justify-center rounded-2xl border border-dashed border-[var(--color-border-warm)] bg-white px-3 text-xs font-semibold text-[var(--color-ink)] hover:border-[var(--color-brass)]"
                    >
                      Показать ещё {Math.min(PEOPLE_PAGE, activeCluster.people.length - peopleLimit)} из{" "}
                      {activeCluster.people.length - peopleLimit}
                    </button>
                  )}
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center justify-center py-12 text-center text-sm text-[var(--color-ink-muted)]">
                <Compass className="h-8 w-8 text-[var(--color-brass)]" />
                <p className="mt-2 font-medium text-[var(--color-ink)]">
                  По выбранным фильтрам локаций не найдено
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setEra("all");
                    setCategory("all");
                    setSearchQuery("");
                  }}
                  className="btn-tactile mt-3 rounded-full bg-[var(--color-ink)] px-4 py-1.5 text-xs font-semibold text-white"
                >
                  Сбросить фильтры
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
