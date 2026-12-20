import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowRight, Clock, ShieldCheck } from "lucide-react";
import { getRequestIdentity } from "@/lib/identity";
import {
  ADMIN_NAV_ITEMS,
  hasPermission,
  resolveUserAccess,
} from "@/lib/admin-rbac";
import { getRequestAdminI18n } from "@/lib/admin-i18n-server";

export const dynamic = "force-dynamic";

const ROADMAP_DETAILS: Record<
  string,
  { scopeRu: string[]; scopeEn: string[]; reuses: string[] }
> = {
  users: {
    scopeRu: [
      "Реестр зарегистрированных пользователей с поиском и фильтрами",
      "Индивидуальная карточка: обучение, форматы, история, вовлечённость (без лишних PII)",
      "Сегментация: активные, снижающиеся, неактивные",
    ],
    scopeEn: [
      "Searchable, filterable directory of registered participants",
      "Individual profile: learning, formats, history, engagement (no unnecessary PII)",
      "Segmentation: active, declining, inactive",
    ],
    reuses: ["users", "game_sessions", "game_answers", "rubric_attempts", "user_collection"],
  },
  intelligence: {
    scopeRu: [
      "5 уровней знаний с минимальным порогом уникальных вопросов и весом сложности",
      "Тепловая карта по 6 реальным эпохам JHQ",
      "Аналитика 8 категорий и тем рубрик + когорты D1/D7/D14/D30",
    ],
    scopeEn: [
      "5 knowledge tiers with minimum unique question thresholds and difficulty weighting",
      "Heatmap across the 6 existing JHQ historical epochs",
      "8-category & rubric topic analytics + D1/D7/D14/D30 cohorts",
    ],
    reuses: ["persons", "riddles", "game_answers", "rubric_attempts"],
  },
  games: {
    scopeRu: [
      "Сравнение всех реальных форматов (DB + статические + Game Factory)",
      "Рейтинг популярности, процент завершения, отказы и сложные вопросы",
      "Серверная телеметрия статических игр и рубрик + устранение клиентского isCorrect",
    ],
    scopeEn: [
      "Comparison across all real formats (DB + static + Game Factory)",
      "Format popularity ranking, completion, abandonment and outlier questions",
      "Server-side telemetry for static games/rubrics + fixing client-trusted isCorrect",
    ],
    reuses: ["game_sessions", "game_answers", "analytics_events", "game_publications"],
  },
  content: {
    scopeRu: [
      "Раздельный учёт персон, досье, загадок, уникальных вопросов, инстансов, публикаций и верификации",
      "Трёхсторонняя сверка: prod D1 vs repo JSON vs локальная БД",
      "Калькулятор ёмкости контента (5 / 10 / 15 / 20 задач в день по формату, эпохе и сложности)",
    ],
    scopeEn: [
      "Separate tracking of persons, dossiers, riddles, unique questions, instances, published & verified tasks",
      "Three-way reconciliation: prod D1 vs repo JSON vs local DB",
      "Content capacity calculator (5 / 10 / 15 / 20 tasks/day by format, epoch & difficulty)",
    ],
    reuses: ["persons", "riddles", "quests", "visual_assets", "audio_assets"],
  },
  "crossword-studio": {
    scopeRu: [
      "Ручной редактор сетки, подсказок и пересечений",
      "Детерминированная CSP-генерация и AI-подсказки (строго через 4-way gate)",
      "10 автоматических проверок, превью desktop/mobile и публикация через Game Factory",
    ],
    scopeEn: [
      "Manual grid, clue and intersection editor",
      "Deterministic CSP generation and AI hints (strictly behind 4-way gate)",
      "10 automated checks, desktop/mobile preview and Game Factory publishing",
    ],
    reuses: ["crossword-solver.ts", "crossword-csp.ts", "game_generation_candidates", "game_publications"],
  },
  moderation: {
    scopeRu: [
      "Единая очередь проверки правок, жалоб пользователей и кандидатов",
      "Комментарии, запросы доработки и контроль просрочек",
      "Метрики качества работы модераторов (не только скорость)",
    ],
    scopeEn: [
      "Unified review queue for drafts, user reports and candidates",
      "Comments, revision requests and overdue tracking",
      "Moderator quality metrics (not just approval speed)",
    ],
    reuses: ["content_audit_logs", "game_generation_candidates", "persons", "visual_assets"],
  },
  "fact-checking": {
    scopeRu: [
      "Разделение автоматической валидации (AI/solver) и исторической верификации",
      "Обязательные первоисточники и подтверждение происхождения (K1–K5)",
      "Очередь перепроверки и постпубликационных правок",
    ],
    scopeEn: [
      "Separate automated validation (AI/solver) from historical verification",
      "Mandatory primary sources and origin evidence (K1–K5)",
      "Re-verification queue and post-publication corrections",
    ],
    reuses: ["persons", "visual_assets", "audio_assets"],
  },
  "daily-challenge": {
    scopeRu: [
      "PR 8A — My Daily Quest (пользовательский конструктор подписки: форматы, 5/10/15/20 задач, эпохи, темы, сложность, язык, частота, время, каналы, повторы, pause/resume/cancel)",
      "PR 8B — Personal Game Director (персональная генерация только из опубликованного и верифицированного контента без дублей)",
      "PR 8C — Admin Subscription Management (счётчики подписок, интересы, выполнение, удержание, инспекция и спрос vs ёмкость контента)",
    ],
    scopeEn: [
      "PR 8A — My Daily Quest user subscription builder (formats, 5/10/15/20 tasks, epochs, topics, difficulty, language, frequency, delivery time, channels, repetition, pause/resume/cancel)",
      "PR 8B — Personal Game Director (eligible published + verified content only, deduplicated packages & tasks)",
      "PR 8C — Admin Subscription Management (counts, interests, completion, retention, inspection, demand vs capacity)",
    ],
    reuses: ["game-engine.ts", "game_sessions", "analytics_events", "persons", "riddles"],
  },
  notifications: {
    scopeRu: [
      "Черновики уведомлений, дайджестов и реактивационных кампаний",
      "Фильтры по сегментам, форматам, уровню знаний и интересам",
      "Строгий учёт согласия пользователей — без автоотправки без одобрения",
    ],
    scopeEn: [
      "Draft notifications, weekly digests and reactivation campaigns",
      "Filters by segment, format, knowledge level and interests",
      "Strict consent enforcement — no auto-send without approval",
    ],
    reuses: ["users", "analytics_events"],
  },
  reports: {
    scopeRu: [
      "Экспорт CSV/Excel: пользователи, игры, контент, модерация, знания, когорты",
      "Фильтры по периоду и сохранённые конфигурации отчётов",
    ],
    scopeEn: [
      "CSV/Excel exports: users, games, content, moderation, learning, cohorts",
      "Date filters and saved report configurations",
    ],
    reuses: ["analytics_events", "game_sessions", "content_audit_logs"],
  },
  "system-health": {
    scopeRu: [
      "Живой пинг БД (без 5-минутного кэша), мониторинг лимита чтений D1 и ошибок API",
      "Статус AI-задач, ошибок генерации, валидации и готовности Daily Quest",
      "Без вывода ключей, токенов или чувствительных данных инфраструктуры",
    ],
    scopeEn: [
      "Live uncached DB ping, D1 daily read-quota monitoring and API error tracking",
      "AI job failures, generation/validation errors and Daily Quest readiness",
      "Zero API keys, tokens or sensitive infrastructure secrets exposed",
    ],
    reuses: ["ai_jobs", "ai_usage_logs", "game_generation_runs", "game_validation_results"],
  },
};

export default async function AdminPlannedSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  const item = ADMIN_NAV_ITEMS.find(
    (nav) => nav.href === `/admin/${section}` && nav.status === "planned"
  );
  if (!item) notFound();

  const [{ locale, dict }, identity] = await Promise.all([
    getRequestAdminI18n(),
    getRequestIdentity(),
  ]);
  if (!identity.user) redirect("/admin");

  const access = await resolveUserAccess(identity.user.id, identity.user.role);
  if (!hasPermission(access.permissions, item.requiredPermission)) {
    return (
      <div className="rounded-2xl border border-[#e5decb] bg-white p-8 text-center">
        <h1 className="font-serif text-xl font-bold text-[#0f1d30]">
          {dict.auth.accessRestricted}
        </h1>
        <p className="mt-2 text-sm text-[#46566b]">
          {dict.auth.permissionRequired}{" "}
          <code className="rounded bg-[#f9f7f2] px-1.5 py-0.5">
            {item.requiredPermission}
          </code>
          .
        </p>
      </div>
    );
  }

  const details = ROADMAP_DETAILS[item.id];
  const navText = dict.nav[item.id];
  const scopeList = details ? (locale === "en" ? details.scopeEn : details.scopeRu) : [];

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="rounded-3xl border border-[#e5decb] bg-white p-6 shadow-xs sm:p-8">
        <div className="inline-flex items-center gap-2 rounded-full bg-[#fcf5e6] px-3 py-1 text-xs font-semibold text-[#966819]">
          <Clock className="h-3.5 w-3.5" />
          {dict.planned.badgePrefix} {item.plannedPr}
        </div>
        <h1 className="mt-3 font-serif text-2xl font-bold text-[#0f1d30] sm:text-3xl">
          {navText?.label ?? item.label}
        </h1>
        <p className="mt-2 text-sm text-[#46566b]">
          {navText?.description ?? item.description}
        </p>
        <p className="mt-3 rounded-xl border border-[#e5decb]/80 bg-[#f9f7f2] px-4 py-3 text-xs text-[#0f1d30]">
          {dict.planned.honestyNoticePrefix} <strong>{item.plannedPr}</strong>
          {dict.planned.honestyNoticeSuffix}
        </p>

        {details && (
          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#966819]">
                {dict.planned.scopeHeading}
              </h2>
              <ul className="mt-2.5 space-y-2 text-xs text-[#0f1d30]">
                {scopeList.map((line) => (
                  <li key={line} className="flex items-start gap-2">
                    <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#c08a2b]" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#966819]">
                {dict.planned.reusesHeading}
              </h2>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {details.reuses.map((ref) => (
                  <span
                    key={ref}
                    className="rounded-lg border border-[#e5decb] bg-[#f9f7f2] px-2.5 py-1 font-mono text-[11px] text-[#0f1d30]"
                  >
                    {ref}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

        <div className="mt-6 flex flex-wrap gap-3 border-t border-[#e5decb] pt-5">
          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0f1d30] px-4 py-2 text-xs font-semibold text-amber-100 hover:bg-[#966819]"
          >
            {dict.planned.backToOverview} <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            href="/admin/audit"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#e5decb] bg-white px-4 py-2 text-xs font-semibold text-[#0f1d30] hover:border-[#c08a2b]"
          >
            {dict.planned.auditBtn}
          </Link>
        </div>
      </div>
    </div>
  );
}
