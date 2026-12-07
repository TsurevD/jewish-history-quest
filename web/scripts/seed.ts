import { importCoreDatasets } from "../src/lib/importer";
import { ensureDefaultAdminUser } from "../src/lib/auth";

const publishVerified = process.argv.includes("--publish-verified");

console.log(
  `[seed] Starting validated import (publishVerified=${publishVerified})...`
);

const result = importCoreDatasets({
  publishVerified,
  actor: publishVerified ? "cli:seed-verified" : "cli:seed-draft",
});

if (result.validationErrors.length > 0) {
  console.error("[seed] FAILED JSON Schema validation:");
  for (const err of result.validationErrors) {
    console.error("  -", err);
  }
  process.exit(1);
}

const admin = ensureDefaultAdminUser();
console.log("[seed] SUCCESS:", JSON.stringify({ ...result, adminEmail: admin.email }, null, 2));
