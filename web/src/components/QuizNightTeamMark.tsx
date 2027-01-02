import { normalizeTeamEmblem, teamColorHex } from "@/lib/quiz-night-marks";

export function QuizNightTeamMark({
  name,
  color,
  emblem,
  size = "md",
}: {
  name: string;
  color?: string | null;
  emblem?: string | null;
  size?: "sm" | "md" | "lg";
}) {
  const box = size === "lg" ? "h-14 w-14 text-2xl" : size === "sm" ? "h-8 w-8 text-base" : "h-10 w-10 text-lg";
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-xl text-white ${box}`}
      style={{ backgroundColor: teamColorHex(color) }}
      aria-hidden="true"
      title={name}
    >
      {normalizeTeamEmblem(emblem)}
    </span>
  );
}
