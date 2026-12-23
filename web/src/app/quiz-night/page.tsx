import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { Lock, ShieldCheck, Trophy } from "lucide-react";
import { db, quizNightPacks, quizNightRooms } from "@/db";
import { getRequestIdentity } from "@/lib/identity";
import { QuizNightLobby } from "@/components/QuizNightLobby";
import { STATIC_DEMO } from "@/lib/runtime-mode";
import { StaticDemoNotice } from "@/components/StaticDemoNotice";

export const dynamic = "force-dynamic";

export default async function QuizNightPage() {
  if (STATIC_DEMO) {
    return (
      <StaticDemoNotice
        title="Вечер квизов недоступен в демо"
        body="Мультиплеер Quiz Night работает только на сервере с базой данных. В статическом демо на GitHub Pages можно играть в одиночные квизы, каталог личностей, карту и «Поле чудес»."
      />
    );
  }
  const identity = await getRequestIdentity();
  const isAuthorized =
    identity.user && ["admin", "editor"].includes(identity.user.role);

  if (!isAuthorized || !identity.user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-3xl border border-[var(--color-border-warm)] bg-white p-8 shadow-[var(--shadow-card)] sm:p-10">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--color-ink)] text-amber-200 shadow-sm">
            <Lock className="h-7 w-7" />
          </div>
          <div className="mt-4 text-xs font-semibold uppercase tracking-widest text-[var(--color-brass-dark)]">
            Закрытый режим ведущего
          </div>
          <h1 className="mt-2 font-display text-2xl font-bold text-[var(--color-ink)] sm:text-3xl">
            Доступ только для владельца
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[var(--color-ink-muted)]">
            Студия проведения командных вечеров Quiz Night скрыта от обычных посетителей.
            Войдите под учётной записью администратора, чтобы запускать комнаты и управлять
            проектором.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/profile"
              className="btn-tactile inline-flex items-center gap-2 rounded-xl bg-[var(--color-ink)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-brass-dark)]"
            >
              Войти как администратор
            </Link>
            <Link
              href="/"
              className="btn-tactile inline-flex items-center gap-2 rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)] px-5 py-2.5 text-sm font-semibold text-[var(--color-ink)] hover:bg-[var(--color-brass-soft)]"
            >
              На главную
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const [packs, recentRooms] = await Promise.all([
    db
      .select({
        quizId: quizNightPacks.quizId,
        title: quizNightPacks.title,
        theme: quizNightPacks.theme,
        description: quizNightPacks.description,
        durationMinutes: quizNightPacks.durationMinutes,
        roundsCount: quizNightPacks.roundsCount,
      })
      .from(quizNightPacks)
      .where(eq(quizNightPacks.publicationStatus, "published"))
      .all(),
    db
      .select({
        code: quizNightRooms.code,
        packId: quizNightRooms.packId,
        title: quizNightRooms.title,
        status: quizNightRooms.status,
        currentRoundIndex: quizNightRooms.currentRoundIndex,
        createdAt: quizNightRooms.createdAt,
      })
      .from(quizNightRooms)
      .orderBy(desc(quizNightRooms.createdAt))
      .limit(8)
      .all(),
  ]);

  return (
    <div className="pb-12">
      {/* Dark Broadcast Studio Header */}
      <header className="relative overflow-hidden border-b border-[#243B5E] bg-gradient-to-br from-[#0b1524] via-[#13233b] to-[#0e1a2c] text-white">
        <img
          src="/media/derived/webp/environments/JQV-ENV-0007_tablet_768w.webp"
          alt=""
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-20 mix-blend-luminosity"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0a1322]/95 via-[#0f1d32]/85 to-[#0a1322]/75" />

        <div className="relative mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-300/35 bg-amber-400/15 px-3.5 py-1 text-xs font-semibold tracking-wider text-amber-200 backdrop-blur-sm">
              <ShieldCheck className="h-3.5 w-3.5" />
              PRIVATE HOST STUDIO · ТОЛЬКО ДЛЯ ВЛАДЕЛЬЦА ({identity.user.email})
            </div>
            <Link
              href="/admin"
              className="rounded-full border border-white/15 bg-white/10 px-3.5 py-1 text-xs font-semibold text-slate-200 hover:bg-white/20"
            >
              ← В админ-панель
            </Link>
          </div>

          <div className="mt-5 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <div className="flex items-center gap-3">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#d49b35] to-[#b57b1b] text-white shadow-lg">
                  <Trophy className="h-6 w-6" />
                </span>
                <div>
                  <h1 className="font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
                    Студия ведущего Quiz Night
                  </h1>
                  <p className="mt-1 text-sm text-slate-300">
                    Профессиональный центр проведения живых командных вечеров: запуск комнат,
                    QR-вход для команд, проектор, звуковой пульт и спецраунды.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-2.5 backdrop-blur-sm">
                <div className="font-mono text-lg font-bold text-amber-300">{packs.length}</div>
                <div className="text-[11px] text-slate-300">сценариев</div>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-2.5 backdrop-blur-sm">
                <div className="font-mono text-lg font-bold text-amber-300">{recentRooms.length}</div>
                <div className="text-[11px] text-slate-300">недавних комнат</div>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-2.5 backdrop-blur-sm">
                <div className="font-mono text-lg font-bold text-emerald-300">94</div>
                <div className="text-[11px] text-slate-300">клезмер-трека</div>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-2.5 backdrop-blur-sm">
                <div className="font-mono text-lg font-bold text-sky-300">460</div>
                <div className="text-[11px] text-slate-300">архивных фото</div>
              </div>
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6">
        <QuizNightLobby packs={packs} recentRooms={recentRooms} />
      </div>
    </div>
  );
}
