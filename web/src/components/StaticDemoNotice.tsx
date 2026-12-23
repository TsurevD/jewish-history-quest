import Link from "next/link";
import { Gamepad2, Home } from "lucide-react";

export function StaticDemoNotice({
  title,
  body,
}: {
  title: string;
  body: string;
}) {
  return (
    <div className="mx-auto max-w-xl px-4 py-16 text-center">
      <div className="rounded-3xl border border-[var(--color-border-warm)] bg-white p-8 shadow-[var(--shadow-card)] sm:p-10">
        <div className="text-xs font-semibold uppercase tracking-widest text-[var(--color-brass-dark)]">
          Статическое демо GitHub Pages
        </div>
        <h1 className="mt-3 font-display text-2xl font-bold text-[var(--color-ink)] sm:text-3xl">{title}</h1>
        <p className="mt-3 text-sm leading-relaxed text-[var(--color-ink-muted)]">{body}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            href="/play"
            className="btn-tactile inline-flex items-center gap-2 rounded-xl bg-[var(--color-ink)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-brass-dark)]"
          >
            <Gamepad2 className="h-4 w-4" />
            Играть в квиз
          </Link>
          <Link
            href="/"
            className="btn-tactile inline-flex items-center gap-2 rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)] px-5 py-2.5 text-sm font-semibold text-[var(--color-ink)] hover:bg-[var(--color-brass-soft)]"
          >
            <Home className="h-4 w-4" />
            На главную
          </Link>
        </div>
      </div>
    </div>
  );
}
