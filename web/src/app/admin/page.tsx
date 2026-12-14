import Link from "next/link";
import { Lock, ShieldCheck } from "lucide-react";
import { getRequestIdentity } from "@/lib/identity";
import { getAdminOverviewData } from "@/lib/admin-service";
import { AdminDashboardClient } from "@/components/AdminDashboardClient";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const identity = await getRequestIdentity();
  const isAuthorized =
    identity.user && ["admin", "editor"].includes(identity.user.role);

  if (!isAuthorized || !identity.user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-14 text-center">
        <div className="rounded-3xl border border-[var(--color-border-warm)] bg-white p-8 shadow-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--color-parchment)] text-[var(--color-ink)]">
            <Lock className="h-7 w-7" />
          </div>
          <h1 className="mt-4 font-display text-2xl font-bold text-[var(--color-ink)]">
            Доступ только для редакторов и администраторов
          </h1>
          <p className="mt-2 text-sm text-[var(--color-ink-muted)]">
            Панель управления контентом, модерацией, визуальным реестром и аналитикой
            защищена ролевой авторизацией (RBAC).
          </p>
          <Link
            href="/profile"
            className="mt-6 inline-block rounded-xl bg-[var(--color-ink)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-brass-dark)]"
          >
            Войти в профиль
          </Link>
        </div>
      </div>
    );
  }

  const overview = await getAdminOverviewData();

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-[var(--color-brass-dark)]">
            <ShieldCheck className="h-4 w-4" />
            Центр управления · Research / Quest / Visual / Analytics
          </div>
          <h1 className="mt-1 font-display text-3xl font-bold text-[var(--color-ink)] sm:text-4xl">
            Админ-панель платформы
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/quiz-night"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-ink)] px-3.5 py-2 text-xs font-semibold text-amber-200 shadow-xs hover:bg-[var(--color-brass-dark)] hover:text-white"
          >
            Студия Quiz Night →
          </Link>
          <Link
            href="/admin/models"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)] px-3.5 py-2 text-xs font-semibold text-[var(--color-ink)] hover:border-[var(--color-brass-dark)]"
          >
            AI Model Lab (HF / Kaggle) →
          </Link>
          <div className="text-xs text-[var(--color-ink-muted)]">
            Вы вошли как <strong className="text-[var(--color-ink)]">{identity.user.email}</strong> (
            {identity.user.role})
          </div>
        </div>
      </div>

      <AdminDashboardClient
        initialData={overview}
        actorEmail={identity.user.email}
      />
    </div>
  );
}
