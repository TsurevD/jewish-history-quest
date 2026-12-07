import fs from "node:fs";
import path from "node:path";
import { REPO_ROOT } from "@/db";

export interface ParsedPilotQuest {
  questId: string;
  questNumber: number;
  title: string;
  personId: string | null;
  intro: string;
  situation: string;
  riddle: string;
  hints: string[];
  options: string[];
  correctOptionIndex: number;
  correctAnswer: string;
  explanation: string;
  littleKnownFact: string;
  originConfirmation: string;
  difficulty: number;
}

const LETTER_TO_INDEX: Record<string, number> = { A: 0, B: 1, C: 2, D: 3 };

function extractSection(block: string, headingPrefix: string): string {
  const escaped = headingPrefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(
    `### ${escaped}\\s*\\n([\\s\\S]*?)(?=\\n### |\\n<details>|\\n</details>|\\n---|$)`
  );
  const match = block.match(regex);
  return match ? match[1].trim() : "";
}

export function parsePilotQuestsFromMarkdown(): ParsedPilotQuest[] {
  const mdPath = path.join(REPO_ROOT, "docs", "pilot_quests_20.md");
  if (!fs.existsSync(mdPath)) return [];

  const raw = fs.readFileSync(mdPath, "utf-8");
  const blocks = raw.split(/(?=^## Квест \d+\.)/m).slice(1);
  const results: ParsedPilotQuest[] = [];

  for (const block of blocks) {
    const headerMatch = block.match(/^## Квест (\d+)\.\s*(.+)$/m);
    if (!headerMatch) continue;

    const questNumber = Number(headerMatch[1]);
    const title = headerMatch[2].trim();
    const questId = `QUEST-${String(questNumber).padStart(2, "0")}`;

    const personMatch = block.match(/`(JCWC-\d{4})`/);
    const diffMatch = block.match(/\*\*Уровень:\*\*\s*(\d)/);

    const intro = extractSection(block, "1. Вступление");
    const situation = extractSection(block, "2. Историческая ситуация");
    const riddle = extractSection(block, "3. Основная загадка");

    const hints: string[] = [];
    for (const m of block.matchAll(/^- \*\*Подсказка \d+[^:]*:\*\*\s*(.+)$/gm)) {
      hints.push(m[1].trim());
    }

    const options: string[] = [];
    for (const m of block.matchAll(/^- \*\*([A-D])\)\*\*\s*(.+)$/gm)) {
      options.push(m[2].trim());
    }

    const ansMatch = block.match(/### 6\. Правильный ответ\s+\*\*([A-D])\)\s*([^\n*]+)\*\*/);
    const correctLetter = ansMatch ? ansMatch[1] : "A";
    const correctOptionIndex = LETTER_TO_INDEX[correctLetter] ?? 0;
    const correctAnswer = ansMatch
      ? ansMatch[2].trim()
      : options[correctOptionIndex] ?? "";

    const explanation = extractSection(block, "7. Краткое объяснение");
    const littleKnownFact = extractSection(block, "8. Интересный малоизвестный факт");
    const originConfirmation = extractSection(block, "9. Подтверждение еврейского происхождения");

    if (options.length === 4 && hints.length === 3 && riddle) {
      results.push({
        questId,
        questNumber,
        title,
        personId: personMatch ? personMatch[1] : null,
        intro,
        situation,
        riddle,
        hints,
        options,
        correctOptionIndex,
        correctAnswer,
        explanation,
        littleKnownFact,
        originConfirmation,
        difficulty: diffMatch ? Number(diffMatch[1]) : 3,
      });
    }
  }

  return results;
}
