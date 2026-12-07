import { Sparkles, Landmark } from "lucide-react";
import { RARITY_STYLES, ResolvedVisual } from "@/lib/ui-tokens";

interface PersonVisualProps {
  fullName: string;
  era: string;
  primaryCategory: string;
  cardRarity: string;
  visual: ResolvedVisual | null;
  size?: "card" | "hero" | "thumb";
  showAttribution?: boolean;
}

function getInitials(name: string): string {
  const parts = name
    .replace(/\([^)]*\)/g, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function PersonVisual({
  fullName,
  era,
  primaryCategory,
  cardRarity,
  visual,
  size = "card",
  showAttribution = false,
}: PersonVisualProps) {
  const rarityStyle = RARITY_STYLES[cardRarity] ?? RARITY_STYLES["Классическая"];
  const aspectClass =
    size === "hero"
      ? "aspect-[4/5] max-h-[420px]"
      : size === "thumb"
        ? "aspect-square"
        : "aspect-[4/3]";

  if (visual) {
    const imgSrc =
      size === "hero" ? visual.src : size === "thumb" ? visual.thumbSrc : visual.mobileSrc;

    return (
      <div className="overflow-hidden rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment-deep)]">
        <div className={`relative w-full overflow-hidden ${aspectClass}`}>
          <img
            src={imgSrc}
            alt={fullName}
            loading={size === "hero" ? "eager" : "lazy"}
            className="h-full w-full object-cover object-top transition duration-300 group-hover:scale-[1.02]"
          />
          {visual.isAiReconstruction ? (
            <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-amber-950/85 px-2.5 py-0.5 text-[11px] font-medium text-amber-100 backdrop-blur">
              <Sparkles className="h-3 w-3" />
              Художественная реконструкция (AI)
            </span>
          ) : (
            <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-[var(--color-ink)]/80 px-2.5 py-0.5 text-[11px] font-medium text-white backdrop-blur">
              <Landmark className="h-3 w-3" />
              Архивный материал
            </span>
          )}
        </div>

        {showAttribution && (
          <div className="border-t border-[var(--color-border-warm)] bg-white px-3 py-2 text-[11px] leading-snug text-[var(--color-ink-muted)]">
            <div className="font-medium text-[var(--color-ink)]">{visual.title}</div>
            <div className="mt-0.5">
              Источник: {visual.sourceOrModel} · Автор: {visual.author} · Лицензия:{" "}
              <span className="font-medium">{visual.license}</span>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Graceful museum-archival monogram fallback for personalities without portraits yet
  return (
    <div
      className={`relative flex w-full flex-col items-center justify-center overflow-hidden rounded-xl border bg-gradient-to-br p-5 text-center ${rarityStyle.border} ${rarityStyle.bg} ${aspectClass}`}
    >
      <div
        className="pointer-events-none absolute inset-2 rounded-lg border border-dashed border-[var(--color-brass)]/35"
        aria-hidden="true"
      />
      <div className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-[var(--color-brass)]/60 bg-white/90 font-display text-2xl font-bold text-[var(--color-ink)] shadow-sm">
        {getInitials(fullName)}
      </div>
      <div className="mt-3 max-w-[90%] text-xs font-semibold uppercase tracking-wider text-[var(--color-brass-dark)]">
        {era}
      </div>
      {size !== "thumb" && (
        <div className="mt-1 line-clamp-1 max-w-[90%] text-[11px] text-[var(--color-ink-muted)]">
          {primaryCategory}
        </div>
      )}
    </div>
  );
}
