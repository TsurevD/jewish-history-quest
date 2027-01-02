import starter from "@/data/starter-riddles.json";

export const STARTER_RIDDLE_IDS: readonly string[] = starter.classicGuestRiddleIds;

/** Puts curated newcomer riddles first when they are in the published pool. */
export function preferStarterRiddles<T extends { riddleId: string }>(pool: T[]): T[] {
  const rank = new Map(STARTER_RIDDLE_IDS.map((id, index) => [id, index]));
  const starters: T[] = [];
  const rest: T[] = [];
  for (const item of pool) {
    if (rank.has(item.riddleId)) starters.push(item);
    else rest.push(item);
  }
  starters.sort((a, b) => (rank.get(a.riddleId) ?? 0) - (rank.get(b.riddleId) ?? 0));
  return [...starters, ...rest];
}
