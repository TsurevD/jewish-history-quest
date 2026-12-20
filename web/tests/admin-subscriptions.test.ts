import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "jhq-pr8c-"));
process.env.JHQ_DB_PATH = path.join(tmpDir, "jhq.db");
process.env.JHQ_FORCE_SQLITE = "1";

async function loadModules() {
  const dbMod = await import("../src/db");
  const prefs = await import("../src/lib/daily-quest-prefs-service");
  const adm = await import("../src/lib/admin-subscriptions-service");
  return { ...dbMod, ...prefs, ...adm };
}

test("PR8C: admin overview calculates demand, masks raw emails, and campaign drafts respect consent & autoSend=0", async () => {
  const {
    db,
    users,
    saveUserDailyQuestPreferences,
    transitionDailyQuestSubscription,
    getDailyChallengeAdminOverview,
    createNotificationDraft,
    notificationDrafts,
  } = await loadModules();

  const ts = new Date().toISOString();
  await db.insert(users).values([
    {
      id: "sub-1",
      email: "private1@jhq.test",
      username: "sub1",
      displayName: "Sub One",
      passwordHash: "h",
      role: "player",
      status: "active",
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: "sub-2",
      email: "private2@jhq.test",
      username: "sub2",
      displayName: "Sub Two",
      passwordHash: "h",
      role: "player",
      status: "active",
      createdAt: ts,
      updatedAt: ts,
    },
  ]).run();

  await saveUserDailyQuestPreferences("sub-1", {
    preferredFormats: ["quiz", "crossword"],
    dailyTaskVolume: 15,
    preferredLanguage: "ru",
    notificationChannels: ["in_app", "email"],
  });
  await transitionDailyQuestSubscription("sub-1", "activate");

  await saveUserDailyQuestPreferences("sub-2", {
    preferredFormats: ["quiz"],
    dailyTaskVolume: 5,
    preferredLanguage: "en",
    notificationChannels: ["in_app"],
  });
  await transitionDailyQuestSubscription("sub-2", "activate");

  const overview = await getDailyChallengeAdminOverview();
  assert.equal(overview.subscriptions.counts.active, 2);
  assert.equal(overview.subscriptions.totalDailyDemandTasks, 20);
  assert.equal(JSON.stringify(overview).includes("private1@jhq.test"), false);

  const draft = await createNotificationDraft({
    title: "Weekly History Digest",
    body: "Discover new verified Jewish history challenges this week.",
    campaignType: "weekly_summary",
    channel: "email",
    actorUserId: "sub-1",
    actorName: "admin",
  });
  assert.equal(draft.estimatedAudienceCount, 1); // Only sub-1 consented to email!
  assert.equal(draft.autoSendEnabled, false);

  const rows = await db.select().from(notificationDrafts).all();
  assert.equal(rows[0].autoSendEnabled, 0);
  assert.equal(rows[0].respectsConsent, 1);
});
