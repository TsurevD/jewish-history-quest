"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  Eye,
  Factory,
  MessageSquareWarning,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  XCircle,
} from "lucide-react";

interface OverviewData {
  registry: Array<{
    generatorId: string;
    format: string;
    name: string;
    version: string;
    status: string;
    orchestratorAgent?: string;
  }>;
  runs: Array<{
    runId: string;
    format: string;
    theme: string;
    seed: string;
    status: string;
    generatorId: string;
    runtime?: string;
    startedAt: string;
  }>;
  candidates: Array<{
    candidateId: string;
    runId: string;
    gameId: string;
    version: number;
    format: string;
    title: string;
    qualityScore: number;
    editorialStatus: string;
    reviewedBy: string | null;
    reviewNote?: string | null;
  }>;
  publications: Array<{
    publicationId: string;
    candidateId: string;
    gameId: string;
    publishedVersion: number;
    status: string;
    publishedBy: string;
    publishedAt: string;
    rollbackToPublicationId?: string | null;
  }>;
}

interface QualityMetricsData {
  totalEventsAnalyzed: number;
  buckets: Array<{
    format: string;
    generator_id: string;
    generator_version: string;
    difficulty: number | null;
    language: string | null;
    starts: number;
    completions: number;
    abandonments: number;
    completion_rate: number | null;
    accuracy_rate: number | null;
    avg_rating: number | null;
  }>;
}

export function GameFactoryAdminClient({
  initial,
  initialMetrics,
  featureFlags,
  userRole,
}: {
  initial: OverviewData;
  initialMetrics: QualityMetricsData;
  featureFlags: Record<string, boolean>;
  userRole: "admin" | "editor";
}) {
  const [data, setData] = useState<OverviewData>(initial);
  const [metrics, setMetrics] = useState<QualityMetricsData>(initialMetrics);
  const [format, setFormat] = useState<"crossword" | "word_search" | "logic_puzzle" | "rebus">("crossword");
  const [language, setLanguage] = useState<"ru" | "he" | "en">("ru");
  const [requestedCount, setRequestedCount] = useState(1);
  const [theme, setTheme] = useState("Еврейская наука и история");
  const [seed, setSeed] = useState("");
  const [noteInput, setNoteInput] = useState("Требуется редакционная доработка");
  const [previewJson, setPreviewJson] = useState<string | null>(null);
  const [previewTitle, setPreviewTitle] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const isAdmin = userRole === "admin";

  const refresh = async () => {
    const [runsRes, metricsRes] = await Promise.all([
      fetch("/api/admin/game-factory/runs"),
      fetch("/api/admin/game-factory/metrics"),
    ]);
    if (runsRes.ok) setData(await runsRes.json());
    if (metricsRes.ok) setMetrics(await metricsRes.json());
  };

  const handleGenerate = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const idemKey = `ui-${format}-${Date.now()}`;
      const res = await fetch("/api/admin/game-factory/generate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idemKey,
        },
        body: JSON.stringify({
          format,
          theme,
          language,
          requestedCount,
          seed: seed.trim() ? Number(seed) : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMessage(`Ошибка: ${json.error || res.status}`);
      } else {
        setMessage(`Создан run ${json.detail?.run?.runId ?? ""} (idempotency=${idemKey})`);
        await refresh();
      }
    } finally {
      setBusy(false);
    }
  };

  const runAction = async (url: string, body?: object, label = "Готово") => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : JSON.stringify({}),
      });
      const json = await res.json();
      setMessage(res.ok ? label : `Ошибка: ${json.error || res.status}`);
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const inspectCandidate = async (candidateId: string, title: string) => {
    setBusy(true);
    try {
      // Strictly default includeAnswerKey=false (no secrets fetched)
      const res = await fetch(`/api/admin/game-factory/candidates/${candidateId}`);
      if (res.ok) {
        const json = await res.json();
        setPreviewTitle(`${title} (${candidateId} — public preview, no answerKey)`);
        setPreviewJson(JSON.stringify(json, null, 2));
      } else {
        setMessage(`Ошибка просмотра: ${res.status}`);
      }
    } finally {
      setBusy(false);
    }
  };

  const enabledFlagCount = Object.values(featureFlags).filter(Boolean).length;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> В админ-панель
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <Factory className="h-6 w-6 text-[var(--color-brass-dark)]" />
            <h1 className="font-display text-2xl font-bold text-[var(--color-ink)]">
              JHQ Game Factory
            </h1>
            <span className="rounded-full bg-[var(--color-parchment)] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-[var(--color-ink)]">
              роль: {userRole}
            </span>
          </div>
          <p className="mt-1 text-sm text-[var(--color-ink-muted)]">
            Реестр генераторов (5 AI-агентов), независимая валидация, раздельные approve/reject/revise, публикация/откат (только admin).
            Активных серверных feature-флагов: {enabledFlagCount}/{Object.keys(featureFlags).length}.
          </p>
        </div>
        <button
          type="button"
          onClick={refresh}
          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-border-warm)] bg-white px-4 py-2 text-xs font-semibold text-[var(--color-ink)] hover:border-[var(--color-brass)]"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Обновить
        </button>
      </div>

      {/* Generator Control */}
      <div className="rounded-3xl border border-[var(--color-border-warm)] bg-white p-5 shadow-sm">
        <h2 className="font-display text-lg font-bold text-[var(--color-ink)]">
          Запустить генерацию кандидата (без автопубликации)
        </h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-6">
          <select
            value={format}
            onChange={(e) => setFormat(e.target.value as typeof format)}
            className="rounded-xl border border-[var(--color-border-warm)] px-3 py-2 text-sm sm:col-span-2"
          >
            <option value="crossword">Кроссворд (CSP)</option>
            <option value="word_search">Поиск слов (תפזורת)</option>
            <option value="logic_puzzle">Логическая задача (CSP)</option>
            <option value="rebus">Ребус (Rule Solver)</option>
          </select>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as typeof language)}
            className="rounded-xl border border-[var(--color-border-warm)] px-3 py-2 text-sm"
          >
            <option value="ru">ru</option>
            <option value="he">he</option>
            <option value="en">en</option>
          </select>
          <input
            type="number"
            min={1}
            max={5}
            value={requestedCount}
            onChange={(e) => setRequestedCount(Math.max(1, Math.min(5, Number(e.target.value) || 1)))}
            className="rounded-xl border border-[var(--color-border-warm)] px-3 py-2 text-sm"
            placeholder="Кол-во"
          />
          <input
            type="number"
            value={seed}
            onChange={(e) => setSeed(e.target.value)}
            placeholder="Seed (опц.)"
            className="rounded-xl border border-[var(--color-border-warm)] px-3 py-2 text-sm"
          />
          <button
            type="button"
            disabled={busy}
            onClick={handleGenerate}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-[var(--color-ink)] px-5 py-2 text-sm font-semibold text-white hover:bg-[var(--color-brass-dark)] disabled:opacity-50"
          >
            <Play className="h-4 w-4" /> Запустить
          </button>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <input
            type="text"
            value={theme}
            onChange={(e) => setTheme(e.target.value)}
            placeholder="Тема"
            className="rounded-xl border border-[var(--color-border-warm)] px-3 py-2 text-sm"
          />
          <input
            type="text"
            value={noteInput}
            onChange={(e) => setNoteInput(e.target.value)}
            placeholder="Комментарий для reject / revise"
            className="rounded-xl border border-[var(--color-border-warm)] px-3 py-2 text-sm"
          />
        </div>
        {message && (
          <div className="mt-3 rounded-xl bg-[var(--color-parchment)] px-3.5 py-2 text-xs font-semibold text-[var(--color-ink)]">
            {message}
          </div>
        )}
      </div>

      {/* Registry */}
      <div className="rounded-3xl border border-[var(--color-border-warm)] bg-white p-5 shadow-sm">
        <h2 className="font-display text-lg font-bold text-[var(--color-ink)]">
          Реестр генераторов ({data.registry.length})
        </h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--color-border-warm)] text-[var(--color-ink-muted)]">
                <th className="py-2 pr-3">ID</th>
                <th className="py-2 pr-3">Формат</th>
                <th className="py-2 pr-3">Агент</th>
                <th className="py-2 pr-3">Версия</th>
                <th className="py-2 pr-3">Статус</th>
                <th className="py-2">Серверный флаг</th>
              </tr>
            </thead>
            <tbody>
              {data.registry.map((r) => (
                <tr key={r.generatorId} className="border-b border-[var(--color-border-warm)]/50">
                  <td className="py-2 pr-3 font-mono">{r.generatorId}</td>
                  <td className="py-2 pr-3">{r.format}</td>
                  <td className="py-2 pr-3">{r.orchestratorAgent ?? "quest"}</td>
                  <td className="py-2 pr-3">{r.version}</td>
                  <td className="py-2 pr-3">
                    <span className="rounded-full bg-[var(--color-parchment)] px-2 py-0.5 font-semibold">
                      {r.status}
                    </span>
                  </td>
                  <td className="py-2">
                    <span className={featureFlags[r.format] ? "font-semibold text-emerald-700" : "text-[var(--color-ink-muted)]"}>
                      {featureFlags[r.format] ? "ON" : "OFF (legacy)"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Candidates & Editorial Workflow */}
      <div className="rounded-3xl border border-[var(--color-border-warm)] bg-white p-5 shadow-sm">
        <h2 className="font-display text-lg font-bold text-[var(--color-ink)]">
          Кандидаты и редакционная проверка ({data.candidates.length})
        </h2>
        {data.candidates.length === 0 ? (
          <p className="mt-2 text-xs text-[var(--color-ink-muted)]">
            Пока нет кандидатов. Запустите первую генерацию выше.
          </p>
        ) : (
          <div className="mt-3 space-y-2.5">
            {data.candidates.map((c) => (
              <div
                key={c.candidateId}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--color-border-warm)] p-3.5 text-xs"
              >
                <div>
                  <div className="font-bold text-[var(--color-ink)]">{c.title}</div>
                  <div className="text-[var(--color-ink-muted)]">
                    {c.format} · {c.gameId} v{c.version} · score {c.qualityScore} · статус:{" "}
                    <strong>{c.editorialStatus}</strong>
                    {c.reviewNote ? ` · «${c.reviewNote}»` : ""}
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => inspectCandidate(c.candidateId, c.title)}
                    className="inline-flex items-center gap-1 rounded-full border border-[var(--color-border-warm)] px-3 py-1 font-semibold hover:border-[var(--color-brass)]"
                  >
                    <Eye className="h-3.5 w-3.5" /> Превью
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      runAction(
                        `/api/admin/game-factory/candidates/${c.candidateId}/validate`,
                        undefined,
                        `Повторная проверка ${c.candidateId} выполнена`
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-full border border-[var(--color-border-warm)] px-3 py-1 font-semibold hover:border-[var(--color-brass)]"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" /> Валидация
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      runAction(
                        `/api/admin/game-factory/candidates/${c.candidateId}/approve`,
                        { note: noteInput || "Approved in admin UI" },
                        `Одобрен ${c.candidateId}`
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-full bg-emerald-700 px-3 py-1 font-semibold text-white hover:bg-emerald-800"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      runAction(
                        `/api/admin/game-factory/candidates/${c.candidateId}/revise`,
                        { note: noteInput || "Needs editorial revision" },
                        `Отправлен на доработку ${c.candidateId}`
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-full bg-amber-700 px-3 py-1 font-semibold text-white hover:bg-amber-800"
                  >
                    <MessageSquareWarning className="h-3.5 w-3.5" /> Revise
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      runAction(
                        `/api/admin/game-factory/candidates/${c.candidateId}/reject`,
                        { note: noteInput || "Rejected in admin UI" },
                        `Отклонён ${c.candidateId}`
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-full bg-rose-700 px-3 py-1 font-semibold text-white hover:bg-rose-800"
                  >
                    <XCircle className="h-3.5 w-3.5" /> Reject
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      disabled={busy || c.editorialStatus !== "approved"}
                      onClick={() =>
                        runAction(
                          `/api/admin/game-factory/candidates/${c.candidateId}/publish`,
                          { idempotencyKey: `pub-${c.candidateId}` },
                          `Опубликован ${c.gameId}`
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-full bg-[var(--color-ink)] px-3 py-1 font-semibold text-white disabled:opacity-40"
                    >
                      Опубликовать (admin)
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Candidate Preview Drawer */}
      {previewJson && (
        <div className="rounded-3xl border border-[var(--color-brass)] bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-[var(--color-ink)]">
              {previewTitle}
            </h3>
            <button
              type="button"
              onClick={() => {
                setPreviewJson(null);
                setPreviewTitle(null);
              }}
              className="rounded-full border border-[var(--color-border-warm)] px-3 py-1 text-xs font-semibold"
            >
              Закрыть
            </button>
          </div>
          <pre className="mt-3 max-h-96 overflow-auto rounded-2xl bg-[var(--color-parchment)] p-3 text-[11px] leading-relaxed text-[var(--color-ink)]">
            {previewJson}
          </pre>
        </div>
      )}

      {/* Publications */}
      <div className="rounded-3xl border border-[var(--color-border-warm)] bg-white p-5 shadow-sm">
        <h2 className="font-display text-lg font-bold text-[var(--color-ink)]">
          Публикации ({data.publications.length})
        </h2>
        {data.publications.length === 0 ? (
          <p className="mt-2 text-xs text-[var(--color-ink-muted)]">Пока нет публикаций.</p>
        ) : (
          <div className="mt-3 space-y-2">
            {data.publications.map((p) => (
              <div
                key={p.publicationId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--color-border-warm)] p-3 text-xs"
              >
                <div>
                  <span className="font-mono font-bold">{p.publicationId}</span> · {p.gameId} v
                  {p.publishedVersion} · <strong>{p.status}</strong> ({p.publishedBy})
                  {p.rollbackToPublicationId ? ` · rollback→${p.rollbackToPublicationId}` : ""}
                </div>
                {isAdmin && p.status === "published" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      runAction(
                        `/api/admin/game-factory/publications/${p.publicationId}/rollback`,
                        { restorePrevious: true, reason: "Rolled back via admin UI" },
                        `Откат публикации ${p.publicationId}`
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-50 px-3 py-1 font-semibold text-rose-900"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Откатить (admin)
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Phase 6 Quality Metrics */}
      <div className="rounded-3xl border border-[var(--color-border-warm)] bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-5 w-5 text-[var(--color-brass-dark)]" />
          <h2 className="font-display text-lg font-bold text-[var(--color-ink)]">
            Метрики качества (событий: {metrics.totalEventsAnalyzed})
          </h2>
        </div>
        {metrics.buckets.length === 0 ? (
          <p className="mt-2 text-xs text-[var(--color-ink-muted)]">
            События `game_start` / `answer_submitted` / `game_completed` ещё не накоплены.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--color-border-warm)] text-[var(--color-ink-muted)]">
                  <th className="py-2 pr-3">Формат</th>
                  <th className="py-2 pr-3">Генератор</th>
                  <th className="py-2 pr-3">Версия</th>
                  <th className="py-2 pr-3">Старты</th>
                  <th className="py-2 pr-3">Завершения</th>
                  <th className="py-2 pr-3">Точность</th>
                  <th className="py-2">Оценка</th>
                </tr>
              </thead>
              <tbody>
                {metrics.buckets.map((b, i) => (
                  <tr key={i} className="border-b border-[var(--color-border-warm)]/50">
                    <td className="py-2 pr-3">{b.format}</td>
                    <td className="py-2 pr-3 font-mono">{b.generator_id}</td>
                    <td className="py-2 pr-3">{b.generator_version}</td>
                    <td className="py-2 pr-3">{b.starts}</td>
                    <td className="py-2 pr-3">
                      {b.completions} ({b.completion_rate !== null ? `${Math.round(b.completion_rate * 100)}%` : "—"})
                    </td>
                    <td className="py-2 pr-3">
                      {b.accuracy_rate !== null ? `${Math.round(b.accuracy_rate * 100)}%` : "—"}
                    </td>
                    <td className="py-2">{b.avg_rating ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
