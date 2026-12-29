"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { SoundToggleButton } from "@/components/SoundToggleButton";
import { TafzoretGame } from "@/components/TafzoretGame";
import { TashbetzHigayonGame } from "@/components/TashbetzHigayonGame";
import { DetectiveInvestigationGame } from "@/components/DetectiveInvestigationGame";
import { RebusGame } from "@/components/RebusGame";
import { DocumentarySatireGame } from "@/components/DocumentarySatireGame";
import { TruthOrSatireGame } from "@/components/TruthOrSatireGame";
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
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileSearch,
  Flame,
  Gamepad2,
  Grid3X3,
  Heart,
  HelpCircle,
  Images,
  Keyboard,
  Lightbulb,
  MapPin,
  Newspaper,
  Puzzle,
  RotateCcw,
  Scale,
  Search,
  SlidersHorizontal,
  Sparkles,
  Timer,
  Trophy,
  Users,
  XCircle,
  Zap,
  Disc3,
} from "lucide-react";

type GameMode =
  | "classic"
  | "blitz"
  | "daily"
  | "detective"
  | "timeline"
  | "who_among_them"
  | "geo"
  | "pilot_quest"
  | "word_search"
  | "cryptic_crossword"
  | "investigation"
  | "rebus"
  | "satire"
  | "truth_or_satire";

interface ClientQuestion {
  index: number;
  questionId: string;
  kind: "choice" | "detective" | "timeline" | "pilot_quest";
  prompt: string;
  intro?: string;
  situation?: string;
  options?: string[];
  clues?: string[];
  timelineItems?: Array<{
    personId: string;
    fullName: string;
    profession: string;
  }>;
  maxPoints: number;
  visualUrl?: string | null;
  metaLabel?: string;
  timeLimitSec?: number;
}

interface SessionState {
  sessionId: string;
  mode: GameMode;
  dailyDate?: string | null;
  dailyAlreadyCompleted?: boolean;
  livesRemaining?: number | null;
  maxLives?: number | null;
  currentIndex: number;
  score: number;
  maxScore: number;
  correctCount: number;
  totalQuestions: number;
  status: "active" | "completed";
}

interface AnswerFeedback {
  isCorrect: boolean;
  pointsAwarded: number;
  speedBonus?: number;
  comboBonus?: number;
  timedOut?: boolean;
  outOfLives?: boolean;
  correctOptionIndex?: number;
  correctAnswer: string;
  explanation: string;
  littleKnownFact: string | null;
  originConfirmation: string | null;
  timelineSolution?: Array<{
    personId: string;
    fullName: string;
    lifespan: string;
    profession: string;
  }> | null;
  personId: string | null;
  unlockedCard: {
    personId: string;
    personName: string;
    rarity: string;
    isNew: boolean;
  } | null;
  nextQuestion: ClientQuestion | null;
}

interface PilotQuestSummary {
  questId: string;
  questNumber: number;
  title: string;
  difficulty: number;
}

interface PlayHubProps {
  eras: readonly string[];
  categories: readonly string[];
  pilotQuests: PilotQuestSummary[];
  initialMode?: GameMode;
  initialCategory?: string;
}

function splitQuizExplanation(raw: string): { short: string; extra: string | null } {
  const text = (raw || "").trim();
  if (!text) return { short: "", extra: null };

  // Keep the immediate post-answer explanation concise and readable;
  // full archival proof & citations move inside the collapsible "Подробнее" block.
  const tailMatch = text.match(/\s*(Подтверждение происхождения[\s\S]*|Источник:[\s\S]*)$/);
  const mainBody = tailMatch ? text.slice(0, tailMatch.index).trim() : text;
  const tail = tailMatch ? tailMatch[1].trim() : null;

  const achMatch = mainBody.match(/Главное достижение:\s*([\s\S]+)$/);
  let short = achMatch ? achMatch[1].trim() : mainBody;

  if (short.length > 220) {
    const firstSentenceEnd = short.search(/[.!?](?:\s|$)/);
    if (firstSentenceEnd >= 60 && firstSentenceEnd <= 230) {
      short = short.slice(0, firstSentenceEnd + 1).trim();
    } else {
      const cut = short.lastIndexOf(" ", 210);
      short = `${short.slice(0, cut > 80 ? cut : 210).trim()}…`;
    }
  }

  const hasMore = Boolean(tail) || short !== text;
  return { short, extra: hasMore ? text : null };
}

const MODE_ACCENT: Record<GameMode, { color: string; tint: string; img: string }> = {
  classic: {
    color: "#c08a2b",
    tint: "rgba(192,138,43,0.12)",
    img: "/media/derived/webp/quiz_illustrations/JQV-QIZ-0003_tablet_768w.webp",
  },
  blitz: {
    color: "#dc4c3e",
    tint: "rgba(220,76,62,0.14)",
    img: "/media/derived/webp/mystery_backgrounds/JQV-MYS-0002_tablet_768w.webp",
  },
  daily: {
    color: "#1f8a65",
    tint: "rgba(31,138,101,0.14)",
    img: "/media/derived/webp/environments/JQV-ENV-0001_tablet_768w.webp",
  },
  detective: {
    color: "#4f6fd1",
    tint: "rgba(79,111,209,0.12)",
    img: "/media/derived/webp/mystery_backgrounds/JQV-MYS-0003_tablet_768w.webp",
  },
  pilot_quest: {
    color: "#9a5cc7",
    tint: "rgba(154,92,199,0.12)",
    img: "/media/derived/webp/environments/JQV-ENV-0002_tablet_768w.webp",
  },
  timeline: {
    color: "#2f8f83",
    tint: "rgba(47,143,131,0.12)",
    img: "/media/derived/webp/illustrations/JQV-ILL-0001_tablet_768w.webp",
  },
  who_among_them: {
    color: "#c9485f",
    tint: "rgba(201,72,95,0.12)",
    img: "/media/derived/webp/environments/JQV-ENV-0003_tablet_768w.webp",
  },
  geo: {
    color: "#3d8bd6",
    tint: "rgba(61,139,214,0.12)",
    img: "/media/derived/webp/maps/JQV-MAP-0001_tablet_768w.webp",
  },
  word_search: {
    color: "#b4781f",
    tint: "rgba(180,120,31,0.14)",
    img: "/media/derived/webp/mystery_backgrounds/JQV-MYS-0001_tablet_768w.webp",
  },
  cryptic_crossword: {
    color: "#6d48b8",
    tint: "rgba(109,72,184,0.14)",
    img: "/media/derived/webp/mystery_backgrounds/JQV-MYS-0004_tablet_768w.webp",
  },
  investigation: {
    color: "#8b3a2b",
    tint: "rgba(139,58,43,0.14)",
    img: "/media/derived/webp/environments/JQV-ENV-0004_tablet_768w.webp",
  },
  rebus: {
    color: "#227a6e",
    tint: "rgba(34,122,110,0.14)",
    img: "/media/derived/webp/quiz_illustrations/JQV-QIZ-0001_tablet_768w.webp",
  },
  satire: {
    color: "#9e472a",
    tint: "rgba(158,71,42,0.14)",
    img: "/media/derived/webp/quiz_illustrations/JQV-QIZ-0002_tablet_768w.webp",
  },
  truth_or_satire: {
    color: "#2d6a8e",
    tint: "rgba(45,106,142,0.14)",
    img: "/media/derived/webp/quiz_illustrations/JQV-QIZ-0004_tablet_768w.webp",
  },
};

const MODES: Array<{
  id: GameMode;
  title: string;
  tag: string;
  subtitle: string;
  rounds: string;
  icon: typeof Gamepad2;
}> = [
  {
    id: "classic",
    title: "Классическая викторина",
    tag: "Рекомендуем",
    subtitle: "Динамичная партия из 10 загадок с 4 вариантами ответа и мгновенным разбором фактов.",
    rounds: "10 вопросов · ~3 мин",
    icon: Gamepad2,
  },
  {
    id: "blitz",
    title: "Блиц-выживание",
    tag: "Новинка · 3 жизни",
    subtitle: "15 вопросов с таймером 20 секунд, 3 жизнями и бонусами за скорость реакции и серию ответов.",
    rounds: "До 15 вопросов · 20 сек/ход",
    icon: Flame,
  },
  {
    id: "daily",
    title: "Дневной квиз",
    tag: "Единый вызов дня",
    subtitle: "7 отборных раундов дня, одинаковых для всех игроков: загадки, география, детектив и хронология.",
    rounds: "7 раундов · обновляется раз в сутки",
    icon: Calendar,
  },
  {
    id: "detective",
    title: "Исторический детектив",
    tag: "Улики 100/70/40",
    subtitle: "3 ступенчатые улики от сложной к очевидной. Чем раньше угадаете — тем выше награда.",
    rounds: "5 дел · ~4 мин",
    icon: Search,
  },
  {
    id: "pilot_quest",
    title: "20 сюжетных квизов",
    tag: "Истории",
    subtitle: "Погружение в историческую ситуацию с 3 подсказками и подтверждением источников K1–K5.",
    rounds: "1 или 5 квизов",
    icon: BookOpen,
  },
  {
    id: "timeline",
    title: "Машина времени",
    tag: "Хронология",
    subtitle: "Выстройте 4 исторических личностей в точном порядке от древности к XXI веку.",
    rounds: "5 раундов · ~3 мин",
    icon: Clock,
  },
  {
    id: "who_among_them",
    title: "Кто из них?",
    tag: "Сопоставление",
    subtitle: "Определите, кому из 4 кандидатов принадлежит выдающееся открытие или биографический факт.",
    rounds: "8 раундов · ~3 мин",
    icon: Users,
  },
  {
    id: "geo",
    title: "География открытий",
    tag: "Регионы",
    subtitle: "Свяжите учёных, философов и первооткрывателей с историческим регионом их рождения.",
    rounds: "8 раундов · ~3 мин",
    icon: MapPin,
  },
  {
    id: "word_search",
    title: "Поиск слов",
    tag: "Новинка · русский и иврит",
    subtitle: "Найдите спрятанные имена учёных, творцов и первооткрывателей в таблице букв.",
    rounds: "3 сетки · 8–10 слов",
    icon: Grid3X3,
  },
  {
    id: "cryptic_crossword",
    title: "Логический кроссворд",
    tag: "Новинка · логика и слова",
    subtitle: "Разгадайте ответы по непрямым определениям, шарадам и игре слов.",
    rounds: "3 кроссворда · русский и иврит",
    icon: Puzzle,
  },
  {
    id: "investigation",
    title: "Детективное расследование",
    tag: "Новинка · Архивное дело",
    subtitle: "Изучайте улики, архивные документы, фотографии и показания свидетелей, чтобы вынести вердикт.",
    rounds: "3 дела · досье и улики",
    icon: FileSearch,
  },
  {
    id: "rebus",
    title: "Исторические ребусы",
    tag: "Новинка · Картинки и символы",
    subtitle: "Расшифровывайте имена учёных, философов и их открытия по картинкам, запятым и заменам букв.",
    rounds: "10 ребусов · 2 тематики",
    icon: Images,
  },
  {
    id: "satire",
    title: "Документальная сатира и шаржи",
    tag: "Новинка · Фельетоны",
    subtitle: "Угадайте выдающуюся личность по дружескому редакционному шаржу и реальному историческому курьёзу.",
    rounds: "10 шаржей · 3 рубрики",
    icon: Newspaper,
  },
  {
    id: "truth_or_satire",
    title: "Правда или сатира?",
    tag: "Новинка · Фактчекинг",
    subtitle: "Отличите подлинный исторический абсурд и документальный курьёз от остроумной сатирической выдумки.",
    rounds: "12 заметок · серия +20 б.",
    icon: Scale,
  },
];

export function PlayHub({
  eras,
  categories,
  pilotQuests,
  initialMode,
  initialCategory,
}: PlayHubProps) {
  const [selectedMode, setSelectedMode] = useState<GameMode>(initialMode ?? "classic");
  const [activePuzzle, setActivePuzzle] = useState<
    | "word_search"
    | "cryptic_crossword"
    | "investigation"
    | "rebus"
    | "satire"
    | "truth_or_satire"
    | null
  >(
    initialMode === "word_search" ||
      initialMode === "cryptic_crossword" ||
      initialMode === "investigation" ||
      initialMode === "rebus" ||
      initialMode === "satire" ||
      initialMode === "truth_or_satire"
      ? initialMode
      : null
  );
  const [era, setEra] = useState("all");
  const [category, setCategory] = useState(initialCategory ?? "all");
  const [difficulty, setDifficulty] = useState("all");
  const [selectedQuestId, setSelectedQuestId] = useState<string>("random");
  const [showFilters, setShowFilters] = useState(
    Boolean(initialCategory && initialCategory !== "all")
  );

  useEffect(() => {
    if (process.env.NEXT_PUBLIC_STATIC_DEMO !== "1") return;
    const params = new URLSearchParams(window.location.search);
    const mode = params.get("mode") as GameMode | null;
    const categoryParam = params.get("category");
    if (mode) {
      setSelectedMode(mode);
      if (
        mode === "word_search" ||
        mode === "cryptic_crossword" ||
        mode === "investigation" ||
        mode === "rebus" ||
        mode === "satire" ||
        mode === "truth_or_satire"
      ) {
        setActivePuzzle(mode);
      }
    }
    if (categoryParam) {
      setCategory(categoryParam);
      setShowFilters(true);
    }
  }, []);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<SessionState | null>(null);
  const [question, setQuestion] = useState<ClientQuestion | null>(null);
  const [feedback, setFeedback] = useState<AnswerFeedback | null>(null);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [revealedHints, setRevealedHints] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [historyDots, setHistoryDots] = useState<Array<"correct" | "wrong">>([]);
  const [timelineOrder, setTimelineOrder] = useState<
    Array<{ personId: string; fullName: string; profession: string }>
  >([]);
  const [unlockedCards, setUnlockedCards] = useState<
    Array<{ personId: string; personName: string; rarity: string }>
  >([]);
  const [questionStartTs, setQuestionStartTs] = useState<number>(Date.now());
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [endedOutOfLives, setEndedOutOfLives] = useState(false);
  const timeoutHandledForRef = useRef<string | null>(null);
  const gameStartedAtRef = useRef<number>(0);
  const lastTickKeyRef = useRef<string | null>(null);

  const startGame = async (
    overrideMode?: GameMode,
    overrideQuestId?: string,
    quickDefaults?: boolean
  ) => {
    const modeToRun = overrideMode ?? selectedMode;
    if (
      modeToRun === "word_search" ||
      modeToRun === "cryptic_crossword" ||
      modeToRun === "investigation" ||
      modeToRun === "rebus" ||
      modeToRun === "satire" ||
      modeToRun === "truth_or_satire"
    ) {
      playClickSound();
      setActivePuzzle(modeToRun);
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
      return;
    }
    playClickSound();
    setLoading(true);
    setError(null);
    setFeedback(null);
    setSelectedOption(null);
    setUnlockedCards([]);
    setStreak(0);
    setBestStreak(0);
    setHistoryDots([]);
    setEndedOutOfLives(false);
    timeoutHandledForRef.current = null;
    lastTickKeyRef.current = null;

    try {
      const payload: Record<string, unknown> = { mode: modeToRun };
      if (modeToRun === "daily") {
        try {
          const raw = window.localStorage.getItem("jhq_daily_quiz_formats_v1");
          if (raw) payload.preferredFormats = JSON.parse(raw);
          const prefRes = await fetch("/api/daily-quest/preferences", { cache: "no-store" });
          if (prefRes.ok) {
            const prefs = (await prefRes.json()) as { preferredFormats?: string[] };
            if (Array.isArray(prefs.preferredFormats) && prefs.preferredFormats.length > 0) {
              payload.preferredFormats = prefs.preferredFormats;
            }
          }
        } catch {
          // defaults apply on the server
        }
      }
      if (!quickDefaults) {
        if (modeToRun !== "pilot_quest" && modeToRun !== "daily") {
          if (era !== "all") payload.era = era;
          if (category !== "all") payload.category = category;
          if (difficulty !== "all") payload.difficulty = Number(difficulty);
        } else if (modeToRun === "pilot_quest") {
          const qid = overrideQuestId ?? selectedQuestId;
          if (qid !== "random") payload.questId = qid;
        }
      }

      const res = await fetch("/api/game/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Не удалось запустить игру");
      }

      setSession({
        sessionId: data.sessionId,
        mode: data.mode,
        dailyDate: data.dailyDate ?? null,
        dailyAlreadyCompleted: Boolean(data.dailyAlreadyCompleted),
        livesRemaining: data.livesRemaining ?? null,
        maxLives: data.maxLives ?? null,
        currentIndex: data.currentIndex,
        score: data.score,
        maxScore: data.maxScore,
        correctCount: data.correctCount,
        totalQuestions: data.totalQuestions,
        status: data.status,
      });
      gameStartedAtRef.current = Date.now();
      gaEvent("game_started", {
        game_mode: data.mode,
        session_id: data.sessionId,
        pack_id: modeToRun === "pilot_quest" ? (payload.questId as string | undefined) ?? "random" : undefined,
        era_filter: typeof payload.era === "string" ? payload.era : undefined,
        category_filter: typeof payload.category === "string" ? payload.category : undefined,
        difficulty_filter: typeof payload.difficulty === "number" ? payload.difficulty : undefined,
        planned_questions: data.totalQuestions,
        is_daily_replay: modeToRun === "daily" ? Boolean(data.dailyAlreadyCompleted) : undefined,
      });
      setQuestion(data.currentQuestion);
      setRevealedHints(0);
      setTimelineOrder(data.currentQuestion?.timelineItems ?? []);
      setSecondsLeft(data.currentQuestion?.timeLimitSec ?? null);
      setQuestionStartTs(Date.now());
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка запуска");
    } finally {
      setLoading(false);
    }
  };

  const applyAnswerResult = useCallback(
    (data: AnswerFeedback & { session: SessionState }) => {
      setSession((prev) => ({
        ...data.session,
        dailyDate: prev?.dailyDate ?? null,
        dailyAlreadyCompleted: prev?.dailyAlreadyCompleted ?? false,
      }));
      setFeedback(data);
      setSecondsLeft(null);
      if (data.outOfLives) {
        setEndedOutOfLives(true);
      }
      setHistoryDots((prev) => [...prev, data.isCorrect ? "correct" : "wrong"]);
      if (data.isCorrect) {
        setStreak((prev) => {
          const next = prev + 1;
          setBestStreak((b) => Math.max(b, next));
          playCorrectSound(next);
          return next;
        });
      } else {
        setStreak(0);
        playWrongSound();
      }
      if (data.unlockedCard?.isNew) {
        setUnlockedCards((prev) => [...prev, data.unlockedCard!]);
        setTimeout(() => playCardUnlockSound(data.unlockedCard?.rarity), 180);
      }

      const gaMode = data.session?.mode;
      const gaSessionId = data.session?.sessionId;
      gaEvent("question_answered", {
        game_mode: gaMode,
        session_id: gaSessionId,
        person_id: data.personId,
        is_correct: data.isCorrect,
        answer_result: data.isCorrect ? "correct" : data.timedOut ? "timeout" : "wrong",
        points_awarded: data.pointsAwarded,
      });
      if (data.unlockedCard?.isNew) {
        gaEvent("card_unlocked", {
          game_mode: gaMode,
          person_id: data.unlockedCard.personId,
          card_rarity: data.unlockedCard.rarity,
        });
      }
      if (data.session?.status === "completed") {
        const startedAt = gameStartedAtRef.current;
        gaEvent("game_completed", {
          game_mode: gaMode,
          session_id: gaSessionId,
          score: data.session.score,
          max_score: data.session.maxScore,
          correct_answers: data.session.correctCount,
          planned_questions: data.session.totalQuestions,
          out_of_lives: Boolean(data.outOfLives),
          duration_sec: startedAt ? Math.round((Date.now() - startedAt) / 1000) : undefined,
        });
      }
    },
    []
  );

  const submitChoice = useCallback(
    async (optionIndex: number) => {
      if (!session || !question || feedback || loading) return;
      setSelectedOption(optionIndex);
      setLoading(true);
      setError(null);

      try {
        const res = await fetch(`/api/game/sessions/${session.sessionId}/answer`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            questionIndex: question.index,
            selectedOptionIndex: optionIndex,
            hintsUsed: revealedHints,
            timeMs: Date.now() - questionStartTs,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Ошибка проверки ответа");
        applyAnswerResult(data);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Ошибка отправки ответа");
      } finally {
        setLoading(false);
      }
    },
    [session, question, feedback, loading, revealedHints, questionStartTs, applyAnswerResult]
  );

  const submitTimeout = useCallback(async () => {
    if (!session || !question || feedback || loading) return;
    if (timeoutHandledForRef.current === question.questionId) return;
    timeoutHandledForRef.current = question.questionId;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch(`/api/game/sessions/${session.sessionId}/answer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questionIndex: question.index,
          timedOut: true,
          hintsUsed: revealedHints,
          timeMs: (question.timeLimitSec ?? 20) * 1000,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Ошибка фиксации тайм-аута");
      applyAnswerResult(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка тайм-аута");
    } finally {
      setLoading(false);
    }
  }, [session, question, feedback, loading, revealedHints, applyAnswerResult]);

  // Blitz wall-clock countdown timer (immune to background-tab setTimeout throttling)
  useEffect(() => {
    if (!session || !question || !question.timeLimitSec || feedback) return;
    const deadlineMs = questionStartTs + question.timeLimitSec * 1000;

    const syncClock = () => {
      const remainingSec = Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000));
      setSecondsLeft((prev) => (prev === remainingSec ? prev : remainingSec));

      if (remainingSec <= 0) {
        submitTimeout();
        return;
      }
      if (remainingSec <= 5) {
        const tickKey = `${question.questionId}:${remainingSec}`;
        if (lastTickKeyRef.current !== tickKey) {
          lastTickKeyRef.current = tickKey;
          playTickSound(remainingSec <= 2);
        }
      }
    };

    syncClock();
    const interval = window.setInterval(syncClock, 250);
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        syncClock();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [session, question, feedback, questionStartTs, submitTimeout]);

  const submitTimeline = useCallback(async () => {
    if (!session || !question || feedback || loading) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch(`/api/game/sessions/${session.sessionId}/answer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questionIndex: question.index,
          orderedPersonIds: timelineOrder.map((i) => i.personId),
          timeMs: Date.now() - questionStartTs,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Ошибка проверки хронологии");
      applyAnswerResult(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка отправки");
    } finally {
      setLoading(false);
    }
  }, [session, question, feedback, loading, timelineOrder, questionStartTs, applyAnswerResult]);

  const goNextQuestion = useCallback(() => {
    if (!feedback) return;
    if (feedback.nextQuestion) {
      playClickSound();
      setQuestion(feedback.nextQuestion);
      setTimelineOrder(feedback.nextQuestion.timelineItems ?? []);
      setSecondsLeft(feedback.nextQuestion.timeLimitSec ?? null);
      setFeedback(null);
      setSelectedOption(null);
      setRevealedHints(0);
      setQuestionStartTs(Date.now());
    } else {
      playVictorySound();
      setQuestion(null);
      setFeedback(null);
    }
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [feedback]);

  // Desktop keyboard ergonomics: 1-4 / A-D to answer, H for hint, Enter/Space for next
  useEffect(() => {
    if (!session || !question) return;
    const maxExtraHints =
      question.kind === "detective"
        ? Math.max(0, (question.clues?.length ?? 0) - 1)
        : question.clues?.length ?? 0;

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (feedback) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          goNextQuestion();
        }
        return;
      }

      if (question.kind !== "timeline" && question.options) {
        const keyMap: Record<string, number> = {
          "1": 0,
          "2": 1,
          "3": 2,
          "4": 3,
          a: 0,
          b: 1,
          c: 2,
          d: 3,
        };
        const idx = keyMap[e.key.toLowerCase()];
        if (idx !== undefined && idx < question.options.length) {
          e.preventDefault();
          submitChoice(idx);
          return;
        }
      }

      if (e.key.toLowerCase() === "h" && revealedHints < maxExtraHints) {
        e.preventDefault();
        playHintSound();
        setRevealedHints((h) => h + 1);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [session, question, feedback, revealedHints, submitChoice, goNextQuestion]);

  const moveTimelineItem = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= timelineOrder.length) return;
    playClickSound();
    const copy = [...timelineOrder];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    setTimelineOrder(copy);
  };

  const exitToLobby = () => {
    setSession(null);
    setQuestion(null);
    setFeedback(null);
    setSelectedOption(null);
    setSecondsLeft(null);
    setError(null);
  };

  // ============================================================================
  // COMPLETED SUMMARY SCREEN
  // ============================================================================
  if (session && session.status === "completed" && !question) {
    const answeredTotal = Math.max(1, historyDots.length || session.totalQuestions);
    const accuracy = Math.round((session.correctCount / answeredTotal) * 100);
    return (
      <div className="mx-auto max-w-3xl px-3.5 py-4 sm:px-6 sm:py-8">
        <div className="animate-enter card-surface rounded-3xl p-5 sm:p-10">
          <div className="flex flex-col items-center text-center">
            <div
              className={`flex h-16 w-16 items-center justify-center rounded-2xl ${
                endedOutOfLives
                  ? "bg-rose-100 text-rose-800"
                  : "bg-[var(--color-brass-soft)] text-[var(--color-brass-dark)]"
              }`}
            >
              {endedOutOfLives ? <Flame className="h-9 w-9" /> : <Award className="h-9 w-9" />}
            </div>
            <h2 className="mt-4 font-display text-3xl font-bold text-[var(--color-ink)]">
              {endedOutOfLives
                ? "Марафон выживания завершён!"
                : session.mode === "daily"
                  ? "Дневной квиз пройден!"
                  : "Партия завершена!"}
            </h2>
            <p className="mt-1 text-sm text-[var(--color-ink-muted)]">
              {endedOutOfLives
                ? `Вы продержались ${historyDots.length} из ${session.totalQuestions} раундов. Очки и открытые карточки сохранены!`
                : session.dailyAlreadyCompleted
                  ? "Тренировочный повтор завершён! В рейтинге и XP учитывается ваша первая партия дня, а новые карточки сохранены."
                  : "Результаты проверены сервером и зачтены в ваш ранг исследователя и достижения."}
            </p>

            <div className="mt-6 grid w-full grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-2xl bg-[var(--color-parchment)] p-4">
                <div className="tabular-nums font-display text-3xl font-bold text-[var(--color-brass-dark)]">
                  {session.score}
                </div>
                <div className="text-xs text-[var(--color-ink-muted)]">
                  из {session.maxScore} б.
                </div>
              </div>
              <div className="rounded-2xl bg-[var(--color-parchment)] p-4">
                <div className="tabular-nums font-display text-3xl font-bold text-[var(--color-ink)]">
                  {session.correctCount}/{answeredTotal}
                </div>
                <div className="text-xs text-[var(--color-ink-muted)]">верных ответов</div>
              </div>
              <div className="rounded-2xl bg-[var(--color-parchment)] p-4">
                <div className="tabular-nums font-display text-3xl font-bold text-emerald-700">
                  {accuracy}%
                </div>
                <div className="text-xs text-[var(--color-ink-muted)]">точность</div>
              </div>
              <div className="rounded-2xl bg-[var(--color-parchment)] p-4">
                <div className="tabular-nums font-display text-3xl font-bold text-amber-700">
                  {bestStreak}
                </div>
                <div className="text-xs text-[var(--color-ink-muted)]">лучшая серия</div>
              </div>
            </div>

            {unlockedCards.length > 0 && (
              <div className="mt-6 w-full rounded-2xl border border-amber-300 bg-amber-50/70 p-4 text-left">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-900">
                  <Sparkles className="h-4 w-4" />
                  Новые карточки в вашей коллекции ({unlockedCards.length})
                </div>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {unlockedCards.map((c) => (
                    <Link
                      key={c.personId}
                      href={`/personalities/${c.personId}`}
                      className="btn-tactile rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-[var(--color-ink)] hover:border-amber-500"
                    >
                      {c.personName} · <span className="text-amber-800">{c.rarity}</span>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => startGame(session.mode)}
                className="btn-tactile inline-flex items-center gap-2 rounded-full bg-[var(--color-ink)] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-brass-dark)]"
              >
                <RotateCcw className="h-4 w-4" />
                Сыграть ещё раз
              </button>
              <button
                type="button"
                onClick={exitToLobby}
                className="btn-tactile rounded-full border border-[var(--color-border-warm)] bg-white px-5 py-2.5 text-sm font-semibold text-[var(--color-ink)] hover:border-[var(--color-brass)]"
              >
                Другой режим
              </button>
              <Link
                href="/profile"
                className="btn-tactile inline-flex items-center gap-2 rounded-full border border-[var(--color-border-warm)] bg-white px-5 py-2.5 text-sm font-semibold text-[var(--color-ink)] hover:border-[var(--color-brass)]"
              >
                <Trophy className="h-4 w-4 text-[var(--color-brass-dark)]" />
                Достижения и ранг
              </Link>
              <Link
                href="/collection"
                className="btn-tactile inline-flex items-center gap-2 rounded-full border border-amber-300 bg-amber-50 px-5 py-2.5 text-sm font-semibold text-amber-900 hover:bg-amber-100"
              >
                <Sparkles className="h-4 w-4" />
                Коллекция
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (activePuzzle === "word_search") {
    return <TafzoretGame onExit={() => setActivePuzzle(null)} />;
  }
  if (activePuzzle === "cryptic_crossword") {
    return <TashbetzHigayonGame onExit={() => setActivePuzzle(null)} />;
  }
  if (activePuzzle === "investigation") {
    return <DetectiveInvestigationGame onExit={() => setActivePuzzle(null)} />;
  }
  if (activePuzzle === "rebus") {
    return <RebusGame onExit={() => setActivePuzzle(null)} />;
  }
  if (activePuzzle === "satire") {
    return <DocumentarySatireGame onExit={() => setActivePuzzle(null)} />;
  }
  if (activePuzzle === "truth_or_satire") {
    return <TruthOrSatireGame onExit={() => setActivePuzzle(null)} />;
  }

  // ============================================================================
  // ACTIVE GAME STAGE
  // ============================================================================
  if (session && question) {
    const potentialPoints =
      question.kind === "pilot_quest"
        ? [100, 70, 40, 20][Math.min(revealedHints, 3)]
        : question.kind === "detective"
          ? [100, 70, 40][Math.min(revealedHints, 2)]
          : question.maxPoints;

    const visibleCluesCount =
      question.kind === "detective" ? 1 + revealedHints : revealedHints;
    const maxExtraHints =
      question.kind === "detective"
        ? Math.max(0, (question.clues?.length ?? 0) - 1)
        : question.clues?.length ?? 0;

    const timerPct =
      question.timeLimitSec && secondsLeft !== null
        ? Math.max(0, Math.min(100, (secondsLeft / question.timeLimitSec) * 100))
        : null;

    return (
      <div className="mx-auto max-w-3xl space-y-3 px-3.5 py-3 sm:space-y-4 sm:px-6 sm:py-6">
        {/* Session HUD Header */}
        <div className="card-surface flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3 py-2 sm:px-4 sm:py-3">
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={exitToLobby}
              className="btn-tactile inline-flex min-h-[38px] items-center rounded-xl px-2.5 text-xs font-semibold text-[var(--color-ink-muted)] hover:bg-[var(--color-parchment)] hover:text-[var(--color-ink)]"
            >
              ← Режимы
            </button>
            <span className="tabular-nums text-xs font-semibold text-[var(--color-ink)] sm:text-sm">
              {question.index + 1} / {session.totalQuestions}
            </span>
            {session.dailyDate && (
              <span className="hidden items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 sm:inline-flex">
                <Calendar className="h-3 w-3" />
                {session.dailyDate}
                {session.dailyAlreadyCompleted ? " · тренировка" : ""}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 text-xs sm:gap-2 sm:text-sm">
            {typeof session.maxLives === "number" && typeof session.livesRemaining === "number" && (
              <span
                className="inline-flex items-center gap-0.5 rounded-full bg-rose-50 px-2 py-1"
                title={`Осталось жизней: ${session.livesRemaining} из ${session.maxLives}`}
                aria-label={`Жизни: ${session.livesRemaining} из ${session.maxLives}`}
              >
                {Array.from({ length: session.maxLives }).map((_, i) => {
                  const alive = i < (session.livesRemaining ?? 0);
                  return (
                    <Heart
                      key={i}
                      className={`h-3.5 w-3.5 transition ${
                        alive
                          ? "fill-rose-500 text-rose-600"
                          : "text-rose-200"
                      }`}
                    />
                  );
                })}
              </span>
            )}

            {secondsLeft !== null && !feedback && (
              <span
                className={`tabular-nums inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${
                  secondsLeft <= 5
                    ? "animate-pulse bg-rose-600 text-white"
                    : "bg-amber-100 text-amber-950"
                }`}
              >
                <Timer className="h-3.5 w-3.5" />
                {secondsLeft}с
              </span>
            )}

            {streak >= 2 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900 sm:px-2.5 sm:text-xs">
                <Flame className="h-3 w-3 text-amber-600 sm:h-3.5 sm:w-3.5" />
                {streak}
              </span>
            )}
            <span className="tabular-nums hidden rounded-full bg-[var(--color-parchment)] px-2.5 py-1 text-xs font-semibold text-[var(--color-ink-muted)] md:inline-block">
              До {potentialPoints} б.
            </span>
            <span className="tabular-nums rounded-full bg-[var(--color-ink)] px-2.5 py-1 text-xs font-bold text-amber-200 sm:px-3">
              Счёт: {session.score}
            </span>
            <SoundToggleButton compact />
          </div>
        </div>

        {/* Blitz Live Timer Bar */}
        {timerPct !== null && !feedback && (
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-parchment-deep)]">
            <div
              className={`h-full transition-all duration-1000 ease-linear ${
                (secondsLeft ?? 20) <= 5 ? "bg-rose-500" : "bg-[var(--color-brass)]"
              }`}
              style={{ width: `${timerPct}%` }}
            />
          </div>
        )}

        {/* Segmented Step Dots */}
        <div
          className="grid gap-1"
          style={{
            gridTemplateColumns: `repeat(${session.totalQuestions}, minmax(0, 1fr))`,
          }}
          aria-hidden="true"
        >
          {Array.from({ length: session.totalQuestions }).map((_, i) => {
            const state = historyDots[i];
            const isCurrent = i === question.index && !feedback;
            return (
              <div
                key={i}
                className={`h-1.5 rounded-full transition-colors sm:h-2 ${
                  state === "correct"
                    ? "bg-emerald-500"
                    : state === "wrong"
                      ? "bg-rose-400"
                      : isCurrent
                        ? "bg-[var(--color-brass)]"
                        : "bg-[var(--color-parchment-deep)]"
                }`}
              />
            );
          })}
        </div>

        {/* Question Surface */}
        <div key={question.questionId} className="animate-enter card-surface rounded-3xl p-4 sm:p-8">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 sm:mb-3">
            {question.metaLabel ? (
              <span className="inline-flex rounded-full bg-[var(--color-parchment)] px-2.5 py-1 text-[11px] font-semibold text-[var(--color-ink-muted)] sm:px-3 sm:text-xs">
                {question.metaLabel}
              </span>
            ) : (
              <span />
            )}
            {question.kind !== "timeline" && (
              <span className="hidden items-center gap-1 text-[11px] text-[var(--color-ink-muted)] sm:inline-flex">
                <Keyboard className="h-3.5 w-3.5" />
                Клавиши 1–4 для ответа
              </span>
            )}
          </div>

          {question.intro && (
            <p className="mb-2.5 text-xs leading-relaxed text-[var(--color-ink-muted)] sm:mb-3 sm:text-sm">
              {question.intro}
            </p>
          )}

          {question.situation && (
            <div className="mb-3 rounded-2xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/60 p-3 text-xs leading-relaxed text-[var(--color-ink)] sm:mb-4 sm:p-4 sm:text-sm">
              <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-brass-dark)]">
                Историческая ситуация
              </div>
              {question.situation}
            </div>
          )}

          {question.visualUrl && (
            <div className="mb-3 flex items-center gap-3.5 rounded-2xl border border-[var(--color-border-warm)]/70 bg-[var(--color-parchment)]/45 p-2.5 sm:mb-4">
              <img
                src={question.visualUrl}
                alt=""
                className="h-16 w-16 shrink-0 rounded-xl object-cover shadow-2xs sm:h-20 sm:w-20"
              />
              <div className="text-xs leading-relaxed text-[var(--color-ink-muted)]">
                Архивный портрет из верифицированного реестра JCWC
              </div>
            </div>
          )}

          <h2 className="font-display text-[1.125rem] font-bold leading-snug text-[var(--color-ink)] sm:text-2xl">
            {question.prompt}
          </h2>

          {/* Clues / Hints */}
          {question.clues && question.clues.length > 0 && (
            <div className="mt-5 space-y-2.5">
              {question.clues.slice(0, visibleCluesCount).map((clue, i) => (
                <div
                  key={i}
                  className="animate-enter rounded-xl border border-amber-200 bg-amber-50/75 p-3.5 text-sm leading-relaxed text-amber-950"
                >
                  <span className="font-semibold text-amber-900">
                    {question.kind === "detective" ? `Улика ${i + 1}: ` : `Подсказка ${i + 1}: `}
                  </span>
                  {clue}
                </div>
              ))}

              {!feedback && revealedHints < maxExtraHints && (
                <button
                  type="button"
                  onClick={() => {
                    playHintSound();
                    setRevealedHints((h) => h + 1);
                  }}
                  className="btn-tactile inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-white px-4 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-50"
                >
                  <HelpCircle className="h-4 w-4" />
                  Открыть подсказку ({revealedHints + 1}/{maxExtraHints})
                  <kbd className="ml-1 hidden rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 font-mono text-[10px] sm:inline">
                    H
                  </kbd>
                </button>
              )}
            </div>
          )}

          {/* Multiple Choice Options */}
          {question.kind !== "timeline" && question.options && (
            <div className="mt-4 grid gap-2 sm:mt-6 sm:gap-2.5">
              {question.options.map((opt, idx) => {
                const letter = ["A", "B", "C", "D"][idx];
                let btnStyle =
                  "border-[var(--color-border-warm)] bg-white hover:border-[var(--color-brass)] hover:bg-[var(--color-brass-soft)]/45 text-[var(--color-ink)]";

                if (feedback) {
                  if (idx === feedback.correctOptionIndex) {
                    btnStyle = "border-emerald-500 bg-emerald-50 text-emerald-950 font-semibold";
                  } else if (idx === selectedOption && !feedback.isCorrect) {
                    btnStyle = "border-rose-400 bg-rose-50 text-rose-950";
                  } else {
                    btnStyle = "border-[var(--color-border-warm)]/60 bg-slate-50/70 text-slate-400";
                  }
                }

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={Boolean(feedback) || loading}
                    onClick={() => submitChoice(idx)}
                    className={`btn-tactile flex min-h-[52px] items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 text-left text-[15px] sm:p-4 sm:text-base ${btnStyle}`}
                  >
                    <div className="flex items-start gap-3">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--color-parchment)] font-mono text-xs font-bold text-[var(--color-ink)]">
                        {letter}
                      </span>
                      <span className="pt-0.5 leading-[1.45]">{opt}</span>
                    </div>
                    {!feedback && (
                      <kbd className="hidden shrink-0 rounded border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/60 px-1.5 py-0.5 font-mono text-[11px] text-[var(--color-ink-muted)] sm:inline">
                        {idx + 1}
                      </kbd>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Timeline Reordering UI */}
          {question.kind === "timeline" && (
            <div className="mt-6 space-y-2.5">
              <div className="text-xs font-medium text-[var(--color-ink-muted)]">
                От самой ранней эпохи (1) → к самой поздней (4):
              </div>
              {timelineOrder.map((item, idx) => {
                const solAtIdx = feedback?.timelineSolution?.[idx];
                const solForItem = feedback?.timelineSolution?.find(
                  (s) => s.personId === item.personId
                );
                const isExactSpot = Boolean(solAtIdx && solAtIdx.personId === item.personId);

                return (
                  <div
                    key={item.personId}
                    className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 ${
                      feedback
                        ? isExactSpot
                          ? "border-emerald-400 bg-emerald-50/70"
                          : "border-rose-300 bg-rose-50/60"
                        : "border-[var(--color-border-warm)] bg-[var(--color-parchment)]/45"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`tabular-nums flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${
                          feedback
                            ? isExactSpot
                              ? "bg-emerald-600"
                              : "bg-rose-500"
                            : "bg-[var(--color-ink)]"
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <div>
                        <div className="flex flex-wrap items-center gap-2 font-semibold text-[var(--color-ink)]">
                          <span>{item.fullName}</span>
                          {solForItem && (
                            <span className="rounded-md bg-white/90 px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--color-brass-dark)] shadow-2xs">
                              {solForItem.lifespan}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[var(--color-ink-muted)]">
                          {item.profession}
                        </div>
                      </div>
                    </div>
                    {!feedback && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveTimelineItem(idx, -1)}
                          className="btn-tactile rounded-xl border border-[var(--color-border-warm)] bg-white p-2 text-[var(--color-ink)] hover:border-[var(--color-brass)] disabled:opacity-30"
                          aria-label="Переместить выше"
                        >
                          <ArrowUp className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === timelineOrder.length - 1}
                          onClick={() => moveTimelineItem(idx, 1)}
                          className="btn-tactile rounded-xl border border-[var(--color-border-warm)] bg-white p-2 text-[var(--color-ink)] hover:border-[var(--color-brass)] disabled:opacity-30"
                          aria-label="Переместить ниже"
                        >
                          <ArrowDown className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}

              {!feedback && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={submitTimeline}
                  className="btn-tactile mt-2 w-full rounded-2xl bg-[var(--color-ink)] py-3.5 text-sm font-semibold text-white hover:bg-[var(--color-brass-dark)]"
                >
                  Проверить хронологический порядок
                </button>
              )}
            </div>
          )}

          {error && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800">
              {error}
            </div>
          )}

          {/* Post-Answer Verified Debrief */}
          {feedback && (
            <div
              className={`animate-enter mt-6 rounded-2xl border p-5 ${
                feedback.isCorrect
                  ? "border-emerald-300 bg-emerald-50/75"
                  : "border-rose-300 bg-rose-50/65"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 font-display text-lg font-bold">
                  {feedback.isCorrect ? (
                    <>
                      <CheckCircle2 className="h-5 w-5 text-emerald-700" />
                      <span className="text-emerald-900">
                        Верно! +{feedback.pointsAwarded} баллов
                      </span>
                      {((feedback.speedBonus ?? 0) > 0 || (feedback.comboBonus ?? 0) > 0) && (
                        <span className="rounded-full bg-emerald-200/80 px-2.5 py-0.5 font-sans text-xs font-semibold text-emerald-950">
                          {[
                            (feedback.speedBonus ?? 0) > 0
                              ? `+${feedback.speedBonus} скорость`
                              : "",
                            (feedback.comboBonus ?? 0) > 0
                              ? `+${feedback.comboBonus} серия`
                              : "",
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      )}
                    </>
                  ) : (
                    <>
                      <XCircle className="h-5 w-5 text-rose-700" />
                      <span className="text-rose-900">
                        {feedback.timedOut
                          ? "Время вышло! Минус одна жизнь"
                          : feedback.pointsAwarded > 0
                            ? `Частичное совпадение (+${feedback.pointsAwarded} б.)`
                            : "Неточный ответ"}
                      </span>
                    </>
                  )}
                </div>
                {feedback.personId && (
                  <Link
                    href={`/personalities/${feedback.personId}`}
                    target="_blank"
                    className="text-xs font-semibold text-[var(--color-brass-dark)] hover:underline"
                  >
                    Полное досье ({feedback.personId}) ↗
                  </Link>
                )}
              </div>

              {(() => {
                const { short, extra } = splitQuizExplanation(feedback.explanation);
                const hasDetails = Boolean(
                  extra || feedback.littleKnownFact || feedback.originConfirmation
                );
                return (
                  <>
                    <p className="mt-2.5 text-[15px] font-semibold leading-snug text-[var(--color-ink)]">
                      {feedback.correctAnswer}
                    </p>
                    {short && (
                      <p className="mt-1.5 max-w-[65ch] text-[15px] leading-[1.6] text-[var(--color-ink)]/92">
                        {short}
                      </p>
                    )}

                    {hasDetails && (
                      <details className="group mt-3 rounded-xl border border-[var(--color-border-warm)]/80 bg-white/85">
                        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3.5 py-2.5 text-xs font-semibold text-[var(--color-brass-dark)] select-none hover:text-[var(--color-ink)]">
                          <span className="inline-flex items-center gap-1.5">
                            <Lightbulb className="h-3.5 w-3.5 text-amber-600" />
                            Подробнее: факт и источник
                          </span>
                          <span className="font-mono text-[11px] transition-transform group-open:rotate-180">
                            ▾
                          </span>
                        </summary>
                        <div className="space-y-2.5 border-t border-[var(--color-border-warm)]/60 px-3.5 py-3 text-[13px] leading-[1.55] text-[var(--color-ink)]/85">
                          {extra && <p>{extra}</p>}
                          {feedback.littleKnownFact && (
                            <p className="rounded-lg bg-[var(--color-parchment)]/80 p-2.5">
                              <strong className="text-[var(--color-ink)]">Малоизвестный факт:</strong>{" "}
                              {feedback.littleKnownFact}
                            </p>
                          )}
                          {feedback.originConfirmation && (
                            <p className="rounded-lg bg-emerald-50/80 p-2.5 text-emerald-950">
                              <strong>Подтверждение K1–K5:</strong> {feedback.originConfirmation}
                            </p>
                          )}
                        </div>
                      </details>
                    )}
                  </>
                );
              })()}

              {feedback.unlockedCard?.isNew && (
                <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-950">
                  <Sparkles className="h-3.5 w-3.5" />
                  Новая карточка в коллекции: {feedback.unlockedCard.personName} (
                  {feedback.unlockedCard.rarity})!
                </div>
              )}

              <div className="mt-4">
                <button
                  type="button"
                  onClick={goNextQuestion}
                  className="btn-tactile flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--color-ink)] py-3.5 text-sm font-semibold text-white hover:bg-[var(--color-brass-dark)]"
                >
                  <span>
                    {feedback.nextQuestion
                      ? "Следующий вопрос"
                      : feedback.outOfLives
                        ? "Завершить марафон и посмотреть итоги"
                        : "Посмотреть итоги сессии"}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                  <kbd className="ml-1 hidden rounded bg-white/15 px-1.5 py-0.5 font-mono text-[10px] text-white/90 sm:inline">
                    Enter ↵
                  </kbd>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ============================================================================
  // MODE SELECTOR LOBBY (with 1-Click Quick Start & Daily Challenge)
  // ============================================================================
  const currentModeMeta = MODES.find((m) => m.id === selectedMode) ?? MODES[0];

  return (
    <>
      <PageHeader
        icon={Gamepad2}
        eyebrow={
          process.env.NEXT_PUBLIC_STATIC_DEMO === "1"
            ? "Игровая арена · 400 личностей и 1 200 загадок"
            : "Игровая арена · 1 200 личностей и 3 600 загадок"
        }
        title="Выберите, как играть"
        description={`${MODES.length} режимов — от классической викторины и «Блиц-выживания» до детективных досье, ребусов, сатиры и логических кроссвордов.`}
        backdropSrc="/media/derived/webp/illustrations/JQV-ILL-0006_tablet_768w.webp"
      />
      <div className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:space-y-6 sm:px-6 sm:py-8">
        {/* Compact 1-click quick start & Daily Challenge banner */}
        <div className="card-sheen relative overflow-hidden rounded-3xl bg-[#0c1726] p-5 text-white shadow-lg sm:p-6">
          <img
            src="/media/derived/webp/environments/JQV-ENV-0009_tablet_768w.webp"
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-30 mix-blend-luminosity"
          />
          <div className="pointer-events-none absolute inset-0 [background-image:radial-gradient(60%_120%_at_0%_0%,rgba(224,171,67,0.32),rgba(12,23,38,0.85)_65%)]" />
          <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-300 ring-1 ring-amber-300/25">
                <Zap className="h-5 w-5" />
              </span>
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-amber-300">
                  Мгновенный старт · Звук и достижения активны
                </div>
                <h2 className="font-display text-lg font-bold leading-snug sm:text-xl">
                  Сыграйте быструю партию или примите единый вызов дня
                </h2>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={loading}
                onClick={() => startGame("daily", undefined, true)}
                className="btn-tactile inline-flex items-center justify-center gap-2 rounded-full border border-emerald-400/40 bg-emerald-500/20 px-5 py-2.5 text-sm font-semibold text-emerald-100 backdrop-blur-xs hover:bg-emerald-500/35 disabled:opacity-50"
              >
                <Calendar className="h-4 w-4 text-emerald-300" />
                Дневной квиз
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => startGame("classic", undefined, true)}
                className="btn-tactile inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[var(--color-brass)] px-6 py-2.5 text-sm font-semibold text-white shadow-[0_10px_30px_-8px_rgba(192,138,43,0.7)] hover:bg-[#d29a35] disabled:opacity-50"
              >
                Быстрый старт
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* «Поле чудес» — separate interactive wheel mode */}
        <Link
          href="/wheel"
          onClick={() => playClickSound()}
          className="btn-tactile group relative flex items-center gap-4 overflow-hidden rounded-3xl border border-[#7a5512]/40 bg-[linear-gradient(120deg,#0f1d30,#1f3a5f_55%,#7a2e2e)] p-4 text-white shadow-[var(--shadow-card)] hover:shadow-[var(--shadow-card-hover)] sm:p-5"
        >
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-4 border-[#f5d27a] bg-[#0f1d30] text-[#f5d27a] shadow-lg transition-transform duration-700 group-hover:rotate-180">
            <Disc3 className="h-7 w-7" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="inline-block rounded-full bg-[#f5d27a] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#1c1408]">
              Новый режим
            </span>
            <span className="mt-1 block font-display text-lg font-bold sm:text-xl">Поле чудес</span>
            <span className="block text-[13px] leading-snug text-white/80">
              Крутите барабан, называйте буквы и отгадывайте фамилии исторических личностей.
            </span>
          </span>
          <ArrowRight className="h-5 w-5 shrink-0 text-[#f5d27a] transition-transform group-hover:translate-x-1" />
        </Link>

        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-xl font-bold text-[var(--color-ink)]">
            Все игровые режимы
          </h2>
          <div className="flex items-center gap-2.5">
            <span className="text-xs text-[var(--color-ink-muted)]">{MODES.length} режимов</span>
            <SoundToggleButton />
          </div>
        </div>

        {/* 8 Illustrated Mode Cards with distinct accents */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {MODES.map((m) => {
            const Icon = m.icon;
            const active = selectedMode === m.id;
            const accent = MODE_ACCENT[m.id];
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  playClickSound();
                  setSelectedMode(m.id);
                }}
                aria-pressed={active}
                className={`btn-tactile group relative flex flex-col justify-between overflow-hidden rounded-3xl border bg-white text-left transition-shadow ${
                  active
                    ? "shadow-[var(--shadow-card-hover)]"
                    : "border-[var(--color-border-warm)] shadow-[var(--shadow-card)] hover:shadow-[var(--shadow-card-hover)]"
                }`}
                style={
                  active
                    ? {
                        borderColor: accent.color,
                        boxShadow: `0 0 0 3px ${accent.tint}, var(--shadow-card-hover)`,
                      }
                    : undefined
                }
              >
                {/* Illustrated Mode Banner */}
                <div className="card-sheen relative h-26 w-full overflow-hidden bg-[#101e33]">
                  <img
                    src={accent.img}
                    alt=""
                    loading="lazy"
                    className="img-zoom h-full w-full object-cover opacity-80"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0c1726]/85 via-[#0c1726]/30 to-transparent" />
                  <div className="absolute inset-x-4 top-3 flex items-center justify-between gap-2">
                    <span
                      className="flex h-10 w-10 items-center justify-center rounded-2xl text-white shadow-md ring-1 ring-white/25 backdrop-blur-xs"
                      style={{ background: accent.color }}
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="rounded-full bg-white/92 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--color-ink)] shadow-xs backdrop-blur-md">
                      {m.tag}
                    </span>
                  </div>
                </div>

                <div className="flex flex-1 flex-col justify-between p-4 pt-3.5">
                  <div>
                    <h3 className="font-display text-base font-bold text-[var(--color-ink)] group-hover:text-[var(--color-brass-dark)] sm:text-lg">
                      {m.title}
                    </h3>
                    <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--color-ink-muted)]">
                      {m.subtitle}
                    </p>
                  </div>
                  <div className="mt-4 flex flex-col gap-2.5 border-t border-[var(--color-border-warm)]/50 pt-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-[var(--color-ink-muted)]">
                        {m.rounds}
                      </span>
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                          active ? "text-white" : "border-[var(--color-border-warm)] text-transparent"
                        }`}
                        style={
                          active ? { background: accent.color, borderColor: accent.color } : undefined
                        }
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      </span>
                    </div>
                    <span
                      role="button"
                      tabIndex={0}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedMode(m.id);
                        startGame(m.id);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          e.stopPropagation();
                          setSelectedMode(m.id);
                          startGame(m.id);
                        }
                      }}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:opacity-90"
                      style={{ background: accent.color }}
                    >
                      <Gamepad2 className="h-3.5 w-3.5" />
                      Начать квиз
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Sticky launch bar — primary CTA always in reach */}
        <div className="card-surface sticky bottom-[calc(72px+env(safe-area-inset-bottom))] z-20 rounded-3xl p-2.5 shadow-[0_-8px_32px_-12px_rgba(15,29,48,0.22)] sm:p-5 lg:bottom-4 lg:shadow-[0_-8px_40px_-12px_rgba(15,29,48,0.25)]">
          {/* Phones: one compact row (mode · settings icon · start) so the bar
              doesn't cover a third of the screen above the tab bar. */}
          <div className="flex items-center justify-between gap-2 sm:flex-wrap sm:gap-3">
            <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
              <span
                className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white min-[360px]:flex"
                style={{ background: MODE_ACCENT[selectedMode].color }}
              >
                <currentModeMeta.icon className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <div className="hidden text-[11px] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)] min-[400px]:block">
                  Выбран режим
                </div>
                <h3 className="line-clamp-2 font-display text-sm font-bold leading-tight text-[var(--color-ink)] [hyphens:auto] [overflow-wrap:anywhere] min-[400px]:text-base sm:text-lg">
                  {currentModeMeta.title}
                </h3>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              {selectedMode !== "pilot_quest" &&
                selectedMode !== "daily" &&
                selectedMode !== "word_search" &&
                selectedMode !== "cryptic_crossword" &&
                selectedMode !== "investigation" &&
                selectedMode !== "rebus" &&
                selectedMode !== "satire" &&
                selectedMode !== "truth_or_satire" && (
                <button
                  type="button"
                  onClick={() => setShowFilters((v) => !v)}
                  aria-expanded={showFilters}
                  aria-label="Настроить партию"
                  className={`btn-tactile inline-flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-full border px-3 text-xs font-semibold hover:border-[var(--color-brass)] sm:h-auto sm:px-4 sm:py-2.5 ${
                    showFilters
                      ? "border-[var(--color-ink)] bg-[var(--color-parchment)] text-[var(--color-ink)]"
                      : "border-[var(--color-border-warm)] bg-white text-[var(--color-ink)]"
                  }`}
                >
                  <SlidersHorizontal className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                  <span className="hidden sm:inline">Настроить</span>
                  <ChevronDown
                    className={`hidden h-3.5 w-3.5 transition-transform sm:block ${
                      showFilters ? "rotate-180" : ""
                    }`}
                  />
                </button>
              )}

              <button
                type="button"
                disabled={loading}
                onClick={() => startGame()}
                className="btn-tactile inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-[var(--color-ink)] px-4 text-sm font-semibold text-white shadow-sm hover:bg-[var(--color-brass-dark)] disabled:opacity-50 sm:h-auto sm:px-6 sm:py-2.5"
              >
                <Gamepad2 className="h-4 w-4" />
                {loading ? "Готовим…" : "Начать квиз"}
              </button>
            </div>
          </div>

          {selectedMode === "pilot_quest" && (
            <div className="mt-4 border-t border-[var(--color-border-warm)]/60 pt-4">
              <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
                Выберите конкретный сюжет или случайный марафон из 5 квизов
              </label>
              <select
                value={selectedQuestId}
                onChange={(e) => setSelectedQuestId(e.target.value)}
                className="mt-2 w-full rounded-2xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/50 px-3.5 py-2.5 text-sm text-[var(--color-ink)]"
              >
                <option value="random">
                  Случайный марафон (5 из {pilotQuests.length} квизов)
                </option>
                {pilotQuests.map((q) => (
                  <option key={q.questId} value={q.questId}>
                    Квиз {q.questNumber}. {q.title} (уровень {q.difficulty}/5)
                  </option>
                ))}
              </select>
            </div>
          )}

          {selectedMode !== "pilot_quest" && selectedMode !== "daily" && showFilters && (
            <div className="animate-enter mt-4 grid gap-3 border-t border-[var(--color-border-warm)]/60 pt-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--color-ink-muted)]">
                  Историческая эпоха
                </label>
                <select
                  value={era}
                  onChange={(e) => setEra(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/50 px-3 py-2 text-sm"
                >
                  <option value="all">Все эпохи</option>
                  {eras.map((e) => (
                    <option key={e} value={e}>
                      {e}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--color-ink-muted)]">
                  Область вклада
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/50 px-3 py-2 text-sm"
                >
                  <option value="all">Все категории</option>
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--color-ink-muted)]">
                  Уровень сложности
                </label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/50 px-3 py-2 text-sm"
                >
                  <option value="all">Любая (1–5)</option>
                  {[1, 2, 3, 4, 5].map((lvl) => (
                    <option key={lvl} value={lvl}>
                      Уровень {lvl}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {error && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800">
              {error}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
