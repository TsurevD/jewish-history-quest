import { rulesFor } from "@/lib/game-mode-rules";

export function GameRulesNote({ mode }: { mode: string }) {
  const rules = rulesFor(mode);
  return (
    <p className="rounded-2xl border border-[var(--color-border-warm)] bg-white px-4 py-3 text-base leading-relaxed text-[var(--color-ink)]">
      <span className="font-semibold">{rules.plainName}. </span>
      {rules.rules}
    </p>
  );
}
