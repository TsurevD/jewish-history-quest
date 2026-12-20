"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, Flag, ShieldCheck, Users } from "lucide-react";
import { useAdminI18n } from "@/components/AdminI18nProvider";
import type { listModerationQueue } from "@/lib/moderation-factcheck-service";

type QueueData = Awaited<ReturnType<typeof listModerationQueue>>;

const COPY = {
  ru: {
    title: "Модерация и качество команды",
    subtitle: "Единая очередь жалоб, черновиков, кандидатов Game Factory и метрики точности ревью.",
    policyNote:
      "Модератор не имеет неявного права публикации (content:publish). Качество проверок и выявленные ошибки важнее скорости.",
    tabQueue: "Очередь и жалобы",
    tabPerf: "Работа команды",
    tabReviews: "Журнал решений",
    resolve: "Решить",
    dismiss: "Отклонить жалобу",
    requestRev: "Запросить правки",
    flagError: "Отметить ошибку",
    approveReview: "Одобрить ревью",
    emptyReports: "Открытых жалоб нет.",
    commentPh: "Комментарий модератора (используется для следующего действия)...",
    kpiOpen: "Открытые жалобы",
    kpiOverdue: "Просрочено >72ч",
    kpiCandidates: "Кандидаты GF",
    kpiPersons: "Персоны в очереди",
    kpiBacklog: "Очередь фактчекинга",
    kpiPostPub: "Правки после публ.",
    secReports: "Жалобы на контент",
    secPersons: "Черновики и неподтверждённые персоны",
    secCandidates: "Кандидаты Game Factory",
    secVisuals: "Визуальные материалы на проверке",
    secAudio: "Аудиоматериалы на проверке",
    emptyQueue: "Очередь пуста.",
    emptyReviews: "Решений модерации пока нет.",
    emptyPerf: "Записей о ревью пока нет.",
  },
  en: {
    title: "Moderation & Team Quality",
    subtitle: "Unified queue for reports, drafts, Game Factory candidates, and reviewer quality metrics.",
    policyNote:
      "Moderators never receive implicit publish permission (content:publish). Review accuracy and errors caught outweigh speed.",
    tabQueue: "Queue & Reports",
    tabPerf: "Team Performance",
    tabReviews: "Recent Reviews",
    resolve: "Resolve",
    dismiss: "Dismiss",
    requestRev: "Request revision",
    flagError: "Flag error",
    approveReview: "Approve review",
    emptyReports: "No open content reports.",
    commentPh: "Reviewer comment (used for next action)...",
    kpiOpen: "Open reports",
    kpiOverdue: "Overdue >72h",
    kpiCandidates: "GF pending",
    kpiPersons: "Persons pending",
    kpiBacklog: "Fact-check backlog",
    kpiPostPub: "Post-pub fixes",
    secReports: "Content Reports",
    secPersons: "Draft / Unverified Persons",
    secCandidates: "Game Factory Candidates",
    secVisuals: "Visual Assets Pending Review",
    secAudio: "Audio Assets Pending Review",
    emptyQueue: "Queue is empty.",
    emptyReviews: "No review actions yet.",
    emptyPerf: "No moderation reviews recorded yet.",
  },
};

export function AdminModerationClient({ initialData }: { initialData: QueueData }) {
  const { locale } = useAdminI18n();
  const c = COPY[locale];
  const [data, setData] = useState(initialData);
  const [tab, setTab] = useState<"queue" | "perf" | "reviews">("queue");
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  async function refresh() {
    const res = await fetch("/api/admin/moderation");
    if (res.ok) setData(await res.json());
  }

  async function resolveReport(reportId: string, status: "resolved" | "dismissed") {
    setBusy(true);
    setNotice(null);
    const res = await fetch("/api/admin/moderation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "resolve_report",
        reportId,
        status,
        resolutionNote: comment || `Marked ${status}`,
      }),
    });
    const out = await res.json();
    setBusy(false);
    if (!res.ok) {
      setNotice(`Error: ${out.error}`);
      return;
    }
    setNotice(`Report ${reportId} -> ${status}`);
    await refresh();
  }

  async function submitDecision(
    entityType: string,
    entityId: string,
    decision: "approved" | "revision_requested" | "error_flagged"
  ) {
    setBusy(true);
    setNotice(null);
    const res = await fetch("/api/admin/moderation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        entityType,
        entityId,
        decision,
        comment: comment || "Reviewed in Moderation Queue",
        errorsDetectedCount: decision === "error_flagged" || decision === "revision_requested" ? 1 : 0,
      }),
    });
    const out = await res.json();
    setBusy(false);
    if (!res.ok) {
      setNotice(`Error: ${out.error}`);
      return;
    }
    setNotice(`Recorded '${decision}' for ${entityType}:${entityId} (publication unchanged).`);
    setComment("");
    await refresh();
  }

  const k = data.counts;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-bold text-[#0f1d30]">{c.title}</h1>
        <p className="mt-1 text-sm text-[#46566b]">{c.subtitle}</p>
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-[#c08a2b]/40 bg-[#c08a2b]/10 p-3 text-xs text-[#0f1d30]">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#966819]" />
        <span>{c.policyNote}</span>
      </div>

      {notice && (
        <div className="rounded-xl border border-[#e5decb] bg-white px-4 py-2 text-xs text-[#0f1d30]">
          {notice}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          [c.kpiOpen, k.openReports],
          [c.kpiOverdue, k.overdueReports],
          [c.kpiCandidates, k.pendingCandidates],
          [c.kpiPersons, k.pendingPersons],
          [c.kpiBacklog, k.factCheckBacklog],
          [c.kpiPostPub, k.postPubCorrections],
        ].map(([lbl, val]) => (
          <div key={String(lbl)} className="rounded-xl border border-[#e5decb] bg-white p-3.5">
            <div className="text-[11px] text-[#46566b]">{lbl}</div>
            <div className="mt-1 font-serif text-2xl font-bold text-[#0f1d30]">{val}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 border-b border-[#e5decb] pb-2">
        {(
          [
            ["queue", c.tabQueue],
            ["perf", c.tabPerf],
            ["reviews", c.tabReviews],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-medium ${
              tab === id ? "bg-[#0f1d30] text-white" : "text-[#46566b] hover:bg-[#e5decb]/40"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "queue" && (
        <div className="space-y-4">
          <input
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder={c.commentPh}
            aria-label={c.commentPh}
            className="w-full rounded-xl border border-[#e5decb] bg-white px-3.5 py-2 text-xs"
          />

          <div className="rounded-2xl border border-[#e5decb] bg-white p-4 space-y-3">
            <div className="flex items-center gap-2 font-serif text-base font-bold text-[#0f1d30]">
              <Flag className="h-4 w-4 text-[#966819]" />
              {c.secReports} ({data.reports.length})
            </div>
            {data.reports.length === 0 ? (
              <p className="text-xs text-[#46566b]">{c.emptyReports}</p>
            ) : (
              <div className="space-y-2">
                {data.reports.map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e5decb]/80 bg-[#f9f7f2]/50 p-3 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-[#0f1d30]">
                        {r.entityType}:{r.entityId} · <span className="text-[#966819]">{r.reason}</span>
                      </div>
                      <div className="text-[#46566b]">{r.message}</div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => resolveReport(r.id, "resolved")}
                        className="rounded-lg bg-emerald-700 px-2.5 py-1 text-[11px] text-white"
                      >
                        {c.resolve}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => resolveReport(r.id, "dismissed")}
                        className="rounded-lg border border-[#e5decb] px-2.5 py-1 text-[11px] text-[#46566b]"
                      >
                        {c.dismiss}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-[#e5decb] bg-white p-4 space-y-3">
            <div className="flex items-center gap-2 font-serif text-base font-bold text-[#0f1d30]">
              <AlertTriangle className="h-4 w-4 text-[#966819]" />
              {c.secPersons} ({data.persons.length})
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-xs">
                <thead className="border-b border-[#e5decb] text-[#46566b]">
                  <tr>
                    <th className="py-2">ID</th>
                    <th className="py-2">Name</th>
                    <th className="py-2">Era</th>
                    <th className="py-2">Verification</th>
                    <th className="py-2">Publication</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e5decb]/50">
                  {data.persons.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2 font-mono text-[11px]">{p.id}</td>
                      <td className="py-2 font-medium text-[#0f1d30]">{p.fullName}</td>
                      <td className="py-2 text-[#46566b]">{p.era}</td>
                      <td className="py-2">{p.verificationStatus}</td>
                      <td className="py-2">{p.publicationStatus}</td>
                      <td className="py-2 text-right space-x-1">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => submitDecision("person", p.id, "revision_requested")}
                          className="rounded border border-amber-300 px-2 py-0.5 text-[11px] text-amber-800"
                        >
                          {c.requestRev}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => submitDecision("person", p.id, "error_flagged")}
                          className="rounded border border-red-200 px-2 py-0.5 text-[11px] text-red-700"
                        >
                          {c.flagError}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => submitDecision("person", p.id, "approved")}
                          className="rounded bg-[#0f1d30] px-2 py-0.5 text-[11px] text-white"
                        >
                          {c.approveReview}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-2xl border border-[#e5decb] bg-white p-4 space-y-3">
            <div className="font-serif text-base font-bold text-[#0f1d30]">
              {c.secCandidates} ({data.candidates.length})
            </div>
            {data.candidates.length === 0 ? (
              <p className="text-xs text-[#46566b]">{c.emptyQueue}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[600px] text-left text-xs">
                  <thead className="border-b border-[#e5decb] text-[#46566b]">
                    <tr>
                      <th className="py-2">ID</th>
                      <th className="py-2">Title</th>
                      <th className="py-2">Format</th>
                      <th className="py-2">Status</th>
                      <th className="py-2">Score</th>
                      <th className="py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e5decb]/50">
                    {data.candidates.map((cand) => (
                      <tr key={cand.candidateId}>
                        <td className="py-2 font-mono text-[11px]">{cand.candidateId}</td>
                        <td className="py-2 font-medium text-[#0f1d30]">{cand.title}</td>
                        <td className="py-2 font-mono">{cand.format}</td>
                        <td className="py-2">{cand.editorialStatus}</td>
                        <td className="py-2">{cand.qualityScore}</td>
                        <td className="py-2 text-right space-x-1">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => submitDecision("game_candidate", cand.candidateId, "revision_requested")}
                            className="rounded border border-amber-300 px-2 py-0.5 text-[11px] text-amber-800"
                          >
                            {c.requestRev}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => submitDecision("game_candidate", cand.candidateId, "error_flagged")}
                            className="rounded border border-red-200 px-2 py-0.5 text-[11px] text-red-700"
                          >
                            {c.flagError}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => submitDecision("game_candidate", cand.candidateId, "approved")}
                            className="rounded bg-[#0f1d30] px-2 py-0.5 text-[11px] text-white"
                          >
                            {c.approveReview}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-[#e5decb] bg-white p-4 space-y-3">
              <div className="font-serif text-base font-bold text-[#0f1d30]">
                {c.secVisuals} ({data.visuals.length})
              </div>
              {data.visuals.length === 0 ? (
                <p className="text-xs text-[#46566b]">{c.emptyQueue}</p>
              ) : (
                <div className="space-y-2">
                  {data.visuals.map((v) => (
                    <div
                      key={v.assetId}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e5decb]/70 p-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-mono text-[11px] text-[#46566b]">{v.assetId} · {v.moderationStatus}</div>
                        <div className="truncate font-medium text-[#0f1d30]">{v.title}</div>
                      </div>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => submitDecision("visual_asset", v.assetId, "revision_requested")}
                          className="rounded border border-amber-300 px-2 py-0.5 text-[11px] text-amber-800"
                        >
                          {c.requestRev}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => submitDecision("visual_asset", v.assetId, "error_flagged")}
                          className="rounded border border-red-200 px-2 py-0.5 text-[11px] text-red-700"
                        >
                          {c.flagError}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => submitDecision("visual_asset", v.assetId, "approved")}
                          className="rounded bg-[#0f1d30] px-2 py-0.5 text-[11px] text-white"
                        >
                          {c.approveReview}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-[#e5decb] bg-white p-4 space-y-3">
              <div className="font-serif text-base font-bold text-[#0f1d30]">
                {c.secAudio} ({data.audio.length})
              </div>
              {data.audio.length === 0 ? (
                <p className="text-xs text-[#46566b]">{c.emptyQueue}</p>
              ) : (
                <div className="space-y-2">
                  {data.audio.map((a) => (
                    <div
                      key={a.assetId}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e5decb]/70 p-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-mono text-[11px] text-[#46566b]">{a.assetId} · {a.licenseStatus}</div>
                        <div className="truncate font-medium text-[#0f1d30]">{a.title}</div>
                      </div>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => submitDecision("audio_asset", a.assetId, "revision_requested")}
                          className="rounded border border-amber-300 px-2 py-0.5 text-[11px] text-amber-800"
                        >
                          {c.requestRev}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => submitDecision("audio_asset", a.assetId, "error_flagged")}
                          className="rounded border border-red-200 px-2 py-0.5 text-[11px] text-red-700"
                        >
                          {c.flagError}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => submitDecision("audio_asset", a.assetId, "approved")}
                          className="rounded bg-[#0f1d30] px-2 py-0.5 text-[11px] text-white"
                        >
                          {c.approveReview}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === "perf" && (
        <div className="rounded-2xl border border-[#e5decb] bg-white p-4 space-y-3">
          <div className="flex items-center gap-2 font-serif text-base font-bold text-[#0f1d30]">
            <Users className="h-4 w-4 text-[#966819]" />
            {c.tabPerf}
          </div>
          <p className="text-xs text-[#46566b]">{data.teamPerformance.evaluationNote}</p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead className="border-b border-[#e5decb] text-[#46566b]">
                <tr>
                  <th className="py-2">Reviewer</th>
                  <th className="py-2">Total Reviews</th>
                  <th className="py-2">Avg Duration (s)</th>
                  <th className="py-2">Errors Caught</th>
                  <th className="py-2">Revisions</th>
                  <th className="py-2">Post-Pub Fixes</th>
                  <th className="py-2">Approved</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5decb]/50">
                {data.teamPerformance.moderators.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-[#46566b]">
                      {c.emptyPerf}
                    </td>
                  </tr>
                ) : (
                  data.teamPerformance.moderators.map((m) => (
                    <tr key={m.reviewerUserId}>
                      <td className="py-2 font-medium text-[#0f1d30]">{m.reviewerName}</td>
                      <td className="py-2">{m.totalReviews}</td>
                      <td className="py-2">{m.avgReviewSeconds ?? "—"}</td>
                      <td className="py-2 font-semibold text-[#966819]">{m.errorsDetected}</td>
                      <td className="py-2">{m.revisionsRequested}</td>
                      <td className="py-2">{m.postPubCorrections}</td>
                      <td className="py-2">{m.approved}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "reviews" && (
        <div className="rounded-2xl border border-[#e5decb] bg-white p-4 space-y-2">
          {data.recentReviews.length === 0 ? (
            <p className="text-xs text-[#46566b]">{c.emptyReviews}</p>
          ) : (
            data.recentReviews.map((rv) => (
              <div
                key={rv.id}
                className="flex items-start gap-2 rounded-lg border border-[#e5decb]/60 px-3 py-2 text-xs"
              >
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 text-[#966819]" />
                <div>
                  <div className="font-medium text-[#0f1d30]">
                    {rv.reviewerName} · {rv.decision} · {rv.entityType}:{rv.entityId}
                  </div>
                  {rv.comment && <div className="text-[#46566b]">{rv.comment}</div>}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
