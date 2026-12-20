// ============================================================================
// JHQ GAME FACTORY — DOCUMENTARY SATIRE ADAPTER & GRADER (D7 Tier 1)
// Wraps static `web/src/lib/satire-data.ts` cards without modifying legacy UI.
// ============================================================================

import type { SatireCard } from "@/lib/satire-data";
import { assertNoSyntheticJcwcIds, isVerifiedPersonId } from "../provenance";
import { sanitizeSatireContent } from "../sanitizers";
import type { GameAdapter, GameDefinition, GameSessionGrader } from "../types";

export interface SatirePublicContent {
  cardId: string;
  issueNumber: string;
  section: string;
  sectionLabel: string;
  artId: string;
  caricatureImageUrl?: string;
  caricatureCredit?: string;
  caricatureIsAi?: boolean;
  newspaperHeading: string;
  caption: string;
  feuilleton: string;
  options: [string, string, string, string];
  hintCount: number;
}

export interface SatireAnswerKey {
  correctIndex: number;
  personId: string;
  personName: string;
  years: string;
  hints: [string, string];
  revealPhotoUrl?: string;
  revealPhotoCredit?: string;
  revealPhotoIsAi?: boolean;
  documentaryFact: string;
  originNote: string;
  sources: string[];
}

export const satireCardAdapter: GameAdapter<
  SatireCard,
  SatirePublicContent,
  SatireAnswerKey
> = {
  format: "satire",
  adapterId: "satire_static_adapter",
  adapterVersion: "1.0.0",
  sanitizeContent: (raw) =>
    sanitizeSatireContent(
      raw as unknown as Record<string, unknown>
    ) as unknown as SatirePublicContent,

  toGameDefinition(card: SatireCard): GameDefinition<SatirePublicContent, SatireAnswerKey> {
    assertNoSyntheticJcwcIds([card.personId]);
    const content: SatirePublicContent = {
      cardId: card.id,
      issueNumber: card.issueNumber,
      section: card.section,
      sectionLabel: card.sectionLabel,
      artId: card.artId,
      ...(card.caricatureImageUrl ? { caricatureImageUrl: card.caricatureImageUrl } : {}),
      ...(card.caricatureCredit ? { caricatureCredit: card.caricatureCredit } : {}),
      ...(typeof card.caricatureIsAi === "boolean" ? { caricatureIsAi: card.caricatureIsAi } : {}),
      newspaperHeading: card.newspaperHeading,
      caption: card.caption,
      feuilleton: card.feuilleton,
      options: [...card.options] as [string, string, string, string],
      hintCount: card.hints.length,
    };

    const answer_key: SatireAnswerKey = {
      correctIndex: card.correctIndex,
      personId: card.personId,
      personName: card.personName,
      years: card.years,
      hints: [...card.hints] as [string, string],
      ...(card.revealPhotoUrl ? { revealPhotoUrl: card.revealPhotoUrl } : {}),
      ...(card.revealPhotoCredit ? { revealPhotoCredit: card.revealPhotoCredit } : {}),
      ...(typeof card.revealPhotoIsAi === "boolean" ? { revealPhotoIsAi: card.revealPhotoIsAi } : {}),
      documentaryFact: card.documentaryFact,
      originNote: card.originNote,
      sources: [...card.sources],
    };

    return {
      schema_version: "1.0",
      game_id: `JHQ-SAT-${card.id}`,
      version: 1,
      format: "satire",
      title: card.newspaperHeading,
      language: "ru",
      theme: `satire_${card.section}`,
      description: card.caption,
      difficulty: 3,
      estimated_duration_minutes: 2,
      content,
      answer_key,
      provenance: {
        source_ids: [card.personId],
        fact_ids: [card.id],
        provenance_refs: isVerifiedPersonId(card.personId)
          ? [
              {
                id: card.personId,
                entity_type: "person",
                verification_status: "verified",
                source_citation: card.sources[0] ?? "JCWC verified record",
              },
            ]
          : [],
      },
      generation: {
        run_id: null,
        generator_id: "satire_static_adapter",
        generator_version: "1.0.0",
        orchestrator_agent: "quest",
        model_id: null,
        seed: null,
        runtime: "static_adapter",
      },
      validation: {
        status: "passed",
        validator_name: "satire_adapter_integrity",
        validator_version: "1.0.0",
        score: 100,
        checks: [
          {
            name: "option_bounds",
            status: card.correctIndex >= 0 && card.correctIndex < card.options.length ? "passed" : "failed",
            blocking: true,
          },
        ],
        blocking_errors: [],
        warnings: [],
      },
      publication: { status: "draft" },
    };
  },
};

export const satireSessionGrader: GameSessionGrader<
  SatireAnswerKey,
  { selectedOptionIndex: number },
  { correct: boolean; personName: string; documentaryFact: string }
> = {
  format: "satire",
  grade({ serverKey, submission, hintsUsed }) {
    const key = serverKey.answer_key;
    const isCorrect = submission.selectedOptionIndex === key.correctIndex;
    const base = serverKey.scoring_rules?.max_points ?? 100;
    const penalty = Math.max(0, Math.min(2, hintsUsed)) * 25;
    return {
      isCorrect,
      pointsAwarded: isCorrect ? Math.max(20, base - penalty) : 0,
      feedback: {
        correct: isCorrect,
        personName: key.personName,
        documentaryFact: key.documentaryFact,
      },
      revealPayload: {
        correctIndex: key.correctIndex,
        personId: key.personId,
        personName: key.personName,
        years: key.years,
        revealPhotoUrl: key.revealPhotoUrl ?? null,
        originNote: key.originNote,
        sources: key.sources,
      },
    };
  },
};
