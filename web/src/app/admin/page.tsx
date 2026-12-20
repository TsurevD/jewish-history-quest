import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { getRequestIdentity } from "@/lib/identity";
import { hasPermission, resolveUserAccess } from "@/lib/admin-rbac";
import { getRequestAdminI18n } from "@/lib/admin-i18n-server";
import { getAdminOverviewData } from "@/lib/admin-service";
import { getExecutiveDashboardData } from "@/lib/executive-dashboard-service";
import { ExecutiveDashboardClient } from "@/components/ExecutiveDashboardClient";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const [{ dict }, identity] = await Promise.all([
    getRequestAdminI18n(),
    getRequestIdentity(),
  ]);
  if (!identity.user) {
    return null;
  }

  const access = await resolveUserAccess(identity.user.id, identity.user.role);
  if (!hasPermission(access.permissions, "dashboard:view")) {
    return (
      <div className="rounded-2xl border border-[#e5decb] bg-white p-8 text-center">
        <h1 className="font-serif text-xl font-bold text-[#0f1d30]">
          {dict.auth.accessRestricted}
        </h1>
        <p className="mt-2 text-sm text-[#46566b]">
          {dict.auth.permissionRequired}{" "}
          <code className="rounded bg-[#f9f7f2] px-1.5 py-0.5">dashboard:view</code>.
        </p>
      </div>
    );
  }

  const canViewContent = hasPermission(access.permissions, "content:view");
  const canRebuildRollups = hasPermission(access.permissions, "settings:manage");
  const [executive, overview] = await Promise.all([
    getExecutiveDashboardData({ range: "30d" }),
    canViewContent
      ? getAdminOverviewData({ personsLimit: 150, visualsLimit: 150 })
      : Promise.resolve({
          content: {
            personsByStatus: {},
            batchesSummary: [],
            totalPersons: 0,
            totalRiddles: 0,
            totalQuests: 0,
            totalQuizPacks: 0,
            persons: [],
          },
          visuals: { total: 0, byReadiness: {}, aiReconstructions: 0, items: [] },
          analytics: {
            totalUsers: 0,
            totalGameSessions: 0,
            completedGameSessions: 0,
            totalAnswers: 0,
            answerAccuracyPct: 0,
            totalQuizNightRooms: 0,
            modeStats: {},
            eventsByName: {},
          },
          auditLogs: [],
        }),
  ]);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-[#966819]">
            <ShieldCheck className="h-4 w-4" />
            {dict.overview.eyebrow}
          </div>
          <h1 className="mt-1 font-serif text-2xl font-bold text-[#0f1d30] sm:text-3xl">
            {dict.overview.title}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/quiz-night"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0f1d30] px-3.5 py-2 text-xs font-semibold text-amber-200 hover:bg-[#966819] hover:text-white"
          >
            {dict.overview.quizNightBtn}
          </Link>
          {hasPermission(access.permissions, "team:manage") && (
            <Link
              href="/admin/team"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#e5decb] bg-white px-3.5 py-2 text-xs font-semibold text-[#0f1d30] hover:border-[#c08a2b]"
            >
              {dict.overview.teamBtn}
            </Link>
          )}
          {hasPermission(access.permissions, "audit:view") && (
            <Link
              href="/admin/audit"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#e5decb] bg-white px-3.5 py-2 text-xs font-semibold text-[#0f1d30] hover:border-[#c08a2b]"
            >
              {dict.overview.auditBtn}
            </Link>
          )}
        </div>
      </div>

      <ExecutiveDashboardClient
        initialExecutive={executive}
        initialOverview={overview}
        actorEmail={identity.user.email}
        canRebuildRollups={canRebuildRollups}
        canViewContent={canViewContent}
      />
    </div>
  );
}
