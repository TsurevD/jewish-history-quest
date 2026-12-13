"use client";

import { useEffect, useRef, useState } from "react";
import {
  Eye,
  EyeOff,
  ExternalLink,
  HelpCircle,
  Music,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Sparkles,
  Volume2,
} from "lucide-react";
import type { KlezmerTrack } from "@/lib/klezmer-data";

interface KlezmerPlayerProps {
  tracks: KlezmerTrack[];
}

export function KlezmerPlayer({ tracks }: KlezmerPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const autoPlayNextRef = useRef(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [volume, setVolume] = useState(0.85);

  // Musical round mode for Quiz Night / live hosting
  const [quizMode, setQuizMode] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [revealed, setRevealed] = useState(false);

  const track = tracks[currentIndex];
  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = volume;
  }, [volume]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    setCurrentTime(0);
    setDuration(0);
    setAudioError(null);
    audio.load();
    if (autoPlayNextRef.current) {
      autoPlayNextRef.current = false;
      const playPromise = audio.play();
      if (playPromise) {
        playPromise.catch(() => {
          setIsPlaying(false);
        });
      }
    }
  }, [track.audioSrc]);

  const syncDuration = () => {
    const d = audioRef.current?.duration;
    if (d !== undefined && Number.isFinite(d) && d > 0) {
      setDuration(d);
    }
  };

  const selectTrack = (index: number, autoPlay = true) => {
    autoPlayNextRef.current = autoPlay;
    setCurrentIndex(index);
    setShowHint(false);
    setRevealed(false);
  };

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    setAudioError(null);
    if (audio.paused) {
      audio.play().catch(() => {
        audio.load();
        audio.play().catch(() => setAudioError("Не удалось воспроизвести трек. Нажмите Play ещё раз."));
      });
    } else {
      audio.pause();
    }
  };

  const prevTrack = () => {
    const nextIdx = currentIndex === 0 ? tracks.length - 1 : currentIndex - 1;
    selectTrack(nextIdx, isPlaying);
  };

  const nextTrack = () => {
    const nextIdx = currentIndex === tracks.length - 1 ? 0 : currentIndex + 1;
    selectTrack(nextIdx, isPlaying);
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const audio = audioRef.current;
    const nextTime = Number(e.target.value);
    if (audio && Number.isFinite(nextTime)) {
      audio.currentTime = nextTime;
      setCurrentTime(nextTime);
    }
  };

  const formatTime = (seconds: number) => {
    if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
    const min = Math.floor(seconds / 60);
    const sec = Math.floor(seconds % 60);
    return `${min}:${sec < 10 ? "0" : ""}${sec}`;
  };

  const isHidden = quizMode && !revealed;

  return (
    <div className="space-y-8">
      <div className="rounded-2xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)] p-5 shadow-[var(--shadow-card)] sm:p-8">
        {/* Top bar: controls + musical round toggle */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={prevTrack}
              className="btn-tactile flex h-10 w-10 items-center justify-center rounded-xl bg-white/80 text-[var(--color-ink)] ring-1 ring-[var(--color-border-warm)] hover:bg-[var(--color-brass-soft)]"
              aria-label="Предыдущий трек"
            >
              <SkipBack className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={togglePlay}
              className="btn-tactile flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--color-ink)] text-white shadow-sm hover:bg-[var(--color-brass-dark)]"
              aria-label={isPlaying ? "Пауза" : "Воспроизвести"}
            >
              {isPlaying ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5 translate-x-0.5" />}
            </button>
            <button
              type="button"
              onClick={nextTrack}
              className="btn-tactile flex h-10 w-10 items-center justify-center rounded-xl bg-white/80 text-[var(--color-ink)] ring-1 ring-[var(--color-border-warm)] hover:bg-[var(--color-brass-soft)]"
              aria-label="Следующий трек"
            >
              <SkipForward className="h-4 w-4" />
            </button>
            <span className="ml-2 font-mono text-xs font-semibold text-[var(--color-ink-muted)]">
              {currentIndex + 1} / {tracks.length}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="hidden items-center gap-2 text-xs text-[var(--color-ink-muted)] sm:flex">
              <Volume2 className="h-4 w-4" />
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={volume}
                onChange={(e) => setVolume(Number(e.target.value))}
                aria-label="Громкость"
                className="h-1.5 w-20 cursor-pointer accent-[var(--color-brass)]"
              />
            </label>

            <button
              type="button"
              onClick={() => {
                setQuizMode((v) => !v);
                setShowHint(false);
                setRevealed(false);
              }}
              className={`btn-tactile inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-colors ${
                quizMode
                  ? "bg-[var(--color-brass)] text-white"
                  : "border border-[var(--color-border-warm)] bg-white/80 text-[var(--color-ink)] hover:bg-[var(--color-brass-soft)]"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              {quizMode ? "Режим раунда: ВКЛ" : "Режим музыкального раунда"}
            </button>
          </div>
        </div>

        {/* Audio & Progress Bar */}
        <audio
          ref={audioRef}
          src={track.audioSrc}
          preload="auto"
          onTimeUpdate={() => {
            setCurrentTime(audioRef.current?.currentTime ?? 0);
            syncDuration();
          }}
          onLoadedMetadata={syncDuration}
          onDurationChange={syncDuration}
          onCanPlay={syncDuration}
          onPlay={() => {
            setIsPlaying(true);
            setAudioError(null);
          }}
          onPause={() => setIsPlaying(false)}
          onError={() => {
            setIsPlaying(false);
            setAudioError("Ошибка загрузки аудио. Нажмите Play для повторной попытки.");
          }}
          onEnded={() => {
            setIsPlaying(false);
            if (!quizMode) {
              nextTrack();
            }
          }}
        />

        <div className="mb-6">
          <input
            type="range"
            min="0"
            max={safeDuration > 0 ? safeDuration : 75}
            step="0.5"
            value={Math.min(currentTime, safeDuration > 0 ? safeDuration : 75)}
            onChange={handleSeek}
            aria-label="Позиция воспроизведения"
            className="h-2 w-full cursor-pointer rounded-full accent-[var(--color-brass)]"
          />
          <div className="mt-1.5 flex justify-between font-mono text-xs text-[var(--color-ink-muted)]">
            <span>{formatTime(currentTime)}</span>
            <span>{safeDuration > 0 ? formatTime(safeDuration) : "1:15"}</span>
          </div>
          {audioError && (
            <p className="mt-2 text-xs font-medium text-red-600">{audioError}</p>
          )}
        </div>

        {/* Active Track Info or Quiz Mode Card */}
        {isHidden ? (
          <div className="rounded-xl border border-dashed border-[var(--color-brass)]/50 bg-white/70 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold uppercase tracking-widest text-[var(--color-brass-dark)]">
                  Музыкальный раунд · Трек №{currentIndex + 1}
                </div>
                <h3 className="mt-1 font-display text-xl font-bold text-[var(--color-ink)]">
                  Угадайте клезмерскую мелодию!
                </h3>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setShowHint((v) => !v)}
                  className="btn-tactile inline-flex items-center gap-1.5 rounded-full border border-[var(--color-border-warm)] bg-white px-3.5 py-2 text-xs font-semibold text-[var(--color-ink)] hover:bg-[var(--color-brass-soft)]"
                >
                  <HelpCircle className="h-3.5 w-3.5 text-[var(--color-brass-dark)]" />
                  {showHint ? "Скрыть подсказку" : "Показать подсказку"}
                </button>
                <button
                  type="button"
                  onClick={() => setRevealed(true)}
                  className="btn-tactile inline-flex items-center gap-1.5 rounded-full bg-[var(--color-ink)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--color-brass-dark)]"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Открыть ответ
                </button>
              </div>
            </div>

            {showHint && (
              <p className="mt-4 rounded-lg bg-[var(--color-brass-soft)]/60 p-3 text-sm leading-relaxed text-[var(--color-ink)]">
                <strong className="font-semibold">Подсказка:</strong> {track.quizHint}
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-2xl font-bold text-[var(--color-ink)]">
                    {track.title}
                  </h3>
                  <span className="inline-flex items-center rounded-full bg-[var(--color-brass-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--color-brass-dark)]">
                    {track.genre}
                  </span>
                </div>
                <p className="mt-1 text-sm font-medium text-[var(--color-ink-muted)]">
                  {track.originalTitle} · {track.performer} ({track.year})
                </p>
              </div>

              {quizMode && (
                <button
                  type="button"
                  onClick={() => setRevealed(false)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-border-warm)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
                >
                  <EyeOff className="h-3.5 w-3.5" />
                  Скрыть ответ
                </button>
              )}
            </div>

            <div className="border-t border-[var(--color-border-warm)] pt-4">
              <p className="text-sm leading-relaxed text-[var(--color-ink-muted)] sm:text-base">
                {track.history}
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <a
                  href={track.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-border-warm)] bg-white/80 px-3.5 py-1.5 text-xs font-semibold text-[var(--color-ink)] transition-colors hover:bg-[var(--color-brass-soft)]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Архивный источник (Internet Archive)
                </a>
                <span className="text-xs text-[var(--color-ink-muted)]">
                  Лицензия: {track.license}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Playlist Grid */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h4 className="flex items-center gap-2 font-display text-xl font-bold text-[var(--color-ink)]">
            <Music className="h-5 w-5 text-[var(--color-brass)]" />
            Фонотека клезмеров ({tracks.length})
          </h4>
          {quizMode && (
            <span className="text-xs font-medium text-[var(--color-brass-dark)]">
              Названия скрыты для музыкального раунда
            </span>
          )}
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          {tracks.map((t, i) => {
            const active = i === currentIndex;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => selectTrack(i, true)}
                className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${
                  active
                    ? "border-[var(--color-ink)] bg-[var(--color-ink)] text-white shadow-sm"
                    : "border-[var(--color-border-warm)] bg-white/70 text-[var(--color-ink)] hover:bg-[var(--color-brass-soft)]/50"
                }`}
                aria-current={active ? "true" : undefined}
              >
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold">
                    {quizMode && (!active || !revealed)
                      ? `Мелодия №${i + 1} (${t.genre})`
                      : `${i + 1}. ${t.title}`}
                  </div>
                  <div
                    className={`truncate text-xs ${
                      active ? "text-white/75" : "text-[var(--color-ink-muted)]"
                    }`}
                  >
                    {quizMode && (!active || !revealed)
                      ? "Нажмите, чтобы включить фрагмент"
                      : `${t.originalTitle} · ${t.year}`}
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    active
                      ? "bg-white/15 text-white"
                      : "bg-[var(--color-brass-soft)] text-[var(--color-brass-dark)]"
                  }`}
                >
                  {active && isPlaying ? "Играет" : t.genre}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
