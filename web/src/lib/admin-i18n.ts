// ============================================================================
// JHQ ADMIN COMMAND CENTER — LIGHTWEIGHT I18N (RU default, EN active, HE-ready)
// Uses explicit locale codes + direction helper so Hebrew (RTL) can be enabled
// later by adding its dictionary entry without restructuring layout components.
// ============================================================================

export type AdminLocale = "ru" | "en";
export type AdminLocaleWithFuture = AdminLocale | "he";

export const ADMIN_LOCALE_COOKIE = "jhq_admin_locale";
export const ADMIN_DEFAULT_LOCALE: AdminLocale = "ru";
export const ADMIN_ACTIVE_LOCALES: readonly AdminLocale[] = ["ru", "en"] as const;

export const ADMIN_LOCALE_DIRECTION: Readonly<Record<AdminLocaleWithFuture, "ltr" | "rtl">> = {
  ru: "ltr",
  en: "ltr",
  he: "rtl",
};

export function resolveAdminLocale(raw: string | undefined | null): AdminLocale {
  const normalized = (raw ?? "").trim().toLowerCase();
  if (normalized === "en") return "en";
  return "ru";
}

export function getAdminLocaleDirection(locale: AdminLocaleWithFuture): "ltr" | "rtl" {
  return ADMIN_LOCALE_DIRECTION[locale] ?? "ltr";
}

export interface AdminNavTranslation {
  label: string;
  description: string;
}

export interface AdminDictionary {
  brandSubtitle: string;
  backToSite: string;
  searchPlaceholder: string;
  searchLoading: string;
  searchEmpty: string;
  searchGroupSections: string;
  searchGroupPersons: string;
  searchGroupModels: string;
  searchGroupAudit: string;
  statusActive: string;
  groups: {
    overview: string;
    audience: string;
    content: string;
    operations: string;
    system: string;
  };
  nav: Record<string, AdminNavTranslation>;
  auth: {
    loginRequiredTitle: string;
    loginRequiredBody: string;
    goToProfile: string;
    forbiddenTitle: string;
    forbiddenBodyPrefix: string;
    forbiddenBodySuffix: string;
    goHome: string;
    accessRestricted: string;
    permissionRequired: string;
  };
  overview: {
    eyebrow: string;
    title: string;
    quizNightBtn: string;
    teamBtn: string;
    auditBtn: string;
    contentPermNotice: string;
  };
  team: {
    totalAccounts: string;
    staffAccounts: string;
    suspendedAccounts: string;
    tabUsers: string;
    tabMatrix: string;
    searchPlaceholder: string;
    allRoles: string;
    colUser: string;
    colRoles: string;
    colStatus: string;
    colRegistered: string;
    colLastActive: string;
    colAction: string;
    statusActive: string;
    statusSuspended: string;
    manageBtn: string;
    readOnly: string;
    emptyUsers: string;
    permCol: string;
    modalTitle: string;
    yourAccount: string;
    primaryRole: string;
    extraRoles: string;
    accountStatus: string;
    statusOptActive: string;
    statusOptSuspended: string;
    reasonLabel: string;
    reasonPlaceholder: string;
    cancel: string;
    save: string;
    saving: string;
    saveError: string;
    savedToastPrefix: string;
    savedToastSuffix: string;
  };
  audit: {
    policiesHeading: string;
    policies: readonly string[];
    searchPlaceholder: string;
    allActions: string;
    allEntities: string;
    fromDateLabel: string;
    toDateLabel: string;
    recordsLabel: string;
    shownLabel: string;
    colTime: string;
    colActor: string;
    colAction: string;
    colEntity: string;
    colSummary: string;
    beforeLabel: string;
    afterLabel: string;
    metadataLabel: string;
    empty: string;
    prev: string;
    next: string;
  };
  planned: {
    badgePrefix: string;
    honestyNoticePrefix: string;
    honestyNoticeSuffix: string;
    scopeHeading: string;
    reusesHeading: string;
    backToOverview: string;
    auditBtn: string;
  };
}

const RU: AdminDictionary = {
  brandSubtitle: "Центр управления",
  backToSite: "Вернуться на сайт",
  searchPlaceholder: "Поиск: разделы, ID, аудит...",
  searchLoading: "Поиск...",
  searchEmpty: "Ничего не найдено",
  searchGroupSections: "Разделы",
  searchGroupPersons: "Досье",
  searchGroupModels: "AI-модели",
  searchGroupAudit: "Журнал аудита",
  statusActive: "Активно",
  groups: {
    overview: "Обзор",
    audience: "Аудитория и игры",
    content: "Контент и студии",
    operations: "Операции",
    system: "Система",
  },
  nav: {
    dashboard: {
      label: "Обзор",
      description: "Сводка KPI, роста, воронки, здоровья проекта и управления контентом.",
    },
    users: {
      label: "Пользователи",
      description: "Реестр участников, фильтры, статусы и карточки профилей.",
    },
    intelligence: {
      label: "Аналитика знаний",
      description: "Уровни знаний, тепловая карта 6 эпох, 8 категорий и когорты удержания.",
    },
    games: {
      label: "Аналитика игр",
      description: "Сравнение форматов, доходимость, точность, отвалы и повторы.",
    },
    content: {
      label: "Библиотека контента",
      description: "Сверка D1/JSON/витрины, дубликаты и калькулятор ёмкости контента.",
    },
    "crossword-studio": {
      label: "Crossword Studio",
      description: "Редактор сеток, CSP/AI генерация, 10 автопроверок и превью.",
    },
    "game-factory": {
      label: "Game Factory",
      description: "Запуски генераторов, валидация кандидатов, публикация и откат.",
    },
    "ai-models": {
      label: "AI Model Lab",
      description: "Реестр моделей Hugging Face / Kaggle и маршруты 5 AI-агентов.",
    },
    moderation: {
      label: "Модерация",
      description: "Очередь проверки правок, жалобы пользователей и метрики команды.",
    },
    "fact-checking": {
      label: "Фактчекинг",
      description: "Исторические первоисточники и верификация отдельно от AI-оценки.",
    },
    "daily-challenge": {
      label: "Мой дневной квиз",
      description: "PR 8A (подписки), PR 8B (Personal Game Director), PR 8C (управление и аналитика).",
    },
    team: {
      label: "Команда и роли",
      description: "Назначение ролей, матрица гранулярных прав и статусы аккаунтов.",
    },
    notifications: {
      label: "Кампании и уведомления",
      description: "Черновики рассылок и уведомлений с учётом согласия пользователей.",
    },
    "offer-requests": {
      label: "Заявки Pro и Квиз-найт",
      description: "Заявки на Pro и Квиз-найт: имя, контакт, организация и выгрузка CSV.",
    },
    reports: {
      label: "Отчёты и экспорт",
      description: "Выгрузки CSV/Excel и сохранённые конфигурации отчётов.",
    },
    "system-health": {
      label: "Состояние системы",
      description: "Живой пинг БД, квота D1, ошибки API/AI-задач и готовность Daily Quiz.",
    },
    audit: {
      label: "Настройки и аудит",
      description: "Журнал всех действий с фильтрами, before/after diff и политиками безопасности.",
    },
  },
  auth: {
    loginRequiredTitle: "Требуется вход в административный аккаунт",
    loginRequiredBody:
      "Центр управления Jewish History Quiz защищён гранулярной ролевой авторизацией (RBAC) на стороне сервера.",
    goToProfile: "Войти в профиль",
    forbiddenTitle: "Недостаточно прав доступа",
    forbiddenBodyPrefix: "Ваша роль (",
    forbiddenBodySuffix: ") не имеет доступа к разделу администрирования.",
    goHome: "На главную",
    accessRestricted: "Доступ ограничен",
    permissionRequired: "Требуется разрешение",
  },
  overview: {
    eyebrow: "Центр управления · PR 1 Foundation + PR 2 Executive Dashboard",
    title: "Обзор платформы",
    quizNightBtn: "Студия Quiz Night →",
    teamBtn: "Команда и роли →",
    auditBtn: "Журнал аудита →",
    contentPermNotice: "Доступ к обзору контента требует разрешения content:view.",
  },
  team: {
    totalAccounts: "Всего аккаунтов",
    staffAccounts: "Сотрудники (admin/mod/editor)",
    suspendedAccounts: "Заблокировано",
    tabUsers: "Команда и аккаунты",
    tabMatrix: "Матрица прав",
    searchPlaceholder: "Имя, логин или email...",
    allRoles: "Все роли",
    colUser: "Пользователь",
    colRoles: "Роли",
    colStatus: "Статус",
    colRegistered: "Регистрация",
    colLastActive: "Активность",
    colAction: "Действие",
    statusActive: "Активен",
    statusSuspended: "Заблокирован",
    manageBtn: "Управлять",
    readOnly: "Только просмотр",
    emptyUsers: "Аккаунты не найдены",
    permCol: "Разрешение",
    modalTitle: "Права доступа",
    yourAccount: "ваш аккаунт",
    primaryRole: "Основная роль",
    extraRoles: "Дополнительные роли (аддитивно)",
    accountStatus: "Статус аккаунта",
    statusOptActive: "Активен",
    statusOptSuspended: "Заблокирован (отзыв доступа)",
    reasonLabel: "Причина изменения (для журнала аудита)",
    reasonPlaceholder: "Например: назначен модератором контента",
    cancel: "Отмена",
    save: "Сохранить и записать в аудит",
    saving: "Сохранение...",
    saveError: "Не удалось обновить права",
    savedToastPrefix: "Права для ",
    savedToastSuffix: " обновлены и записаны в журнал аудита.",
  },
  audit: {
    policiesHeading: "Политики безопасности и аудита (PR 1 активны)",
    policies: [
      "Fallback-пароль администратора отключён (требуется env)",
      "Cookies: HttpOnly, SameSite=Lax, Secure на HTTPS",
      "Публикация отделена от editor/moderator (нужен content:publish)",
      "Секреты/пароли/токены автоматически маскируются в аудите",
    ],
    searchPlaceholder: "Поиск по ID, актору, описанию...",
    allActions: "Все действия",
    allEntities: "Все сущности",
    fromDateLabel: "С даты",
    toDateLabel: "По дату",
    recordsLabel: "Записей:",
    shownLabel: "Показано",
    colTime: "Время (UTC)",
    colActor: "Актор",
    colAction: "Действие",
    colEntity: "Объект",
    colSummary: "Описание",
    beforeLabel: "До изменения (before)",
    afterLabel: "После изменения (after)",
    metadataLabel: "Метаданные",
    empty: "События по заданным фильтрам не найдены",
    prev: "← Назад",
    next: "Далее →",
  },
  planned: {
    badgePrefix: "Запланировано в",
    honestyNoticePrefix:
      "Раздел намеренно не показывает вымышленные цифры или демо-графики. Реальные данные и инструменты будут подключены на этапе",
    honestyNoticeSuffix: ".",
    scopeHeading: "Что войдёт в модуль",
    reusesHeading: "Переиспользуемые таблицы и модули",
    backToOverview: "Перейти в Обзор",
    auditBtn: "Журнал аудита",
  },
};

const EN: AdminDictionary = {
  brandSubtitle: "Admin Center",
  backToSite: "Back to site",
  searchPlaceholder: "Search: sections, IDs, audit...",
  searchLoading: "Searching...",
  searchEmpty: "No results found",
  searchGroupSections: "Sections",
  searchGroupPersons: "Dossiers",
  searchGroupModels: "AI Models",
  searchGroupAudit: "Audit Log",
  statusActive: "Live",
  groups: {
    overview: "Overview",
    audience: "Audience & Games",
    content: "Content & Studios",
    operations: "Operations",
    system: "System",
  },
  nav: {
    dashboard: {
      label: "Executive Dashboard",
      description: "KPIs, growth trends, acquisition funnel, project health and content governance.",
    },
    users: {
      label: "Users & Participants",
      description: "Participant directory, filters, account statuses and profiles.",
    },
    intelligence: {
      label: "User Intelligence",
      description: "Knowledge levels, 6-epoch heatmap, 8 categories and retention cohorts.",
    },
    games: {
      label: "Game Analytics",
      description: "Format comparison, completion, accuracy, abandonment and repeats.",
    },
    content: {
      label: "Content Library",
      description: "D1 / JSON / storefront reconciliation, duplicates and capacity calculator.",
    },
    "crossword-studio": {
      label: "Crossword Studio",
      description: "Grid editor, CSP/AI generation, 10 automated checks and preview.",
    },
    "game-factory": {
      label: "Game Factory",
      description: "Generator runs, candidate validation, publication and rollback.",
    },
    "ai-models": {
      label: "AI Model Lab",
      description: "Hugging Face / Kaggle model registry and 5 AI agent routes.",
    },
    moderation: {
      label: "Content Moderation",
      description: "Review queues, user reports and moderator quality metrics.",
    },
    "fact-checking": {
      label: "Fact Checking",
      description: "Historical sources and factual verification separate from AI confidence.",
    },
    "daily-challenge": {
      label: "My Daily Quiz",
      description: "PR 8A (user subscriptions), PR 8B (Personal Game Director), PR 8C (admin).",
    },
    team: {
      label: "Team & Roles",
      description: "Role assignments, granular permission matrix and account statuses.",
    },
    notifications: {
      label: "Notifications & Campaigns",
      description: "Notification drafts and campaigns respecting explicit user consent.",
    },
    "offer-requests": {
      label: "Pro and Quiz Night requests",
      description: "Pro and Quiz Night requests with contact details and CSV export.",
    },
    reports: {
      label: "Reports & Export",
      description: "CSV/Excel exports and saved report configurations.",
    },
    "system-health": {
      label: "System Health",
      description: "Live DB ping, D1 quota monitoring, API/AI failures and Daily Quiz readiness.",
    },
    audit: {
      label: "Settings & Audit Log",
      description: "Full action log with filters, before/after diffs and security policies.",
    },
  },
  auth: {
    loginRequiredTitle: "Administrator sign-in required",
    loginRequiredBody:
      "The Jewish History Quiz Command Center is protected by backend-enforced granular RBAC.",
    goToProfile: "Go to Profile",
    forbiddenTitle: "Insufficient permissions",
    forbiddenBodyPrefix: "Your role (",
    forbiddenBodySuffix: ") does not grant access to the Admin Command Center.",
    goHome: "Return home",
    accessRestricted: "Access restricted",
    permissionRequired: "Required permission",
  },
  overview: {
    eyebrow: "Command Center · PR 1 Foundation + PR 2 Executive Dashboard",
    title: "Platform Overview",
    quizNightBtn: "Quiz Night Studio →",
    teamBtn: "Team & Roles →",
    auditBtn: "Audit Log →",
    contentPermNotice: "Viewing content overview requires content:view permission.",
  },
  team: {
    totalAccounts: "Total Accounts",
    staffAccounts: "Staff (admin/mod/editor)",
    suspendedAccounts: "Suspended",
    tabUsers: "Team & Accounts",
    tabMatrix: "Permission Matrix",
    searchPlaceholder: "Name, username or email...",
    allRoles: "All roles",
    colUser: "User",
    colRoles: "Roles",
    colStatus: "Status",
    colRegistered: "Registered",
    colLastActive: "Last Active",
    colAction: "Action",
    statusActive: "Active",
    statusSuspended: "Suspended",
    manageBtn: "Manage",
    readOnly: "View only",
    emptyUsers: "No accounts found",
    permCol: "Permission",
    modalTitle: "Access Control",
    yourAccount: "your account",
    primaryRole: "Primary role",
    extraRoles: "Additional roles (additive)",
    accountStatus: "Account status",
    statusOptActive: "Active",
    statusOptSuspended: "Suspended (revoke access)",
    reasonLabel: "Change reason (recorded in audit log)",
    reasonPlaceholder: "e.g., assigned as content moderator",
    cancel: "Cancel",
    save: "Save & log audit entry",
    saving: "Saving...",
    saveError: "Failed to update permissions",
    savedToastPrefix: "Access updated for ",
    savedToastSuffix: " and recorded in the audit log.",
  },
  audit: {
    policiesHeading: "Security & Audit Policies (PR 1 Active)",
    policies: [
      "Hardcoded fallback admin password removed (env required)",
      "Cookies: HttpOnly, SameSite=Lax, Secure on HTTPS",
      "Publishing separated from editor/moderator (requires content:publish)",
      "Secrets/passwords/tokens automatically redacted in audit diffs",
    ],
    searchPlaceholder: "Search ID, actor, summary...",
    allActions: "All actions",
    allEntities: "All entity types",
    fromDateLabel: "From date",
    toDateLabel: "To date",
    recordsLabel: "Records:",
    shownLabel: "Showing",
    colTime: "Time (UTC)",
    colActor: "Actor",
    colAction: "Action",
    colEntity: "Entity",
    colSummary: "Summary",
    beforeLabel: "Before",
    afterLabel: "After",
    metadataLabel: "Metadata",
    empty: "No audit events match your filters",
    prev: "← Previous",
    next: "Next →",
  },
  planned: {
    badgePrefix: "Scheduled for",
    honestyNoticePrefix:
      "This section intentionally shows no fabricated metrics or demo charts. Real data and tools will be connected in",
    honestyNoticeSuffix: ".",
    scopeHeading: "Planned scope",
    reusesHeading: "Reused tables & modules",
    backToOverview: "Back to Overview",
    auditBtn: "Audit Log",
  },
};

export const ADMIN_DICTIONARIES: Readonly<Record<AdminLocale, AdminDictionary>> = {
  ru: RU,
  en: EN,
};

export function getAdminDictionary(locale: AdminLocale): AdminDictionary {
  return ADMIN_DICTIONARIES[locale] ?? RU;
}
