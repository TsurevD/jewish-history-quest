"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowRight,
  Database,
  Flame,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  UserX,
} from "lucide-react";
import { useAdminI18n } from "@/components/AdminI18nProvider";
import type { UserDirectoryRow } from "@/lib/users-intelligence-service";
import type { KnowledgeLevelSlug, SegmentDefinition, UserSegmentSlug } from "@/lib/knowledge-intelligence";

interface DirectoryPayload {
  meta: {
    totalAccounts: number;
    scannedUsers: number;
    cappedAt: number;
    filteredTotal: number;
    limit: number;
    offset: number;
    refDay: string;
    rubricAttemptsExcluded: boolean;
    estimatedRowsRead: number;
  };
  items: UserDirectoryRow[];
  facets: {
    epochs: string[];
    categories: string[];
    segments: readonly SegmentDefinition[];
  };
}

const LEVEL_BADGE: Record<KnowledgeLevelSlug, string> = {
  beginner: "bg-slate-100 text-slate-700",
  explorer: "bg-sky-50 text-sky-800",
  student: "bg-indigo-50 text-indigo-800",
  historian: "bg-amber-50 text-amber-900 ring-1 ring-amber-300/60",
  expert: "bg-[#0f1d30] text-amber-200",
  insufficient_data: "bg-slate-100 text-slate-500",
};

const COPY = {
  ru: {
    title: "Пользователи и участники",
    subtitle: "Реестр зарегистрированных аккаунтов с минимальным объёмом PII (email замаскирован).",
    rubricNote: "rubric_attempts исключены из уровня знаний",
    rowsLabel: "чтений (оценка)",
    totalLabel: "Всего аккаунтов",
    shownLabel: "Найдено по фильтру",
    searchPlaceholder: "ID, имя, логин...",
    allStatuses: "Все статусы",
    active: "Активен",
    suspended: "Заблокирован",
    allSegments: "Все сегменты",
    allLevels: "Все уровни знаний",
    allEpochs: "Все эпохи",
    apply: "Поиск",
    colUser: "Участник",
    colReg: "Регистрация",
    colLast: "Активность",
    colGames: "Игры",
    colAcc: "Ответы / Точность",
    colLevel: "Уровень знаний",
    colFormats: "Форматы",
    colEpoch: "Эпоха",
    colSeg: "Сегмент",
    colStreak: "Серия",
    colAction: "Профиль",
    openProfile: "Открыть",
    empty: "Пользователи по выбранным фильтрам не найдены",
    explicitTag: "явный",
    inferredTag: "по играм",
    prev: "← Назад",
    next: "Далее →",
    levels: {
      beginner: "Новичок (0–20%)",
      explorer: "Исследователь (21–40%)",
      student: "Ученик (41–60%)",
      historian: "Историк (61–80%)",
      expert: "Эксперт (81–100%)",
      insufficient_data: "Недостаточно данных",
    } as Record<KnowledgeLevelSlug, string>,
    segments: {
      new_user: "Новичок",
      active_player: "Активный",
      daily_player: "Ежедневный",
      casual_player: "Эпизодический",
      learning_enthusiast: "Энтузиаст",
      high_knowledge: "Высокий уровень",
      at_risk: "В группе риска",
      dormant: "Неактивный",
    } as Record<UserSegmentSlug, string>,
  },
  en: {
    title: "Users & Participants",
    subtitle: "Searchable directory of registered accounts with minimal PII (emails masked).",
    rubricNote: "rubric_attempts excluded from knowledge level",
    rowsLabel: "est. rows read",
    totalLabel: "Total accounts",
    shownLabel: "Filtered matches",
    searchPlaceholder: "ID, name, username...",
    allStatuses: "All statuses",
    active: "Active",
    suspended: "Suspended",
    allSegments: "All segments",
    allLevels: "All knowledge levels",
    allEpochs: "All epochs",
    apply: "Filter",
    colUser: "Participant",
    colReg: "Registered",
    colLast: "Last active",
    colGames: "Games",
    colAcc: "Answers / Acc.",
    colLevel: "Knowledge level",
    colFormats: "Formats",
    colEpoch: "Top epoch",
    colSeg: "Segment",
    colStreak: "Streak",
    colAction: "Profile",
    openProfile: "Open",
    empty: "No users match the selected filters",
    explicitTag: "explicit",
    inferredTag: "inferred",
    prev: "← Prev",
    next: "Next →",
    levels: {
      beginner: "Beginner (0–20%)",
      explorer: "Explorer (21–40%)",
      student: "Student (41–60%)",
      historian: "Historian (61–80%)",
      expert: "Expert (81–100%)",
      insufficient_data: "Not enough data",
    } as Record<KnowledgeLevelSlug, string>,
    segments: {
      new_user: "New",
      active_player: "Active",
      daily_player: "Daily",
      casual_player: "Casual",
      learning_enthusiast: "Enthusiast",
      high_knowledge: "High Knowledge",
      at_risk: "At-Risk",
      dormant: "Dormant",
    } as Record<UserSegmentSlug, string>,
  },
};

export function AdminUsersClient({ initialData }: { initialData: DirectoryPayload }) {
  const { locale } = useAdminI18n();
  const c = COPY[locale];

  const [data, setData] = useState<DirectoryPayload>(initialData);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [segment, setSegment] = useState("all");
  const [knowledgeLevel, setKnowledgeLevel] = useState("all");
  const [epoch, setEpoch] = useState("all");
  const [loading, setLoading] = useState(false);

  const load = async (offset = 0) => {
    setLoading(true);
    try {
      const sp = new URLSearchParams();
      if (q.trim()) sp.set("q", q.trim());
      if (status !== "all") sp.set("status", status);
      if (segment !== "all") sp.set("segment", segment);
      if (knowledgeLevel !== "all") sp.set("knowledgeLevel", knowledgeLevel);
      if (epoch !== "all") sp.set("epoch", epoch);
      sp.set("limit", "50");
      sp.set("offset", String(offset));
      const res = await fetch(`/api/admin/users?${sp.toString()}`);
      if (res.ok) {
        setData((await res.json()) as DirectoryPayload);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl font-bold text-[#0f1d30] sm:text-3xl">
            {c.title}
          </h1>
          <p className="mt-1 text-xs text-[#46566b]">{c.subtitle}</p>
        </div>
        <div className="flex flex-wrap gap-2 text-[11px] text-[#46566b]">
          <span className="inline-flex items-center gap-1 rounded-full border border-[#e5decb] bg-white px-2.5 py-1">
            <Database className="h-3 w-3 text-[#966819]" />~{data.meta.estimatedRowsRead}{" "}
            {c.rowsLabel}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-amber-900">
            <ShieldCheck className="h-3 w-3" />
            {c.rubricNote}
          </span>
        </div>
      </div>

      {/* Filters */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void load(0);
        }}
        className="grid gap-3 rounded-2xl border border-[#e5decb] bg-white p-4 md:grid-cols-6"
      >
        <div className="relative md:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#46566b]" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={c.searchPlaceholder}
            className="h-9 w-full rounded-xl border border-[#e5decb] bg-[#f9f7f2] pl-9 pr-3 text-xs text-[#0f1d30] focus:border-[#c08a2b] focus:bg-white focus:outline-none"
          />
        </div>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="h-9 rounded-xl border border-[#e5decb] bg-[#f9f7f2] px-2.5 text-xs text-[#0f1d30]"
        >
          <option value="all">{c.allStatuses}</option>
          <option value="active">{c.active}</option>
          <option value="suspended">{c.suspended}</option>
        </select>
        <select
          value={segment}
          onChange={(e) => setSegment(e.target.value)}
          className="h-9 rounded-xl border border-[#e5decb] bg-[#f9f7f2] px-2.5 text-xs text-[#0f1d30]"
        >
          <option value="all">{c.allSegments}</option>
          {data.facets.segments.map((s) => (
            <option key={s.slug} value={s.slug}>
              {c.segments[s.slug]}
            </option>
          ))}
        </select>
        <select
          value={knowledgeLevel}
          onChange={(e) => setKnowledgeLevel(e.target.value)}
          className="h-9 rounded-xl border border-[#e5decb] bg-[#f9f7f2] px-2.5 text-xs text-[#0f1d30]"
        >
          <option value="all">{c.allLevels}</option>
          {(Object.keys(c.levels) as KnowledgeLevelSlug[]).map((lvl) => (
            <option key={lvl} value={lvl}>
              {c.levels[lvl]}
            </option>
          ))}
        </select>
        <div className="flex gap-2">
          <select
            value={epoch}
            onChange={(e) => setEpoch(e.target.value)}
            className="h-9 min-w-0 flex-1 rounded-xl border border-[#e5decb] bg-[#f9f7f2] px-2 text-xs text-[#0f1d30]"
          >
            <option value="all">{c.allEpochs}</option>
            {data.facets.epochs.map((ep) => (
              <option key={ep} value={ep}>
                {ep}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex h-9 shrink-0 items-center justify-center gap-1 rounded-xl bg-[#0f1d30] px-3 text-xs font-semibold text-amber-100 hover:bg-[#966819]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </form>

      {/* Summary & Table */}
      <div className="overflow-hidden rounded-2xl border border-[#e5decb] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e5decb] px-4 py-3 text-xs text-[#46566b]">
          <span>
            {c.totalLabel}: <strong className="text-[#0f1d30]">{data.meta.totalAccounts}</strong> ·{" "}
            {c.shownLabel}: <strong className="text-[#0f1d30]">{data.meta.filteredTotal}</strong>
          </span>
          <span className="tabular-nums text-[11px]">UTC: {data.meta.refDay}</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-left text-xs">
            <thead className="border-b border-[#e5decb] bg-[#f9f7f2] text-[10px] uppercase tracking-wider text-[#46566b]">
              <tr>
                <th className="px-4 py-3 font-semibold">{c.colUser}</th>
                <th className="px-3 py-3 font-semibold">{c.colReg}</th>
                <th className="px-3 py-3 font-semibold">{c.colLast}</th>
                <th className="px-3 py-3 font-semibold">{c.colGames}</th>
                <th className="px-3 py-3 font-semibold">{c.colAcc}</th>
                <th className="px-3 py-3 font-semibold">{c.colLevel}</th>
                <th className="px-3 py-3 font-semibold">{c.colFormats}</th>
                <th className="px-3 py-3 font-semibold">{c.colEpoch}</th>
                <th className="px-3 py-3 font-semibold">{c.colSeg}</th>
                <th className="px-3 py-3 font-semibold">{c.colStreak}</th>
                <th className="px-4 py-3 text-right font-semibold">{c.colAction}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e5decb]/60">
              {data.items.map((u) => (
                <tr key={u.id} className="hover:bg-[#fcf5e6]/45">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5 font-semibold text-[#0f1d30]">
                      <span>{u.displayName}</span>
                      {u.status === "suspended" ? (
                        <UserX className="h-3.5 w-3.5 text-rose-600" />
                      ) : (
                        <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                      )}
                    </div>
                    <div className="text-[11px] text-[#46566b]">
                      @{u.username} · {u.maskedEmail}
                    </div>
                  </td>
                  <td className="px-3 py-3 tabular-nums text-[#46566b]">
                    {u.registeredAt.slice(0, 10)}
                  </td>
                  <td className="px-3 py-3 tabular-nums text-[#46566b]">
                    {u.lastActivityAt ? u.lastActivityAt.slice(0, 10) : "—"}
                  </td>
                  <td className="px-3 py-3 tabular-nums">
                    <span className="font-semibold text-[#0f1d30]">{u.gamesPlayed}</span>
                    <span className="text-[10px] text-[#46566b]"> ({u.gamesCompleted})</span>
                  </td>
                  <td className="px-3 py-3 tabular-nums">
                    <span className="font-semibold text-[#0f1d30]">{u.questionsAnswered}</span>
                    <span className="ml-1 text-[11px] text-[#46566b]">
                      {u.accuracyPct !== null ? `${u.accuracyPct}%` : "—"}
                    </span>
                  </td>
                  <td className="px-3 py-3">
                    <span
                      className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold ${LEVEL_BADGE[u.knowledgeLevel]}`}
                    >
                      {c.levels[u.knowledgeLevel]}
                    </span>
                  </td>
                  <td className="px-3 py-3">
                    {u.preferredFormats.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {u.preferredFormats.slice(0, 2).map((f) => (
                          <span
                            key={f}
                            className="rounded bg-[#f9f7f2] px-1.5 py-0.5 text-[10px] text-[#0f1d30]"
                          >
                            {f}
                          </span>
                        ))}
                        <span className="text-[9px] text-[#46566b]">
                          ({u.explicitFormatsConfigured ? c.explicitTag : c.inferredTag})
                        </span>
                      </div>
                    ) : (
                      <span className="text-[#46566b]">—</span>
                    )}
                  </td>
                  <td className="px-3 py-3 text-[11px] text-[#0f1d30]">
                    {u.favoriteEpoch ?? "—"}
                  </td>
                  <td className="px-3 py-3">
                    <span className="inline-block whitespace-nowrap rounded-md bg-[#fcf5e6] px-2 py-0.5 text-[10px] font-semibold text-[#966819]">
                      {c.segments[u.primarySegment]}
                    </span>
                  </td>
                  <td className="px-3 py-3 tabular-nums">
                    {u.currentStreak > 0 ? (
                      <span className="inline-flex items-center gap-0.5 font-semibold text-amber-700">
                        <Flame className="h-3.5 w-3.5" />
                        {u.currentStreak}d
                      </span>
                    ) : (
                      <span className="text-[#46566b]">0d</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      href={`/admin/users/${u.id}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#e5decb] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#0f1d30] hover:border-[#c08a2b] hover:bg-[#fcf5e6]"
                    >
                      {c.openProfile} <ArrowRight className="h-3 w-3" />
                    </Link>
                  </td>
                </tr>
              ))}
              {data.items.length === 0 && (
                <tr>
                  <td colSpan={11} className="px-4 py-10 text-center text-[#46566b]">
                    {c.empty}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {data.meta.filteredTotal > data.meta.limit && (
          <div className="flex items-center justify-between border-t border-[#e5decb] px-4 py-3 text-xs">
            <button
              type="button"
              disabled={loading || data.meta.offset === 0}
              onClick={() => void load(Math.max(0, data.meta.offset - data.meta.limit))}
              className="rounded-lg border border-[#e5decb] bg-white px-3 py-1.5 font-semibold text-[#0f1d30] disabled:opacity-40"
            >
              {c.prev}
            </button>
            <button
              type="button"
              disabled={loading || data.meta.offset + data.meta.limit >= data.meta.filteredTotal}
              onClick={() => void load(data.meta.offset + data.meta.limit)}
              className="rounded-lg border border-[#e5decb] bg-white px-3 py-1.5 font-semibold text-[#0f1d30] disabled:opacity-40"
            >
              {c.next}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
