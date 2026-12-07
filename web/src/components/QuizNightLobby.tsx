"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Monitor, Play, Trophy, Users } from "lucide-react";

interface PackSummary {
  quizId: string;
  title: string;
  theme: string;
  description: string;
  durationMinutes: number;
  roundsCount: number;
}

export function QuizNightLobby({ packs }: { packs: PackSummary[] }) {
  const router = useRouter();
  const [packId, setPackId] = useState(packs[0]?.quizId ?? "QUIZ_NIGHT_01");
  const [customTitle, setCustomTitle] = useState("");
  const [creating, setCreating] = useState(false);

  const [joinCode, setJoinCode] = useState("");
  const [teamName, setTeamName] = useState("");
  const [captainName, setCaptainName] = useState("");
  const [joining, setJoining] = useState(false);

  const [screenCode, setScreenCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError(null);
    try {
      const res = await fetch("/api/quiz-night/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packId, title: customTitle || undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Не удалось создать комнату");
      router.push(`/quiz-night/host/${data.code}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка создания комнаты");
    } finally {
      setCreating(false);
    }
  };

  const handleJoinTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = joinCode.trim().toUpperCase();
    if (!code) return;
    setJoining(true);
    setError(null);
    try {
      const res = await fetch(`/api/quiz-night/rooms/${code}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ teamName, captainName }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Не удалось подключиться");
      router.push(`/quiz-night/play/${code}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка входа");
    } finally {
      setJoining(false);
    }
  };

  const handleOpenScreen = (e: React.FormEvent) => {
    e.preventDefault();
    const code = screenCode.trim().toUpperCase();
    if (code) router.push(`/quiz-night/screen/${code}`);
  };

  const activePack = packs.find((p) => p.quizId === packId) ?? packs[0];

  return (
    <div className="space-y-8">
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* 1. Host Launch Card */}
        <form
          onSubmit={handleCreateRoom}
          className="flex flex-col justify-between rounded-2xl border-2 border-[var(--color-brass)] bg-white p-6 shadow-sm"
        >
          <div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--color-ink)] text-amber-200">
              <Trophy className="h-6 w-6" />
            </div>
            <h2 className="mt-4 font-display text-xl font-bold text-[var(--color-ink)]">
              Запустить как ведущий
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[var(--color-ink-muted)]">
              Создаёт живую комнату с пультом ведущего, таймером, проверкой ответов команд и
              отдельным экраном для проектора.
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--color-ink-muted)]">
                  Пакет игры
                </label>
                <select
                  value={packId}
                  onChange={(e) => setPackId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/50 px-3 py-2 text-sm"
                >
                  {packs.map((p) => (
                    <option key={p.quizId} value={p.quizId}>
                      {p.title} ({p.roundsCount} раундов, {p.durationMinutes} мин)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--color-ink-muted)]">
                  Название вечера (опционально)
                </label>
                <input
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder="Например: Вечер в культурном центре"
                  className="mt-1 w-full rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/40 px-3 py-2 text-sm"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={creating}
            className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--color-ink)] py-3 text-sm font-semibold text-white transition hover:bg-[var(--color-brass-dark)] disabled:opacity-50"
          >
            <Play className="h-4 w-4" />
            {creating ? "Создаём комнату..." : "Создать комнату ведущего"}
          </button>
        </form>

        {/* 2. Team Join Card */}
        <form
          onSubmit={handleJoinTeam}
          className="flex flex-col justify-between rounded-2xl border border-[var(--color-border-warm)] bg-white p-6 shadow-sm"
        >
          <div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--color-brass-soft)] text-[var(--color-brass-dark)]">
              <Users className="h-6 w-6" />
            </div>
            <h2 className="mt-4 font-display text-xl font-bold text-[var(--color-ink)]">
              Подключиться командой
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[var(--color-ink-muted)]">
              Введите 6-значный код комнаты с экрана проектора, чтобы отправлять ответы и
              делать ставки со смартфона.
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--color-ink-muted)]">
                  Код комнаты
                </label>
                <input
                  type="text"
                  required
                  maxLength={8}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="Например: K7M9P2"
                  className="mt-1 w-full rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/40 px-3 py-2 font-mono text-sm uppercase tracking-widest"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--color-ink-muted)]">
                  Название команды
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                  placeholder="Мудрецы Александрии"
                  className="mt-1 w-full rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/40 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--color-ink-muted)]">
                  Капитан (опционально)
                </label>
                <input
                  type="text"
                  value={captainName}
                  onChange={(e) => setCaptainName(e.target.value)}
                  placeholder="Имя капитана"
                  className="mt-1 w-full rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/40 px-3 py-2 text-sm"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={joining}
            className="mt-6 w-full rounded-xl bg-[var(--color-brass)] py-3 text-sm font-semibold text-white transition hover:bg-[var(--color-brass-dark)] disabled:opacity-50"
          >
            {joining ? "Подключаем..." : "Войти в игру"}
          </button>
        </form>

        {/* 3. Projector Screen Card */}
        <form
          onSubmit={handleOpenScreen}
          className="flex flex-col justify-between rounded-2xl border border-[var(--color-border-warm)] bg-white p-6 shadow-sm"
        >
          <div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-[var(--color-ink)]">
              <Monitor className="h-6 w-6" />
            </div>
            <h2 className="mt-4 font-display text-xl font-bold text-[var(--color-ink)]">
              Экран проектора
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[var(--color-ink-muted)]">
              Режим большого экрана без спойлеров: отображает текущий вопрос, обратный
              отсчёт, раскрытый ответ и живую турнирную таблицу.
            </p>

            <div className="mt-4">
              <label className="block text-xs font-semibold text-[var(--color-ink-muted)]">
                Код комнаты
              </label>
              <input
                type="text"
                required
                maxLength={8}
                value={screenCode}
                onChange={(e) => setScreenCode(e.target.value.toUpperCase())}
                placeholder="K7M9P2"
                className="mt-1 w-full rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/40 px-3 py-2 font-mono text-sm uppercase tracking-widest"
              />
            </div>
          </div>

          <button
            type="submit"
            className="mt-6 w-full rounded-xl border border-[var(--color-ink)] bg-white py-3 text-sm font-semibold text-[var(--color-ink)] transition hover:bg-[var(--color-ink)] hover:text-white"
          >
            Открыть экран проектора
          </button>
        </form>
      </div>

      {/* Pack Passport Preview */}
      {activePack && (
        <div className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-6 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-brass-dark)]">
            Готовый верифицированный пакет · {activePack.quizId}
          </div>
          <h3 className="mt-1 font-display text-2xl font-bold text-[var(--color-ink)]">
            {activePack.title}
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-[var(--color-ink-muted)]">
            {activePack.description}
          </p>
          <div className="mt-4 flex flex-wrap gap-3 text-xs font-medium text-[var(--color-ink)]">
            <span className="rounded-full bg-[var(--color-parchment)] px-3 py-1">
              {activePack.roundsCount} раундов (35 вопросов + тай-брейкер)
            </span>
            <span className="rounded-full bg-[var(--color-parchment)] px-3 py-1">
              Длительность: ~{activePack.durationMinutes} минут
            </span>
            <span className="rounded-full bg-[var(--color-brass-soft)] px-3 py-1 text-[var(--color-brass-dark)]">
              Финальный раунд со ставками ×2
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
