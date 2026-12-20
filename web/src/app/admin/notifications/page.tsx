import { getRequestIdentity } from "@/lib/identity";
import { hasPermission, resolveUserAccess } from "@/lib/admin-rbac";
import { getRequestAdminI18n } from "@/lib/admin-i18n-server";
import { listNotificationDrafts } from "@/lib/admin-subscriptions-service";
import { AdminNotificationsClient } from "@/components/AdminNotificationsClient";

export const dynamic = "force-dynamic";

export default async function AdminNotificationsPage() {
  const [{ dict }, identity] = await Promise.all([
    getRequestAdminI18n(),
    getRequestIdentity(),
  ]);
  if (!identity.user) return null;

  const access = await resolveUserAccess(identity.user.id, identity.user.role);
  if (!hasPermission(access.permissions, "notifications:manage")) {
    return (
      <div className="rounded-2xl border border-[#e5decb] bg-white p-8 text-center">
        <h1 className="font-serif text-xl font-bold text-[#0f1d30]">
          {dict.auth.accessRestricted}
        </h1>
        <p className="mt-2 text-sm text-[#46566b]">
          {dict.auth.permissionRequired}{" "}
          <code className="rounded bg-[#f9f7f2] px-1.5 py-0.5">notifications:manage</code>.
        </p>
      </div>
    );
  }

  const data = await listNotificationDrafts();
  return <AdminNotificationsClient initialData={data} />;
}
