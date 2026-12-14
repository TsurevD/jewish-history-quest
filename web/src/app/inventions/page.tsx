import type { Metadata } from "next";
import { PageHeader } from "@/components/PageHeader";
import { RubricQuizClient } from "@/components/RubricQuizClient";
import { INVENTIONS_CARDS, INVENTIONS_QUIZZES } from "@/lib/rubrics/inventions";

export const metadata: Metadata = {
  title: "Изобретено здесь: прорывы и Нобелиаты — Jewish History Quest",
  description:
    "USB-флешка, Waze, Google, WhatsApp, капельное орошение, вакцина Солка, джинсы Levi’s, шариковая ручка, кукла Барби и Wi-Fi — каталог прорывов и 3 квиза.",
};

export default function InventionsPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
      <PageHeader
        eyebrow="Спецрубрика · Наука, медицина и технологии"
        title="Изобретено здесь: прорывы и Нобелиаты"
        description="От медных заклёпок на джинсах и вакцины от полиомиелита до USB-флешки, алгоритма ZIP, Waze и Google — каталог изобретений и 3 квиза."
      />
      <RubricQuizClient
        rubricTitle="Изобретено здесь"
        referenceLabel="Каталог прорывов"
        packs={INVENTIONS_QUIZZES}
        cards={INVENTIONS_CARDS}
      />
    </div>
  );
}
