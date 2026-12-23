import Link from "next/link";
import { Sparkles } from "lucide-react";
import { getRequestIdentity } from "@/lib/identity";
import { getUserDailyQuestPreferences } from "@/lib/daily-quest-prefs-service";
import { getOrCreateDailyPackageDetailed } from "@/lib/personal-game-director";
import { DailyQuestBuilderClient } from "@/components/DailyQuestBuilderClient";
import { DailyQuestRunnerClient } from "@/components/DailyQuestRunnerClient";
import { STATIC_DEMO } from "@/lib/runtime-mode";
import { StaticDemoNotice } from "@/components/StaticDemoNotice";

export const dynamic = "force-dynamic";

export default async function DailyQuestPage() {
  if (STATIC_DEMO) {
    return (
      <StaticDemoNotice
        title="Мой дневной квиз"
        body="Персональная ежедневная программа требует аккаунт и сервер. В статическом демо откройте «Испытание дня» или классический квиз — прогресс сохранится в браузере."
      />
    );
  }
  const identity = await getRequestIdentity();

  if (!identity.user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <Sparkles className="mx-auto h-10 w-10 text-[var(--color-brass)]" />
        <h1 className="mt-4 font-display text-3xl font-bold text-[var(--color-ink)]">
          Мой дневной квиз
        </h1>
        <p className="mt-2 text-sm text-[var(--color-ink-muted)]">
          Войдите в свой аккаунт JHQ, чтобы настроить персональную ежедневную программу по выбранным форматам, эпохам и уровню сложности.
        </p>
        <Link
          href="/profile"
          className="mt-6 inline-block rounded-xl bg-[var(--color-ink)] px-5 py-2.5 text-sm font-semibold text-white"
        >
          Войти или зарегистрироваться →
        </Link>
      </div>
    );
  }

  const prefs = await getUserDailyQuestPreferences(identity.user.id);
  const outcome =
    prefs.subscriptionStatus === "active"
      ? await getOrCreateDailyPackageDetailed(identity.user.id)
      : { kind: "inactive" as const, package: null, reason: "SUBSCRIPTION_NOT_ACTIVE" as const };

  return (
    <DailyQuestBuilderClient
      initialPrefs={prefs}
      todaySection={
        <DailyQuestRunnerClient
          initialPackage={outcome.kind === "ok" ? outcome.package : null}
          initialReason={outcome.kind === "ok" ? null : outcome.reason}
          initialSchedule={outcome.kind === "not_scheduled" ? outcome.schedule : null}
        />
      }
    />
  );
}
