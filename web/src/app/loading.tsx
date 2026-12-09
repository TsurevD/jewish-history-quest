/**
 * Instant route-transition skeleton.
 *
 * Every page here is dynamic, and /personalities, /map and /collection stream
 * ~2.4 MB of RSC data. Without a loading boundary a tap on a phone gave no
 * visible feedback for 1–5 s, so it looked as if only the light pages (e.g. the
 * Кабинет) "opened". Next prefetches this boundary for visible links, so the
 * skeleton shows the moment a link is tapped.
 */
export default function Loading() {
  return (
    <div data-route-loading="" role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Загружаем раздел…</span>
      <div className="route-progress" aria-hidden="true" />
      <div className="border-b border-[var(--color-border-warm)]/60 bg-[var(--color-parchment)]/60">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12">
          <div className="skeleton h-3 w-40 rounded-full" />
          <div className="skeleton mt-4 h-8 w-3/4 max-w-md rounded-xl sm:h-10" />
          <div className="skeleton mt-3 h-4 w-full max-w-xl rounded-full" />
          <div className="skeleton mt-2 h-4 w-2/3 max-w-lg rounded-full" />
        </div>
      </div>
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-4 px-4 py-8 sm:grid-cols-2 sm:px-6 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="skeleton h-32 rounded-3xl sm:h-40" />
        ))}
      </div>
    </div>
  );
}
