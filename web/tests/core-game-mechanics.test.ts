import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "jhq-core-mech-"));
process.env.JHQ_DB_PATH = path.join(tmpDir, "jhq.db");
process.env.JHQ_FORCE_SQLITE = "1";

async function loadModules() {
  const dbMod = await import("../src/db");
  const ranks = await import("../src/lib/wisdom-ranks");
  const xp = await import("../src/lib/unified-xp");
  const leaderboard = await import("../src/lib/leaderboard");
  const grader = await import("../src/lib/rubric-grader");
  const formats = await import("../src/lib/daily-quiz-formats");
  const monthly = await import("../src/lib/monthly-wheel");
  const engine = await import("../src/lib/game-engine");
  const importer = await import("../src/lib/importer");
  return { ...dbMod, ...ranks, ...xp, ...leaderboard, ...grader, ...formats, ...monthly, ...engine, ...importer };
}

test("10-tier Wisdom Crown ladder maps XP to the designed titles", async () => {
  const { computeWisdomRank, WISDOM_RANK_LADDER } = await loadModules();
  assert.equal(WISDOM_RANK_LADDER.length, 10);
  assert.equal(computeWisdomRank(0).title, "Ученик (תלמיד)");
  assert.equal(computeWisdomRank(200).title, "Ищущий знания (דורש)");
  assert.equal(computeWisdomRank(500).title, "Просвещённый (משכיל)");
  assert.equal(computeWisdomRank(1000).title, "Проницательный (נבון)");
  assert.equal(computeWisdomRank(1800).title, "Исследователь (חוקר)");
  assert.equal(computeWisdomRank(3000).title, "Знаток (בקי)");
  assert.equal(computeWisdomRank(4800).title, "Учёный (מלומד)");
  assert.equal(computeWisdomRank(7500).title, "Мудрец (חכם)");
  assert.equal(computeWisdomRank(11000).title, "Выдающийся мудрец (חכם מופלג)");
  const genius = computeWisdomRank(16000);
  assert.equal(genius.level, 10);
  assert.equal(genius.title, "Гений (גאון)");
  assert.equal(genius.nextTierXp, null);
  assert.ok(computeWisdomRank(199).level === 1);
  assert.ok(computeWisdomRank(250).progressPct > 0);
});

test("unified XP includes rubric answers and monthly leaderboard is period-scoped", async () => {
  const {
    db,
    users,
    rubricAttempts,
    computeUnifiedXpForOwner,
    getLeaderboard,
    RUBRIC_CORRECT_XP,
  } = await loadModules();

  const ts = new Date().toISOString();
  await db
    .insert(users)
    .values({
      id: "xp-user-1",
      email: "xp1@jhq.test",
      username: "xp1",
      displayName: "XP One",
      passwordHash: "hash",
      role: "player",
      status: "active",
      createdAt: ts,
      updatedAt: ts,
    })
    .run();

  await db
    .insert(rubricAttempts)
    .values([
      {
        id: "ra-1",
        ownerKey: "user:xp-user-1",
        userId: "xp-user-1",
        rubricSlug: "parasha",
        questionId: "par-1-1",
        isCorrect: true,
        answeredAt: ts,
      },
      {
        id: "ra-2",
        ownerKey: "user:xp-user-1",
        userId: "xp-user-1",
        rubricSlug: "photo-quiz",
        questionId: "ph-1",
        isCorrect: true,
        answeredAt: ts,
      },
      {
        id: "ra-old",
        ownerKey: "user:xp-user-1",
        userId: "xp-user-1",
        rubricSlug: "klezmer",
        questionId: "gm-1",
        isCorrect: true,
        answeredAt: "2020-01-15T00:00:00.000Z",
      },
    ])
    .run();

  const allTime = await computeUnifiedXpForOwner({ userId: "xp-user-1", period: "all" });
  assert.equal(allTime.rubricXp, 3 * RUBRIC_CORRECT_XP);
  assert.ok(allTime.totalXp >= 300);
  assert.equal(allTime.rank.level >= 1, true);

  const month = await computeUnifiedXpForOwner({
    userId: "xp-user-1",
    period: "month",
    yearMonth: ts.slice(0, 7),
  });
  assert.equal(month.rubricXp, 2 * RUBRIC_CORRECT_XP);

  const boardAll = await getLeaderboard("all", "all");
  const boardMonth = await getLeaderboard("all", "month");
  const meAll = boardAll.find((e) => e.userId === "xp-user-1");
  const meMonth = boardMonth.find((e) => e.userId === "xp-user-1");
  assert.ok(meAll);
  assert.ok(meMonth);
  assert.equal(meAll!.unifiedXp, allTime.totalXp);
  assert.ok(meMonth!.unifiedXp < meAll!.unifiedXp);
  assert.ok(meAll!.wisdomTitle.includes("("));
});

test("Klezmer answers are graded on the server from the answer key", async () => {
  const { gradeRubricAnswer } = await loadModules();
  const ok = gradeRubricAnswer({
    rubricSlug: "klezmer",
    questionId: "gm-1",
    selectedIndex: 0,
  });
  assert.equal(ok.ok, true);
  const wrong = gradeRubricAnswer({
    rubricSlug: "klezmer",
    questionId: "gm-1",
    selectedIndex: 1,
  });
  assert.equal(wrong.ok, true);
  if (ok.ok && wrong.ok) {
    assert.equal(ok.isCorrect === wrong.isCorrect, false);
  }
  const missing = gradeRubricAnswer({
    rubricSlug: "klezmer",
    questionId: "gm-1",
  });
  assert.equal(missing.ok, false);
});

test("customizable daily quiz builds a deterministic 10-task mix from selected formats", async () => {
  const { createGameSession, normalizeDailyQuizFormats, getSqlite } = await loadModules();
  const ts = new Date().toISOString();
  const raw = getSqlite();
  const insP = raw.prepare(`
    INSERT INTO persons (
      id, full_name, alternative_names_json, birth_year, death_year, birth_place,
      country_region, era, profession, primary_category, main_achievement,
      detailed_biography, jewish_origin_confirmation, confirmation_type,
      origin_source, achievement_source, additional_sources_json, little_known_fact,
      quiz_riddle, quiz_answer, quiz_difficulty, verification_status, confidence_level,
      publication_status, batch_id, updated_at
    ) VALUES (?, ?, '[]', '1900', '1970', 'City', 'Region', ?, 'Scholar', 'Наука', 'Work', 'Bio', 'Arch', 'doc', 'Src1', 'Src2', '[]', 'Fact', 'Q', 'A', 3, 'Подтверждено', 'high', 'published', 'batch_01', ?)
  `);
  const insM = raw.prepare(`
    INSERT INTO person_game_metadata (
      person_id, lifespan, country_summary, base_difficulty, supported_modes_json,
      era_sort_year, geo_macro_region, card_rarity, card_tagline, detective_clues_json, who_among_them_prompt
    ) VALUES (?, '1900-1970', 'Region', 3, '["quiz"]', ?, ?, 'Классическая', 'Tag', '["c1","c2","c3"]', 'Кто из них сделал открытие?')
  `);
  const insR = raw.prepare(`
    INSERT INTO riddles (
      riddle_id, person_id, angle, question, options_json, correct_option_index,
      correct_answer, explanation, difficulty, game_modes_json, publication_status
    ) VALUES (?, ?, 'bio', ?, '["A","B","C","D"]', 1, 'B', 'Expl', 3, '["quiz"]', 'published')
  `);
  const regions = ["Восточная Европа", "Западная Европа", "Ближний Восток", "Северная Америка", "Африка"];
  raw.exec("BEGIN");
  for (let i = 1; i <= 24; i++) {
    const pid = `DQ-${String(i).padStart(2, "0")}`;
    insP.run(pid, `Person ${i}`, i % 2 === 0 ? "XX век" : "XIX век", ts);
    insM.run(pid, 1850 + i * 3, regions[i % regions.length]);
    insR.run(`${pid}-Q1`, pid, `Daily question ${i}?`);
  }
  raw.exec("COMMIT");

  assert.deepEqual(normalizeDailyQuizFormats(["quiz", "geo", "photo-quiz"]), [
    "classic",
    "geo",
    "photo-quiz",
  ]);

  const a = await createGameSession({
    config: {
      mode: "daily",
      dailyDate: "2026-12-22",
      preferredFormats: ["classic", "geo", "photo-quiz", "parasha"],
    },
    userId: null,
    guestToken: "guest-daily-a",
  });
  const b = await createGameSession({
    config: {
      mode: "daily",
      dailyDate: "2026-12-22",
      preferredFormats: ["classic", "geo", "photo-quiz", "parasha"],
    },
    userId: null,
    guestToken: "guest-daily-b",
  });
  assert.equal(a.totalQuestions, 10);
  assert.equal(b.totalQuestions, 10);

  const { db, gameSessions } = await loadModules();
  const { eq } = await import("drizzle-orm");
  const rowA = await db.select().from(gameSessions).where(eq(gameSessions.id, a.sessionId)).get();
  const rowB = await db.select().from(gameSessions).where(eq(gameSessions.id, b.sessionId)).get();
  assert.ok(rowA && rowB);
  const qa = JSON.parse(rowA.questionPayloadJson) as Array<{ questionId: string }>;
  const qb = JSON.parse(rowB.questionPayloadJson) as Array<{ questionId: string }>;
  assert.deepEqual(
    qa.map((q) => q.questionId),
    qb.map((q) => q.questionId)
  );
});

test("monthly Поле чудес window, one attempt gate, and Pro entitlement recording", async () => {
  const {
    db,
    users,
    persons,
    computeMonthlyWheelWindow,
    claimMonthlyWheelAttempt,
    finalizeMonthlyWheelAttempt,
    setMonthlyWheelForceOpen,
    getMonthlyWheelStatus,
    userEntitlements,
    monthlyWheelAttempts,
  } = await loadModules();

  const midMonth = computeMonthlyWheelWindow(new Date("2026-12-10T12:00:00.000Z"), false);
  assert.equal(midMonth.open, false);
  const lastDays = computeMonthlyWheelWindow(new Date("2026-12-30T12:00:00.000Z"), false);
  assert.equal(lastDays.open, true);
  const forced = computeMonthlyWheelWindow(new Date("2026-12-10T12:00:00.000Z"), true);
  assert.equal(forced.open, true);

  const ts = new Date().toISOString();
  await db
    .insert(users)
    .values({
      id: "wheel-user-1",
      email: "wheel1@jhq.test",
      username: "wheel1",
      displayName: "Wheel One",
      passwordHash: "hash",
      role: "player",
      status: "active",
      createdAt: ts,
      updatedAt: ts,
    })
    .run();

  await setMonthlyWheelForceOpen(true);
  await claimMonthlyWheelAttempt({
    userId: "wheel-user-1",
    guestToken: null,
    sessionId: "sess-month-1",
    now: new Date("2026-12-10T12:00:00.000Z"),
  });
  await assert.rejects(
    () =>
      claimMonthlyWheelAttempt({
        userId: "wheel-user-1",
        guestToken: null,
        sessionId: "sess-month-2",
        now: new Date("2026-12-10T12:00:00.000Z"),
      }),
    /MONTHLY_WHEEL_ALREADY_PLAYED/
  );

  const result = await finalizeMonthlyWheelAttempt({
    sessionId: "sess-month-1",
    userId: "wheel-user-1",
    roundsWon: 3,
    totalRounds: 3,
  });
  assert.ok(result);
  assert.equal(result!.won, true);
  assert.equal(result!.prizeGranted, true);
  assert.equal(result!.bonusXp, 500);

  const entitlement = await db
    .select()
    .from(userEntitlements)
    .where((await import("drizzle-orm")).eq(userEntitlements.userId, "wheel-user-1"))
    .get();
  assert.ok(entitlement);
  assert.equal(entitlement!.kind, "pro_month");

  const status = await getMonthlyWheelStatus({
    userId: "wheel-user-1",
    guestToken: null,
    now: new Date("2026-12-10T12:00:00.000Z"),
  });
  assert.equal(status.prize?.label, "+1 бесплатный месяц Pro");
  assert.equal(status.attempt?.won, true);

  const attempts = await db.select().from(monthlyWheelAttempts).all();
  assert.equal(attempts.length, 1);

  // persons table is present so the isolated test DB finished additive schema setup
  const personCount = await db.select().from(persons).all();
  assert.ok(Array.isArray(personCount));
});
