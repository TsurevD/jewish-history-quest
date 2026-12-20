"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Database,
  Info,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
} from "lucide-react";
import { useAdminI18n } from "@/components/AdminI18nProvider";
import { AdminDashboardClient } from "@/components/AdminDashboardClient";
import type {
  DateRangePreset,
  FunnelStageData,
  GrowthSeriesPoint,
  HealthIndicatorData,
  KpiCardData,
  UnavailableMetricNote,
} from "@/lib/executive-dashboard-service";

export interface ExecutiveDashboardPayload {
  meta: {
    range: DateRangePreset;
    fromDay: string;
    toDay: string;
    prevFromDay: string;
    prevToDay: string;
    dayCount: number;
    generatedAt: string;
    rollupsAvailable: boolean;
    hasRollupData: boolean;
    queryStrategy: string;
    estimatedRowsRead: number;
    rubricAttemptsExcluded: boolean;
  };
  kpis: KpiCardData[];
  charts: {
    series: GrowthSeriesPoint[];
    wauMauLatest: {
      dau: number | null;
      wau: number | null;
      mau: number | null;
      stickinessPct: number | null;
    };
  };
  funnel: FunnelStageData[];
  health: HealthIndicatorData[];
  unavailableMetrics: UnavailableMetricNote[];
}

type AdminOverviewProp = Parameters<typeof AdminDashboardClient>[0]["initialData"];

const EXEC_COPY = {
  ru: {
    tabExecutive: "Executive Dashboard",
    tabGovernance: "Контент и визуалы",
    presets: {
      today: "Сегодня",
      yesterday: "Вчера",
      "7d": "7 дней",
      "30d": "30 дней",
      "90d": "90 дней",
      "12m": "12 мес",
      custom: "Период",
    } as Record<DateRangePreset, string>,
    apply: "Применить",
    rebuild: "Пересчитать агрегаты",
    rebuilding: "Пересчёт...",
    rebuildOk: "Суточные агрегаты обновлены",
    rebuildErr: "Ошибка пересчёта агрегатов",
    rollupBannerTitle: "Суточные агрегаты ещё не рассчитаны для выбранного периода",
    rollupBannerBody:
      "В целях защиты лимита чтений Cloudflare D1 дашборд не выполняет тяжёлое сканирование сырых таблиц на каждый GET. Нажмите «Пересчитать агрегаты» (до 92 дней за запуск).",
    strategyBadge: "Индексированные rollups",
    rowsReadLabel: "чтений (оценка)",
    rubricExcludedBadge: "rubric_attempts исключены",
    prevLabel: "Пред. период",
    insufficientData: "Недостаточно данных",
    trackingUnavailable: "Трекинг недоступен",
    kpiLabels: {
      total_registered_users: ["Всего зарегистрировано", "Все зарегистрированные аккаунты на конец выбранного периода."],
      total_participants: ["Участники (≥1 игра)", "Уникальные пользователи и гости, запустившие хотя бы 1 игровую сессию."],
      dau: ["DAU", "Активные игроки (пользователи и гости) за последний день периода (UTC)."],
      wau: ["WAU", "Уникальные активные игроки за последние 7 дней (UTC)."],
      mau: ["MAU", "Уникальные активные игроки за последние 30 дней (UTC)."],
      new_registrations: ["Новые регистрации", "Аккаунты, созданные внутри выбранного периода."],
      returning_users: ["Вернувшиеся игроки", "Уникальные игроки, активные в день d внутри периода, чей первый зафиксированный день активности строго раньше d (first_seen < d, UTC)."],
      total_games_played: ["Завершённые игры", "Количество сессий со статусом completed за период."],
      total_questions_answered: ["Ответы на вопросы", "Проверенные ответы в game_answers за период (без клиентских rubric_attempts)."],
      avg_session_duration_sec: ["Ср. длительность игры", "Среднее время завершённых сессий в диапазоне (0, 4 ч]."],
      completion_rate_pct: ["Доходимость (Completion)", "Доля завершённых сессий от всех начатых за период."],
      d30_retention_pct: ["Classic D30 Retention", "Строгое когортное удержание на точный день D0+30 среди зрелой когорты (D0 ≤ конец периода − 30 дн.). Не смешивается с rolling 30+ активностью (указана отдельно в source note)."],
    } as Record<KpiCardData["id"], [string, string]>,
    chartsHeading: "Аналитика роста и вовлечения",
    chartReg: "Рост регистраций",
    chartDau: "Ежедневные активные игроки (DAU)",
    chartWauMau: "WAU / MAU и Stickiness",
    chartNewRet: "Новые и вернувшиеся игроки",
    chartCum: "Накопительный рост участников",
    chartGames: "Начатые и завершённые игры",
    legendNew: "Новые",
    legendRet: "Вернувшиеся",
    legendStarted: "Начатые",
    legendCompleted: "Завершённые",
    stickinessLabel: "DAU / MAU (липкость)",
    funnelHeading: "Воронка привлечения и активации",
    funnelSubtitle: "Частичный учёт трафика (только явное согласие пользователя, не весь трафик сайта; без IP/email).",
    funnelStages: {
      visitor: "Посетитель (частично, opt-in)",
      registration: "Регистрация",
      first_game: "Первая игра",
      second_game: "Вторая игра",
      returning_user: "Вернувшийся (≥2 дн.)",
      regular_player: "Регулярный (≥5 игр)",
    } as Record<FunnelStageData["id"], string>,
    convPrev: "к пред. этапу",
    convStart: "от начала",
    healthHeading: "Здоровье проекта и рекомендации",
    healthStatuses: {
      healthy: "Норма",
      warning: "Внимание",
      critical: "Критично",
      insufficient_data: "Мало данных",
    },
    healthLabels: {
      retention: "Удержание (D30)",
      engagement: "Вовлечённость",
      content_quality: "Качество статусов",
      game_availability: "Доступность игр",
      moderation_backlog: "Очередь модерации",
      verification_coverage: "Верификация досье",
      daily_capacity: "Ёмкость Daily Quest",
    } as Record<HealthIndicatorData["id"], string>,
    healthDetails: {
      retention_no_mature_cohort: "Нет когорты возрастом ≥30 дней. Продолжайте сбор данных.",
      retention_measured: "Измерено по зрелой когорте участников.",
      engagement_no_sessions: "За период нет игровых сессий в агрегатах.",
      engagement_completion: "Доля завершённых сессий. Цель: ≥55%.",
      quality_status_mismatch: "Обнаружен рассинхрон verification_status («verified» вместо «Подтверждено»). Унифицируйте в PR 5.",
      quality_status_clean: "Все верифицированные записи используют единый статус.",
      availability_published_core: "Опубликованные досье, загадки, квесты и пакеты Quiz Night.",
      backlog_clear: "Черновиков и ожидающих проверки записей нет.",
      backlog_pending: "Есть досье/визуалы в draft или reviewed — требуется модерация.",
      verification_coverage_total: "Доля досье со статусом исторической верификации.",
      capacity_diff1_bottleneck: "Дефицит лёгких загадок (уровень 1): добавьте вводные вопросы для онбординга.",
      capacity_healthy: "Запас опубликованных загадок покрывает ежедневную выдачу при 10/день.",
    } as Record<string, string>,
    unavailableHeading: "Недоступные и исключённые метрики",
    unavailableReasons: {
      visitor_consent_pending: "Нет подтверждённых анонимных визитов (ждёт явного согласия пользователей).",
      rubric_client_graded: "Ответы рубрик принимают клиентский isCorrect и исключены из KPI до серверной проверки (PR 4).",
      static_games_ga4_only: "Статические игры (кроссворды, ребусы и др.) пока шлют события только в GA4 (до PR 4).",
      no_heartbeat_timestamp: "Длительность брошенных/активных сессий недоступна без heartbeat-метки.",
      cohort_younger_than_30d: "Для D30 Retention нет пользователей с первой активностью ≥30 дней назад.",
    } as Record<string, string>,
    statusExcluded: "Исключено",
  },
  en: {
    tabExecutive: "Executive Dashboard",
    tabGovernance: "Content & Visuals",
    presets: {
      today: "Today",
      yesterday: "Yesterday",
      "7d": "7D",
      "30d": "30D",
      "90d": "90D",
      "12m": "12M",
      custom: "Custom",
    } as Record<DateRangePreset, string>,
    apply: "Apply",
    rebuild: "Rebuild Rollups",
    rebuilding: "Rebuilding...",
    rebuildOk: "Daily rollups refreshed",
    rebuildErr: "Failed to rebuild rollups",
    rollupBannerTitle: "Daily rollups are not yet built for this date range",
    rollupBannerBody:
      "To protect Cloudflare D1 row-read quotas, this dashboard never runs heavy raw-table scans on GET requests. Click Rebuild Rollups (max 92 days per run).",
    strategyBadge: "Indexed rollups",
    rowsReadLabel: "est. rows read",
    rubricExcludedBadge: "rubric_attempts excluded",
    prevLabel: "Prev period",
    insufficientData: "Insufficient data",
    trackingUnavailable: "Tracking unavailable",
    kpiLabels: {
      total_registered_users: ["Total Registered Users", "All registered accounts as of the end of the selected period."],
      total_participants: ["Total Participants", "Distinct users and guests who have started at least one game session."],
      dau: ["DAU", "Daily active players (users + guests) on the latest UTC day in range."],
      wau: ["WAU", "Distinct active players in the trailing 7 UTC days."],
      mau: ["MAU", "Distinct active players in the trailing 30 UTC days."],
      new_registrations: ["New Registrations", "Accounts created inside the selected date range."],
      returning_users: ["Returning Users", "Distinct players active on a UTC day d inside the range whose first-ever active day is strictly earlier (first_seen < d)."],
      total_games_played: ["Completed Games", "Sessions reaching status=completed during the selected period."],
      total_questions_answered: ["Questions Answered", "Server-verified rows in game_answers (excludes client-trusted rubric_attempts)."],
      avg_session_duration_sec: ["Avg Session Duration", "Mean elapsed duration of completed sessions within (0, 4h]."],
      completion_rate_pct: ["Completion Rate", "Completed sessions divided by started sessions in range."],
      d30_retention_pct: ["Classic D30 Retention", "Strict exact-day cohort retention on D0+30 for mature cohorts (D0 ≤ range end − 30d). Kept distinct from unbounded rolling 30+ return activity (shown in source note)."],
    } as Record<KpiCardData["id"], [string, string]>,
    chartsHeading: "Growth & Engagement Trends",
    chartReg: "Registration Growth",
    chartDau: "Daily Active Users (DAU)",
    chartWauMau: "WAU / MAU & Stickiness",
    chartNewRet: "New vs Returning Players",
    chartCum: "Cumulative Participant Growth",
    chartGames: "Game Start vs Completion",
    legendNew: "New",
    legendRet: "Returning",
    legendStarted: "Started",
    legendCompleted: "Completed",
    stickinessLabel: "DAU / MAU stickiness",
    funnelHeading: "User Acquisition Funnel",
    funnelSubtitle: "Partial traffic measurement (opt-in anonymous sessions only — NOT total website traffic; no IP/email).",
    funnelStages: {
      visitor: "Visitor (partial, opt-in)",
      registration: "Registration",
      first_game: "First Game",
      second_game: "Second Game",
      returning_user: "Returning (≥2d)",
      regular_player: "Regular (≥5 games)",
    } as Record<FunnelStageData["id"], string>,
    convPrev: "vs prev",
    convStart: "vs start",
    healthHeading: "Project Health & Recommendations",
    healthStatuses: {
      healthy: "Healthy",
      warning: "Warning",
      critical: "Critical",
      insufficient_data: "Low data",
    },
    healthLabels: {
      retention: "Retention (D30)",
      engagement: "Engagement",
      content_quality: "Status Quality",
      game_availability: "Game Availability",
      moderation_backlog: "Moderation Backlog",
      verification_coverage: "Verification Coverage",
      daily_capacity: "Daily Quest Capacity",
    } as Record<HealthIndicatorData["id"], string>,
    healthDetails: {
      retention_no_mature_cohort: "No cohort ≥30 days old yet. Keep collecting daily activity.",
      retention_measured: "Measured on mature participant cohort.",
      engagement_no_sessions: "No game sessions recorded in rollups for this range.",
      engagement_completion: "Session completion ratio. Target: ≥55%.",
      quality_status_mismatch: "Verification status drift detected ('verified' vs 'Подтверждено'). Normalize in PR 5.",
      quality_status_clean: "All verified records use a consistent status label.",
      availability_published_core: "Published dossiers, riddles, quests and Quiz Night packs.",
      backlog_clear: "No draft or pending-review items.",
      backlog_pending: "Draft/reviewed dossiers or visual assets awaiting review.",
      verification_coverage_total: "Share of dossiers marked historically verified.",
      capacity_diff1_bottleneck: "Level-1 riddle deficit: add introductory questions for onboarding.",
      capacity_healthy: "Published riddle pool supports 10 tasks/day comfortably.",
    } as Record<string, string>,
    unavailableHeading: "Unavailable & Excluded Metrics",
    unavailableReasons: {
      visitor_consent_pending: "No opted-in anonymous visit sessions recorded yet.",
      rubric_client_graded: "Rubric answers trust client-supplied isCorrect and are excluded until server-graded (PR 4).",
      static_games_ga4_only: "Static puzzle formats currently emit GA4 events only (scheduled for PR 4).",
      no_heartbeat_timestamp: "Abandoned/in-progress duration unavailable without session heartbeat.",
      cohort_younger_than_30d: "No users have reached 30 days since first activity yet.",
    } as Record<string, string>,
    statusExcluded: "Excluded",
  },
};

function formatKpiValue(kpi: KpiCardData, locale: "ru" | "en"): string {
  if (kpi.value === null) return "—";
  if (kpi.unit === "pct") return `${kpi.value}%`;
  if (kpi.unit === "sec") {
    if (kpi.value >= 60) {
      const m = Math.floor(kpi.value / 60);
      const s = Math.round(kpi.value % 60);
      return locale === "ru" ? `${m}м ${s}с` : `${m}m ${s}s`;
    }
    return `${Math.round(kpi.value)}${locale === "ru" ? "с" : "s"}`;
  }
  return kpi.value.toLocaleString(locale === "ru" ? "ru-RU" : "en-US");
}

function Sparkline({ values, color = "#c08a2b" }: { values: number[]; color?: string }) {
  if (values.length < 2) {
    return <div className="h-7 w-full rounded bg-[#f9f7f2]" />;
  }
  const max = Math.max(...values, 1);
  const w = 120;
  const h = 28;
  const pts = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * w;
      const y = h - 3 - (v / max) * (h - 6);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-7 w-full" aria-hidden="true">
      <polyline fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" points={pts} />
    </svg>
  );
}

function BarSeriesChart({
  data,
  series,
  height = 150,
}: {
  data: GrowthSeriesPoint[];
  series: Array<{ key: keyof GrowthSeriesPoint; label: string; color: string }>;
  height?: number;
}) {
  const max = Math.max(
    1,
    ...data.map((d) =>
      series.reduce((sum, s) => sum + Number(d[s.key] ?? 0), 0)
    )
  );
  const barW = data.length > 0 ? Math.max(2, Math.min(20, 480 / Math.max(data.length, 1) - 2)) : 6;
  const viewW = Math.max(300, data.length * (barW + 2));

  return (
    <div>
      <svg viewBox={`0 0 ${viewW} ${height}`} className="w-full" style={{ height }} role="img" aria-label={series.map((s) => s.label).join(" vs ")}>
        {data.map((d, i) => {
          let yOffset = height - 18;
          const x = i * (barW + 2);
          return (
            <g key={d.day}>
              {series.map((s) => {
                const v = Number(d[s.key] ?? 0);
                const h = (v / max) * (height - 28);
                yOffset -= h;
                return (
                  <rect
                    key={String(s.key)}
                    x={x}
                    y={yOffset}
                    width={barW}
                    height={Math.max(0, h)}
                    rx={1.5}
                    fill={s.color}
                  >
                    <title>{`${d.day} · ${s.label}: ${v}`}</title>
                  </rect>
                );
              })}
            </g>
          );
        })}
        {data.length > 0 && (
          <>
            <text x={0} y={height - 4} fontSize={9} fill="#46566b">
              {data[0].day.slice(5)}
            </text>
            <text x={viewW} y={height - 4} fontSize={9} fill="#46566b" textAnchor="end">
              {data[data.length - 1].day.slice(5)}
            </text>
          </>
        )}
      </svg>
      <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-[#46566b]">
        {series.map((s) => (
          <span key={String(s.key)} className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: s.color }} />
            {s.label}
          </span>
        ))}
      </div>
    </div>
  );
}

function AreaLineChart({
  data,
  valueKey,
  color = "#0f1d30",
  fill = "rgba(192,138,43,0.16)",
  height = 150,
}: {
  data: GrowthSeriesPoint[];
  valueKey: keyof GrowthSeriesPoint;
  color?: string;
  fill?: string;
  height?: number;
}) {
  const values = data.map((d) => Number(d[valueKey] ?? 0));
  const max = Math.max(1, ...values);
  const w = 480;
  const plotH = height - 28;
  const pts = values.map((v, i) => {
    const x = values.length > 1 ? (i / (values.length - 1)) * w : w / 2;
    const y = 8 + plotH - (v / max) * plotH;
    return [x, y] as const;
  });
  const linePath = pts.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const areaPath =
    pts.length > 0
      ? `${linePath} L${pts[pts.length - 1][0].toFixed(1)},${(8 + plotH).toFixed(1)} L${pts[0][0].toFixed(1)},${(8 + plotH).toFixed(1)} Z`
      : "";

  return (
    <svg viewBox={`0 0 ${w} ${height}`} className="w-full" style={{ height }} role="img" aria-label={String(valueKey)}>
      {areaPath && <path d={areaPath} fill={fill} />}
      {linePath && <path d={linePath} fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />}
      {pts.map(([x, y], idx) => (
        <circle key={data[idx].day} cx={x} cy={y} r={values.length <= 31 ? 2.5 : 1.5} fill={color}>
          <title>{`${data[idx].day}: ${values[idx]}`}</title>
        </circle>
      ))}
      {data.length > 0 && (
        <>
          <text x={0} y={height - 4} fontSize={9} fill="#46566b">
            {data[0].day.slice(5)}
          </text>
          <text x={w} y={height - 4} fontSize={9} fill="#46566b" textAnchor="end">
            {data[data.length - 1].day.slice(5)}
          </text>
        </>
      )}
    </svg>
  );
}

export function ExecutiveDashboardClient({
  initialExecutive,
  initialOverview,
  actorEmail,
  canRebuildRollups,
  canViewContent,
}: {
  initialExecutive: ExecutiveDashboardPayload;
  initialOverview: AdminOverviewProp;
  actorEmail: string;
  canRebuildRollups: boolean;
  canViewContent: boolean;
}) {
  const { locale } = useAdminI18n();
  const c = EXEC_COPY[locale];

  const [tab, setTab] = useState<"executive" | "governance">("executive");
  const [exec, setExec] = useState<ExecutiveDashboardPayload>(initialExecutive);
  const [range, setRange] = useState<DateRangePreset>(initialExecutive.meta.range);
  const [customFrom, setCustomFrom] = useState(initialExecutive.meta.fromDay);
  const [customTo, setCustomTo] = useState(initialExecutive.meta.toDay);
  const [loading, setLoading] = useState(false);
  const [rebuilding, setRebuilding] = useState(false);
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [activeTooltip, setActiveTooltip] = useState<string | null>(null);

  const fetchRange = async (nextRange: DateRangePreset, from?: string, to?: string) => {
    setLoading(true);
    setNotice(null);
    try {
      const sp = new URLSearchParams({ range: nextRange });
      if (nextRange === "custom" && from && to) {
        sp.set("from", from);
        sp.set("to", to);
      }
      const res = await fetch(`/api/admin/executive?${sp.toString()}`);
      if (res.ok) {
        const data = (await res.json()) as ExecutiveDashboardPayload;
        setExec(data);
        setRange(data.meta.range);
        setCustomFrom(data.meta.fromDay);
        setCustomTo(data.meta.toDay);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRebuildRollups = async () => {
    setRebuilding(true);
    setNotice(null);
    try {
      // Clamp rebuild window to max 92 days ending at selected toDay
      const toDay = exec.meta.toDay;
      const fromDt = new Date(`${toDay}T00:00:00.000Z`);
      const span = Math.min(91, Math.max(29, exec.meta.dayCount - 1));
      fromDt.setUTCDate(fromDt.getUTCDate() - span);
      const fromDay = fromDt.toISOString().slice(0, 10);

      const res = await fetch("/api/admin/executive/rollup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fromDay, toDay }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setNotice({ kind: "err", text: `${c.rebuildErr}: ${err.error ?? res.status}` });
        return;
      }
      setNotice({ kind: "ok", text: c.rebuildOk });
      await fetchRange(range, customFrom, customTo);
    } finally {
      setRebuilding(false);
    }
  };

  const funnelMax = useMemo(
    () => Math.max(1, ...exec.funnel.map((s) => s.count ?? 0)),
    [exec.funnel]
  );

  return (
    <div className="space-y-6">
      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab("executive")}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
              tab === "executive"
                ? "bg-[#0f1d30] text-amber-100"
                : "border border-[#e5decb] bg-white text-[#46566b] hover:text-[#0f1d30]"
            }`}
          >
            {c.tabExecutive}
          </button>
          {canViewContent && (
            <button
              type="button"
              onClick={() => setTab("governance")}
              className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                tab === "governance"
                  ? "bg-[#0f1d30] text-amber-100"
                  : "border border-[#e5decb] bg-white text-[#46566b] hover:text-[#0f1d30]"
              }`}
            >
              {c.tabGovernance}
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#46566b]">
          <span className="inline-flex items-center gap-1 rounded-full border border-[#e5decb] bg-white px-2.5 py-1">
            <Database className="h-3 w-3 text-[#966819]" />
            {c.strategyBadge} · ~{exec.meta.estimatedRowsRead} {c.rowsReadLabel}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-amber-900">
            {c.rubricExcludedBadge}
          </span>
        </div>
      </div>

      {tab === "governance" && canViewContent ? (
        <AdminDashboardClient initialData={initialOverview} actorEmail={actorEmail} />
      ) : (
        <div className="space-y-6">
          {/* Date filter bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e5decb] bg-white p-3.5">
            <div className="flex flex-wrap gap-1.5">
              {(["today", "yesterday", "7d", "30d", "90d", "12m", "custom"] as DateRangePreset[]).map(
                (preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={loading}
                    onClick={() => {
                      if (preset === "custom") setRange("custom");
                      else void fetchRange(preset);
                    }}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                      range === preset
                        ? "bg-[#0f1d30] text-amber-200"
                        : "bg-[#f9f7f2] text-[#46566b] hover:bg-[#fcf5e6] hover:text-[#0f1d30]"
                    }`}
                  >
                    {c.presets[preset]}
                  </button>
                )
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {range === "custom" && (
                <>
                  <input
                    type="date"
                    value={customFrom}
                    onChange={(e) => setCustomFrom(e.target.value)}
                    className="h-8 rounded-lg border border-[#e5decb] bg-[#f9f7f2] px-2 text-xs text-[#0f1d30]"
                  />
                  <input
                    type="date"
                    value={customTo}
                    onChange={(e) => setCustomTo(e.target.value)}
                    className="h-8 rounded-lg border border-[#e5decb] bg-[#f9f7f2] px-2 text-xs text-[#0f1d30]"
                  />
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void fetchRange("custom", customFrom, customTo)}
                    className="h-8 rounded-lg bg-[#c08a2b] px-3 text-xs font-semibold text-white hover:bg-[#966819]"
                  >
                    {c.apply}
                  </button>
                </>
              )}

              {canRebuildRollups && (
                <button
                  type="button"
                  disabled={rebuilding}
                  onClick={() => void handleRebuildRollups()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#c08a2b]/50 bg-[#fcf5e6] px-3 text-xs font-semibold text-[#966819] hover:bg-[#c08a2b] hover:text-white disabled:opacity-60"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${rebuilding ? "animate-spin" : ""}`} />
                  {rebuilding ? c.rebuilding : c.rebuild}
                </button>
              )}
            </div>
          </div>

          {notice && (
            <div
              className={`rounded-xl border px-4 py-2.5 text-xs font-medium ${
                notice.kind === "ok"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                  : "border-rose-200 bg-rose-50 text-rose-900"
              }`}
            >
              {notice.text}
            </div>
          )}

          {!exec.meta.hasRollupData && (
            <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 p-4 text-xs text-amber-950">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <div>
                  <div className="font-semibold">{c.rollupBannerTitle}</div>
                  <p className="mt-0.5 text-amber-900/80">{c.rollupBannerBody}</p>
                </div>
              </div>
              <span className="tabular-nums text-[11px] text-amber-800">
                {exec.meta.fromDay} → {exec.meta.toDay}
              </span>
            </div>
          )}

          {/* 12 Executive KPI Cards */}
          <section className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {exec.kpis.map((kpi) => {
              const [title, desc] = c.kpiLabels[kpi.id];
              const isOpen = activeTooltip === kpi.id;
              return (
                <div
                  key={kpi.id}
                  className="relative flex flex-col justify-between rounded-2xl border border-[#e5decb] bg-white p-4 shadow-[0_1px_2px_rgba(15,29,48,0.03)]"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-medium text-[#46566b]">{title}</span>
                      <button
                        type="button"
                        onClick={() => setActiveTooltip(isOpen ? null : kpi.id)}
                        className="rounded-md p-0.5 text-slate-400 hover:bg-[#f9f7f2] hover:text-[#966819]"
                        aria-label={title}
                      >
                        <Info className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {isOpen && (
                      <div className="mt-1.5 rounded-lg border border-[#e5decb] bg-[#f9f7f2] p-2 text-[10px] leading-relaxed text-[#0f1d30]">
                        <div>{desc}</div>
                        <div className="mt-1 font-mono text-[9px] text-[#46566b]">
                          {kpi.sourceNote}
                        </div>
                      </div>
                    )}

                    <div className="mt-2 flex items-baseline gap-2">
                      <span className="tabular-nums font-serif text-2xl font-bold text-[#0f1d30]">
                        {formatKpiValue(kpi, locale)}
                      </span>
                      {kpi.changePct !== null && (
                        <span
                          className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                            kpi.changePct > 0
                              ? "bg-emerald-50 text-emerald-700"
                              : kpi.changePct < 0
                                ? "bg-rose-50 text-rose-700"
                                : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {kpi.changePct > 0 ? (
                            <ArrowUpRight className="h-3 w-3" />
                          ) : kpi.changePct < 0 ? (
                            <ArrowDownRight className="h-3 w-3" />
                          ) : null}
                          {kpi.changePct > 0 ? `+${kpi.changePct}%` : `${kpi.changePct}%`}
                        </span>
                      )}
                    </div>

                    {kpi.status !== "ok" ? (
                      <div className="mt-1 inline-block rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                        {kpi.status === "tracking_unavailable"
                          ? c.trackingUnavailable
                          : c.insufficientData}
                      </div>
                    ) : (
                      <div className="mt-1 text-[10px] text-[#46566b]">
                        {c.prevLabel}:{" "}
                        {kpi.previousValue !== null
                          ? formatKpiValue({ ...kpi, value: kpi.previousValue }, locale)
                          : "—"}
                      </div>
                    )}
                  </div>

                  <div className="mt-3">
                    <Sparkline values={kpi.trend} />
                  </div>
                </div>
              );
            })}
          </section>

          {/* Growth Analytics (6 charts) */}
          <section className="space-y-3">
            <h2 className="flex items-center gap-2 font-serif text-lg font-bold text-[#0f1d30]">
              <TrendingUp className="h-4 w-4 text-[#c08a2b]" />
              {c.chartsHeading}
            </h2>
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="rounded-2xl border border-[#e5decb] bg-white p-4">
                <div className="mb-3 text-xs font-semibold text-[#0f1d30]">{c.chartReg}</div>
                <BarSeriesChart
                  data={exec.charts.series}
                  series={[{ key: "registrations", label: c.chartReg, color: "#0f1d30" }]}
                />
              </div>

              <div className="rounded-2xl border border-[#e5decb] bg-white p-4">
                <div className="mb-3 text-xs font-semibold text-[#0f1d30]">{c.chartDau}</div>
                <AreaLineChart data={exec.charts.series} valueKey="dau" color="#c08a2b" />
              </div>

              <div className="rounded-2xl border border-[#e5decb] bg-white p-4">
                <div className="mb-3 text-xs font-semibold text-[#0f1d30]">{c.chartNewRet}</div>
                <BarSeriesChart
                  data={exec.charts.series}
                  series={[
                    { key: "newUsers", label: c.legendNew, color: "#0f1d30" },
                    { key: "returningUsers", label: c.legendRet, color: "#c08a2b" },
                  ]}
                />
              </div>

              <div className="rounded-2xl border border-[#e5decb] bg-white p-4">
                <div className="mb-3 text-xs font-semibold text-[#0f1d30]">{c.chartCum}</div>
                <AreaLineChart
                  data={exec.charts.series}
                  valueKey="cumulativeParticipants"
                  color="#0f1d30"
                  fill="rgba(15,29,48,0.12)"
                />
              </div>

              <div className="rounded-2xl border border-[#e5decb] bg-white p-4">
                <div className="mb-3 text-xs font-semibold text-[#0f1d30]">{c.chartGames}</div>
                <BarSeriesChart
                  data={exec.charts.series}
                  series={[
                    { key: "gamesStarted", label: c.legendStarted, color: "#94a3b8" },
                    { key: "gamesCompleted", label: c.legendCompleted, color: "#15803d" },
                  ]}
                />
              </div>

              <div className="flex flex-col justify-between rounded-2xl border border-[#e5decb] bg-white p-4">
                <div className="text-xs font-semibold text-[#0f1d30]">{c.chartWauMau}</div>
                <div className="my-4 grid grid-cols-3 gap-3 text-center">
                  <div className="rounded-xl bg-[#f9f7f2] p-3">
                    <div className="text-[10px] uppercase tracking-wider text-[#46566b]">DAU</div>
                    <div className="mt-1 tabular-nums font-serif text-xl font-bold text-[#0f1d30]">
                      {exec.charts.wauMauLatest.dau ?? "—"}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#f9f7f2] p-3">
                    <div className="text-[10px] uppercase tracking-wider text-[#46566b]">WAU</div>
                    <div className="mt-1 tabular-nums font-serif text-xl font-bold text-[#0f1d30]">
                      {exec.charts.wauMauLatest.wau ?? "—"}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#f9f7f2] p-3">
                    <div className="text-[10px] uppercase tracking-wider text-[#46566b]">MAU</div>
                    <div className="mt-1 tabular-nums font-serif text-xl font-bold text-[#966819]">
                      {exec.charts.wauMauLatest.mau ?? "—"}
                    </div>
                  </div>
                </div>
                <div className="rounded-xl border border-[#e5decb] bg-[#fcf5e6]/60 px-3 py-2 text-xs text-[#0f1d30]">
                  {c.stickinessLabel}:{" "}
                  <strong className="tabular-nums">
                    {exec.charts.wauMauLatest.stickinessPct !== null
                      ? `${exec.charts.wauMauLatest.stickinessPct}%`
                      : c.insufficientData}
                  </strong>
                </div>
              </div>
            </div>
          </section>

          {/* Acquisition Funnel + Project Health */}
          <div className="grid items-start gap-6 lg:grid-cols-12">
            <section className="rounded-2xl border border-[#e5decb] bg-white p-5 lg:col-span-5">
              <h2 className="font-serif text-lg font-bold text-[#0f1d30]">
                {c.funnelHeading}
              </h2>
              <p className="mt-1 text-[11px] text-[#46566b]">{c.funnelSubtitle}</p>
              <div className="mt-4 space-y-3">
                {exec.funnel.map((stage) => {
                  const pctWidth =
                    stage.count !== null ? Math.max(4, Math.round((stage.count / funnelMax) * 100)) : 0;
                  return (
                    <div key={stage.id} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-[#0f1d30]">
                          {c.funnelStages[stage.id]}
                        </span>
                        <span className="tabular-nums text-[#46566b]">
                          {stage.status === "ok" && stage.count !== null ? (
                            <>
                              <strong className="text-[#0f1d30]">{stage.count}</strong>
                              {stage.conversionFromPrevPct !== null && (
                                <span className="ml-1.5 text-[10px]">
                                  ({stage.conversionFromPrevPct}% {c.convPrev})
                                </span>
                              )}
                            </>
                          ) : (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px]">
                              {stage.status === "tracking_unavailable"
                                ? c.trackingUnavailable
                                : c.insufficientData}
                            </span>
                          )}
                        </span>
                      </div>
                      <div className="h-2.5 overflow-hidden rounded-full bg-[#f9f7f2]">
                        {pctWidth > 0 && (
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#0f1d30] to-[#c08a2b]"
                            style={{ width: `${pctWidth}%` }}
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="rounded-2xl border border-[#e5decb] bg-white p-5 lg:col-span-7">
              <h2 className="font-serif text-lg font-bold text-[#0f1d30]">
                {c.healthHeading}
              </h2>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {exec.health.map((item) => {
                  const statusColor =
                    item.status === "healthy"
                      ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                      : item.status === "warning"
                        ? "bg-amber-50 text-amber-900 border-amber-200"
                        : item.status === "critical"
                          ? "bg-rose-50 text-rose-900 border-rose-200"
                          : "bg-slate-50 text-slate-700 border-slate-200";
                  const Icon =
                    item.status === "healthy"
                      ? CheckCircle2
                      : item.status === "critical"
                        ? ShieldAlert
                        : item.status === "warning"
                          ? AlertTriangle
                          : Info;
                  return (
                    <div
                      key={item.id}
                      className="rounded-xl border border-[#e5decb] bg-[#f9f7f2]/60 p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#0f1d30]">
                          {c.healthLabels[item.id]}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${statusColor}`}
                        >
                          <Icon className="h-3 w-3" />
                          {c.healthStatuses[item.status]}
                        </span>
                      </div>
                      <div className="mt-1.5 tabular-nums font-serif text-xl font-bold text-[#0f1d30]">
                        {item.metricValue === null
                          ? "—"
                          : item.unit === "pct"
                            ? `${item.metricValue}%`
                            : item.unit === "days"
                              ? `${item.metricValue}d`
                              : item.metricValue.toLocaleString(locale === "ru" ? "ru-RU" : "en-US")}
                      </div>
                      <p className="mt-1 text-[11px] leading-snug text-[#46566b]">
                        {c.healthDetails[item.detailCode] ?? item.detailCode}
                      </p>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Unavailable / Excluded Metrics Transparency */}
          <section className="rounded-2xl border border-[#e5decb] bg-white p-5">
            <h2 className="font-serif text-base font-bold text-[#0f1d30]">
              {c.unavailableHeading}
            </h2>
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {exec.unavailableMetrics.map((m) => (
                <div
                  key={m.id}
                  className="rounded-xl border border-[#e5decb]/80 bg-[#f9f7f2] p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold text-[#0f1d30]">
                      {m.id}
                    </span>
                    <span className="shrink-0 whitespace-nowrap rounded bg-slate-200/80 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-slate-700">
                      {m.status === "excluded_untrusted"
                        ? c.statusExcluded
                        : m.status === "tracking_unavailable"
                          ? c.trackingUnavailable
                          : c.insufficientData}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#46566b]">
                    {c.unavailableReasons[m.reasonCode] ?? m.reasonCode}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
