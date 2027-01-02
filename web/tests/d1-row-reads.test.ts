import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type Database from "better-sqlite3";

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "jhq-d1-reads-"));
process.env.JHQ_DB_PATH = path.join(tmpDir, "jhq.db");
process.env.JHQ_FORCE_SQLITE = "1";
process.env.JHQ_FORCE_CACHE = "1";
process.env.JHQ_ADMIN_PASSWORD = "TestStrongAdminPass!2026";

class MemoryCache {
  store = new Map<string, Response>();
  urls: string[] = [];

  async match(request: Request): Promise<Response | undefined> {
    this.urls.push(request.url);
    const hit = this.store.get(request.url);
    return hit ? hit.clone() : undefined;
  }

  async put(request: Request, response: Response): Promise<void> {
    this.urls.push(request.url);
    this.store.set(request.url, response);
  }

  async delete(request: Request): Promise<boolean> {
    return this.store.delete(request.url);
  }
}

function explainPlan(sqlite: Database.Database, sql: string, params: unknown[] = []) {
  return sqlite.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...params) as Array<{ detail: string }>;
}

function planText(rows: Array<{ detail: string }>): string {
  return rows.map((r) => r.detail).join(" | ");
}

function assertIndexedNoTempBtree(plan: string, indexName: string) {
  assert.match(plan, new RegExp(indexName));
  assert.doesNotMatch(plan, /USE TEMP B-TREE/i);
  assert.doesNotMatch(plan, /SCAN persons/i);
}

test("ttl-cache persists on the production zone host under /__d1-cache/", async () => {
  const memory = new MemoryCache();
  (globalThis as unknown as { caches?: { default: MemoryCache } }).caches = { default: memory };

  const { edgeCacheRequestUrl, getEdgeCacheOrigin, ttlCache, invalidateCatalogCaches } =
    await import("../src/lib/ttl-cache");

  assert.equal(getEdgeCacheOrigin(), "https://jewishquiz.gtags.link");
  assert.equal(
    edgeCacheRequestUrl("persons:all"),
    "https://jewishquiz.gtags.link/__d1-cache/persons%3Aall"
  );
  assert.doesNotMatch(edgeCacheRequestUrl("persons:all"), /\.internal/);

  process.env.JHQ_CACHE_ORIGIN = "https://jewishquiz.gtags.link/";
  assert.equal(getEdgeCacheOrigin(), "https://jewishquiz.gtags.link");
  delete process.env.JHQ_CACHE_ORIGIN;

  let loads = 0;
  const value = await ttlCache("persons:all", 60_000, async () => {
    loads += 1;
    return { total: 4012 };
  });
  assert.deepEqual(value, { total: 4012 });
  assert.equal(loads, 1);
  assert.ok(memory.urls.some((url) => url === "https://jewishquiz.gtags.link/__d1-cache/persons%3Aall"));
  assert.ok(memory.store.has("https://jewishquiz.gtags.link/__d1-cache/persons%3Aall"));

  invalidateCatalogCaches();
});

test("catalog cache TTL is at least one hour and public pages use a 24h CDN cache", async () => {
  const { CATALOG_CACHE_TTL_MS } = await import("../src/lib/persons-repo");
  const {
    PUBLIC_READ_CACHE_CONTROL,
    PUBLIC_READ_CDN_CACHE_CONTROL,
    SITEMAP_CACHE_CONTROL,
  } = await import("../src/lib/http-cache");

  assert.ok(CATALOG_CACHE_TTL_MS >= 60 * 60 * 1000);

  assert.equal(PUBLIC_READ_CACHE_CONTROL, "public, max-age=300, stale-while-revalidate=86400");
  assert.equal(PUBLIC_READ_CDN_CACHE_CONTROL, "max-age=86400, stale-while-revalidate=604800");
  assert.equal(
    SITEMAP_CACHE_CONTROL,
    "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800"
  );

  const webRoot = process.cwd().endsWith("web") ? process.cwd() : path.join(process.cwd(), "web");
  const sitemapSrc = fs.readFileSync(path.join(webRoot, "src/app/sitemap.ts"), "utf8");
  assert.match(sitemapSrc, /getPublishedPersonIds/);
  const robotsSrc = fs.readFileSync(path.join(webRoot, "src/app/robots.ts"), "utf8");
  assert.match(robotsSrc, /sitemap\.xml/);
});

test("loadNeighbor and related lookups use indexes without a temp B-tree", async () => {
  const { db, getSqlite, persons, personGameMetadata } = await import("../src/db");
  const { getPublishedPersonById } = await import("../src/lib/persons-repo");

  const ts = new Date().toISOString();
  const seeds = [
    { id: "JCWC-0001", fullName: "Аарон Первый", era: "XX век", category: "Наука" },
    { id: "JCWC-0002", fullName: "Борис Второй", era: "XX век", category: "Медицина" },
    { id: "JCWC-0003", fullName: "Вера Третья", era: "XIX век", category: "Наука" },
    { id: "JCWC-0004", fullName: "Глеб Четвёртый", era: "XXI век", category: "Культура и искусство" },
    { id: "JCWC-0005", fullName: "Дина Пятая", era: "XX век", category: "Наука" },
  ];

  for (const seed of seeds) {
    await db
      .insert(persons)
      .values({
        id: seed.id,
        fullName: seed.fullName,
        alternativeNamesJson: "[]",
        birthYear: "1900",
        deathYear: "1970",
        birthPlace: "City",
        countryRegion: "Region",
        era: seed.era,
        profession: "Scholar",
        primaryCategory: seed.category,
        mainAchievement: "Work",
        detailedBiography: "Bio",
        jewishOriginConfirmation: "Arch",
        confirmationType: "doc",
        originSource: "Src1",
        achievementSource: "Src2",
        additionalSourcesJson: "[]",
        littleKnownFact: "Fact",
        quizRiddle: "Q",
        quizAnswer: "A",
        quizDifficulty: 2,
        verificationStatus: "Подтверждено",
        confidenceLevel: "high",
        publicationStatus: "published",
        batchId: "batch_01",
        updatedAt: ts,
      })
      .run();
    await db
      .insert(personGameMetadata)
      .values({
        personId: seed.id,
        lifespan: "1900–1970",
        countrySummary: "Region",
        baseDifficulty: 2,
        supportedModesJson: "[]",
        eraSortYear: 1950,
        geoMacroRegion: "Region",
        cardRarity: "Классическая",
        cardTagline: "Tag",
        detectiveCluesJson: "[]",
        whoAmongThemPrompt: "Who?",
      })
      .run();
  }

  const sqlite = getSqlite();
  const prevPlan = planText(
    explainPlan(
      sqlite,
      `SELECT id, full_name, era FROM persons
       WHERE publication_status = ? AND full_name < ?
       ORDER BY full_name DESC LIMIT 1`,
      ["published", "Вера Третья"]
    )
  );
  const nextPlan = planText(
    explainPlan(
      sqlite,
      `SELECT id, full_name, era FROM persons
       WHERE publication_status = ? AND full_name > ?
       ORDER BY full_name ASC LIMIT 1`,
      ["published", "Вера Третья"]
    )
  );
  const eraPlan = planText(
    explainPlan(
      sqlite,
      `SELECT persons.id FROM persons
       LEFT JOIN person_game_metadata ON persons.id = person_game_metadata.person_id
       WHERE persons.publication_status = ? AND persons.era = ? AND persons.id != ?
       LIMIT 8`,
      ["published", "XX век", "JCWC-0002"]
    )
  );
  const categoryPlan = planText(
    explainPlan(
      sqlite,
      `SELECT persons.id FROM persons
       LEFT JOIN person_game_metadata ON persons.id = person_game_metadata.person_id
       WHERE persons.publication_status = ? AND persons.primary_category = ? AND persons.id != ?
       LIMIT 8`,
      ["published", "Наука", "JCWC-0002"]
    )
  );
  const extrasPlan = planText(
    explainPlan(
      sqlite,
      `SELECT persons.id FROM persons
       LEFT JOIN person_game_metadata ON persons.id = person_game_metadata.person_id
       WHERE persons.publication_status = ? AND persons.id != ?
       ORDER BY persons.full_name ASC LIMIT 12`,
      ["published", "JCWC-0002"]
    )
  );
  const idsPlan = planText(
    explainPlan(
      sqlite,
      `SELECT id FROM persons WHERE publication_status = ? ORDER BY full_name ASC`,
      ["published"]
    )
  );

  assertIndexedNoTempBtree(prevPlan, "idx_persons_pub_name");
  assertIndexedNoTempBtree(nextPlan, "idx_persons_pub_name");
  assertIndexedNoTempBtree(eraPlan, "idx_persons_pub_era");
  assertIndexedNoTempBtree(categoryPlan, "idx_persons_pub_category");
  assertIndexedNoTempBtree(extrasPlan, "idx_persons_pub_name");
  assertIndexedNoTempBtree(idsPlan, "idx_persons_pub_name");

  const detail = await getPublishedPersonById("JCWC-0003");
  assert.ok(detail);
  assert.equal(detail!.prevPerson?.fullName, "Борис Второй");
  assert.equal(detail!.nextPerson?.fullName, "Глеб Четвёртый");
  assert.ok(detail!.related.length <= 4);
  assert.ok(detail!.related.every((p) => p.id !== "JCWC-0003"));

  const first = await getPublishedPersonById("JCWC-0001");
  assert.equal(first!.prevPerson, null);
  assert.equal(first!.nextPerson?.fullName, "Борис Второй");

  const last = await getPublishedPersonById("JCWC-0005");
  assert.equal(last!.nextPerson, null);
  assert.equal(last!.prevPerson?.fullName, "Глеб Четвёртый");
});
