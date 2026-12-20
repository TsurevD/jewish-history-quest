import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "jhq-pr9-"));
process.env.JHQ_DB_PATH = path.join(tmpDir, "jhq.db");
process.env.JHQ_FORCE_SQLITE = "1";
process.env.JHQ_ADMIN_PASSWORD = "SuperStrongTestPassword!2026";
process.env.HF_TOKEN = "hf_SecretShouldNeverLeak999999999";

async function loadModules() {
  const dbMod = await import("../src/db");
  const svc = await import("../src/lib/reports-system-health-service");
  return { ...dbMod, ...svc };
}

test("PR9: CSV escaping neutralizes formula injection and Excel export adds UTF-8 BOM", async () => {
  const { escapeCsvCell, rowsToCsv } = await loadModules();
  assert.equal(escapeCsvCell("=CMD|' /C calc'!A0"), "'=CMD|' /C calc'!A0");
  assert.equal(escapeCsvCell("+1+1"), "'+1+1");
  assert.equal(escapeCsvCell("@SUM(A1)"), "'@SUM(A1)");
  assert.equal(escapeCsvCell('Hello, "world"'), '"Hello, ""world"""');

  const csv = rowsToCsv(["col"], [["=1+1"]], { excelBom: true });
  assert.equal(csv.startsWith("\uFEFF"), true);
  assert.ok(csv.includes("'=1+1"));
});

test("PR9: secret redaction & live DB health ping never leak secrets", async () => {
  const {
    sanitizeHealthSummary,
    recordSystemHealthEvent,
    getSystemHealthOverview,
    saveReportConfig,
    listSavedReportConfigs,
    deleteReportConfig,
    db,
    users,
  } = await loadModules();

  const redacted = sanitizeHealthSummary(
    "Auth failed Bearer abc.def.ghi api_key=MYSECRET hf_SecretShouldNeverLeak999999999 sk-1234567890abcdef"
  );
  assert.equal(redacted.includes("MYSECRET"), false);
  assert.equal(redacted.includes("hf_SecretShouldNeverLeak999999999"), false);
  assert.equal(redacted.includes("sk-1234567890abcdef"), false);
  assert.ok(redacted.includes("[REDACTED"));

  await recordSystemHealthEvent({
    component: "ai_generation",
    severity: "error",
    code: "HF_AUTH",
    summary: "Failed with token=hf_SecretShouldNeverLeak999999999",
  });

  const health = await getSystemHealthOverview();
  assert.equal(health.db.healthy, true);
  assert.equal(health.db.missingTables.length, 0);
  assert.equal(health.dailyQuest.externalAutoSendEnabled, false);
  assert.equal(
    JSON.stringify(health).includes("hf_SecretShouldNeverLeak999999999"),
    false
  );
  assert.equal(
    JSON.stringify(health).includes("SuperStrongTestPassword!2026"),
    false
  );

  const ts = new Date().toISOString();
  await db
    .insert(users)
    .values({
      id: "rep-u1",
      email: "rep@jhq.test",
      username: "rep",
      displayName: "Rep User",
      passwordHash: "h",
      role: "super_admin",
      status: "active",
      createdAt: ts,
      updatedAt: ts,
    })
    .run();

  const cfg = await saveReportConfig({
    name: "Weekly Users",
    reportType: "users",
    exportFormat: "excel_csv",
    actorUserId: "rep-u1",
  });
  assert.equal((await listSavedReportConfigs()).length, 1);
  await deleteReportConfig(cfg.id);
  assert.equal((await listSavedReportConfigs()).length, 0);
});

test("PR9: all Drizzle migrations 0001..0009 are D1-safe (no BEGIN/COMMIT)", () => {
  const drizzleDir = path.join(process.cwd(), "drizzle");
  const files = fs.readdirSync(drizzleDir).filter((f) => f.endsWith(".sql")).sort();
  assert.ok(files.length >= 9, `Expected >= 9 migrations, found ${files.length}`);
  for (const file of files) {
    const raw = fs.readFileSync(path.join(drizzleDir, file), "utf8");
    const stripped = raw
      .split(/\r?\n/)
      .map((line) => line.replace(/--.*$/, ""))
      .join("\n");
    assert.equal(/\bBEGIN\b|\bCOMMIT\b/i.test(stripped), false, `${file} contains BEGIN/COMMIT`);
  }
});
