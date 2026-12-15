import { sqliteTable, text, integer, real, uniqueIndex, index } from "drizzle-orm/sqlite-core";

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
  ]
);

// ============================================================================
// LAYER 2: GAME & QUIZ LAYER
// ============================================================================
export const personGameMetadata = sqliteTable("person_game_metadata", {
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
});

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
    role: text("role").notNull().default("player"), // player | host | editor | admin
    preferredLocale: text("preferred_locale").notNull().default("ru"),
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
    completedAt: text("completed_at"),
  },
  (table) => [
    index("idx_game_sessions_user").on(table.userId),
    index("idx_game_sessions_guest").on(table.guestToken),
    index("idx_game_sessions_mode_score").on(table.mode, table.score),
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
    action: text("action").notNull(), // import_draft | publish | reject | archive | backup
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    summary: text("summary").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("idx_audit_created_at").on(table.createdAt)]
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
