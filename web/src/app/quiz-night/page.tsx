import { eq } from "drizzle-orm";
import { db, quizNightPacks } from "@/db";
import { QuizNightLobby } from "@/components/QuizNightLobby";

export const dynamic = "force-dynamic";

export default function QuizNightPage() {
  const packs = db
    .select({
      quizId: quizNightPacks.quizId,
      title: quizNightPacks.title,
      theme: quizNightPacks.theme,
      description: quizNightPacks.description,
      durationMinutes: quizNightPacks.durationMinutes,
      roundsCount: quizNightPacks.roundsCount,
    })
    .from(quizNightPacks)
    .where(eq(quizNightPacks.publicationStatus, "published"))
    .all();

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-8">
        <div className="text-xs font-semibold uppercase tracking-widest text-[var(--color-brass-dark)]">
          Живой командный формат · Host Dashboard + Projector + Teams
        </div>
        <h1 className="mt-1 font-display text-3xl font-bold text-[var(--color-ink)] sm:text-4xl">
          Quiz Night — командный исторический вечер
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--color-ink-muted)] sm:text-base">
          Проведите полноценный 90-минутный квиз для общины, университета, офиса или
          друзей: ведущий управляет раундами и таймером, команды отвечают с телефонов,
          а зал следит за счётом на экране проектора.
        </p>
      </div>

      <QuizNightLobby packs={packs} />
    </div>
  );
}
