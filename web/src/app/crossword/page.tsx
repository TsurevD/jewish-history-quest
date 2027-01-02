import type { Metadata } from "next";
import { Grid3X3 } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { ClassicCrosswordGame } from "@/components/ClassicCrosswordGame";
import { CLASSIC_CROSSWORD_PUZZLE } from "@/lib/crossword-data";
import { GameRulesNote } from "@/components/GameRulesNote";

export const metadata: Metadata = {
  title: "Классический кроссворд — Еврейская история, традиции и Израиль | Jewish History Quiz",
  description:
    "Интерактивный кроссворд 15×15 на 23 слова по еврейской истории, праздникам, культуре и Израилю с автосохранением, подсказками и историческими фактами.",
};

export default function CrosswordPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      <PageHeader
        icon={Grid3X3}
        eyebrow="Интерактивный кроссворд · 15×15 · 23 слова"
        title={CLASSIC_CROSSWORD_PUZZLE.title}
        description="Разгадывайте слова по горизонтали и вертикали — каждое правильное слово открывает проверенный исторический факт. Прогресс сохраняется автоматически."
      />

      <GameRulesNote mode="crossword" />
      <ClassicCrosswordGame />
    </div>
  );
}
