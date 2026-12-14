import type { Metadata } from "next";
import { PageHeader } from "@/components/PageHeader";
import { RubricQuizClient } from "@/components/RubricQuizClient";
import { WORDS_CARDS, WORDS_QUIZZES } from "@/lib/rubrics/words";

export const metadata: Metadata = {
  title: "Идиш и иврит: слова, которые мы знаем — Jewish History Quest",
  description:
    "Хуцпа, цимес, менш, шлимазл, тахлес, балаган, сабра и библейские крылатые выражения — словарь-путеводитель и 3 лингвистических квиза.",
};

export default function WordsPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
      <PageHeader
        eyebrow="Спецрубрика · Язык и фольклор"
        title="Идиш и иврит: слова, которые мы знаем"
        description="История знаменитых слов, пословиц и библейских выражений, вошедших в русский, английский и современный израильский сленг."
      />
      <RubricQuizClient
        rubricTitle="Идиш и иврит"
        referenceLabel="Словарь слов"
        packs={WORDS_QUIZZES}
        cards={WORDS_CARDS}
      />
    </div>
  );
}
