import type { Metadata } from "next";
import { PageHeader } from "@/components/PageHeader";
import { RubricQuizClient } from "@/components/RubricQuizClient";
import { CINEMA_CARDS, CINEMA_QUIZZES } from "@/lib/rubrics/cinema";

export const metadata: Metadata = {
  title: "Кино, театр и великие саундтреки — Jewish History Quest",
  description:
    "Основатели Голливуда, «Скрипач на крыше», «Список Шиндлера», советская анимация Качанова и Норштейна, театр «Габима» и израильские сериалы.",
};

export default function CinemaPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
      <PageHeader
        eyebrow="Спецрубрика · Экран и сцена"
        title="Кино, театр и великие саундтреки"
        description="От «Певца джаза» и основателей Голливуда до «Союзмультфильма», театра «Габима» и мировых хитов израильского телевидения."
      />
      <RubricQuizClient
        rubricTitle="Кино и театр"
        referenceLabel="Киногид"
        packs={CINEMA_QUIZZES}
        cards={CINEMA_CARDS}
      />
    </div>
  );
}
