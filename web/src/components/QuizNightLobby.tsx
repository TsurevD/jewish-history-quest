"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { gaEvent } from "@/lib/gtag";
import {
  Bell,
  Camera,
  Check,
  CheckSquare,
  Clock,
  Copy,
  Disc3,
  ExternalLink,
  HelpCircle,
  Languages,
  Monitor,
  Music,
  Play,
  QrCode,
  Radio,
  RotateCcw,
  Sparkles,
  Square,
  Trophy,
  Volume2,
  X,
} from "lucide-react";

interface PackSummary {
  quizId: string;
  title: string;
  theme: string;
  description: string;
  durationMinutes: number;
  roundsCount: number;
}

interface RecentRoomSummary {
  code: string;
  packId: string;
  title: string;
  status: string;
  currentRoundIndex: number;
  createdAt: string;
}

const HOST_CHECKLIST = [
  "Открыть «Экран проектора» в отдельном окне (F11 / полный экран)",
  "Проверить звук в зале через звуковой пульт ниже (Гонг старта)",
  "Показать залу QR-код или 6-значный код комнаты для регистрации команд",
  "Провести тестовый раунд или объявить правила таймера и финальной ставки ×2",
  "Подготовить 1–2 спецраунда на выбор (Музыкальный клезмер / Фото-квиз / Правда или миф)",
];

const SPECIAL_STAGE_ROUNDS = [
  {
    title: "Музыкальный клезмер-раунд",
    sub: "94 очищенные записи + режим ведущего",
    href: "/klezmer",
    icon: Music,
    badge: "Аудио",
  },
  {
    title: "Фото-раунд на проекторе",
    sub: "21 тематический пак · 460 реальных фото",
    href: "/photo-quiz",
    icon: Camera,
    badge: "Визуал",
  },
  {
    title: "Блиц «Правда или миф»",
    sub: "40 быстрых карточек для разогрева зала",
    href: "/myths",
    icon: HelpCircle,
    badge: "Разогрев",
  },
  {
    title: "Поле чудес с залом",
    sub: "Барабан, сектора и отгадывание букв",
    href: "/wheel",
    icon: Disc3,
    badge: "Интерактив",
  },
  {
    title: "Раунд «Современный иврит»",
    sub: "5 квизов · живые слова и неологизмы",
    href: "/words",
    icon: Languages,
    badge: "Язык",
  },
];

function playBroadcastCue(kind: "start" | "warn" | "stop" | "fanfare") {
  if (typeof window === "undefined") return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;

  const ctx = new AudioCtx();
  const now = ctx.currentTime;

  const tone = (
    freq: number,
    startOffset: number,
    duration: number,
    type: OscillatorType = "sine",
    gainVal = 0.22
  ) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now + startOffset);
    gain.gain.setValueAtTime(0.001, now + startOffset);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + startOffset + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + startOffset);
    osc.stop(now + startOffset + duration + 0.02);
  };

  if (kind === "start") {
    tone(523.25, 0, 0.45, "triangle", 0.25);
    tone(659.25, 0.12, 0.55, "triangle", 0.22);
    tone(783.99, 0.24, 0.85, "sine", 0.24);
  } else if (kind === "warn") {
    tone(880, 0, 0.14, "sine", 0.2);
    tone(880, 0.2, 0.14, "sine", 0.2);
  } else if (kind === "stop") {
    tone(330, 0, 0.35, "sawtooth", 0.16);
    tone(246.94, 0.22, 0.6, "sawtooth", 0.18);
  } else if (kind === "fanfare") {
    tone(523.25, 0, 0.22, "triangle", 0.24);
    tone(659.25, 0.18, 0.22, "triangle", 0.24);
    tone(783.99, 0.36, 0.22, "triangle", 0.24);
    tone(1046.5, 0.54, 0.9, "triangle", 0.28);
  }
}

export function QuizNightLobby({
  packs,
  recentRooms = [],
}: {
  packs: PackSummary[];
  recentRooms?: RecentRoomSummary[];
}) {
  const router = useRouter();
  const [packId, setPackId] = useState(packs[0]?.quizId ?? "QUIZ_NIGHT_01");
  const [customTitle, setCustomTitle] = useState("");
  const [creating, setCreating] = useState(false);
  const [screenCode, setScreenCode] = useState(recentRooms[0]?.code ?? "");
  const [error, setError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [qrCodeRoom, setQrCodeRoom] = useState<string | null>(null);
  const [checkedSteps, setCheckedSteps] = useState<number[]>([]);

  // Broadcast Stage Timer
  const [timerSec, setTimerSec] = useState(45);
  const [timerRunning, setTimerRunning] = useState(false);
  const warnedRef = useRef(false);

  useEffect(() => {
    if (!timerRunning) return;
    const id = setInterval(() => {
      setTimerSec((prev) => {
        if (prev === 11 && !warnedRef.current) {
          warnedRef.current = true;
          playBroadcastCue("warn");
        }
        if (prev <= 1) {
          setTimerRunning(false);
          playBroadcastCue("stop");
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [timerRunning]);

  const startPresetTimer = (sec: number) => {
    warnedRef.current = false;
    setTimerSec(sec);
    setTimerRunning(true);
    playBroadcastCue("start");
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError(null);
    try {
      const res = await fetch("/api/quiz-night/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packId, title: customTitle.trim() || undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Не удалось создать комнату");
      gaEvent("quiz_night_room_created", { game_mode: "quiz_night", pack_id: packId });
      router.push(`/quiz-night/host/${data.code}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка создания комнаты");
    } finally {
      setCreating(false);
    }
  };

  const copyTeamLink = (code: string) => {
    const url = `${window.location.origin}/quiz-night/play/${code}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const toggleCheck = (idx: number) => {
    setCheckedSteps((prev) =>
      prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx]
    );
  };

  const activePack = packs.find((p) => p.quizId === packId) ?? packs[0];

  const statusBadge = (status: string) => {
    if (status === "live") return "bg-emerald-100 text-emerald-800 border-emerald-200";
    if (status === "finished") return "bg-slate-100 text-slate-600 border-slate-200";
    return "bg-amber-100 text-amber-900 border-amber-200";
  };

  const statusLabel = (status: string) => {
    if (status === "live") return "В эфире";
    if (status === "finished") return "Завершена";
    return "Лобби";
  };

  const qrInviteUrl =
    qrCodeRoom && typeof window !== "undefined"
      ? `${window.location.origin}/quiz-night/play/${qrCodeRoom}`
      : "";

  return (
    <div className="space-y-8">
      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-3.5 text-sm font-medium text-rose-800">
          {error}
        </div>
      )}

      {/* Top Row: Scenario Constructor + Live Rooms Desk */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left 7 cols: Visual Scenario Picker & Room Launcher */}
        <form
          onSubmit={handleCreateRoom}
          className="flex flex-col justify-between rounded-3xl border border-[var(--color-border-warm)] bg-white p-6 shadow-[var(--shadow-card)] lg:col-span-7 sm:p-7"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-brass-soft)] px-3 py-1 text-xs font-semibold text-[var(--color-brass-dark)]">
                <Trophy className="h-3.5 w-3.5" />
                Шаг 1 · Выбор сценария и запуск
              </span>
              <span className="text-xs text-[var(--color-ink-muted)]">
                Доступно пакетов: {packs.length}
              </span>
            </div>

            <h2 className="mt-3 font-display text-2xl font-bold text-[var(--color-ink)]">
              Создать новую комнату ведущего
            </h2>

            {/* Visual Pack Selector Cards */}
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {packs.map((p) => {
                const selected = p.quizId === packId;
                return (
                  <button
                    key={p.quizId}
                    type="button"
                    onClick={() => setPackId(p.quizId)}
                    className={`rounded-2xl border p-4 text-left transition-all ${
                      selected
                        ? "border-[var(--color-brass)] bg-[var(--color-parchment)] ring-2 ring-[var(--color-brass)]/25"
                        : "border-[var(--color-border-warm)] bg-white hover:border-[var(--color-brass)]/60"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-brass-dark)]">
                      <span>{p.roundsCount} раундов</span>
                      <span>{p.durationMinutes} мин</span>
                    </div>
                    <div className="mt-1.5 font-display text-base font-bold text-[var(--color-ink)]">
                      {p.title}
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--color-ink-muted)]">
                      {p.theme}
                    </p>
                  </button>
                );
              })}
            </div>

            {activePack && (
              <div className="mt-4 rounded-2xl border border-[var(--color-border-warm)]/80 bg-[var(--color-parchment)]/65 p-4 text-xs leading-relaxed text-[var(--color-ink-muted)]">
                <strong className="text-[var(--color-ink)]">О пакете:</strong>{" "}
                {activePack.description}
              </div>
            )}

            <div className="mt-4">
              <label className="block text-xs font-semibold text-[var(--color-ink-muted)]">
                Название вашего вечера (покажется на экране проектора)
              </label>
              <input
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="Например: Вечер Jewish History Quest · Смоленск"
                className="mt-1.5 w-full rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/40 px-4 py-2.5 text-sm text-[var(--color-ink)] focus:border-[var(--color-brass)] focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={creating}
              className="btn-tactile inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#c08a2b] to-[#d49b35] px-5 py-3.5 text-sm font-bold text-white shadow-md hover:brightness-105 disabled:opacity-50"
            >
              <Play className="h-4 w-4" />
              {creating ? "Создаём комнату..." : "Запустить пульт ведущего"}
            </button>
          </div>
        </form>

        {/* Right 5 cols: Broadcast Soundboard + Stage Timer + Quick Projector */}
        <div className="flex flex-col gap-5 lg:col-span-5">
          {/* Broadcast Stage Timer & Soundboard */}
          <div className="rounded-3xl border border-[#243B5E] bg-gradient-to-br from-[#0e1a2c] to-[#172943] p-6 text-white shadow-md">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-300">
                <Radio className="h-3.5 w-3.5" />
                Звуковой пульт и таймер зала
              </span>
              <Volume2 className="h-4 w-4 text-slate-400" />
            </div>

            <div className="mt-4 flex items-center justify-between rounded-2xl border border-white/10 bg-black/25 px-5 py-3.5">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-slate-400">
                  Обратный отсчёт
                </div>
                <div
                  className={`font-mono text-3xl font-bold ${
                    timerSec <= 10 && timerRunning ? "text-rose-400" : "text-amber-300"
                  }`}
                >
                  {Math.floor(timerSec / 60)}:
                  {String(timerSec % 60).padStart(2, "0")}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTimerRunning((r) => !r)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
                >
                  {timerRunning ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  {timerRunning ? "Стоп" : "Старт"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTimerRunning(false);
                    setTimerSec(45);
                  }}
                  aria-label="Сбросить таймер"
                  className="rounded-xl border border-white/15 bg-white/10 p-2 text-slate-200 hover:bg-white/20"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              {[30, 45, 60, 90].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => startPresetTimer(s)}
                  className="rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 font-mono text-xs font-semibold text-slate-200 hover:bg-amber-400/20 hover:text-amber-200"
                >
                  <Clock className="mr-1 inline h-3 w-3" />
                  {s}с
                </button>
              ))}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => playBroadcastCue("start")}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-400/30 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25"
              >
                <Bell className="h-3.5 w-3.5" />
                Гонг старта
              </button>
              <button
                type="button"
                onClick={() => playBroadcastCue("warn")}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-400/30 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/25"
              >
                <Clock className="h-3.5 w-3.5" />
                Сигнал 10 сек
              </button>
              <button
                type="button"
                onClick={() => playBroadcastCue("stop")}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-400/30 bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/25"
              >
                <Square className="h-3.5 w-3.5" />
                Время вышло
              </button>
              <button
                type="button"
                onClick={() => playBroadcastCue("fanfare")}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-sky-400/30 bg-sky-500/15 px-3 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-500/25"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Фанфары победы
              </button>
            </div>
          </div>

          {/* Quick Open Projector by Code */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const code = screenCode.trim().toUpperCase();
              if (code) window.open(`/quiz-night/screen/${code}`, "_blank");
            }}
            className="rounded-3xl border border-[var(--color-border-warm)] bg-white p-5 shadow-[var(--shadow-card)]"
          >
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--color-brass-dark)]">
              <Monitor className="h-4 w-4" />
              Быстрый запуск проектора
            </div>
            <div className="mt-3 flex gap-2">
              <input
                type="text"
                value={screenCode}
                onChange={(e) => setScreenCode(e.target.value.toUpperCase())}
                placeholder="КОД КОМНАТЫ"
                maxLength={8}
                className="min-w-0 flex-1 rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/50 px-3.5 py-2 font-mono text-sm font-bold tracking-widest text-[var(--color-ink)] uppercase"
              />
              <button
                type="submit"
                className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-ink)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--color-brass-dark)]"
              >
                Открыть <ExternalLink className="h-3.5 w-3.5" />
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Active & Recent Rooms Table */}
      <section className="rounded-3xl border border-[var(--color-border-warm)] bg-white p-6 shadow-[var(--shadow-card)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-brass-dark)]">
              Управление сессиями
            </div>
            <h2 className="mt-0.5 font-display text-xl font-bold text-[var(--color-ink)]">
              Ваши недавние комнаты Quiz Night
            </h2>
          </div>
          <span className="text-xs text-[var(--color-ink-muted)]">
            Команды заходят только по выданному вами коду или QR
          </span>
        </div>

        {recentRooms.length === 0 ? (
          <p className="mt-4 rounded-2xl border border-dashed border-[var(--color-border-warm)] bg-[var(--color-parchment)]/40 p-6 text-center text-sm text-[var(--color-ink-muted)]">
            Пока нет созданных комнат — выберите сценарий выше и нажмите «Запустить пульт ведущего».
          </p>
        ) : (
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {recentRooms.map((r) => (
              <div
                key={r.code}
                className="flex flex-col justify-between gap-3 rounded-2xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/45 p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-[var(--color-ink)] px-2.5 py-0.5 font-mono text-xs font-bold tracking-widest text-amber-200">
                        {r.code}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusBadge(
                          r.status
                        )}`}
                      >
                        {statusLabel(r.status)}
                      </span>
                    </div>
                    <div className="mt-2 font-display text-base font-bold text-[var(--color-ink)]">
                      {r.title}
                    </div>
                    <div className="mt-0.5 text-xs text-[var(--color-ink-muted)]">
                      Пакет: {r.packId} · Раунд {r.currentRoundIndex + 1}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Link
                    href={`/quiz-night/host/${r.code}`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-ink)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--color-brass-dark)]"
                  >
                    <Play className="h-3 w-3" />
                    Пульт
                  </Link>
                  <a
                    href={`/quiz-night/screen/${r.code}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border-warm)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--color-ink)] hover:bg-[var(--color-brass-soft)]"
                  >
                    <Monitor className="h-3 w-3" />
                    Проектор
                  </a>
                  <button
                    type="button"
                    onClick={() => copyTeamLink(r.code)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border-warm)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--color-ink)] hover:bg-[var(--color-brass-soft)]"
                  >
                    {copiedCode === r.code ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-600" />
                        Скопировано
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        Ссылка командам
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setQrCodeRoom(r.code)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border-warm)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--color-ink)] hover:bg-[var(--color-brass-soft)]"
                  >
                    <QrCode className="h-3 w-3" />
                    QR
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Special Live Rounds Launcher + Host Checklist */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-3xl border border-[var(--color-border-warm)] bg-white p-6 shadow-[var(--shadow-card)] lg:col-span-7">
          <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-brass-dark)]">
            Арсенал ведущего
          </div>
          <h2 className="mt-0.5 font-display text-xl font-bold text-[var(--color-ink)]">
            Спецраунды для проектора в 1 клик
          </h2>
          <p className="mt-1 text-xs text-[var(--color-ink-muted)]">
            Комбинируйте командный Quiz Night с музыкальными, визуальными и интерактивными раундами в новой вкладке.
          </p>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {SPECIAL_STAGE_ROUNDS.map((item) => {
              const Icon = item.icon;
              return (
                <a
                  key={item.href}
                  href={item.href}
                  target="_blank"
                  rel="noreferrer"
                  className="group flex items-start gap-3 rounded-2xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/45 p-3.5 transition-colors hover:border-[var(--color-brass)] hover:bg-[var(--color-parchment)]"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--color-ink)] text-amber-200 group-hover:bg-[var(--color-brass-dark)] group-hover:text-white">
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-bold text-[var(--color-ink)]">
                        {item.title}
                      </span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[var(--color-ink-muted)]" />
                    </div>
                    <div className="mt-0.5 text-xs text-[var(--color-ink-muted)]">
                      {item.sub}
                    </div>
                  </div>
                </a>
              );
            })}
          </div>
        </section>

        <section className="rounded-3xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/75 p-6 shadow-[var(--shadow-card)] lg:col-span-5">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-brass-dark)]">
                Регламент шоу
              </div>
              <h2 className="mt-0.5 font-display text-xl font-bold text-[var(--color-ink)]">
                Чек-лист перед стартом
              </h2>
            </div>
            <span className="rounded-full bg-white px-2.5 py-1 font-mono text-xs font-bold text-[var(--color-ink)] ring-1 ring-[var(--color-border-warm)]">
              {checkedSteps.length}/{HOST_CHECKLIST.length}
            </span>
          </div>

          <ul className="mt-4 space-y-2.5">
            {HOST_CHECKLIST.map((step, i) => {
              const done = checkedSteps.includes(i);
              return (
                <li key={i}>
                  <button
                    type="button"
                    onClick={() => toggleCheck(i)}
                    className={`flex w-full items-start gap-2.5 rounded-xl border p-3 text-left text-xs leading-relaxed transition-colors ${
                      done
                        ? "border-emerald-300 bg-emerald-50/80 text-emerald-950 line-through opacity-80"
                        : "border-[var(--color-border-warm)] bg-white text-[var(--color-ink)] hover:border-[var(--color-brass)]"
                    }`}
                  >
                    <CheckSquare
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        done ? "text-emerald-600" : "text-[var(--color-brass-dark)]"
                      }`}
                    />
                    <span>{step}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      {/* QR Code Modal for Hall Projection */}
      {qrCodeRoom && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setQrCodeRoom(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-md rounded-3xl border border-[var(--color-border-warm)] bg-white p-7 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-widest text-[var(--color-brass-dark)]">
                Вход команд в комнату
              </span>
              <button
                type="button"
                onClick={() => setQrCodeRoom(null)}
                className="rounded-full p-1 text-[var(--color-ink-muted)] hover:bg-[var(--color-parchment)]"
                aria-label="Закрыть"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-3 font-mono text-4xl font-black tracking-[0.2em] text-[var(--color-ink)]">
              {qrCodeRoom}
            </div>

            {qrInviteUrl && (
              <div className="mx-auto mt-5 inline-block rounded-2xl border border-[var(--color-border-warm)] bg-white p-3 shadow-sm">
                <img
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=260x260&data=${encodeURIComponent(
                    qrInviteUrl
                  )}`}
                  alt={`QR-код для входа в комнату ${qrCodeRoom}`}
                  className="h-60 w-60"
                />
              </div>
            )}

            <p className="mt-4 break-all font-mono text-xs text-[var(--color-ink-muted)]">
              {qrInviteUrl}
            </p>

            <button
              type="button"
              onClick={() => copyTeamLink(qrCodeRoom)}
              className="btn-tactile mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--color-ink)] px-4 py-3 text-sm font-semibold text-white hover:bg-[var(--color-brass-dark)]"
            >
              <Copy className="h-4 w-4" />
              {copiedCode === qrCodeRoom ? "Ссылка скопирована!" : "Скопировать ссылку для команд"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
