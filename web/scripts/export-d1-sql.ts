import fs from "node:fs";
import path from "node:path";
import { getSqlite } from "../src/db";

const CONTENT_TABLES = [
  "persons",
  "person_game_metadata",
  "riddles",
  "quests",
  "quiz_night_packs",
  "geo_locations",
  "visual_assets",
  "users",
  "ai_models",
  "ai_agent_routes",
  "ai_provider_configs",
  "ai_benchmark_runs",
];

function sqlLiteral(val: unknown): string {
  if (val === null || val === undefined) return "NULL";
  if (typeof val === "number") return Number.isFinite(val) ? String(val) : "NULL";
  if (typeof val === "bigint") return String(val);
  if (typeof val === "boolean") return val ? "1" : "0";
  const str = String(val).replace(/'/g, "''");
  return `'${str}'`;
}

const sqlite = getSqlite();
const outDir = path.resolve(process.cwd(), "var", "d1-export");
fs.mkdirSync(outDir, { recursive: true });

// 1. Export clean D1 schema (no PRAGMA journal_mode = WAL)
const schemaObjects = sqlite
  .prepare(
    `SELECT type, name, sql FROM sqlite_master
     WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%'
     ORDER BY CASE type WHEN 'table' THEN 0 WHEN 'index' THEN 1 ELSE 2 END, name`
  )
  .all() as Array<{ type: string; name: string; sql: string }>;

const schemaLines = [
  "-- Generated D1 schema for Jewish History Quest",
  "PRAGMA foreign_keys = OFF;",
  ...schemaObjects.map((o) => `${o.sql};`),
];
const schemaPath = path.join(outDir, "00-schema.sql");
fs.writeFileSync(schemaPath, schemaLines.join("\n\n") + "\n", "utf8");

// 2. Export content tables in ~1.5 MB chunks for reliable remote D1 upload
const MAX_CHUNK_BYTES = 1_500_000;
let chunkIdx = 1;
let currentLines: string[] = ["PRAGMA foreign_keys = OFF;"];
let currentBytes = 30;
const chunkFiles: string[] = [];

function flushChunk() {
  if (currentLines.length <= 1) return;
  const filename = `${String(chunkIdx).padStart(2, "0")}-seed.sql`;
  const filePath = path.join(outDir, filename);
  fs.writeFileSync(filePath, currentLines.join("\n") + "\n", "utf8");
  chunkFiles.push(filename);
  chunkIdx++;
  currentLines = ["PRAGMA foreign_keys = OFF;"];
  currentBytes = 30;
}

let totalRows = 0;
for (const table of CONTENT_TABLES) {
  const rows = sqlite.prepare(`SELECT * FROM "${table}"`).all() as Array<Record<string, unknown>>;
  if (rows.length === 0) continue;
  const cols = Object.keys(rows[0]);
  const colList = cols.map((c) => `"${c}"`).join(", ");

  for (const row of rows) {
    const vals = cols.map((c) => sqlLiteral(row[c])).join(", ");
    const stmt = `INSERT OR REPLACE INTO "${table}" (${colList}) VALUES (${vals});`;
    const stmtBytes = Buffer.byteLength(stmt, "utf8") + 1;
    if (currentBytes + stmtBytes > MAX_CHUNK_BYTES) {
      flushChunk();
    }
    currentLines.push(stmt);
    currentBytes += stmtBytes;
    totalRows++;
  }
}
flushChunk();

console.log(
  JSON.stringify(
    {
      outDir,
      schemaFile: "00-schema.sql",
      seedChunks: chunkFiles,
      totalRows,
    },
    null,
    2
  )
);
