import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import Ajv2020 from "ajv/dist/2020";
import addFormats from "ajv-formats";
import {
  db,
  getSqlite,
  REPO_ROOT,
  persons,
  personGameMetadata,
  riddles,
  quests,
  visualAssets,
  quizNightPacks,
  contentAuditLogs,
} from "../db";
import { parsePilotQuestsFromMarkdown } from "./quest-parser";

export interface ImportSummary {
  batchesProcessed: string[];
  personsImported: number;
  riddlesImported: number;
  questsImported: number;
  visualAssetsImported: number;
  quizNightPacksImported: number;
  publishedBatches: string[];
  draftBatches: string[];
  validationErrors: string[];
}

function loadJson<T>(relPath: string): T {
  const fullPath = path.join(REPO_ROOT, relPath);
  const raw = fs.readFileSync(fullPath, "utf-8");
  return JSON.parse(raw) as T;
}

function createValidator(schemaRelPath: string) {
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  addFormats(ajv);
  const schemaObj = loadJson<Record<string, unknown>>(schemaRelPath);
  return ajv.compile(schemaObj);
}

function discoverBatchIds(): string[] {
  const dataDir = path.join(REPO_ROOT, "data");
  if (!fs.existsSync(dataDir)) return [];
  return fs
    .readdirSync(dataDir)
    .filter((name) => /^batch_\d{2}\.json$/.test(name))
    .sort()
    .map((name) => name.replace(/\.json$/, ""));
}

function discoverQuizNightFiles(): string[] {
  const qDir = path.join(REPO_ROOT, "data", "quizzes");
  if (!fs.existsSync(qDir)) return [];
  return fs
    .readdirSync(qDir)
    .filter((name) => name.endsWith(".json") && name !== "quiz_night_klezmer.json")
    .sort()
    .map((name) => path.join("data", "quizzes", name));
}

interface RawPerson {
  id: string;
  full_name: string;
  alternative_names: string[];
  birth_year: string | number;
  death_year: string | number;
  birth_place: string;
  country_region: string;
  era: string;
  profession: string;
  primary_category: string;
  main_achievement: string;
  detailed_biography: string;
  jewish_origin_confirmation: string;
  confirmation_type: string;
  origin_source: string;
  achievement_source: string;
  additional_sources: string[];
  little_known_fact: string;
  quiz_riddle: string;
  quiz_answer: string;
  quiz_difficulty: number;
  verification_status: string;
  confidence_level: string;
}

interface RawQuizPack {
  person_id: string;
  person_name: string;
  lifespan: string;
  country_summary: string;
  era: string;
  primary_category: string;
  base_difficulty: number;
  riddles: Array<{
    riddle_id: string;
    angle: string;
    question: string;
    options: string[];
    correct_option_index: number;
    correct_answer: string;
    explanation: string;
    difficulty: number;
    game_modes: string[];
  }>;
  game_metadata: {
    supported_modes: string[];
    era_sort_year: number;
    geo_macro_region: string;
    card_rarity: string;
    card_tagline: string;
    detective_clues: string[];
    who_among_them_prompt: string;
  };
}

interface RawVisualAsset {
  asset_id: string;
  title: string;
  linked_quests: string[];
  linked_person_ids?: string[];
  visual_category: string;
  source_or_model: string;
  generation_prompt: string | null;
  license: string;
  author: string;
  source_url: string | null;
  is_ai_reconstruction: boolean;
  verification_status: string;
  file_path: string;
  original_path?: string | null;
  derived_versions?: Array<Record<string, unknown>>;
  dimensions: string;
  format: string;
  file_size_bytes?: number | null;
  sha256?: string | null;
  reuse_tags?: string[];
  readiness_status: string;
  notes?: string;
}

interface RawQuizNight {
  quiz_id: string;
  title: string;
  theme: string;
  description: string;
  mode: string;
  duration_minutes: number;
  rounds_count: number;
  [key: string]: unknown;
}

/**
 * Validates and imports all discovered batch_XX.json, batch_XX_quiz.json,
 * visual_assets.json, data/quizzes/*.json, and pilot_quests_20.md.
 *
 * Governance rule: NEVER auto-publish unreviewed content.
 * Only batches explicitly listed in `publishBatches` (or when `publishVerified: true`,
 * ONLY the baseline `batch_01` + ready visuals + pilot quests + quiz_night_01) are marked
 * `published` on initial insert. All newer batches (e.g. `batch_02`) enter strictly as `draft`
 * until manually approved by an editor/admin in `/admin`.
 */
export function importCoreDatasets(options?: {
  publishVerified?: boolean;
  publishBatches?: string[];
  actor?: string;
}): ImportSummary {
  const publishVerified = options?.publishVerified ?? false;
  const explicitBatchApproval = new Set(options?.publishBatches ?? []);
  const approvedBatchSet = new Set(
    options?.publishBatches ?? (publishVerified ? ["batch_01"] : [])
  );
  const actor = options?.actor ?? "system:importer";
  const now = new Date().toISOString();
  const validationErrors: string[] = [];

  const batchIds = discoverBatchIds();
  const validatePerson = createValidator("schema/person.schema.json");
  const validateQuizPack = createValidator("schema/quiz_pack.schema.json");
  const validateVisual = createValidator("schema/visual_asset.schema.json");
  const validateQuizNight = createValidator("schema/quiz.schema.json");

  const loadedBatches: Array<{
    batchId: string;
    persons: RawPerson[];
    quizPacks: RawQuizPack[];
  }> = [];

  // 1 & 2. Validate every discovered batch_XX.json + batch_XX_quiz.json
  for (const batchId of batchIds) {
    const rawPersons = loadJson<RawPerson[]>(`data/${batchId}.json`);
    rawPersons.forEach((p, idx) => {
      const id = p.id;
      if (!validatePerson(p)) {
        validationErrors.push(
          `${batchId}.json[${idx}] (${id ?? "unknown"}): ${JSON.stringify(validatePerson.errors)}`
        );
      }
    });

    const quizRel = `data/${batchId}_quiz.json`;
    let rawQuizPacks: RawQuizPack[] = [];
    if (fs.existsSync(path.join(REPO_ROOT, quizRel))) {
      rawQuizPacks = loadJson<RawQuizPack[]>(quizRel);
      rawQuizPacks.forEach((q, idx) => {
        const pid = q.person_id;
        if (!validateQuizPack(q)) {
          validationErrors.push(
            `${batchId}_quiz.json[${idx}] (${pid ?? "unknown"}): ${JSON.stringify(validateQuizPack.errors)}`
          );
        }
      });
    }

    loadedBatches.push({ batchId, persons: rawPersons, quizPacks: rawQuizPacks });
  }

  // 3. Validate Layer 3 (Visual Assets)
  const rawVisuals = loadJson<RawVisualAsset[]>("data/visual_assets.json");
  rawVisuals.forEach((v, idx) => {
    const aid = v.asset_id;
    if (!validateVisual(v)) {
      validationErrors.push(
        `visual_assets.json[${idx}] (${aid ?? "unknown"}): ${JSON.stringify(validateVisual.errors)}`
      );
    }
  });

  // 4. Validate Quiz Night Packs
  const quizFiles = discoverQuizNightFiles();
  const rawQuizNights: RawQuizNight[] = [];
  for (const rel of quizFiles) {
    const qn = loadJson<RawQuizNight>(rel);
    if (!validateQuizNight(qn)) {
      validationErrors.push(`${rel}: ${JSON.stringify(validateQuizNight.errors)}`);
    } else {
      rawQuizNights.push(qn);
    }
  }

  if (validationErrors.length > 0) {
    return {
      batchesProcessed: batchIds,
      personsImported: 0,
      riddlesImported: 0,
      questsImported: 0,
      visualAssetsImported: 0,
      quizNightPacksImported: 0,
      publishedBatches: [],
      draftBatches: [],
      validationErrors,
    };
  }

  const parsedQuests = parsePilotQuestsFromMarkdown();
  const sqlite = getSqlite();
  let personsCount = 0;
  let riddlesCount = 0;
  const publishedBatches: string[] = [];
  const draftBatches: string[] = [];

  const tx = sqlite.transaction(() => {
    for (const batch of loadedBatches) {
      const batchApproved = approvedBatchSet.has(batch.batchId);
      if (batchApproved) publishedBatches.push(batch.batchId);
      else draftBatches.push(batch.batchId);

      const explicitlyApproved = explicitBatchApproval.has(batch.batchId);
      const verifiedPersonIdsInBatch = new Set(
        batch.persons
          .filter((p) => p.verification_status === "Подтверждено")
          .map((p) => p.id)
      );

      for (const p of batch.persons) {
        personsCount += 1;
        const canPublish =
          batchApproved && p.verification_status === "Подтверждено";
        const initialStatus = canPublish ? "published" : "draft";

        db.insert(persons)
          .values({
            id: p.id,
            fullName: p.full_name,
            alternativeNamesJson: JSON.stringify(p.alternative_names),
            birthYear: String(p.birth_year),
            deathYear: String(p.death_year),
            birthPlace: p.birth_place,
            countryRegion: p.country_region,
            era: p.era,
            profession: p.profession,
            primaryCategory: p.primary_category,
            mainAchievement: p.main_achievement,
            detailedBiography: p.detailed_biography,
            jewishOriginConfirmation: p.jewish_origin_confirmation,
            confirmationType: p.confirmation_type,
            originSource: p.origin_source,
            achievementSource: p.achievement_source,
            additionalSourcesJson: JSON.stringify(p.additional_sources),
            littleKnownFact: p.little_known_fact,
            quizRiddle: p.quiz_riddle,
            quizAnswer: p.quiz_answer,
            quizDifficulty: p.quiz_difficulty,
            verificationStatus: p.verification_status,
            confidenceLevel: p.confidence_level,
            publicationStatus: initialStatus,
            batchId: batch.batchId,
            reviewedBy: canPublish ? actor : null,
            publishedAt: canPublish ? now : null,
            updatedAt: now,
          })
          .onConflictDoUpdate({
            target: persons.id,
            // Preserves existing publicationStatus unless batch is explicitly approved & verified
            set: {
              fullName: p.full_name,
              alternativeNamesJson: JSON.stringify(p.alternative_names),
              birthYear: String(p.birth_year),
              deathYear: String(p.death_year),
              birthPlace: p.birth_place,
              countryRegion: p.country_region,
              era: p.era,
              profession: p.profession,
              primaryCategory: p.primary_category,
              mainAchievement: p.main_achievement,
              detailedBiography: p.detailed_biography,
              jewishOriginConfirmation: p.jewish_origin_confirmation,
              confirmationType: p.confirmation_type,
              originSource: p.origin_source,
              achievementSource: p.achievement_source,
              additionalSourcesJson: JSON.stringify(p.additional_sources),
              littleKnownFact: p.little_known_fact,
              quizRiddle: p.quiz_riddle,
              quizAnswer: p.quiz_answer,
              quizDifficulty: p.quiz_difficulty,
              verificationStatus: p.verification_status,
              confidenceLevel: p.confidence_level,
              batchId: batch.batchId,
              ...(explicitlyApproved && canPublish
                ? {
                    publicationStatus: "published",
                    reviewedBy: actor,
                    publishedAt: now,
                  }
                : {}),
              updatedAt: now,
            },
          })
          .run();
      }

      for (const q of batch.quizPacks) {
        db.insert(personGameMetadata)
          .values({
            personId: q.person_id,
            lifespan: q.lifespan,
            countrySummary: q.country_summary,
            baseDifficulty: q.base_difficulty,
            supportedModesJson: JSON.stringify(q.game_metadata.supported_modes),
            eraSortYear: q.game_metadata.era_sort_year,
            geoMacroRegion: q.game_metadata.geo_macro_region,
            cardRarity: q.game_metadata.card_rarity,
            cardTagline: q.game_metadata.card_tagline,
            detectiveCluesJson: JSON.stringify(q.game_metadata.detective_clues),
            whoAmongThemPrompt: q.game_metadata.who_among_them_prompt,
          })
          .onConflictDoUpdate({
            target: personGameMetadata.personId,
            set: {
              lifespan: q.lifespan,
              countrySummary: q.country_summary,
              baseDifficulty: q.base_difficulty,
              supportedModesJson: JSON.stringify(q.game_metadata.supported_modes),
              eraSortYear: q.game_metadata.era_sort_year,
              geoMacroRegion: q.game_metadata.geo_macro_region,
              cardRarity: q.game_metadata.card_rarity,
              cardTagline: q.game_metadata.card_tagline,
              detectiveCluesJson: JSON.stringify(q.game_metadata.detective_clues),
              whoAmongThemPrompt: q.game_metadata.who_among_them_prompt,
            },
          })
          .run();

        const canPublishRiddles =
          batchApproved && verifiedPersonIdsInBatch.has(q.person_id);
        const initialRiddleStatus = canPublishRiddles ? "published" : "draft";
        for (const r of q.riddles) {
          riddlesCount += 1;
          db.insert(riddles)
            .values({
              riddleId: r.riddle_id,
              personId: q.person_id,
              angle: r.angle,
              question: r.question,
              optionsJson: JSON.stringify(r.options),
              correctOptionIndex: r.correct_option_index,
              correctAnswer: r.correct_answer,
              explanation: r.explanation,
              difficulty: r.difficulty,
              gameModesJson: JSON.stringify(r.game_modes),
              publicationStatus: initialRiddleStatus,
            })
            .onConflictDoUpdate({
              target: riddles.riddleId,
              set: {
                angle: r.angle,
                question: r.question,
                optionsJson: JSON.stringify(r.options),
                correctOptionIndex: r.correct_option_index,
                correctAnswer: r.correct_answer,
                explanation: r.explanation,
                difficulty: r.difficulty,
                gameModesJson: JSON.stringify(r.game_modes),
                ...(explicitlyApproved && canPublishRiddles
                  ? { publicationStatus: "published" }
                  : {}),
              },
            })
            .run();
        }
      }
    }

    for (const v of rawVisuals) {
      const canPublish =
        publishVerified &&
        v.readiness_status === "ready" &&
        (v.verification_status === "verified_archival" ||
          v.verification_status === "verified_ai_reconstruction");
      const initialVisStatus = canPublish ? "published" : "draft";

      db.insert(visualAssets)
        .values({
          assetId: v.asset_id,
          title: v.title,
          linkedQuestsJson: JSON.stringify(v.linked_quests),
          linkedPersonIdsJson: JSON.stringify(v.linked_person_ids ?? []),
          visualCategory: v.visual_category,
          sourceOrModel: v.source_or_model,
          generationPrompt: v.generation_prompt,
          license: v.license,
          author: v.author,
          sourceUrl: v.source_url,
          isAiReconstruction: v.is_ai_reconstruction,
          verificationStatus: v.verification_status,
          filePath: v.file_path,
          originalPath: v.original_path ?? null,
          derivedVersionsJson: JSON.stringify(v.derived_versions ?? []),
          dimensions: v.dimensions,
          format: v.format,
          fileSizeBytes: v.file_size_bytes ?? null,
          sha256: v.sha256 ?? null,
          reuseTagsJson: JSON.stringify(v.reuse_tags ?? []),
          readinessStatus: v.readiness_status,
          notes: v.notes ?? null,
          publicationStatus: initialVisStatus,
        })
        .onConflictDoUpdate({
          target: visualAssets.assetId,
          set: {
            title: v.title,
            linkedQuestsJson: JSON.stringify(v.linked_quests),
            linkedPersonIdsJson: JSON.stringify(v.linked_person_ids ?? []),
            visualCategory: v.visual_category,
            sourceOrModel: v.source_or_model,
            generationPrompt: v.generation_prompt,
            license: v.license,
            author: v.author,
            sourceUrl: v.source_url,
            isAiReconstruction: v.is_ai_reconstruction,
            verificationStatus: v.verification_status,
            filePath: v.file_path,
            originalPath: v.original_path ?? null,
            derivedVersionsJson: JSON.stringify(v.derived_versions ?? []),
            dimensions: v.dimensions,
            format: v.format,
            fileSizeBytes: v.file_size_bytes ?? null,
            sha256: v.sha256 ?? null,
            reuseTagsJson: JSON.stringify(v.reuse_tags ?? []),
            readinessStatus: v.readiness_status,
            notes: v.notes ?? null,
            ...(canPublish ? { publicationStatus: "published" } : {}),
          },
        })
        .run();
    }

    const qnInitialStatus = publishVerified ? "published" : "draft";
    for (const q of parsedQuests) {
      db.insert(quests)
        .values({
          questId: q.questId,
          questNumber: q.questNumber,
          title: q.title,
          personId: q.personId,
          intro: q.intro,
          situation: q.situation,
          riddle: q.riddle,
          hintsJson: JSON.stringify(q.hints),
          optionsJson: JSON.stringify(q.options),
          correctOptionIndex: q.correctOptionIndex,
          correctAnswer: q.correctAnswer,
          explanation: q.explanation,
          littleKnownFact: q.littleKnownFact,
          originConfirmation: q.originConfirmation,
          difficulty: q.difficulty,
          publicationStatus: qnInitialStatus,
        })
        .onConflictDoUpdate({
          target: quests.questId,
          set: {
            title: q.title,
            personId: q.personId,
            intro: q.intro,
            situation: q.situation,
            riddle: q.riddle,
            hintsJson: JSON.stringify(q.hints),
            optionsJson: JSON.stringify(q.options),
            correctOptionIndex: q.correctOptionIndex,
            correctAnswer: q.correctAnswer,
            explanation: q.explanation,
            littleKnownFact: q.littleKnownFact,
            originConfirmation: q.originConfirmation,
            difficulty: q.difficulty,
          },
        })
        .run();
    }

    const VERIFIED_QUIZ_NIGHT_IDS = new Set([
      "QUIZ_NIGHT_01",
      "QUIZ_NIGHT_02",
      "QUIZ_NIGHT_KLEZMER",
      "QUIZ_NIGHT_CUISINE",
    ]);
    for (const rawQuizNight of rawQuizNights) {
      const canPublishPack =
        publishVerified && VERIFIED_QUIZ_NIGHT_IDS.has(rawQuizNight.quiz_id);
      db.insert(quizNightPacks)
        .values({
          quizId: rawQuizNight.quiz_id,
          title: rawQuizNight.title,
          theme: rawQuizNight.theme,
          description: rawQuizNight.description,
          mode: rawQuizNight.mode,
          durationMinutes: rawQuizNight.duration_minutes,
          roundsCount: rawQuizNight.rounds_count,
          payloadJson: JSON.stringify(rawQuizNight),
          publicationStatus: canPublishPack ? "published" : "draft",
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: quizNightPacks.quizId,
          set: {
            title: rawQuizNight.title,
            theme: rawQuizNight.theme,
            description: rawQuizNight.description,
            mode: rawQuizNight.mode,
            durationMinutes: rawQuizNight.duration_minutes,
            roundsCount: rawQuizNight.rounds_count,
            payloadJson: JSON.stringify(rawQuizNight),
            ...(canPublishPack ? { publicationStatus: "published" } : {}),
            updatedAt: now,
          },
        })
        .run();
    }

    db.insert(contentAuditLogs)
      .values({
        id: crypto.randomUUID(),
        actor,
        action: publishedBatches.length > 0 ? "publish" : "import_draft",
        entityType: "batch",
        entityId: batchIds.join(","),
        summary: `Validated & synced [${batchIds.join(", ")}]: ${personsCount} persons, ${riddlesCount} riddles, ${parsedQuests.length} quizzes, ${rawVisuals.length} visuals, ${rawQuizNights.length} quiz packs. Draft batches awaiting review: [${draftBatches.join(", ") || "none"}].`,
        createdAt: now,
      })
      .run();
  });

  tx();

  return {
    batchesProcessed: batchIds,
    personsImported: personsCount,
    riddlesImported: riddlesCount,
    questsImported: parsedQuests.length,
    visualAssetsImported: rawVisuals.length,
    quizNightPacksImported: rawQuizNights.length,
    publishedBatches,
    draftBatches,
    validationErrors: [],
  };
}
