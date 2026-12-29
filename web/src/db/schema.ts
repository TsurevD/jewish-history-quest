import { sql } from "drizzle-orm";
import { sqliteTable, text, integer, real, uniqueIndex, index, check, primaryKey } from "drizzle-orm/sqlite-core";

// ============================================================================
// LAYER 1: RESEARCH CORE (Verified Historical Personalities)
// ============================================================================
export const persons = sqliteTable(
  "persons",
  {
    id: text("id").primaryKey(), // JCWC-0001
    fullName: text("full_name").notNull(),
    alternativeNamesJson: text("alternative_names_json").notNull(),
    birthYear: text("birth_year").notNull(),
    deathYear: text("death_year").notNull(),
    birthPlace: text("birth_place").notNull(),
    countryRegion: text("country_region").notNull(),
    era: text("era").notNull(),
    profession: text("profession").notNull(),
    primaryCategory: text("primary_category").notNull(),
    mainAchievement: text("main_achievement").notNull(),
    detailedBiography: text("detailed_biography").notNull(),
    jewishOriginConfirmation: text("jewish_origin_confirmation").notNull(),
    confirmationType: text("confirmation_type").notNull(),
    originSource: text("origin_source").notNull(),
    achievementSource: text("achievement_source").notNull(),
    additionalSourcesJson: text("additional_sources_json").notNull(),
    littleKnownFact: text("little_known_fact").notNull(),
    quizRiddle: text("quiz_riddle").notNull(),
    quizAnswer: text("quiz_answer").notNull(),
    quizDifficulty: integer("quiz_difficulty").notNull(),
    verificationStatus: text("verification_status").notNull(),
    confidenceLevel: text("confidence_level").notNull(),
    // Governance & moderation fields (never auto-publish unreviewed content)
    publicationStatus: text("publication_status").notNull().default("draft"), // draft | reviewed | published | archived
    batchId: text("batch_id").notNull().default("batch_01"),
    reviewedBy: text("reviewed_by"),
    publishedAt: text("published_at"),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("idx_persons_era").on(table.era),
    index("idx_persons_category").on(table.primaryCategory),
    index("idx_persons_pub_status").on(table.publicationStatus),
    index("idx_persons_pub_era").on(table.publicationStatus, table.era),
    index("idx_persons_pub_category").on(table.publicationStatus, table.primaryCategory),
    index("idx_persons_pub_difficulty").on(table.publicationStatus, table.quizDifficulty),
    index("idx_persons_pub_name").on(table.publicationStatus, table.fullName),
  ]
);

// ============================================================================
// LAYER 2: GAME & QUIZ LAYER
// ============================================================================
export const personGameMetadata = sqliteTable(
  "person_game_metadata",
  {
    personId: text("person_id")
      .primaryKey()
      .references(() => persons.id, { onDelete: "cascade" }),
    lifespan: text("lifespan").notNull(),
    countrySummary: text("country_summary").notNull(),
    baseDifficulty: integer("base_difficulty").notNull(),
    supportedModesJson: text("supported_modes_json").notNull(),
    eraSortYear: integer("era_sort_year").notNull(),
    geoMacroRegion: text("geo_macro_region").notNull(),
    cardRarity: text("card_rarity").notNull(), // Классическая | Редкая | Эпическая | Архивная редкость
    cardTagline: text("card_tagline").notNull(),
    detectiveCluesJson: text("detective_clues_json").notNull(),
    whoAmongThemPrompt: text("who_among_them_prompt").notNull(),
  },
  (table) => [
    index("idx_meta_era_sort").on(table.eraSortYear, table.personId),
    index("idx_meta_rarity").on(table.cardRarity),
  ]
);

export const riddles = sqliteTable(
  "riddles",
  {
    riddleId: text("riddle_id").primaryKey(), // JCWC-0001-Q1
    personId: text("person_id")
      .notNull()
      .references(() => persons.id, { onDelete: "cascade" }),
    angle: text("angle").notNull(),
    question: text("question").notNull(),
    optionsJson: text("options_json").notNull(),
    correctOptionIndex: integer("correct_option_index").notNull(),
    correctAnswer: text("correct_answer").notNull(),
    explanation: text("explanation").notNull(),
    difficulty: integer("difficulty").notNull(),
    gameModesJson: text("game_modes_json").notNull(),
    publicationStatus: text("publication_status").notNull().default("draft"),
  },
  (table) => [
    index("idx_riddles_person").on(table.personId),
    index("idx_riddles_difficulty").on(table.difficulty),
    index("idx_riddles_pub_status").on(table.publicationStatus),
    index("idx_riddles_pub_person").on(table.publicationStatus, table.personId),
  ]
);

export const quests = sqliteTable("quests", {
  questId: text("quest_id").primaryKey(), // QUEST-01
  questNumber: integer("quest_number").notNull(),
  title: text("title").notNull(),
  personId: text("person_id"),
  intro: text("intro").notNull(),
  situation: text("situation").notNull(),
  riddle: text("riddle").notNull(),
  hintsJson: text("hints_json").notNull(),
  optionsJson: text("options_json").notNull(),
  correctOptionIndex: integer("correct_option_index").notNull(),
  correctAnswer: text("correct_answer").notNull(),
  explanation: text("explanation").notNull(),
  littleKnownFact: text("little_known_fact").notNull(),
  originConfirmation: text("origin_confirmation").notNull(),
  difficulty: integer("difficulty").notNull().default(3),
  publicationStatus: text("publication_status").notNull().default("draft"),
});

export const quizNightPacks = sqliteTable("quiz_night_packs", {
  quizId: text("quiz_id").primaryKey(),
  title: text("title").notNull(),
  theme: text("theme").notNull(),
  description: text("description").notNull(),
  mode: text("mode").notNull(),
  durationMinutes: integer("duration_minutes").notNull(),
  roundsCount: integer("rounds_count").notNull(),
  payloadJson: text("payload_json").notNull(),
  publicationStatus: text("publication_status").notNull().default("draft"),
  updatedAt: text("updated_at").notNull(),
});

export const geoLocations = sqliteTable("geo_locations", {
  personId: text("person_id")
    .primaryKey()
    .references(() => persons.id, { onDelete: "cascade" }),
  placeLabel: text("place_label").notNull(),
  macroRegion: text("macro_region").notNull(),
  lat: real("lat").notNull(),
  lng: real("lng").notNull(),
});

// ============================================================================
// LAYER 3: VISUAL ASSETS LAYER
// ============================================================================
export const visualAssets = sqliteTable(
  "visual_assets",
  {
    assetId: text("asset_id").primaryKey(),
    title: text("title").notNull(),
    linkedQuestsJson: text("linked_quests_json").notNull(),
    linkedPersonIdsJson: text("linked_person_ids_json").notNull(),
    visualCategory: text("visual_category").notNull(),
    sourceOrModel: text("source_or_model").notNull(),
    generationPrompt: text("generation_prompt"),
    license: text("license").notNull(),
    author: text("author").notNull(),
    sourceUrl: text("source_url"),
    isAiReconstruction: integer("is_ai_reconstruction", { mode: "boolean" }).notNull(),
    verificationStatus: text("verification_status").notNull(),
    filePath: text("file_path").notNull(),
    originalPath: text("original_path"),
    derivedVersionsJson: text("derived_versions_json").notNull(),
    dimensions: text("dimensions").notNull(),
    format: text("format").notNull(),
    fileSizeBytes: integer("file_size_bytes"),
    sha256: text("sha256"),
    reuseTagsJson: text("reuse_tags_json").notNull(),
    readinessStatus: text("readiness_status").notNull(),
    notes: text("notes"),
    publicationStatus: text("publication_status").notNull().default("draft"),
  },
  (table) => [
    index("idx_visual_category").on(table.visualCategory),
    index("idx_visual_readiness").on(table.readinessStatus),
    index("idx_visual_pub_status").on(table.publicationStatus),
    index("idx_visual_pub_ready").on(table.publicationStatus, table.readinessStatus),
  ]
);

// ============================================================================
// AUTHENTICATION & USER PROFILES
// ============================================================================
export const users = sqliteTable(
  "users",
  {
    id: text("id").primaryKey(),
    email: text("email").notNull(),
    username: text("username").notNull(),
    displayName: text("display_name").notNull(),
    passwordHash: text("password_hash").notNull(),
    role: text("role").notNull().default("player"), // player | host | editor | moderator | fact_checker | content_admin | admin | super_admin
    preferredLocale: text("preferred_locale").notNull().default("ru"),
    status: text("status").notNull().default("active"), // active | suspended
    lastActiveAt: text("last_active_at"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("idx_users_email").on(table.email),
    uniqueIndex("idx_users_username").on(table.username),
  ]
);

export const authSessions = sqliteTable(
  "auth_sessions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    expiresAt: text("expires_at").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [uniqueIndex("idx_auth_sessions_token").on(table.tokenHash)]
);

// ============================================================================
// GAME SESSIONS, SCORING, COLLECTION & LEADERBOARDS
// ============================================================================
export const gameSessions = sqliteTable(
  "game_sessions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    guestToken: text("guest_token"),
    mode: text("mode").notNull(), // classic | detective | timeline | who_among_them | geo | pilot_quest
    configJson: text("config_json").notNull(),
    questionPayloadJson: text("question_payload_json").notNull(), // server-only truth snapshot
    currentIndex: integer("current_index").notNull().default(0),
    score: integer("score").notNull().default(0),
    maxScore: integer("max_score").notNull().default(0),
    correctCount: integer("correct_count").notNull().default(0),
    totalQuestions: integer("total_questions").notNull(),
    status: text("status").notNull().default("active"), // active | completed | abandoned
    startedAt: text("started_at").notNull(),
    lastActivityAt: text("last_activity_at"),
    completedAt: text("completed_at"),
  },
  (table) => [
    index("idx_game_sessions_user").on(table.userId),
    index("idx_game_sessions_guest").on(table.guestToken),
    index("idx_game_sessions_mode_score").on(table.mode, table.score),
    index("idx_game_sessions_mode_status").on(table.mode, table.status),
  ]
);

export const gameAnswers = sqliteTable(
  "game_answers",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => gameSessions.id, { onDelete: "cascade" }),
    questionIndex: integer("question_index").notNull(),
    questionId: text("question_id").notNull(),
    personId: text("person_id"),
    submittedPayloadJson: text("submitted_payload_json").notNull(),
    isCorrect: integer("is_correct", { mode: "boolean" }).notNull(),
    hintsUsed: integer("hints_used").notNull().default(0),
    pointsAwarded: integer("points_awarded").notNull().default(0),
    timeMs: integer("time_ms").notNull().default(0),
    answeredAt: text("answered_at").notNull(),
  },
  (table) => [index("idx_game_answers_session").on(table.sessionId)]
);

export const userCollection = sqliteTable(
  "user_collection",
  {
    id: text("id").primaryKey(),
    ownerKey: text("owner_key").notNull(), // "user:<id>" or "guest:<token>"
    userId: text("user_id").references(() => users.id, { onDelete: "cascade" }),
    guestToken: text("guest_token"),
    personId: text("person_id")
      .notNull()
      .references(() => persons.id, { onDelete: "cascade" }),
    rarity: text("rarity").notNull(),
    unlockedVia: text("unlocked_via").notNull(),
    unlockedAt: text("unlocked_at").notNull(),
  },
  (table) => [uniqueIndex("idx_collection_owner_person").on(table.ownerKey, table.personId)]
);

// ============================================================================
// QUIZ NIGHT LIVE ENGINE
// ============================================================================
export const quizNightRooms = sqliteTable("quiz_night_rooms", {
  code: text("code").primaryKey(), // 6-char room code
  packId: text("pack_id")
    .notNull()
    .references(() => quizNightPacks.quizId),
  hostUserId: text("host_user_id").references(() => users.id, { onDelete: "set null" }),
  hostTokenHash: text("host_token_hash").notNull(),
  title: text("title").notNull(),
  status: text("status").notNull().default("lobby"), // lobby | live | paused | finished
  currentRoundIndex: integer("current_round_index").notNull().default(0),
  currentQuestionIndex: integer("current_question_index").notNull().default(0),
  revealedAnswer: integer("revealed_answer", { mode: "boolean" }).notNull().default(false),
  hintStepShown: integer("hint_step_shown").notNull().default(0),
  timerEndsAt: text("timer_ends_at"),
  timerDurationSec: integer("timer_duration_sec").notNull().default(45),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const quizNightTeams = sqliteTable(
  "quiz_night_teams",
  {
    id: text("id").primaryKey(),
    roomCode: text("room_code")
      .notNull()
      .references(() => quizNightRooms.code, { onDelete: "cascade" }),
    name: text("name").notNull(),
    captainName: text("captain_name"),
    joinTokenHash: text("join_token_hash").notNull(),
    score: integer("score").notNull().default(0),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("idx_qn_teams_room").on(table.roomCode),
    uniqueIndex("idx_qn_teams_room_name").on(table.roomCode, table.name),
  ]
);

export const quizNightSubmissions = sqliteTable(
  "quiz_night_submissions",
  {
    id: text("id").primaryKey(),
    roomCode: text("room_code")
      .notNull()
      .references(() => quizNightRooms.code, { onDelete: "cascade" }),
    teamId: text("team_id")
      .notNull()
      .references(() => quizNightTeams.id, { onDelete: "cascade" }),
    roundNumber: integer("round_number").notNull(),
    questionId: text("question_id").notNull(),
    answerText: text("answer_text").notNull(),
    betPoints: integer("bet_points").notNull().default(0),
    isCorrect: integer("is_correct", { mode: "boolean" }),
    pointsAwarded: integer("points_awarded").notNull().default(0),
    submittedAt: text("submitted_at").notNull(),
  },
  (table) => [
    uniqueIndex("idx_qn_sub_unique").on(table.roomCode, table.teamId, table.questionId),
  ]
);

// ============================================================================
// ANALYTICS & CONTENT AUDIT LOGS
// ============================================================================
export const analyticsEvents = sqliteTable(
  "analytics_events",
  {
    id: text("id").primaryKey(),
    eventName: text("event_name").notNull(),
    userId: text("user_id"),
    guestToken: text("guest_token"),
    sessionId: text("session_id"),
    mode: text("mode"),
    personId: text("person_id"),
    metadataJson: text("metadata_json").notNull().default("{}"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("idx_analytics_event_name").on(table.eventName),
    index("idx_analytics_created_at").on(table.createdAt),
  ]
);

export const contentAuditLogs = sqliteTable(
  "content_audit_logs",
  {
    id: text("id").primaryKey(),
    actor: text("actor").notNull(),
    actorUserId: text("actor_user_id"),
    action: text("action").notNull(), // import_draft | publish | reject | archive | backup | role_change | ...
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    summary: text("summary").notNull(),
    beforeJson: text("before_json"),
    afterJson: text("after_json"),
    metadataJson: text("metadata_json").notNull().default("{}"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("idx_audit_created_at").on(table.createdAt),
    index("idx_audit_entity").on(table.entityType, table.entityId),
    index("idx_audit_actor").on(table.actor),
    index("idx_audit_action").on(table.action),
  ]
);

// ============================================================================
// OPEN AI MODEL ECOSYSTEM (Shared Registry, Routing, Benchmarks & Safety)
// ============================================================================
export const aiModels = sqliteTable(
  "ai_models",
  {
    modelId: text("model_id").primaryKey(),
    modelName: text("model_name").notNull(),
    sourcePlatform: text("source_platform").notNull(), // huggingface | kaggle | local | other
    repositoryUrl: text("repository_url").notNull(),
    category: text("category").notNull(), // language | research | visual | analytics
    modelTask: text("model_task").notNull(),
    tasksJson: text("tasks_json").notNull().default("[]"),
    architecture: text("architecture"),
    framework: text("framework"),
    license: text("license").notNull().default("unknown"),
    commercialUseAllowed: integer("commercial_use_allowed"), // 1 | 0 | null (review)
    licenseNotes: text("license_notes"),
    parameterCountB: real("parameter_count_b"),
    contextLength: integer("context_length"),
    quantization: text("quantization").default("none"),
    requiredRamGb: real("required_ram_gb"),
    requiredVramGb: real("required_vram_gb"),
    diskSizeGb: real("disk_size_gb"),
    supportedLanguagesJson: text("supported_languages_json").notNull().default("[]"),
    apiAvailable: integer("api_available").notNull().default(0),
    providersJson: text("providers_json").notNull().default("[]"),
    localExecAvailable: integer("local_exec_available").notNull().default(0),
    kaggleCompatible: integer("kaggle_compatible").notNull().default(0),
    colabCompatible: integer("colab_compatible").notNull().default(0),
    pricingModel: text("pricing_model").notNull().default("unknown"),
    estimatedCostJson: text("estimated_cost_json").notNull().default("{}"),
    downloadsCount: integer("downloads_count").notNull().default(0),
    likesCount: integer("likes_count").notNull().default(0),
    upstreamUpdatedAt: text("upstream_updated_at"),
    benchmarkResultsJson: text("benchmark_results_json").notNull().default("{}"),
    evaluationStatus: text("evaluation_status").notNull().default("discovered"),
    requiresHumanReview: integer("requires_human_review").notNull().default(1),
    isEnabled: integer("is_enabled").notNull().default(1),
    lastCheckedAt: text("last_checked_at").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("idx_ai_models_platform").on(table.sourcePlatform),
    index("idx_ai_models_category").on(table.category),
    index("idx_ai_models_task").on(table.modelTask),
    index("idx_ai_models_status").on(table.evaluationStatus),
    index("idx_ai_models_license").on(table.license),
  ]
);

export const aiAgentRoutes = sqliteTable(
  "ai_agent_routes",
  {
    id: text("id").primaryKey(),
    agentName: text("agent_name").notNull(), // research | quest | website | visual | analytics
    task: text("task").notNull(),
    primaryModelId: text("primary_model_id").references(() => aiModels.modelId, { onDelete: "set null" }),
    fallbackModelId: text("fallback_model_id").references(() => aiModels.modelId, { onDelete: "set null" }),
    preferredRuntime: text("preferred_runtime").notNull().default("local_cpu"),
    maxCostPerTaskUsd: real("max_cost_per_task_usd").notNull().default(0),
    requireCommercialLicense: integer("require_commercial_license").notNull().default(1),
    notes: text("notes"),
    isActive: integer("is_active").notNull().default(1),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("uq_ai_agent_routes_pair").on(table.agentName, table.task),
    index("idx_ai_routes_agent").on(table.agentName),
  ]
);

export const aiBenchmarkRuns = sqliteTable(
  "ai_benchmark_runs",
  {
    runId: text("run_id").primaryKey(),
    modelId: text("model_id")
      .notNull()
      .references(() => aiModels.modelId, { onDelete: "cascade" }),
    suiteName: text("suite_name").notNull(),
    runtime: text("runtime").notNull(),
    tasksCount: integer("tasks_count").notNull().default(0),
    qualityScore: real("quality_score"),
    factualAccuracy: real("factual_accuracy"),
    dateAccuracy: real("date_accuracy"),
    sourceAttributionAccuracy: real("source_attribution_accuracy"),
    originEvidenceSeparation: real("origin_evidence_separation"),
    hallucinationRate: real("hallucination_rate"),
    latencyMs: real("latency_ms"),
    throughputTps: real("throughput_tps"),
    peakRamMb: real("peak_ram_mb"),
    peakVramMb: real("peak_vram_mb"),
    estimatedCostUsd: real("estimated_cost_usd").notNull().default(0),
    licenseSuitable: integer("license_suitable"),
    rawResultsJson: text("raw_results_json").notNull().default("{}"),
    notes: text("notes"),
    executedAt: text("executed_at").notNull(),
  },
  (table) => [
    index("idx_ai_bench_model").on(table.modelId),
    index("idx_ai_bench_exec").on(table.executedAt),
  ]
);

export const aiProviderConfigs = sqliteTable("ai_provider_configs", {
  providerId: text("provider_id").primaryKey(),
  displayName: text("display_name").notNull(),
  platform: text("platform").notNull(),
  authEnvVar: text("auth_env_var"),
  isEnabled: integer("is_enabled").notNull().default(1),
  isPaidTier: integer("is_paid_tier").notNull().default(0),
  paidInferenceApproved: integer("paid_inference_approved").notNull().default(0),
  monthlyBudgetCapUsd: real("monthly_budget_cap_usd").notNull().default(0),
  freeQuotaNote: text("free_quota_note"),
  pricingNote: text("pricing_note"),
  lastHealthCheckAt: text("last_health_check_at"),
  updatedAt: text("updated_at").notNull(),
});

export const aiJobs = sqliteTable(
  "ai_jobs",
  {
    jobId: text("job_id").primaryKey(),
    platform: text("platform").notNull(), // kaggle | colab | local
    kernelSlug: text("kernel_slug").notNull(),
    agentName: text("agent_name"),
    modelId: text("model_id").references(() => aiModels.modelId, { onDelete: "set null" }),
    workloadType: text("workload_type").notNull(),
    status: text("status").notNull().default("queued"),
    outputDir: text("output_dir"),
    errorMessage: text("error_message"),
    metadataJson: text("metadata_json").notNull().default("{}"),
    submittedAt: text("submitted_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [index("idx_ai_jobs_status").on(table.status)]
);

export const aiUsageLogs = sqliteTable(
  "ai_usage_logs",
  {
    id: text("id").primaryKey(),
    agentName: text("agent_name").notNull(),
    modelId: text("model_id").references(() => aiModels.modelId, { onDelete: "set null" }),
    providerId: text("provider_id").references(() => aiProviderConfigs.providerId, { onDelete: "set null" }),
    task: text("task").notNull(),
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    units: integer("units").notNull().default(1),
    latencyMs: real("latency_ms"),
    estimatedCostUsd: real("estimated_cost_usd").notNull().default(0),
    status: text("status").notNull().default("ok"),
    notes: text("notes"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("idx_ai_usage_created").on(table.createdAt),
    index("idx_ai_usage_agent").on(table.agentName),
  ]
);

// ============================================================================
// RUBRIC / PHOTO / KLEZMER / PARASHA QUESTION ATTEMPTS (ZERO-REPEAT + RATING)
// ============================================================================
export const rubricAttempts = sqliteTable(
  "rubric_attempts",
  {
    id: text("id").primaryKey(),
    ownerKey: text("owner_key").notNull(), // "user:<id>" | "guest:<token>"
    userId: text("user_id").references(() => users.id, { onDelete: "cascade" }),
    rubricSlug: text("rubric_slug").notNull(),
    questionId: text("question_id").notNull(),
    isCorrect: integer("is_correct", { mode: "boolean" }).notNull(),
    answeredAt: text("answered_at").notNull(),
  },
  (table) => [
    uniqueIndex("idx_rubric_attempt_unique").on(table.ownerKey, table.questionId),
    index("idx_rubric_attempt_user").on(table.userId),
  ]
);

// ============================================================================
// JHQ GAME FACTORY (PR 1B Persistence — strictly additive, SQLite + D1)
// Mirrors web/drizzle/0001_game_factory_tables.sql verbatim.
// ============================================================================
export const gameGeneratorRegistry = sqliteTable(
  "game_generator_registry",
  {
    generatorId: text("generator_id").primaryKey(),
    format: text("format").notNull(),
    name: text("name").notNull(),
    version: text("version").notNull(),
    status: text("status").notNull().default("experimental"), // active | disabled | experimental
    orchestratorAgent: text("orchestrator_agent").notNull().default("quest"),
    agentTasksJson: text("agent_tasks_json").notNull().default("[]"),
    deterministic: integer("deterministic").notNull().default(1),
    requiresSolver: integer("requires_solver").notNull().default(0),
    inputSchemaJson: text("input_schema_json").notNull().default("{}"),
    outputSchemaJson: text("output_schema_json").notNull().default("{}"),
    configJson: text("config_json").notNull().default("{}"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("idx_gf_reg_format").on(table.format),
    index("idx_gf_reg_status").on(table.status),
    check("chk_gf_reg_status", sql`${table.status} IN ('active', 'disabled', 'experimental')`),
    check(
      "chk_gf_reg_orch_agent",
      sql`${table.orchestratorAgent} IN ('research', 'quest', 'website', 'visual', 'analytics')`
    ),
    check("chk_gf_reg_det", sql`${table.deterministic} IN (0, 1)`),
    check("chk_gf_reg_solver", sql`${table.requiresSolver} IN (0, 1)`),
  ]
);

export const gameGenerationRuns = sqliteTable(
  "game_generation_runs",
  {
    runId: text("run_id").primaryKey(),
    idempotencyKey: text("idempotency_key"),
    requestFingerprint: text("request_fingerprint"),
    requestedBy: text("requested_by").notNull(),
    format: text("format").notNull(),
    theme: text("theme").notNull(),
    language: text("language").notNull().default("ru"),
    difficulty: integer("difficulty").notNull().default(3),
    requestedCount: integer("requested_count").notNull().default(1),
    status: text("status").notNull().default("queued"), // queued | running | completed | failed | cancelled
    generatorId: text("generator_id")
      .notNull()
      .references(() => gameGeneratorRegistry.generatorId, { onDelete: "restrict" }),
    generatorVersion: text("generator_version").notNull(),
    modelId: text("model_id").references(() => aiModels.modelId, { onDelete: "set null" }),
    runtime: text("runtime").notNull().default("local_cpu"),
    seed: text("seed").notNull(),
    inputSnapshotJson: text("input_snapshot_json").notNull().default("{}"),
    startedAt: text("started_at").notNull(),
    finishedAt: text("finished_at"),
    errorCode: text("error_code"),
    errorMessage: text("error_message"),
  },
  (table) => [
    index("idx_gf_runs_status").on(table.status),
    index("idx_gf_runs_format_status").on(table.format, table.status),
    index("idx_gf_runs_started_at").on(table.startedAt),
    uniqueIndex("uq_gf_runs_idempotency")
      .on(table.idempotencyKey)
      .where(sql`${table.idempotencyKey} IS NOT NULL`),
    check("chk_gf_runs_lang", sql`${table.language} IN ('ru', 'he', 'en')`),
    check("chk_gf_runs_diff", sql`${table.difficulty} BETWEEN 1 AND 5`),
    check("chk_gf_runs_count", sql`${table.requestedCount} BETWEEN 1 AND 10`),
    check(
      "chk_gf_runs_status",
      sql`${table.status} IN ('queued', 'running', 'completed', 'failed', 'cancelled')`
    ),
    check(
      "chk_gf_runs_runtime",
      sql`${table.runtime} IN ('static_adapter', 'local_cpu', 'kaggle_batch', 'colab_batch', 'hf_provider', 'paid_api')`
    ),
  ]
);

export const gameGenerationCandidates = sqliteTable(
  "game_generation_candidates",
  {
    candidateId: text("candidate_id").primaryKey(),
    runId: text("run_id")
      .notNull()
      .references(() => gameGenerationRuns.runId, { onDelete: "cascade" }),
    gameId: text("game_id").notNull(),
    version: integer("version").notNull().default(1),
    format: text("format").notNull(),
    title: text("title").notNull(),
    contentJson: text("content_json").notNull(),
    answerKeyJson: text("answer_key_json").notNull(), // SERVER-ONLY: never expose in list/client queries
    provenanceJson: text("provenance_json").notNull().default("{}"),
    qualityScore: real("quality_score").notNull().default(0),
    editorialStatus: text("editorial_status").notNull().default("generated"), // generated | validating | needs_revision | rejected | approved
    reviewNote: text("review_note"),
    reviewedBy: text("reviewed_by"),
    reviewedAt: text("reviewed_at"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("idx_gf_cand_run").on(table.runId),
    index("idx_gf_cand_format_status").on(table.format, table.editorialStatus),
    uniqueIndex("uq_gf_cand_game_version").on(table.gameId, table.version),
    uniqueIndex("uq_gf_cand_run_candidate").on(table.runId, table.candidateId),
    check("chk_gf_cand_ver", sql`${table.version} >= 1`),
    check(
      "chk_gf_cand_status",
      sql`${table.editorialStatus} IN ('generated', 'validating', 'needs_revision', 'rejected', 'approved')`
    ),
  ]
);

export const gameValidationResults = sqliteTable(
  "game_validation_results",
  {
    validationId: text("validation_id").primaryKey(),
    candidateId: text("candidate_id")
      .notNull()
      .references(() => gameGenerationCandidates.candidateId, { onDelete: "cascade" }),
    validatorName: text("validator_name").notNull(),
    validatorVersion: text("validator_version").notNull(),
    status: text("status").notNull(), // passed | failed | warning
    score: real("score").notNull().default(0),
    resultsJson: text("results_json").notNull().default("[]"),
    blockingErrorsJson: text("blocking_errors_json").notNull().default("[]"),
    warningsJson: text("warnings_json").notNull().default("[]"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("idx_gf_val_cand_created").on(table.candidateId, table.createdAt),
    index("idx_gf_val_status").on(table.status),
    check("chk_gf_val_status", sql`${table.status} IN ('passed', 'failed', 'warning')`),
  ]
);

export const gamePublications = sqliteTable(
  "game_publications",
  {
    publicationId: text("publication_id").primaryKey(),
    idempotencyKey: text("idempotency_key"),
    requestFingerprint: text("request_fingerprint"),
    candidateId: text("candidate_id")
      .notNull()
      .references(() => gameGenerationCandidates.candidateId, { onDelete: "restrict" }),
    gameId: text("game_id").notNull(),
    publishedVersion: integer("published_version").notNull(),
    status: text("status").notNull().default("draft"), // draft | published | archived | unpublished
    publishedBy: text("published_by").notNull(),
    publishedAt: text("published_at").notNull(),
    unpublishedAt: text("unpublished_at"),
    rollbackToPublicationId: text("rollback_to_publication_id"),
  },
  (table) => [
    index("idx_gf_pub_game_status").on(table.gameId, table.status),
    index("idx_gf_pub_candidate").on(table.candidateId),
    uniqueIndex("uq_gf_pub_active_game")
      .on(table.gameId)
      .where(sql`${table.status} = 'published'`),
    uniqueIndex("uq_gf_pub_idempotency")
      .on(table.idempotencyKey)
      .where(sql`${table.idempotencyKey} IS NOT NULL`),
    check("chk_gf_pub_ver", sql`${table.publishedVersion} >= 1`),
    check(
      "chk_gf_pub_status",
      sql`${table.status} IN ('draft', 'published', 'archived', 'unpublished')`
    ),
  ]
);

// ============================================================================
// AUDIO ASSETS RIGHTS & PROVENANCE (Migration 0002 — Klezmer / Music Quiz gate)
// ============================================================================
export const audioAssets = sqliteTable(
  "audio_assets",
  {
    assetId: text("asset_id").primaryKey(),
    title: text("title").notNull(),
    filePath: text("file_path").notNull(),
    durationSec: real("duration_sec"),
    rightsHolder: text("rights_holder").notNull(),
    licenseSlug: text("license_slug").notNull(),
    commercialUseAllowed: integer("commercial_use_allowed"), // 1 | 0 | null
    reproductionAllowed: integer("reproduction_allowed").notNull().default(0), // 1 | 0
    territoryRestrictions: text("territory_restrictions"),
    sourceUrl: text("source_url"),
    provenanceNotes: text("provenance_notes"),
    verificationStatus: text("verification_status").notNull().default("needs_review"),
    publicationStatus: text("publication_status").notNull().default("draft"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("idx_audio_assets_license").on(table.licenseSlug),
    index("idx_audio_assets_verification").on(table.verificationStatus),
    index("idx_audio_assets_publication").on(table.publicationStatus),
    check(
      "chk_audio_commercial",
      sql`${table.commercialUseAllowed} IS NULL OR ${table.commercialUseAllowed} IN (0, 1)`
    ),
    check("chk_audio_repro", sql`${table.reproductionAllowed} IN (0, 1)`),
    check(
      "chk_audio_ver_status",
      sql`${table.verificationStatus} IN ('verified', 'editorial_reviewed', 'needs_review', 'restricted', 'rejected')`
    ),
    check(
      "chk_audio_pub_status",
      sql`${table.publicationStatus} IN ('draft', 'published', 'archived', 'unpublished')`
    ),
  ]
);

// ============================================================================
// ADMIN COMMAND CENTER — RBAC & GRANULAR PERMISSIONS (Migration 0003)
// ============================================================================
export const adminRoles = sqliteTable("admin_roles", {
  roleSlug: text("role_slug").primaryKey(),
  displayName: text("display_name").notNull(),
  description: text("description").notNull(),
  isSystem: integer("is_system").notNull().default(1),
  createdAt: text("created_at").notNull(),
});

export const adminPermissions = sqliteTable("admin_permissions", {
  permissionSlug: text("permission_slug").primaryKey(),
  module: text("module").notNull(),
  description: text("description").notNull(),
});

export const adminRolePermissions = sqliteTable(
  "admin_role_permissions",
  {
    roleSlug: text("role_slug")
      .notNull()
      .references(() => adminRoles.roleSlug, { onDelete: "cascade" }),
    permissionSlug: text("permission_slug")
      .notNull()
      .references(() => adminPermissions.permissionSlug, { onDelete: "cascade" }),
  },
  (table) => [primaryKey({ columns: [table.roleSlug, table.permissionSlug] })]
);

export const adminUserRoles = sqliteTable(
  "admin_user_roles",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    roleSlug: text("role_slug")
      .notNull()
      .references(() => adminRoles.roleSlug, { onDelete: "cascade" }),
    assignedBy: text("assigned_by"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("uq_admin_user_roles_pair").on(table.userId, table.roleSlug),
    index("idx_admin_user_roles_user").on(table.userId),
    index("idx_admin_user_roles_role").on(table.roleSlug),
  ]
);

// ============================================================================
// EXECUTIVE ANALYTICS DAILY ROLLUPS & PSEUDONYMOUS ACTIVITY (Migration 0004)
// ============================================================================
export const analyticsDailyRollups = sqliteTable(
  "analytics_daily_rollups",
  {
    dayUtc: text("day_utc").notNull(),
    metricKey: text("metric_key").notNull(),
    dimension: text("dimension").notNull().default(""),
    valueNum: real("value_num").notNull().default(0),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.dayUtc, table.metricKey, table.dimension] }),
    index("idx_adr_metric_day").on(table.metricKey, table.dayUtc),
  ]
);

export const analyticsDailyActivity = sqliteTable(
  "analytics_daily_activity",
  {
    dayUtc: text("day_utc").notNull(),
    actorKey: text("actor_key").notNull(),
    actorType: text("actor_type").notNull(), // user | guest | visitor
    isNewUser: integer("is_new_user").notNull().default(0),
    sessionsStarted: integer("sessions_started").notNull().default(0),
    sessionsCompleted: integer("sessions_completed").notNull().default(0),
    answersCount: integer("answers_count").notNull().default(0),
    correctCount: integer("correct_count").notNull().default(0),
    firstSeenAt: text("first_seen_at").notNull(),
    lastSeenAt: text("last_seen_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.dayUtc, table.actorKey] }),
    index("idx_ada_type_day").on(table.actorType, table.dayUtc),
    index("idx_ada_actor_day").on(table.actorKey, table.dayUtc),
  ]
);

// ============================================================================
// USER PREFERENCES — MY DAILY QUEST PR 8A FOUNDATION (Migration 0005)
// ============================================================================
export const userPreferences = sqliteTable(
  "user_preferences",
  {
    userId: text("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    preferredFormatsJson: text("preferred_formats_json").notNull().default("[]"),
    preferredEpochsJson: text("preferred_epochs_json").notNull().default("[]"),
    preferredCategoriesJson: text("preferred_categories_json").notNull().default("[]"),
    preferredTopicsJson: text("preferred_topics_json").notNull().default("[]"),
    dailyTaskVolume: integer("daily_task_volume").notNull().default(10),
    difficultyPreference: integer("difficulty_preference"),
    preferredLanguage: text("preferred_language").notNull().default("ru"),
    frequency: text("frequency").notNull().default("daily"),
    customDaysJson: text("custom_days_json").notNull().default("[]"),
    deliveryTimeUtc: text("delivery_time_utc"),
    timezone: text("timezone").notNull().default("UTC"),
    repeatMode: text("repeat_mode").notNull().default("no_repeats"),
    notificationChannelsJson: text("notification_channels_json").notNull().default("[]"),
    subscriptionStatus: text("subscription_status").notNull().default("not_configured"),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("idx_user_pref_status").on(table.subscriptionStatus),
    check(
      "chk_user_pref_frequency",
      sql`${table.frequency} IN ('daily', 'weekdays', 'weekends', '3x_week', 'weekly', 'custom')`
    ),
  ]
);

// ============================================================================
// MODERATION & HISTORICAL FACT CHECKING (Migration 0007 — PR 7)
// ============================================================================
export const contentReports = sqliteTable(
  "content_reports",
  {
    id: text("id").primaryKey(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    reason: text("reason").notNull(),
    message: text("message").notNull(),
    reporterUserId: text("reporter_user_id").references(() => users.id, { onDelete: "set null" }),
    status: text("status").notNull().default("open"),
    resolutionNote: text("resolution_note"),
    resolvedByUserId: text("resolved_by_user_id").references(() => users.id, { onDelete: "set null" }),
    resolvedAt: text("resolved_at"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("idx_content_reports_status_created").on(table.status, table.createdAt),
    index("idx_content_reports_entity").on(table.entityType, table.entityId),
  ]
);

export const moderationReviews = sqliteTable(
  "moderation_reviews",
  {
    id: text("id").primaryKey(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    reviewerUserId: text("reviewer_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    reviewerName: text("reviewer_name").notNull(),
    decision: text("decision").notNull(),
    comment: text("comment"),
    reviewDurationMs: integer("review_duration_ms"),
    errorsDetectedCount: integer("errors_detected_count").notNull().default(0),
    isPostPublication: integer("is_post_publication").notNull().default(0),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("idx_mod_reviews_entity").on(table.entityType, table.entityId, table.createdAt),
    index("idx_mod_reviews_reviewer").on(table.reviewerUserId, table.createdAt),
  ]
);

export const historicalSources = sqliteTable(
  "historical_sources",
  {
    id: text("id").primaryKey(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    sourceType: text("source_type").notNull().default("archive"),
    citation: text("citation").notNull(),
    url: text("url"),
    verificationStatus: text("verification_status").notNull().default("pending"),
    aiConfidenceNote: text("ai_confidence_note"),
    addedByUserId: text("added_by_user_id").references(() => users.id, { onDelete: "set null" }),
    verifiedByUserId: text("verified_by_user_id").references(() => users.id, { onDelete: "set null" }),
    verifiedByName: text("verified_by_name"),
    verifiedAt: text("verified_at"),
    notes: text("notes"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("idx_hist_sources_entity").on(table.entityType, table.entityId),
    index("idx_hist_sources_status").on(table.verificationStatus, table.updatedAt),
  ]
);

// ============================================================================
// PERSONAL GAME DIRECTOR, EXCLUSIONS & CAMPAIGN DRAFTS (Migration 0008 — PR 8B/8C)
// ============================================================================
export const dailyQuestPackages = sqliteTable(
  "daily_quest_packages",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    dayUtc: text("day_utc").notNull(),
    status: text("status").notNull().default("generated"),
    configSnapshotJson: text("config_snapshot_json").notNull().default("{}"),
    itemsJson: text("items_json").notNull().default("[]"),
    serverAnswerKeyJson: text("server_answer_key_json").notNull().default("{}"),
    answersJson: text("answers_json").notNull().default("{}"),
    totalTasks: integer("total_tasks").notNull().default(0),
    completedCount: integer("completed_count").notNull().default(0),
    correctCount: integer("correct_count").notNull().default(0),
    shortfallCount: integer("shortfall_count").notNull().default(0),
    shortfallReason: text("shortfall_reason"),
    createdAt: text("created_at").notNull(),
    openedAt: text("opened_at"),
    completedAt: text("completed_at"),
  },
  (table) => [
    uniqueIndex("uq_dq_pkg_user_day").on(table.userId, table.dayUtc),
    index("idx_dq_pkg_day_status").on(table.dayUtc, table.status),
    index("idx_dq_pkg_user_created").on(table.userId, table.createdAt),
  ]
);

export const dailyQuestDeliveryLogs = sqliteTable(
  "daily_quest_delivery_logs",
  {
    id: text("id").primaryKey(),
    packageId: text("package_id").references(() => dailyQuestPackages.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    channel: text("channel").notNull(),
    status: text("status").notNull(),
    detail: text("detail"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("idx_dq_delivery_user").on(table.userId, table.createdAt)]
);

export const dailyChallengeExclusions = sqliteTable(
  "daily_challenge_exclusions",
  {
    id: text("id").primaryKey(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    reason: text("reason").notNull(),
    excludedByUserId: text("excluded_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    isActive: integer("is_active").notNull().default(1),
    createdAt: text("created_at").notNull(),
  },
  (table) => [uniqueIndex("uq_dq_excl_entity").on(table.entityType, table.entityId)]
);

export const notificationDrafts = sqliteTable(
  "notification_drafts",
  {
    id: text("id").primaryKey(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    campaignType: text("campaign_type").notNull(),
    channel: text("channel").notNull().default("in_app"),
    targetSegment: text("target_segment"),
    targetFormat: text("target_format"),
    targetLanguage: text("target_language"),
    targetKnowledgeLevel: text("target_knowledge_level"),
    targetInterest: text("target_interest"),
    estimatedAudienceCount: integer("estimated_audience_count"),
    status: text("status").notNull().default("draft"),
    respectsConsent: integer("respects_consent").notNull().default(1),
    autoSendEnabled: integer("auto_send_enabled").notNull().default(0),
    createdByUserId: text("created_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [index("idx_notif_drafts_status").on(table.status, table.updatedAt)]
);

// ============================================================================
// SAVED REPORTS & SYSTEM HEALTH EVENTS (Migration 0009 — PR 9)
// ============================================================================
export const savedReportConfigs = sqliteTable(
  "saved_report_configs",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    reportType: text("report_type").notNull(),
    exportFormat: text("export_format").notNull().default("csv"),
    filtersJson: text("filters_json").notNull().default("{}"),
    createdByUserId: text("created_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [index("idx_saved_reports_type").on(table.reportType, table.updatedAt)]
);

export const systemHealthEvents = sqliteTable(
  "system_health_events",
  {
    id: text("id").primaryKey(),
    component: text("component").notNull(),
    severity: text("severity").notNull().default("info"),
    code: text("code").notNull(),
    summary: text("summary").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("idx_sys_health_comp_created").on(table.component, table.createdAt),
    index("idx_sys_health_severity").on(table.severity, table.createdAt),
  ]
);

// ============================================================================
// NORMALIZED DAILY QUEST ANSWERS (Migration 0011 — M5 Atomic Grading)
// ============================================================================
export const dailyQuestAnswers = sqliteTable(
  "daily_quest_answers",
  {
    id: text("id").primaryKey(),
    packageId: text("package_id")
      .notNull()
      .references(() => dailyQuestPackages.id, { onDelete: "cascade" }),
    taskId: text("task_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    riddleId: text("riddle_id").notNull(),
    personId: text("person_id"),
    selectedIndex: integer("selected_index").notNull(),
    serverIsCorrect: integer("server_is_correct", { mode: "boolean" }).notNull(),
    answeredAt: text("answered_at").notNull(),
  },
  (table) => [
    uniqueIndex("uq_dq_ans_pkg_task").on(table.packageId, table.taskId),
    index("idx_dq_ans_user_answered").on(table.userId, table.answeredAt),
    index("idx_dq_ans_riddle_user").on(table.riddleId, table.userId),
  ]
);

// ============================================================================
// UNIFIED XP, MONTHLY WHEEL FINALE & ENTITLEMENTS (Migration 0013)
// ============================================================================
export const appSettings = sqliteTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const monthlyWheelAttempts = sqliteTable(
  "monthly_wheel_attempts",
  {
    id: text("id").primaryKey(),
    ownerKey: text("owner_key").notNull(),
    userId: text("user_id").references(() => users.id, { onDelete: "cascade" }),
    guestToken: text("guest_token"),
    yearMonth: text("year_month").notNull(),
    sessionId: text("session_id"),
    status: text("status").notNull().default("started"), // started | completed | won | lost
    won: integer("won", { mode: "boolean" }).notNull().default(false),
    prizeGranted: integer("prize_granted", { mode: "boolean" }).notNull().default(false),
    bonusXp: integer("bonus_xp").notNull().default(0),
    startedAt: text("started_at").notNull(),
    completedAt: text("completed_at"),
  },
  (table) => [
    uniqueIndex("uq_monthly_wheel_owner_month").on(table.ownerKey, table.yearMonth),
    index("idx_monthly_wheel_user_month").on(table.userId, table.yearMonth),
    index("idx_monthly_wheel_session").on(table.sessionId),
  ]
);

export const userEntitlements = sqliteTable(
  "user_entitlements",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(), // pro_month
    source: text("source").notNull(), // monthly_wheel
    yearMonth: text("year_month").notNull(),
    status: text("status").notNull().default("granted"), // granted | redeemed | expired
    grantedAt: text("granted_at").notNull(),
    metadataJson: text("metadata_json").notNull().default("{}"),
  },
  (table) => [
    uniqueIndex("uq_user_entitlement_month").on(table.userId, table.kind, table.yearMonth),
    index("idx_user_entitlements_user").on(table.userId, table.status),
  ]
);
