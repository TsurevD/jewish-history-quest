"use client";

import { useEffect, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import {
  isSoundMuted,
  subscribeSoundMuted,
  toggleSoundMuted,
} from "@/lib/sound-effects";

export function SoundToggleButton({ compact = false }: { compact?: boolean }) {
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    setMuted(isSoundMuted());
    return subscribeSoundMuted(setMuted);
  }, []);

  return (
    <button
      type="button"
      onClick={() => setMuted(toggleSoundMuted())}
      className={`btn-tactile inline-flex items-center justify-center gap-1.5 rounded-full border transition ${
        muted
          ? "border-[var(--color-border-warm)] bg-white/80 text-[var(--color-ink-muted)] hover:border-[var(--color-brass)] hover:text-[var(--color-ink)]"
          : "border-[var(--color-border-warm)] bg-white text-[var(--color-ink)] hover:border-[var(--color-brass)]"
      } ${compact ? "h-9 w-9" : "h-9 px-3 text-xs font-semibold"}`}
      title={muted ? "Включить звуковые эффекты" : "Выключить звуковые эффекты"}
      aria-label={muted ? "Включить звуковые эффекты" : "Выключить звуковые эффекты"}
      aria-pressed={!muted}
    >
      {muted ? (
        <VolumeX className="h-3.5 w-3.5 text-[var(--color-ink-muted)]" />
      ) : (
        <Volume2 className="h-3.5 w-3.5 text-[var(--color-brass-dark)]" />
      )}
      {!compact && <span className="hidden sm:inline">{muted ? "Без звука" : "Звук"}</span>}
    </button>
  );
}
