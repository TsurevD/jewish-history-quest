import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

interface PageHeaderProps {
  eyebrow: string;
  title: string;
  description?: string;
  icon?: LucideIcon;
  actions?: ReactNode;
  stats?: Array<{ value: string | number; label: string }>;
}

/** Consistent editorial header used across all inner pages. */
export function PageHeader({
  eyebrow,
  title,
  description,
  icon: Icon,
  actions,
  stats,
}: PageHeaderProps) {
  return (
    <header className="relative overflow-hidden border-b border-[var(--color-border-warm)] bg-[var(--color-parchment)]">
      <div className="bg-dot-grid pointer-events-none absolute inset-0 opacity-60 [mask-image:linear-gradient(to_bottom,#000,transparent)]" />
      <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[var(--color-brass)]/10 blur-3xl" />

      <div className="relative mx-auto flex max-w-7xl flex-col gap-4 px-4 pb-5 pt-5 sm:gap-6 sm:px-6 sm:pb-10 sm:pt-12 lg:flex-row lg:items-end lg:justify-between">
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
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--color-ink-muted)] sm:mt-3 sm:text-base">
              {description}
            </p>
          )}
        </div>

        {(stats || actions) && (
          <div className="flex flex-wrap items-end gap-2 sm:gap-3">
            {stats?.map((s) => (
              <div
                key={s.label}
                className="min-w-[88px] flex-1 rounded-2xl border border-[var(--color-border-warm)] bg-white/85 px-3 py-2 shadow-[var(--shadow-card)] backdrop-blur-sm sm:min-w-[96px] sm:flex-initial sm:px-4 sm:py-2.5"
              >
                <div className="tabular-nums font-display text-xl font-bold text-[var(--color-ink)] sm:text-2xl">
                  {s.value}
                </div>
                <div className="text-[11px] font-medium text-[var(--color-ink-muted)]">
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
