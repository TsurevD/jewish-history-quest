import type { Metadata } from "next";
import { PageHeader } from "@/components/PageHeader";
import { RubricQuizClient } from "@/components/RubricQuizClient";
import { CALENDAR_CARDS, CALENDAR_QUIZZES } from "@/lib/rubrics/calendar";

export const metadata: Metadata = {
  title: "Еврейский календарь и праздники — Jewish History Quest",
  description:
    "Рош ха-Шана, Йом-Кипур, Суккот, Ханука, Пурим, Песах, Шавуот, устройство лунно-солнечного календаря и предметы традиции + 3 квиза.",
};

export default function CalendarPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
      <PageHeader
        eyebrow="Спецрубрика · Годовой цикл и обычаи"
        title="Еврейский календарь и праздники"
        description="Путеводитель по главным праздникам еврейского года, устройству 13-месячного календаря и предметам традиции — со справочником и 3 квизами."
      />
      <RubricQuizClient
        rubricTitle="Календарь и праздники"
        referenceLabel="Гид по праздникам"
        packs={CALENDAR_QUIZZES}
        cards={CALENDAR_CARDS}
      />
    </div>
  );
}
