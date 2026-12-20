"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ADMIN_LOCALE_COOKIE,
  getAdminDictionary,
  getAdminLocaleDirection,
  type AdminDictionary,
  type AdminLocale,
} from "@/lib/admin-i18n";

interface AdminI18nContextValue {
  locale: AdminLocale;
  dir: "ltr" | "rtl";
  dict: AdminDictionary;
  setLocale: (next: AdminLocale) => void;
}

const AdminI18nContext = createContext<AdminI18nContextValue | null>(null);

export function AdminI18nProvider({
  initialLocale,
  children,
}: {
  initialLocale: AdminLocale;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [locale, setLocaleState] = useState<AdminLocale>(initialLocale);

  const setLocale = useCallback(
    (next: AdminLocale) => {
      if (next === locale) return;
      setLocaleState(next);
      if (typeof document !== "undefined") {
        const secure = window.location.protocol === "https:" ? "; Secure" : "";
        document.cookie = `${ADMIN_LOCALE_COOKIE}=${next}; Path=/; Max-Age=${60 * 60 * 24 * 365}; SameSite=Lax${secure}`;
      }
      router.refresh();
    },
    [locale, router]
  );

  const value = useMemo<AdminI18nContextValue>(
    () => ({
      locale,
      dir: getAdminLocaleDirection(locale),
      dict: getAdminDictionary(locale),
      setLocale,
    }),
    [locale, setLocale]
  );

  return (
    <AdminI18nContext.Provider value={value}>
      <div dir={value.dir}>{children}</div>
    </AdminI18nContext.Provider>
  );
}

export function useAdminI18n(): AdminI18nContextValue {
  const ctx = useContext(AdminI18nContext);
  if (!ctx) {
    return {
      locale: "ru",
      dir: "ltr",
      dict: getAdminDictionary("ru"),
      setLocale: () => {},
    };
  }
  return ctx;
}
