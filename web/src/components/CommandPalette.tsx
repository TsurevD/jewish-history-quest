"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Compass,
  Disc3,
  Gamepad2,
  Map as MapIcon,
  Search,
  Sparkles,
  Trophy,
  Users,
  X,
} from "lucide-react";

interface SearchPersonItem {
  id: string;
  fullName: string;
  profession: string;
  era: string;
  lifespan: string;
  primaryCategory: string;
  cardRarity: string;
  thumbSrc: string | null;
}

const QUICK_ACTIONS = ([
  {
    id: "act-play-classic",
    label: "Быстрая игра: Классическая викторина",
    sub: "10 случайных загадок с мгновенным разбором",
    href: "/play?mode=classic",
    icon: Gamepad2,
  },
  {
    id: "act-play-detective",
    label: "Исторический детектив",
    sub: "Расследование по 3 ступенчатым уликам",
    href: "/play?mode=detective",
    icon: Compass,
  },
  {
    id: "act-play-quests",
    label: "20 сюжетных исторических квизов",
    sub: "Мини-истории с источниками K1–K5",
    href: "/play?mode=pilot_quest",
    icon: Sparkles,
  },
  {
    id: "act-wheel",
    label: "Поле чудес",
    sub: "Крутите барабан и угадывайте фамилии по буквам",
    href: "/wheel",
    icon: Disc3,
  },
  {
    id: "act-map",
    label: "Открыть интерактивную карту мира",
    sub: "Маршруты и города по 6 историческим эпохам",
    href: "/map",
    icon: MapIcon,
  },
  {
    id: "act-rubrics",
    label: "Открыть 6 спецрубрик и «Правда или миф»",
    sub: "Кухня, современный иврит, кино, календарь, изобретения",
    href: "/rubrics",
    icon: Trophy,
  },
  {
    id: "act-catalog",
    label: "Весь каталог исторических личностей",
    sub: "Поиск и фильтры по эпохам и категориям",
    href: "/personalities",
    icon: Users,
  },
] as const).filter((action) => process.env.NEXT_PUBLIC_STATIC_DEMO !== "1" || action.id !== "act-play-quests");

export function CommandPalette({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [people, setPeople] = useState<SearchPersonItem[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActiveIndex(0);
    setTimeout(() => inputRef.current?.focus(), 10);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const ctrl = new AbortController();
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`, {
          signal: ctrl.signal,
        });
        if (res.ok) {
          const data = await res.json();
          setPeople(data.items ?? []);
          setActiveIndex(0);
        }
      } catch {
        // aborted
      } finally {
        setLoading(false);
      }
    }, 80);

    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [open, query]);

  const filteredActions = query.trim()
    ? QUICK_ACTIONS.filter((a) =>
        `${a.label} ${a.sub}`.toLowerCase().includes(query.trim().toLowerCase())
      )
    : QUICK_ACTIONS.slice(0, 4);

  const combinedResults = [
    ...filteredActions.map((a) => ({ type: "action" as const, item: a, href: a.href })),
    ...people.map((p) => ({
      type: "person" as const,
      item: p,
      href: `/personalities/${p.id}`,
    })),
  ];

  const navigateTo = (href: string) => {
    onClose();
    router.push(href);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) =>
        combinedResults.length > 0 ? (prev + 1) % combinedResults.length : 0
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) =>
        combinedResults.length > 0
          ? (prev - 1 + combinedResults.length) % combinedResults.length
          : 0
      );
    } else if (e.key === "Enter" && combinedResults[activeIndex]) {
      e.preventDefault();
      navigateTo(combinedResults[activeIndex].href);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/50 px-4 pt-[10vh] backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Быстрый поиск по платформе"
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-2xl border border-[var(--color-border-warm)] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        {/* Search Input Header */}
        <div className="flex items-center gap-3 border-b border-[var(--color-border-warm)] px-4 py-3.5">
          <Search className="h-5 w-5 shrink-0 text-[var(--color-brass-dark)]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Найти историческую личность, эпоху, город или игровой режим..."
            className="flex-1 bg-transparent text-sm text-[var(--color-ink)] placeholder:text-[var(--color-ink-muted)] focus:outline-none sm:text-base"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="rounded-lg p-1 text-[var(--color-ink-muted)] hover:bg-[var(--color-parchment)] hover:text-[var(--color-ink)]"
              aria-label="Очистить запрос"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[var(--color-border-warm)] bg-[var(--color-parchment)] px-2 py-1 font-mono text-[11px] font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
          >
            ESC
          </button>
        </div>

        {/* Results List */}
        <div className="max-h-[62vh] overflow-y-auto p-2">
          {filteredActions.length > 0 && (
            <div className="mb-2">
              <div className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
                Быстрые действия
              </div>
              {filteredActions.map((act, idx) => {
                const Icon = act.icon;
                const active = activeIndex === idx;
                return (
                  <button
                    key={act.id}
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => navigateTo(act.href)}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                      active
                        ? "bg-[var(--color-brass-soft)] text-[var(--color-ink)]"
                        : "text-[var(--color-ink)] hover:bg-[var(--color-parchment)]/60"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                          active
                            ? "bg-[var(--color-ink)] text-amber-200"
                            : "bg-[var(--color-parchment)] text-[var(--color-ink)]"
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <div>
                        <div className="text-sm font-semibold">{act.label}</div>
                        <div className="text-xs text-[var(--color-ink-muted)]">
                          {act.sub}
                        </div>
                      </div>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-[var(--color-brass-dark)]" />
                  </button>
                );
              })}
            </div>
          )}

          <div>
            <div className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
              {query.trim()
                ? `Исторические личности (${people.length})`
                : "Избранные досье с архивными портретами"}
            </div>
            {people.length === 0 && !loading ? (
              <div className="px-3 py-8 text-center text-sm text-[var(--color-ink-muted)]">
                Ничего не найдено по запросу «{query}».
              </div>
            ) : (
              people.map((p, i) => {
                const globalIdx = filteredActions.length + i;
                const active = activeIndex === globalIdx;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onMouseEnter={() => setActiveIndex(globalIdx)}
                    onClick={() => navigateTo(`/personalities/${p.id}`)}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors ${
                      active
                        ? "bg-[var(--color-brass-soft)]"
                        : "hover:bg-[var(--color-parchment)]/60"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {p.thumbSrc ? (
                        <img
                          src={p.thumbSrc}
                          alt=""
                          className="h-9 w-9 shrink-0 rounded-lg object-cover object-top border border-[var(--color-border-warm)]"
                        />
                      ) : (
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--color-parchment)] font-display text-xs font-bold text-[var(--color-brass-dark)]">
                          {p.fullName.slice(0, 2).toUpperCase()}
                        </span>
                      )}
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-[var(--color-ink)]">
                          {p.fullName}
                        </div>
                        <div className="truncate text-xs text-[var(--color-ink-muted)]">
                          {p.era} · {p.lifespan} · {p.profession}
                        </div>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-md bg-[var(--color-parchment)] px-2 py-0.5 font-mono text-[11px] text-[var(--color-ink-muted)]">
                      {p.id}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Keyboard Footer Hints */}
        <div className="hidden items-center justify-between border-t border-[var(--color-border-warm)] bg-[var(--color-parchment)]/60 px-4 py-2 text-[11px] text-[var(--color-ink-muted)] sm:flex">
          <div className="flex items-center gap-3">
            <span>
              <kbd className="rounded border border-[var(--color-border-warm)] bg-white px-1.5 py-0.5 font-mono">
                ↑↓
              </kbd>{" "}
              навигация
            </span>
            <span>
              <kbd className="rounded border border-[var(--color-border-warm)] bg-white px-1.5 py-0.5 font-mono">
                ↵
              </kbd>{" "}
              открыть
            </span>
          </div>
          <span>Верифицированный архив JCWC</span>
        </div>
      </div>
    </div>
  );
}
