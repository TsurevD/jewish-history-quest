"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  Compass,
  Gamepad2,
  Home,
  Map as MapIcon,
  Menu,
  ShieldCheck,
  Sparkles,
  Trophy,
  User,
  Users,
  X,
  BookOpen,
} from "lucide-react";

const PRIMARY_NAV = [
  { href: "/", label: "Главная", icon: Home },
  { href: "/play", label: "Играть", icon: Gamepad2 },
  { href: "/explore", label: "Исследовать", icon: Compass },
  { href: "/personalities", label: "Личности", icon: Users },
  { href: "/map", label: "Карта", icon: MapIcon },
  { href: "/collection", label: "Коллекция", icon: Sparkles },
  { href: "/quiz-night", label: "Quiz Night", icon: Trophy },
];

const MOBILE_BOTTOM_NAV = [
  { href: "/", label: "Главная", icon: Home },
  { href: "/play", label: "Играть", icon: Gamepad2 },
  { href: "/personalities", label: "Личности", icon: Users },
  { href: "/map", label: "Карта", icon: MapIcon },
  { href: "/quiz-night", label: "Quiz Night", icon: Trophy },
];

export function Navbar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-[var(--color-border-warm)] bg-[var(--color-parchment)]/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5 group">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--color-ink)] text-[var(--color-brass-soft)] shadow-sm transition group-hover:bg-[var(--color-brass-dark)]">
              <BookOpen className="h-5 w-5" />
            </span>
            <div className="leading-tight">
              <div className="font-display text-base font-bold tracking-tight text-[var(--color-ink)]">
                Jewish History Quest
              </div>
              <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--color-ink-muted)]">
                Верифицированный архив · Игры
              </div>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden items-center gap-1 lg:flex" aria-label="Основная навигация">
            {PRIMARY_NAV.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`rounded-lg px-3 py-2 text-sm font-medium transition ${
                    active
                      ? "bg-[var(--color-ink)] text-white"
                      : "text-[var(--color-ink-muted)] hover:bg-[var(--color-parchment-deep)] hover:text-[var(--color-ink)]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Utility Actions */}
          <div className="hidden items-center gap-2 lg:flex">
            <Link
              href="/profile"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition ${
                isActive("/profile")
                  ? "border-[var(--color-ink)] bg-[var(--color-ink)] text-white"
                  : "border-[var(--color-border-warm)] bg-white text-[var(--color-ink)] hover:border-[var(--color-brass)]"
              }`}
            >
              <User className="h-4 w-4" />
              Профиль
            </Link>
            <Link
              href="/admin"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-sm font-medium transition ${
                isActive("/admin")
                  ? "border-[var(--color-brass-dark)] bg-[var(--color-brass)] text-white"
                  : "border-[var(--color-border-warm)] bg-white text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
              }`}
              title="Панель управления и модерации"
            >
              <ShieldCheck className="h-4 w-4" />
              <span className="sr-only xl:not-sr-only">Админ</span>
            </Link>
          </div>

          {/* Mobile Drawer Trigger */}
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--color-border-warm)] bg-white text-[var(--color-ink)] lg:hidden"
            aria-label={open ? "Закрыть меню" : "Открыть меню"}
            aria-expanded={open}
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {/* Mobile Drawer */}
        {open && (
          <div className="border-t border-[var(--color-border-warm)] bg-white px-4 py-3 shadow-lg lg:hidden">
            <div className="grid grid-cols-2 gap-2">
              {[
                ...PRIMARY_NAV,
                { href: "/profile", label: "Профиль", icon: User },
                { href: "/admin", label: "Админ-панель", icon: ShieldCheck },
              ].map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className={`flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium ${
                      active
                        ? "bg-[var(--color-ink)] text-white"
                        : "bg-[var(--color-parchment)] text-[var(--color-ink)]"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {item.label}
                  </Link>
                );
              })}
            </div>
          </div>
        )}
      </header>

      {/* Mobile Bottom Tab Bar */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-[var(--color-border-warm)] bg-white/95 backdrop-blur lg:hidden"
        aria-label="Мобильная навигация"
      >
        {MOBILE_BOTTOM_NAV.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium ${
                active ? "text-[var(--color-brass-dark)]" : "text-[var(--color-ink-muted)]"
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
