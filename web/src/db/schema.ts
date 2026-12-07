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
