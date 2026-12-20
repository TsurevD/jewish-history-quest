import { getRequestIdentity } from "@/lib/identity";
import { hasPermission, resolveUserAccess } from "@/lib/admin-rbac";
import { getRequestAdminI18n } from "@/lib/admin-i18n-server";
import { listCrosswordStudioOverview } from "@/lib/crossword-studio-service";
import { AdminCrosswordStudioClient } from "@/components/AdminCrosswordStudioClient";

export const dynamic = "force-dynamic";

export default async function AdminCrosswordStudioPage() {
  const [{ dict }, identity] = await Promise.all([
    getRequestAdminI18n(),
    getRequestIdentity(),
  ]);
  if (!identity.user) return null;

  const access = await resolveUserAccess(identity.user.id, identity.user.role);
  if (!hasPermission(access.permissions, "crossword:edit")) {
    return (
      <div className="rounded-2xl border border-[#e5decb] bg-white p-8 text-center">
        <h1 className="font-serif text-xl font-bold text-[#0f1d30]">
          {dict.auth.accessRestricted}
        </h1>
        <p className="mt-2 text-sm text-[#46566b]">
          {dict.auth.permissionRequired}{" "}
          <code className="rounded bg-[#f9f7f2] px-1.5 py-0.5">crossword:edit</code>.
        </p>
      </div>
    );
  }

  const overview = await listCrosswordStudioOverview();
  return (
    <AdminCrosswordStudioClient
      initialOverview={overview}
      canGenerate={hasPermission(access.permissions, "crossword:generate")}
      canReview={hasPermission(access.permissions, "game_factory:review")}
      canVerifyHistory={hasPermission(access.permissions, "factcheck:verify")}
      canPublish={hasPermission(access.permissions, "game_factory:publish")}
    />
  );
}
