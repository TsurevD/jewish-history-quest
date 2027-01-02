const SOUND_KEY = "jhq_qn_sound";

export function readQuizNightSound() {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(SOUND_KEY) !== "0";
  } catch {
    return true;
  }
}

export function writeQuizNightSound(on: boolean) {
  try {
    window.localStorage.setItem(SOUND_KEY, on ? "1" : "0");
  } catch {
    // ignore
  }
}

export function playQuizNightCue(kind: "join" | "reveal" | "tick" | "win") {
  if (typeof window === "undefined" || !readQuizNightSound()) return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;
  const ctx = new AudioCtx();
  const now = ctx.currentTime;
  const tone = (freq: number, start: number, duration: number, gainVal = 0.08) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now + start);
    gain.gain.setValueAtTime(0.001, now + start);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + start + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + start);
    osc.stop(now + start + duration + 0.02);
  };
  if (kind === "join") tone(523.25, 0, 0.18);
  if (kind === "tick") tone(880, 0, 0.08, 0.05);
  if (kind === "reveal") {
    tone(392, 0, 0.16);
    tone(523.25, 0.12, 0.22);
  }
  if (kind === "win") {
    tone(523.25, 0, 0.16);
    tone(659.25, 0.14, 0.16);
    tone(783.99, 0.28, 0.28);
  }
}
