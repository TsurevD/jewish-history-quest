"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  BarChart3,
  BookOpen,
  Calendar,
  Camera,
  Clapperboard,
  Compass,
  Disc3,
  FileSearch,
  Gamepad2,
  Grid3X3,
  HelpCircle,
  Home,
  Images,
  Languages,
  LayoutGrid,
  Lightbulb,
  Map as MapIcon,
  Menu,
  Music,
  Newspaper,
  Puzzle,
  Scale,
  Search,
  ShieldCheck,
  Sparkles,
  Trophy,
  User,
  Users,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { CommandPalette } from "@/components/CommandPalette";
import { SoundToggleButton } from "@/components/SoundToggleButton";

type NavItem = { href: string; label: string; icon: LucideIcon; hint?: string };

const PRIMARY_NAV: NavItem[] = [
  { href: "/play", label: "Играть", icon: Gamepad2 },
  { href: "/rubrics", label: "Темы", icon: LayoutGrid },
  { href: "/photo-quiz", label: "Фото-квиз", icon: Camera },
  { href: "/personalities", label: "Личности", icon: Users },
  { href: "/quiz-night", label: "Квиз-найт", icon: Trophy },
];

/** Compact site map shown in the menu sheet (phones / tablets / small laptops). */
const MENU_GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: "Играть",
    items: [
      { href: "/play", label: "Играть", icon: Gamepad2, hint: "Классический квиз и другие игры" },
      { href: "/photo-quiz", label: "Фото-квиз", icon: Camera, hint: "Вопросы по архивным фото" },
      { href: "/crossword", label: "Кроссворд", icon: Grid3X3, hint: "Вписать слова по вопросам" },
      { href: "/wheel", label: "Поле чудес", icon: Disc3, hint: "Угадать слово по буквам" },
      { href: "/quiz-night", label: "Квиз-найт", icon: Trophy, hint: "Командный вечер на общем экране" },
    ],
  },
  {
    title: "Разделы",
    items: [
      { href: "/rubrics", label: "Все рубрики и игры", icon: LayoutGrid, hint: "Кроссворды, фото, музыка, темы" },
      { href: "/personalities", label: "Личности", icon: Users, hint: "Короткие биографии" },
      { href: "/map", label: "Карта мира", icon: MapIcon, hint: "Города и маршруты" },
      { href: "/collection", label: "Коллекция карт", icon: Sparkles, hint: "Редкие карточки" },
      { href: "/explore", label: "Эпохи и темы", icon: Compass, hint: "6 исторических эпох" },
    ],
  },
  {
    title: "Аккаунт",
    items: [
      { href: "/daily-quest", label: "Мой дневной квиз", icon: Calendar, hint: "Задания на сегодня" },
      { href: "/profile", label: "Кабинет", icon: User, hint: "Вход, баллы и ранг" },
      { href: "/leaderboard", label: "Рейтинг", icon: BarChart3, hint: "Кто набрал больше баллов" },
      { href: "/help", label: "Помощь", icon: HelpCircle, hint: "Как играть и нужна ли регистрация" },
      { href: "/pro", label: "Pro", icon: Sparkles, hint: "Подписка и Квиз-найт" },
    ],
  },
];

/** Thumb-zone tab bar for phones and tablets (< lg). The last tab opens the menu sheet. */
const MOBILE_TABS: (NavItem & { highlight?: boolean })[] = [
  { href: "/", label: "Главная", icon: Home },
  { href: "/personalities", label: "Личности", icon: Users },
  { href: "/play", label: "Играть", icon: Gamepad2, highlight: true },
  { href: "/profile", label: "Кабинет", icon: User },
];

export function Navbar() {
  const pathname = usePathname() || "/";
  const [open, setOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    if (process.env.NEXT_PUBLIC_STATIC_DEMO === "1") return;
    let cancelled = false;
    fetch("/api/auth/me")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        const role = data?.user?.role;
        setIsAdmin(role === "admin" || role === "super_admin");
      })
      .catch(() => {
        if (!cancelled) setIsAdmin(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  // Sections that are only reachable from the menu sheet on phones: highlight the
  // "Меню" tab there so the user always sees where they are.
  const inMenuOnlySection = !MOBILE_TABS.some((t) => isActive(t.href));

  // Live Quiz Night rooms (team phone, host console, projector) are focused game
  // clients: the bottom tab bar would cover answer/host controls and a stray tap
  // would leave the game. The header menu stays available.
  const immersive = /^\/quiz-night\/(play|host|screen)(\/|$)/.test(pathname);

  // Global Cmd+K / Ctrl+K shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Close menu sheet on route change
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  // While the sheet is open: lock page scroll (iOS-safe) and close on Escape.
  useEffect(() => {
    if (!open) return;
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const projector = /^\/quiz-night\/screen(\/|$)/.test(pathname);

  if (projector) return null;

  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-[var(--color-ink)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Перейти к основному содержанию
      </a>

      <header className="sticky top-0 z-40 border-b border-[var(--color-border-warm)]/80 bg-[var(--color-parchment)]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:gap-3 sm:px-6">
          {/* Brand Logo */}
          <Link href="/" className="group flex min-w-0 items-center gap-2 sm:gap-2.5" aria-label="Jewish History Quiz — на главную">
            <span className="btn-tactile flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--color-ink)] text-[var(--color-brass-soft)] shadow-sm group-hover:bg-[var(--color-brass-dark)]">
              <BookOpen className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0 leading-tight">
              <div className="truncate font-display text-[15px] font-bold tracking-tight text-[var(--color-ink)] sm:text-base">
                Jewish History Quiz
              </div>
              <div className="hidden whitespace-nowrap text-xs font-medium text-[var(--color-ink-muted)] sm:block xl:hidden">
                Квиз по еврейской истории
              </div>
            </div>
          </Link>

          {/* Desktop Navigation Pill Strip.
              The header row is capped at max-w-7xl (1232px content) at every
              desktop width, so labels stay text-xs at 2xl too — with 7 items,
              larger 2xl sizing pushed the right-hand actions off-screen. */}
          <nav
            className="hidden items-center gap-0.5 rounded-full border border-[var(--color-border-warm)] bg-white/90 p-1 shadow-2xs xl:flex"
            aria-label="Основная навигация"
          >
            {PRIMARY_NAV.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`btn-tactile whitespace-nowrap rounded-full px-2.5 py-1.5 text-xs font-medium ${
                    active
                      ? "bg-[var(--color-ink)] text-white shadow-2xs"
                      : "text-[var(--color-ink-muted)] hover:bg-[var(--color-parchment)] hover:text-[var(--color-ink)]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Right Actions */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="btn-tactile inline-flex h-10 w-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--color-border-warm)] bg-white text-xs font-medium text-[var(--color-ink-muted)] shadow-2xs hover:border-[var(--color-brass)] hover:text-[var(--color-ink)] sm:h-9 sm:w-auto sm:px-3"
              aria-label="Быстрый поиск (Ctrl+K)"
            >
              <Search className="h-4 w-4 text-[var(--color-brass-dark)] sm:h-3.5 sm:w-3.5" />
              <span className="hidden sm:inline">Поиск</span>
              <kbd className="hidden rounded border border-[var(--color-border-warm)] bg-[var(--color-parchment)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--color-ink-muted)] lg:inline">
                ⌘K
              </kbd>
            </button>

            <Link
              href="/play"
              className={`btn-tactile hidden items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 text-xs font-semibold shadow-sm sm:inline-flex ${
                isActive("/play")
                  ? "bg-[var(--color-brass-dark)] text-white ring-2 ring-[var(--color-brass)]/30"
                  : "bg-[var(--color-brass)] text-white hover:bg-[var(--color-brass-dark)]"
              }`}
            >
              <Gamepad2 className="h-3.5 w-3.5" />
              Играть
            </Link>

            <div className="hidden sm:block">
              <SoundToggleButton compact />
            </div>

            <Link
              href="/profile"
              className={`btn-tactile hidden h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 text-xs font-semibold lg:inline-flex ${
                isActive("/profile")
                  ? "border-[var(--color-ink)] bg-[var(--color-ink)] text-white"
                  : "border-[var(--color-border-warm)] bg-white text-[var(--color-ink)] hover:border-[var(--color-brass)]"
              }`}
              title="Кабинет игрока"
              aria-label="Кабинет игрока"
            >
              <User className="h-3.5 w-3.5" />
            </Link>

            <Link
              href="/pro"
              className="btn-tactile hidden min-h-11 items-center rounded-full border border-[var(--color-border-warm)] bg-[var(--color-brass-soft)] px-3 text-sm font-semibold text-[var(--color-brass-dark)] lg:inline-flex"
            >
              Pro · 35 ₪
            </Link>

            {isAdmin ? (
            <Link
              href="/admin"
              className={`btn-tactile hidden h-11 w-11 items-center justify-center rounded-full border lg:inline-flex ${
                isActive("/admin")
                  ? "border-[var(--color-brass-dark)] bg-[var(--color-brass)] text-white"
                  : "border-[var(--color-border-warm)] bg-white text-[var(--color-ink-muted)] hover:border-[var(--color-brass)] hover:text-[var(--color-ink)]"
              }`}
              title="Админ-панель и модерация"
              aria-label="Админ-панель"
            >
              <ShieldCheck className="h-4 w-4" />
            </Link>
            ) : null}

            {/* Menu trigger: always available below xl (on phones the bottom bar has one too). */}
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              className="btn-tactile inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--color-border-warm)] bg-white text-[var(--color-ink)] sm:h-9 sm:w-9 xl:hidden"
              aria-label={open ? "Закрыть меню" : "Открыть меню"}
              aria-expanded={open}
              aria-controls="site-menu"
            >
              {open ? <X className="h-5 w-5 sm:h-4.5 sm:w-4.5" /> : <Menu className="h-5 w-5 sm:h-4.5 sm:w-4.5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Menu sheet. Rendered OUTSIDE the header: the header's backdrop-filter makes
          it the containing block for fixed children, which used to shrink the
          backdrop to the header's own box. Bottom sheet on phones, dropdown panel
          from lg. */}
      {open && (
        <div className="fixed inset-0 z-50 xl:hidden" role="dialog" aria-modal="true" aria-label="Меню сайта">
          <button
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            className="absolute inset-0 h-full w-full cursor-default bg-slate-950/45 backdrop-blur-[2px]"
            onClick={() => setOpen(false)}
          />
          <div
            id="site-menu"
            className="sheet-enter absolute inset-x-0 bottom-0 flex max-h-[88dvh] flex-col rounded-t-3xl border-t border-[var(--color-border-warm)] bg-white shadow-2xl lg:bottom-auto lg:left-auto lg:right-4 lg:top-[4.5rem] lg:max-h-[calc(100dvh-6rem)] lg:w-[440px] lg:rounded-3xl lg:border"
          >
            <div className="flex items-center justify-between gap-3 border-b border-[var(--color-border-warm)]/60 px-4 pb-3 pt-2 lg:pt-3">
              <span aria-hidden="true" className="absolute left-1/2 top-2 h-1 w-10 -translate-x-1/2 rounded-full bg-[var(--color-border-warm)] lg:hidden" />
              <span className="pt-3 font-display text-lg font-bold text-[var(--color-ink)] lg:pt-0">Разделы</span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="btn-tactile mt-2 inline-flex h-10 w-10 items-center justify-center rounded-full bg-[var(--color-parchment)] text-[var(--color-ink)] lg:mt-0"
                aria-label="Закрыть меню"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="overflow-y-auto overscroll-contain px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setSearchOpen(true);
                }}
                className="btn-tactile flex min-h-12 w-full items-center gap-2.5 rounded-2xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/60 px-4 text-left text-sm text-[var(--color-ink-muted)]"
              >
                <Search className="h-4 w-4 text-[var(--color-brass-dark)]" />
                Найти личность, режим или город…
              </button>

              {MENU_GROUPS.map((group) => (
                group.title === "Аккаунт" && isAdmin
                  ? { ...group, items: [...group.items, { href: "/admin", label: "Админ-панель", icon: ShieldCheck, hint: "Только для администратора" }] }
                  : group
              )).map((group) => (
                <section key={group.title} className="mt-4">
                  <h2 className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--color-brass-dark)]">
                    {group.title}
                  </h2>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active = isActive(item.href);
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          onClick={() => setOpen(false)}
                          aria-current={active ? "page" : undefined}
                          className={`btn-tactile flex min-h-[56px] items-center gap-2.5 rounded-2xl px-3 py-2.5 ${
                            active
                              ? "bg-[var(--color-ink)] text-white shadow-xs"
                              : "bg-[var(--color-parchment)]/80 text-[var(--color-ink)] hover:bg-[var(--color-parchment-deep)]"
                          }`}
                        >
                          <span
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                              active ? "bg-white/15 text-[var(--color-brass-soft)]" : "bg-white text-[var(--color-brass-dark)]"
                            }`}
                          >
                            <Icon className="h-4.5 w-4.5" />
                          </span>
                          <span className="min-w-0 leading-snug">
                            <span className="block text-sm font-semibold">{item.label}</span>
                            {item.hint && (
                              <span className={`block text-[11px] ${active ? "text-white/75" : "text-[var(--color-ink-muted)]"}`}>
                                {item.hint}
                              </span>
                            )}
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                </section>
              ))}

              <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-[var(--color-border-warm)]/70 px-4 py-2.5">
                <span className="text-sm font-medium text-[var(--color-ink-muted)]">Звуковые эффекты</span>
                <SoundToggleButton />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mobile / tablet bottom tab bar (thumb zone). */}
      {!immersive && (
      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--color-border-warm)]/90 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
        aria-label="Мобильная навигация"
      >
        <div className="mx-auto grid h-16 max-w-lg grid-cols-5 items-stretch px-1">
          {MOBILE_TABS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            if (item.highlight) {
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className="btn-tactile flex flex-col items-center justify-center"
                >
                  <span
                    className={`flex h-10 w-12 items-center justify-center rounded-2xl bg-[var(--color-brass)] text-white shadow-[0_6px_16px_-6px_rgba(192,138,43,0.8)] ${
                      active ? "ring-2 ring-[var(--color-brass)]/35 ring-offset-2 ring-offset-white" : ""
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="mt-0.5 text-[11px] font-semibold text-[var(--color-brass-dark)]">{item.label}</span>
                </Link>
              );
            }
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`btn-tactile flex flex-col items-center justify-center gap-0.5 text-[11px] ${
                  active ? "font-semibold text-[var(--color-ink)]" : "font-medium text-[var(--color-ink-muted)]"
                }`}
              >
                <span
                  className={`flex h-8 w-12 items-center justify-center rounded-full ${
                    active ? "bg-[var(--color-brass-soft)] text-[var(--color-brass-dark)]" : ""
                  }`}
                >
                  <Icon className="h-5 w-5" />
                </span>
                <span>{item.label}</span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-controls="site-menu"
            className={`btn-tactile flex flex-col items-center justify-center gap-0.5 text-[11px] ${
              open || inMenuOnlySection ? "font-semibold text-[var(--color-ink)]" : "font-medium text-[var(--color-ink-muted)]"
            }`}
          >
            <span
              className={`relative flex h-8 w-12 items-center justify-center rounded-full ${
                open || inMenuOnlySection ? "bg-[var(--color-brass-soft)] text-[var(--color-brass-dark)]" : ""
              }`}
            >
              {open ? <X className="h-5 w-5" /> : <LayoutGrid className="h-5 w-5" />}
            </span>
            <span>Меню</span>
          </button>
        </div>
      </nav>
      )}

      <CommandPalette open={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
}
