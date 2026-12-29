import fs from "node:fs";
import path from "node:path";
import type { ResolvedVisual } from "@/lib/ui-tokens";
import type { PersonDetail, PersonListItem } from "@/lib/persons-repo";
import { STATIC_DEMO } from "@/lib/runtime-mode";

export interface StaticDemoRiddle {
  riddleId: string;
  personId: string;
  angle: string;
  question: string;
  options: string[];
  correctOptionIndex: number;
  correctAnswer: string;
  explanation: string;
  difficulty: number;
}

export interface StaticDemoPerson extends PersonDetail {
  detectiveClues: string[];
  whoAmongThemPrompt: string;
  geoMacroRegion: string;
}

export interface StaticDemoBundle {
  generatedAt: string;
  personCount: number;
  riddleCount: number;
  persons: StaticDemoPerson[];
  riddles: StaticDemoRiddle[];
}

const WEB_ROOT = process.cwd().endsWith("web") ? process.cwd() : path.join(process.cwd(), "web");

let cached: StaticDemoBundle | null = null;

export function staticDemoBundlePath(): string {
  return path.join(WEB_ROOT, "public", "demo-data", "bundle.json");
}

export function loadStaticDemoBundle(): StaticDemoBundle {
  if (cached) return cached;
  const file = staticDemoBundlePath();
  if (!fs.existsSync(file)) {
    throw new Error(
      `Static demo bundle missing at ${file}. Run \`npm run build:pages\` (or node scripts/build-static-demo-data.mjs) first.`
    );
  }
  cached = JSON.parse(fs.readFileSync(file, "utf8")) as StaticDemoBundle;
  return cached;
}

export function getStaticDemoPersons(): StaticDemoPerson[] {
  return loadStaticDemoBundle().persons;
}

export function getStaticDemoPerson(id: string): StaticDemoPerson | null {
  return getStaticDemoPersons().find((p) => p.id === id) ?? null;
}

export function getStaticDemoRiddles(): StaticDemoRiddle[] {
  return loadStaticDemoBundle().riddles;
}

export function toPersonListItem(person: StaticDemoPerson): PersonListItem {
  const { detailedBiography: _b, jewishOriginConfirmation: _j, confirmationType: _c, originSource: _o, achievementSource: _a, additionalSources: _s, supportedModes: _m, riddleCount: _r, detectiveClues: _d, whoAmongThemPrompt: _w, ...list } = person;
  return list;
}

export function staticVisualsMap(): {
  byPersonId: Map<string, ResolvedVisual>;
  cardByPersonId: Map<string, ResolvedVisual>;
  byCategory: Map<string, ResolvedVisual[]>;
  allReady: ResolvedVisual[];
} {
  const byPersonId = new Map<string, ResolvedVisual>();
  const allReady: ResolvedVisual[] = [];
  for (const person of getStaticDemoPersons()) {
    if (!person.visual) continue;
    byPersonId.set(person.id, person.visual);
    allReady.push(person.visual);
  }
  return {
    byPersonId,
    cardByPersonId: new Map(),
    byCategory: new Map(),
    allReady,
  };
}

export function assertStaticDemoReady(): void {
  if (!STATIC_DEMO) return;
  loadStaticDemoBundle();
}
