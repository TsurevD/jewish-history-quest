#!/usr/bin/env node
/**
 * Build a compact static JSON bundle for the GitHub Pages demo.
 * Source of truth: repository batch JSON + visual_assets.json (no live D1).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(WEB_ROOT, "..");
const DATA_DIR = path.join(REPO_ROOT, "data");
const OUT_DIR = path.join(WEB_ROOT, "public", "demo-data");
const TARGET_COUNT = Number(process.env.STATIC_DEMO_PERSON_COUNT || 400);

const FAMOUS = [
  "einstein",
  "эйнштейн",
  "freud",
  "фрейд",
  "marx",
  "маркс",
  "kafka",
  "кафка",
  "spielberg",
  "спилберг",
  "herzl",
  "герцль",
  "maimonides",
  "маймонид",
  "spinoza",
  "спиноза",
  "bohr",
  "бор",
  "feynman",
  "фейнман",
  "kissinger",
  "киссинджер",
  "dylan",
  "дилан",
  "gershwin",
  "гершвин",
  "mahler",
  "малер",
  "chagall",
  "шагал",
  "modigliani",
  "модильяни",
  "rothschild",
  "ротшильд",
  "disney",
  "дисней",
  " Oppenheimer".trim(),
  "оппенгеймер",
  "salk",
  "солк",
  "sabin",
  "сейбин",
  "wiener",
  "винер",
  "noether",
  "нётер",
  "meitner",
  "майтнер",
];

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function padBatch(n) {
  return String(n).padStart(2, "0");
}

function toMediaUrl(rawPath) {
  const clean = String(rawPath || "")
    .replace(/\\/g, "/")
    .replace(/^\/+/, "")
    .replace(/^assets\//, "");
  return `/media/${clean}`;
}

function resolveAssetFile(rawPath) {
  if (!rawPath) return null;
  const clean = String(rawPath).replace(/\\/g, "/").replace(/^\/+/, "");
  const withoutAssets = clean.replace(/^assets\//, "");
  const candidates = [
    path.join(REPO_ROOT, clean),
    path.join(REPO_ROOT, "assets", withoutAssets),
    path.join(WEB_ROOT, "public", "media", withoutAssets),
    path.join(WEB_ROOT, "public", clean),
  ];
  return candidates.find((c) => fs.existsSync(c)) ?? null;
}

function copyTree(srcDir, destDir) {
  if (!fs.existsSync(srcDir)) return 0;
  let copied = 0;
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const from = path.join(srcDir, entry.name);
    const to = path.join(destDir, entry.name);
    if (entry.isDirectory()) copied += copyTree(from, to);
    else {
      fs.mkdirSync(path.dirname(to), { recursive: true });
      if (!fs.existsSync(to)) {
        fs.copyFileSync(from, to);
        copied += 1;
      }
    }
  }
  return copied;
}

function copyIntoPublicMedia(rawPath) {
  const src = resolveAssetFile(rawPath);
  if (!src) return false;
  const clean = String(rawPath)
    .replace(/\\/g, "/")
    .replace(/^\/+/, "")
    .replace(/^assets\//, "");
  const dest = path.join(WEB_ROOT, "public", "media", clean);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  if (!fs.existsSync(dest)) fs.copyFileSync(src, dest);
  return true;
}

function loadAllPersons() {
  const persons = [];
  for (let i = 1; i <= 40; i++) {
    const file = path.join(DATA_DIR, `batch_${padBatch(i)}.json`);
    if (!fs.existsSync(file)) continue;
    persons.push(...readJson(file));
  }
  return persons;
}

function loadQuizAndMeta() {
  const quizByPerson = new Map();
  const metaByPerson = new Map();
  for (let i = 1; i <= 40; i++) {
    const quizFile = path.join(DATA_DIR, `batch_${padBatch(i)}_quiz.json`);
    if (fs.existsSync(quizFile)) {
      for (const pack of readJson(quizFile)) {
        quizByPerson.set(pack.person_id, pack);
      }
    }
    const fullFile = path.join(DATA_DIR, `batch_${padBatch(i)}_full.json`);
    if (fs.existsSync(fullFile)) {
      const full = readJson(fullFile);
      for (const row of full.game_layer || []) {
        metaByPerson.set(row.person_id, row);
      }
    }
  }
  return { quizByPerson, metaByPerson };
}

function loadPortraits() {
  const visuals = readJson(path.join(DATA_DIR, "visual_assets.json"));
  const byPerson = new Map();
  for (const asset of visuals) {
    if (asset.visual_category !== "Historical portraits") continue;
    if (asset.readiness_status !== "ready") continue;
    const derived = asset.derived_versions || [];
    const mobile = derived.find((d) => d.variant === "mobile_480w");
    const thumb = derived.find((d) => d.variant === "thumb_256w");
    const desktop = derived.find((d) => d.variant === "desktop_1200w");
    const visual = {
      assetId: asset.asset_id,
      title: asset.title,
      category: asset.visual_category,
      src: toMediaUrl(desktop?.file_path || asset.file_path),
      mobileSrc: toMediaUrl(mobile?.file_path || asset.file_path),
      thumbSrc: toMediaUrl(thumb?.file_path || mobile?.file_path || asset.file_path),
      license: asset.license,
      author: asset.author,
      sourceOrModel: asset.source_or_model,
      sourceUrl: asset.source_url,
      isAiReconstruction: Boolean(asset.is_ai_reconstruction),
      verificationStatus: asset.verification_status,
      _files: [desktop?.file_path, mobile?.file_path, thumb?.file_path, asset.file_path].filter(Boolean),
    };
    for (const pid of asset.linked_person_ids || []) {
      const existing = byPerson.get(pid);
      if (!existing || (existing.isAiReconstruction && !visual.isAiReconstruction)) {
        byPerson.set(pid, visual);
      }
    }
  }
  return byPerson;
}

function isFamous(person) {
  const hay = `${person.full_name} ${(person.alternative_names || []).join(" ")}`.toLowerCase();
  return FAMOUS.some((name) => hay.includes(name));
}

function selectPersons(all, portraits) {
  const verified = all.filter((p) => p.verification_status === "Подтверждено");
  const picked = [];
  const seen = new Set();
  const take = (person) => {
    if (!person || seen.has(person.id) || picked.length >= TARGET_COUNT) return;
    seen.add(person.id);
    picked.push(person);
  };

  for (const person of verified) {
    if (portraits.has(person.id)) take(person);
  }
  for (const person of verified) {
    if (isFamous(person)) take(person);
  }

  const byEra = new Map();
  for (const person of verified) {
    const list = byEra.get(person.era) || [];
    list.push(person);
    byEra.set(person.era, list);
  }
  let added = true;
  while (picked.length < TARGET_COUNT && added) {
    added = false;
    for (const list of byEra.values()) {
      const next = list.find((p) => !seen.has(p.id));
      if (next) {
        take(next);
        added = true;
      }
      if (picked.length >= TARGET_COUNT) break;
    }
  }
  return picked;
}

function lifespanOf(person, pack) {
  if (pack?.lifespan) return pack.lifespan;
  if (person.birth_year === person.death_year) return person.birth_year;
  return `${person.birth_year}–${person.death_year}`;
}

function main() {
  const all = loadAllPersons();
  const { quizByPerson, metaByPerson } = loadQuizAndMeta();
  const portraits = loadPortraits();
  const selected = selectPersons(all, portraits);

  const persons = [];
  const riddles = [];
  let copied = 0;

  for (const person of selected) {
    const pack = quizByPerson.get(person.id);
    const layer = metaByPerson.get(person.id);
    const meta = layer?.game_metadata || {};
    const visualRaw = portraits.get(person.id) || null;
    if (visualRaw) {
      for (const file of visualRaw._files) {
        if (copyIntoPublicMedia(file)) copied += 1;
      }
    }
    const visual = visualRaw
      ? (({ _files, ...rest }) => rest)(visualRaw)
      : null;
    const personRiddles = (pack?.riddles || []).map((r) => ({
      riddleId: r.riddle_id,
      personId: person.id,
      angle: r.angle,
      question: r.question,
      options: r.options,
      correctOptionIndex: r.correct_option_index,
      correctAnswer: r.correct_answer,
      explanation: r.explanation,
      difficulty: r.difficulty ?? person.quiz_difficulty,
    }));
    riddles.push(...personRiddles);

    persons.push({
      id: person.id,
      fullName: person.full_name,
      alternativeNames: person.alternative_names || [],
      birthYear: person.birth_year,
      deathYear: person.death_year,
      lifespan: lifespanOf(person, pack || layer),
      birthPlace: person.birth_place,
      countryRegion: person.country_region,
      countrySummary: pack?.country_summary || layer?.country_summary || person.country_region,
      geoMacroRegion: meta.geo_macro_region || person.country_region,
      era: person.era,
      eraSortYear: meta.era_sort_year ?? 0,
      profession: person.profession,
      primaryCategory: person.primary_category,
      mainAchievement: person.main_achievement,
      littleKnownFact: person.little_known_fact,
      quizDifficulty: person.quiz_difficulty,
      verificationStatus: person.verification_status,
      confidenceLevel: person.confidence_level,
      cardRarity: meta.card_rarity || "Классическая",
      cardTagline: meta.card_tagline || person.main_achievement.slice(0, 120),
      visual,
      detailedBiography: person.detailed_biography,
      jewishOriginConfirmation: person.jewish_origin_confirmation,
      confirmationType: person.confirmation_type,
      originSource: person.origin_source,
      achievementSource: person.achievement_source,
      additionalSources: person.additional_sources || [],
      supportedModes: meta.supported_modes || [],
      riddleCount: personRiddles.length,
      detectiveClues: meta.detective_clues || [],
      whoAmongThemPrompt: meta.who_among_them_prompt || person.main_achievement,
    });
  }

  persons.sort((a, b) => a.eraSortYear - b.eraSortYear || a.fullName.localeCompare(b.fullName, "ru"));

  copied += copyTree(
    path.join(REPO_ROOT, "assets", "derived", "webp"),
    path.join(WEB_ROOT, "public", "media", "derived", "webp")
  );

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const generatedAt = new Date().toISOString();
  const bundle = {
    generatedAt,
    personCount: persons.length,
    riddleCount: riddles.length,
    persons,
    riddles,
  };
  const outFile = path.join(OUT_DIR, "bundle.json");
  fs.writeFileSync(outFile, JSON.stringify(bundle));

  const catalog = persons.map((p) => ({
    id: p.id,
    fullName: p.fullName,
    alternativeNames: p.alternativeNames,
    lifespan: p.lifespan,
    birthPlace: p.birthPlace,
    countryRegion: p.countryRegion,
    era: p.era,
    eraSortYear: p.eraSortYear,
    profession: p.profession,
    primaryCategory: p.primaryCategory,
    mainAchievement: p.mainAchievement,
    cardRarity: p.cardRarity,
    quizDifficulty: p.quizDifficulty,
    visual: p.visual
      ? {
          mobileSrc: p.visual.mobileSrc,
          thumbSrc: p.visual.thumbSrc,
          isAiReconstruction: p.visual.isAiReconstruction,
        }
      : null,
  }));
  const catalogFile = path.join(OUT_DIR, "catalog.json");
  fs.writeFileSync(catalogFile, JSON.stringify({ generatedAt, personCount: catalog.length, items: catalog }));

  const playPersons = persons.map((p) => ({
    id: p.id,
    fullName: p.fullName,
    lifespan: p.lifespan,
    birthPlace: p.birthPlace,
    countryRegion: p.countryRegion,
    geoMacroRegion: p.geoMacroRegion,
    era: p.era,
    eraSortYear: p.eraSortYear,
    profession: p.profession,
    primaryCategory: p.primaryCategory,
    mainAchievement: p.mainAchievement,
    littleKnownFact: p.littleKnownFact,
    quizDifficulty: p.quizDifficulty,
    cardRarity: p.cardRarity,
    jewishOriginConfirmation: p.jewishOriginConfirmation,
    visual: p.visual
      ? {
          mobileSrc: p.visual.mobileSrc,
          thumbSrc: p.visual.thumbSrc,
          isAiReconstruction: p.visual.isAiReconstruction,
        }
      : null,
    detectiveClues: p.detectiveClues,
    whoAmongThemPrompt: p.whoAmongThemPrompt,
  }));
  const playFile = path.join(OUT_DIR, "play.json");
  fs.writeFileSync(
    playFile,
    JSON.stringify({
      generatedAt,
      personCount: playPersons.length,
      persons: playPersons,
    })
  );
  const riddlesFile = path.join(OUT_DIR, "riddles.json");
  fs.writeFileSync(
    riddlesFile,
    JSON.stringify({
      generatedAt,
      riddleCount: riddles.length,
      riddles,
    })
  );

  const personsDir = path.join(OUT_DIR, "persons");
  fs.rmSync(personsDir, { recursive: true, force: true });
  fs.mkdirSync(personsDir, { recursive: true });
  for (const person of persons) {
    fs.writeFileSync(path.join(personsDir, `${person.id}.json`), JSON.stringify({ person }));
  }

  const sizeKb = (file) => Math.round(fs.statSync(file).size / 1024);
  console.log(
    JSON.stringify(
      {
        personCount: persons.length,
        riddleCount: riddles.length,
        portraits: persons.filter((p) => p.visual).length,
        copiedMediaFiles: copied,
        bundleKb: sizeKb(outFile),
        catalogKb: sizeKb(catalogFile),
        playKb: sizeKb(playFile),
        riddlesKb: sizeKb(riddlesFile),
        outFile,
      },
      null,
      2
    )
  );
}

main();
