import type { Metadata } from "next";
import { PageHeader } from "@/components/PageHeader";
import { RubricQuizClient } from "@/components/RubricQuizClient";
import { PhotoQuizClient } from "@/components/PhotoQuizClient";
import { ISRAEL_CARDS, ISRAEL_QUIZZES } from "@/lib/rubrics/israel";
import { ISRAEL_PHOTO_QUIZ_PACK } from "@/lib/photo-quizzes";

export const metadata: Metadata = {
  title: "Израиль, сионизм, Иудея и Самария, народы Израиля — Jewish History Quest",
  description:
    "50 вопросов в 5 квизах, 19-фото фото-квиз и 12 справочных карточек: история сионизма, значение еврейских поселений в Иудее и Самарии (Хеврон, Шило, Бейт-Эль, Гуш-Эцион), самаритяне горы Гризим, друзы и народы Израиля.",
};

export default function IsraelPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-10 px-4 py-8 sm:px-6 sm:py-10">
      <PageHeader
        eyebrow="Спецрубрика · Земля Израиля, фото-квиз и народы"
        title="Израиль, сионизм, Иудея и Самария, народы страны"
        description="От Базельского конгресса и библейского сердца Иудеи и Самарии (Хеврон, Шило, Бейт-Эль, Гуш-Эцион) до самаритян горы Гризим, друзов Кармеля и Галилеи, черкесов, бедуинов и бахаи — 50 вопросов, фото-квиз (19 фото) и справочник."
      />

      {/* Dedicated Israel & Peoples Photo Quiz */}
      <section className="space-y-4">
        <div>
          <div className="text-xs font-semibold uppercase tracking-widest text-[var(--color-brass-dark)]">
            Визуальный раунд · Подлинные фотографии Wikimedia Commons
          </div>
          <h2 className="mt-1 font-display text-2xl font-bold text-[var(--color-ink)]">
            Фото-квиз: Израиль, сионизм, Иудея и Самария, самаритяне и друзы
          </h2>
        </div>
        <PhotoQuizClient packs={[ISRAEL_PHOTO_QUIZ_PACK]} />
      </section>

      <RubricQuizClient
        rubricSlug="israel"
        rubricTitle="Израиль, Иудея и Самария, народы"
        referenceLabel="Путеводитель по Земле Израиля"
        packs={ISRAEL_QUIZZES}
        cards={ISRAEL_CARDS}
      />
    </div>
  );
}
