import { Landmark, Sparkles } from "lucide-react";
import type { ResolvedVisual } from "@/lib/ui-tokens";

interface PersonVisualProps {
  fullName: string;
  era: string;
  primaryCategory: string;
  cardRarity: string;
  visual: ResolvedVisual | null;
  size?: "card" | "hero" | "thumb";
  showAttribution?: boolean;
}

const ERA_ACCENT: Record<string, string> = {
  "Древний мир": "#c08a2b",
  "Средние века": "#2f8f83",
  "Раннее Новое время": "#4f6fd1",
  "XIX век": "#9a5cc7",
  "XX век": "#c9485f",
  "XXI век": "#3d8bd6",
};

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
  const aspectClass =
    size === "hero"
      ? "aspect-[4/5] max-h-[440px]"
      : size === "thumb"
        ? "aspect-square"
        : "aspect-[4/3]";
  const radius = size === "thumb" ? "rounded-xl" : "rounded-2xl";

  if (visual) {
    const imgSrc =
      size === "hero" ? visual.src : size === "thumb" ? visual.thumbSrc : visual.mobileSrc;

    return (
      <div className={`overflow-hidden ${radius} bg-[#ece4d3] ring-1 ring-[var(--color-ink)]/[0.06]`}>
        <div className={`relative w-full overflow-hidden ${aspectClass}`}>
          {/* multiply blends white scan backgrounds into warm paper → uniform archival look */}
          <img
            src={imgSrc}
            alt={fullName}
            loading={size === "hero" ? "eager" : "lazy"}
            className="img-zoom h-full w-full object-cover object-top mix-blend-multiply"
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-[#0f1d30]/35 to-transparent" />
          {size !== "thumb" && (
            <span
              title={
                visual.isAiReconstruction
                  ? "Художественная AI-реконструкция, не историческая фотография"
                  : "Подлинный архивный материал"
              }
              className={`absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wide backdrop-blur-md ${
                visual.isAiReconstruction
                  ? "bg-amber-950/70 text-amber-100"
                  : "bg-white/85 text-[var(--color-ink)]"
              }`}
            >
              {visual.isAiReconstruction ? (
                <>
                  <Sparkles className="h-3 w-3" />
                  AI-реконструкция
                </>
              ) : (
                <>
                  <Landmark className="h-3 w-3" />
                  Архив
                </>
              )}
            </span>
          )}
        </div>

        {showAttribution && (
          <div className="border-t border-[var(--color-border-warm)] bg-white px-3.5 py-2.5 text-[11px] leading-snug text-[var(--color-ink-muted)]">
            <div className="font-medium text-[var(--color-ink)] [overflow-wrap:anywhere]">
              {visual.title}
            </div>
            <div className="mt-0.5">
              {visual.sourceOrModel} · {visual.author} ·{" "}
              <span className="font-medium">{visual.license}</span>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Elegant dark "archival seal" fallback for personalities without portraits yet
  const accent = ERA_ACCENT[era] ?? "#c08a2b";
  const isRare = cardRarity === "Архивная редкость" || cardRarity === "Эпическая";

  return (
    <div
      className={`relative flex w-full flex-col items-center justify-center overflow-hidden ${radius} bg-[#13233a] text-center ${aspectClass}`}
      style={{
        backgroundImage: `radial-gradient(120% 80% at 50% 0%, ${accent}38, transparent 60%), radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1px)`,
        backgroundSize: "auto, 14px 14px",
      }}
    >
      <div
        className="pointer-events-none absolute inset-2.5 rounded-xl border"
        style={{ borderColor: `${accent}55` }}
        aria-hidden="true"
      />
      <div
        className={`relative flex items-center justify-center rounded-full font-display font-bold text-white ${
          size === "thumb" ? "h-10 w-10 text-sm" : "h-16 w-16 text-2xl"
        }`}
        style={{
          background: `linear-gradient(145deg, ${accent}, ${accent}aa)`,
          boxShadow: isRare ? `0 0 0 4px ${accent}33, 0 10px 30px -8px ${accent}` : `0 0 0 4px ${accent}22`,
        }}
      >
        {getInitials(fullName)}
      </div>
      {size !== "thumb" && (
        <>
          <div
            className="relative mt-3 max-w-[85%] text-[10px] font-semibold uppercase tracking-[0.18em]"
            style={{ color: accent }}
          >
            {era}
          </div>
          <div className="relative mt-1 line-clamp-1 max-w-[85%] text-[11px] text-white/55">
            {primaryCategory}
          </div>
        </>
      )}
    </div>
  );
}
