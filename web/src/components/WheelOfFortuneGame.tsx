"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Heart,
  Loader2,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
} from "lucide-react";
import {
  RUSSIAN_ALPHABET,
  WHEEL_DOUBLE_MAX_GAIN,
  WHEEL_LIVES_PER_ROUND,
  WHEEL_SECTORS,
  WHEEL_SECTOR_ANGLE,
} from "@/lib/wheel-sectors";
import {
  playCardUnlockSound,
  playClickSound,
  playCorrectSound,
  playHintSound,
  playTickSound,
  playVictorySound,
  playWrongSound,
} from "@/lib/sound-effects";
import { gaEvent } from "@/lib/gtag";

// ---------------------------------------------------------------------------
// Types mirrored from the server (no secret fields are ever present here)
// ---------------------------------------------------------------------------

type Phase = "spin" | "letter" | "plus" | "round_over" | "finished";
type RoundStatus = "playing" | "won" | "lost";

interface ClientState {
  sessionId: string;
  status: "active" | "completed";
  phase: Phase;
  roundIndex: number;
  totalRounds: number;
  totalScore: number;
  roundsWon: number;
  pendingSector: number | null;
  lastSector: number | null;
  round: {
    board: Array<string | null>;
    length: number;
    hint: { profession: string; era: string; lifespan: string; category: string; achievement: string };
    guessedLetters: string[];
    wrongLetters: string[];
    lives: number;
    maxLives: number;
    roundScore: number;
    status: RoundStatus;
    solvedBy: "letters" | "word" | null;
    reveal: { answer: string; fullName: string; personId: string; cardRarity: string } | null;
  };
  history: Array<{ status: RoundStatus; roundScore: number; fullName: string | null; personId: string | null }>;
}

interface ActionEvent {
  type: string;
  sectorIndex?: number;
  letter?: string;
  count?: number;
  points?: number;
  unlockedCard?: { personId: string; personName: string; rarity: string; isNew: boolean } | null;
}

type Message = { tone: "info" | "good" | "bad" | "gold"; text: string };

const STORAGE_KEY = "jhq_wheel_session";

const ERROR_TEXT: Record<string, string> = {
  PHASE_MISMATCH: "Сейчас это действие недоступно — обновляем состояние игры.",
  LETTER_ALREADY_USED: "Эта буква уже называлась.",
  INVALID_LETTER: "Нужна одна русская буква.",
  INVALID_WORD: "Введите слово русскими буквами.",
  POSITION_ALREADY_OPEN: "Эта клетка уже открыта.",
  SESSION_NOT_ACTIVE: "Игра уже завершена.",
  SESSION_FORBIDDEN: "Эта игра принадлежит другому игроку.",
  SESSION_NOT_FOUND: "Игра не найдена — начните новую.",
  NO_WHEEL_CONTENT: "Нет опубликованных личностей для игры.",
  NO_HARD_WHEEL_CONTENT: "Недостаточно сложных личностей для финала месяца.",
  MONTHLY_WHEEL_CLOSED: "Поле чудес месяца сейчас закрыто.",
  MONTHLY_WHEEL_ALREADY_PLAYED: "Попытка этого месяца уже использована.",
  AUTH_REQUIRED: "Войдите в аккаунт, чтобы сыграть финал месяца.",
};

function plural(n: number, one: string, few: string, many: string) {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

function sectorDescription(index: number): string {
  const s = WHEEL_SECTORS[index];
  switch (s.kind) {
    case "points":
      return `Сектор ${s.value} очков! Назовите букву.`;
    case "double":
      return "Сектор «×2»! Угадаете букву — очки раунда удвоятся.";
    case "plus":
      return "Сектор «Плюс»! Откройте любую клетку на табло.";
    case "bankrupt":
      return "Банкрот! Очки этого раунда сгорели.";
    case "zero":
      return "Сектор «0» — переход хода. Минус одна жизнь.";
  }
}

// ---------------------------------------------------------------------------
// Wheel geometry
// ---------------------------------------------------------------------------

const SIZE = 340;
const R = 160;
const C = SIZE / 2;

function polar(angleDeg: number, radius: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: C + radius * Math.cos(rad), y: C + radius * Math.sin(rad) };
}

function sectorPath(i: number) {
  const a0 = i * WHEEL_SECTOR_ANGLE;
  const a1 = a0 + WHEEL_SECTOR_ANGLE;
  const p0 = polar(a0, R);
  const p1 = polar(a1, R);
  return `M ${C} ${C} L ${p0.x} ${p0.y} A ${R} ${R} 0 0 1 ${p1.x} ${p1.y} Z`;
}

const easeOutQuart = (t: number) => 1 - Math.pow(1 - t, 4);

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function WheelOfFortuneGame() {
  const [state, setState] = useState<ClientState | null>(null);
  const [booting, setBooting] = useState(true);
  const [busy, setBusy] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [wordInput, setWordInput] = useState("");
  const [confirmWord, setConfirmWord] = useState(false);
  const [unlocked, setUnlocked] = useState<ActionEvent["unlockedCard"]>(null);
  const [flashIdx, setFlashIdx] = useState<number[]>([]);
  const [rotation, setRotation] = useState(0);

  const rotationRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const lastTickRef = useRef(0);
  const dragRef = useRef<{
    active: boolean;
    startPointerAngle: number;
    startRotation: number;
    samples: Array<{ t: number; rot: number }>;
    moved: boolean;
  } | null>(null);
  const wheelRef = useRef<SVGSVGElement | null>(null);
  const completedTrackedRef = useRef<string | null>(null);

  const applyRotation = useCallback((deg: number) => {
    const prev = rotationRef.current;
    rotationRef.current = deg;
    setRotation(deg);
    // Tick whenever a sector boundary passes under the pointer.
    if (Math.floor(prev / WHEEL_SECTOR_ANGLE) !== Math.floor(deg / WHEEL_SECTOR_ANGLE)) {
      const now = performance.now();
      if (now - lastTickRef.current > 45) {
        lastTickRef.current = now;
        playTickSound(false);
      }
    }
  }, []);

  useEffect(() => () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
  }, []);

  // -------------------------------------------------------------------------
  // Networking
  // -------------------------------------------------------------------------

  const startNewGame = useCallback(async (monthlyHard = false) => {
    setBusy(true);
    setError(null);
    setUnlocked(null);
    setMessage(null);
    setWordInput("");
    setConfirmWord(false);
    try {
      const res = await fetch("/api/wheel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ monthlyHard }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "UNKNOWN");
      setState(data as ClientState);
      gaEvent("game_started", {
        game_mode: "wheel",
        session_id: data.sessionId,
        planned_questions: data.totalRounds,
      });
      try {
        localStorage.setItem(STORAGE_KEY, data.sessionId);
      } catch {}
      setMessage({ tone: "info", text: "Раунд 1. Крутите барабан!" });
      playClickSound();
      // On phones the start button sits below the fold — bring the wheel into view.
      window.setTimeout(() => {
        document.getElementById("wheel-game-top")?.scrollIntoView({
          behavior: prefersReducedMotion() ? "auto" : "smooth",
          block: "start",
        });
      }, 60);
    } catch (e) {
      const code = e instanceof Error ? e.message : "UNKNOWN";
      setError(ERROR_TEXT[code] ?? "Не удалось начать игру. Попробуйте ещё раз.");
    } finally {
      setBusy(false);
    }
  }, []);

  // Resume an unfinished game after reload.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      let saved: string | null = null;
      try {
        saved = localStorage.getItem(STORAGE_KEY);
      } catch {}
      if (saved) {
        try {
          const res = await fetch(`/api/wheel/${encodeURIComponent(saved)}`, { cache: "no-store" });
          if (res.ok) {
            const data = (await res.json()) as ClientState;
            if (!cancelled && data.status === "active") {
              if (data.lastSector !== null) {
                const deg = -(data.lastSector * WHEEL_SECTOR_ANGLE + WHEEL_SECTOR_ANGLE / 2);
                rotationRef.current = deg;
                setRotation(deg);
              }
              setState(data);
              setMessage({ tone: "info", text: "Продолжаем вашу игру." });
            }
          }
        } catch {}
      }
      if (!cancelled) setBooting(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const refreshState = useCallback(async (sessionId: string) => {
    try {
      const res = await fetch(`/api/wheel/${encodeURIComponent(sessionId)}`, { cache: "no-store" });
      if (res.ok) setState((await res.json()) as ClientState);
    } catch {}
  }, []);

  const sendAction = useCallback(
    async (action: Record<string, unknown>): Promise<{ state: ClientState; events: ActionEvent[] } | null> => {
      if (!state) return null;
      setBusy(true);
      setError(null);
      try {
        const res = await fetch(`/api/wheel/${encodeURIComponent(state.sessionId)}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(action),
        });
        const data = await res.json();
        if (!res.ok) {
          const code = data.error ?? "UNKNOWN";
          setError(ERROR_TEXT[code] ?? "Что-то пошло не так. Попробуйте ещё раз.");
          if (code === "PHASE_MISMATCH" || code === "LETTER_ALREADY_USED") {
            await refreshState(state.sessionId);
          }
          return null;
        }
        return data as { state: ClientState; events: ActionEvent[] };
      } catch {
        setError("Нет связи с сервером. Проверьте подключение.");
        return null;
      } finally {
        setBusy(false);
      }
    },
    [state, refreshState]
  );

  // -------------------------------------------------------------------------
  // Outcome presentation
  // -------------------------------------------------------------------------

  const presentEvents = useCallback((prev: ClientState, next: ClientState, events: ActionEvent[]) => {
    const roundEnd = events.find((e) => e.type === "round_won" || e.type === "round_lost");
    const hit = events.find((e) => e.type === "letter_hit");
    const miss = events.find((e) => e.type === "letter_miss");
    const plus = events.find((e) => e.type === "plus_opened");
    const word = events.find((e) => e.type === "word_correct" || e.type === "word_wrong");
    const spin = events.find((e) => e.type === "spin");

    // GA4: letter / word guesses, round results and unlocked cards.
    const gaBase = { game_mode: "wheel", session_id: next.sessionId, round_index: prev.roundIndex + 1 };
    if (hit || miss) {
      gaEvent("question_answered", {
        ...gaBase,
        answer_type: "letter",
        is_correct: Boolean(hit),
        answer_result: hit ? "correct" : "wrong",
        points_awarded: hit?.points ?? 0,
      });
    }
    if (word) {
      gaEvent("question_answered", {
        ...gaBase,
        answer_type: "word",
        is_correct: word.type === "word_correct",
        answer_result: word.type === "word_correct" ? "correct" : "wrong",
      });
    }
    if (roundEnd) {
      gaEvent("wheel_round_completed", {
        ...gaBase,
        round_result: roundEnd.type === "round_won" ? "won" : "lost",
        points_awarded: roundEnd.points ?? 0,
        person_id: next.round.reveal?.personId,
      });
      if (roundEnd.unlockedCard?.isNew) {
        gaEvent("card_unlocked", {
          game_mode: "wheel",
          person_id: roundEnd.unlockedCard.personId,
          card_rarity: roundEnd.unlockedCard.rarity,
        });
      }
    }

    // Highlight newly opened tiles.
    const newly: number[] = [];
    next.round.board.forEach((ch, i) => {
      if (ch && !prev.round.board[i] && next.roundIndex === prev.roundIndex) newly.push(i);
    });
    if (newly.length) {
      setFlashIdx(newly);
      window.setTimeout(() => setFlashIdx([]), 1100);
    }

    if (roundEnd) {
      const won = roundEnd.type === "round_won";
      const name = next.round.reveal?.fullName ?? "";
      if (won) {
        setMessage({
          tone: "gold",
          text: `Вы угадали! Это ${name}. +${roundEnd.points ?? 0} очков.`,
        });
        if (next.phase === "finished") playVictorySound();
        else playCorrectSound(3);
      } else {
        setMessage({
          tone: "bad",
          text: word?.type === "word_wrong" ? `Неверно! Загадан(а) ${name}.` : `Жизни закончились. Загадан(а) ${name}.`,
        });
        playWrongSound();
      }
      if (roundEnd.unlockedCard) {
        setUnlocked(roundEnd.unlockedCard);
        window.setTimeout(() => playCardUnlockSound(roundEnd.unlockedCard?.rarity), 450);
      }
      return;
    }

    if (hit) {
      setMessage({
        tone: "good",
        text: `Есть такая буква — «${hit.letter}»! ${hit.count} ${plural(hit.count ?? 0, "клетка", "клетки", "клеток")}, +${hit.points} очков. Крутите дальше!`,
      });
      playCorrectSound(Math.min(4, hit.count ?? 1));
      return;
    }
    if (miss) {
      setMessage({ tone: "bad", text: `Нет буквы «${miss.letter}». Минус жизнь — крутите снова.` });
      playWrongSound();
      return;
    }
    if (plus) {
      setMessage({ tone: "good", text: `Открыта буква «${plus.letter}». Крутите барабан!` });
      playHintSound();
      return;
    }
    if (spin && typeof spin.sectorIndex === "number") {
      const s = WHEEL_SECTORS[spin.sectorIndex];
      setMessage({
        tone: s.kind === "bankrupt" || s.kind === "zero" ? "bad" : s.kind === "points" ? "info" : "gold",
        text: sectorDescription(spin.sectorIndex),
      });
      if (s.kind === "bankrupt" || s.kind === "zero") playWrongSound();
      else if (s.kind !== "points") playHintSound();
    }
  }, []);

  // -------------------------------------------------------------------------
  // Spin animation (server picks the sector; client only animates to it)
  // -------------------------------------------------------------------------

  const animateTo = useCallback(
    (sectorIndex: number, onDone: () => void) => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      const start = rotationRef.current;
      const jitter = (Math.random() - 0.5) * WHEEL_SECTOR_ANGLE * 0.6;
      const wheelAngleUnderPointer = sectorIndex * WHEEL_SECTOR_ANGLE + WHEEL_SECTOR_ANGLE / 2 + jitter;
      const targetMod = (((-wheelAngleUnderPointer) % 360) + 360) % 360;
      const startMod = ((start % 360) + 360) % 360;
      const delta = (targetMod - startMod + 360) % 360;
      const reduced = prefersReducedMotion();
      const turns = reduced ? 1 : 5;
      const end = start + turns * 360 + delta;
      const duration = reduced ? 700 : 4200;
      const t0 = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - t0) / duration);
        applyRotation(start + (end - start) * easeOutQuart(t));
        if (t < 1) {
          rafRef.current = requestAnimationFrame(step);
        } else {
          rafRef.current = null;
          onDone();
        }
      };
      rafRef.current = requestAnimationFrame(step);
    },
    [applyRotation]
  );

  // On the single-column (< lg) layout the drum and the board/keyboard do not
  // fit on one phone screen, so bring the relevant part into view.
  const scrollToOnMobile = useCallback((id: string, block: ScrollLogicalPosition) => {
    if (typeof window === "undefined" || window.matchMedia("(min-width: 1024px)").matches) return;
    window.requestAnimationFrame(() => {
      const el = document.getElementById(id);
      if (!el) return;
      const r = el.getBoundingClientRect();
      const inView = block === "start" ? r.top >= 56 && r.top <= window.innerHeight * 0.45 : r.top >= 56 && r.bottom <= window.innerHeight;
      if (!inView) el.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block });
    });
  }, []);

  const spin = useCallback(async () => {
    if (!state || state.phase !== "spin" || busy || spinning) return;
    setSpinning(true);
    setMessage({ tone: "info", text: "Барабан крутится…" });
    setConfirmWord(false);
    const prev = state;
    const result = await sendAction({ type: "spin" });
    if (!result) {
      setSpinning(false);
      return;
    }
    const spinEvt = result.events.find((e) => e.type === "spin");
    if (typeof spinEvt?.sectorIndex === "number") {
      const sector = WHEEL_SECTORS[spinEvt.sectorIndex];
      gaEvent("wheel_spin", {
        game_mode: "wheel",
        session_id: prev.sessionId,
        round_index: prev.roundIndex + 1,
        sector_kind: sector?.kind,
        sector_value: sector?.kind === "points" ? sector.value : undefined,
      });
    }
    if (typeof spinEvt?.sectorIndex !== "number") {
      setState(result.state);
      setSpinning(false);
      return;
    }
    animateTo(spinEvt.sectorIndex, () => {
      setSpinning(false);
      setState(result.state);
      presentEvents(prev, result.state, result.events);
      if (result.state.phase === "letter" || result.state.phase === "plus") {
        scrollToOnMobile("wheel-board-column", "start");
      }
    });
  }, [state, busy, spinning, sendAction, animateTo, presentEvents, scrollToOnMobile]);

  const guessLetter = useCallback(
    async (letter: string) => {
      if (!state || state.phase !== "letter" || busy || spinning) return;
      if (state.round.guessedLetters.includes(letter) || state.round.wrongLetters.includes(letter)) return;
      const prev = state;
      const result = await sendAction({ type: "letter", letter });
      if (!result) return;
      setState(result.state);
      presentEvents(prev, result.state, result.events);
    },
    [state, busy, spinning, sendAction, presentEvents]
  );

  const openPosition = useCallback(
    async (position: number) => {
      if (!state || state.phase !== "plus" || busy || spinning) return;
      const prev = state;
      const result = await sendAction({ type: "open", position });
      if (!result) return;
      setState(result.state);
      presentEvents(prev, result.state, result.events);
    },
    [state, busy, spinning, sendAction, presentEvents]
  );

  const submitWord = useCallback(async () => {
    if (!state || busy || spinning) return;
    if (state.phase !== "spin" && state.phase !== "letter") return;
    const cleaned = wordInput.trim();
    if (!cleaned) return;
    if (!confirmWord) {
      setConfirmWord(true);
      return;
    }
    const prev = state;
    const result = await sendAction({ type: "word", word: cleaned });
    setConfirmWord(false);
    if (!result) return;
    setWordInput("");
    setState(result.state);
    presentEvents(prev, result.state, result.events);
  }, [state, busy, spinning, wordInput, confirmWord, sendAction, presentEvents]);

  const nextRound = useCallback(async () => {
    if (!state || state.phase !== "round_over" || busy) return;
    const result = await sendAction({ type: "next" });
    if (!result) return;
    setUnlocked(null);
    setWordInput("");
    setConfirmWord(false);
    setState(result.state);
    setMessage({ tone: "info", text: `Раунд ${result.state.roundIndex + 1}. Крутите барабан!` });
    playClickSound();
  }, [state, busy, sendAction]);

  // Clear the saved session once the game is completed.
  useEffect(() => {
    if (state?.status === "completed") {
      if (completedTrackedRef.current !== state.sessionId) {
        completedTrackedRef.current = state.sessionId;
        gaEvent("game_completed", {
          game_mode: "wheel",
          session_id: state.sessionId,
          score: state.totalScore,
          correct_answers: state.roundsWon,
          planned_questions: state.totalRounds,
        });
      }
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {}
    }
  }, [state?.status]);

  // -------------------------------------------------------------------------
  // Drag / flick to spin
  // -------------------------------------------------------------------------

  const pointerAngle = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = (e.currentTarget ?? wheelRef.current)?.getBoundingClientRect();
    if (!rect) return 0;
    const x = e.clientX - (rect.left + rect.width / 2);
    const y = e.clientY - (rect.top + rect.height / 2);
    return (Math.atan2(y, x) * 180) / Math.PI;
  };

  const canSpin = !!state && state.phase === "spin" && !busy && !spinning;

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!canSpin) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    dragRef.current = {
      active: true,
      startPointerAngle: pointerAngle(e),
      startRotation: rotationRef.current,
      samples: [{ t: performance.now(), rot: rotationRef.current }],
      moved: false,
    };
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const d = dragRef.current;
    if (!d?.active) return;
    let diff = pointerAngle(e) - d.startPointerAngle;
    if (diff > 180) diff -= 360;
    if (diff < -180) diff += 360;
    if (Math.abs(diff) > 2) d.moved = true;
    const rot = d.startRotation + diff;
    // Re-anchor so that crossing the ±180° seam keeps accumulating smoothly.
    d.startRotation = rot;
    d.startPointerAngle = pointerAngle(e);
    applyRotation(rot);
    const now = performance.now();
    d.samples.push({ t: now, rot });
    d.samples = d.samples.filter((s) => now - s.t < 120);
  };

  const onPointerUp = () => {
    const d = dragRef.current;
    dragRef.current = null;
    if (!d?.active) return;
    if (!d.moved) return; // a simple tap is handled by the hub button
    const first = d.samples[0];
    const last = d.samples[d.samples.length - 1];
    const dt = Math.max(1, last.t - first.t);
    const velocity = Math.abs((last.rot - first.rot) / dt); // deg per ms
    if (velocity > 0.25) {
      void spin();
    } else {
      setMessage({ tone: "info", text: "Раскрутите барабан сильнее — резким движением пальца или мыши." });
    }
  };

  // -------------------------------------------------------------------------
  // Physical keyboard
  // -------------------------------------------------------------------------

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (!state) return;
      if (state.phase === "spin" && (e.key === " " || e.key === "Enter")) {
        e.preventDefault();
        void spin();
        return;
      }
      if (state.phase === "round_over" && e.key === "Enter") {
        e.preventDefault();
        void nextRound();
        return;
      }
      if (state.phase === "letter" && e.key.length === 1) {
        const letter = e.key.toUpperCase().replace("Ё", "Е");
        if (RUSSIAN_ALPHABET.includes(letter)) {
          e.preventDefault();
          void guessLetter(letter);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [state, spin, nextRound, guessLetter]);

  // -------------------------------------------------------------------------
  // Render helpers
  // -------------------------------------------------------------------------

  const activeSector = useMemo(() => {
    const underPointer = ((-rotation % 360) + 360) % 360;
    return Math.floor(underPointer / WHEEL_SECTOR_ANGLE) % WHEEL_SECTORS.length;
  }, [rotation]);

  const messageClass: Record<Message["tone"], string> = {
    info: "border-[var(--color-border-warm)] bg-white text-[var(--color-ink)]",
    good: "border-emerald-300 bg-emerald-50 text-emerald-900",
    bad: "border-rose-300 bg-rose-50 text-rose-900",
    gold: "border-amber-300 bg-amber-50 text-amber-900",
  };

  if (booting) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-[var(--color-ink-muted)]">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Загружаем барабан…
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // Start screen
  // -------------------------------------------------------------------------
  if (!state) {
    return (
      <div className="mx-auto grid max-w-5xl gap-6 px-4 py-6 sm:gap-8 sm:px-6 sm:py-8 lg:grid-cols-[1fr_1.1fr] lg:items-center">
        <div className="order-2 lg:order-1">
          <h2 className="font-display text-2xl font-bold text-[var(--color-ink)] sm:text-3xl">Как играть</h2>
          <ol className="mt-4 space-y-3 text-sm leading-relaxed text-[var(--color-ink-muted)] sm:text-base">
            <li><b className="text-[var(--color-ink)]">1.</b> Загадана фамилия (или прозвище) реальной исторической личности. Подсказка — профессия, эпоха и главное достижение.</li>
            <li><b className="text-[var(--color-ink)]">2.</b> Крутите барабан кнопкой или резким движением пальца. Выпавший сектор решает, сколько стоит каждая угаданная буква.</li>
            <li><b className="text-[var(--color-ink)]">3.</b> «×2» удваивает очки раунда (прибавка — не больше {WHEEL_DOUBLE_MAX_GAIN}), «+» открывает любую клетку, «Банкрот» сжигает очки раунда, «0» отнимает жизнь.</li>
            <li><b className="text-[var(--color-ink)]">4.</b> {WHEEL_LIVES_PER_ROUND} ошибки — раунд проигран. Можно назвать слово целиком: бонус за каждую закрытую букву, но ошибка стоит раунда.</li>
            <li><b className="text-[var(--color-ink)]">5.</b> Угаданная личность попадает в вашу коллекцию, очки — в таблицу лидеров.</li>
          </ol>
          {error && <p className="mt-4 hidden rounded-xl border border-rose-300 bg-rose-50 px-4 py-2 text-sm text-rose-900 lg:block">{error}</p>}
          <div className="mt-6 hidden flex-wrap gap-3 lg:flex">
          <button
            type="button"
            onClick={() => void startNewGame(false)}
            disabled={busy}
            className="btn-tactile inline-flex items-center justify-center gap-2 rounded-2xl bg-[var(--color-ink)] px-6 py-4 text-base font-semibold text-white shadow-lg hover:bg-[var(--color-brass-dark)] disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Sparkles className="h-5 w-5" />}
            Начать игру — 3 раунда
          </button>
          <button
            type="button"
            onClick={() => void startNewGame(true)}
            disabled={busy}
            className="btn-tactile inline-flex items-center justify-center gap-2 rounded-2xl border border-[var(--color-brass)] bg-white px-6 py-4 text-base font-semibold text-[var(--color-ink)] disabled:opacity-60"
          >
            Поле чудес месяца
          </button>
          </div>
        </div>
        <div className="order-1 flex flex-col items-center lg:order-2">
          {/* Phones/tablets: smaller drum so the start button is visible without scrolling */}
          <div className="flex w-full max-w-[min(380px,72vw,40vh)] justify-center lg:max-w-none">
            <WheelSvg rotation={rotation} activeSector={-1} decorative />
          </div>
          <div className="mt-5 w-full max-w-md lg:hidden">
            {error && <p className="mb-3 rounded-xl border border-rose-300 bg-rose-50 px-4 py-2 text-sm text-rose-900">{error}</p>}
            <button
              type="button"
              onClick={() => void startNewGame(false)}
              disabled={busy}
              className="btn-tactile inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--color-ink)] px-6 py-4 text-base font-semibold text-white shadow-lg hover:bg-[var(--color-brass-dark)] disabled:opacity-60"
            >
              {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Sparkles className="h-5 w-5" />}
              Начать игру — 3 раунда
            </button>
          </div>
        </div>
      </div>
    );
  }

  const { round } = state;
  const isOver = state.phase === "round_over" || state.phase === "finished";
  const lettersDisabled = state.phase !== "letter" || busy || spinning;

  return (
    <div id="wheel-game-top" className="mx-auto max-w-6xl scroll-mt-20 px-3 pb-28 pt-3 sm:px-6 sm:pt-8">
      {/* Scoreboard — one compact row on phones, roomy chips from sm */}
      <div className="mb-3 flex items-stretch gap-1.5 sm:mb-4 sm:flex-wrap sm:items-center sm:gap-3">
        <div className="flex shrink-0 items-center gap-1 rounded-2xl border border-[var(--color-border-warm)] bg-white px-2.5 py-2 shadow-[var(--shadow-card)] sm:gap-1.5 sm:px-3">
          {state.history.map((h, i) => (
            <span
              key={i}
              title={`Раунд ${i + 1}`}
              className={`h-2.5 w-3.5 rounded-full sm:w-6 ${
                i === state.roundIndex && !isOver
                  ? "bg-[var(--color-brass)]"
                  : h.status === "won"
                    ? "bg-emerald-500"
                    : h.status === "lost"
                      ? "bg-rose-400"
                      : "bg-[var(--color-border-warm)]"
              }`}
            />
          ))}
          <span className="ml-1 whitespace-nowrap text-xs font-semibold text-[var(--color-ink-muted)]">
            <span className="hidden sm:inline">Раунд </span>
            {state.roundIndex + 1}/{state.totalRounds}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-0.5 rounded-2xl border border-[var(--color-border-warm)] bg-white px-2.5 py-2 shadow-[var(--shadow-card)] sm:gap-1 sm:px-3" aria-label={`Жизни: ${round.lives} из ${round.maxLives}`}>
          {Array.from({ length: round.maxLives }).map((_, i) => (
            <Heart
              key={i}
              className={`h-4 w-4 transition ${i < round.lives ? "fill-rose-500 text-rose-500" : "text-[var(--color-border-warm)]"}`}
            />
          ))}
        </div>
        <div className="min-w-0 flex-1 rounded-2xl border border-[var(--color-border-warm)] bg-white px-2.5 py-1 shadow-[var(--shadow-card)] sm:flex-none sm:px-3 sm:py-1.5">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">Раунд</div>
          <div className="tabular-nums font-display text-base font-bold leading-tight text-[var(--color-ink)] sm:text-lg">{round.roundScore}</div>
        </div>
        <div className="min-w-0 flex-1 rounded-2xl border border-[var(--color-brass)]/40 bg-[var(--color-brass-soft)] px-2.5 py-1 shadow-[var(--shadow-card)] sm:flex-none sm:px-3 sm:py-1.5">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-brass-dark)]">Всего</div>
          <div className="tabular-nums font-display text-base font-bold leading-tight text-[var(--color-ink)] sm:text-lg">{state.totalScore}</div>
        </div>
      </div>

      <div className="grid gap-4 sm:gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        {/* Wheel column. On phones the drum is capped by viewport width AND height
            so the board below stays in reach (landscape phones get a smaller drum). */}
        <div className="flex flex-col items-center">
          <div id="wheel-drum" className="relative w-full max-w-[min(380px,78vw,48vh)] scroll-mt-20 select-none touch-none lg:max-w-[380px]">
            <WheelSvg
              ref={wheelRef}
              rotation={rotation}
              activeSector={spinning || state.lastSector === null ? -1 : activeSector}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              grabbable={canSpin}
            />
            <button
              type="button"
              onClick={() => void spin()}
              disabled={!canSpin}
              aria-label="Крутить барабан"
              className="btn-tactile absolute left-1/2 top-1/2 flex h-[26%] w-[26%] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border-4 border-[#f5d27a] bg-[radial-gradient(circle_at_35%_30%,#2a4a75,#0f1d30)] text-[11px] font-bold uppercase tracking-wider text-[#f5d27a] shadow-[0_6px_18px_rgba(0,0,0,0.35)] transition enabled:hover:scale-105 disabled:cursor-not-allowed disabled:opacity-90 sm:text-xs"
            >
              {spinning || (busy && state.phase === "spin") ? (
                <Loader2 className="h-6 w-6 animate-spin" />
              ) : state.phase === "spin" ? (
                <>
                  <RotateCcw className="mb-0.5 h-5 w-5" />
                  Крутить
                </>
              ) : (
                <span className="px-1 text-center leading-tight">
                  {state.pendingSector !== null ? WHEEL_SECTORS[state.pendingSector].label : "★"}
                </span>
              )}
            </button>
          </div>
          <p className="mt-2 text-center text-xs text-[var(--color-ink-muted)]">
            {canSpin ? (
              <>
                <span className="sm:hidden">Нажмите «Крутить» или раскрутите барабан пальцем</span>
                <span className="hidden sm:inline">Нажмите «Крутить», пробел — или раскрутите барабан пальцем</span>
              </>
            ) : (
              "\u00A0"
            )}
          </p>
        </div>

        {/* Board column */}
        <div id="wheel-board-column" className="min-w-0 scroll-mt-20">
          {message && (
            <div
              role="status"
              aria-live="polite"
              className={`animate-enter mb-4 rounded-2xl border px-4 py-3 text-sm font-medium sm:text-base ${messageClass[message.tone]}`}
            >
              {message.text}
            </div>
          )}
          {error && (
            <div role="alert" className="mb-4 rounded-2xl border border-rose-300 bg-rose-50 px-4 py-2 text-sm text-rose-900">
              {error}
            </div>
          )}

          {/* Tiles */}
          <div className="rounded-3xl border border-[#3a2a10] bg-[linear-gradient(180deg,#1b2b44,#0f1d30)] p-3 shadow-[inset_0_2px_12px_rgba(0,0,0,0.5)] sm:p-5">
            <div className="mb-2 text-center text-[10px] font-semibold uppercase tracking-[0.2em] text-[#f5d27a]/80">
              {round.length} {plural(round.length, "буква", "буквы", "букв")} · фамилия или прозвище
            </div>
            <div className="flex flex-wrap justify-center gap-1.5 sm:gap-2">
              {round.board.map((ch, i) => {
                const clickable = state.phase === "plus" && !ch && !busy;
                const flash = flashIdx.includes(i);
                return (
                  <button
                    key={`${state.roundIndex}-${i}`}
                    type="button"
                    disabled={!clickable}
                    onClick={() => void openPosition(i)}
                    aria-label={ch ? `Клетка ${i + 1}: ${ch}` : `Клетка ${i + 1}: закрыта`}
                    className={`flex h-11 w-9 items-center justify-center rounded-lg border-2 font-display text-xl font-bold transition-all duration-500 sm:h-14 sm:w-11 sm:text-2xl ${
                      ch
                        ? `border-[#f5d27a] bg-[#fffaf0] text-[var(--color-ink)] ${flash ? "scale-110 shadow-[0_0_18px_rgba(245,210,122,0.9)]" : ""}`
                        : clickable
                          ? "animate-pulse cursor-pointer border-[#f5d27a] bg-[#2a4a75] text-[#f5d27a] hover:bg-[#3a5f92]"
                          : "border-[#2a4a75] bg-[#16263d] text-transparent"
                    } ${isOver && round.status === "lost" && ch && !round.guessedLetters.includes(ch) ? "!bg-rose-100 !text-rose-800" : ""}`}
                    style={{ transform: ch ? "rotateX(0deg)" : undefined }}
                  >
                    {ch ?? "•"}
                  </button>
                );
              })}
            </div>
            {state.phase === "plus" && (
              <p className="mt-3 text-center text-sm font-semibold text-[#f5d27a]">Нажмите на любую закрытую клетку</p>
            )}
          </div>

          {/* Hint */}
          <div className="mt-4 rounded-2xl border border-[var(--color-border-warm)] bg-white p-4 shadow-[var(--shadow-card)]">
            <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
              <span className="rounded-full bg-[var(--color-brass-soft)] px-2.5 py-1 text-[var(--color-brass-dark)]">{round.hint.era}</span>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-700">{round.hint.lifespan}</span>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-700">{round.hint.category}</span>
            </div>
            <p className="mt-2 text-sm font-semibold text-[var(--color-ink)]">{round.hint.profession}</p>
            <p className="mt-1 text-sm leading-relaxed text-[var(--color-ink-muted)]">{round.hint.achievement}</p>
          </div>

          {/* Round over panel */}
          {isOver && round.reveal ? (
            <div className="animate-enter mt-4 rounded-2xl border border-[var(--color-brass)]/40 bg-[var(--color-brass-soft)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-brass-dark)]">
                    {round.status === "won" ? "Раунд выигран" : "Раунд проигран"}
                  </div>
                  <div className="font-display text-xl font-bold text-[var(--color-ink)]">{round.reveal.fullName}</div>
                </div>
                <Link
                  href={`/personalities/${round.reveal.personId}`}
                  className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--color-brass-dark)] hover:underline"
                >
                  Биография <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
              {unlocked && (
                <div className="mt-3 flex items-center gap-2 rounded-xl border border-amber-300 bg-white px-3 py-2 text-sm text-amber-900">
                  <Sparkles className="h-4 w-4 shrink-0" />
                  Новая карточка в коллекции: <b>{unlocked.personName}</b> · {unlocked.rarity}
                </div>
              )}
              {state.phase === "round_over" ? (
                <button
                  type="button"
                  onClick={() => void nextRound()}
                  disabled={busy}
                  className="btn-tactile mt-4 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--color-ink)] px-5 py-3 font-semibold text-white hover:bg-[var(--color-brass-dark)] disabled:opacity-60"
                >
                  Следующий раунд <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <div className="mt-4 rounded-2xl bg-white p-4 text-center">
                  <Trophy className="mx-auto h-8 w-8 text-[var(--color-brass)]" />
                  <div className="mt-1 font-display text-2xl font-bold text-[var(--color-ink)]">
                    {state.totalScore} {plural(state.totalScore, "очко", "очка", "очков")}
                  </div>
                  <div className="text-sm text-[var(--color-ink-muted)]">
                    Угадано {state.roundsWon} из {state.totalRounds}
                  </div>
                  <ul className="mt-3 space-y-1 text-left text-sm">
                    {state.history.map((h, i) => (
                      <li key={i} className="flex justify-between gap-2">
                        <span className="truncate">
                          {h.status === "won" ? "✅" : "❌"} {h.fullName}
                        </span>
                        <span className="tabular-nums font-semibold">{h.roundScore}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                    <button
                      type="button"
                      onClick={() => {
                        setState(null);
                        void startNewGame();
                      }}
                      className="btn-tactile inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[var(--color-ink)] px-5 py-3 font-semibold text-white hover:bg-[var(--color-brass-dark)]"
                    >
                      <RotateCcw className="h-4 w-4" /> Сыграть ещё
                    </button>
                    <Link
                      href="/leaderboard?mode=wheel"
                      className="btn-tactile inline-flex flex-1 items-center justify-center gap-2 rounded-2xl border border-[var(--color-border-warm)] bg-white px-5 py-3 font-semibold text-[var(--color-ink)]"
                    >
                      <Trophy className="h-4 w-4" /> Лидеры
                    </Link>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Phone shortcut: the drum is above the fold here, so offer a spin
                  button that scrolls back up to it and starts the spin. */}
              {state.phase === "spin" && (
                <button
                  type="button"
                  onClick={() => {
                    document
                      .getElementById("wheel-drum")
                      ?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
                    void spin();
                  }}
                  disabled={!canSpin}
                  aria-label="Вернуться к барабану и раскрутить"
                  className="btn-tactile mt-4 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--color-ink)] px-5 py-3 font-semibold text-white hover:bg-[var(--color-brass-dark)] disabled:opacity-60 lg:hidden"
                >
                  <RotateCcw className="h-4 w-4" /> Крутить ↑
                </button>
              )}
              {/* Letter keyboard */}
              <div className="mt-4">
                <div className="mb-2 flex items-center justify-between text-xs text-[var(--color-ink-muted)]">
                  <span>{state.phase === "letter" ? "Выберите букву" : "Буквы"}</span>
                  <span className="hidden items-center gap-1 sm:inline-flex">
                    <Volume2 className="h-3.5 w-3.5" /> можно печатать с клавиатуры
                  </span>
                </div>
                <div className="grid grid-cols-8 gap-1 sm:gap-1.5">
                  {RUSSIAN_ALPHABET.map((l) => {
                    const hit = round.guessedLetters.includes(l);
                    const miss = round.wrongLetters.includes(l);
                    return (
                      <button
                        key={l}
                        type="button"
                        disabled={lettersDisabled || hit || miss}
                        onClick={() => void guessLetter(l)}
                        className={`h-10 rounded-lg border text-sm font-bold transition sm:h-11 sm:text-base ${
                          hit
                            ? "border-emerald-300 bg-emerald-100 text-emerald-800"
                            : miss
                              ? "border-rose-200 bg-rose-50 text-rose-300 line-through"
                              : lettersDisabled
                                ? "border-[var(--color-border-warm)] bg-white text-[var(--color-ink)]/40"
                                : "btn-tactile border-[var(--color-brass)]/50 bg-white text-[var(--color-ink)] hover:bg-[var(--color-brass-soft)]"
                        }`}
                      >
                        {l}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Whole-word guess */}
              <form
                className="mt-4 rounded-2xl border border-[var(--color-border-warm)] bg-white p-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  void submitWord();
                }}
              >
                <label htmlFor="wheel-word" className="text-xs font-semibold text-[var(--color-ink-muted)]">
                  Знаете ответ? Назовите слово целиком
                </label>
                <div className="mt-1.5 flex gap-2">
                  <input
                    id="wheel-word"
                    value={wordInput}
                    onChange={(e) => {
                      setWordInput(e.target.value);
                      setConfirmWord(false);
                    }}
                    disabled={busy || spinning || (state.phase !== "spin" && state.phase !== "letter")}
                    maxLength={40}
                    autoComplete="off"
                    placeholder="Фамилия"
                    className="min-w-0 flex-1 rounded-xl border border-[var(--color-border-warm)] px-3 py-2.5 text-base uppercase outline-none focus:border-[var(--color-brass)] focus:ring-2 focus:ring-[var(--color-brass)]/25"
                  />
                  <button
                    type="submit"
                    disabled={!wordInput.trim() || busy || spinning || (state.phase !== "spin" && state.phase !== "letter")}
                    className={`btn-tactile shrink-0 rounded-xl px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50 ${
                      confirmWord ? "bg-rose-600 hover:bg-rose-700" : "bg-[var(--color-ink)] hover:bg-[var(--color-brass-dark)]"
                    }`}
                  >
                    {confirmWord ? "Точно?" : "Ответить"}
                  </button>
                </div>
                {confirmWord && (
                  <p className="mt-2 text-xs text-rose-700">
                    Ошибка будет стоить всего раунда. Нажмите «Точно?» ещё раз, чтобы подтвердить.
                  </p>
                )}
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// SVG wheel
// ---------------------------------------------------------------------------

interface WheelSvgProps {
  rotation: number;
  activeSector: number;
  decorative?: boolean;
  grabbable?: boolean;
  ref?: React.Ref<SVGSVGElement>;
  onPointerDown?: (e: React.PointerEvent<SVGSVGElement>) => void;
  onPointerMove?: (e: React.PointerEvent<SVGSVGElement>) => void;
  onPointerUp?: (e: React.PointerEvent<SVGSVGElement>) => void;
  onPointerCancel?: (e: React.PointerEvent<SVGSVGElement>) => void;
}

function WheelSvg({
  rotation,
  activeSector,
  decorative,
  grabbable,
  ref,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
}: WheelSvgProps) {
  return (
    <div className={`relative w-full max-w-[380px] ${decorative ? "float-gentle" : ""}`}>
      {/* Pointer */}
      <div className="pointer-events-none absolute left-1/2 top-0 z-10 -translate-x-1/2 -translate-y-1">
        <svg width="34" height="40" viewBox="0 0 34 40" aria-hidden="true">
          <path d="M17 38 L3 6 Q17 -2 31 6 Z" fill="#f5d27a" stroke="#7a5512" strokeWidth="2" />
          <circle cx="17" cy="10" r="4" fill="#7a5512" />
        </svg>
      </div>
      <svg
        ref={ref}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className={`h-auto w-full drop-shadow-[0_12px_28px_rgba(15,29,48,0.35)] ${grabbable ? "cursor-grab active:cursor-grabbing" : ""}`}
        role={decorative ? "presentation" : "img"}
        aria-label={decorative ? undefined : "Барабан «Поля чудес»"}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
      >
        <circle cx={C} cy={C} r={R + 9} fill="#7a5512" />
        <circle cx={C} cy={C} r={R + 5} fill="#f5d27a" />
        <g transform={`rotate(${rotation} ${C} ${C})`}>
          {WHEEL_SECTORS.map((s, i) => {
            const mid = i * WHEEL_SECTOR_ANGLE + WHEEL_SECTOR_ANGLE / 2;
            const isLong = s.label.length > 3;
            const labelPos = polar(mid, R * (isLong ? 0.63 : 0.74));
            return (
              <g key={i}>
                <path
                  d={sectorPath(i)}
                  fill={s.color}
                  stroke="#f5d27a"
                  strokeWidth={1.5}
                  opacity={activeSector === -1 || activeSector === i ? 1 : 0.72}
                />
                <text
                  x={labelPos.x}
                  y={labelPos.y}
                  fill={s.textColor}
                  fontSize={isLong ? 13 : s.label.length > 2 ? 17 : 20}
                  fontWeight={800}
                  textAnchor="middle"
                  dominantBaseline="central"
                  transform={`rotate(${isLong ? mid - 90 : mid} ${labelPos.x} ${labelPos.y})`}
                  style={{ fontFamily: "inherit", letterSpacing: isLong ? "0.04em" : undefined }}
                >
                  {s.label}
                </text>
              </g>
            );
          })}
          {/* Rim studs */}
          {WHEEL_SECTORS.map((_, i) => {
            const p = polar(i * WHEEL_SECTOR_ANGLE, R + 2);
            return <circle key={`stud-${i}`} cx={p.x} cy={p.y} r={3.2} fill="#fffaf0" stroke="#7a5512" strokeWidth={1} />;
          })}
        </g>
        <circle cx={C} cy={C} r={R * 0.3} fill="#0f1d30" stroke="#f5d27a" strokeWidth={3} />
      </svg>
    </div>
  );
}
