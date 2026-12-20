"use client";

import { useMemo, useState } from "react";
import { Check, Lock, Search, Shield, UserCheck, UserX } from "lucide-react";
import type {
  AdminPermissionSlug,
  AdminRoleSlug,
  PermissionDefinition,
  RoleDefinition,
} from "@/lib/admin-rbac";
import type { TeamUserSummary } from "@/lib/admin-foundation-service";
import { useAdminI18n } from "@/components/AdminI18nProvider";

export function AdminTeamClient({
  initialUsers,
  roles,
  permissions,
  rolePermissions,
  actorUserId,
  canManage,
}: {
  initialUsers: TeamUserSummary[];
  roles: readonly RoleDefinition[];
  permissions: readonly PermissionDefinition[];
  rolePermissions: Readonly<Record<AdminRoleSlug, readonly AdminPermissionSlug[]>>;
  actorUserId: string;
  canManage: boolean;
}) {
  const { dict } = useAdminI18n();
  const [users, setUsers] = useState<TeamUserSummary[]>(initialUsers);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [editing, setEditing] = useState<TeamUserSummary | null>(null);
  const [draftRole, setDraftRole] = useState<AdminRoleSlug>("player");
  const [draftExtra, setDraftExtra] = useState<AdminRoleSlug[]>([]);
  const [draftStatus, setDraftStatus] = useState<"active" | "suspended">("active");
  const [draftReason, setDraftReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [activeTab, setActiveTab] = useState<"users" | "matrix">("users");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== "all" && !u.effectiveRoles.includes(roleFilter)) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.id.toLowerCase().includes(q)
      );
    });
  }, [users, search, roleFilter]);

  const staffCount = users.filter((u) =>
    u.effectiveRoles.some((r) => r !== "player" && r !== "host")
  ).length;
  const suspendedCount = users.filter((u) => u.status === "suspended").length;

  const openEditor = (u: TeamUserSummary) => {
    setEditing(u);
    setDraftRole(u.role as AdminRoleSlug);
    setDraftExtra(u.extraRoles as AdminRoleSlug[]);
    setDraftStatus((u.status === "suspended" ? "suspended" : "active"));
    setDraftReason("");
    setFeedback(null);
  };

  const toggleExtraRole = (slug: AdminRoleSlug) => {
    setDraftExtra((prev) =>
      prev.includes(slug) ? prev.filter((r) => r !== slug) : [...prev, slug]
    );
  };

  const handleSave = async () => {
    if (!editing) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/team/roles", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: editing.id,
          primaryRole: draftRole,
          extraRoles: draftExtra.filter((r) => r !== draftRole),
          status: draftStatus,
          reason: draftReason.trim() || undefined,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; user?: TeamUserSummary; error?: string };
      if (!res.ok || !data.user) {
        setFeedback({ kind: "err", text: data.error ?? dict.team.saveError });
        return;
      }
      setUsers((prev) => prev.map((u) => (u.id === data.user!.id ? data.user! : u)));
      setEditing(null);
      setFeedback({
        kind: "ok",
        text: `${dict.team.savedToastPrefix}${data.user.displayName}${dict.team.savedToastSuffix}`,
      });
    } finally {
      setSaving(false);
    }
  };

  const modules = useMemo(() => {
    const map = new Map<string, PermissionDefinition[]>();
    for (const p of permissions) {
      const list = map.get(p.module) ?? [];
      list.push(p);
      map.set(p.module, list);
    }
    return [...map.entries()];
  }, [permissions]);

  return (
    <div className="space-y-6">
      {/* Header summary */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#e5decb] bg-white p-4">
          <div className="text-xs font-medium text-[#46566b]">{dict.team.totalAccounts}</div>
          <div className="mt-1 font-serif text-2xl font-bold text-[#0f1d30]">
            {users.length}
          </div>
        </div>
        <div className="rounded-2xl border border-[#e5decb] bg-white p-4">
          <div className="text-xs font-medium text-[#46566b]">{dict.team.staffAccounts}</div>
          <div className="mt-1 font-serif text-2xl font-bold text-[#966819]">
            {staffCount}
          </div>
        </div>
        <div className="rounded-2xl border border-[#e5decb] bg-white p-4">
          <div className="text-xs font-medium text-[#46566b]">{dict.team.suspendedAccounts}</div>
          <div className="mt-1 font-serif text-2xl font-bold text-[#0f1d30]">
            {suspendedCount}
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            feedback.kind === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-rose-200 bg-rose-50 text-rose-900"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveTab("users")}
          className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
            activeTab === "users"
              ? "bg-[#0f1d30] text-amber-100"
              : "border border-[#e5decb] bg-white text-[#46566b] hover:text-[#0f1d30]"
          }`}
        >
          {dict.team.tabUsers} ({users.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("matrix")}
          className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
            activeTab === "matrix"
              ? "bg-[#0f1d30] text-amber-100"
              : "border border-[#e5decb] bg-white text-[#46566b] hover:text-[#0f1d30]"
          }`}
        >
          {dict.team.tabMatrix} ({roles.length} × {permissions.length})
        </button>
      </div>

      {activeTab === "users" ? (
        <div className="rounded-2xl border border-[#e5decb] bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e5decb] p-4">
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#46566b]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={dict.team.searchPlaceholder}
                className="h-9 w-full rounded-xl border border-[#e5decb] bg-[#f9f7f2] pl-9 pr-3 text-xs text-[#0f1d30] focus:border-[#c08a2b] focus:bg-white focus:outline-none"
              />
            </div>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="h-9 rounded-xl border border-[#e5decb] bg-[#f9f7f2] px-3 text-xs text-[#0f1d30] focus:border-[#c08a2b] focus:outline-none"
            >
              <option value="all">{dict.team.allRoles}</option>
              {roles.map((r) => (
                <option key={r.slug} value={r.slug}>
                  {r.displayName} ({r.slug})
                </option>
              ))}
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-xs">
              <thead className="border-b border-[#e5decb] bg-[#f9f7f2] text-[10px] uppercase tracking-wider text-[#46566b]">
                <tr>
                  <th className="px-4 py-3 font-semibold">{dict.team.colUser}</th>
                  <th className="px-4 py-3 font-semibold">{dict.team.colRoles}</th>
                  <th className="px-4 py-3 font-semibold">{dict.team.colStatus}</th>
                  <th className="px-4 py-3 font-semibold">{dict.team.colRegistered}</th>
                  <th className="px-4 py-3 font-semibold">{dict.team.colLastActive}</th>
                  <th className="px-4 py-3 text-right font-semibold">{dict.team.colAction}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5decb]/60">
                {filtered.map((u) => (
                  <tr key={u.id} className="hover:bg-[#fcf5e6]/50">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#0f1d30]">{u.displayName}</div>
                      <div className="text-[11px] text-[#46566b]">
                        @{u.username} · {u.email}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {u.effectiveRoles.map((r) => (
                          <span
                            key={r}
                            className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                              r === "super_admin" || r === "admin"
                                ? "bg-[#0f1d30] text-amber-200"
                                : r === "player"
                                  ? "bg-slate-100 text-slate-600"
                                  : "bg-[#fcf5e6] text-[#966819] ring-1 ring-[#c08a2b]/30"
                            }`}
                          >
                            {r}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {u.status === "suspended" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                          <UserX className="h-3 w-3" /> {dict.team.statusSuspended}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                          <UserCheck className="h-3 w-3" /> {dict.team.statusActive}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-[#46566b]">
                      {u.createdAt.slice(0, 10)}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-[#46566b]">
                      {u.lastActiveAt ? u.lastActiveAt.slice(0, 10) : "—"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {canManage ? (
                        <button
                          type="button"
                          onClick={() => openEditor(u)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#e5decb] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#0f1d30] hover:border-[#c08a2b] hover:bg-[#fcf5e6]"
                        >
                          <Shield className="h-3.5 w-3.5 text-[#966819]" />
                          {dict.team.manageBtn}
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] text-[#46566b]">
                          <Lock className="h-3 w-3" /> {dict.team.readOnly}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-[#46566b]">
                      {dict.team.emptyUsers}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#e5decb] bg-white">
          <table className="w-full min-w-[900px] text-left text-[11px]">
            <thead className="border-b border-[#e5decb] bg-[#f9f7f2]">
              <tr>
                <th className="sticky left-0 bg-[#f9f7f2] px-4 py-3 font-semibold text-[#0f1d30]">
                  {dict.team.permCol}
                </th>
                {roles.map((r) => (
                  <th
                    key={r.slug}
                    className="px-2.5 py-3 text-center font-semibold text-[#0f1d30]"
                    title={r.description}
                  >
                    <div>{r.slug}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e5decb]/50">
              {modules.map(([mod, list]) => (
                list.map((perm, idx) => (
                  <tr key={perm.slug} className="hover:bg-[#fcf5e6]/40">
                    <td className="sticky left-0 bg-white px-4 py-2">
                      {idx === 0 && (
                        <div className="mb-0.5 text-[9px] font-bold uppercase tracking-wider text-[#966819]">
                          {mod}
                        </div>
                      )}
                      <div className="font-mono text-[11px] font-medium text-[#0f1d30]">
                        {perm.slug}
                      </div>
                      <div className="text-[10px] text-[#46566b]">{perm.description}</div>
                    </td>
                    {roles.map((r) => {
                      const granted = rolePermissions[r.slug].includes(perm.slug);
                      return (
                        <td key={r.slug} className="px-2.5 py-2 text-center">
                          {granted ? (
                            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-emerald-800">
                              <Check className="h-3 w-3" />
                            </span>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Role edit modal */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f1d30]/60 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-label="Управление доступом пользователя"
        >
          <div className="w-full max-w-lg rounded-3xl border border-[#e5decb] bg-white p-6 shadow-2xl">
            <h2 className="font-serif text-xl font-bold text-[#0f1d30]">
              {dict.team.modalTitle}: {editing.displayName}
            </h2>
            <p className="mt-0.5 text-xs text-[#46566b]">
              @{editing.username} · {editing.email}
              {editing.id === actorUserId && ` (${dict.team.yourAccount})`}
            </p>

            <div className="mt-4 space-y-4 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-[#0f1d30]">
                  {dict.team.primaryRole}
                </label>
                <select
                  value={draftRole}
                  onChange={(e) => setDraftRole(e.target.value as AdminRoleSlug)}
                  className="h-10 w-full rounded-xl border border-[#e5decb] bg-[#f9f7f2] px-3 text-[#0f1d30] focus:border-[#c08a2b] focus:outline-none"
                >
                  {roles.map((r) => (
                    <option key={r.slug} value={r.slug}>
                      {r.displayName} ({r.slug})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="mb-1.5 font-semibold text-[#0f1d30]">
                  {dict.team.extraRoles}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {roles
                    .filter((r) => r.slug !== draftRole && r.slug !== "player")
                    .map((r) => (
                      <label
                        key={r.slug}
                        className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#e5decb] bg-[#f9f7f2] px-2.5 py-2 hover:border-[#c08a2b]"
                      >
                        <input
                          type="checkbox"
                          checked={draftExtra.includes(r.slug)}
                          onChange={() => toggleExtraRole(r.slug)}
                          className="accent-[#966819]"
                        />
                        <span className="truncate font-medium text-[#0f1d30]">
                          {r.slug}
                        </span>
                      </label>
                    ))}
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-[#0f1d30]">
                  {dict.team.accountStatus}
                </label>
                <select
                  value={draftStatus}
                  onChange={(e) =>
                    setDraftStatus(e.target.value as "active" | "suspended")
                  }
                  className="h-10 w-full rounded-xl border border-[#e5decb] bg-[#f9f7f2] px-3 text-[#0f1d30] focus:border-[#c08a2b] focus:outline-none"
                >
                  <option value="active">{dict.team.statusOptActive}</option>
                  <option value="suspended">{dict.team.statusOptSuspended}</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-[#0f1d30]">
                  {dict.team.reasonLabel}
                </label>
                <input
                  type="text"
                  value={draftReason}
                  onChange={(e) => setDraftReason(e.target.value)}
                  placeholder={dict.team.reasonPlaceholder}
                  className="h-10 w-full rounded-xl border border-[#e5decb] bg-[#f9f7f2] px-3 text-[#0f1d30] focus:border-[#c08a2b] focus:outline-none"
                />
              </div>

              {feedback?.kind === "err" && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-rose-800">
                  {feedback.text}
                </div>
              )}
            </div>

            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-xl border border-[#e5decb] px-4 py-2 text-xs font-semibold text-[#46566b] hover:bg-[#f9f7f2]"
              >
                {dict.team.cancel}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="rounded-xl bg-[#0f1d30] px-4 py-2 text-xs font-semibold text-amber-100 hover:bg-[#966819] disabled:opacity-60"
              >
                {saving ? dict.team.saving : dict.team.save}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
