"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight, Lock, RefreshCw, Search, ShieldCheck } from "lucide-react";
import { useAdminI18n } from "@/components/AdminI18nProvider";

interface AuditRow {
  id: string;
  actor: string;
  actorUserId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  beforeJson: string | null;
  afterJson: string | null;
  metadataJson: string;
  createdAt: string;
}

interface AuditPayload {
  total: number;
  limit: number;
  offset: number;
  items: AuditRow[];
  facets: {
    actions: Array<{ action: string; count: number }>;
    entityTypes: Array<{ entityType: string; count: number }>;
  };
}

function prettyJson(raw: string | null): string {
  if (!raw) return "—";
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

export function AdminAuditClient({
  initialData,
  initialQuery = "",
}: {
  initialData: AuditPayload;
  initialQuery?: string;
}) {
  const { dict } = useAdminI18n();
  const [data, setData] = useState<AuditPayload>(initialData);
  const [q, setQ] = useState(initialQuery);
  const [action, setAction] = useState("");
  const [entityType, setEntityType] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [loading, setLoading] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const load = async (offset = 0) => {
    setLoading(true);
    try {
      const sp = new URLSearchParams();
      if (q.trim()) sp.set("q", q.trim());
      if (action) sp.set("action", action);
      if (entityType) sp.set("entityType", entityType);
      if (fromDate) sp.set("from", `${fromDate}T00:00:00.000Z`);
      if (toDate) sp.set("to", `${toDate}T23:59:59.999Z`);
      sp.set("limit", "50");
      sp.set("offset", String(offset));
      const res = await fetch(`/api/admin/audit?${sp.toString()}`);
      if (res.ok) {
        setData((await res.json()) as AuditPayload);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Security & Governance Invariants Summary */}
      <div className="rounded-2xl border border-[#e5decb] bg-white p-5">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#966819]">
          <ShieldCheck className="h-4 w-4" />
          {dict.audit.policiesHeading}
        </div>
        <div className="mt-3 grid gap-2.5 text-xs sm:grid-cols-2 lg:grid-cols-4">
          {dict.audit.policies.map((rule) => (
            <div
              key={rule}
              className="flex items-start gap-2 rounded-xl border border-[#e5decb]/80 bg-[#f9f7f2] px-3 py-2 text-[#0f1d30]"
            >
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#966819]" />
              <span>{rule}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-[#e5decb] bg-white p-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void load(0);
          }}
          className="grid gap-3 md:grid-cols-6"
        >
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#46566b]" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={dict.audit.searchPlaceholder}
              className="h-9 w-full rounded-xl border border-[#e5decb] bg-[#f9f7f2] pl-9 pr-3 text-xs text-[#0f1d30] focus:border-[#c08a2b] focus:bg-white focus:outline-none"
            />
          </div>
          <select
            value={action}
            onChange={(e) => setAction(e.target.value)}
            className="h-9 rounded-xl border border-[#e5decb] bg-[#f9f7f2] px-2.5 text-xs text-[#0f1d30]"
          >
            <option value="">{dict.audit.allActions}</option>
            {data.facets.actions.map((f) => (
              <option key={f.action} value={f.action}>
                {f.action} ({f.count})
              </option>
            ))}
          </select>
          <select
            value={entityType}
            onChange={(e) => setEntityType(e.target.value)}
            className="h-9 rounded-xl border border-[#e5decb] bg-[#f9f7f2] px-2.5 text-xs text-[#0f1d30]"
          >
            <option value="">{dict.audit.allEntities}</option>
            {data.facets.entityTypes.map((f) => (
              <option key={f.entityType} value={f.entityType}>
                {f.entityType} ({f.count})
              </option>
            ))}
          </select>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            aria-label={dict.audit.fromDateLabel}
            className="h-9 rounded-xl border border-[#e5decb] bg-[#f9f7f2] px-2.5 text-xs text-[#0f1d30]"
          />
          <div className="flex gap-2">
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              aria-label={dict.audit.toDateLabel}
              className="h-9 min-w-0 flex-1 rounded-xl border border-[#e5decb] bg-[#f9f7f2] px-2.5 text-xs text-[#0f1d30]"
            />
            <button
              type="submit"
              disabled={loading}
              className="inline-flex h-9 shrink-0 items-center justify-center gap-1 rounded-xl bg-[#0f1d30] px-3 text-xs font-semibold text-amber-100 hover:bg-[#966819] disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </form>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-[#e5decb] bg-white">
        <div className="flex items-center justify-between border-b border-[#e5decb] px-4 py-3 text-xs text-[#46566b]">
          <span>
            {dict.audit.recordsLabel} <strong className="text-[#0f1d30]">{data.total}</strong>
          </span>
          <span>
            {dict.audit.shownLabel} {data.items.length === 0 ? 0 : data.offset + 1}–
            {data.offset + data.items.length}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead className="border-b border-[#e5decb] bg-[#f9f7f2] text-[10px] uppercase tracking-wider text-[#46566b]">
              <tr>
                <th className="w-8 px-3 py-3" />
                <th className="px-3 py-3 font-semibold">{dict.audit.colTime}</th>
                <th className="px-3 py-3 font-semibold">{dict.audit.colActor}</th>
                <th className="px-3 py-3 font-semibold">{dict.audit.colAction}</th>
                <th className="px-3 py-3 font-semibold">{dict.audit.colEntity}</th>
                <th className="px-3 py-3 font-semibold">{dict.audit.colSummary}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e5decb]/60">
              {data.items.map((row) => {
                const open = expandedId === row.id;
                const isDenied = row.action.includes("denied");
                return (
                  <tr key={row.id} className="align-top hover:bg-[#fcf5e6]/40">
                    <td colSpan={6} className="p-0">
                      <button
                        type="button"
                        onClick={() => setExpandedId(open ? null : row.id)}
                        className="grid w-full grid-cols-[2rem_10rem_11rem_10rem_10rem_1fr] items-start gap-2 px-3 py-2.5 text-left"
                      >
                        <span className="pt-0.5 text-[#46566b]">
                          {open ? (
                            <ChevronDown className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5" />
                          )}
                        </span>
                        <span className="tabular-nums text-[11px] text-[#46566b]">
                          {row.createdAt.replace("T", " ").slice(0, 19)}
                        </span>
                        <span className="truncate font-medium text-[#0f1d30]">
                          {row.actor}
                        </span>
                        <span>
                          <span
                            className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                              isDenied
                                ? "bg-rose-50 text-rose-700"
                                : row.action === "publish"
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-[#fcf5e6] text-[#966819]"
                            }`}
                          >
                            {row.action}
                          </span>
                        </span>
                        <span className="truncate font-mono text-[11px] text-[#46566b]">
                          {row.entityType}/{row.entityId}
                        </span>
                        <span className="text-[#0f1d30]">{row.summary}</span>
                      </button>

                      {open && (
                        <div className="grid gap-3 border-t border-[#e5decb]/60 bg-[#f9f7f2]/80 px-10 py-3 md:grid-cols-3">
                          <div>
                            <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[#46566b]">
                              {dict.audit.beforeLabel}
                            </div>
                            <pre className="max-h-48 overflow-auto rounded-xl border border-[#e5decb] bg-white p-2.5 text-[10px] text-[#0f1d30]">
                              {prettyJson(row.beforeJson)}
                            </pre>
                          </div>
                          <div>
                            <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[#46566b]">
                              {dict.audit.afterLabel}
                            </div>
                            <pre className="max-h-48 overflow-auto rounded-xl border border-[#e5decb] bg-white p-2.5 text-[10px] text-[#0f1d30]">
                              {prettyJson(row.afterJson)}
                            </pre>
                          </div>
                          <div>
                            <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[#46566b]">
                              {dict.audit.metadataLabel}
                            </div>
                            <pre className="max-h-48 overflow-auto rounded-xl border border-[#e5decb] bg-white p-2.5 text-[10px] text-[#0f1d30]">
                              {prettyJson(row.metadataJson)}
                            </pre>
                          </div>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
              {data.items.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-[#46566b]">
                    {dict.audit.empty}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {data.total > data.limit && (
          <div className="flex items-center justify-between border-t border-[#e5decb] px-4 py-3 text-xs">
            <button
              type="button"
              disabled={loading || data.offset === 0}
              onClick={() => void load(Math.max(0, data.offset - data.limit))}
              className="rounded-lg border border-[#e5decb] bg-white px-3 py-1.5 font-semibold text-[#0f1d30] disabled:opacity-40"
            >
              {dict.audit.prev}
            </button>
            <button
              type="button"
              disabled={loading || data.offset + data.limit >= data.total}
              onClick={() => void load(data.offset + data.limit)}
              className="rounded-lg border border-[#e5decb] bg-white px-3 py-1.5 font-semibold text-[#0f1d30] disabled:opacity-40"
            >
              {dict.audit.next}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
