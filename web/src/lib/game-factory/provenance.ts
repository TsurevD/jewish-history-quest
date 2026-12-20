// ============================================================================
// JHQ GAME FACTORY — PROVENANCE & D8 IDENTITY MODEL (PR 1A)
// Pure module (zero DB / Next.js imports, zero migrations).
// Distinguishes verified JCWC persons from riddles, curated cultural terms,
// and historical events so non-person entries can NEVER be mistaken for or
// masquerade as verified JCWC-XXXX person identifiers.
// ============================================================================

export type ProvenanceEntityType =
  | "person"
  | "riddle"
  | "cultural_term"
  | "historical_event";

export type ProvenanceVerificationStatus =
  | "verified"
  | "editorial_reviewed"
  | "needs_review"
  | "unverified";

export interface ProvenanceRef {
  id: string;
  entity_type: ProvenanceEntityType;
  verification_status: ProvenanceVerificationStatus;
  source_citation: string;
  notes?: string;
}

export interface CulturalTermEntry {
  id: string;
  term: string;
  language: "ru" | "he" | "en";
  entity_type: "cultural_term";
  verification_status: ProvenanceVerificationStatus;
  source_citation: string;
  clue_ru: string;
  fact_ru: string;
}

/** Preserves existing verified JCWC person identifiers (e.g. JCWC-0017) */
export const VERIFIED_PERSON_ID_RE = /^JCWC-\d{4}$/;

/** Preserves existing JCWC riddle identifiers (e.g. JCWC-0017-Q1) */
export const RIDDLE_ID_RE = /^JCWC-\d{4}-Q\d+$/;

/** Distinct namespace for curated cultural/religious terms (NEVER JCWC-*) */
export const CULTURAL_TERM_ID_RE = /^TERM-[A-Z0-9]+(?:-[A-Z0-9]+)*$/;

/** Distinct namespace for historical events (NEVER JCWC-*) */
export const HISTORICAL_EVENT_ID_RE = /^EVT-[A-Z0-9]+(?:-[A-Z0-9]+)*$/;

export function isVerifiedPersonId(id: string): boolean {
  return VERIFIED_PERSON_ID_RE.test(id);
}

/**
 * Returns true if an identifier uses the reserved `JCWC-` prefix without
 * matching a valid person (`JCWC-XXXX`) or riddle (`JCWC-XXXX-QN`) identifier
 * (e.g. legacy synthetic drafts like `JCWC-CULT-01`).
 */
export function isSyntheticJcwcId(id: string): boolean {
  return id.startsWith("JCWC-") && !VERIFIED_PERSON_ID_RE.test(id) && !RIDDLE_ID_RE.test(id);
}

/**
 * Throws if any identifier in a list uses a synthetic `JCWC-*` identifier.
 */
export function assertNoSyntheticJcwcIds(ids: string[]): void {
  const bad = ids.filter(isSyntheticJcwcId);
  if (bad.length > 0) {
    throw new Error(
      `SYNTHETIC_JCWC_ID_FORBIDDEN: non-person identifiers must not use JCWC- prefix (${bad.join(", ")})`
    );
  }
}

export function validateProvenanceRef(ref: ProvenanceRef): void {
  if (!ref.id || !ref.id.trim()) {
    throw new Error("INVALID_PROVENANCE_REF: id is required");
  }
  if (!ref.source_citation || !ref.source_citation.trim()) {
    throw new Error(`INVALID_PROVENANCE_REF: source_citation is required for '${ref.id}'`);
  }
  if (isSyntheticJcwcId(ref.id)) {
    throw new Error(
      `SYNTHETIC_JCWC_ID_FORBIDDEN: '${ref.id}' masquerades as a JCWC identifier`
    );
  }

  switch (ref.entity_type) {
    case "person":
      if (!VERIFIED_PERSON_ID_RE.test(ref.id)) {
        throw new Error(
          `INVALID_PERSON_ID: '${ref.id}' does not match JCWC-XXXX (use TERM-* or EVT-* for non-persons)`
        );
      }
      break;
    case "riddle":
      if (!RIDDLE_ID_RE.test(ref.id)) {
        throw new Error(`INVALID_RIDDLE_ID: '${ref.id}' does not match JCWC-XXXX-QN`);
      }
      break;
    case "cultural_term":
      if (!CULTURAL_TERM_ID_RE.test(ref.id)) {
        throw new Error(
          `INVALID_CULTURAL_TERM_ID: '${ref.id}' must match TERM-* and cannot use JCWC-*`
        );
      }
      break;
    case "historical_event":
      if (!HISTORICAL_EVENT_ID_RE.test(ref.id)) {
        throw new Error(
          `INVALID_HISTORICAL_EVENT_ID: '${ref.id}' must match EVT-* and cannot use JCWC-*`
        );
      }
      break;
  }
}

/**
 * Returns true ONLY when the reference is explicitly a verified JCWC person.
 * Cultural terms, riddles, historical events, and unverified person refs return false.
 */
export function isVerifiedPersonRef(ref: ProvenanceRef): boolean {
  return (
    ref.entity_type === "person" &&
    ref.verification_status === "verified" &&
    VERIFIED_PERSON_ID_RE.test(ref.id)
  );
}

/**
 * Extracts strictly validated, verified JCWC person IDs from mixed provenance refs.
 * Validates every entry first so spoofed or synthetic IDs fail closed.
 */
export function extractVerifiedPersonIds(refs: ProvenanceRef[]): string[] {
  const out = new Set<string>();
  for (const ref of refs) {
    validateProvenanceRef(ref);
    if (isVerifiedPersonRef(ref)) {
      out.add(ref.id);
    }
  }
  return Array.from(out);
}

/**
 * Reference curated cultural terminology replacing synthetic `JCWC-CULT-*` IDs.
 * No DB migration required in PR 1A; Phase 3 generators will consume these refs.
 */
export const CURATED_CULTURAL_TERMS: readonly CulturalTermEntry[] = [
  {
    id: "TERM-MENORAH",
    term: "МЕНОРА",
    language: "ru",
    entity_type: "cultural_term",
    verification_status: "editorial_reviewed",
    source_citation: "Jewish Encyclopedia / Exodus 25:31–40",
    clue_ru: "Семисвечник, древний символ иудаизма и герба Израиля.",
    fact_ru: "Ежедневно зажигалась в Иерусалимском Храме.",
  },
  {
    id: "TERM-TORAH",
    term: "ТОРА",
    language: "ru",
    entity_type: "cultural_term",
    verification_status: "editorial_reviewed",
    source_citation: "Tanakh (Pentateuch) / Encyclopaedia Judaica",
    clue_ru: "Пятикнижие на пергаментном свитке.",
    fact_ru: "Состоит из пяти книг.",
  },
] as const;

export function toCulturalTermProvenanceRef(entry: CulturalTermEntry): ProvenanceRef {
  const ref: ProvenanceRef = {
    id: entry.id,
    entity_type: "cultural_term",
    verification_status: entry.verification_status,
    source_citation: entry.source_citation,
    notes: `Curated cultural term: ${entry.term} (${entry.language})`,
  };
  validateProvenanceRef(ref);
  return ref;
}
