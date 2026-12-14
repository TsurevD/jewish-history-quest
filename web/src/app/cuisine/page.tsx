import type { Metadata } from "next";
import { PageHeader } from "@/components/PageHeader";
import { RubricQuizClient } from "@/components/RubricQuizClient";
import { CUISINE_CARDS, CUISINE_QUIZZES } from "@/lib/rubrics/cuisine";

export const metadata: Metadata = {
  title: "Еврейская кухня и традиции: гид и гастро-квиз — Jewish History Quest",
  description:
    "Ашкеназская, сефардская и восточная кухня: хала, чолнт, гефилте фиш, форшмак, шакшука, сабих, джахнун и 3 тематических гастро-квиза.",
};

export default function CuisinePage() {
  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
      <PageHeader
        eyebrow="Спецрубрика · Гастрономия и традиции"
        title="Еврейская кухня и традиции"
        description="От субботней халы, чолнта и одесского форшмака до шакшуки, йеменского джахнуна и тель-авивского сабиха — справочник блюд и 3 увлекательных квиза."
      />
      <RubricQuizClient
        rubricTitle="Еврейская кухня"
        referenceLabel="Гид по блюдам"
        packs={CUISINE_QUIZZES}
        cards={CUISINE_CARDS}
      />
    </div>
  );
}
