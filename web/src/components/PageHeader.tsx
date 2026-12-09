import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

interface PageHeaderProps {
  eyebrow: string;
  title: string;
  description?: string;
  icon?: LucideIcon;
  actions?: ReactNode;
  stats?: Array<{ value: string | number; label: string }>;
  backdropSrc?: string;
}

/** Consistent editorial header used across all inner pages, with atmospheric archival artwork. */
export function PageHeader({
  eyebrow,
  title,
  description,
  icon: Icon,
  actions,
  stats,
  backdropSrc = "/api/media/derived/webp/environments/JQV-ENV-0002_tablet_768w.webp",
}: PageHeaderProps) {
  return (
    <header className="relative overflow-hidden border-b border-[var(--color-border-warm)] bg-[var(--color-parchment)]">
      {/* Subtle blended archival engraving / panorama on right edge */}
      {backdropSrc && (
        <div
          className="pointer-events-none absolute inset-y-0 right-0 hidden w-[55%] opacity-[0.17] mix-blend-multiply sm:block [mask-image:radial-gradient(85%_110%_at_80%_45%,#000_20%,transparent_80%)]"
          aria-hidden="true"
        >
          <img
            src={backdropSrc}
            alt=""
            className="h-full w-full object-cover object-center"
          />
        </div>
      )}
      <div className="bg-dot-grid pointer-events-none absolute inset-0 opacity-60 [mask-image:linear-gradient(to_bottom,#000,transparent)]" />
      <div className="aurora-glow pointer-events-none absolute -right-20 -top-24 h-80 w-80 rounded-full bg-[var(--color-brass)]/18 blur-3xl" />
      <div className="pointer-events-none absolute -left-24 bottom-0 h-56 w-56 rounded-full bg-amber-300/12 blur-3xl" />

      <div className="relative mx-auto flex max-w-7xl flex-col gap-3 px-4 pb-4 pt-4 sm:gap-6 sm:px-6 sm:pb-10 sm:pt-12 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--color-brass-dark)]">
            {Icon && (
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[var(--color-brass-soft)] ring-1 ring-[var(--color-brass)]/25">
                <Icon className="h-3.5 w-3.5" />
              </span>
            )}
            {eyebrow}
          </div>
          <h1 className="mt-2 font-display text-[1.75rem] font-bold leading-[1.12] text-[var(--color-ink)] sm:mt-3 sm:text-[2.75rem]">
            {title}
          </h1>
          {description && (
            <p className="mt-2 line-clamp-3 max-w-2xl text-sm leading-relaxed text-[var(--color-ink-muted)] sm:mt-3 sm:line-clamp-none sm:text-base">
              {description}
            </p>
          )}
        </div>

        {(stats || actions) && (
          // Phones: compact single-row stat chips so the page content (catalog,
          // map, album) starts above the fold; cards from sm up.
          <div className="flex flex-wrap items-end gap-1.5 sm:gap-3">
            {stats?.map((s) => (
              <div
                key={s.label}
                className="flex items-baseline gap-1 rounded-full border border-[var(--color-border-warm)] bg-white/85 px-2.5 py-0.5 shadow-[var(--shadow-card)] backdrop-blur-sm sm:block sm:min-w-[96px] sm:rounded-2xl sm:px-4 sm:py-2.5"
              >
                <div className="tabular-nums font-display text-[15px] font-bold text-[var(--color-ink)] sm:text-2xl">
                  {s.value}
                </div>
                <div className="whitespace-nowrap text-[10.5px] font-medium text-[var(--color-ink-muted)] sm:text-[11px]">
                  {s.label}
                </div>
              </div>
            ))}
            {actions}
          </div>
        )}
      </div>
    </header>
  );
}
