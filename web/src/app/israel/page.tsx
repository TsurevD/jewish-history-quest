import type { Metadata } from "next";
import { PageHeader } from "@/components/PageHeader";
import { RubricQuizClient } from "@/components/RubricQuizClient";
import { ISRAEL_CARDS, ISRAEL_QUIZZES } from "@/lib/rubrics/israel";

export const metadata: Metadata = {
  title: "Израиль, сионизм, Иудея и Самария, народы Израиля — Jewish History Quest",
  description:
    "50 вопросов в 5 квизах и 12 справочных карточек: история сионизма, значение еврейских поселений в Иудее и Самарии (Хеврон, Шило, Бейт-Эль, Гуш-Эцион), самаритяне горы Гризим, друзы и народы Израиля.",
};

export default function IsraelPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
      <PageHeader
        eyebrow="Спецрубрика · Земля Израиля и её народы"
        title="Израиль, сионизм, Иудея и Самария, народы страны"
        description="От Базельского конгресса и библейского сердца Иудеи и Самарии (Хеврон, Шило, Бейт-Эль, Гуш-Эцион) до самаритян горы Гризим, друзов Кармеля и Галилеи, черкесов, бедуинов и бахаи — 50 вопросов и справочник."
      />
      <RubricQuizClient
        rubricTitle="Израиль, Иудея и Самария, народы"
        referenceLabel="Путеводитель по Земле Израиля"
        packs={ISRAEL_QUIZZES}
        cards={ISRAEL_CARDS}
      />
    </div>
  );
}
