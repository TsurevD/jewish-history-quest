import type { Metadata } from "next";
import { Headphones } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { KlezmerQuizClient } from "@/components/KlezmerQuizClient";
import { KLEZMER_QUIZ_PACKS } from "@/lib/klezmer-quizzes";
import { KLEZMER_TRACKS } from "@/lib/klezmer-data";

export const metadata: Metadata = {
  title: "Музыкальные квизы по клезмеру — Jewish History Quest",
  description:
    "20 тематических музыкальных квизов (296 вопросов) и генератор случайного аудио-раунда на базе 294 очищенных архивных записей.",
};

export default function KlezmerQuizPage() {
  const totalQuestions = KLEZMER_QUIZ_PACKS.reduce((sum, p) => sum + p.questions.length, 0);

  return (
    <>
      <PageHeader
        icon={Headphones}
        eyebrow="Музыкальные раунды"
        title="Квизы по клезмерской музыке"
        description={`${KLEZMER_QUIZ_PACKS.length} тематических раундов плюс генератор случайного музыкального раунда на базе ${KLEZMER_TRACKS.length} очищенных архивных записей.`}
        stats={[
          { value: KLEZMER_QUIZ_PACKS.length, label: "отдельных квизов" },
          { value: totalQuestions, label: "вопросов" },
          { value: KLEZMER_TRACKS.length, label: "архивных мелодий" },
        ]}
      />

      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        <KlezmerQuizClient packs={KLEZMER_QUIZ_PACKS} />
      </div>
    </>
  );
}
