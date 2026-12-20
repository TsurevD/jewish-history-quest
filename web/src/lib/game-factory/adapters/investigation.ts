// ============================================================================
// JHQ GAME FACTORY — INVESTIGATION & VISUAL DOSSIER ADAPTERS (D7 Tier 3)
// Wraps:
//   - `INVESTIGATION_CASES` (web/src/lib/detective-rebus-data.ts)
//   - `VISUAL_CLUE_MYSTERIES` (50 dossiers, web/src/lib/visual-mysteries-data.ts)
// Strips answers, reveal URLs, analysis hints, captions after solve, and keeps
// only clue #1 in the initial Visual Dossier payload (progressive server unlock).
// ============================================================================

import type { InvestigationCase } from "@/lib/detective-rebus-data";
import type { VisualClueItem, VisualClueMystery } from "@/lib/visual-mysteries-data";
import { assertNoSyntheticJcwcIds, isVerifiedPersonId } from "../provenance";
import { sanitizeDetectiveContent } from "../sanitizers";
import type { GameAdapter, GameDefinition, GameSessionGrader } from "../types";

export interface VisualDossierPublicContent {
  variant: "visual_dossier";
  dossierNumber: string;
  difficultyLabel: string;
  intro: string;
  options: string[];
  totalClues: number;
  revealedClues: VisualClueItem[];
}

export interface VisualDossierAnswerKey {
  variant: "visual_dossier";
  correctIndex: number;
  personId: string;
  personName: string;
  years: string;
  allClues: VisualClueItem[];
  revealImageUrl: string;
  revealCredit: string;
  revealIsAi?: boolean;
  summary: string;
  originNote: string;
  sources: string[];
}

export interface InvestigationCasePublicContent {
  variant: "case";
  caseNumber: string;
  era: string;
  region: string;
  difficultyLabel: string;
  brief: string;
  documents: Array<{
    id: string;
    title: string;
    datePlace: string;
    archiveTag: string;
    excerpt: string;
  }>;
  photos: Array<{
    id: string;
    imageUrl: string;
    captionBeforeSolve: string;
    isAiReconstruction: boolean;
    licenseNote: string;
  }>;
  witnesses: Array<{
    id: string;
    name: string;
    role: string;
    era: string;
    testimony: string;
  }>;
  questions: Array<{
    id: string;
    prompt: string;
    options: string[];
  }>;
}

export interface InvestigationCaseAnswerKey {
  variant: "case";
  personId: string;
  personName: string;
  revealPortraitUrl: string;
  revealPortraitIsAi: boolean;
  revealPortraitLicense: string;
  analysisHints: Record<string, string>;
  captionsAfterSolve: Record<string, string>;
  questionSolutions: Record<string, { correctIndex: number; explanation: string }>;
  finalResolution: string;
  sources: string[];
}

export const visualMysteryAdapter: GameAdapter<
  VisualClueMystery,
  VisualDossierPublicContent,
  VisualDossierAnswerKey
> = {
  format: "detective",
  adapterId: "visual_dossier_static_adapter",
  adapterVersion: "1.0.0",
  sanitizeContent: (raw) =>
    sanitizeDetectiveContent(
      raw as unknown as Record<string, unknown>
    ) as unknown as VisualDossierPublicContent,

  toGameDefinition(
    mystery: VisualClueMystery
  ): GameDefinition<VisualDossierPublicContent, VisualDossierAnswerKey> {
    assertNoSyntheticJcwcIds([mystery.personId]);
    const firstClue = mystery.clues[0];
    return {
      schema_version: "1.0",
      game_id: `JHQ-VM-${mystery.id}`,
      version: 1,
      format: "detective",
      title: mystery.title,
      language: "ru",
      theme: "visual_clue_mystery",
      description: mystery.intro,
      difficulty: mystery.difficulty === "эксперт" ? 5 : mystery.difficulty === "высокая" ? 4 : 3,
      estimated_duration_minutes: 3,
      content: {
        variant: "visual_dossier",
        dossierNumber: mystery.dossierNumber,
        difficultyLabel: mystery.difficulty,
        intro: mystery.intro,
        options: [...mystery.options],
        totalClues: mystery.clues.length,
        // Reveal ONLY clue #1 initially; clues #2..N are unlocked via server actions!
        revealedClues: firstClue ? [structuredClone(firstClue)] : [],
      },
      answer_key: {
        variant: "visual_dossier",
        correctIndex: mystery.correctIndex,
        personId: mystery.personId,
        personName: mystery.personName,
        years: mystery.years,
        allClues: structuredClone(mystery.clues),
        revealImageUrl: mystery.revealImageUrl,
        revealCredit: mystery.revealCredit,
        ...(typeof mystery.revealIsAi === "boolean" ? { revealIsAi: mystery.revealIsAi } : {}),
        summary: mystery.summary,
        originNote: mystery.originNote,
        sources: [...mystery.sources],
      },
      provenance: {
        source_ids: [mystery.personId],
        fact_ids: [mystery.id],
        provenance_refs: isVerifiedPersonId(mystery.personId)
          ? [
              {
                id: mystery.personId,
                entity_type: "person",
                verification_status: "verified",
                source_citation: mystery.sources[0] ?? "JCWC verified dossier",
              },
            ]
          : [],
      },
      generation: {
        run_id: null,
        generator_id: "visual_dossier_static_adapter",
        generator_version: "1.0.0",
        orchestrator_agent: "quest",
        model_id: null,
        seed: null,
        runtime: "static_adapter",
      },
      validation: {
        status: mystery.clues.length >= 5 ? "passed" : "failed",
        validator_name: "visual_dossier_adapter_integrity",
        validator_version: "1.0.0",
        score: mystery.clues.length >= 5 ? 100 : 0,
        checks: [
          {
            name: "has_five_clues",
            status: mystery.clues.length >= 5 ? "passed" : "failed",
            blocking: true,
          },
        ],
        blocking_errors: mystery.clues.length >= 5 ? [] : ["fewer_than_5_clues"],
        warnings: [],
      },
      publication: { status: "draft" },
    };
  },
};

export const investigationCaseAdapter: GameAdapter<
  InvestigationCase,
  InvestigationCasePublicContent,
  InvestigationCaseAnswerKey
> = {
  format: "detective",
  adapterId: "investigation_case_static_adapter",
  adapterVersion: "1.0.0",
  sanitizeContent: (raw) =>
    sanitizeDetectiveContent(
      raw as unknown as Record<string, unknown>
    ) as unknown as InvestigationCasePublicContent,

  toGameDefinition(
    c: InvestigationCase
  ): GameDefinition<InvestigationCasePublicContent, InvestigationCaseAnswerKey> {
    assertNoSyntheticJcwcIds([c.personId]);
    const analysisHints: Record<string, string> = {};
    const captionsAfterSolve: Record<string, string> = {};
    const questionSolutions: Record<string, { correctIndex: number; explanation: string }> = {};

    for (const d of c.documents) {
      analysisHints[d.id] = d.analysisHint;
    }
    for (const p of c.photos) {
      captionsAfterSolve[p.id] = p.captionAfterSolve;
    }
    for (const q of c.questions) {
      questionSolutions[q.id] = {
        correctIndex: q.correctIndex,
        explanation: q.explanation,
      };
    }

    return {
      schema_version: "1.0",
      game_id: `JHQ-CASE-${c.id}`,
      version: 1,
      format: "detective",
      title: c.title,
      language: "ru",
      theme: "historical_investigation",
      description: c.brief,
      difficulty: c.difficulty === "Эксперт" ? 5 : c.difficulty === "Детектив" ? 4 : 3,
      estimated_duration_minutes: 8,
      content: {
        variant: "case",
        caseNumber: c.caseNumber,
        era: c.era,
        region: c.region,
        difficultyLabel: c.difficulty,
        brief: c.brief,
        documents: c.documents.map((d) => ({
          id: d.id,
          title: d.title,
          datePlace: d.datePlace,
          archiveTag: d.archiveTag,
          excerpt: d.excerpt,
        })),
        photos: c.photos.map((p) => ({
          id: p.id,
          imageUrl: p.imageUrl,
          captionBeforeSolve: p.captionBeforeSolve,
          isAiReconstruction: p.isAiReconstruction,
          licenseNote: p.licenseNote,
        })),
        witnesses: c.witnesses.map((w) => ({
          id: w.id,
          name: w.name,
          role: w.role,
          era: w.era,
          testimony: w.testimony,
        })),
        questions: c.questions.map((q) => ({
          id: q.id,
          prompt: q.prompt,
          options: [...q.options],
        })),
      },
      answer_key: {
        variant: "case",
        personId: c.personId,
        personName: c.personName,
        revealPortraitUrl: c.revealPortraitUrl,
        revealPortraitIsAi: c.revealPortraitIsAi,
        revealPortraitLicense: c.revealPortraitLicense,
        analysisHints,
        captionsAfterSolve,
        questionSolutions,
        finalResolution: c.finalResolution,
        sources: [...c.sources],
      },
      provenance: {
        source_ids: [c.personId],
        fact_ids: [c.id],
        provenance_refs: isVerifiedPersonId(c.personId)
          ? [
              {
                id: c.personId,
                entity_type: "person",
                verification_status: "verified",
                source_citation: c.sources[0] ?? "JCWC verified record",
              },
            ]
          : [],
      },
      generation: {
        run_id: null,
        generator_id: "investigation_case_static_adapter",
        generator_version: "1.0.0",
        orchestrator_agent: "quest",
        model_id: null,
        seed: null,
        runtime: "static_adapter",
      },
      validation: {
        status: "passed",
        validator_name: "investigation_case_adapter_integrity",
        validator_version: "1.0.0",
        score: 100,
        checks: [{ name: "questions_present", status: c.questions.length > 0 ? "passed" : "failed", blocking: true }],
        blocking_errors: [],
        warnings: [],
      },
      publication: { status: "draft" },
    };
  },
};

export const detectiveSessionGrader: GameSessionGrader<
  VisualDossierAnswerKey | InvestigationCaseAnswerKey,
  { questionId?: string; selectedOptionIndex: number },
  { correct: boolean; explanation: string }
> = {
  format: "detective",
  grade({ serverKey, submission, hintsUsed }) {
    const key = serverKey.answer_key;
    if (key.variant === "visual_dossier") {
      const isCorrect = submission.selectedOptionIndex === key.correctIndex;
      const base = serverKey.scoring_rules?.max_points ?? 100;
      const penalty = Math.max(0, Math.min(4, hintsUsed)) * 18;
      return {
        isCorrect,
        pointsAwarded: isCorrect ? Math.max(20, base - penalty) : 0,
        feedback: {
          correct: isCorrect,
          explanation: key.summary,
        },
        revealPayload: {
          correctIndex: key.correctIndex,
          personId: key.personId,
          personName: key.personName,
          years: key.years,
          revealImageUrl: key.revealImageUrl,
          originNote: key.originNote,
          sources: key.sources,
        },
      };
    }

    const qId = submission.questionId ?? "";
    const sol = key.questionSolutions[qId];
    if (!sol) {
      throw new Error(`INVESTIGATION_QUESTION_NOT_FOUND: ${qId}`);
    }
    const isCorrect = submission.selectedOptionIndex === sol.correctIndex;
    const base = serverKey.scoring_rules?.max_points ?? 100;
    const penalty = Math.max(0, Math.min(3, hintsUsed)) * 15;
    return {
      isCorrect,
      pointsAwarded: isCorrect ? Math.max(20, base - penalty) : 0,
      feedback: {
        correct: isCorrect,
        explanation: sol.explanation,
      },
    };
  },
};
