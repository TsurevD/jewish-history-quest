"use client";

import { useState } from "react";
import { BookMarked, CheckCircle2, ShieldAlert } from "lucide-react";
import { useAdminI18n } from "@/components/AdminI18nProvider";
import type { listFactCheckQueue } from "@/lib/moderation-factcheck-service";

type FactData = Awaited<ReturnType<typeof listFactCheckQueue>>;

const COPY = {
  ru: {
    title: "Исторический фактчекинг и источники",
    subtitle: "Верификация фактов человеком по первоисточникам отдельно от AI-уверенности и автовалидации.",
    banner:
      "AI-уверенность хранится исключительно как справка. Статус «Подтверждено» выставляет только человек с правом factcheck:verify.",
    addTitle: "Добавить первоисточник",
    addBtn: "Сохранить источник (pending)",
    verify: "Подтвердить",
    dispute: "Оспорить",
    reject: "Отклонить",
    selectPerson: "Выбрать",
    unverifiedTitle: "Персоны, ожидающие подтверждения",
    emptyPersons: "Все персоны в выборке подтверждены.",
    emptySources: "Источники ещё не добавлены.",
    kPending: "Источники в ожидании",
    kVerified: "Подтверждённые",
    kDisputed: "Оспоренные",
    kRejected: "Отклонённые",
    kUnverified: "Неподтв. персоны",
    kDrift: "Legacy 'verified'",
    promoteLabel: "При подтверждении источника персоны обновить verification_status='Подтверждено' (без публикации)",
  },
  en: {
    title: "Historical Fact Checking & Sources",
    subtitle: "Human source verification strictly separated from AI confidence and automated validation.",
    banner:
      "AI confidence is informational only. Verification ('Подтверждено') is granted solely by humans holding factcheck:verify.",
    addTitle: "Add Primary Source",
    addBtn: "Save Source (pending)",
    verify: "Verify",
    dispute: "Dispute",
    reject: "Reject",
    selectPerson: "Select",
    unverifiedTitle: "Unverified Persons Queue",
    emptyPersons: "No unverified persons in queue.",
    emptySources: "No historical source records yet.",
    kPending: "Pending sources",
    kVerified: "Verified sources",
    kDisputed: "Disputed",
    kRejected: "Rejected",
    kUnverified: "Unverified persons",
    kDrift: "Legacy 'verified' drift",
    promoteLabel: "When verifying a person source, set verification_status='Подтверждено' (never publishes)",
  },
};

export function AdminFactCheckingClient({ initialData }: { initialData: FactData }) {
  const { locale } = useAdminI18n();
  const c = COPY[locale];
  const [data, setData] = useState(initialData);
  const [entityType, setEntityType] = useState("person");
  const [entityId, setEntityId] = useState("");
  const [sourceType, setSourceType] = useState("archive");
  const [citation, setCitation] = useState("");
  const [url, setUrl] = useState("");
  const [promotePerson, setPromotePerson] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function refresh() {
    const res = await fetch("/api/admin/fact-checking");
    if (res.ok) setData(await res.json());
  }

  async function addSource(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    const res = await fetch("/api/admin/fact-checking", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entityType, entityId, sourceType, citation, url: url || undefined }),
    });
    const out = await res.json();
    setBusy(false);
    if (!res.ok) {
      setNotice(`Error: ${out.error}`);
      return;
    }
    setCitation("");
    setUrl("");
    setNotice(`Added pending source ${out.id}`);
    await refresh();
  }

  async function decideSource(sourceId: string, decision: "verified" | "disputed" | "rejected") {
    setBusy(true);
    setNotice(null);
    const res = await fetch("/api/admin/fact-checking", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "verify_source",
        sourceId,
        decision,
        promotePersonVerification: decision === "verified" && promotePerson,
      }),
    });
    const out = await res.json();
    setBusy(false);
    if (!res.ok) {
      setNotice(`Error: ${out.error}`);
      return;
    }
    setNotice(
      `Source ${sourceId} -> ${decision}${out.personVerificationPromoted ? " (person -> Подтверждено)" : ""}`
    );
    await refresh();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-bold text-[#0f1d30]">{c.title}</h1>
        <p className="mt-1 text-sm text-[#46566b]">{c.subtitle}</p>
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-[#c08a2b]/40 bg-[#c08a2b]/10 p-3 text-xs text-[#0f1d30]">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#966819]" />
        <span>{c.banner}</span>
      </div>

      {notice && (
        <div className="rounded-xl border border-[#e5decb] bg-white px-4 py-2 text-xs text-[#0f1d30]">
          {notice}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          [c.kPending, data.counts.pendingSources],
          [c.kVerified, data.counts.verifiedSources],
          [c.kDisputed, data.counts.disputedSources],
          [c.kRejected, data.counts.rejectedSources],
          [c.kUnverified, data.counts.unverifiedPersons],
          [c.kDrift, data.counts.legacyStatusDrift],
        ].map(([lbl, val]) => (
          <div key={String(lbl)} className="rounded-xl border border-[#e5decb] bg-white p-3.5">
            <div className="text-[11px] text-[#46566b]">{lbl}</div>
            <div className="mt-1 font-serif text-2xl font-bold text-[#0f1d30]">{val}</div>
          </div>
        ))}
      </div>

      <form
        onSubmit={addSource}
        className="rounded-2xl border border-[#e5decb] bg-white p-4 space-y-3 text-xs"
      >
        <div className="flex items-center gap-2 font-serif text-base font-bold text-[#0f1d30]">
          <BookMarked className="h-4 w-4 text-[#966819]" />
          {c.addTitle}
        </div>
        <div className="grid gap-3 sm:grid-cols-4">
          <select
            value={entityType}
            onChange={(e) => setEntityType(e.target.value)}
            className="rounded-lg border border-[#e5decb] px-2.5 py-2"
          >
            <option value="person">person</option>
            <option value="riddle">riddle</option>
            <option value="game_candidate">game_candidate</option>
            <option value="cultural_term">cultural_term</option>
          </select>
          <input
            value={entityId}
            onChange={(e) => setEntityId(e.target.value)}
            placeholder="Entity ID (e.g. JCWC-0017)"
            required
            className="rounded-lg border border-[#e5decb] px-2.5 py-2 font-mono"
          />
          <select
            value={sourceType}
            onChange={(e) => setSourceType(e.target.value)}
            className="rounded-lg border border-[#e5decb] px-2.5 py-2"
          >
            <option value="archive">archive</option>
            <option value="primary_source">primary_source</option>
            <option value="encyclopedia">encyclopedia</option>
            <option value="academic">academic</option>
            <option value="museum">museum</option>
            <option value="web">web</option>
          </select>
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://... (optional)"
            className="rounded-lg border border-[#e5decb] px-2.5 py-2"
          />
        </div>
        <input
          value={citation}
          onChange={(e) => setCitation(e.target.value)}
          placeholder="Full bibliographic / archival citation..."
          required
          className="w-full rounded-lg border border-[#e5decb] px-3 py-2"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="flex items-center gap-2 text-[#46566b]">
            <input
              type="checkbox"
              checked={promotePerson}
              onChange={(e) => setPromotePerson(e.target.checked)}
            />
            {c.promoteLabel}
          </label>
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-[#0f1d30] px-4 py-2 font-medium text-white"
          >
            {c.addBtn}
          </button>
        </div>
      </form>

      <div className="overflow-x-auto rounded-2xl border border-[#e5decb] bg-white p-4 space-y-2">
        <div className="font-serif text-base font-bold text-[#0f1d30]">
          {c.unverifiedTitle} ({data.unverifiedPersons.length})
        </div>
        {data.unverifiedPersons.length === 0 ? (
          <p className="text-xs text-[#46566b]">{c.emptyPersons}</p>
        ) : (
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="border-b border-[#e5decb] text-[#46566b]">
              <tr>
                <th className="py-2">ID</th>
                <th className="py-2">Name</th>
                <th className="py-2">Era</th>
                <th className="py-2">Category</th>
                <th className="py-2">Verification</th>
                <th className="py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e5decb]/50">
              {data.unverifiedPersons.map((p) => (
                <tr key={p.id}>
                  <td className="py-2 font-mono text-[11px]">{p.id}</td>
                  <td className="py-2 font-medium text-[#0f1d30]">{p.fullName}</td>
                  <td className="py-2 text-[#46566b]">{p.era}</td>
                  <td className="py-2 text-[#46566b]">{p.primaryCategory}</td>
                  <td className="py-2">{p.verificationStatus}</td>
                  <td className="py-2 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        setEntityType("person");
                        setEntityId(p.id);
                        setNotice(`${p.id} selected — add a primary source above.`);
                      }}
                      className="rounded border border-[#c08a2b] px-2.5 py-0.5 text-[11px] font-medium text-[#966819] hover:bg-[#fcf5e6]"
                    >
                      {c.selectPerson}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-[#e5decb] bg-white p-4">
        <table className="w-full min-w-[680px] text-left text-xs">
          <thead className="border-b border-[#e5decb] text-[#46566b]">
            <tr>
              <th className="py-2">Entity</th>
              <th className="py-2">Source</th>
              <th className="py-2">Status</th>
              <th className="py-2">Verified By</th>
              <th className="py-2 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e5decb]/50">
            {data.sources.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-6 text-center text-[#46566b]">
                  {c.emptySources}
                </td>
              </tr>
            ) : (
              data.sources.map((s) => (
                <tr key={s.id}>
                  <td className="py-2 font-mono text-[11px]">
                    {s.entityType}:{s.entityId}
                  </td>
                  <td className="py-2">
                    <div className="font-medium text-[#0f1d30]">{s.citation}</div>
                    <div className="text-[11px] text-[#46566b]">
                      {s.sourceType}
                      {s.aiConfidenceNote ? ` · AI note: ${s.aiConfidenceNote}` : ""}
                    </div>
                  </td>
                  <td className="py-2">{s.verificationStatus}</td>
                  <td className="py-2 text-[#46566b]">{s.verifiedByName ?? "—"}</td>
                  <td className="py-2 text-right space-x-1">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => decideSource(s.id, "verified")}
                      className="rounded bg-emerald-700 px-2 py-0.5 text-[11px] text-white"
                    >
                      <CheckCircle2 className="mr-0.5 inline h-3 w-3" />
                      {c.verify}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => decideSource(s.id, "disputed")}
                      className="rounded border border-amber-300 px-2 py-0.5 text-[11px] text-amber-800"
                    >
                      {c.dispute}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => decideSource(s.id, "rejected")}
                      className="rounded border border-red-200 px-2 py-0.5 text-[11px] text-red-700"
                    >
                      {c.reject}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
