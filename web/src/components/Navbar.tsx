"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  BookOpen,
  Compass,
  Disc3,
  Gamepad2,
  Home,
  Map as MapIcon,
  Menu,
  Search,
  ShieldCheck,
  Sparkles,
  Trophy,
  User,
  Users,
  X,
} from "lucide-react";
import { CommandPalette } from "@/components/CommandPalette";
import { SoundToggleButton } from "@/components/SoundToggleButton";

const PRIMARY_NAV = [
  { href: "/", label: "Главная", icon: Home },
  { href: "/explore", label: "Исследовать", icon: Compass },
  { href: "/personalities", label: "Личности", icon: Users },
  { href: "/map", label: "Карта", icon: MapIcon },
  { href: "/collection", label: "Коллекция", icon: Sparkles },
  { href: "/wheel", label: "Поле чудес", icon: Disc3 },
  { href: "/quiz-night", label: "Quiz Night", icon: Trophy },
];

const MOBILE_BOTTOM_NAV = [
  { href: "/", label: "Главная", icon: Home },
  { href: "/personalities", label: "Личности", icon: Users },
  { href: "/play", label: "Играть", icon: Gamepad2, highlight: true },
  { href: "/map", label: "Карта", icon: MapIcon },
  { href: "/quiz-night", label: "Quiz Night", icon: Trophy },
];

export function Navbar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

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

  // Close mobile drawer on route change
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-[var(--color-ink)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Перейти к основному содержанию
      </a>

      <header className="sticky top-0 z-40 border-b border-[var(--color-border-warm)]/80 bg-[var(--color-parchment)]/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          {/* Brand Logo */}
          <Link href="/" className="flex shrink-0 items-center gap-2.5 group">
            <span className="btn-tactile flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--color-ink)] text-[var(--color-brass-soft)] shadow-sm group-hover:bg-[var(--color-brass-dark)]">
              <BookOpen className="h-4.5 w-4.5" />
            </span>
            <div className="leading-tight">
              <div className="whitespace-nowrap font-display text-base font-bold tracking-tight text-[var(--color-ink)]">
                Jewish History Quest
              </div>
              <div className="hidden whitespace-nowrap text-[10px] font-semibold uppercase tracking-widest text-[var(--color-ink-muted)] sm:block xl:hidden">
                Архив JCWC · Интерактивные квесты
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
                  className={`btn-tactile whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium ${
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

          {/* Right Actions: Instant Search + Prominent Play CTA + Profile + Admin */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="btn-tactile inline-flex h-11 w-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--color-border-warm)] bg-white text-xs font-medium text-[var(--color-ink-muted)] shadow-2xs hover:border-[var(--color-brass)] hover:text-[var(--color-ink)] sm:h-9 sm:w-auto sm:px-3"
              aria-label="Быстрый поиск (Ctrl+K)"
            >
              <Search className="h-4 w-4 text-[var(--color-brass-dark)] sm:h-3.5 sm:w-3.5" />
              <span className="hidden sm:inline">Поиск</span>
              <kbd className="hidden rounded border border-[var(--color-border-warm)] bg-[var(--color-parchment)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--color-ink-muted)] md:inline">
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
              title="Профиль игрока"
              aria-label="Профиль игрока"
            >
              <User className="h-3.5 w-3.5" />
            </Link>

            <Link
              href="/admin"
              className={`btn-tactile hidden h-9 w-9 items-center justify-center rounded-full border lg:inline-flex ${
                isActive("/admin")
                  ? "border-[var(--color-brass-dark)] bg-[var(--color-brass)] text-white"
                  : "border-[var(--color-border-warm)] bg-white text-[var(--color-ink-muted)] hover:border-[var(--color-brass)] hover:text-[var(--color-ink)]"
              }`}
              title="Админ-панель и модерация"
              aria-label="Админ-панель"
            >
              <ShieldCheck className="h-4 w-4" />
            </Link>

            {/* Mobile / Tablet Menu Drawer Trigger */}
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              className="btn-tactile inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--color-border-warm)] bg-white text-[var(--color-ink)] sm:h-9 sm:w-9 xl:hidden"
              aria-label={open ? "Закрыть меню" : "Открыть меню"}
              aria-expanded={open}
            >
              {open ? <X className="h-5 w-5 sm:h-4.5 sm:w-4.5" /> : <Menu className="h-5 w-5 sm:h-4.5 sm:w-4.5" />}
            </button>
          </div>
        </div>

        {/* Mobile / Tablet Slide-Down Sheet with Backdrop */}
        {open && (
          <>
            <div
              className="fixed inset-x-0 top-16 bottom-0 z-30 bg-slate-950/25 backdrop-blur-[1px] xl:hidden"
              onClick={() => setOpen(false)}
              aria-hidden="true"
            />
            <div className="animate-enter relative z-40 border-t border-[var(--color-border-warm)] bg-white px-4 py-4 shadow-xl xl:hidden">
              <div className="mx-auto grid max-w-2xl grid-cols-2 gap-2 sm:grid-cols-3">
                {[
                  { href: "/", label: "Главная", icon: Home },
                  { href: "/play", label: "Играть", icon: Gamepad2 },
                  { href: "/wheel", label: "Поле чудес", icon: Disc3 },
                  { href: "/explore", label: "Исследовать", icon: Compass },
                  { href: "/personalities", label: "Личности", icon: Users },
                  { href: "/map", label: "Карта мира", icon: MapIcon },
                  { href: "/collection", label: "Коллекция", icon: Sparkles },
                  { href: "/quiz-night", label: "Quiz Night", icon: Trophy },
                  { href: "/profile", label: "Профиль и рейтинг", icon: User },
                  { href: "/admin", label: "Админ-панель", icon: ShieldCheck },
                ].map((item) => {
                  const Icon = item.icon;
                  const active = isActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setOpen(false)}
                      className={`btn-tactile flex min-h-[44px] items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium ${
                        active
                          ? "bg-[var(--color-ink)] text-white shadow-xs"
                          : "bg-[var(--color-parchment)]/80 text-[var(--color-ink)] hover:bg-[var(--color-parchment-deep)]"
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
              <div className="mx-auto mt-3 flex max-w-2xl items-center justify-between border-t border-[var(--color-border-warm)]/60 pt-3 sm:hidden">
                <span className="text-xs font-medium text-[var(--color-ink-muted)]">Звуковые эффекты игры</span>
                <SoundToggleButton />
              </div>
            </div>
          </>
        )}
      </header>

      {/* Mobile Floating Bottom Tab Bar (Fitts's Law thumb-zone ergonomics) */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--color-border-warm)]/90 bg-white/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
        aria-label="Мобильная навигация"
      >
        <div className="mx-auto grid max-w-md grid-cols-5 items-center py-1.5">
          {MOBILE_BOTTOM_NAV.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            if (item.highlight) {
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="btn-tactile flex flex-col items-center justify-center"
                >
                  <span
                    className={`flex h-9 w-12 items-center justify-center rounded-2xl bg-[var(--color-brass)] text-white shadow-[0_6px_16px_-6px_rgba(192,138,43,0.8)] ${
                      active ? "ring-2 ring-[var(--color-brass)]/35 ring-offset-2 ring-offset-white" : ""
                    }`}
                  >
                    <Icon className="h-4.5 w-4.5" />
                  </span>
                  <span className="mt-0.5 text-[10px] font-semibold text-[var(--color-brass-dark)]">
                    {item.label}
                  </span>
                </Link>
              );
            }

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`btn-tactile flex flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-[10px] font-medium ${
                  active
                    ? "font-semibold text-[var(--color-ink)]"
                    : "text-[var(--color-ink-muted)]"
                }`}
              >
                <span
                  className={`flex h-7 w-10 items-center justify-center rounded-full ${
                    active ? "bg-[var(--color-brass-soft)] text-[var(--color-brass-dark)]" : ""
                  }`}
                >
                  <Icon className="h-4.5 w-4.5" />
                </span>
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      <CommandPalette open={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
}
