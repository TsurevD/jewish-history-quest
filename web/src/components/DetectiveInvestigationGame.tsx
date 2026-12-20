"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  Eye,
  FileText,
  MapPin,
  Maximize2,
  NotebookPen,
  Pin,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
  X,
  XCircle,
} from "lucide-react";
import {
  INVESTIGATION_CASES,
  type CasePhotoEvidence,
} from "@/lib/detective-rebus-data";
import { VISUAL_CLUE_MYSTERIES } from "@/lib/visual-mysteries-data";
import { VisualClueMysteryGame } from "@/components/VisualClueMysteryGame";
import {
  playClickSound,
  playCorrectSound,
  playHintSound,
  playVictorySound,
  playWrongSound,
} from "@/lib/sound-effects";

type BoardTab = "documents" | "photos" | "witnesses" | "verdict";

interface CaseProgress {
  pinnedIds: string[];
  revealedHints: string[];
  visitedTabs: BoardTab[];
  note: string;
  answers: Record<string, number>;
  submitted: boolean;
}

const EMPTY_PROGRESS: CaseProgress = {
  pinnedIds: [],
  revealedHints: [],
  visitedTabs: ["documents"],
  note: "",
  answers: {},
  submitted: false,
};

function getDetectiveRank(correct: number, total: number): string {
  if (correct === total) return "Мастер архива";
  if (correct >= Math.ceil(total * 0.66)) return "Старший следователь";
  return "Стажёр архива";
}

export function DetectiveInvestigationGame({ onExit }: { onExit: () => void }) {
  const [subMode, setSubMode] = useState<"visual" | "cases">("visual");
  const [caseIdx, setCaseIdx] = useState(0);
  const [boardTab, setBoardTab] = useState<BoardTab>("documents");
  const [progressByCase, setProgressByCase] = useState<Record<string, CaseProgress>>({});
  const [showPinboard, setShowPinboard] = useState(true);
  const [zoomedPhoto, setZoomedPhoto] = useState<CasePhotoEvidence | null>(null);

  const cur = INVESTIGATION_CASES[caseIdx];
  const progress = progressByCase[cur.id] ?? EMPTY_PROGRESS;

  const updateCurrent = (updater: (prev: CaseProgress) => CaseProgress) => {
    setProgressByCase((all) => ({
      ...all,
      [cur.id]: updater(all[cur.id] ?? EMPTY_PROGRESS),
    }));
  };

  const totalEvidenceCount =
    cur.documents.length + cur.photos.length + cur.witnesses.length;

  const correctCount = cur.questions.filter(
    (q) => progress.answers[q.id] === q.correctIndex
  ).length;
  const allAnswered = cur.questions.every((q) => progress.answers[q.id] !== undefined);
  const caseSolved = progress.submitted && correctCount === cur.questions.length;
  const clueBonus = Math.min(30, progress.pinnedIds.length * 10);
  const score = progress.submitted ? correctCount * 100 + clueBonus : 0;

  // Cumulative score across all cases
  const totalDetectiveScore = useMemo(() => {
    return INVESTIGATION_CASES.reduce((sum, c) => {
      const p = progressByCase[c.id];
      if (!p || !p.submitted) return sum;
      const right = c.questions.filter((q) => p.answers[q.id] === q.correctIndex).length;
      const bonus = Math.min(30, p.pinnedIds.length * 10);
      return sum + right * 100 + bonus;
    }, 0);
  }, [progressByCase]);

  const solvedCasesCount = useMemo(() => {
    return INVESTIGATION_CASES.filter((c) => {
      const p = progressByCase[c.id];
      if (!p || !p.submitted) return false;
      return c.questions.every((q) => p.answers[q.id] === q.correctIndex);
    }).length;
  }, [progressByCase]);

  // Investigation readiness meter (0-100%)
  const readinessPct = useMemo(() => {
    const tabRatio = progress.visitedTabs.length / 4;
    const hintRatio =
      cur.documents.length > 0
        ? progress.revealedHints.length / cur.documents.length
        : 1;
    const pinRatio = Math.min(1, progress.pinnedIds.length / Math.min(3, totalEvidenceCount));
    const answerRatio =
      cur.questions.length > 0
        ? Object.keys(progress.answers).length / cur.questions.length
        : 0;
    return Math.round((tabRatio * 0.25 + hintRatio * 0.2 + pinRatio * 0.25 + answerRatio * 0.3) * 100);
  }, [progress, cur, totalEvidenceCount]);

  // Build readable pinboard items
  const pinnedEntries = useMemo(() => {
    const items: Array<{ id: string; kind: string; title: string; tab: BoardTab }> = [];
    for (const doc of cur.documents) {
      if (progress.pinnedIds.includes(doc.id)) {
        items.push({ id: doc.id, kind: "Документ", title: doc.title, tab: "documents" });
      }
    }
    for (const ph of cur.photos) {
      if (progress.pinnedIds.includes(ph.id)) {
        items.push({
          id: ph.id,
          kind: ph.isAiReconstruction ? "Реконструкция" : "Архив",
          title: progress.submitted ? ph.captionAfterSolve : ph.captionBeforeSolve,
          tab: "photos",
        });
      }
    }
    for (const w of cur.witnesses) {
      if (progress.pinnedIds.includes(w.id)) {
        items.push({ id: w.id, kind: "Свидетель", title: w.name, tab: "witnesses" });
      }
    }
    return items;
  }, [cur, progress.pinnedIds, progress.submitted]);

  function switchCase(nextIdx: number) {
    playClickSound();
    setCaseIdx(nextIdx);
    setBoardTab("documents");
  }

  function resetCurrentCase() {
    playClickSound();
    setProgressByCase((all) => ({
      ...all,
      [cur.id]: { ...EMPTY_PROGRESS },
    }));
    setBoardTab("documents");
  }

  function switchTab(nextTab: BoardTab) {
    playClickSound();
    setBoardTab(nextTab);
    updateCurrent((prev) => ({
      ...prev,
      visitedTabs: prev.visitedTabs.includes(nextTab)
        ? prev.visitedTabs
        : [...prev.visitedTabs, nextTab],
    }));
  }

  function togglePin(id: string) {
    playClickSound();
    updateCurrent((prev) => ({
      ...prev,
      pinnedIds: prev.pinnedIds.includes(id)
        ? prev.pinnedIds.filter((x) => x !== id)
        : [...prev.pinnedIds, id],
    }));
  }

  function revealDocHint(docId: string) {
    playHintSound();
    updateCurrent((prev) => ({
      ...prev,
      revealedHints: prev.revealedHints.includes(docId)
        ? prev.revealedHints
        : [...prev.revealedHints, docId],
    }));
  }

  function revealAllHints() {
    playHintSound();
    updateCurrent((prev) => ({
      ...prev,
      revealedHints: cur.documents.map((d) => d.id),
    }));
  }

  function submitVerdict() {
    if (!allAnswered) return;
    const right = cur.questions.filter(
      (q) => progress.answers[q.id] === q.correctIndex
    ).length;
    if (right === cur.questions.length) {
      playVictorySound();
    } else if (right > 0) {
      playCorrectSound();
    } else {
      playWrongSound();
    }
    updateCurrent((prev) => ({ ...prev, submitted: true }));
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-5 sm:px-6 sm:py-8">
      {/* SUB-MODE SWITCHER */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#d6c7aa] bg-[#fcf8ef] px-4 py-3 shadow-sm">
        <button
          type="button"
          onClick={() => {
            playClickSound();
            onExit();
          }}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7a4b2a] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Назад к режимам игры
        </button>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              playClickSound();
              setSubMode("visual");
            }}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition ${
              subMode === "visual"
                ? "bg-[#8b3a2b] text-white shadow-sm"
                : "border border-[#d6c7aa] bg-white text-[var(--color-ink)] hover:border-[#8b3a2b]"
            }`}
          >
            <Camera className="h-3.5 w-3.5" />
            Кто я? · Улики по деталям ({VISUAL_CLUE_MYSTERIES.length})
          </button>
          <button
            type="button"
            onClick={() => {
              playClickSound();
              setSubMode("cases");
            }}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition ${
              subMode === "cases"
                ? "bg-[var(--color-ink)] text-white shadow-sm"
                : "border border-[#d6c7aa] bg-white text-[var(--color-ink)] hover:border-[var(--color-ink)]"
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            Архивные дела ({INVESTIGATION_CASES.length})
          </button>
        </div>
      </div>

      {subMode === "visual" ? (
        <VisualClueMysteryGame />
      ) : (
        <>
      {/* ARCHIVAL DOSSIER HEADER */}
      <div className="relative overflow-hidden rounded-3xl border border-[#d6c7aa] bg-[#fcf8ef] p-5 shadow-sm sm:p-6">
        <div className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full border-4 border-dashed border-[#8b3a2b]/10" />

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1 space-y-2">
            <button
              type="button"
              onClick={() => {
                playClickSound();
                onExit();
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7a4b2a] hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Назад к режимам игры
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[var(--color-ink)] px-3 py-0.5 text-xs font-bold tracking-wide text-white">
                {cur.caseNumber}
              </span>
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                {cur.difficulty} · {cur.era}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/80 px-2.5 py-0.5 text-xs font-medium text-[var(--color-ink-muted)] ring-1 ring-[#dfd3bc]">
                <MapPin className="h-3 w-3 text-[#8b3a2b]" />
                {cur.region}
              </span>
              {progress.submitted && (
                <span
                  className={`rotate-[-2deg] rounded border-2 px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wider ${
                    caseSolved
                      ? "border-emerald-700 bg-emerald-50 text-emerald-800"
                      : "border-amber-700 bg-amber-50 text-amber-900"
                  }`}
                >
                  {caseSolved ? "Дело раскрыто" : "На доработку"}
                </span>
              )}
            </div>

            <h1 className="font-display text-2xl font-bold leading-tight text-[var(--color-ink)] sm:text-3xl">
              {cur.title}
            </h1>
            <p className="max-w-3xl text-xs leading-relaxed text-[var(--color-ink-muted)] sm:text-sm">
              {cur.brief}
            </p>
          </div>

          {/* Scoreboard counters */}
          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            <div className="rounded-2xl border border-[#dfd3bc] bg-white px-3.5 py-2 text-center shadow-sm">
              <div className="tabular-nums font-display text-xl font-bold text-[#8b3a2b]">
                {progress.pinnedIds.length}/{totalEvidenceCount}
              </div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
                улик на доске
              </div>
            </div>
            <div className="rounded-2xl border border-[#dfd3bc] bg-white px-3.5 py-2 text-center shadow-sm">
              <div className="tabular-nums font-display text-xl font-bold text-emerald-700">
                {progress.submitted ? `${correctCount}/${cur.questions.length}` : "В работе"}
              </div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
                вердикт
              </div>
            </div>
            <div className="rounded-2xl border border-[#dfd3bc] bg-white px-3.5 py-2 text-center shadow-sm">
              <div className="tabular-nums font-display text-xl font-bold text-[var(--color-brass-dark)]">
                {totalDetectiveScore}
              </div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
                очков ({solvedCasesCount}/{INVESTIGATION_CASES.length})
              </div>
            </div>
          </div>
        </div>

        {/* Investigation Readiness Bar */}
        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-[#e5d9c2] pt-3">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--color-ink-muted)]">
            <Search className="h-3.5 w-3.5 text-[#8b3a2b]" />
            Ход расследования: <strong className="text-[var(--color-ink)]">{readinessPct}%</strong>
          </div>
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#e8dcc5]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#8b3a2b] via-[#c08a2b] to-emerald-600 transition-all duration-300"
              style={{ width: `${readinessPct}%` }}
            />
          </div>
          <span className="text-[11px] font-medium text-[var(--color-ink-muted)]">
            Бонус за улики: <strong className="text-[#8b3a2b]">+{clueBonus} б.</strong> (до +30)
          </span>
        </div>
      </div>

      {/* CASE SWITCHER */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {INVESTIGATION_CASES.map((c, i) => {
            const p = progressByCase[c.id];
            const solved =
              Boolean(p?.submitted) &&
              c.questions.every((q) => p!.answers[q.id] === q.correctIndex);
            const active = i === caseIdx;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => switchCase(i)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "bg-[var(--color-ink)] text-white shadow-sm"
                    : solved
                      ? "border border-emerald-400 bg-emerald-50 text-emerald-900 hover:bg-emerald-100"
                      : "border border-[var(--color-border-warm)] bg-white text-[var(--color-ink)] hover:border-[var(--color-brass)]"
                }`}
              >
                {solved && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />}
                {c.caseNumber}: {c.title.split(":")[0]}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={resetCurrentCase}
          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-border-warm)] bg-white px-3.5 py-1.5 text-xs font-semibold text-[var(--color-ink)] hover:border-[var(--color-brass)]"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Начать дело заново
        </button>
      </div>

      {/* EVIDENCE FOLDER TABS */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {[
            { id: "documents" as BoardTab, label: `Документы (${cur.documents.length})`, icon: FileText },
            { id: "photos" as BoardTab, label: `Фото и улики (${cur.photos.length})`, icon: Camera },
            { id: "witnesses" as BoardTab, label: `Свидетели (${cur.witnesses.length})`, icon: Users },
            {
              id: "verdict" as BoardTab,
              label: `Вынести вердикт (${Object.keys(progress.answers).length}/${cur.questions.length})`,
              icon: ClipboardCheck,
            },
          ].map((t) => {
            const Icon = t.icon;
            const active = boardTab === t.id;
            const visited = progress.visitedTabs.includes(t.id);
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => switchTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-semibold transition sm:text-sm ${
                  active
                    ? "bg-[var(--color-brass-dark)] text-white shadow-sm"
                    : "border border-[var(--color-border-warm)] bg-white text-[var(--color-ink)] hover:border-[var(--color-brass)]"
                }`}
              >
                <Icon className="h-4 w-4" />
                {t.label}
                {!active && visited && (
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" title="Изучено" />
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => {
            playClickSound();
            setShowPinboard((v) => !v);
          }}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#d6c7aa] bg-[#f7efe0] px-3.5 py-2 text-xs font-semibold text-[#6e3a20] hover:bg-[#efe3cd]"
        >
          <Pin className="h-3.5 w-3.5" />
          Доска улик ({pinnedEntries.length})
        </button>
      </div>

      {/* INTERACTIVE CORKBOARD PINBOARD */}
      {showPinboard && (pinnedEntries.length > 0 || progress.note.length > 0 || boardTab === "verdict") && (
        <div className="rounded-3xl border border-[#c9b48f] bg-[#f3ead8] p-4 shadow-inner">
          <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
            <div>
              <div className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#6e3a20]">
                <Pin className="h-3.5 w-3.5 text-[#8b3a2b]" />
                Собранные улики на доске
              </div>
              {pinnedEntries.length === 0 ? (
                <p className="text-xs italic text-[#6e5a44]">
                  Пока ничего не закреплено. Нажмите «Отметить» на любом документе, фото или показании — за каждую улику начислен бонус +10 баллов (до +30).
                </p>
              ) : (
                <div className="relative flex flex-wrap items-center gap-2.5">
                  {pinnedEntries.map((item, idx) => (
                    <div key={item.id} className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => switchTab(item.tab)}
                        className="group relative rounded-xl border border-[#d8caa9] bg-[#fffdf8] px-3 py-2 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-[#8b3a2b]"
                      >
                        <span className="absolute -top-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rounded-full bg-[#b43225] shadow-sm ring-2 ring-white" />
                        <div className="text-[10px] font-bold uppercase tracking-wide text-[#8b3a2b]">
                          {item.kind}
                        </div>
                        <div className="max-w-[190px] truncate text-xs font-semibold text-[var(--color-ink)]">
                          {item.title}
                        </div>
                      </button>
                      {idx < pinnedEntries.length - 1 && (
                        <span className="hidden h-0.5 w-5 bg-[#b43225]/55 sm:inline-block" />
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label
                htmlFor={`note-${cur.id}`}
                className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#6e3a20]"
              >
                <NotebookPen className="h-3.5 w-3.5 text-[#8b3a2b]" />
                Заметка следователя
              </label>
              <textarea
                id={`note-${cur.id}`}
                rows={2}
                value={progress.note}
                onChange={(e) =>
                  updateCurrent((prev) => ({ ...prev, note: e.target.value }))
                }
                placeholder="Запишите вашу версию: кто, когда и почему..."
                className="w-full resize-none rounded-xl border border-[#d8caa9] bg-[#fffdf8] px-3 py-2 text-xs text-[var(--color-ink)] placeholder:text-[var(--color-ink-muted)]/70 focus:border-[#8b3a2b] focus:outline-none"
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: DOCUMENTS */}
      {boardTab === "documents" && (
        <div className="space-y-3">
          {progress.revealedHints.length < cur.documents.length && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={revealAllHints}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7a4b2a] hover:underline"
              >
                <Eye className="h-3.5 w-3.5" />
                Открыть все заметки архивариуса ({progress.revealedHints.length}/{cur.documents.length})
              </button>
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-3">
            {cur.documents.map((doc) => {
              const pinned = progress.pinnedIds.includes(doc.id);
              const hintOpen =
                progress.revealedHints.includes(doc.id) || progress.submitted;
              return (
                <article
                  key={doc.id}
                  className={`relative flex flex-col justify-between rounded-3xl border bg-[#fffdf8] p-5 shadow-sm transition ${
                    pinned
                      ? "border-[#8b3a2b] ring-2 ring-[#8b3a2b]/25"
                      : "border-[var(--color-border-warm)] hover:border-[var(--color-brass)]"
                  }`}
                >
                  {pinned && (
                    <span className="absolute -top-2 left-6 h-4 w-4 rounded-full bg-[#b43225] shadow ring-2 ring-white" />
                  )}

                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full bg-[var(--color-parchment)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--color-brass-dark)]">
                        {doc.archiveTag}
                      </span>
                      <button
                        type="button"
                        onClick={() => togglePin(doc.id)}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                          pinned
                            ? "bg-[#8b3a2b] text-white"
                            : "border border-[var(--color-border-warm)] text-[var(--color-ink-muted)] hover:border-[#8b3a2b] hover:text-[#8b3a2b]"
                        }`}
                      >
                        <Pin className="h-3 w-3" /> {pinned ? "Закреплено" : "Отметить"}
                      </button>
                    </div>

                    <h2 className="mt-3 font-display text-lg font-bold leading-snug text-[var(--color-ink)]">
                      {doc.title}
                    </h2>
                    <div className="mt-0.5 text-[11px] font-medium text-[var(--color-ink-muted)]">
                      {doc.datePlace}
                    </div>
                    <p className="mt-3 border-l-2 border-[#d6c7aa] pl-3 text-xs leading-relaxed text-[var(--color-ink)] sm:text-[13px]">
                      {doc.excerpt}
                    </p>
                  </div>

                  <div className="mt-4">
                    {hintOpen ? (
                      <div className="rounded-2xl border border-amber-200 bg-amber-50/85 p-3 text-[11px] leading-relaxed text-amber-950">
                        <strong className="inline-flex items-center gap-1">
                          <Search className="h-3 w-3 text-amber-700" />
                          Заметка архивариуса:
                        </strong>{" "}
                        {doc.analysisHint}
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => revealDocHint(doc.id)}
                        className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-[#c9b48f] bg-[#f8f2e6] px-3 py-2.5 text-xs font-semibold text-[#6e3a20] transition hover:border-[#8b3a2b] hover:bg-[#f2e6cf]"
                      >
                        <Search className="h-3.5 w-3.5" />
                        Исследовать с лупой архивариуса
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: PHOTOS */}
      {boardTab === "photos" && (
        <div className="grid gap-4 md:grid-cols-2">
          {cur.photos.map((ph) => {
            const pinned = progress.pinnedIds.includes(ph.id);
            return (
              <figure
                key={ph.id}
                className={`overflow-hidden rounded-3xl border bg-[#fffdf8] shadow-sm transition ${
                  pinned
                    ? "border-[#8b3a2b] ring-2 ring-[#8b3a2b]/25"
                    : "border-[var(--color-border-warm)]"
                }`}
              >
                <div className="group relative bg-[#0f1d30]">
                  <img
                    src={ph.imageUrl}
                    alt={progress.submitted ? ph.captionAfterSolve : ph.captionBeforeSolve}
                    className="h-72 w-full cursor-zoom-in object-cover transition duration-300 group-hover:scale-[1.02]"
                    onClick={() => setZoomedPhoto(ph)}
                  />
                  <span
                    className={`absolute left-3 top-3 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase shadow ${
                      ph.isAiReconstruction
                        ? "bg-amber-900/90 text-amber-100"
                        : "bg-emerald-900/90 text-emerald-100"
                    }`}
                  >
                    {ph.isAiReconstruction ? "✦ AI-реконструкция" : "✓ Архивный материал"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setZoomedPhoto(ph)}
                    className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-full bg-black/70 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur-sm transition hover:bg-black"
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                    Увеличить улику
                  </button>
                </div>
                <figcaption className="p-4">
                  <p className="text-sm font-medium leading-relaxed text-[var(--color-ink)]">
                    {progress.submitted ? ph.captionAfterSolve : ph.captionBeforeSolve}
                  </p>
                  <div className="mt-3 flex items-center justify-between gap-2 text-[11px] text-[var(--color-ink-muted)]">
                    <span>{ph.licenseNote}</span>
                    <button
                      type="button"
                      onClick={() => togglePin(ph.id)}
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 font-semibold transition ${
                        pinned
                          ? "bg-[#8b3a2b] text-white"
                          : "border border-[var(--color-border-warm)] hover:border-[#8b3a2b]"
                      }`}
                    >
                      <Pin className="h-3 w-3" /> {pinned ? "Закреплено" : "Отметить"}
                    </button>
                  </div>
                </figcaption>
              </figure>
            );
          })}
        </div>
      )}

      {/* TAB 3: WITNESSES */}
      {boardTab === "witnesses" && (
        <div className="grid gap-4 md:grid-cols-2">
          {cur.witnesses.map((w) => {
            const pinned = progress.pinnedIds.includes(w.id);
            return (
              <div
                key={w.id}
                className={`relative rounded-3xl border bg-[#fffdf8] p-5 shadow-sm transition ${
                  pinned
                    ? "border-[#8b3a2b] ring-2 ring-[#8b3a2b]/25"
                    : "border-[var(--color-border-warm)]"
                }`}
              >
                {pinned && (
                  <span className="absolute -top-2 left-6 h-4 w-4 rounded-full bg-[#b43225] shadow ring-2 ring-white" />
                )}
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="rounded-full bg-[var(--color-parchment)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#6e3a20]">
                      Протокол допроса · {w.era}
                    </span>
                    <h3 className="mt-1.5 font-display text-lg font-bold text-[var(--color-ink)]">
                      {w.name}
                    </h3>
                    <div className="text-xs font-medium text-[var(--color-brass-dark)]">
                      {w.role}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => togglePin(w.id)}
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                      pinned
                        ? "bg-[#8b3a2b] text-white"
                        : "border border-[var(--color-border-warm)] text-[var(--color-ink-muted)] hover:border-[#8b3a2b]"
                    }`}
                  >
                    <Pin className="h-3 w-3" /> {pinned ? "Закреплено" : "Отметить"}
                  </button>
                </div>
                <blockquote className="mt-3 border-l-3 border-[#c08a2b] bg-[#f8f2e6]/60 py-2 pl-3.5 pr-3 text-sm italic leading-relaxed text-[var(--color-ink)]">
                  «{w.testimony}»
                </blockquote>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 4: VERDICT */}
      {boardTab === "verdict" && (
        <div className="space-y-4">
          {cur.questions.map((q, qIdx) => {
            const picked = progress.answers[q.id];
            return (
              <div
                key={q.id}
                className="rounded-3xl border border-[var(--color-border-warm)] bg-[#fffdf8] p-5 shadow-sm"
              >
                <div className="mb-1 text-[11px] font-bold uppercase tracking-wider text-[#8b3a2b]">
                  Вопрос вердикта {qIdx + 1} из {cur.questions.length}
                </div>
                <h3 className="font-display text-lg font-bold text-[var(--color-ink)]">
                  {q.prompt}
                </h3>
                <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                  {q.options.map((opt, idx) => {
                    const isPicked = picked === idx;
                    const isRight = idx === q.correctIndex;
                    let cls =
                      "border-[var(--color-border-warm)] bg-white text-[var(--color-ink)] hover:border-[var(--color-brass)]";
                    if (progress.submitted) {
                      if (isRight) {
                        cls =
                          "border-emerald-500 bg-emerald-50 text-emerald-950 font-semibold";
                      } else if (isPicked) {
                        cls = "border-rose-400 bg-rose-50 text-rose-900";
                      } else {
                        cls = "border-[var(--color-border-warm)] bg-white/60 text-[var(--color-ink-muted)] opacity-70";
                      }
                    } else if (isPicked) {
                      cls =
                        "border-[var(--color-ink)] bg-[var(--color-parchment)] font-semibold shadow-sm";
                    }
                    return (
                      <button
                        key={opt}
                        type="button"
                        disabled={progress.submitted}
                        onClick={() => {
                          playClickSound();
                          updateCurrent((prev) => ({
                            ...prev,
                            answers: { ...prev.answers, [q.id]: idx },
                          }));
                        }}
                        className={`flex items-center justify-between gap-2 rounded-2xl border p-3.5 text-left text-xs transition sm:text-sm ${cls}`}
                      >
                        <span>{opt}</span>
                        {progress.submitted && isRight && (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                        )}
                        {progress.submitted && isPicked && !isRight && (
                          <XCircle className="h-4 w-4 shrink-0 text-rose-600" />
                        )}
                      </button>
                    );
                  })}
                </div>
                {progress.submitted && (
                  <p className="mt-3 rounded-xl bg-[var(--color-parchment)]/60 p-2.5 text-xs leading-relaxed text-[var(--color-ink-muted)]">
                    <strong className="text-[var(--color-ink)]">Комментарий архивариуса:</strong>{" "}
                    {q.explanation}
                  </p>
                )}
              </div>
            );
          })}

          {!progress.submitted ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#dfd3bc] bg-[#f7efe0] px-5 py-3.5">
              <div className="text-xs text-[#6e3a20]">
                Отвечено: <strong>{Object.keys(progress.answers).length}/{cur.questions.length}</strong> · Бонус за закреплённые улики: <strong>+{clueBonus} б.</strong>
              </div>
              <button
                type="button"
                disabled={!allAnswered}
                onClick={submitVerdict}
                className="inline-flex items-center gap-2 rounded-full bg-[var(--color-ink)] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#8b3a2b] disabled:opacity-40"
              >
                <ShieldCheck className="h-4 w-4" /> Закрыть дело и проверить вердикт
              </button>
            </div>
          ) : (
            <div className="relative overflow-hidden rounded-3xl border-2 border-emerald-400 bg-emerald-50/95 p-5 text-emerald-950 shadow-sm sm:p-6">
              <div className="flex flex-wrap items-start gap-5">
                <div className="w-36 shrink-0">
                  <img
                    src={cur.revealPortraitUrl}
                    alt={cur.personName}
                    className="h-44 w-36 rounded-2xl border-2 border-emerald-500 object-cover object-top shadow"
                  />
                  <div className="mt-1.5 text-center text-[10px] leading-tight text-emerald-900">
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 font-bold ${
                        cur.revealPortraitIsAi
                          ? "bg-amber-200 text-amber-950"
                          : "bg-emerald-200 text-emerald-950"
                      }`}
                    >
                      {cur.revealPortraitIsAi ? "✦ AI-реконструкция" : "✓ Архив"}
                    </span>
                    <div className="mt-1">{cur.revealPortraitLicense}</div>
                  </div>
                </div>
                <div className="min-w-0 flex-1 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Trophy className="h-5 w-5 text-emerald-700" />
                    <span className="font-display text-xl font-bold">
                      {caseSolved
                        ? "Дело полностью раскрыто!"
                        : `Результат: ${correctCount} из ${cur.questions.length}`}{" "}
                      · {score} баллов
                    </span>
                    <span className="rounded-full bg-emerald-200/80 px-2.5 py-0.5 text-[11px] font-bold text-emerald-950">
                      Звание: {getDetectiveRank(correctCount, cur.questions.length)}
                    </span>
                  </div>
                  <div className="text-xs text-emerald-800">
                    Верные ответы: {correctCount * 100} б. + бонус за улики на доске: +{clueBonus} б.
                  </div>
                  <p className="text-sm leading-relaxed">{cur.finalResolution}</p>
                  <div className="rounded-xl bg-white/80 p-3 text-xs text-emerald-950">
                    <strong>Подтверждённые источники:</strong> {cur.sources.join(" · ")}
                  </div>
                  <div className="flex flex-wrap gap-2.5 pt-1">
                    <Link
                      href={`/personalities/${cur.personId}`}
                      className="inline-flex items-center gap-1.5 rounded-full bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900"
                    >
                      <Sparkles className="h-3.5 w-3.5" /> Открыть досье {cur.personName} ({cur.personId})
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => switchCase((caseIdx + 1) % INVESTIGATION_CASES.length)}
                      className="rounded-full border border-emerald-700 bg-white px-4 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
                    >
                      Следующее дело →
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* FULLSCREEN PHOTO EVIDENCE LIGHTBOX */}
      {zoomedPhoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setZoomedPhoto(null)}
        >
          <div
            className="relative max-h-[90vh] w-full max-w-3xl overflow-hidden rounded-3xl border border-white/20 bg-[#14171a] text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setZoomedPhoto(null)}
              aria-label="Закрыть просмотр улики"
              className="absolute right-3 top-3 z-10 inline-flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black"
            >
              <X className="h-5 w-5" />
            </button>
            <img
              src={zoomedPhoto.imageUrl}
              alt={progress.submitted ? zoomedPhoto.captionAfterSolve : zoomedPhoto.captionBeforeSolve}
              className="max-h-[70vh] w-full bg-black object-contain"
            />
            <div className="space-y-1 p-4">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span
                  className={`rounded-full px-2.5 py-0.5 font-bold ${
                    zoomedPhoto.isAiReconstruction
                      ? "bg-amber-900 text-amber-100"
                      : "bg-emerald-900 text-emerald-100"
                  }`}
                >
                  {zoomedPhoto.isAiReconstruction ? "✦ AI-реконструкция" : "✓ Архивный материал"}
                </span>
                <span className="text-white/70">{zoomedPhoto.licenseNote}</span>
              </div>
              <p className="text-sm text-white/95">
                {progress.submitted
                  ? zoomedPhoto.captionAfterSolve
                  : zoomedPhoto.captionBeforeSolve}
              </p>
            </div>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}
