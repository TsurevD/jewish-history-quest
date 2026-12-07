import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";
import { Award, Gamepad2, ShieldCheck, Sparkles, Trophy, User } from "lucide-react";
import { db, gameSessions, persons, userCollection } from "@/db";
import { getRequestIdentity } from "@/lib/identity";
import { getLeaderboard } from "@/lib/leaderboard";
import { AuthForms, LogoutButton } from "@/components/AuthForms";

export const dynamic = "force-dynamic";

const MODE_LABELS: Record<string, string> = {
  classic: "Классическая викторина",
  detective: "Исторический детектив",
  timeline: "Машина времени",
  who_among_them: "Кто из них?",
  geo: "География открытий",
  pilot_quest: "Сюжетные квесты",
};

export default async function ProfilePage() {
  const identity = await getRequestIdentity();
  const leaderboard = getLeaderboard("all").slice(0, 10);

  if (!identity.user) {
    const guestSessions = identity.guestToken
      ? db
          .select()
          .from(gameSessions)
          .where(eq(gameSessions.guestToken, identity.guestToken))
          .all()
      : [];

    return (
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="mb-8 text-center">
          <div className="text-xs font-semibold uppercase tracking-widest text-[var(--color-brass-dark)]">
            Личный кабинет и таблица лидеров
          </div>
          <h1 className="mt-1 font-display text-3xl font-bold text-[var(--color-ink)] sm:text-4xl">
            Профиль игрока
          </h1>
          <p className="mx-auto mt-2 max-w-xl text-sm text-[var(--color-ink-muted)]">
            Войдите или создайте профиль, чтобы сохранять историю квестов,
            коллекционные карточки и участвовать в рейтинге.
          </p>
        </div>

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
                  <div className="font-semibold text-[var(--color-ink)]">
                    {entry.totalScore} б.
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
  const sessions = db
    .select()
    .from(gameSessions)
    .where(eq(gameSessions.userId, user.id))
    .orderBy(desc(gameSessions.startedAt))
    .limit(25)
    .all();

  const completed = sessions.filter((s) => s.status === "completed");
  // Hide abandoned/in-progress noise: show finished games plus at most one live session
  const liveSession = sessions.find((s) => s.status !== "completed");
  const historySessions = [...(liveSession ? [liveSession] : []), ...completed].slice(0, 12);
  const totalScore = completed.reduce((acc, s) => acc + s.score, 0);
  const totalCorrect = completed.reduce((acc, s) => acc + s.correctCount, 0);
  const totalQ = completed.reduce((acc, s) => acc + s.totalQuestions, 0);
  const accuracy = totalQ > 0 ? Math.round((totalCorrect / totalQ) * 100) : 0;

  const cards = db
    .select()
    .from(userCollection)
    .where(eq(userCollection.ownerKey, `user:${user.id}`))
    .all();

  const [{ count: totalPublishedCards }] = db
    .select({ count: sql<number>`count(*)` })
    .from(persons)
    .where(eq(persons.publicationStatus, "published"))
    .all();

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--color-border-warm)] bg-white p-6 shadow-sm">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--color-ink)] text-amber-200">
            <User className="h-7 w-7" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-2xl font-bold text-[var(--color-ink)]">
                {user.displayName}
              </h1>
              <span className="rounded-full bg-[var(--color-brass-soft)] px-2.5 py-0.5 text-xs font-semibold uppercase text-[var(--color-brass-dark)]">
                {user.role}
              </span>
            </div>
            <div className="text-sm text-[var(--color-ink-muted)]">
              @{user.username} · {user.email}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(user.role === "admin" || user.role === "editor") && (
            <Link
              href="/admin"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-brass)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--color-brass-dark)]"
            >
              <ShieldCheck className="h-4 w-4" />
              Админ-панель
            </Link>
          )}
          <Link
            href="/play"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-ink)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--color-brass-dark)]"
          >
            <Gamepad2 className="h-4 w-4" />
            Новая игра
          </Link>
          <LogoutButton />
        </div>
      </div>

      {/* KPIs */}
      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="card-surface rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-[var(--color-ink-muted)]">
            <span>Суммарный счёт</span>
            <Trophy className="h-4 w-4 text-[var(--color-brass)]" />
          </div>
          <div className="mt-1 font-display text-3xl font-bold text-[var(--color-brass-dark)]">
            {totalScore}
          </div>
        </div>
        <div className="card-surface rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-[var(--color-ink-muted)]">
            <span>Завершено игр</span>
            <Gamepad2 className="h-4 w-4 text-[var(--color-brass)]" />
          </div>
          <div className="mt-1 font-display text-3xl font-bold text-[var(--color-ink)]">
            {completed.length}
          </div>
        </div>
        <div className="card-surface rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-[var(--color-ink-muted)]">
            <span>Средняя точность</span>
            <Award className="h-4 w-4 text-[var(--color-brass)]" />
          </div>
          <div className="mt-1 font-display text-3xl font-bold text-emerald-700">
            {accuracy}%
          </div>
        </div>
        <Link
          href="/collection"
          className="card-surface card-interactive rounded-2xl p-5"
        >
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-[var(--color-ink-muted)]">
            <span>Коллекция</span>
            <Sparkles className="h-4 w-4 text-[var(--color-brass)]" />
          </div>
          <div className="mt-1 font-display text-3xl font-bold text-[var(--color-ink)]">
            {cards.length} / {totalPublishedCards}
          </div>
        </Link>
      </div>

      <div className="mt-8 grid items-start gap-6 lg:grid-cols-12">
        {/* Session History */}
        <div className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-6 shadow-sm lg:col-span-7">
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
                  {historySessions.map((s) => (
                    <tr key={s.id}>
                      <td className="py-2.5 pr-3 font-medium text-[var(--color-ink)]">
                        {MODE_LABELS[s.mode] ?? s.mode}
                      </td>
                      <td className="py-2.5 pr-3 font-semibold text-[var(--color-brass-dark)]">
                        {s.score} / {s.maxScore}
                      </td>
                      <td className="py-2.5 pr-3 text-[var(--color-ink-muted)]">
                        {s.correctCount}/{s.totalQuestions}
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
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Leaderboard Snippet */}
        <div className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-6 shadow-sm lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-display text-xl font-bold text-[var(--color-ink)]">
              <Trophy className="h-5 w-5 text-[var(--color-brass-dark)]" />
              Лидерборд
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
                  <div className="font-display text-base font-bold text-[var(--color-ink)]">
                    {entry.totalScore}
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
