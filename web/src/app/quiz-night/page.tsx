import { eq } from "drizzle-orm";
import { Trophy } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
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
    <>
      <PageHeader
        icon={Trophy}
        eyebrow="Командный формат"
        title="Quiz Night"
        description="90-минутный исторический вечер для общины, университета или офиса: пульт ведущего, экран проектора и ответы команд со смартфонов."
        backdropSrc="/api/media/derived/webp/environments/JQV-ENV-0007_tablet_768w.webp"
        stats={[
          { value: 7, label: "раундов" },
          { value: "90", label: "минут" },
        ]}
      />
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <QuizNightLobby packs={packs} />
      </div>
    </>
  );
}
