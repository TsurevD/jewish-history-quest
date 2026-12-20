import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "jhq-p1-"));
process.env.JHQ_DB_PATH = path.join(tmpDir, "jhq.db");
process.env.JHQ_FORCE_SQLITE = "1";
process.env.JHQ_ADMIN_PASSWORD = "TestStrongAdminPass!2026";

async function loadModules() {
  const dbMod = await import("../src/db");
  const prefs = await import("../src/lib/daily-quest-prefs-service");
  const pgd = await import("../src/lib/personal-game-director");
  const imp = await import("../src/lib/d1-safe-import");
  const rl = await import("../src/lib/rate-limit");
  const rbac = await import("../src/lib/admin-rbac");
  const cw = await import("../src/lib/crossword-studio-service");
  return { ...dbMod, ...prefs, ...pgd, ...imp, ...rl, ...rbac, ...cw };
}

test("H2: 3,000+ eligible rows with SQL filtering, deterministic reach past row 2,500, exclusions, repeats, concurrency & answer secrecy", async () => {
  const {
    db,
    getSqlite,
    users,
    persons,
    riddles,
    gameSessions,
    gameAnswers,
    dailyQuestPackages,
    saveUserDailyQuestPreferences,
    transitionDailyQuestSubscription,
    getOrCreateDailyPackage,
    addDailyChallengeExclusion,
  } = await loadModules();

  const ts = new Date().toISOString();
  await db
    .insert(users)
    .values({
      id: "h2-user",
      email: "h2@jhq.test",
      username: "h2user",
      displayName: "H2 Tester",
      passwordHash: "h",
      role: "player",
      status: "active",
      createdAt: ts,
      updatedAt: ts,
    })
    .run();

  // Fast bulk seed of 3,100 eligible persons+riddles using raw SQLite transaction (isolated tmp DB!)
  const raw = getSqlite();
  const insP = raw.prepare(`
    INSERT INTO persons (
      id, full_name, alternative_names_json, birth_year, death_year, birth_place,
      country_region, era, profession, primary_category, main_achievement,
      detailed_biography, jewish_origin_confirmation, confirmation_type,
      origin_source, achievement_source, additional_sources_json, little_known_fact,
      quiz_riddle, quiz_answer, quiz_difficulty, verification_status, confidence_level,
      publication_status, batch_id, updated_at
    ) VALUES (?, ?, '[]', '1900', '1970', 'City', 'Region', ?, 'Scholar', ?, 'Work', 'Bio', 'Arch', 'doc', 'Src1', 'Src2', '[]', 'Fact', 'Q', 'A', ?, 'Подтверждено', 'high', 'published', 'batch_01', ?)
  `);
  const insR = raw.prepare(`
    INSERT INTO riddles (
      riddle_id, person_id, angle, question, options_json, correct_option_index,
      correct_answer, explanation, difficulty, game_modes_json, publication_status
    ) VALUES (?, ?, 'bio', ?, '["OptA","OptB","OptC","OptD"]', 2, 'SECRET_C', 'SECRET_EXPL', ?, '["quiz"]', 'published')
  `);

  raw.exec("BEGIN");
  for (let i = 1; i <= 3100; i++) {
    const pid = `JCWC-${String(i).padStart(4, "0")}`;
    const rid = `${pid}-Q1`;
    const era = i > 2600 ? "XXI век" : i % 2 === 0 ? "XX век" : "XIX век";
    const cat = i > 2600 ? "Медицина" : "Наука";
    const diff = i > 2600 ? 4 : (i % 3) + 1;
    insP.run(pid, `Scholar ${i}`, era, cat, diff, ts);
    insR.run(rid, pid, `Question #${i} verified?`, diff);
  }
  raw.exec("COMMIT");

  // Also seed 1 excluded and 1 completed item inside the XXI век / Медицина tail (> row 2,600!)
  await addDailyChallengeExclusion({
    entityType: "riddle",
    entityId: "JCWC-2601-Q1",
    reason: "Excluded tail item",
    actorUserId: "h2-user",
  });
  await db
    .insert(gameSessions)
    .values({
      id: "h2-sess-1",
      userId: "h2-user",
      mode: "classic",
      configJson: "{}",
      questionPayloadJson: "[]",
      totalQuestions: 1,
      status: "completed",
      startedAt: ts,
    })
    .run();
  await db
    .insert(gameAnswers)
    .values({
      id: "h2-ans-1",
      sessionId: "h2-sess-1",
      questionIndex: 0,
      questionId: "JCWC-2602-Q1",
      personId: "JCWC-2602",
      submittedPayloadJson: JSON.stringify({ selectedOptionIndex: 2 }),
      isCorrect: true,
      pointsAwarded: 100,
      answeredAt: ts,
    })
    .run();

  // Filter specifically for tail epoch/category (> row 2,600!) — old LIMIT 2500 missed ALL of these!
  await saveUserDailyQuestPreferences("h2-user", {
    preferredFormats: ["quiz"],
    preferredEpochs: ["XXI век"],
    preferredCategories: ["Медицина"],
    difficultyPreference: 4,
    dailyTaskVolume: 10,
    repeatMode: "no_repeats",
  });
  await transitionDailyQuestSubscription("h2-user", "activate");

  // Concurrent package generation -> must yield exactly 1 DB row (idempotent!)
  const [pA, pB] = await Promise.all([
    getOrCreateDailyPackage("h2-user", { dayUtc: "2026-12-20" }),
    getOrCreateDailyPackage("h2-user", { dayUtc: "2026-12-20" }),
  ]);
  assert.ok(pA && pB);
  assert.equal(pA.id, pB.id);
  assert.equal(pA.totalTasks, 10);
  assert.equal(pA.shortfallCount, 0);

  const ids = pA.items.map((x) => x.riddleId);
  assert.equal(new Set(ids).size, 10);
  assert.equal(ids.includes("JCWC-2601-Q1"), false); // excluded
  assert.equal(ids.includes("JCWC-2602-Q1"), false); // already completed
  assert.ok(pA.items.every((x) => x.era === "XXI век" && x.category === "Медицина"));

  const serialized = JSON.stringify(pA);
  assert.equal(serialized.includes("SECRET_C"), false);
  assert.equal(serialized.includes("SECRET_EXPL"), false);

  const rows = await db.select().from(dailyQuestPackages).all();
  assert.equal(rows.length, 1);
  const meta = JSON.parse(rows[0].configSnapshotJson).selectionMeta;
  assert.equal(meta.totalEligible, 498); // 500 tail items minus 1 excluded minus 1 completed
  assert.ok(meta.scannedRows <= 80, `Expected <= 80 rows scanned, got ${meta.scannedRows}`);

  // Broad pool without epoch filter confirms deterministic cursor scans far fewer than 2,500 rows
  await saveUserDailyQuestPreferences("h2-user", {
    preferredEpochs: [],
    preferredCategories: [],
    difficultyPreference: null,
  });
  const pBroad = await getOrCreateDailyPackage("h2-user", { dayUtc: "2026-12-21" });
  assert.ok(pBroad);
  assert.equal(pBroad.totalTasks, 10);
  const broadRow = (await db.select().from(dailyQuestPackages).all()).find(
    (r) => r.dayUtc === "2026-12-21"
  )!;
  const broadMeta = JSON.parse(broadRow.configSnapshotJson).selectionMeta;
  assert.equal(broadMeta.totalEligible, 3098);
  assert.ok(broadMeta.scannedRows <= 80);

  void persons;
  void riddles;
});

test("H3: Workers-compatible import route removes node:fs/better-sqlite3 & validator enforces chunk/pollution/draft rules", async () => {
  const { validateImportChunk, MAX_IMPORT_CHUNK_ROWS } = await loadModules();

  const routeSource = fs.readFileSync(
    path.join(process.cwd(), "src", "app", "api", "admin", "import", "route.ts"),
    "utf8"
  );
  const libSource = fs.readFileSync(
    path.join(process.cwd(), "src", "lib", "d1-safe-import.ts"),
    "utf8"
  );
  const stripComments = (s: string) =>
    s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const routeCode = stripComments(routeSource);
  const libCode = stripComments(libSource);
  const importForbiddenRe = /(?:from|require\(|import\()\s*["'](?:node:fs|better-sqlite3|@\/lib\/importer|.*\/importer)/;
  assert.equal(importForbiddenRe.test(routeCode), false);
  assert.equal(importForbiddenRe.test(libCode), false);

  // Rejects prototype pollution
  const polluted = JSON.parse(
    '{"mode":"dry_run","entityType":"persons","rows":[{"__proto__":{"admin":true}}]}'
  );
  assert.equal(validateImportChunk(polluted).ok, false);

  // Rejects oversized chunk (>50 rows)
  const tooMany = Array.from({ length: MAX_IMPORT_CHUNK_ROWS + 1 }, () => ({}));
  assert.equal(
    validateImportChunk({ mode: "dry_run", entityType: "persons", rows: tooMany }).ok,
    false
  );

  // Valid dry-run forces publicationStatus = 'draft'
  const ok = validateImportChunk({
    mode: "dry_run",
    entityType: "riddles",
    rows: [
      {
        riddleId: "JCWC-0001-Q1",
        personId: "JCWC-0001",
        angle: "bio",
        question: "Valid sample riddle question?",
        options: ["A", "B", "C"],
        correctOptionIndex: 1,
        correctAnswer: "B",
        explanation: "Verified explanation text.",
        difficulty: 2,
        gameModes: ["quiz"],
      },
    ],
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.forcedPublicationStatus, "draft");
});

test("H4: layered rate limiter enforces window limits, hashes cf-connecting-ip, ignores spoofed XFF", async () => {
  const { checkRateLimit, deriveRateLimitSubject, _resetRateLimiterForTests } =
    await loadModules();
  _resetRateLimiterForTests();

  const reqA = new Request("https://jewishquiz.gtags.link/api/auth/login", {
    headers: { "cf-connecting-ip": "203.0.113.10", "x-forwarded-for": "1.2.3.4" },
  });
  const reqB = new Request("https://jewishquiz.gtags.link/api/auth/login", {
    headers: { "cf-connecting-ip": "203.0.113.10", "x-forwarded-for": "9.9.9.9" },
  });
  const subA = deriveRateLimitSubject(reqA);
  const subB = deriveRateLimitSubject(reqB);
  assert.equal(subA, subB); // Ignores spoofed XFF!
  assert.equal(subA.includes("203.0.113.10"), false); // No raw IP stored!

  const policy = { name: "test_rl", limit: 2, windowMs: 1000 };
  const t0 = 1_000_000;
  assert.equal(checkRateLimit(policy, subA, t0).allowed, true);
  assert.equal(checkRateLimit(policy, subA, t0 + 10).allowed, true);
  const blocked = checkRateLimit(policy, subA, t0 + 20);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.retryAfterSec, 1);
  // Resets after window
  assert.equal(checkRateLimit(policy, subA, t0 + 1001).allowed, true);
});

test("H5: CSRF guard validates same-origin/cross-origin/null/invalid & all 8 legacy routes wire verifySameOriginRequest", async () => {
  const { verifySameOriginRequest } = await loadModules();

  const same = new Request("https://jewishquiz.gtags.link/api/wheel", {
    method: "POST",
    headers: { origin: "https://jewishquiz.gtags.link", host: "jewishquiz.gtags.link" },
  });
  assert.equal(verifySameOriginRequest(same).ok, true);

  const cross = new Request("https://jewishquiz.gtags.link/api/wheel", {
    method: "POST",
    headers: { origin: "https://evil.example", host: "jewishquiz.gtags.link" },
  });
  assert.equal(verifySameOriginRequest(cross).ok, false);

  const nullOrig = new Request("https://jewishquiz.gtags.link/api/wheel", {
    method: "POST",
    headers: { origin: "null", host: "jewishquiz.gtags.link" },
  });
  assert.equal(verifySameOriginRequest(nullOrig).ok, false);

  const badOrig = new Request("https://jewishquiz.gtags.link/api/wheel", {
    method: "POST",
    headers: { origin: "not-a-url", host: "jewishquiz.gtags.link" },
  });
  assert.equal(verifySameOriginRequest(badOrig).ok, false);

  const secCross = new Request("https://jewishquiz.gtags.link/api/wheel", {
    method: "POST",
    headers: { "sec-fetch-site": "cross-site" },
  });
  assert.equal(verifySameOriginRequest(secCross).ok, false);

  // Confirm all 8 legacy mutating routes call verifySameOriginRequest
  const legacyRoutes = [
    "src/app/api/game/sessions/route.ts",
    "src/app/api/game/sessions/[id]/answer/route.ts",
    "src/app/api/quiz-night/rooms/route.ts",
    "src/app/api/quiz-night/rooms/[code]/route.ts",
    "src/app/api/quiz-night/rooms/[code]/join/route.ts",
    "src/app/api/quiz-night/rooms/[code]/submit/route.ts",
    "src/app/api/wheel/route.ts",
    "src/app/api/wheel/[id]/route.ts",
  ];
  for (const rel of legacyRoutes) {
    const src = fs.readFileSync(path.join(process.cwd(), rel), "utf8");
    assert.ok(src.includes("verifySameOriginRequest"), `Missing CSRF guard in ${rel}`);
  }
});

test("M3: backup route explicitly reports executed=false without false checkpoint claims", () => {
  const src = fs.readFileSync(
    path.join(process.cwd(), "src", "app", "api", "admin", "backup", "route.ts"),
    "utf8"
  );
  const code = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  assert.ok(code.includes("executed: false"));
  assert.ok(code.includes("verifiedBackupCreated: false"));
  assert.equal(code.includes("Recorded D1 Time Travel checkpoint"), false);
  assert.ok(code.includes("requireAdminPermission"));
});

test("M4: Crossword Studio blocks placeholder citations, self-approval, self-verification, and unverified publish", async () => {
  const {
    isValidHistoricalCitation,
    saveCrosswordDraft,
    reviewCrosswordCandidate,
    runCrosswordStudioChecks,
  } = await loadModules();

  assert.equal(isValidHistoricalCitation({ id: "SRC-1", citation: "test" }), false);
  assert.equal(isValidHistoricalCitation({ id: "SRC-1", citation: "abcde" }), false);
  assert.equal(isValidHistoricalCitation({ id: "SRC-1", citation: "aaaaaaaaaaaaaaa" }), false);
  assert.equal(isValidHistoricalCitation({ id: "SRC-1", citation: "source 12345" }), false);
  assert.equal(
    isValidHistoricalCitation({
      id: "SRC-1",
      citation: "Jewish Encyclopedia (1906), Vol. VIII, p. 412",
    }),
    true
  );

  const words = [
    {
      id: "H1",
      number: 1,
      dir: "H" as const,
      row: 4,
      col: 2,
      answer: "МЕНОРА",
      clue: "Семисвечник, один из древнейших символов традиции.",
      fact: "Стояла в Иерусалимском Храме.",
    },
    {
      id: "V2",
      number: 2,
      dir: "V" as const,
      row: 2,
      col: 4,
      answer: "СИНАЙ",
      clue: "Гора в пустыне, место получения Скрижалей.",
      fact: "Событие связано с праздником Шавуот.",
    },
  ];

  // Placeholder citation fails blocking historical check
  const badCheck = runCrosswordStudioChecks({
    title: "Placeholder test",
    language: "ru",
    difficulty: 2,
    rows: 11,
    cols: 11,
    words,
    sources: [{ id: "SRC-1", citation: "placeholder" }],
    aiConfidence: 0.99,
  });
  assert.equal(badCheck.blockingPassed, false);

  const draft = await saveCrosswordDraft(
    {
      gameId: "JHQ-CW-M4",
      title: "Governance Test",
      language: "ru",
      difficulty: 2,
      rows: 11,
      cols: 11,
      words,
      sources: [
        {
          id: "TERM-MENORAH",
          citation: "JHQ curated cultural term registry (Exodus 25:31)",
        },
      ],
    },
    "author_editor",
    "u-author"
  );

  // Author CANNOT self-approve
  await assert.rejects(
    () => reviewCrosswordCandidate(draft.candidateId, "approve", "author_editor", "looks good", "u-author"),
    /SELF_APPROVAL_FORBIDDEN/
  );

  // Author CANNOT self-verify history
  await assert.rejects(
    () =>
      reviewCrosswordCandidate(
        draft.candidateId,
        "verify_history",
        "author_editor",
        "self verify",
        "u-author"
      ),
    /SELF_VERIFICATION_FORBIDDEN/
  );

  // Separate reviewer approves technically, but publish MUST still fail before fact_checker sign-off!
  await reviewCrosswordCandidate(
    draft.candidateId,
    "approve",
    "other_editor",
    "Grid verified",
    "u-reviewer"
  );
  await assert.rejects(
    () =>
      reviewCrosswordCandidate(
        draft.candidateId,
        "publish",
        "content_admin_1",
        "publish now",
        "u-publisher"
      ),
    /HUMAN_VERIFICATION_REQUIRED/
  );

  // Independent fact_checker verifies historical sources -> publish now succeeds!
  const ver = await reviewCrosswordCandidate(
    draft.candidateId,
    "verify_history",
    "fact_checker_1",
    "Checked primary archival citation",
    "u-factchecker"
  );
  assert.equal((ver as { historicalVerificationStatus: string }).historicalVerificationStatus, "verified_by_human");

  const pub = await reviewCrosswordCandidate(
    draft.candidateId,
    "publish",
    "content_admin_1",
    "Approved for release",
    "u-publisher"
  );
  assert.ok(pub);
});
