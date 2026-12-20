// ============================================================================
// JHQ GAME FACTORY — COMPATIBILITY RE-EXPORT SHIM (PR 1B)
// Preserves existing imports from `web/src/lib/game-factory/store.ts` while
// delegating all persistence, atomicity, idempotency, rollback, and audit
// semantics to `repository.ts`.
// ============================================================================

export {
  createAndExecuteGenerationRun,
  ensureGeneratorRegistrySeeded,
  getActivePublishedClientPayload,
  getCandidateDetail,
  getRunDetail,
  listFactoryOverview,
  listRuns,
  publishCandidate,
  revalidateCandidate,
  reviewCandidate,
  rollbackPublication,
  transitionCandidateStatus,
  type GenerateRunInput,
  type RunDetailResult,
  type SupportedFactoryFormat,
} from "./repository";
