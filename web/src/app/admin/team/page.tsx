import { redirect } from "next/navigation";
import { getRequestIdentity } from "@/lib/identity";
import { hasPermission, resolveUserAccess } from "@/lib/admin-rbac";
import { getTeamOverviewData } from "@/lib/admin-foundation-service";
import { AdminTeamClient } from "@/components/AdminTeamClient";

export const dynamic = "force-dynamic";

export default async function AdminTeamPage() {
  const identity = await getRequestIdentity();
  if (!identity.user) redirect("/admin");

  const access = await resolveUserAccess(identity.user.id, identity.user.role);
  if (!hasPermission(access.permissions, "team:manage")) {
    return (
      <div className="rounded-2xl border border-[#e5decb] bg-white p-8 text-center">
        <h1 className="font-serif text-xl font-bold text-[#0f1d30]">
          Доступ к управлению командой ограничен
        </h1>
        <p className="mt-2 text-sm text-[#46566b]">
          Требуется разрешение <code className="rounded bg-[#f9f7f2] px-1.5 py-0.5">team:manage</code>.
        </p>
      </div>
    );
  }

  const data = await getTeamOverviewData();

  return (
    <AdminTeamClient
      initialUsers={data.users}
      roles={data.roles}
      permissions={data.permissions}
      rolePermissions={data.rolePermissions}
      actorUserId={identity.user.id}
      canManage={hasPermission(access.permissions, "team:manage")}
    />
  );
}
