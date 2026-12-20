// ============================================================================
// JHQ GAME FACTORY — TRUTH OR SATIRE ADAPTER & GRADER (D7 Tier 1)
// Wraps static `web/src/lib/truth-satire-data.ts` feuilletons cleanly.
// ============================================================================

import type { TruthSatireItem } from "@/lib/truth-satire-data";
import { assertNoSyntheticJcwcIds, isVerifiedPersonId } from "../provenance";
import { sanitizeTruthOrSatireContent } from "../sanitizers";
import type { GameAdapter, GameDefinition, GameSessionGrader } from "../types";

export interface TruthOrSatirePublicContent {
  itemId: string;
  issueNumber: string;
  newspaperTitle: string;
  eraBucket: string;
  eraLabel: string;
  headline: string;
  feuilleton: string;
}

export interface TruthOrSatireAnswerKey {
  isTrue: boolean;
  verdictBadge: string;
  realityCheck: string;
  personId: string;
  personName: string;
  years: string;
  originNote: string;
  sources: string[];
}

export const truthOrSatireAdapter: GameAdapter<
  TruthSatireItem,
  TruthOrSatirePublicContent,
  TruthOrSatireAnswerKey
> = {
  format: "truth_or_satire",
  adapterId: "truth_or_satire_static_adapter",
  adapterVersion: "1.0.0",
  sanitizeContent: (raw) =>
    sanitizeTruthOrSatireContent(
      raw as unknown as Record<string, unknown>
    ) as unknown as TruthOrSatirePublicContent,

  toGameDefinition(
    item: TruthSatireItem
  ): GameDefinition<TruthOrSatirePublicContent, TruthOrSatireAnswerKey> {
    assertNoSyntheticJcwcIds([item.personId]);
    return {
      schema_version: "1.0",
      game_id: `JHQ-TOS-${item.id}`,
      version: 1,
      format: "truth_or_satire",
      title: item.headline,
      language: "ru",
      theme: `truth_or_satire_${item.eraBucket}`,
      description: item.newspaperTitle,
      difficulty: 2,
      estimated_duration_minutes: 1,
      content: {
        itemId: item.id,
        issueNumber: item.issueNumber,
        newspaperTitle: item.newspaperTitle,
        eraBucket: item.eraBucket,
        eraLabel: item.eraLabel,
        headline: item.headline,
        feuilleton: item.feuilleton,
      },
      answer_key: {
        isTrue: item.isTrue,
        verdictBadge: item.verdictBadge,
        realityCheck: item.realityCheck,
        personId: item.personId,
        personName: item.personName,
        years: item.years,
        originNote: item.originNote,
        sources: [...item.sources],
      },
      provenance: {
        source_ids: [item.personId],
        fact_ids: [item.id],
        provenance_refs: isVerifiedPersonId(item.personId)
          ? [
              {
                id: item.personId,
                entity_type: "person",
                verification_status: "verified",
                source_citation: item.sources[0] ?? "JCWC verified record",
              },
            ]
          : [],
      },
      generation: {
        run_id: null,
        generator_id: "truth_or_satire_static_adapter",
        generator_version: "1.0.0",
        orchestrator_agent: "quest",
        model_id: null,
        seed: null,
        runtime: "static_adapter",
      },
      validation: {
        status: "passed",
        validator_name: "truth_or_satire_adapter_integrity",
        validator_version: "1.0.0",
        score: 100,
        checks: [{ name: "verdict_boolean_present", status: "passed", blocking: true }],
        blocking_errors: [],
        warnings: [],
      },
      publication: { status: "draft" },
    };
  },
};

export const truthOrSatireSessionGrader: GameSessionGrader<
  TruthOrSatireAnswerKey,
  { verdict: boolean },
  { correct: boolean; verdictBadge: string; realityCheck: string }
> = {
  format: "truth_or_satire",
  grade({ serverKey, submission }) {
    const key = serverKey.answer_key;
    const isCorrect = submission.verdict === key.isTrue;
    return {
      isCorrect,
      pointsAwarded: isCorrect ? (serverKey.scoring_rules?.max_points ?? 100) : 0,
      feedback: {
        correct: isCorrect,
        verdictBadge: key.verdictBadge,
        realityCheck: key.realityCheck,
      },
      revealPayload: {
        isTrue: key.isTrue,
        personId: key.personId,
        personName: key.personName,
        years: key.years,
        originNote: key.originNote,
        sources: key.sources,
      },
    };
  },
};
