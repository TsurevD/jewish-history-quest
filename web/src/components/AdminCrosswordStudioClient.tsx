"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  GitCompare,
  Monitor,
  Plus,
  RefreshCw,
  Save,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Trash2,
  XCircle,
} from "lucide-react";
import { useAdminI18n } from "@/components/AdminI18nProvider";
import type {
  CrosswordSourceRef,
  CrosswordStudioPayload,
  CrosswordStudioValidationReport,
  CrosswordWordInput,
  listCrosswordStudioOverview,
} from "@/lib/crossword-studio-service";

type OverviewData = Awaited<ReturnType<typeof listCrosswordStudioOverview>>;

interface DiffSummary {
  left: { candidateId: string; version: number; title: string; score: number };
  right: { candidateId: string; version: number; title: string; score: number };
  summary: {
    titleChanged: boolean;
    dimensionsChanged: boolean;
    difficultyChanged: boolean;
    sourceCountDelta: number;
    added: string[];
    removed: string[];
    changed: Array<{ slotId: string; changes: string[] }>;
  };
}

interface Props {
  initialOverview: OverviewData;
  canGenerate: boolean;
  canReview: boolean;
  canVerifyHistory: boolean;
  canPublish: boolean;
}

const COPY = {
  ru: {
    title: "Crossword Studio",
    subtitle:
      "Ручной редактор сеток, детерминированная CSP-генерация, 10 автопроверок и контроль первоисточников.",
    aiBanner:
      "Уверенность AI ≠ историческая верификация. Для публикации обязательны прохождение всех блокирующих проверок, источники и отдельное подтверждение человеком.",
    classicBtn: "Загрузить выпуск №1 (шаблон)",
    newBtn: "Новый кроссворд",
    genBtn: "Сгенерировать (CSP)",
    checkBtn: "Запустить 10 проверок",
    saveBtn: "Сохранить новую версию",
    tabEditor: "Редактор и сетка",
    tabList: "Черновики и версии",
    tabGenerate: "Генератор CSP / AI",
    previewDesktop: "Десктоп",
    previewMobile: "Мобильный 390px",
    wordsTitle: "Слова и подсказки",
    addWord: "Добавить слово",
    sourcesTitle: "Исторические источники",
    addSource: "Добавить источник",
    checksTitle: "10 автоматических проверок",
    reviewTitle: "Модерация и публикация",
    approve: "Одобрить",
    verifyHistory: "Подтвердить историю",
    revise: "На доработку",
    reject: "Отклонить",
    publish: "Опубликовать",
    compareBtn: "Сравнить версии",
    notePlaceholder: "Комментарий модератора (мин. 3 символа для отклонения/доработки)...",
    emptyDrafts: "Черновиков пока нет. Загрузите выпуск №1 или сгенерируйте первый CSP-кроссворд.",
    statTotal: "Всего версий",
    statApproved: "Одобрено",
    statRevision: "На доработке",
    statPublished: "Опубликовано",
  },
  en: {
    title: "Crossword Studio",
    subtitle:
      "Manual grid editor, deterministic CSP generator, 10 automated checks, and historical source governance.",
    aiBanner:
      "AI confidence ≠ historical verification. Publishing requires passing blocking checks, supporting sources, and explicit human review.",
    classicBtn: "Load Classic Issue #1",
    newBtn: "New Crossword",
    genBtn: "Generate (CSP)",
    checkBtn: "Run 10 Checks",
    saveBtn: "Save New Version",
    tabEditor: "Editor & Grid",
    tabList: "Drafts & Versions",
    tabGenerate: "CSP / AI Generator",
    previewDesktop: "Desktop",
    previewMobile: "Mobile 390px",
    wordsTitle: "Words & Clues",
    addWord: "Add word",
    sourcesTitle: "Historical Sources",
    addSource: "Add source",
    checksTitle: "10 Automated Checks",
    reviewTitle: "Moderation & Publish",
    approve: "Approve",
    verifyHistory: "Verify History",
    revise: "Request Revision",
    reject: "Reject",
    publish: "Publish",
    compareBtn: "Compare Versions",
    notePlaceholder: "Reviewer note (min 3 chars for reject/revise)...",
    emptyDrafts: "No drafts yet. Load Issue #1 or generate your first deterministic CSP crossword.",
    statTotal: "Total Versions",
    statApproved: "Approved",
    statRevision: "Needs Revision",
    statPublished: "Published",
  },
};

function createEmptyPayload(): CrosswordStudioPayload {
  return {
    title: "Новый исторический кроссворд",
    theme: "jewish_history",
    language: "ru",
    difficulty: 3,
    rows: 11,
    cols: 11,
    words: [
      {
        id: "H1",
        number: 1,
        dir: "H",
        row: 5,
        col: 2,
        answer: "МЕНОРА",
        clue: "Семисвечник, один из древнейших символов еврейской традиции.",
        fact: "Находилась в Иерусалимском Храме.",
      },
      {
        id: "V2",
        number: 2,
        dir: "V",
        row: 4,
        col: 3,
        answer: "СЕДЕР",
        clue: "Праздничная пасхальная трапеза с чтением Агады.",
        fact: "Проводится вечером 15 нисана.",
      },
    ],
    sources: [],
    notes: "",
    aiConfidence: null,
  };
}

function buildGridMatrix(payload: CrosswordStudioPayload) {
  const rows = Math.max(1, Math.min(25, payload.rows));
  const cols = Math.max(1, Math.min(25, payload.cols));
  const grid: Array<Array<{ letter: string; number?: number; count: number; conflict: boolean }>> =
    Array.from({ length: rows }, () =>
      Array.from({ length: cols }, () => ({ letter: "", count: 0, conflict: false }))
    );

  for (const w of payload.words) {
    const chars = Array.from(w.answer.trim().toUpperCase());
    if (w.row >= 0 && w.row < rows && w.col >= 0 && w.col < cols && w.number) {
      grid[w.row][w.col].number = w.number;
    }
    chars.forEach((ch, idx) => {
      const r = w.row + (w.dir === "V" ? idx : 0);
      const c = w.col + (w.dir === "H" ? idx : 0);
      if (r < 0 || r >= rows || c < 0 || c >= cols) return;
      const cell = grid[r][c];
      if (cell.count > 0 && cell.letter !== ch) cell.conflict = true;
      cell.letter = ch;
      cell.count += 1;
    });
  }
  return grid;
}

export function AdminCrosswordStudioClient({
  initialOverview,
  canGenerate,
  canReview,
  canVerifyHistory,
  canPublish,
}: Props) {
  const { locale } = useAdminI18n();
  const c = COPY[locale];

  const [overview, setOverview] = useState<OverviewData>(initialOverview);
  const [tab, setTab] = useState<"editor" | "list" | "generate">("list");
  const [previewMode, setPreviewMode] = useState<"desktop" | "mobile">("desktop");
  const [payload, setPayload] = useState<CrosswordStudioPayload>(createEmptyPayload());
  const [activeCandidateId, setActiveCandidateId] = useState<string | null>(null);
  const [activeStatus, setActiveStatus] = useState<string | null>(null);
  const [validation, setValidation] = useState<CrosswordStudioValidationReport | null>(null);
  const [reviewNote, setReviewNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  // Generator state
  const [genSeed, setGenSeed] = useState(2026);
  const [genSize, setGenSize] = useState(13);
  const [genWords, setGenWords] = useState(7);
  const [genDifficulty, setGenDifficulty] = useState<1 | 2 | 3 | 4 | 5>(3);
  const [genTitle, setGenTitle] = useState("");
  const [genUseAi, setGenUseAi] = useState(false);

  // Compare state
  const [cmpA, setCmpA] = useState("");
  const [cmpB, setCmpB] = useState("");
  const [diff, setDiff] = useState<DiffSummary | null>(null);

  const grid = buildGridMatrix(payload);

  async function refreshOverview() {
    const res = await fetch("/api/admin/crossword-studio");
    if (res.ok) setOverview(await res.json());
  }

  async function loadClassic() {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/crossword-studio?seed=classic");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Load failed");
      setPayload(data.payload);
      setValidation(data.validation);
      setActiveCandidateId(null);
      setActiveStatus("draft");
      setTab("editor");
      setNotice({ kind: "ok", text: "Loaded CLASSIC_CROSSWORD_PUZZLE into editor." });
    } catch (e) {
      setNotice({ kind: "err", text: e instanceof Error ? e.message : "Error" });
    } finally {
      setBusy(false);
    }
  }

  async function openCandidate(candidateId: string) {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/crossword-studio/${candidateId}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Open failed");
      setPayload(data.payload);
      setValidation(data.validation);
      setActiveCandidateId(data.candidateId);
      setActiveStatus(data.editorialStatus);
      setTab("editor");
    } catch (e) {
      setNotice({ kind: "err", text: e instanceof Error ? e.message : "Error" });
    } finally {
      setBusy(false);
    }
  }

  async function runChecks() {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/crossword-studio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, mode: "check" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Check failed");
      setValidation(data.validation);
    } catch (e) {
      setNotice({ kind: "err", text: e instanceof Error ? e.message : "Error" });
    } finally {
      setBusy(false);
    }
  }

  async function saveDraft() {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/crossword-studio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, mode: "manual" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Save failed");
      setActiveCandidateId(data.candidateId);
      setActiveStatus(data.editorialStatus);
      setValidation(data.validation);
      setPayload((p) => ({ ...p, gameId: data.gameId }));
      await refreshOverview();
      setNotice({
        kind: "ok",
        text: `Saved ${data.gameId} v${data.version} (${data.candidateId})`,
      });
    } catch (e) {
      setNotice({ kind: "err", text: e instanceof Error ? e.message : "Error" });
    } finally {
      setBusy(false);
    }
  }

  async function generateCsp() {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/crossword-studio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "generate",
          seed: genSeed,
          size: genSize,
          targetWords: genWords,
          difficulty: genDifficulty,
          title: genTitle || undefined,
          useAiClueAssist: genUseAi,
          explicitApprovePaid: false,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Generate failed");
      await refreshOverview();
      await openCandidate(data.candidateId);
      setNotice({
        kind: "ok",
        text: `Generated ${data.gameId} v${data.version}.${data.aiGateNotice ? ` ${data.aiGateNotice}` : ""}`,
      });
    } catch (e) {
      setNotice({ kind: "err", text: e instanceof Error ? e.message : "Error" });
    } finally {
      setBusy(false);
    }
  }

  async function handleReview(
    action: "approve" | "verify_history" | "reject" | "revise" | "publish"
  ) {
    if (!activeCandidateId) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/crossword-studio/${activeCandidateId}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, note: reviewNote }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Action denied");
      if (action !== "publish") {
        setActiveStatus(data.editorialStatus ?? activeStatus);
      }
      await refreshOverview();
      setNotice({ kind: "ok", text: `Action '${action}' completed.` });
    } catch (e) {
      setNotice({ kind: "err", text: e instanceof Error ? e.message : "Error" });
    } finally {
      setBusy(false);
    }
  }

  async function runCompare() {
    if (!cmpA || !cmpB) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/admin/crossword-studio/compare?a=${encodeURIComponent(cmpA)}&b=${encodeURIComponent(cmpB)}`
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Compare failed");
      setDiff(data);
    } catch (e) {
      setNotice({ kind: "err", text: e instanceof Error ? e.message : "Error" });
    } finally {
      setBusy(false);
    }
  }

  function updateWord(idx: number, patch: Partial<CrosswordWordInput>) {
    setPayload((p) => ({
      ...p,
      words: p.words.map((w, i) => (i === idx ? { ...w, ...patch } : w)),
    }));
  }

  function updateSource(idx: number, patch: Partial<CrosswordSourceRef>) {
    setPayload((p) => ({
      ...p,
      sources: p.sources.map((s, i) => (i === idx ? { ...s, ...patch } : s)),
    }));
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl font-bold text-[#0f1d30]">{c.title}</h1>
          <p className="mt-1 text-sm text-[#46566b]">{c.subtitle}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={loadClassic}
            disabled={busy}
            className="rounded-lg border border-[#e5decb] bg-white px-3 py-2 text-xs font-medium text-[#0f1d30] hover:bg-[#f9f7f2]"
          >
            {c.classicBtn}
          </button>
          <button
            type="button"
            onClick={() => {
              setPayload(createEmptyPayload());
              setActiveCandidateId(null);
              setActiveStatus(null);
              setValidation(null);
              setTab("editor");
            }}
            className="rounded-lg bg-[#0f1d30] px-3 py-2 text-xs font-medium text-white hover:bg-[#1a2e4a]"
          >
            <Plus className="mr-1 inline h-3.5 w-3.5" />
            {c.newBtn}
          </button>
        </div>
      </div>

      <div className="flex items-start gap-3 rounded-xl border border-[#c08a2b]/40 bg-[#c08a2b]/10 p-3.5 text-xs text-[#0f1d30]">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#966819]" />
        <span>{c.aiBanner}</span>
      </div>

      {notice && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-medium ${
            notice.kind === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-800"
          }`}
        >
          {notice.text}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          [c.statTotal, overview.counts.totalCandidates],
          [c.statApproved, overview.counts.approved],
          [c.statRevision, overview.counts.needsRevision],
          [c.statPublished, overview.counts.published],
        ].map(([label, val]) => (
          <div key={String(label)} className="rounded-xl border border-[#e5decb] bg-white p-4">
            <div className="text-xs text-[#46566b]">{label}</div>
            <div className="mt-1 font-serif text-2xl font-bold text-[#0f1d30]">{val}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 border-b border-[#e5decb] pb-2">
        {(
          [
            ["list", c.tabList],
            ["editor", c.tabEditor],
            ["generate", c.tabGenerate],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
              tab === id
                ? "bg-[#0f1d30] text-white"
                : "text-[#46566b] hover:bg-[#e5decb]/40"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "list" && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#e5decb] bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-[#966819]">
                  {overview.classicIssue.gameId}
                </div>
                <div className="font-serif text-base font-bold text-[#0f1d30]">
                  {overview.classicIssue.title}
                </div>
                <div className="text-xs text-[#46566b]">
                  {overview.classicIssue.rows}×{overview.classicIssue.cols} ·{" "}
                  {overview.classicIssue.wordCount} words · {overview.classicIssue.provenanceStatus}
                </div>
              </div>
              <button
                type="button"
                onClick={loadClassic}
                className="rounded-lg border border-[#c08a2b] px-3 py-1.5 text-xs font-medium text-[#966819] hover:bg-[#c08a2b]/10"
              >
                {c.classicBtn}
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#e5decb] bg-white">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead className="border-b border-[#e5decb] bg-[#f9f7f2] text-[#46566b]">
                <tr>
                  <th className="px-4 py-2.5">Game / Version</th>
                  <th className="px-4 py-2.5">Title</th>
                  <th className="px-4 py-2.5">Score</th>
                  <th className="px-4 py-2.5">Sources</th>
                  <th className="px-4 py-2.5">Editorial</th>
                  <th className="px-4 py-2.5">Publication</th>
                  <th className="px-4 py-2.5"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5decb]/60">
                {overview.candidates.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-[#46566b]">
                      {c.emptyDrafts}
                    </td>
                  </tr>
                ) : (
                  overview.candidates.map((row) => (
                    <tr key={row.candidateId} className="hover:bg-[#f9f7f2]/60">
                      <td className="px-4 py-2.5 font-mono text-[11px] text-[#0f1d30]">
                        {row.gameId} <span className="text-[#966819]">v{row.version}</span>
                      </td>
                      <td className="px-4 py-2.5 font-medium text-[#0f1d30]">{row.title}</td>
                      <td className="px-4 py-2.5">{Math.round(row.qualityScore)}</td>
                      <td className="px-4 py-2.5">
                        {row.sourceCount} ({row.historicalVerificationStatus})
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="rounded-full bg-[#f9f7f2] px-2 py-0.5 text-[11px] text-[#0f1d30]">
                          {row.editorialStatus}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">{row.publicationStatus}</td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => openCandidate(row.candidateId)}
                          className="rounded border border-[#e5decb] px-2.5 py-1 text-[11px] font-medium text-[#0f1d30] hover:bg-[#f9f7f2]"
                        >
                          Open
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {overview.candidates.length >= 2 && (
            <div className="rounded-xl border border-[#e5decb] bg-white p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#0f1d30]">
                <GitCompare className="h-4 w-4 text-[#966819]" />
                {c.compareBtn}
              </div>
              <div className="flex flex-wrap gap-2">
                <select
                  value={cmpA}
                  onChange={(e) => setCmpA(e.target.value)}
                  className="rounded-lg border border-[#e5decb] px-2.5 py-1.5 text-xs"
                >
                  <option value="">Version A…</option>
                  {overview.candidates.map((row) => (
                    <option key={row.candidateId} value={row.candidateId}>
                      {row.gameId} v{row.version}
                    </option>
                  ))}
                </select>
                <select
                  value={cmpB}
                  onChange={(e) => setCmpB(e.target.value)}
                  className="rounded-lg border border-[#e5decb] px-2.5 py-1.5 text-xs"
                >
                  <option value="">Version B…</option>
                  {overview.candidates.map((row) => (
                    <option key={row.candidateId} value={row.candidateId}>
                      {row.gameId} v{row.version}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={runCompare}
                  disabled={!cmpA || !cmpB || busy}
                  className="rounded-lg bg-[#0f1d30] px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
                >
                  {c.compareBtn}
                </button>
              </div>
              {diff && (
                <div className="rounded-lg bg-[#f9f7f2] p-3 text-xs space-y-1">
                  <div className="font-semibold text-[#0f1d30]">
                    v{diff.left.version} ({diff.left.score}) → v{diff.right.version} ({diff.right.score})
                  </div>
                  <div>Added: {diff.summary.added.length} · Removed: {diff.summary.removed.length} · Changed: {diff.summary.changed.length}</div>
                  {diff.summary.changed.map((ch) => (
                    <div key={ch.slotId} className="text-[#46566b]">
                      <span className="font-mono">{ch.slotId}</span>: {ch.changes.join(", ")}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {tab === "generate" && (
        <div className="max-w-xl rounded-2xl border border-[#e5decb] bg-white p-6 space-y-4">
          <div className="flex items-center gap-2 font-serif text-lg font-bold text-[#0f1d30]">
            <Sparkles className="h-5 w-5 text-[#966819]" />
            {c.tabGenerate}
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-[#46566b]">Seed</span>
              <input
                type="number"
                value={genSeed}
                onChange={(e) => setGenSeed(Number(e.target.value) || 1)}
                className="w-full rounded-lg border border-[#e5decb] px-3 py-2"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#46566b]">Grid size (9–17)</span>
              <input
                type="number"
                min={9}
                max={17}
                value={genSize}
                onChange={(e) => setGenSize(Number(e.target.value) || 13)}
                className="w-full rounded-lg border border-[#e5decb] px-3 py-2"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#46566b]">Target words (3–12)</span>
              <input
                type="number"
                min={3}
                max={12}
                value={genWords}
                onChange={(e) => setGenWords(Number(e.target.value) || 7)}
                className="w-full rounded-lg border border-[#e5decb] px-3 py-2"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#46566b]">Difficulty (1–5)</span>
              <select
                value={genDifficulty}
                onChange={(e) => setGenDifficulty(Number(e.target.value) as 1 | 2 | 3 | 4 | 5)}
                className="w-full rounded-lg border border-[#e5decb] px-3 py-2"
              >
                {[1, 2, 3, 4, 5].map((d) => (
                  <option key={d} value={d}>
                    D{d}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="block space-y-1 text-xs">
            <span className="text-[#46566b]">Title (optional)</span>
            <input
              type="text"
              value={genTitle}
              onChange={(e) => setGenTitle(e.target.value)}
              className="w-full rounded-lg border border-[#e5decb] px-3 py-2"
            />
          </label>
          <label className="flex items-center gap-2 text-xs text-[#46566b]">
            <input
              type="checkbox"
              checked={genUseAi}
              onChange={(e) => setGenUseAi(e.target.checked)}
            />
            Request optional AI clue assist (strictly blocked unless 4-way paid gate is approved)
          </label>
          <button
            type="button"
            onClick={generateCsp}
            disabled={!canGenerate || busy}
            className="rounded-lg bg-[#0f1d30] px-4 py-2.5 text-xs font-medium text-white disabled:opacity-50"
          >
            {c.genBtn}
          </button>
          {!canGenerate && (
            <p className="text-[11px] text-amber-700">
              Requires <code>crossword:generate</code> permission.
            </p>
          )}
        </div>
      )}

      {tab === "editor" && (
        <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#e5decb] bg-white p-4 space-y-3">
              <div className="grid gap-3 sm:grid-cols-2 text-xs">
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-[#46566b]">Title</span>
                  <input
                    value={payload.title}
                    onChange={(e) => setPayload((p) => ({ ...p, title: e.target.value }))}
                    className="w-full rounded-lg border border-[#e5decb] px-3 py-2"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#46566b]">Rows</span>
                  <input
                    type="number"
                    min={5}
                    max={25}
                    value={payload.rows}
                    onChange={(e) => setPayload((p) => ({ ...p, rows: Number(e.target.value) || 11 }))}
                    className="w-full rounded-lg border border-[#e5decb] px-3 py-2"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#46566b]">Cols</span>
                  <input
                    type="number"
                    min={5}
                    max={25}
                    value={payload.cols}
                    onChange={(e) => setPayload((p) => ({ ...p, cols: Number(e.target.value) || 11 }))}
                    className="w-full rounded-lg border border-[#e5decb] px-3 py-2"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#46566b]">Language</span>
                  <select
                    value={payload.language}
                    onChange={(e) =>
                      setPayload((p) => ({ ...p, language: e.target.value as "ru" | "en" | "he" }))
                    }
                    className="w-full rounded-lg border border-[#e5decb] px-3 py-2"
                  >
                    <option value="ru">RU</option>
                    <option value="en">EN</option>
                    <option value="he">HE</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[#46566b]">Difficulty</span>
                  <select
                    value={payload.difficulty}
                    onChange={(e) =>
                      setPayload((p) => ({
                        ...p,
                        difficulty: Number(e.target.value) as 1 | 2 | 3 | 4 | 5,
                      }))
                    }
                    className="w-full rounded-lg border border-[#e5decb] px-3 py-2"
                  >
                    {[1, 2, 3, 4, 5].map((d) => (
                      <option key={d} value={d}>
                        D{d}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  type="button"
                  onClick={runChecks}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#c08a2b] px-3 py-2 text-xs font-medium text-[#966819] hover:bg-[#c08a2b]/10"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {c.checkBtn}
                </button>
                <button
                  type="button"
                  onClick={saveDraft}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0f1d30] px-3 py-2 text-xs font-medium text-white hover:bg-[#1a2e4a]"
                >
                  <Save className="h-3.5 w-3.5" />
                  {c.saveBtn}
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-[#e5decb] bg-white p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-base font-bold text-[#0f1d30]">{c.wordsTitle}</h2>
                <button
                  type="button"
                  onClick={() =>
                    setPayload((p) => ({
                      ...p,
                      words: [
                        ...p.words,
                        {
                          id: `H${p.words.length + 1}`,
                          number: p.words.length + 1,
                          dir: "H",
                          row: 0,
                          col: 0,
                          answer: "",
                          clue: "",
                          fact: "",
                        },
                      ],
                    }))
                  }
                  className="rounded border border-[#e5decb] px-2.5 py-1 text-xs font-medium text-[#0f1d30]"
                >
                  + {c.addWord}
                </button>
              </div>
              <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
                {payload.words.map((w, idx) => (
                  <div
                    key={`${w.id ?? idx}-${idx}`}
                    className="rounded-xl border border-[#e5decb]/80 bg-[#f9f7f2]/50 p-3 space-y-2 text-xs"
                  >
                    <div className="grid grid-cols-5 gap-2">
                      <select
                        value={w.dir}
                        onChange={(e) => updateWord(idx, { dir: e.target.value as "H" | "V" })}
                        className="rounded border border-[#e5decb] bg-white px-2 py-1"
                      >
                        <option value="H">H →</option>
                        <option value="V">V ↓</option>
                      </select>
                      <input
                        type="number"
                        value={w.row}
                        onChange={(e) => updateWord(idx, { row: Number(e.target.value) || 0 })}
                        placeholder="row"
                        className="rounded border border-[#e5decb] bg-white px-2 py-1"
                      />
                      <input
                        type="number"
                        value={w.col}
                        onChange={(e) => updateWord(idx, { col: Number(e.target.value) || 0 })}
                        placeholder="col"
                        className="rounded border border-[#e5decb] bg-white px-2 py-1"
                      />
                      <input
                        value={w.answer}
                        onChange={(e) => updateWord(idx, { answer: e.target.value })}
                        placeholder="ANSWER"
                        className="col-span-2 rounded border border-[#e5decb] bg-white px-2 py-1 font-mono uppercase"
                      />
                    </div>
                    <div className="flex gap-2">
                      <input
                        value={w.clue}
                        onChange={(e) => updateWord(idx, { clue: e.target.value })}
                        placeholder="Clue..."
                        className="flex-1 rounded border border-[#e5decb] bg-white px-2 py-1"
                      />
                      <button
                        type="button"
                        aria-label="Remove word"
                        onClick={() =>
                          setPayload((p) => ({
                            ...p,
                            words: p.words.filter((_, i) => i !== idx),
                          }))
                        }
                        className="rounded border border-red-200 px-2 py-1 text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-[#e5decb] bg-white p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-base font-bold text-[#0f1d30]">{c.sourcesTitle}</h2>
                <button
                  type="button"
                  onClick={() =>
                    setPayload((p) => ({
                      ...p,
                      sources: [
                        ...p.sources,
                        { id: `SRC-${p.sources.length + 1}`, citation: "" },
                      ],
                    }))
                  }
                  className="rounded border border-[#e5decb] px-2.5 py-1 text-xs font-medium text-[#0f1d30]"
                >
                  + {c.addSource}
                </button>
              </div>
              {payload.sources.map((s, idx) => (
                <div key={`${s.id}-${idx}`} className="flex gap-2 text-xs">
                  <input
                    value={s.id}
                    onChange={(e) => updateSource(idx, { id: e.target.value })}
                    className="w-24 rounded border border-[#e5decb] px-2 py-1 font-mono"
                    placeholder="SRC-1"
                  />
                  <input
                    value={s.citation}
                    onChange={(e) => updateSource(idx, { citation: e.target.value })}
                    className="flex-1 rounded border border-[#e5decb] px-2 py-1"
                    placeholder="Author / Archive / URL citation..."
                  />
                  <button
                    type="button"
                    aria-label={locale === "ru" ? "Удалить источник" : "Remove source"}
                    onClick={() =>
                      setPayload((p) => ({
                        ...p,
                        sources: p.sources.filter((_, i) => i !== idx),
                      }))
                    }
                    className="rounded border border-red-200 px-2 py-1 text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            <div className="rounded-2xl border border-[#e5decb] bg-white p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-xs font-semibold text-[#0f1d30]">
                  Grid Preview ({payload.rows}×{payload.cols})
                </div>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => setPreviewMode("desktop")}
                    className={`rounded p-1.5 ${
                      previewMode === "desktop" ? "bg-[#0f1d30] text-white" : "text-[#46566b]"
                    }`}
                  >
                    <Monitor className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMode("mobile")}
                    className={`rounded p-1.5 ${
                      previewMode === "mobile" ? "bg-[#0f1d30] text-white" : "text-[#46566b]"
                    }`}
                  >
                    <Smartphone className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <div
                className={`overflow-x-auto rounded-xl bg-[#f9f7f2] p-3 ${
                  previewMode === "mobile" ? "mx-auto max-w-[340px]" : ""
                }`}
              >
                <div
                  className="mx-auto grid gap-[1px]"
                  style={{
                    gridTemplateColumns: `repeat(${payload.cols}, minmax(${
                      previewMode === "mobile" ? 18 : 24
                    }px, 1fr))`,
                  }}
                >
                  {grid.flatMap((row, r) =>
                    row.map((cell, col) => (
                      <div
                        key={`${r}-${col}`}
                        className={`relative flex aspect-square items-center justify-center text-[10px] font-bold ${
                          cell.count === 0
                            ? "bg-[#0f1d30]/90"
                            : cell.conflict
                              ? "bg-red-500 text-white"
                              : cell.count > 1
                                ? "bg-[#c08a2b]/30 text-[#0f1d30]"
                                : "bg-white text-[#0f1d30]"
                        }`}
                      >
                        {cell.number && (
                          <span className="absolute left-0.5 top-0 text-[7px] font-normal text-[#46566b]">
                            {cell.number}
                          </span>
                        )}
                        {cell.letter}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-[#e5decb] bg-white p-4 space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-base font-bold text-[#0f1d30]">{c.checksTitle}</h2>
                {validation && (
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      validation.blockingPassed
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-red-100 text-red-800"
                    }`}
                  >
                    Score {validation.score}
                  </span>
                )}
              </div>
              {!validation ? (
                <p className="text-xs text-[#46566b]">Click &ldquo;{c.checkBtn}&rdquo; to validate.</p>
              ) : (
                <div className="space-y-1.5">
                  {validation.checks.map((ch) => (
                    <div
                      key={ch.code}
                      className="flex items-start gap-2 rounded-lg border border-[#e5decb]/60 px-2.5 py-1.5 text-xs"
                    >
                      {ch.status === "passed" ? (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      ) : ch.status === "warning" ? (
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                      ) : (
                        <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="font-medium text-[#0f1d30]">
                          {locale === "ru" ? ch.titleRu : ch.titleEn}
                        </div>
                        <div className="text-[11px] text-[#46566b]">{ch.message}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {activeCandidateId && (
              <div className="rounded-2xl border border-[#e5decb] bg-white p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-serif text-base font-bold text-[#0f1d30]">{c.reviewTitle}</h2>
                  <span className="rounded-full bg-[#f9f7f2] px-2 py-0.5 text-[11px] text-[#0f1d30]">
                    {activeStatus}
                  </span>
                </div>
                <textarea
                  value={reviewNote}
                  onChange={(e) => setReviewNote(e.target.value)}
                  placeholder={c.notePlaceholder}
                  rows={2}
                  className="w-full rounded-lg border border-[#e5decb] p-2 text-xs"
                />
                <div className="flex flex-wrap gap-2">
                  {canReview && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleReview("approve")}
                        disabled={busy}
                        className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white"
                      >
                        {c.approve}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReview("revise")}
                        disabled={busy}
                        className="rounded-lg border border-amber-400 px-3 py-1.5 text-xs font-medium text-amber-800"
                      >
                        {c.revise}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReview("reject")}
                        disabled={busy}
                        className="rounded-lg border border-red-300 px-3 py-1.5 text-xs font-medium text-red-700"
                      >
                        {c.reject}
                      </button>
                    </>
                  )}
                  {canVerifyHistory && (
                    <button
                      type="button"
                      onClick={() => handleReview("verify_history")}
                      disabled={busy}
                      className="rounded-lg border border-[#c08a2b] bg-[#fcf5e6] px-3 py-1.5 text-xs font-medium text-[#966819]"
                    >
                      {c.verifyHistory}
                    </button>
                  )}
                  {canPublish && (
                    <button
                      type="button"
                      onClick={() => handleReview("publish")}
                      disabled={busy}
                      className="rounded-lg bg-[#0f1d30] px-3 py-1.5 text-xs font-medium text-white"
                    >
                      {c.publish}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
