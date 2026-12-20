"use client";

import Link from "next/link";
import { ArrowLeft, Award, Flame, ShieldCheck, Sparkles, UserCheck, UserX } from "lucide-react";
import { useAdminI18n } from "@/components/AdminI18nProvider";
import type { getIndividualUserProfile } from "@/lib/users-intelligence-service";
import type { KnowledgeLevelSlug, UserSegmentSlug } from "@/lib/knowledge-intelligence";

type ProfileData = NonNullable<Awaited<ReturnType<typeof getIndividualUserProfile>>>;

const COPY = {
  ru: {
    back: "Назад к списку пользователей",
    labelLocale: "Язык",
    labelRegistered: "Регистрация",
    labelLastActivity: "Последняя активность",
    labelStatus: "Статус",
    sectionBasic: "A. Основная информация",
    sectionLearning: "B. Профиль обучения (server-graded)",
    sectionPrefs: "C. Предпочтения (явные vs поведенческие)",
    sectionActivity: "D. История активности",
    sectionEngagement: "E. Вовлечённость и удержание",
    privacyNote: "Email замаскирован; пароли и токены сессий не выводятся.",
    rubricNote: "Клиентские ответы rubric_attempts исключены из расчёта уровня знаний.",
    levelLabel: "Уровень знаний",
    masteryLabel: "Взвешенное мастерство",
    rawAccLabel: "Точность (без веса)",
    uniqueQLabel: "Уникальных вопросов",
    epochsCovLabel: "Охвачено эпох",
    avgDiffLabel: "Средняя сложность",
    cappedNote: "Ограничено порогом доказательности",
    strongest: "Сильные эпохи (≥3 отв.)",
    weakest: "Слабые эпохи / пробелы (≥3 отв.)",
    epochTitle: "Распределение по 6 эпохам JHQ",
    explicitTitle: "Явные настройки (My Daily Quest PR 8A)",
    explicitEmpty: "Пользователь ещё не настраивал подписку My Daily Quest.",
    inferredTitle: "Поведенческие форматы (из сессий)",
    noSessions: "Игровых сессий пока нет.",
    gamesPlayed: "Начато игр",
    gamesDone: "Завершено",
    dailyDone: "Daily завершено",
    cards: "Карточек открыто",
    streak: "Текущая / лучшая серия",
    sessionsWeek: "Сессий в неделю",
    avgDuration: "Ср. длительность",
    activeDays: "Активных дней",
    cohortWeek: "Когорта (неделя)",
    classicExact: "Classic exact",
    rolling: "Rolling +",
    mature: "зрелая",
    immature: "незрелая",
    recentSessions: "Последние сессии",
    achievements: "Достижения",
    levels: {
      beginner: "Новичок (0–20%)",
      explorer: "Исследователь (21–40%)",
      student: "Ученик (41–60%)",
      historian: "Историк (61–80%)",
      expert: "Эксперт (81–100%)",
      insufficient_data: "Недостаточно данных",
    } as Record<KnowledgeLevelSlug, string>,
    segments: {
      new_user: "Новичок",
      active_player: "Активный",
      daily_player: "Ежедневный",
      casual_player: "Эпизодический",
      learning_enthusiast: "Энтузиаст",
      high_knowledge: "Высокий уровень",
      at_risk: "В группе риска",
      dormant: "Неактивный",
    } as Record<UserSegmentSlug, string>,
  },
  en: {
    back: "Back to Users Directory",
    labelLocale: "Locale",
    labelRegistered: "Registered",
    labelLastActivity: "Last Activity",
    labelStatus: "Status",
    sectionBasic: "A. Basic Information",
    sectionLearning: "B. Learning Profile (server-graded)",
    sectionPrefs: "C. Preferences (Explicit vs Inferred)",
    sectionActivity: "D. Activity History",
    sectionEngagement: "E. Engagement & Retention",
    privacyNote: "Emails masked; password hashes and session tokens are never exposed.",
    rubricNote: "Client-trusted rubric_attempts are excluded from knowledge scoring.",
    levelLabel: "Knowledge Level",
    masteryLabel: "Weighted Mastery",
    rawAccLabel: "Raw Accuracy",
    uniqueQLabel: "Unique Questions",
    epochsCovLabel: "Epochs Covered",
    avgDiffLabel: "Avg Difficulty",
    cappedNote: "Capped by evidence gate",
    strongest: "Strongest Epochs (≥3 ans.)",
    weakest: "Weakest Epochs / Gaps (≥3 ans.)",
    epochTitle: "Performance across 6 JHQ Epochs",
    explicitTitle: "Explicit Preferences (My Daily Quest PR 8A)",
    explicitEmpty: "User has not configured a My Daily Quest subscription yet.",
    inferredTitle: "Inferred Formats (from game sessions)",
    noSessions: "No game sessions recorded yet.",
    gamesPlayed: "Games Started",
    gamesDone: "Completed",
    dailyDone: "Daily Completed",
    cards: "Cards Unlocked",
    streak: "Current / Best Streak",
    sessionsWeek: "Sessions / week",
    avgDuration: "Avg Duration",
    activeDays: "Active Days",
    cohortWeek: "Cohort Week",
    classicExact: "Classic exact",
    rolling: "Rolling +",
    mature: "mature",
    immature: "immature",
    recentSessions: "Recent Sessions",
    achievements: "Achievements",
    levels: {
      beginner: "Beginner (0–20%)",
      explorer: "Explorer (21–40%)",
      student: "Student (41–60%)",
      historian: "Historian (61–80%)",
      expert: "Expert (81–100%)",
      insufficient_data: "Not enough data",
    } as Record<KnowledgeLevelSlug, string>,
    segments: {
      new_user: "New",
      active_player: "Active",
      daily_player: "Daily",
      casual_player: "Casual",
      learning_enthusiast: "Enthusiast",
      high_knowledge: "High Knowledge",
      at_risk: "At-Risk",
      dormant: "Dormant",
    } as Record<UserSegmentSlug, string>,
  },
};

export function AdminUserProfileClient({ profile }: { profile: ProfileData }) {
  const { locale } = useAdminI18n();
  const c = COPY[locale];
  const k = profile.learning.knowledge;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/admin/users"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#966819] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {c.back}
        </Link>
        <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] text-amber-900">
          <ShieldCheck className="h-3.5 w-3.5" />
          {c.rubricNote}
        </span>
      </div>

      {/* A. Basic Info */}
      <section className="rounded-3xl border border-[#e5decb] bg-white p-6">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#966819]">
          {c.sectionBasic}
        </div>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2 font-serif text-2xl font-bold text-[#0f1d30]">
              {profile.basic.displayName}
              {profile.basic.status === "suspended" ? (
                <UserX className="h-5 w-5 text-rose-600" />
              ) : (
                <UserCheck className="h-5 w-5 text-emerald-600" />
              )}
            </h1>
            <p className="mt-0.5 text-xs text-[#46566b]">
              @{profile.basic.username} · {profile.basic.maskedEmail} · ID:{" "}
              <code className="font-mono">{profile.basic.id}</code>
            </p>
            <p className="mt-1 text-[11px] text-[#46566b]">{c.privacyNote}</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <span className="rounded-md bg-[#0f1d30] px-2.5 py-1 text-[11px] font-semibold text-amber-200">
              {profile.basic.role}
            </span>
            {profile.basic.segments.map((seg) => (
              <span
                key={seg}
                className="rounded-md bg-[#fcf5e6] px-2.5 py-1 text-[11px] font-semibold text-[#966819] ring-1 ring-[#c08a2b]/30"
              >
                {c.segments[seg]}
              </span>
            ))}
          </div>
        </div>
        <div className="mt-4 grid gap-3 border-t border-[#e5decb] pt-4 text-xs sm:grid-cols-4">
          <div>
            <div className="text-[#46566b]">{c.labelLocale}</div>
            <div className="font-semibold text-[#0f1d30]">{profile.basic.locale}</div>
          </div>
          <div>
            <div className="text-[#46566b]">{c.labelRegistered}</div>
            <div className="tabular-nums font-semibold text-[#0f1d30]">
              {profile.basic.registeredAt.slice(0, 10)}
            </div>
          </div>
          <div>
            <div className="text-[#46566b]">{c.labelLastActivity}</div>
            <div className="tabular-nums font-semibold text-[#0f1d30]">
              {profile.basic.lastActivityAt ? profile.basic.lastActivityAt.slice(0, 10) : "—"}
            </div>
          </div>
          <div>
            <div className="text-[#46566b]">{c.labelStatus}</div>
            <div className="font-semibold text-[#0f1d30]">{profile.basic.status}</div>
          </div>
        </div>
      </section>

      {/* B. Learning Profile */}
      <section className="rounded-3xl border border-[#e5decb] bg-white p-6">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#966819]">
          {c.sectionLearning}
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-xl bg-[#f9f7f2] p-3">
            <div className="text-[10px] text-[#46566b]">{c.levelLabel}</div>
            <div className="mt-1 flex items-center gap-1 font-semibold text-[#0f1d30] text-xs">
              <Sparkles className="h-3.5 w-3.5 text-[#c08a2b]" />
              {c.levels[k.level]}
            </div>
          </div>
          <div className="rounded-xl bg-[#f9f7f2] p-3">
            <div className="text-[10px] text-[#46566b]">{c.masteryLabel}</div>
            <div className="mt-1 tabular-nums font-serif text-lg font-bold text-[#0f1d30]">
              {k.weightedMasteryPct !== null ? `${k.weightedMasteryPct}%` : "—"}
            </div>
          </div>
          <div className="rounded-xl bg-[#f9f7f2] p-3">
            <div className="text-[10px] text-[#46566b]">{c.rawAccLabel}</div>
            <div className="mt-1 tabular-nums font-serif text-lg font-bold text-[#0f1d30]">
              {k.rawAccuracyPct !== null ? `${k.rawAccuracyPct}%` : "—"}
            </div>
          </div>
          <div className="rounded-xl bg-[#f9f7f2] p-3">
            <div className="text-[10px] text-[#46566b]">{c.uniqueQLabel}</div>
            <div className="mt-1 tabular-nums font-serif text-lg font-bold text-[#0f1d30]">
              {k.uniqueQuestions}
            </div>
          </div>
          <div className="rounded-xl bg-[#f9f7f2] p-3">
            <div className="text-[10px] text-[#46566b]">{c.epochsCovLabel}</div>
            <div className="mt-1 tabular-nums font-serif text-lg font-bold text-[#0f1d30]">
              {k.epochsCovered} / 6
            </div>
          </div>
          <div className="rounded-xl bg-[#f9f7f2] p-3">
            <div className="text-[10px] text-[#46566b]">{c.avgDiffLabel}</div>
            <div className="mt-1 tabular-nums font-serif text-lg font-bold text-[#0f1d30]">
              {k.avgDifficulty ?? "—"}
            </div>
          </div>
        </div>

        {k.cappedReason && (
          <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            {c.cappedNote}: <code>{k.cappedReason}</code>
            {k.cappedFrom ? ` (uncapped: ${k.cappedFrom})` : ""}
          </div>
        )}

        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <div>
            <h3 className="mb-2 text-xs font-semibold text-[#0f1d30]">{c.epochTitle}</h3>
            <div className="space-y-2">
              {profile.learning.epochBreakdown.map((e) => (
                <div key={e.era} className="space-y-0.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[#0f1d30]">{e.era}</span>
                    <span className="tabular-nums text-[#46566b]">
                      {e.total > 0 ? `${e.accuracyPct}% (${e.correct}/${e.total})` : "—"}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-[#f9f7f2]">
                    {e.accuracyPct !== null && (
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#0f1d30] to-[#c08a2b]"
                        style={{ width: `${e.accuracyPct}%` }}
                      />
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="space-y-4">
            <div>
              <h3 className="mb-1.5 text-xs font-semibold text-emerald-800">{c.strongest}</h3>
              {profile.learning.strongestTopics.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {profile.learning.strongestTopics.map((t) => (
                    <span key={t.era} className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800">
                      {t.era}: {t.accuracyPct}%
                    </span>
                  ))}
                </div>
              ) : (
                <div className="text-xs text-[#46566b]">—</div>
              )}
            </div>
            <div>
              <h3 className="mb-1.5 text-xs font-semibold text-rose-800">{c.weakest}</h3>
              {profile.learning.weakestTopics.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {profile.learning.weakestTopics.map((t) => (
                    <span key={t.era} className="rounded-lg bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-800">
                      {t.era}: {t.accuracyPct}%
                    </span>
                  ))}
                </div>
              ) : (
                <div className="text-xs text-[#46566b]">—</div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* C. Explicit vs Inferred Preferences */}
      <section className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-3xl border border-[#e5decb] bg-white p-6">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#966819]">
            {c.sectionPrefs}
          </div>
          <h2 className="mt-1 font-serif text-base font-bold text-[#0f1d30]">
            {c.explicitTitle}
          </h2>
          {!profile.preferences.explicit.configured ? (
            <p className="mt-3 rounded-xl bg-[#f9f7f2] p-3 text-xs text-[#46566b]">
              {c.explicitEmpty}
            </p>
          ) : (
            <div className="mt-3 space-y-2 text-xs text-[#0f1d30]">
              <div>Status: <strong>{profile.preferences.explicit.subscriptionStatus}</strong></div>
              <div>Daily Volume: <strong>{profile.preferences.explicit.dailyTaskVolume}</strong></div>
              <div>Frequency: <strong>{profile.preferences.explicit.frequency}</strong></div>
              <div>Formats: {profile.preferences.explicit.preferredFormats.join(", ") || "—"}</div>
              <div>Epochs: {profile.preferences.explicit.preferredEpochs.join(", ") || "—"}</div>
              <div>Repeat mode: <code>{profile.preferences.explicit.repeatMode}</code></div>
            </div>
          )}
        </div>

        <div className="rounded-3xl border border-[#e5decb] bg-white p-6">
          <h2 className="font-serif text-base font-bold text-[#0f1d30]">{c.inferredTitle}</h2>
          {profile.preferences.inferredModes.length === 0 ? (
            <p className="mt-3 text-xs text-[#46566b]">{c.noSessions}</p>
          ) : (
            <table className="mt-3 w-full text-left text-xs">
              <thead className="border-b border-[#e5decb] text-[10px] uppercase text-[#46566b]">
                <tr>
                  <th className="py-2">Format</th>
                  <th className="py-2">Started</th>
                  <th className="py-2">Done</th>
                  <th className="py-2">Comp.%</th>
                  <th className="py-2">Acc.%</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5decb]/50">
                {profile.preferences.inferredModes.map((m) => (
                  <tr key={m.mode}>
                    <td className="py-2 font-medium text-[#0f1d30]">{m.mode}</td>
                    <td className="py-2 tabular-nums">{m.started}</td>
                    <td className="py-2 tabular-nums">{m.completed}</td>
                    <td className="py-2 tabular-nums">{m.completionRatePct !== null ? `${m.completionRatePct}%` : "—"}</td>
                    <td className="py-2 tabular-nums">{m.accuracyPct !== null ? `${m.accuracyPct}%` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* D & E. Activity + Engagement */}
      <section className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-3xl border border-[#e5decb] bg-white p-6">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#966819]">
            {c.sectionActivity}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-xl bg-[#f9f7f2] p-3">
              <div className="text-[10px] text-[#46566b]">{c.gamesPlayed}</div>
              <div className="mt-1 tabular-nums font-serif text-xl font-bold text-[#0f1d30]">{profile.activity.gamesPlayed}</div>
            </div>
            <div className="rounded-xl bg-[#f9f7f2] p-3">
              <div className="text-[10px] text-[#46566b]">{c.gamesDone}</div>
              <div className="mt-1 tabular-nums font-serif text-xl font-bold text-[#0f1d30]">{profile.activity.gamesCompleted}</div>
            </div>
            <div className="rounded-xl bg-[#f9f7f2] p-3">
              <div className="text-[10px] text-[#46566b]">{c.dailyDone}</div>
              <div className="mt-1 tabular-nums font-serif text-xl font-bold text-[#0f1d30]">{profile.activity.dailyChallengesCompleted}</div>
            </div>
            <div className="rounded-xl bg-[#f9f7f2] p-3">
              <div className="text-[10px] text-[#46566b]">{c.cards}</div>
              <div className="mt-1 tabular-nums font-serif text-xl font-bold text-[#0f1d30]">{profile.activity.collectionCardsUnlocked}</div>
            </div>
            <div className="col-span-2 rounded-xl bg-[#fcf5e6] p-3">
              <div className="text-[10px] text-[#966819]">{c.streak}</div>
              <div className="mt-1 flex items-center gap-1.5 tabular-nums font-serif text-xl font-bold text-[#0f1d30]">
                <Flame className="h-4 w-4 text-[#c08a2b]" />
                {profile.activity.currentStreak}d / {profile.activity.bestStreak}d
              </div>
            </div>
          </div>

          <h3 className="mt-4 text-xs font-semibold text-[#0f1d30]">{c.achievements}</h3>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {profile.activity.achievements.map((a) => (
              <span
                key={a.id}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium ${
                  a.earned ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-500"
                }`}
              >
                <Award className="h-3 w-3" />
                {a.id} ({a.value}/{a.target})
              </span>
            ))}
          </div>
        </div>

        <div className="rounded-3xl border border-[#e5decb] bg-white p-6">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#966819]">
            {c.sectionEngagement}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-[#f9f7f2] p-3">
              <div className="text-[10px] text-[#46566b]">{c.sessionsWeek}</div>
              <div className="mt-1 tabular-nums font-serif text-xl font-bold text-[#0f1d30]">{profile.engagement.sessionsPerWeek}</div>
            </div>
            <div className="rounded-xl bg-[#f9f7f2] p-3">
              <div className="text-[10px] text-[#46566b]">{c.avgDuration}</div>
              <div className="mt-1 tabular-nums font-serif text-xl font-bold text-[#0f1d30]">
                {profile.engagement.avgSessionDurationSec !== null
                  ? `${Math.round(profile.engagement.avgSessionDurationSec)}s`
                  : "—"}
              </div>
            </div>
            <div className="rounded-xl bg-[#f9f7f2] p-3">
              <div className="text-[10px] text-[#46566b]">{c.activeDays}</div>
              <div className="mt-1 tabular-nums font-serif text-xl font-bold text-[#0f1d30]">{profile.engagement.activeDaysCount}</div>
            </div>
            <div className="rounded-xl bg-[#f9f7f2] p-3">
              <div className="text-[10px] text-[#46566b]">{c.cohortWeek}</div>
              <div className="mt-1 tabular-nums font-serif text-base font-bold text-[#0f1d30]">{profile.engagement.cohortWeekStart}</div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(["d1", "d7", "d14", "d30"] as const).map((hk) => {
              const h = profile.engagement.retention[hk];
              return (
                <div key={hk} className="rounded-xl border border-[#e5decb] bg-[#f9f7f2]/70 p-2.5 text-center text-[11px]">
                  <div className="font-bold uppercase text-[#966819]">{hk}</div>
                  {h.matureCount > 0 ? (
                    <div className="mt-1 space-y-0.5 tabular-nums text-[#0f1d30]">
                      <div>{c.classicExact}: <strong>{h.classicExactPct}%</strong></div>
                      <div className="text-[10px] text-[#46566b]">{c.rolling}: {h.rollingReturnPct}%</div>
                    </div>
                  ) : (
                    <div className="mt-1 text-[10px] text-[#46566b]">{c.immature}</div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Recent sessions list */}
      <section className="rounded-3xl border border-[#e5decb] bg-white p-6">
        <h2 className="font-serif text-base font-bold text-[#0f1d30]">{c.recentSessions}</h2>
        {profile.activity.recentSessions.length === 0 ? (
          <p className="mt-2 text-xs text-[#46566b]">{c.noSessions}</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead className="border-b border-[#e5decb] text-[10px] uppercase text-[#46566b]">
                <tr>
                  <th className="py-2">Started (UTC)</th>
                  <th className="py-2">Mode</th>
                  <th className="py-2">Status</th>
                  <th className="py-2">Score</th>
                  <th className="py-2">Correct</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5decb]/50">
                {profile.activity.recentSessions.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2 tabular-nums text-[#46566b]">
                      {s.startedAt.replace("T", " ").slice(0, 16)}
                    </td>
                    <td className="py-2 font-medium text-[#0f1d30]">{s.mode}</td>
                    <td className="py-2">{s.status}</td>
                    <td className="py-2 tabular-nums">{s.score} / {s.maxScore}</td>
                    <td className="py-2 tabular-nums">{s.correctCount} / {s.totalQuestions}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
