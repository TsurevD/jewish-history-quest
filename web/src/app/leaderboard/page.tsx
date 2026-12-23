import Link from "next/link";
import { STATIC_DEMO } from "@/lib/runtime-mode";
import { getAllPublishedPersons } from "@/lib/persons-repo";
import { PageHeader } from "@/components/PageHeader";
import { eq, sql } from "drizzle-orm";
import { Trophy } from "lucide-react";
import { db, persons } from "@/db";
import { getLeaderboard } from "@/lib/leaderboard";

export const dynamic = "force-dynamic";

const MODE_TABS = [
  { id: "all", label: "Общий зачёт" },
  { id: "classic", label: "Викторина" },
  { id: "blitz", label: "Блиц-выживание" },
  { id: "daily", label: "Испытание дня" },
  { id: "detective", label: "Детектив" },
  { id: "pilot_quest", label: "Сюжетные квизы" },
  { id: "timeline", label: "Хронология" },
  { id: "who_among_them", label: "Кто из них?" },
  { id: "geo", label: "География" },
  { id: "wheel", label: "Поле чудес" },
];

export default async function LeaderboardPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string }>;
}) {
  const { mode = "all" } = STATIC_DEMO ? { mode: "all" } : await searchParams;
  const entries = STATIC_DEMO ? [] : await getLeaderboard(mode);
  const totalPublishedCards = STATIC_DEMO
    ? (await getAllPublishedPersons()).length
    : (
        await db
          .select({ count: sql<number>`count(*)` })
          .from(persons)
          .where(eq(persons.publicationStatus, "published"))
          .all()
      )[0].count;

  return (
    <>
    <PageHeader
      icon={Trophy}
      eyebrow={STATIC_DEMO ? "Статическое демо" : "Результаты проверены сервером"}
      title="Таблица лидеров"
      description={
        STATIC_DEMO
          ? "В статическом демо общий рейтинг хранится только в этом браузере. Сыграйте квиз — результат появится в кабинете."
          : "Лучшие исследователи платформы по сумме баллов, точности и собранным карточкам."
      }
    />
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">

      <div className="mt-6 flex flex-wrap gap-2">
        {MODE_TABS.map((t) => (
          <Link
            key={t.id}
            href={t.id === "all" ? "/leaderboard" : `/leaderboard?mode=${t.id}`}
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
                  <th className="px-4 py-3">Отгадано вопросов</th>
                  <th className="px-4 py-3">Баллы</th>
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
                    <td className="px-4 py-3 font-display text-base font-bold text-emerald-800">
                      {row.totalCorrect}
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-[var(--color-ink)]">
                      {row.totalScore}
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
