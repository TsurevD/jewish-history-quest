import { Compass, Landmark, Sparkles } from "lucide-react";
import type { CardVisual } from "@/lib/ui-tokens";

interface PersonVisualProps {
  fullName: string;
  era: string;
  primaryCategory: string;
  cardRarity: string;
  visual: CardVisual | null;
  size?: "card" | "hero" | "thumb" | "tile";
  showAttribution?: boolean;
}

const ERA_ACCENT: Record<string, string> = {
  "Древний мир": "#d89b32",
  "Средние века": "#2f9e90",
  "Раннее Новое время": "#5b7be0",
  "XIX век": "#a867d8",
  "XX век": "#d85269",
  "XXI век": "#4296e3",
};

const ERA_BACKDROP: Record<string, string> = {
  "Древний мир": "/api/media/derived/webp/environments/JQV-ENV-0001_tablet_768w.webp",
  "Средние века": "/api/media/derived/webp/environments/JQV-ENV-0002_tablet_768w.webp",
  "Раннее Новое время": "/api/media/derived/webp/environments/JQV-ENV-0009_tablet_768w.webp",
  "XIX век": "/api/media/derived/webp/environments/JQV-ENV-0005_tablet_768w.webp",
  "XX век": "/api/media/derived/webp/environments/JQV-ENV-0006_tablet_768w.webp",
  "XXI век": "/api/media/derived/webp/mystery_backgrounds/JQV-MYS-0004_tablet_768w.webp",
};

function pickContextualBackdrop(era: string, category: string): string {
  const cat = category.toLowerCase();
  if (cat.includes("медицин") || cat.includes("биолог")) {
    return era === "Древний мир" || era === "Средние века"
      ? "/api/media/derived/webp/quiz_illustrations/JQV-QIZ-0001_tablet_768w.webp"
      : "/api/media/derived/webp/quiz_illustrations/JQV-QIZ-0005_tablet_768w.webp";
  }
  if (cat.includes("музык") || cat.includes("искусств") || cat.includes("культур") || cat.includes("кино")) {
    return era === "Раннее Новое время" || era === "XIX век"
      ? "/api/media/derived/webp/quiz_illustrations/JQV-QIZ-0004_tablet_768w.webp"
      : "/api/media/derived/webp/environments/JQV-ENV-0007_tablet_768w.webp";
  }
  if (cat.includes("философ") || cat.includes("лит") || cat.includes("религ") || cat.includes("мысл")) {
    return "/api/media/derived/webp/illustrations/JQV-ILL-0004_tablet_768w.webp";
  }
  if (cat.includes("математ") || cat.includes("физик") || cat.includes("астроном") || cat.includes("наук")) {
    if (era === "Древний мир" || era === "Средние века" || era === "Раннее Новое время") {
      return "/api/media/derived/webp/quiz_illustrations/JQV-QIZ-0003_tablet_768w.webp";
    }
    if (era === "XX век") {
      return "/api/media/derived/webp/illustrations/JQV-ILL-0003_tablet_768w.webp";
    }
  }
  return ERA_BACKDROP[era] ?? "/api/media/derived/webp/mystery_backgrounds/JQV-MYS-0001_tablet_768w.webp";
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
  // "tile" = catalog card: square on phones (2-column grid), 4:3 from sm up.
  const aspectClass =
    size === "hero"
      ? "aspect-[4/3] sm:aspect-[4/5] max-h-[440px]"
      : size === "thumb"
        ? "aspect-square"
        : size === "tile"
          ? "aspect-square sm:aspect-[4/3]"
          : "aspect-[4/3]";
  const radius = size === "thumb" ? "rounded-xl" : size === "tile" ? "rounded-xl sm:rounded-2xl" : "rounded-2xl";
  const isRare = cardRarity === "Архивная редкость" || cardRarity === "Эпическая";

  if (visual) {
    const imgSrc =
      size === "hero" ? (visual.src ?? visual.mobileSrc) : size === "thumb" ? visual.thumbSrc : visual.mobileSrc;

    return (
      <div
        className={`overflow-hidden ${radius} bg-[#ece4d3] ${
          isRare && size !== "thumb"
            ? "foil-rare-ring ring-1 ring-amber-400/50"
            : "ring-1 ring-[var(--color-ink)]/[0.08]"
        }`}
      >
        <div className={`card-sheen relative w-full overflow-hidden ${aspectClass}`}>
          {/* multiply blends white scan backgrounds into warm paper → uniform archival look */}
          <img
            src={imgSrc}
            alt={fullName}
            loading={size === "hero" ? "eager" : "lazy"}
            className="img-zoom h-full w-full object-cover object-top mix-blend-multiply"
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-[#0f1d30]/50 via-[#0f1d30]/15 to-transparent" />
          {size !== "thumb" && (
            <span
              title={
                visual.isAiReconstruction
                  ? "Художественная AI-реконструкция, не историческая фотография"
                  : "Подлинный архивный материал"
              }
              className={`absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold tracking-wide shadow-sm backdrop-blur-md ${
                visual.isAiReconstruction
                  ? "border border-amber-300/30 bg-amber-950/75 text-amber-100"
                  : "border border-white/60 bg-white/90 text-[var(--color-ink)]"
              }`}
            >
              {visual.isAiReconstruction ? (
                <>
                  <Sparkles className="h-3 w-3 text-amber-300" />
                  {size === "tile" ? (
                    <>
                      <span className="sm:hidden">AI</span>
                      <span className="hidden sm:inline">AI-реконструкция</span>
                    </>
                  ) : (
                    "AI-реконструкция"
                  )}
                </>
              ) : (
                <>
                  <Landmark className="h-3 w-3 text-[var(--color-brass-dark)]" />
                  Архив
                </>
              )}
            </span>
          )}
        </div>

        {showAttribution && visual.title && (
          <>
            {/* Phones/tablets: keep the credit one tap away so the name and
                biography aren't pushed below the fold by licence text. */}
            <details className="group border-t border-[var(--color-border-warm)] bg-white text-[11px] leading-snug text-[var(--color-ink-muted)] lg:hidden">
              <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-2 px-3.5 py-2 font-medium [&::-webkit-details-marker]:hidden">
                <span className="truncate">Источник изображения · {visual.license}</span>
                <span aria-hidden="true" className="shrink-0 transition-transform group-open:rotate-180">▾</span>
              </summary>
              <div className="px-3.5 pb-2.5">
                <div className="font-medium text-[var(--color-ink)] [overflow-wrap:anywhere]">{visual.title}</div>
                <div className="mt-0.5 [overflow-wrap:anywhere]">
                  {visual.sourceOrModel} · {visual.author}
                </div>
              </div>
            </details>
            <div className="hidden border-t border-[var(--color-border-warm)] bg-white px-3.5 py-2.5 text-[11px] leading-snug text-[var(--color-ink-muted)] lg:block">
              <div className="font-medium text-[var(--color-ink)] [overflow-wrap:anywhere]">
                {visual.title}
              </div>
              <div className="mt-0.5">
                {visual.sourceOrModel} · {visual.author} ·{" "}
                <span className="font-medium">{visual.license}</span>
              </div>
            </div>
          </>
        )}
      </div>
    );
  }

  // Rich illustrated archival era & discipline plate for personalities without individual portraits
  const accent = ERA_ACCENT[era] ?? "#d89b32";
  const backdropUrl = pickContextualBackdrop(era, primaryCategory);

  return (
    <div
      className={`card-sheen relative flex w-full flex-col items-center justify-center overflow-hidden ${radius} bg-[#0e1b2e] text-center ${aspectClass} ${
        isRare && size !== "thumb" ? "foil-rare-ring" : "ring-1 ring-white/10"
      }`}
    >
      {/* Contextual historical engraving / artifact backdrop */}
      <img
        src={backdropUrl}
        alt=""
        loading="lazy"
        aria-hidden="true"
        className="img-zoom pointer-events-none absolute inset-0 h-full w-full object-cover opacity-[0.34] saturate-[0.85]"
      />
      {/* Warm museum vignette + era spotlight */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(110% 85% at 50% 10%, ${accent}48, rgba(12, 23, 38, 0.72) 62%, rgba(10, 18, 31, 0.92) 100%)`,
        }}
        aria-hidden="true"
      />

      {/* Double archival filigree border */}
      {size !== "thumb" && (
        <div
          className="pointer-events-none absolute inset-2.5 rounded-xl border"
          style={{ borderColor: `${accent}66` }}
          aria-hidden="true"
        />
      )}

      {/* Foil Monogram Medallion */}
      <div
        className={`relative flex items-center justify-center rounded-full border border-white/30 font-display font-bold text-white backdrop-blur-xs ${
          size === "thumb"
            ? "h-10 w-10 text-sm"
            : size === "tile"
              ? "h-12 w-12 text-lg sm:h-16 sm:w-16 sm:text-2xl"
              : "h-16 w-16 text-2xl"
        }`}
        style={{
          background: `linear-gradient(145deg, ${accent}, ${accent}bb)`,
          boxShadow: isRare
            ? `0 0 0 4px ${accent}40, 0 12px 32px -6px ${accent}`
            : `0 0 0 4px ${accent}2b, 0 8px 20px -6px rgba(0,0,0,0.6)`,
        }}
      >
        {getInitials(fullName)}
      </div>

      {size !== "thumb" && (
        <>
          <div
            className="relative mt-2.5 max-w-[85%] truncate rounded-full bg-black/35 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.16em] backdrop-blur-xs"
            style={{ color: "#fde68a" }}
          >
            {era}
          </div>
          <div className="relative mt-1 line-clamp-1 max-w-[85%] text-[11px] font-medium text-white/80 drop-shadow-xs">
            {primaryCategory}
          </div>
          <span
            className={`pointer-events-none absolute bottom-2.5 left-2.5 items-center gap-1 rounded-full border border-white/15 bg-slate-950/60 px-2 py-0.5 text-[9.5px] font-medium text-amber-100/85 backdrop-blur-md ${
              size === "tile" ? "hidden sm:inline-flex" : "inline-flex"
            }`}
          >
            <Compass className="h-2.5 w-2.5 text-amber-300" />
            Гравюра эпохи
          </span>
        </>
      )}
    </div>
  );
}
