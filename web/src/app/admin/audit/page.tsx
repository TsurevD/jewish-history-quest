import { redirect } from "next/navigation";
import { getRequestIdentity } from "@/lib/identity";
import { hasPermission, resolveUserAccess } from "@/lib/admin-rbac";
import { queryAuditLogs } from "@/lib/admin-foundation-service";
import { AdminAuditClient } from "@/components/AdminAuditClient";

export const dynamic = "force-dynamic";

export default async function AdminAuditPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const identity = await getRequestIdentity();
  if (!identity.user) redirect("/admin");

  const access = await resolveUserAccess(identity.user.id, identity.user.role);
  if (!hasPermission(access.permissions, "audit:view")) {
    return (
      <div className="rounded-2xl border border-[#e5decb] bg-white p-8 text-center">
        <h1 className="font-serif text-xl font-bold text-[#0f1d30]">
          Доступ к журналу аудита ограничен
        </h1>
        <p className="mt-2 text-sm text-[#46566b]">
          Требуется разрешение <code className="rounded bg-[#f9f7f2] px-1.5 py-0.5">audit:view</code>.
        </p>
      </div>
    );
  }

  const sp = await searchParams;
  const initialQuery = typeof sp.q === "string" ? sp.q : "";
  const initialData = await queryAuditLogs({ q: initialQuery || undefined, limit: 50, offset: 0 });

  return <AdminAuditClient initialData={initialData} initialQuery={initialQuery} />;
}
