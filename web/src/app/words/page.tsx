import type { Metadata } from "next";
import { PageHeader } from "@/components/PageHeader";
import { RubricQuizClient } from "@/components/RubricQuizClient";
import { WORDS_CARDS, WORDS_QUIZZES } from "@/lib/rubrics/words";

export const metadata: Metadata = {
  title: "Современный иврит и идиш: живой язык и квизы — Jewish History Quest",
  description:
    "Живой израильский иврит (ма нишма, бэседер, лефарген, коль ха-кавод, тапуз, махшев), слова идиша и библейские афоризмы — 28 словарных карточек и 5 квизов (40 вопросов).",
};

export default function WordsPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
      <PageHeader
        eyebrow="Спецрубрика · Современный иврит, идиш и фольклор"
        title="Современный иврит и идиш"
        description="Как говорят на улицах и в кафе Израиля сегодня, как устроены трёхбуквенные корни и неологизмы, плюс любимые слова идиша — 28 карточек и 5 квизов."
      />
      <RubricQuizClient
        rubricTitle="Современный иврит и идиш"
        referenceLabel="Словарь иврита и идиша"
        packs={WORDS_QUIZZES}
        cards={WORDS_CARDS}
      />
    </div>
  );
}
