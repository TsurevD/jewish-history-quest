import { getRequestIdentity } from "@/lib/identity";
import {
  getDefaultDailyQuestPreferences,
  getUserDailyQuestPreferences,
} from "@/lib/daily-quest-prefs-service";
import { getOrCreateDailyPackageDetailed } from "@/lib/personal-game-director";
import { DailyQuestBuilderClient } from "@/components/DailyQuestBuilderClient";
import { DailyQuestRunnerClient } from "@/components/DailyQuestRunnerClient";
import { DailyQuizGuestClient } from "@/components/DailyQuizGuestClient";

export const dynamic = "force-dynamic";

export default async function DailyQuestPage() {
  const identity = await getRequestIdentity();

  if (!identity.user) {
    return <DailyQuizGuestClient />;
  }

  const prefs = await getUserDailyQuestPreferences(identity.user.id);
  const outcome = await getOrCreateDailyPackageDetailed(identity.user.id);

  return (
    <DailyQuestBuilderClient
      initialPrefs={prefs.preferredFormats.length > 0 ? prefs : getDefaultDailyQuestPreferences(identity.user.id)}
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
