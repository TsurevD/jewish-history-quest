import Link from "next/link";
import { Lock } from "lucide-react";
import { getRequestIdentity } from "@/lib/identity";
import {
  ADMIN_NAV_ITEMS,
  hasPermission,
  resolveUserAccess,
} from "@/lib/admin-rbac";
import { getRequestAdminI18n } from "@/lib/admin-i18n-server";
import { AdminI18nProvider } from "@/components/AdminI18nProvider";
import { AdminShell } from "@/components/AdminShell";

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [{ locale, dict }, identity] = await Promise.all([
    getRequestAdminI18n(),
    getRequestIdentity(),
  ]);

  if (!identity.user || identity.user.status === "suspended") {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-3xl border border-[#e5decb] bg-white p-8 shadow-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#f9f7f2] text-[#0f1d30]">
            <Lock className="h-7 w-7" />
          </div>
          <h1 className="mt-4 font-serif text-2xl font-bold text-[#0f1d30]">
            {dict.auth.loginRequiredTitle}
          </h1>
          <p className="mt-2 text-sm text-[#46566b]">{dict.auth.loginRequiredBody}</p>
          <Link
            href="/profile"
            className="mt-6 inline-block rounded-xl bg-[#0f1d30] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#966819]"
          >
            {dict.auth.goToProfile}
          </Link>
        </div>
      </div>
    );
  }

  const access = await resolveUserAccess(identity.user.id, identity.user.role);
  if (!hasPermission(access.permissions, "admin:access")) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-3xl border border-[#e5decb] bg-white p-8 shadow-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#fcf5e6] text-[#966819]">
            <Lock className="h-7 w-7" />
          </div>
          <h1 className="mt-4 font-serif text-2xl font-bold text-[#0f1d30]">
            {dict.auth.forbiddenTitle}
          </h1>
          <p className="mt-2 text-sm text-[#46566b]">
            {dict.auth.forbiddenBodyPrefix}
            <strong>{identity.user.role}</strong>
            {dict.auth.forbiddenBodySuffix}
          </p>
          <Link
            href="/"
            className="mt-6 inline-block rounded-xl bg-[#0f1d30] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#966819]"
          >
            {dict.auth.goHome}
          </Link>
        </div>
      </div>
    );
  }

  const allowedNavItems = ADMIN_NAV_ITEMS.filter((item) =>
    hasPermission(access.permissions, item.requiredPermission)
  );

  return (
    <AdminI18nProvider initialLocale={locale}>
      <AdminShell
        navItems={[...allowedNavItems]}
        userEmail={identity.user.email}
        userDisplayName={identity.user.displayName}
        roles={access.roles}
      >
        {children}
      </AdminShell>
    </AdminI18nProvider>
  );
}
