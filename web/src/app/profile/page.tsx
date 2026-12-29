import Link from "next/link";
import { STATIC_DEMO } from "@/lib/runtime-mode";
import { StaticDemoProfile } from "@/components/StaticDemoProfile";
import { desc, eq } from "drizzle-orm";
import {
  Award,
  Calendar,
  CheckCircle2,
  Compass,
  Crown,
  Flame,
  Gamepad2,
  Lock,
  Medal,
  ShieldCheck,
  Sparkles,
  Trophy,
  User,
} from "lucide-react";
import { db, gameSessions } from "@/db";
import { getRequestIdentity } from "@/lib/identity";
import { getLeaderboard } from "@/lib/leaderboard";
import {
  AchievementTier,
  getPlayerCabinetSummary,
  MODE_LABELS,
} from "@/lib/achievements";
import { RARITY_ORDER } from "@/lib/persons-repo";
import { AuthForms, LogoutButton } from "@/components/AuthForms";
import { SoundToggleButton } from "@/components/SoundToggleButton";

export const dynamic = "force-dynamic";

const TIER_STYLES: Record<
  AchievementTier,
  { badge: string; border: string; bar: string; label: string }
> = {
  bronze: {
    badge: "bg-amber-100 text-amber-900",
    border: "border-amber-300 bg-amber-50/45",
    bar: "bg-amber-600",
    label: "Бронза",
  },
  silver: {
    badge: "bg-slate-200 text-slate-800",
    border: "border-slate-300 bg-slate-50/60",
    bar: "bg-slate-600",
    label: "Серебро",
  },
  gold: {
    badge: "bg-yellow-200/80 text-yellow-950",
    border: "border-[var(--color-brass)] bg-[var(--color-brass-soft)]/50",
    bar: "bg-[var(--color-brass)]",
    label: "Золото",
  },
  legend: {
    badge: "bg-purple-100 text-purple-900",
    border: "border-purple-300 bg-purple-50/45",
    bar: "bg-purple-600",
    label: "Легенда",
  },
};

export default async function ProfilePage() {
  if (STATIC_DEMO) return <StaticDemoProfile />;
  const identity = await getRequestIdentity();
  const fullLeaderboard = await getLeaderboard("all");
  const leaderboard = fullLeaderboard.slice(0, 10);

  if (!identity.user) {
    const guestSessions = identity.guestToken
      ? (
          await db
            .select()
            .from(gameSessions)
            .where(eq(gameSessions.guestToken, identity.guestToken))
            .all()
        ).filter((s) => s.status === "completed" || s.currentIndex > 0)
      : [];

    const guestSummary = identity.guestToken
      ? await getPlayerCabinetSummary({ guestToken: identity.guestToken })
      : null;

    const hasGuestProgress =
      guestSummary !== null &&
      (guestSummary.completedGames > 0 || guestSummary.cardsCollected > 0);

    return (
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="mb-8 text-center">
          <div className="text-xs font-semibold uppercase tracking-widest text-[var(--color-brass-dark)]">
            Личный кабинет · Достижения · Таблица лидеров
          </div>
          <h1 className="mt-1 font-display text-3xl font-bold text-[var(--color-ink)] sm:text-4xl">
            Кабинет исследователя
          </h1>
          <p className="mx-auto mt-2 max-w-xl text-sm text-[var(--color-ink-muted)]">
            Войдите или создайте профиль, чтобы закрепить свой ранг, достижения,
            открытые карточки и занять место в глобальном рейтинге.
          </p>
        </div>

        {hasGuestProgress && guestSummary && (
          <div className="mx-auto mb-8 max-w-2xl rounded-2xl border border-amber-300 bg-amber-50/70 p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--color-ink)] text-amber-200">
                  <Crown className="h-5 w-5" />
                </span>
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-amber-900">
                    Текущий гостевой прогресс · Уровень {guestSummary.rank.level}
                  </div>
                  <div className="font-display text-lg font-bold text-[var(--color-ink)]">
                    {guestSummary.rank.title} · {guestSummary.rank.xp} XP
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 text-xs font-semibold">
                <span className="rounded-full bg-white px-3 py-1 text-[var(--color-ink)] shadow-2xs">
                  {guestSummary.completedGames} игр
                </span>
                <span className="rounded-full bg-white px-3 py-1 text-[var(--color-ink)] shadow-2xs">
                  {guestSummary.cardsCollected} карточек
                </span>
                <span className="rounded-full bg-white px-3 py-1 text-amber-900 shadow-2xs">
                  {guestSummary.unlockedAchievementsCount}/16 достижений
                </span>
              </div>
            </div>
            <p className="mt-2.5 text-xs text-amber-950/85">
              При создании профиля или входе весь накопленный прогресс, карточки и достижения автоматически перенесутся в ваш аккаунт.
            </p>
          </div>
        )}

        <AuthForms guestSessionsCount={guestSessions.length} />

        {leaderboard.length > 0 && (
          <div className="mx-auto mt-10 max-w-2xl rounded-2xl border border-[var(--color-border-warm)] bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-display text-xl font-bold text-[var(--color-ink)]">
                <Trophy className="h-5 w-5 text-[var(--color-brass-dark)]" />
                Топ игроков платформы
              </h2>
              <Link
                href="/leaderboard"
                className="text-xs font-semibold text-[var(--color-brass-dark)] hover:underline"
              >
                Полный рейтинг →
              </Link>
            </div>
            <div className="mt-4 divide-y divide-[var(--color-border-warm)]/60">
              {leaderboard.slice(0, 5).map((entry) => (
                <div
                  key={entry.userId}
                  className="flex items-center justify-between py-2.5 text-sm"
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs font-bold text-[var(--color-brass-dark)]">
                      #{entry.rank}
                    </span>
                    <span className="font-semibold text-[var(--color-ink)]">
                      {entry.displayName}
                    </span>
                  </div>
                  <div className="text-right">
                    <div className="font-semibold text-[var(--color-ink)]">{entry.unifiedXp} XP</div>
                    <div className="text-[11px] text-[var(--color-ink-muted)]">{entry.wisdomTitle}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  const user = identity.user;
  const cabinet = await getPlayerCabinetSummary({ userId: user.id });
  const myRankEntry = fullLeaderboard.find((e) => e.userId === user.id) ?? null;

  const sessions = await db
    .select()
    .from(gameSessions)
    .where(eq(gameSessions.userId, user.id))
    .orderBy(desc(gameSessions.startedAt))
    .limit(30)
    .all();

  const completed = sessions.filter((s) => s.status === "completed");
  // Ignore abandoned 1-question homepage teasers so history stays clean
  const liveSession = sessions.find(
    (s) => s.status !== "completed" && s.totalQuestions > 1
  );
  const historySessions = [...(liveSession ? [liveSession] : []), ...completed].slice(
    0,
    12
  );

  // Sort unlocked achievements first, then by highest completion percentage
  const sortedAchievements = [...cabinet.achievements].sort((a, b) => {
    if (a.unlocked !== b.unlocked) return a.unlocked ? -1 : 1;
    return b.progressPct - a.progressPct;
  });

  const activeModeStats = cabinet.modeStats.filter((m) => m.gamesCompleted > 0);

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      {/* Explorer Header & Rank Progression Card */}
      <div className="rounded-3xl border border-[var(--color-border-warm)] bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-15 w-15 items-center justify-center rounded-2xl bg-[var(--color-ink)] text-amber-200 shadow-sm">
              <User className="h-7 w-7" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-2xl font-bold text-[var(--color-ink)]">
                  {user.displayName}
                </h1>
                <span className="rounded-full bg-[var(--color-brass-soft)] px-2.5 py-0.5 text-xs font-semibold uppercase text-[var(--color-brass-dark)]">
                  {user.role}
                </span>
                {myRankEntry && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                    <Trophy className="h-3 w-3" />#{myRankEntry.rank} в рейтинге
                  </span>
                )}
              </div>
              <div className="text-sm text-[var(--color-ink-muted)]">
                @{user.username} · {user.email}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <SoundToggleButton />
            {(user.role === "admin" || user.role === "editor") && (
              <Link
                href="/admin"
                className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-brass)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--color-brass-dark)]"
              >
                <ShieldCheck className="h-4 w-4" />
                Админ-панель
              </Link>
            )}
            <Link
              href="/play?mode=daily"
              className="btn-tactile inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
            >
              <Calendar className="h-3.5 w-3.5" />
              Дневной квиз
            </Link>
            <Link
              href="/play"
              className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-ink)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--color-brass-dark)]"
            >
              <Gamepad2 className="h-4 w-4" />
              Новая игра
            </Link>
            <LogoutButton />
          </div>
        </div>

        {/* Explorer Rank XP Bar */}
        <div className="mt-5 rounded-2xl border border-[var(--color-border-warm)]/80 bg-[var(--color-parchment)]/55 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-8 items-center rounded-xl bg-[var(--color-ink)] px-3 font-mono text-xs font-bold text-amber-200">
                УР. {cabinet.rank.level}
              </span>
              <div>
                <div className="font-display text-base font-bold text-[var(--color-ink)] sm:text-lg">
                  {cabinet.rank.title}
                </div>
                <div className="text-xs text-[var(--color-ink-muted)]">
                  Венец мудрости · {cabinet.rank.subtitle}
                </div>
              </div>
            </div>
            <div className="text-right font-mono text-xs font-semibold text-[var(--color-brass-dark)]">
              {cabinet.rank.xp} XP
              {cabinet.rank.nextTierXp
                ? ` / ${cabinet.rank.nextTierXp} XP до ур. ${cabinet.rank.level + 1}`
                : " · Максимальный титул"}
            </div>
          </div>
          <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[var(--color-parchment-deep)]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[var(--color-brass-dark)] to-[var(--color-brass)] transition-all"
              style={{ width: `${cabinet.rank.progressPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <div className="card-surface rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-[var(--color-ink-muted)]">
            <span>Суммарный счёт</span>
            <Trophy className="h-4 w-4 text-[var(--color-brass)]" />
          </div>
          <div className="mt-1 tabular-nums font-display text-3xl font-bold text-[var(--color-brass-dark)]">
            {cabinet.totalScore}
          </div>
        </div>
        <div className="card-surface rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-[var(--color-ink-muted)]">
            <span>Завершено игр</span>
            <Gamepad2 className="h-4 w-4 text-[var(--color-brass)]" />
          </div>
          <div className="mt-1 tabular-nums font-display text-3xl font-bold text-[var(--color-ink)]">
            {cabinet.completedGames}
          </div>
        </div>
        <div className="card-surface rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-[var(--color-ink-muted)]">
            <span>Точность / Серия</span>
            <Flame className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-1 tabular-nums font-display text-3xl font-bold text-emerald-700">
            {cabinet.accuracyPct}%
            <span className="ml-1.5 text-sm font-semibold text-amber-700">
              🔥{cabinet.bestStreak}
            </span>
          </div>
        </div>
        <div className="card-surface rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-[var(--color-ink-muted)]">
            <span>Достижения</span>
            <Medal className="h-4 w-4 text-[var(--color-brass)]" />
          </div>
          <div className="mt-1 tabular-nums font-display text-3xl font-bold text-[var(--color-ink)]">
            {cabinet.unlockedAchievementsCount} / {cabinet.achievements.length}
          </div>
        </div>
        <Link
          href="/collection"
          className="card-surface card-interactive col-span-2 rounded-2xl p-5 lg:col-span-1"
        >
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-[var(--color-ink-muted)]">
            <span>Коллекция</span>
            <Sparkles className="h-4 w-4 text-[var(--color-brass)]" />
          </div>
          <div className="mt-1 tabular-nums font-display text-3xl font-bold text-[var(--color-ink)]">
            {cabinet.cardsCollected} / {cabinet.totalPublishedCards}
          </div>
        </Link>
      </div>

      {/* My Daily Quest entry card (PR 8A) */}
      <Link
        href="/daily-quest"
        className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--color-brass)]/40 bg-gradient-to-r from-[var(--color-ink)] to-[#1a2f4a] p-5 text-white shadow-sm transition hover:opacity-95"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-[#e4be6e]">
            <Calendar className="h-3.5 w-3.5" />
            Мой дневной квиз
          </div>
          <div className="font-display text-xl font-bold">
            Настройте персональную ежедневную программу
          </div>
          <p className="text-xs text-slate-300">
            10 заданий в день: выберите форматы, эпохи и сложность.
          </p>
        </div>
        <span className="rounded-xl bg-[var(--color-brass)] px-4 py-2 text-xs font-bold text-[var(--color-ink)]">
          Настроить →
        </span>
      </Link>

      {/* Achievements Showcase */}
      <div className="rounded-3xl border border-[var(--color-border-warm)] bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 font-display text-xl font-bold text-[var(--color-ink)]">
              <Medal className="h-5 w-5 text-[var(--color-brass-dark)]" />
              Зал достижений исследователя
            </h2>
            <p className="mt-0.5 text-xs text-[var(--color-ink-muted)]">
              Открыто {cabinet.unlockedAchievementsCount} из {cabinet.achievements.length} наград. Исследуйте новые эпохи и режимы!
            </p>
          </div>
          <Link
            href="/play?mode=blitz"
            className="text-xs font-semibold text-[var(--color-brass-dark)] hover:underline"
          >
            Испытать себя в «Блиц-выживании» →
          </Link>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {sortedAchievements.map((ach) => {
            const style = TIER_STYLES[ach.tier];
            return (
              <div
                key={ach.id}
                className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                  ach.unlocked
                    ? style.border
                    : "border-[var(--color-border-warm)]/70 bg-[var(--color-parchment)]/25 opacity-85"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${style.badge}`}
                    >
                      {style.label}
                    </span>
                    {ach.unlocked ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    ) : (
                      <Lock className="h-3.5 w-3.5 text-[var(--color-ink-muted)]/60" />
                    )}
                  </div>
                  <h3 className="mt-2 font-display text-sm font-bold text-[var(--color-ink)]">
                    {ach.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--color-ink-muted)]">
                    {ach.description}
                  </p>
                </div>

                <div className="mt-3 pt-2">
                  <div className="flex items-center justify-between font-mono text-[11px] font-semibold text-[var(--color-ink-muted)]">
                    <span>{ach.unlocked ? "Открыто" : "Прогресс"}</span>
                    <span>
                      {Math.min(ach.current, ach.target)} / {ach.target}
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-parchment-deep)]">
                    <div
                      className={`h-full rounded-full ${
                        ach.unlocked ? "bg-emerald-600" : style.bar
                      }`}
                      style={{ width: `${ach.progressPct}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Collection Era Coverage & Recent Cards */}
      <div className="grid items-start gap-6 lg:grid-cols-12">
        <div className="rounded-3xl border border-[var(--color-border-warm)] bg-white p-6 shadow-sm lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-display text-xl font-bold text-[var(--color-ink)]">
              <Compass className="h-5 w-5 text-[var(--color-brass-dark)]" />
              Охват эпох и редкостей коллекции
            </h2>
            <Link
              href="/collection"
              className="text-xs font-semibold text-[var(--color-brass-dark)] hover:underline"
            >
              В альбом →
            </Link>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {RARITY_ORDER.map((rarity) => (
              <div
                key={rarity}
                className="rounded-xl border border-[var(--color-border-warm)]/70 bg-[var(--color-parchment)]/40 p-3"
              >
                <div className="truncate text-[11px] font-semibold text-[var(--color-ink-muted)]">
                  {rarity}
                </div>
                <div className="mt-0.5 tabular-nums font-display text-xl font-bold text-[var(--color-ink)]">
                  {cabinet.rarityCounts[rarity] ?? 0}
                </div>
              </div>
            ))}
          </div>

          <div className="mt-5 space-y-3">
            {cabinet.eraProgress.map((ep) => (
              <div key={ep.era}>
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-[var(--color-ink)]">{ep.era}</span>
                  <span className="tabular-nums text-[var(--color-ink-muted)]">
                    {ep.collected} / {ep.total} ({ep.pct}%)
                  </span>
                </div>
                <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-[var(--color-parchment-deep)]">
                  <div
                    className="h-full rounded-full bg-[var(--color-brass)]"
                    style={{ width: `${ep.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {cabinet.recentCards.length > 0 && (
            <div className="mt-5 border-t border-[var(--color-border-warm)]/60 pt-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
                Недавно открытые карточки
              </div>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {cabinet.recentCards.map((c) => (
                  <Link
                    key={c.personId}
                    href={`/personalities/${c.personId}`}
                    className="btn-tactile rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/45 px-3 py-1.5 text-xs font-semibold text-[var(--color-ink)] hover:border-[var(--color-brass)]"
                  >
                    {c.fullName} ·{" "}
                    <span className="text-[var(--color-brass-dark)]">{c.rarity}</span>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Mode Mastery Breakdown */}
        <div className="rounded-3xl border border-[var(--color-border-warm)] bg-white p-6 shadow-sm lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-display text-xl font-bold text-[var(--color-ink)]">
              <Gamepad2 className="h-5 w-5 text-[var(--color-brass-dark)]" />
              Мастерство по режимам
            </h2>
            <Link
              href="/play"
              className="text-xs font-semibold text-[var(--color-brass-dark)] hover:underline"
            >
              Все 8 режимов →
            </Link>
          </div>

          {activeModeStats.length === 0 ? (
            <p className="mt-4 text-sm text-[var(--color-ink-muted)]">
              Сыграйте первую партию, чтобы увидеть личные рекорды и точность по каждому режиму.
            </p>
          ) : (
            <div className="mt-4 space-y-2.5">
              {cabinet.modeStats.map((ms) => (
                <Link
                  key={ms.mode}
                  href={`/play?mode=${ms.mode}`}
                  className="flex items-center justify-between rounded-xl border border-[var(--color-border-warm)]/70 bg-[var(--color-parchment)]/30 px-3.5 py-2.5 text-sm transition hover:border-[var(--color-brass)]"
                >
                  <div>
                    <div className="font-semibold text-[var(--color-ink)]">
                      {ms.label}
                    </div>
                    <div className="text-[11px] text-[var(--color-ink-muted)]">
                      {ms.gamesCompleted > 0
                        ? `${ms.gamesCompleted} игр · точность ${ms.accuracyPct}%`
                        : "Ещё не сыграно — попробовать"}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="tabular-nums font-display text-sm font-bold text-[var(--color-brass-dark)]">
                      {ms.gamesCompleted > 0 ? `${ms.bestScore} б.` : "—"}
                    </div>
                    {ms.gamesCompleted > 0 && (
                      <div className="text-[10px] text-[var(--color-ink-muted)]">
                        рекорд
                      </div>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Session History & Leaderboard */}
      <div className="grid items-start gap-6 lg:grid-cols-12">
        <div className="rounded-3xl border border-[var(--color-border-warm)] bg-white p-6 shadow-sm lg:col-span-7">
          <h2 className="flex items-center gap-2 font-display text-xl font-bold text-[var(--color-ink)]">
            <Award className="h-5 w-5 text-[var(--color-brass-dark)]" />
            История игровых сессий
          </h2>

          {historySessions.length === 0 ? (
            <p className="mt-4 text-sm text-[var(--color-ink-muted)]">
              Пока нет завершённых партий. Запустите первую игру в разделе «Играть»!
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[var(--color-border-warm)] text-xs uppercase text-[var(--color-ink-muted)]">
                  <tr>
                    <th className="py-2 pr-3">Режим</th>
                    <th className="py-2 pr-3">Счёт</th>
                    <th className="py-2 pr-3">Точность</th>
                    <th className="py-2">Статус</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border-warm)]/60">
                  {historySessions.map((s) => {
                    const answeredQ =
                      s.status === "completed" && s.currentIndex > 0
                        ? Math.min(s.currentIndex, s.totalQuestions)
                        : s.totalQuestions;
                    const modeTitle =
                      s.totalQuestions === 1 && s.mode === "classic"
                        ? "Блиц-загадка главной"
                        : (MODE_LABELS[s.mode] ?? s.mode);
                    return (
                      <tr key={s.id}>
                        <td className="py-2.5 pr-3 font-medium text-[var(--color-ink)]">
                          {modeTitle}
                        </td>
                        <td className="tabular-nums py-2.5 pr-3 font-semibold text-[var(--color-brass-dark)]">
                          {s.score} / {s.maxScore}
                        </td>
                        <td className="tabular-nums py-2.5 pr-3 text-[var(--color-ink-muted)]">
                          {s.correctCount}/{answeredQ}
                        </td>
                        <td className="py-2.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                              s.status === "completed"
                                ? "bg-emerald-50 text-emerald-800"
                                : "bg-amber-50 text-amber-800"
                            }`}
                          >
                            {s.status === "completed" ? "Завершена" : "В процессе"}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Leaderboard Snippet */}
        <div className="rounded-3xl border border-[var(--color-border-warm)] bg-white p-6 shadow-sm lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-display text-xl font-bold text-[var(--color-ink)]">
              <Trophy className="h-5 w-5 text-[var(--color-brass-dark)]" />
              Лидерборд платформы
            </h2>
            <Link
              href="/leaderboard"
              className="text-xs font-semibold text-[var(--color-brass-dark)] hover:underline"
            >
              Все режимы →
            </Link>
          </div>

          {leaderboard.length === 0 ? (
            <p className="mt-4 text-sm text-[var(--color-ink-muted)]">
              Станьте первым игроком в таблице лидеров — завершите любую игру!
            </p>
          ) : (
            <div className="mt-4 space-y-2.5">
              {leaderboard.map((entry) => (
                <div
                  key={entry.userId}
                  className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm ${
                    entry.userId === user.id
                      ? "border-[var(--color-brass)] bg-[var(--color-brass-soft)]/70"
                      : "border-[var(--color-border-warm)]/70 bg-[var(--color-parchment)]/30"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs font-bold text-[var(--color-brass-dark)]">
                      #{entry.rank}
                    </span>
                    <div>
                      <div className="font-semibold text-[var(--color-ink)]">
                        {entry.displayName}
                      </div>
                      <div className="text-[11px] text-[var(--color-ink-muted)]">
                        {entry.gamesCompleted} игр · {entry.accuracyPct}% · {entry.cardsCollected} карт.
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="tabular-nums font-display text-base font-bold text-[var(--color-ink)]">
                      {entry.unifiedXp} XP
                    </div>
                    <div className="text-[11px] text-[var(--color-ink-muted)]">{entry.wisdomTitle}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
