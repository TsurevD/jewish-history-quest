"use client";

// ============================================================================
// Procedural Web Audio API Sound Engine (0 KB external assets, SSR-safe)
// Warm museum/archival acoustic palette with persisted mute state.
// ============================================================================

const STORAGE_KEY = "jhq_sound_muted";
const EVENT_NAME = "jhq-sound-change";

let sharedCtx: AudioContext | null = null;
let unlockBound = false;

function ensureUnlockListeners(): void {
  if (unlockBound || typeof window === "undefined") return;
  unlockBound = true;
  const unlock = () => {
    if (sharedCtx && sharedCtx.state === "suspended" && !isSoundMuted()) {
      sharedCtx.resume().catch(() => {});
    }
  };
  window.addEventListener("pointerdown", unlock, { passive: true });
  window.addEventListener("keydown", unlock, { passive: true });
}

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (isSoundMuted()) return null;
  ensureUnlockListeners();
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedCtx) {
    try {
      sharedCtx = new AudioCtx();
    } catch {
      return null;
    }
  }
  return sharedCtx;
}

function withRunningAudioContext(fn: (ctx: AudioContext) => void): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === "running") {
    fn(ctx);
    return;
  }
  if (ctx.state === "suspended") {
    const requestedAt = Date.now();
    ctx
      .resume()
      .then(() => {
        // Play only if unlocked immediately by the active user gesture (<150ms);
        // drops stale background timer ticks so they never burst simultaneously on next tap.
        if (!isSoundMuted() && ctx.state === "running" && Date.now() - requestedAt <= 150) {
          fn(ctx);
        }
      })
      .catch(() => {});
  }
}

export function isSoundMuted(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function setSoundMuted(muted: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, muted ? "1" : "0");
    window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: { muted } }));
  } catch {
    // ignore storage restrictions
  }
}

export function toggleSoundMuted(): boolean {
  const next = !isSoundMuted();
  setSoundMuted(next);
  if (!next) {
    playClickSound();
  }
  return next;
}

export function subscribeSoundMuted(cb: (muted: boolean) => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = (e: Event) => {
    const detail = (e as CustomEvent<{ muted: boolean }>).detail;
    cb(detail ? detail.muted : isSoundMuted());
  };
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) cb(isSoundMuted());
  };
  window.addEventListener(EVENT_NAME, handler);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVENT_NAME, handler);
    window.removeEventListener("storage", onStorage);
  };
}

function scheduleTone(
  ctx: AudioContext,
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  gainPeak: number,
  type: OscillatorType = "triangle"
) {
  const now = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.001, gainPeak), now + 0.014);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

export function playClickSound(): void {
  withRunningAudioContext((ctx) => {
    scheduleTone(ctx, 540, 0, 0.045, 0.05, "sine");
  });
}

export function playHintSound(): void {
  withRunningAudioContext((ctx) => {
    scheduleTone(ctx, 784, 0, 0.16, 0.08, "sine"); // G5
    scheduleTone(ctx, 1174.66, 0.07, 0.24, 0.07, "triangle"); // D6
  });
}

export function playCorrectSound(streak = 1): void {
  withRunningAudioContext((ctx) => {
    // Subtle pitch lift on consecutive streaks (up to +5 semitones)
    const shift = Math.pow(2, Math.min(Math.max(0, streak - 1), 5) / 12);
    scheduleTone(ctx, 523.25 * shift, 0, 0.18, 0.11, "triangle"); // C5
    scheduleTone(ctx, 659.25 * shift, 0.06, 0.22, 0.11, "triangle"); // E5
    scheduleTone(ctx, 783.99 * shift, 0.12, 0.3, 0.12, "sine"); // G5
  });
}

export function playWrongSound(): void {
  withRunningAudioContext((ctx) => {
    scheduleTone(ctx, 246.94, 0, 0.18, 0.09, "triangle"); // B3
    scheduleTone(ctx, 196.0, 0.09, 0.28, 0.09, "sine"); // G3
  });
}

export function playCardUnlockSound(rarity?: string): void {
  withRunningAudioContext((ctx) => {
    const isRare = rarity === "Эпическая" || rarity === "Архивная редкость";
    const notes = isRare
      ? [587.33, 739.99, 880.0, 1174.66, 1479.98] // D major shimmering fifth-octave flourish
      : [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      scheduleTone(ctx, freq, i * 0.065, 0.34, isRare ? 0.11 : 0.09, "sine");
    });
  });
}

export function playVictorySound(): void {
  withRunningAudioContext((ctx) => {
    const fanfare: Array<[number, number, number]> = [
      [523.25, 0.0, 0.16],
      [659.25, 0.11, 0.16],
      [783.99, 0.22, 0.2],
      [1046.5, 0.34, 0.45],
    ];
    for (const [freq, start, dur] of fanfare) {
      scheduleTone(ctx, freq, start, dur, 0.12, "triangle");
    }
  });
}

export function playTickSound(urgent = false): void {
  withRunningAudioContext((ctx) => {
    scheduleTone(ctx, urgent ? 880 : 660, 0, 0.05, urgent ? 0.075 : 0.04, "sine");
  });
}
