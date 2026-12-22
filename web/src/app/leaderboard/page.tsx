import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { eq, sql } from "drizzle-orm";
import { Trophy } from "lucide-react";
import { db, persons } from "@/db";
import { getLeaderboard } from "@/lib/leaderboard";
import type { LeaderboardPeriod } from "@/lib/unified-xp";

export const dynamic = "force-dynamic";

const MODE_TABS = [
  { id: "all", label: "Общий зачёт" },
  { id: "classic", label: "Викторина" },
  { id: "blitz", label: "Блиц-выживание" },
  { id: "daily", label: "Дневной квиз" },
  { id: "detective", label: "Детектив" },
  { id: "pilot_quest", label: "Квесты" },
  { id: "timeline", label: "Хронология" },
  { id: "who_among_them", label: "Кто из них?" },
  { id: "geo", label: "География" },
  { id: "wheel", label: "Поле чудес" },
];

export default async function LeaderboardPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string; period?: string }>;
}) {
  const { mode = "all", period: periodRaw = "all" } = await searchParams;
  const period: LeaderboardPeriod = periodRaw === "month" ? "month" : "all";
  const entries = await getLeaderboard(mode, period);
  const [{ count: totalPublishedCards }] = await db
    .select({ count: sql<number>`count(*)` })
    .from(persons)
    .where(eq(persons.publicationStatus, "published"))
    .all();

  const periodHref = (nextPeriod: LeaderboardPeriod) => {
    const params = new URLSearchParams();
    if (mode !== "all") params.set("mode", mode);
    if (nextPeriod === "month") params.set("period", "month");
    const qs = params.toString();
    return qs ? `/leaderboard?${qs}` : "/leaderboard";
  };

  const modeHref = (nextMode: string) => {
    const params = new URLSearchParams();
    if (nextMode !== "all") params.set("mode", nextMode);
    if (period === "month") params.set("period", "month");
    const qs = params.toString();
    return qs ? `/leaderboard?${qs}` : "/leaderboard";
  };

  return (
    <>
    <PageHeader
      icon={Trophy}
      eyebrow="Результаты проверены сервером"
      title="Таблица лидеров"
      description="Рейтинг по единому опыту «Венца мудрости». При равенстве XP выше стоит более точный игрок."
    />
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">

      <div className="mt-2 flex flex-wrap gap-2">
        <Link
          href={periodHref("all")}
          className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
            period === "all"
              ? "bg-[var(--color-brass)] text-white"
              : "border border-[var(--color-border-warm)] bg-white text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
          }`}
        >
          За всё время
        </Link>
        <Link
          href={periodHref("month")}
          className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
            period === "month"
              ? "bg-[var(--color-brass)] text-white"
              : "border border-[var(--color-border-warm)] bg-white text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
          }`}
        >
          Рейтинг месяца
        </Link>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {MODE_TABS.map((t) => (
          <Link
            key={t.id}
            href={modeHref(t.id)}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              mode === t.id
                ? "bg-[var(--color-ink)] text-white"
                : "border border-[var(--color-border-warm)] bg-white text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
            }`}
          >
            {t.label}
          </Link>
        ))}
      </div>

      <div className="mt-6 overflow-hidden rounded-2xl border border-[var(--color-border-warm)] bg-white shadow-sm">
        {entries.length === 0 ? (
          <div className="p-10 text-center">
            <p className="font-display text-lg font-semibold text-[var(--color-ink)]">
              В этом режиме пока нет завершённых рейтинговых партий
            </p>
            <Link
              href="/play"
              className="mt-4 inline-block rounded-xl bg-[var(--color-ink)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-brass-dark)]"
            >
              Сыграть и возглавить рейтинг
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--color-border-warm)] bg-[var(--color-parchment)]/60 text-xs uppercase text-[var(--color-ink-muted)]">
                <tr>
                  <th className="px-4 py-3">#</th>
                  <th className="px-4 py-3">Игрок</th>
                  <th className="px-4 py-3">Венец мудрости</th>
                  <th className="px-4 py-3">XP</th>
                  <th className="px-4 py-3">Отгадано вопросов</th>
                  <th className="px-4 py-3">Точность</th>
                  <th className="px-4 py-3">Карточек</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border-warm)]/60">
                {entries.map((row) => (
                  <tr key={row.userId} className="hover:bg-[var(--color-parchment)]/30">
                    <td className="px-4 py-3 font-mono font-bold text-[var(--color-brass-dark)]">
                      #{row.rank}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[var(--color-ink)]">
                        {row.displayName}
                      </div>
                      <div className="text-xs text-[var(--color-ink-muted)]">
                        @{row.username}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[var(--color-ink)]">{row.wisdomTitle}</div>
                      <div className="text-xs text-[var(--color-ink-muted)]">Ур. {row.wisdomLevel}</div>
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-[var(--color-ink)]">
                      {row.unifiedXp}
                    </td>
                    <td className="px-4 py-3 font-display text-base font-bold text-emerald-800">
                      {row.totalCorrect}
                    </td>
                    <td className="px-4 py-3 text-emerald-800">{row.accuracyPct}%</td>
                    <td className="px-4 py-3">{row.cardsCollected} / {totalPublishedCards}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
    </>
  );
}
