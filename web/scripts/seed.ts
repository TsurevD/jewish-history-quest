import fs from "node:fs";
import path from "node:path";
import { REPO_ROOT } from "../src/db";
import { importCoreDatasets } from "../src/lib/importer";
import { ensureDefaultAdminUser } from "../src/lib/auth";

const publishVerified = process.argv.includes("--publish-verified");
const publishAllVerified = process.argv.includes("--publish-all-verified");

const batchesArg = process.argv
  .find((arg) => arg.startsWith("--publish-batches="))
  ?.replace("--publish-batches=", "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

let publishBatches: string[] | undefined = batchesArg;
if (publishAllVerified) {
  const dataDir = path.join(REPO_ROOT, "data");
  publishBatches = fs
    .readdirSync(dataDir)
    .filter((name) => /^batch_\d{2}\.json$/.test(name))
    .sort()
    .map((name) => name.replace(/\.json$/, ""));
}

console.log(
  `[seed] Starting validated import (publishVerified=${publishVerified}, publishBatches=${
    publishBatches ? publishBatches.join(",") : "default"
  })...`
);

async function main() {
  const result = importCoreDatasets({
    publishVerified,
    publishBatches,
    actor: publishAllVerified
      ? "cli:seed-all-verified"
      : publishVerified
        ? "cli:seed-verified"
        : "cli:seed-draft",
  });

  if (result.validationErrors.length > 0) {
    console.error("[seed] FAILED JSON Schema validation:");
    for (const err of result.validationErrors) {
      console.error("  -", err);
    }
    process.exit(1);
  }

  const admin = await ensureDefaultAdminUser();
  console.log(
    "[seed] SUCCESS:",
    JSON.stringify({ ...result, adminEmail: admin.email }, null, 2)
  );
}

main().catch((err) => {
  console.error("[seed] ERROR:", err);
  process.exit(1);
});
