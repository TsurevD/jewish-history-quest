export const QUIZ_NIGHT_COLORS = [
  { id: "navy", hex: "#1d4e89", label: "Синий" },
  { id: "ink", hex: "#132030", label: "Чернила" },
  { id: "wine", hex: "#8c3a3a", label: "Бордо" },
  { id: "forest", hex: "#2f5d3a", label: "Зелёный" },
  { id: "clay", hex: "#9a5b2e", label: "Глина" },
  { id: "plum", hex: "#5c3d6e", label: "Слива" },
] as const;

export const QUIZ_NIGHT_EMBLEMS = ["📜", "🕯️", "🌿", "⭐", "🏛️", "🧭", "📖", "🦁"] as const;

export function normalizeTeamColor(value: string | null | undefined) {
  return QUIZ_NIGHT_COLORS.some((c) => c.id === value) ? value! : "navy";
}

export function normalizeTeamEmblem(value: string | null | undefined) {
  return QUIZ_NIGHT_EMBLEMS.includes(value as (typeof QUIZ_NIGHT_EMBLEMS)[number])
    ? value!
    : "📜";
}

export function teamColorHex(value: string | null | undefined) {
  const id = normalizeTeamColor(value);
  return QUIZ_NIGHT_COLORS.find((c) => c.id === id)?.hex ?? "#1d4e89";
}
