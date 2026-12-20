import { cookies } from "next/headers";
import {
  ADMIN_LOCALE_COOKIE,
  getAdminDictionary,
  resolveAdminLocale,
  type AdminDictionary,
  type AdminLocale,
} from "@/lib/admin-i18n";

export async function getRequestAdminLocale(): Promise<AdminLocale> {
  const cookieStore = await cookies();
  return resolveAdminLocale(cookieStore.get(ADMIN_LOCALE_COOKIE)?.value);
}

export async function getRequestAdminI18n(): Promise<{
  locale: AdminLocale;
  dict: AdminDictionary;
}> {
  const locale = await getRequestAdminLocale();
  return { locale, dict: getAdminDictionary(locale) };
}
