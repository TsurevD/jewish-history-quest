"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  Activity,
  BarChart3,
  Bell,
  BookOpen,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Cpu,
  ExternalLink,
  Factory,
  FileDown,
  FileSearch,
  Gamepad2,
  Grid3X3,
  LayoutDashboard,
  Menu,
  Scale,
  ScrollText,
  Search,
  ShieldCheck,
  Sparkles,
  UserCog,
  Users,
  X,
} from "lucide-react";
import type { AdminNavItem } from "@/lib/admin-rbac";
import { ADMIN_ACTIVE_LOCALES } from "@/lib/admin-i18n";
import { useAdminI18n } from "@/components/AdminI18nProvider";

const NAV_ICON_MAP = {
  dashboard: LayoutDashboard,
  users: Users,
  intelligence: Sparkles,
  games: Gamepad2,
  content: BookOpen,
  "crossword-studio": Grid3X3,
  "game-factory": Factory,
  "ai-models": Cpu,
  moderation: FileSearch,
  "fact-checking": Scale,
  "daily-challenge": CalendarClock,
  team: UserCog,
  notifications: Bell,
  reports: FileDown,
  "system-health": Activity,
  audit: ScrollText,
} as const;

const GROUP_ORDER: AdminNavItem["group"][] = [
  "overview",
  "audience",
  "content",
  "operations",
  "system",
];

interface SearchResultPayload {
  query: string;
  sections: AdminNavItem[];
  persons: Array<{
    id: string;
    fullName: string;
    era: string;
    publicationStatus: string;
  }>;
  auditLogs: Array<{
    id: string;
    actor: string;
    action: string;
    entityType: string;
    entityId: string;
    createdAt: string;
  }>;
  models: Array<{
    modelId: string;
    modelName: string;
    evaluationStatus: string;
  }>;
}

export function AdminShell({
  navItems,
  userEmail,
  userDisplayName,
  roles,
  children,
}: {
  navItems: AdminNavItem[];
  userEmail: string;
  userDisplayName: string;
  roles: string[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { locale, dict, setLocale } = useAdminI18n();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchResult, setSearchResult] = useState<SearchResultPayload | null>(null);
  const searchWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSearchOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  useEffect(() => {
    if (!searchOpen) return;
    const trimmed = searchQuery.trim();
    if (trimmed.length === 0) {
      setSearchResult({
        query: "",
        sections: navItems.slice(0, 8),
        persons: [],
        auditLogs: [],
        models: [],
      });
      return;
    }

    const handle = window.setTimeout(async () => {
      setSearchLoading(true);
      try {
        const res = await fetch(`/api/admin/search?q=${encodeURIComponent(trimmed)}`);
        if (res.ok) {
          setSearchResult((await res.json()) as SearchResultPayload);
        }
      } finally {
        setSearchLoading(false);
      }
    }, 200);

    return () => window.clearTimeout(handle);
  }, [searchQuery, searchOpen, navItems]);

  const isActive = (href: string) => {
    if (href === "/admin") return pathname === "/admin";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const activeNav =
    navItems.find((item) => isActive(item.href)) ??
    navItems.find((item) => item.id === "dashboard");

  const renderNavContent = (isMobileDrawer = false) => (
    <div className="flex h-full flex-col bg-[#0f1d30] text-slate-200">
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-4">
        <Link
          href="/admin"
          className="flex min-w-0 items-center gap-2.5 text-white"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#c08a2b] to-[#966819] text-white shadow-sm">
            <ShieldCheck className="h-5 w-5" />
          </span>
          {(!collapsed || isMobileDrawer) && (
            <div className="min-w-0">
              <div className="truncate font-serif text-sm font-bold tracking-tight text-amber-100">
                JHQ Command
              </div>
              <div className="truncate text-[10px] uppercase tracking-[0.16em] text-slate-400">
                {dict.brandSubtitle}
              </div>
            </div>
          )}
        </Link>

        {isMobileDrawer ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
            aria-label="Закрыть меню"
          >
            <X className="h-5 w-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            className="hidden rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-amber-200 lg:inline-flex"
            aria-label={collapsed ? "Развернуть меню" : "Свернуть меню"}
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
        )}
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4" aria-label="Разделы администрирования">
        {GROUP_ORDER.map((group) => {
          const items = navItems.filter((item) => item.group === group);
          if (items.length === 0) return null;
          return (
            <div key={group}>
              {(!collapsed || isMobileDrawer) && (
                <div className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400/90">
                  {dict.groups[group]}
                </div>
              )}
              <div className="space-y-0.5">
                {items.map((item) => {
                  const Icon =
                    NAV_ICON_MAP[item.id as keyof typeof NAV_ICON_MAP] ?? BarChart3;
                  const active = isActive(item.href);
                  const navText = dict.nav[item.id];
                  const itemLabel = navText?.label ?? item.label;
                  return (
                    <Link
                      key={item.id}
                      href={item.href}
                      title={collapsed && !isMobileDrawer ? itemLabel : undefined}
                      className={`group flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] font-medium transition-colors ${
                        active
                          ? "bg-[#c08a2b]/20 text-amber-100 ring-1 ring-[#c08a2b]/45"
                          : "text-slate-300 hover:bg-white/8 hover:text-white"
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          active
                            ? "text-[#e0ab43]"
                            : "text-slate-400 group-hover:text-amber-200"
                        }`}
                      />
                      {(!collapsed || isMobileDrawer) && (
                        <>
                          <span className="min-w-0 flex-1 truncate">{itemLabel}</span>
                          {item.status === "planned" && item.plannedPr && (
                            <span className="shrink-0 rounded-md bg-white/8 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-slate-400">
                              {item.plannedPr}
                            </span>
                          )}
                        </>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <div className="shrink-0 border-t border-white/10 p-3">
        {(!collapsed || isMobileDrawer) && (
          <div className="mb-2.5 rounded-xl bg-white/[0.05] px-3 py-2">
            <div className="truncate text-xs font-semibold text-white">
              {userDisplayName}
            </div>
            <div className="truncate text-[11px] text-slate-400">{userEmail}</div>
            <div className="mt-1.5 flex flex-wrap gap-1">
              {roles.map((r) => (
                <span
                  key={r}
                  className="rounded-md bg-[#c08a2b]/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200"
                >
                  {r}
                </span>
              ))}
            </div>
          </div>
        )}
        <Link
          href="/"
          className="flex items-center justify-center gap-2 rounded-xl border border-white/15 px-3 py-2 text-xs font-medium text-slate-300 hover:border-[#c08a2b]/60 hover:bg-white/5 hover:text-amber-100"
        >
          <ExternalLink className="h-3.5 w-3.5 shrink-0" />
          {(!collapsed || isMobileDrawer) && <span>{dict.backToSite}</span>}
        </Link>
      </div>
    </div>
  );

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#f9f7f2]">
      {/* Mobile drawer backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Навигация администратора"
        >
          <div
            className="fixed inset-0 bg-[#0f1d30]/60 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] shadow-2xl">
            {renderNavContent(true)}
          </aside>
        </div>
      )}

      <div className="flex w-full">
        {/* Desktop collapsible sidebar */}
        <aside
          className={`hidden shrink-0 border-r border-[#0f1d30]/10 transition-[width] duration-200 lg:block ${
            collapsed ? "w-[72px]" : "w-64"
          }`}
        >
          <div className="sticky top-0 h-screen">{renderNavContent(false)}</div>
        </aside>

        {/* Main workspace */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-[#e5decb] bg-[#f9f7f2]/95 px-4 backdrop-blur-sm sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#e5decb] bg-white text-[#0f1d30] lg:hidden"
                aria-label="Открыть меню разделов"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="hidden min-w-0 sm:block">
                <div className="truncate font-serif text-base font-bold text-[#0f1d30]">
                  {(activeNav && dict.nav[activeNav.id]?.label) ?? activeNav?.label ?? dict.brandSubtitle}
                </div>
                <div className="truncate text-[11px] text-[#46566b]">
                  {(activeNav && dict.nav[activeNav.id]?.description) ?? activeNav?.description ?? "Jewish History Quest"}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              {/* Global admin quick search */}
              <div ref={searchWrapRef} className="relative w-44 sm:w-64 md:w-80">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#46566b]" />
                <input
                  type="search"
                  value={searchQuery}
                  onFocus={() => setSearchOpen(true)}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSearchOpen(true);
                  }}
                  placeholder={dict.searchPlaceholder}
                  className="h-9 w-full rounded-xl border border-[#e5decb] bg-white pl-9 pr-3 text-xs text-[#0f1d30] placeholder:text-[#46566b]/70 focus:border-[#c08a2b] focus:outline-none"
                />

                {searchOpen && searchResult && (
                  <div className="absolute right-0 top-11 z-40 w-[min(92vw,26rem)] overflow-hidden rounded-2xl border border-[#e5decb] bg-white shadow-xl">
                    <div className="max-h-96 overflow-y-auto p-2 text-xs">
                      {searchLoading && (
                        <div className="px-3 py-2 text-[#46566b]">{dict.searchLoading}</div>
                      )}

                      {searchResult.sections.length > 0 && (
                        <div className="mb-2">
                          <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#966819]">
                            {dict.searchGroupSections}
                          </div>
                          {searchResult.sections.map((s) => (
                            <Link
                              key={s.id}
                              href={s.href}
                              onClick={() => setSearchOpen(false)}
                              className="flex items-center justify-between rounded-xl px-3 py-2 hover:bg-[#fcf5e6]"
                            >
                              <span className="font-medium text-[#0f1d30]">
                                {dict.nav[s.id]?.label ?? s.label}
                              </span>
                              <span className="text-[10px] text-[#46566b]">
                                {s.status === "live" ? dict.statusActive : s.plannedPr}
                              </span>
                            </Link>
                          ))}
                        </div>
                      )}

                      {searchResult.persons.length > 0 && (
                        <div className="mb-2">
                          <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#966819]">
                            {dict.searchGroupPersons}
                          </div>
                          {searchResult.persons.map((p) => (
                            <Link
                              key={p.id}
                              href={`/personalities/${p.id}`}
                              onClick={() => setSearchOpen(false)}
                              className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 hover:bg-[#fcf5e6]"
                            >
                              <span className="truncate font-medium text-[#0f1d30]">
                                {p.id} · {p.fullName}
                              </span>
                              <span className="shrink-0 text-[10px] text-[#46566b]">
                                {p.publicationStatus}
                              </span>
                            </Link>
                          ))}
                        </div>
                      )}

                      {searchResult.models.length > 0 && (
                        <div className="mb-2">
                          <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#966819]">
                            {dict.searchGroupModels}
                          </div>
                          {searchResult.models.map((m) => (
                            <Link
                              key={m.modelId}
                              href="/admin/models"
                              onClick={() => setSearchOpen(false)}
                              className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 hover:bg-[#fcf5e6]"
                            >
                              <span className="truncate font-medium text-[#0f1d30]">
                                {m.modelName}
                              </span>
                              <span className="shrink-0 text-[10px] text-[#46566b]">
                                {m.evaluationStatus}
                              </span>
                            </Link>
                          ))}
                        </div>
                      )}

                      {searchResult.auditLogs.length > 0 && (
                        <div>
                          <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#966819]">
                            {dict.searchGroupAudit}
                          </div>
                          {searchResult.auditLogs.map((a) => (
                            <Link
                              key={a.id}
                              href={`/admin/audit?q=${encodeURIComponent(a.entityId)}`}
                              onClick={() => setSearchOpen(false)}
                              className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 hover:bg-[#fcf5e6]"
                            >
                              <span className="truncate text-[#0f1d30]">
                                {a.action} · {a.entityType}/{a.entityId}
                              </span>
                              <span className="shrink-0 text-[10px] text-[#46566b]">
                                {a.createdAt.slice(0, 10)}
                              </span>
                            </Link>
                          ))}
                        </div>
                      )}

                      {!searchLoading &&
                        searchResult.sections.length === 0 &&
                        searchResult.persons.length === 0 &&
                        searchResult.models.length === 0 &&
                        searchResult.auditLogs.length === 0 && (
                          <div className="px-3 py-4 text-center text-[#46566b]">
                            {dict.searchEmpty}
                          </div>
                        )}
                    </div>
                  </div>
                )}
              </div>

              {/* RU / EN switcher (Hebrew/RTL architecture ready) */}
              <div
                className="inline-flex rounded-xl border border-[#e5decb] bg-white p-0.5 text-[10px] font-bold uppercase"
                role="group"
                aria-label="Language"
              >
                {ADMIN_ACTIVE_LOCALES.map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setLocale(code)}
                    className={`rounded-lg px-2 py-1 transition-colors ${
                      locale === code
                        ? "bg-[#0f1d30] text-amber-200"
                        : "text-[#46566b] hover:text-[#0f1d30]"
                    }`}
                  >
                    {code}
                  </button>
                ))}
              </div>

              <span className="hidden rounded-full border border-[#e5decb] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#966819] md:inline-flex">
                {roles[0] ?? "staff"}
              </span>
            </div>
          </header>

          <div className="min-w-0 flex-1 px-4 py-6 sm:px-6">{children}</div>
        </div>
      </div>
    </div>
  );
}
