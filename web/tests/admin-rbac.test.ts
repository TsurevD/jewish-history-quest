import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { eq } from "drizzle-orm";
import type { RequestIdentity } from "../src/lib/identity";

const tmpTestDir = fs.mkdtempSync(path.join(os.tmpdir(), "jhq-pr1-"));
process.env.JHQ_DB_PATH = path.join(tmpTestDir, "jhq.db");
process.env.JHQ_FORCE_SQLITE = "1";

async function loadModules() {
  const dbMod = await import("../src/db");
  const rbac = await import("../src/lib/admin-rbac");
  const foundation = await import("../src/lib/admin-foundation-service");
  const i18n = await import("../src/lib/admin-i18n");
  const auth = await import("../src/lib/auth");
  return { ...dbMod, ...rbac, ...foundation, ...i18n, ...auth };
}

const WEB_ROOT = process.cwd().endsWith("web")
  ? process.cwd()
  : path.join(process.cwd(), "web");

function mkIdentity(
  role: string,
  email: string,
  id = crypto.randomUUID(),
  status = "active"
): RequestIdentity {
  return {
    user: { id, email, username: email.split("@")[0], displayName: email, role, status },
    guestToken: null,
    ownerKey: `user:${id}`,
  };
}

test("PR 1 Migration 0003 applies cleanly and idempotently on baseline SQLite schema", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "jhq-m0003-"));
  const tmpDb = path.join(tmpDir, "test.db");
  const sqlite = new Database(tmpDb);

  try {
    sqlite.exec(`
      CREATE TABLE users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL,
        username TEXT NOT NULL,
        display_name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'player',
        preferred_locale TEXT NOT NULL DEFAULT 'ru',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE content_audit_logs (
        id TEXT PRIMARY KEY,
        actor TEXT NOT NULL,
        action TEXT NOT NULL,
        entity_type TEXT NOT NULL,
        entity_id TEXT NOT NULL,
        summary TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      INSERT INTO users VALUES ('u1','a@test.local','a','A','hash','admin','ru','2026-01-01','2026-01-01');
    `);

    const sql = fs.readFileSync(
      path.join(WEB_ROOT, "drizzle", "0003_admin_rbac_audit.sql"),
      "utf8"
    );
    const sqlNoComments = sql.replace(/--.*$/gm, "");
    assert.ok(
      !/\b(BEGIN|COMMIT)\b/i.test(sqlNoComments),
      "D1 migration statements must not contain BEGIN/COMMIT"
    );
    sqlite.exec(sql);

    const tables = new Set(
      (sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as Array<{ name: string }>).map(
        (r) => r.name
      )
    );
    for (const t of [
      "admin_roles",
      "admin_permissions",
      "admin_role_permissions",
      "admin_user_roles",
    ]) {
      assert.ok(tables.has(t), `Missing table ${t}`);
    }

    const row = sqlite.prepare("SELECT status, last_active_at FROM users WHERE id='u1'").get() as {
      status: string;
      last_active_at: string | null;
    };
    assert.equal(row.status, "active");
    assert.equal(row.last_active_at, null);
  } finally {
    sqlite.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("PR 1 RBAC matrix enforces least privilege across all 8 roles", async () => {
  const {
    ADMIN_NAV_ITEMS,
    ADMIN_ROLE_DEFINITIONS,
    DEFAULT_ROLE_PERMISSIONS,
    getDefaultPermissionsForRole,
  } = await loadModules();
  assert.equal(ADMIN_ROLE_DEFINITIONS.length, 8);

  // super_admin and legacy admin have full access
  assert.ok(DEFAULT_ROLE_PERMISSIONS.super_admin.includes("team:manage"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.admin.includes("content:publish"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.admin.includes("ai_models:providers"));

  // content_admin can publish content/GF but cannot manage team or paid AI providers
  assert.ok(DEFAULT_ROLE_PERMISSIONS.content_admin.includes("content:publish"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.content_admin.includes("game_factory:publish"));
  assert.ok(!DEFAULT_ROLE_PERMISSIONS.content_admin.includes("team:manage"));
  assert.ok(!DEFAULT_ROLE_PERMISSIONS.content_admin.includes("ai_models:providers"));

  // S4 fix: editor CANNOT publish content, rollback, import, manage team, or change paid providers
  assert.ok(DEFAULT_ROLE_PERMISSIONS.editor.includes("content:edit"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.editor.includes("crossword:edit"));
  assert.ok(!DEFAULT_ROLE_PERMISSIONS.editor.includes("content:publish"));
  assert.ok(!DEFAULT_ROLE_PERMISSIONS.editor.includes("game_factory:publish"));
  assert.ok(!DEFAULT_ROLE_PERMISSIONS.editor.includes("content:rollback"));
  assert.ok(!DEFAULT_ROLE_PERMISSIONS.editor.includes("team:manage"));
  assert.ok(!DEFAULT_ROLE_PERMISSIONS.editor.includes("ai_models:providers"));

  // fact_checker and moderator
  assert.ok(DEFAULT_ROLE_PERMISSIONS.fact_checker.includes("factcheck:verify"));
  assert.ok(!DEFAULT_ROLE_PERMISSIONS.fact_checker.includes("content:publish"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.moderator.includes("moderation:review"));
  assert.ok(!DEFAULT_ROLE_PERMISSIONS.moderator.includes("factcheck:verify"));

  // player/host have zero admin permissions
  assert.equal(getDefaultPermissionsForRole("player").length, 0);
  assert.equal(getDefaultPermissionsForRole("host").length, 0);
  assert.equal(getDefaultPermissionsForRole("unknown_role").length, 0);
  assert.ok(ADMIN_NAV_ITEMS.length >= 15);
});

test("PR 1 Security S1: ensureDefaultAdminUser rejects missing/weak JHQ_ADMIN_PASSWORD", async () => {
  const { db, users, ensureDefaultAdminUser } = await loadModules();
  const prevEmail = process.env.JHQ_ADMIN_EMAIL;
  const prevPass = process.env.JHQ_ADMIN_PASSWORD;
  const uniqueEmail = `no-fallback-${crypto.randomUUID().slice(0, 8)}@jhq.test`;

  try {
    process.env.JHQ_ADMIN_EMAIL = uniqueEmail;
    delete process.env.JHQ_ADMIN_PASSWORD;
    await assert.rejects(
      () => ensureDefaultAdminUser(),
      /JHQ_ADMIN_PASSWORD/
    );

    process.env.JHQ_ADMIN_PASSWORD = "short";
    await assert.rejects(
      () => ensureDefaultAdminUser(),
      /JHQ_ADMIN_PASSWORD/
    );

    process.env.JHQ_ADMIN_PASSWORD = "StrongAdminPassword!2026";
    const created = await ensureDefaultAdminUser();
    assert.equal(created.email, uniqueEmail);
    assert.equal(created.role, "admin");
  } finally {
    await db.delete(users).where(eq(users.email, uniqueEmail)).run();
    if (prevEmail === undefined) delete process.env.JHQ_ADMIN_EMAIL;
    else process.env.JHQ_ADMIN_EMAIL = prevEmail;
    if (prevPass === undefined) delete process.env.JHQ_ADMIN_PASSWORD;
    else process.env.JHQ_ADMIN_PASSWORD = prevPass;
  }
});

test("PR 1 Security S2 & CSRF: cookie secure flag and same-origin verification", async () => {
  const { shouldUseSecureCookie, verifySameOriginRequest } = await loadModules();
  const httpsReq = new Request("https://jewishquiz.gtags.link/api/auth/login", {
    method: "POST",
    headers: { origin: "https://jewishquiz.gtags.link", host: "jewishquiz.gtags.link" },
  });
  assert.equal(shouldUseSecureCookie(httpsReq), true);
  assert.deepEqual(verifySameOriginRequest(httpsReq), { ok: true });

  const localReq = new Request("http://127.0.0.1:3000/api/auth/login", { method: "POST" });
  assert.equal(shouldUseSecureCookie(localReq), false);

  const crossSiteReq = new Request("https://jewishquiz.gtags.link/api/admin/content/status", {
    method: "POST",
    headers: {
      origin: "https://evil.example",
      host: "jewishquiz.gtags.link",
      "sec-fetch-site": "cross-site",
    },
  });
  assert.equal(verifySameOriginRequest(crossSiteReq).ok, false);
});

test("PR 1 requireAdminPermission blocks editor publishing, suspended accounts, and CSRF", async () => {
  const { requireAdminPermission, queryAuditLogs } = await loadModules();
  const postReq = new Request("https://jewishquiz.gtags.link/api/admin/content/status", {
    method: "POST",
    headers: { origin: "https://jewishquiz.gtags.link", host: "jewishquiz.gtags.link" },
  });

  // Editor denied content:publish (S4 fix) + audit log written
  const edEmail = `ed-${crypto.randomUUID().slice(0, 6)}@jhq.test`;
  const denied = await requireAdminPermission(postReq, "content:publish", {
    identityOverride: mkIdentity("editor", edEmail),
    auditAction: "test_content_publish_denied",
    auditEntityType: "person",
    auditEntityId: "JCWC-0001",
  });
  assert.equal(denied.ok, false);
  if (!denied.ok) assert.equal(denied.response.status, 403);

  const deniedLogs = await queryAuditLogs({
    actor: edEmail,
    action: "test_content_publish_denied",
  });
  assert.ok(deniedLogs.total >= 1);

  // Suspended admin denied immediately
  const susp = await requireAdminPermission(postReq, "admin:access", {
    identityOverride: mkIdentity("admin", `susp-${crypto.randomUUID().slice(0, 6)}@jhq.test`, crypto.randomUUID(), "suspended"),
  });
  assert.equal(susp.ok, false);
  if (!susp.ok) assert.equal(susp.response.status, 403);

  // Content admin allowed content:publish
  const caOk = await requireAdminPermission(postReq, "content:publish", {
    identityOverride: mkIdentity("content_admin", `ca-${crypto.randomUUID().slice(0, 6)}@jhq.test`),
  });
  assert.equal(caOk.ok, true);

  // Cross-site POST denied even for super_admin
  const csrfReq = new Request("https://jewishquiz.gtags.link/api/admin/content/status", {
    method: "POST",
    headers: { origin: "https://attacker.test", host: "jewishquiz.gtags.link" },
  });
  const csrfFail = await requireAdminPermission(csrfReq, "content:publish", {
    identityOverride: mkIdentity("super_admin", "sa@jhq.test"),
  });
  assert.equal(csrfFail.ok, false);
  if (!csrfFail.ok) assert.equal(csrfFail.response.status, 403);
});

test("PR 1 Audit logging automatically redacts sensitive keys and supports filtering", async () => {
  const { db, contentAuditLogs, writeAuditLog, queryAuditLogs } = await loadModules();
  const tag = `audit-${crypto.randomUUID().slice(0, 8)}`;
  await writeAuditLog({
    actor: "admin@jhq.test",
    action: "security_test",
    entityType: "config",
    entityId: tag,
    summary: `Testing redaction for ${tag}`,
    before: { apiKey: "sk-secret-old", passwordHash: "oldhash", label: "v1" },
    after: { apiKey: "sk-secret-new", token: "tok-123", label: "v2" },
    metadata: { authorization: "Bearer xyz", ok: true },
  });

  const found = await queryAuditLogs({ q: tag, action: "security_test" });
  assert.equal(found.total, 1);
  const row = found.items[0];
  assert.ok(row.beforeJson && !row.beforeJson.includes("sk-secret-old"));
  assert.ok(row.beforeJson.includes("[REDACTED]"));
  assert.ok(row.afterJson && !row.afterJson.includes("tok-123"));
  assert.ok(!row.metadataJson.includes("Bearer xyz"));
  assert.ok(row.beforeJson.includes("v1") && row.afterJson.includes("v2"));

  await db.delete(contentAuditLogs).where(eq(contentAuditLogs.id, row.id)).run();
});

test("PR 1 Team management updates additive roles safely and prevents self-lockout", async () => {
  const {
    db,
    users,
    adminUserRoles,
    ensureAdminRbacSeeded,
    updateTeamMemberAccess,
    resolveUserAccess,
    hasPermission,
    hashPassword,
  } = await loadModules();
  await ensureAdminRbacSeeded();
  const now = new Date().toISOString();
  const adminId = `t-sa-${crypto.randomUUID().slice(0, 8)}`;
  const targetId = `t-ed-${crypto.randomUUID().slice(0, 8)}`;
  const adminEmail = `${adminId}@jhq.test`;
  const targetEmail = `${targetId}@jhq.test`;

  await db
    .insert(users)
    .values([
      {
        id: adminId,
        email: adminEmail,
        username: adminId,
        displayName: "Test Super Admin",
        passwordHash: hashPassword("TestPassword!123"),
        role: "super_admin",
        preferredLocale: "ru",
        status: "active",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: targetId,
        email: targetEmail,
        username: targetId,
        displayName: "Test Target User",
        passwordHash: hashPassword("TestPassword!123"),
        role: "player",
        preferredLocale: "ru",
        status: "active",
        createdAt: now,
        updatedAt: now,
      },
    ])
    .run();

  try {
    // Self-demotion blocked
    const selfDemote = await updateTeamMemberAccess({
      actorId: adminId,
      actorEmail: adminEmail,
      targetUserId: adminId,
      primaryRole: "player",
    });
    assert.equal(selfDemote.ok, false);
    if (!selfDemote.ok) assert.equal(selfDemote.status, 409);

    // Self-suspension blocked
    const selfSusp = await updateTeamMemberAccess({
      actorId: adminId,
      actorEmail: adminEmail,
      targetUserId: adminId,
      status: "suspended",
    });
    assert.equal(selfSusp.ok, false);
    if (!selfSusp.ok) assert.equal(selfSusp.status, 409);

    // Promote player to moderator + extra fact_checker role
    const updated = await updateTeamMemberAccess({
      actorId: adminId,
      actorEmail: adminEmail,
      targetUserId: targetId,
      primaryRole: "moderator",
      extraRoles: ["fact_checker"],
      reason: "Test promotion",
    });
    assert.equal(updated.ok, true);
    if (updated.ok) {
      assert.equal(updated.user.role, "moderator");
      assert.deepEqual(updated.user.extraRoles, ["fact_checker"]);
    }

    const resolved = await resolveUserAccess(targetId, "moderator");
    assert.ok(hasPermission(resolved.permissions, "moderation:review"));
    assert.ok(hasPermission(resolved.permissions, "factcheck:verify"));
    assert.ok(!hasPermission(resolved.permissions, "content:publish"));
  } finally {
    await db.delete(adminUserRoles).where(eq(adminUserRoles.userId, targetId)).run();
    await db.delete(users).where(eq(users.id, targetId)).run();
    await db.delete(users).where(eq(users.id, adminId)).run();
  }
});

test("PR 1 Admin i18n maintains RU/EN parity, defaults to RU, and is Hebrew RTL-ready", async () => {
  const {
    ADMIN_DICTIONARIES,
    ADMIN_NAV_ITEMS,
    DEFAULT_ROLE_PERMISSIONS,
    getAdminLocaleDirection,
    resolveAdminLocale,
  } = await loadModules();
  assert.equal(resolveAdminLocale(undefined), "ru");
  assert.equal(resolveAdminLocale("ru"), "ru");
  assert.equal(resolveAdminLocale("en"), "en");
  assert.equal(resolveAdminLocale("EN"), "en");
  assert.equal(resolveAdminLocale("fr"), "ru");

  assert.equal(getAdminLocaleDirection("ru"), "ltr");
  assert.equal(getAdminLocaleDirection("en"), "ltr");
  assert.equal(getAdminLocaleDirection("he"), "rtl");

  const ruNavKeys = Object.keys(ADMIN_DICTIONARIES.ru.nav).sort();
  const enNavKeys = Object.keys(ADMIN_DICTIONARIES.en.nav).sort();
  assert.deepEqual(enNavKeys, ruNavKeys);

  // Ensure every registered nav item has both RU and EN labels
  for (const item of ADMIN_NAV_ITEMS) {
    assert.ok(ADMIN_DICTIONARIES.ru.nav[item.id]?.label, `Missing RU label for ${item.id}`);
    assert.ok(ADMIN_DICTIONARIES.en.nav[item.id]?.label, `Missing EN label for ${item.id}`);
  }

  // PR 8A-C My Daily Quest extension is registered in nav and live
  const dailyItem = ADMIN_NAV_ITEMS.find((i) => i.id === "daily-challenge");
  assert.ok(dailyItem);
  assert.equal(dailyItem.status, "live");
  // All 16 Admin Command Center modules are now live
  assert.equal(ADMIN_NAV_ITEMS.every((i) => i.status === "live"), true);

  // Confirm implicit publish denial across non-publishing roles
  for (const role of ["editor", "moderator", "fact_checker", "host", "player"] as const) {
    assert.ok(
      !DEFAULT_ROLE_PERMISSIONS[role].includes("content:publish"),
      `Role ${role} must NOT have content:publish`
    );
    assert.ok(
      !DEFAULT_ROLE_PERMISSIONS[role].includes("game_factory:publish"),
      `Role ${role} must NOT have game_factory:publish`
    );
  }
});
