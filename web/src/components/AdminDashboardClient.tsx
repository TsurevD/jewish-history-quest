"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  Activity,
  BarChart3,
  DatabaseBackup,
  Download,
  FileCheck2,
  Image as ImageIcon,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";

interface AdminOverview {
  content: {
    personsByStatus: Record<string, number>;
    batchesSummary: Array<{
      batchId: string;
      total: number;
      published: number;
      draft: number;
      reviewed: number;
      archived: number;
    }>;
    totalPersons: number;
    totalRiddles: number;
    totalQuests: number;
    totalQuizPacks: number;
    persons: Array<{
      id: string;
      batchId: string;
      fullName: string;
      era: string;
      primaryCategory: string;
      verificationStatus: string;
      confidenceLevel: string;
      publicationStatus: string;
      reviewedBy: string | null;
      updatedAt: string;
    }>;
  };
  visuals: {
    total: number;
    byReadiness: Record<string, number>;
    aiReconstructions: number;
    items: Array<{
      assetId: string;
      title: string;
      visualCategory: string;
      license: string;
      author: string;
      isAiReconstruction: boolean;
      verificationStatus: string;
      readinessStatus: string;
      publicationStatus: string;
      linkedPersonIds: string[];
    }>;
  };
  analytics: {
    totalUsers: number;
    totalGameSessions: number;
    completedGameSessions: number;
    totalAnswers: number;
    answerAccuracyPct: number;
    totalQuizNightRooms: number;
    modeStats: Record<
      string,
      { started: number; completed: number; avgScore: number }
    >;
    eventsByName: Record<string, number>;
  };
  auditLogs: Array<{
    id: string;
    actor: string;
    action: string;
    entityType: string;
    entityId: string;
    summary: string;
    createdAt: string;
  }>;
}

export function AdminDashboardClient({
  initialData,
  actorEmail,
}: {
  initialData: AdminOverview;
  actorEmail: string;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"analytics" | "content" | "visuals" | "audit">(
    "analytics"
  );
  const [statusFilter, setStatusFilter] = useState("all");
  const [batchFilter, setBatchFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const pendingDrafts = initialData.content.personsByStatus["draft"] ?? 0;

  const runAction = async (
    url: string,
    body?: Record<string, unknown>,
    successMsg?: string
  ) => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Ошибка операции");
      setNotice(successMsg ?? "Операция успешно выполнена.");
      router.refresh();
    } catch (e) {
      setNotice(e instanceof Error ? `Ошибка: ${e.message}` : "Ошибка");
    } finally {
      setBusy(false);
    }
  };

  const filteredPersons = initialData.content.persons.filter((p) => {
    if (statusFilter !== "all" && p.publicationStatus !== statusFilter) return false;
    if (batchFilter !== "all" && p.batchId !== batchFilter) return false;
    if (
      search.trim() &&
      !`${p.id} ${p.batchId} ${p.fullName} ${p.era} ${p.primaryCategory}`
        .toLowerCase()
        .includes(search.trim().toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Top Action Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--color-border-warm)] bg-white p-4 shadow-sm">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["analytics", "Аналитика и KPI", BarChart3],
              [
                "content",
                `Модерация (${initialData.content.totalPersons}${pendingDrafts > 0 ? ` · ${pendingDrafts} draft` : ""})`,
                FileCheck2,
              ],
              ["visuals", `Визуальный слой (${initialData.visuals.total})`, ImageIcon],
              ["audit", "Журнал аудита", Activity],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                tab === id
                  ? "bg-[var(--color-ink)] text-white"
                  : "bg-[var(--color-parchment)] text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              runAction(
                "/api/admin/import",
                undefined,
                "Валидация JSON Schema и безопасный импорт (draft-режим) завершены."
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-border-warm)] bg-white px-3 py-2 text-xs font-semibold text-[var(--color-ink)] hover:border-[var(--color-brass)]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Валидировать и синхронизировать
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() =>
              runAction(
                "/api/admin/backup",
                undefined,
                "Резервная копия SQLite успешно сохранена в web/var/backups/."
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-border-warm)] bg-white px-3 py-2 text-xs font-semibold text-[var(--color-ink)] hover:border-[var(--color-brass)]"
          >
            <DatabaseBackup className="h-3.5 w-3.5" />
            Бэкап БД
          </button>

          <a
            href="/api/admin/analytics/export"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-brass)] px-3 py-2 text-xs font-semibold text-white hover:bg-[var(--color-brass-dark)]"
          >
            <Download className="h-3.5 w-3.5" />
            Экспорт аналитики JSON
          </a>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-950">
          {notice}
        </div>
      )}

      {/* TAB 1: ANALYTICS & KPI */}
      {tab === "analytics" && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-5 shadow-sm">
              <div className="text-xs font-semibold uppercase text-[var(--color-ink-muted)]">
                Опубликовано личностей
              </div>
              <div className="mt-1 font-display text-3xl font-bold text-emerald-800">
                {initialData.content.personsByStatus["published"] ?? 0} /{" "}
                {initialData.content.totalPersons}
              </div>
              <div className="mt-1 text-xs text-[var(--color-ink-muted)]">
                {initialData.content.totalRiddles} загадок · {initialData.content.totalQuests} квестов
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-5 shadow-sm">
              <div className="text-xs font-semibold uppercase text-[var(--color-ink-muted)]">
                Игровых сессий
              </div>
              <div className="mt-1 font-display text-3xl font-bold text-[var(--color-ink)]">
                {initialData.analytics.totalGameSessions}
              </div>
              <div className="mt-1 text-xs text-[var(--color-ink-muted)]">
                Завершено: {initialData.analytics.completedGameSessions} · Точность:{" "}
                {initialData.analytics.answerAccuracyPct}%
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-5 shadow-sm">
              <div className="text-xs font-semibold uppercase text-[var(--color-ink-muted)]">
                Пользователи и Quiz Night
              </div>
              <div className="mt-1 font-display text-3xl font-bold text-[var(--color-brass-dark)]">
                {initialData.analytics.totalUsers}
              </div>
              <div className="mt-1 text-xs text-[var(--color-ink-muted)]">
                Комнат Quiz Night: {initialData.analytics.totalQuizNightRooms}
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-5 shadow-sm">
              <div className="text-xs font-semibold uppercase text-[var(--color-ink-muted)]">
                Готовность визуалов
              </div>
              <div className="mt-1 font-display text-3xl font-bold text-[var(--color-ink)]">
                {initialData.visuals.byReadiness["ready"] ?? 0} / {initialData.visuals.total}
              </div>
              <div className="mt-1 text-xs text-[var(--color-ink-muted)]">
                Ожидают генерации: {initialData.visuals.byReadiness["planned_colab_generation"] ?? 0}
              </div>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-6 shadow-sm">
              <h2 className="font-display text-lg font-bold text-[var(--color-ink)]">
                Популярность игровых режимов (Analytics Agent)
              </h2>
              {Object.keys(initialData.analytics.modeStats).length === 0 ? (
                <p className="mt-3 text-xs text-[var(--color-ink-muted)]">
                  Пока нет игровых сессий — данные появятся после первых партий.
                </p>
              ) : (
                <table className="mt-3 w-full text-left text-sm">
                  <thead className="border-b border-[var(--color-border-warm)] text-xs uppercase text-[var(--color-ink-muted)]">
                    <tr>
                      <th className="py-2">Режим</th>
                      <th className="py-2">Начато</th>
                      <th className="py-2">Завершено</th>
                      <th className="py-2">Ср. счёт</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border-warm)]/60">
                    {Object.entries(initialData.analytics.modeStats).map(([mode, st]) => (
                      <tr key={mode}>
                        <td className="py-2 font-medium">{mode}</td>
                        <td className="py-2">{st.started}</td>
                        <td className="py-2">{st.completed}</td>
                        <td className="py-2 font-semibold">{st.avgScore}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-6 shadow-sm">
              <h2 className="font-display text-lg font-bold text-[var(--color-ink)]">
                События телеметрии
              </h2>
              {Object.keys(initialData.analytics.eventsByName).length === 0 ? (
                <p className="mt-3 text-xs text-[var(--color-ink-muted)]">
                  События начнут поступать по мере активности игроков.
                </p>
              ) : (
                <div className="mt-3 space-y-2">
                  {Object.entries(initialData.analytics.eventsByName).map(
                    ([eventName, count]) => (
                      <div
                        key={eventName}
                        className="flex items-center justify-between rounded-xl bg-[var(--color-parchment)]/50 px-3.5 py-2 text-sm"
                      >
                        <span className="font-mono text-xs">{eventName}</span>
                        <span className="font-bold text-[var(--color-ink)]">{count}</span>
                      </div>
                    )
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CONTENT MODERATION */}
      {tab === "content" && (
        <div className="space-y-5">
          {/* Batch-level Review Queue */}
          <div className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-5 shadow-sm">
            <h2 className="font-display text-lg font-bold text-[var(--color-ink)]">
              Очередь партий (Batches · ручная публикация)
            </h2>
            <p className="mt-0.5 text-xs text-[var(--color-ink-muted)]">
              Новые партии от Research / Quest агентов импортируются строго в статус{" "}
              <code>draft</code> и публикуются вместе со связанными загадками только после
              подтверждения редактором.
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {initialData.content.batchesSummary.map((b) => (
                <div
                  key={b.batchId}
                  className={`flex flex-col justify-between rounded-xl border p-4 ${
                    b.draft > 0
                      ? "border-amber-300 bg-amber-50/60"
                      : "border-emerald-200 bg-emerald-50/40"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-sm font-bold text-[var(--color-ink)]">
                        {b.batchId}
                      </span>
                      <span className="text-xs font-semibold text-[var(--color-ink-muted)]">
                        {b.total} записей
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-2 text-[11px]">
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-900">
                        published: {b.published}
                      </span>
                      {b.draft > 0 && (
                        <span className="rounded-full bg-amber-200 px-2 py-0.5 font-semibold text-amber-950">
                          draft: {b.draft}
                        </span>
                      )}
                      {b.reviewed > 0 && (
                        <span className="rounded-full bg-blue-100 px-2 py-0.5 font-semibold text-blue-900">
                          reviewed: {b.reviewed}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {b.draft > 0 || b.published < b.total ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          runAction(
                            "/api/admin/content/status",
                            {
                              entityType: "batch",
                              entityId: b.batchId,
                              publicationStatus: "published",
                            },
                            `Партия ${b.batchId} подтверждена и опубликована вместе с загадками.`
                          )
                        }
                        className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                      >
                        Опубликовать партию
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          runAction(
                            "/api/admin/content/status",
                            {
                              entityType: "batch",
                              entityId: b.batchId,
                              publicationStatus: "draft",
                            },
                            `Партия ${b.batchId} переведена в черновики.`
                          )
                        }
                        className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-50 disabled:opacity-50"
                      >
                        Снять в черновик
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setBatchFilter(b.batchId)}
                      className="rounded-lg border border-[var(--color-border-warm)] bg-white px-2.5 py-1.5 text-xs font-medium text-[var(--color-ink)] hover:border-[var(--color-brass)]"
                    >
                      Показать записи
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[var(--color-ink)]">
                  Реестр публикации исторических личностей
                </h2>
                <p className="text-xs text-[var(--color-ink-muted)]">
                  Политика безопасности: новые импорты попадают в <code>draft</code> и требуют
                  ручного подтверждения редактором ({actorEmail}).
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Поиск по ID или имени..."
                  className="rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/50 px-3 py-1.5 text-xs"
                />
                <select
                  value={batchFilter}
                  onChange={(e) => setBatchFilter(e.target.value)}
                  className="rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/50 px-3 py-1.5 text-xs"
                >
                  <option value="all">Все партии</option>
                  {initialData.content.batchesSummary.map((b) => (
                    <option key={b.batchId} value={b.batchId}>
                      {b.batchId} ({b.total})
                    </option>
                  ))}
                </select>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/50 px-3 py-1.5 text-xs"
                >
                  <option value="all">Все статусы</option>
                  <option value="published">published</option>
                  <option value="draft">draft</option>
                  <option value="reviewed">reviewed</option>
                  <option value="archived">archived</option>
                </select>
              </div>
            </div>

          <div className="mt-4 max-h-[540px] overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 border-b border-[var(--color-border-warm)] bg-white uppercase text-[var(--color-ink-muted)]">
                <tr>
                  <th className="py-2 pr-3">ID</th>
                  <th className="py-2 pr-3">Личность</th>
                  <th className="py-2 pr-3">Эпоха</th>
                  <th className="py-2 pr-3">Верификация</th>
                  <th className="py-2 pr-3">Публикация</th>
                  <th className="py-2 text-right">Действие</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border-warm)]/60">
                {filteredPersons.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 pr-3 font-mono font-semibold">{p.id}</td>
                    <td className="py-2.5 pr-3 font-semibold text-[var(--color-ink)]">
                      {p.fullName}
                    </td>
                    <td className="py-2.5 pr-3 text-[var(--color-ink-muted)]">{p.era}</td>
                    <td className="py-2.5 pr-3">
                      <span className="inline-flex items-center gap-1 text-emerald-800">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        {p.verificationStatus} ({p.confidenceLevel})
                      </span>
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`rounded-full px-2 py-0.5 font-semibold ${
                          p.publicationStatus === "published"
                            ? "bg-emerald-50 text-emerald-800"
                            : p.publicationStatus === "draft"
                              ? "bg-amber-50 text-amber-800"
                              : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {p.publicationStatus}
                      </span>
                    </td>
                    <td className="py-2.5 text-right">
                      {p.publicationStatus === "published" ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            runAction(
                              "/api/admin/content/status",
                              {
                                entityType: "person",
                                entityId: p.id,
                                publicationStatus: "draft",
                              },
                              `${p.id} переведена в черновик.`
                            )
                          }
                          className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 font-semibold text-amber-900 hover:bg-amber-100"
                        >
                          В черновик
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            runAction(
                              "/api/admin/content/status",
                              {
                                entityType: "person",
                                entityId: p.id,
                                publicationStatus: "published",
                              },
                              `${p.id} подтверждена и опубликована.`
                            )
                          }
                          className="rounded-lg bg-emerald-700 px-2.5 py-1 font-semibold text-white hover:bg-emerald-800"
                        >
                          Опубликовать
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </div>
        </div>
      )}

      {/* TAB 3: VISUAL ASSETS */}
      {tab === "visuals" && (
        <div className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-6 shadow-sm">
          <h2 className="font-display text-lg font-bold text-[var(--color-ink)]">
            Реестр визуальных ассетов (Visual Agent · Слой 3)
          </h2>
          <p className="mt-1 text-xs text-[var(--color-ink-muted)]">
            Архивные лицензии и прозрачная маркировка AI-реконструкций. Ассеты со статусом
            не <code>ready</code> не допускаются к публикации.
          </p>

          <div className="mt-4 max-h-[540px] overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 border-b border-[var(--color-border-warm)] bg-white uppercase text-[var(--color-ink-muted)]">
                <tr>
                  <th className="py-2 pr-3">Asset ID</th>
                  <th className="py-2 pr-3">Название</th>
                  <th className="py-2 pr-3">Категория</th>
                  <th className="py-2 pr-3">Тип / Лицензия</th>
                  <th className="py-2 pr-3">Готовность</th>
                  <th className="py-2">Публикация</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border-warm)]/60">
                {initialData.visuals.items.map((v) => (
                  <tr key={v.assetId}>
                    <td className="py-2.5 pr-3 font-mono font-semibold">{v.assetId}</td>
                    <td className="py-2.5 pr-3 font-medium text-[var(--color-ink)]">
                      {v.title}
                    </td>
                    <td className="py-2.5 pr-3 text-[var(--color-ink-muted)]">
                      {v.visualCategory}
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`mr-1.5 rounded px-1.5 py-0.5 font-semibold ${
                          v.isAiReconstruction
                            ? "bg-amber-100 text-amber-900"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {v.isAiReconstruction ? "AI" : "Архив"}
                      </span>
                      {v.license}
                    </td>
                    <td className="py-2.5 pr-3 font-mono">{v.readinessStatus}</td>
                    <td className="py-2.5">
                      <span
                        className={`rounded-full px-2 py-0.5 font-semibold ${
                          v.publicationStatus === "published"
                            ? "bg-emerald-50 text-emerald-800"
                            : "bg-amber-50 text-amber-800"
                        }`}
                      >
                        {v.publicationStatus}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: AUDIT LOGS */}
      {tab === "audit" && (
        <div className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-6 shadow-sm">
          <h2 className="font-display text-lg font-bold text-[var(--color-ink)]">
            Журнал аудита и версионности контента
          </h2>
          <div className="mt-4 space-y-2.5">
            {initialData.auditLogs.map((log) => (
              <div
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--color-border-warm)]/70 bg-[var(--color-parchment)]/40 px-4 py-2.5 text-xs"
              >
                <div>
                  <span className="mr-2 rounded bg-[var(--color-ink)] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-white">
                    {log.action}
                  </span>
                  <strong className="text-[var(--color-ink)]">{log.summary}</strong>
                  <span className="ml-2 text-[var(--color-ink-muted)]">({log.actor})</span>
                </div>
                <span className="font-mono text-[11px] text-[var(--color-ink-muted)]">
                  {new Date(log.createdAt).toLocaleString("ru-RU")}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
