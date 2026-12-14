import type { Metadata } from "next";
import { PageHeader } from "@/components/PageHeader";
import { TrueFalseGameClient } from "@/components/TrueFalseGameClient";
import { MYTHS_DECKS } from "@/lib/rubrics/myths";

export const metadata: Metadata = {
  title: "Правда или миф: 40 фактов еврейской истории — Jewish History Quest",
  description:
    "Быстрая карточная игра «Верю — не верю»: проверьте 40 удивительных фактов и популярных мифов об изобретениях, истории, кино, языке и традициях.",
};

export default function MythsPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
      <PageHeader
        eyebrow="Спецрубрика · Новая игровая механика"
        title="Правда или миф"
        description="Быстрая карточная игра «Верю — не верю»: отделяйте реальные исторические факты от красивых легенд и собирайте серию верных ответов."
      />
      <TrueFalseGameClient decks={MYTHS_DECKS} />
    </div>
  );
}
