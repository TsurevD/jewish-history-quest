#!/usr/bin/env node
/**
 * Static GitHub Pages build. Leaves the Cloudflare/OpenNext production pipeline untouched.
 *
 *   STATIC_DEMO=1 npm run build:pages
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = path.resolve(__dirname, "..");
const APP_DIR = path.join(WEB_ROOT, "src", "app");
const STASH_DIR = path.join(WEB_ROOT, ".pages-stash");
const OUT_DIR = path.join(WEB_ROOT, "out");
const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "/jewish-history-quest";

const STASH_PATHS = [
  "api",
  "admin",
  path.join("quiz-night", "host"),
  path.join("quiz-night", "play"),
  path.join("quiz-night", "screen"),
];

function run(cmd, args, env = {}) {
  const result = spawnSync(cmd, args, {
    cwd: WEB_ROOT,
    stdio: "inherit",
    env: { ...process.env, ...env },
    shell: false,
  });
  if (result.status !== 0) {
    throw new Error(`${cmd} ${args.join(" ")} failed with code ${result.status}`);
  }
}

function stashServerRoutes() {
  fs.rmSync(STASH_DIR, { recursive: true, force: true });
  fs.mkdirSync(STASH_DIR, { recursive: true });
  for (const rel of STASH_PATHS) {
    const from = path.join(APP_DIR, rel);
    if (!fs.existsSync(from)) continue;
    const to = path.join(STASH_DIR, rel);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.renameSync(from, to);
  }
}

function restoreServerRoutes() {
  for (const rel of STASH_PATHS) {
    const from = path.join(STASH_DIR, rel);
    const to = path.join(APP_DIR, rel);
    if (!fs.existsSync(from)) continue;
    fs.mkdirSync(path.dirname(to), { recursive: true });
    if (fs.existsSync(to)) fs.rmSync(to, { recursive: true, force: true });
    fs.renameSync(from, to);
  }
  const rewrittenRoot = path.join(STASH_DIR, "_rewritten");
  if (fs.existsSync(rewrittenRoot)) {
    for (const file of walk(rewrittenRoot)) {
      const rel = path.relative(rewrittenRoot, file);
      fs.copyFileSync(file, path.join(APP_DIR, rel));
    }
  }
  fs.rmSync(STASH_DIR, { recursive: true, force: true });
}

function forceStaticPages() {
  const rewrittenRoot = path.join(STASH_DIR, "_rewritten");
  for (const file of walk(APP_DIR)) {
    if (!/\.(tsx|ts)$/.test(file)) continue;
    const text = fs.readFileSync(file, "utf8");
    if (!text.includes('export const dynamic = "force-dynamic"')) continue;
    const rel = path.relative(APP_DIR, file);
    const backup = path.join(rewrittenRoot, rel);
    fs.mkdirSync(path.dirname(backup), { recursive: true });
    fs.writeFileSync(backup, text);
    let next = text.replaceAll('export const dynamic = "force-dynamic";', 'export const dynamic = "force-static";');
    if (rel === path.join("personalities", "[id]", "page.tsx") && !next.includes("generateStaticParams")) {
      next = next.replace(
        'export const dynamic = "force-static";',
        `export const dynamic = "force-static";
export const dynamicParams = false;
export async function generateStaticParams() {
  const { getAllPublishedPersons } = await import("@/lib/persons-repo");
  const persons = await getAllPublishedPersons();
  return persons.map((person) => ({ id: person.id }));
}`
      );
    }
    fs.writeFileSync(file, next);
  }
}

function walk(dir, files = []) {
  if (!fs.existsSync(dir)) return files;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, files);
    else files.push(full);
  }
  return files;
}

function prefixExportedAssets() {
  const prefixes = ["/media/", "/demo-data/", "/world-land.svg", "/world-50m.json", "/cards/"];
  const exts = new Set([".html", ".js", ".css", ".json", ".txt", ".xml"]);
  for (const file of walk(OUT_DIR)) {
    if (!exts.has(path.extname(file))) continue;
    let text = fs.readFileSync(file, "utf8");
    let changed = false;
    for (const prefix of prefixes) {
      const replacement = `${BASE_PATH}${prefix}`;
      // Only rewrite root-relative public URLs. Do not touch /_next/static/media/.
      const re = new RegExp(`(^|["'\`(=\\s])${prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "g");
      const next = text.replace(re, `$1${replacement}`);
      if (next !== text) {
        text = next;
        changed = true;
      }
    }
    if (changed) fs.writeFileSync(file, text);
  }
}

function brandedPage({ title, heading, body }) {
  return `<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title} — Jewish History Quiz</title>
  <link rel="icon" href="${BASE_PATH}/icon.svg" type="image/svg+xml">
  <style>
    body { margin: 0; font-family: Georgia, "Times New Roman", serif; background: #f9f7f2; color: #0f1d30; }
    main { max-width: 36rem; margin: 12vh auto; padding: 2rem; background: #fff; border: 1px solid #e5decb; border-radius: 1.5rem; text-align: center; }
    p { line-height: 1.55; color: #46566b; }
    a { color: #0f1d30; font-weight: 700; }
    .actions { display: flex; gap: 0.75rem; justify-content: center; flex-wrap: wrap; margin-top: 1.5rem; }
    .btn { display: inline-block; padding: 0.7rem 1.1rem; border-radius: 0.8rem; text-decoration: none; }
    .btn-primary { background: #0f1d30; color: #fff; }
    .btn-secondary { border: 1px solid #e5decb; background: #f9f7f2; }
  </style>
</head>
<body>
  <main>
    <div style="font-size: 0.75rem; letter-spacing: 0.12em; text-transform: uppercase; color: #966819;">Jewish History Quiz</div>
    <h1>${heading}</h1>
    <p>${body}</p>
    <div class="actions">
      <a class="btn btn-primary" href="${BASE_PATH}/play/">Играть в квиз</a>
      <a class="btn btn-secondary" href="${BASE_PATH}/">На главную</a>
    </div>
  </main>
</body>
</html>`;
}

function writePagesExtras() {
  fs.writeFileSync(path.join(OUT_DIR, ".nojekyll"), "");
  fs.writeFileSync(
    path.join(OUT_DIR, "404.html"),
    brandedPage({
      title: "Страница не найдена",
      heading: "Такой страницы нет",
      body: "Проверьте адрес или вернитесь к квизам и каталогу личностей Jewish History Quiz.",
    })
  );

  const adminDir = path.join(OUT_DIR, "admin");
  fs.mkdirSync(adminDir, { recursive: true });
  fs.writeFileSync(
    path.join(adminDir, "index.html"),
    brandedPage({
      title: "Админ-панель",
      heading: "Админ-панель недоступна в демо",
      body: "Серверная админка и модерация работают только в полной версии Jewish History Quiz. В статическом демо открыты каталог, квизы, карта и «Поле чудес».",
    })
  );
}

async function main() {
  if (fs.existsSync(STASH_DIR)) restoreServerRoutes();
  run("node", ["scripts/build-static-demo-data.mjs"]);
  fs.rmSync(OUT_DIR, { recursive: true, force: true });
  stashServerRoutes();
  forceStaticPages();
  try {
    run("npx", ["next", "build"], {
      STATIC_DEMO: "1",
      NEXT_PUBLIC_STATIC_DEMO: "1",
      NEXT_PUBLIC_BASE_PATH: BASE_PATH,
      NODE_ENV: "production",
    });
  } finally {
    restoreServerRoutes();
  }
  if (!fs.existsSync(path.join(OUT_DIR, "index.html"))) {
    const fallback = path.join(WEB_ROOT, ".next-pages");
    if (fs.existsSync(path.join(fallback, "index.html"))) {
      fs.cpSync(fallback, OUT_DIR, { recursive: true });
    }
  }
  if (!fs.existsSync(path.join(OUT_DIR, "index.html"))) {
    throw new Error("Static export did not produce out/index.html");
  }
  prefixExportedAssets();
  writePagesExtras();
  const bundle = JSON.parse(fs.readFileSync(path.join(OUT_DIR, "demo-data", "bundle.json"), "utf8"));
  console.log(
    `GitHub Pages demo ready: ${bundle.personCount} personalities, ${bundle.riddleCount} riddles → ${OUT_DIR}`
  );
}

main().catch((err) => {
  try {
    restoreServerRoutes();
  } catch {
    /* ignore */
  }
  console.error(err);
  process.exit(1);
});
