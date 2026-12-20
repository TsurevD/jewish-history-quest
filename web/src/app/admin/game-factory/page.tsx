import { getRequestIdentity } from "@/lib/identity";
import { hasPermission, resolveUserAccess } from "@/lib/admin-rbac";
import { listFactoryOverview } from "@/lib/game-factory/repository";
import { getGameFactoryQualityMetrics } from "@/lib/game-factory/analytics";
import { getGameFactoryFeatureFlags } from "@/lib/game-factory/feature-flags";
import { GameFactoryAdminClient } from "@/components/GameFactoryAdminClient";

export const dynamic = "force-dynamic";

export default async function GameFactoryAdminPage() {
  const identity = await getRequestIdentity();
  if (!identity.user) {
    return null;
  }

  const access = await resolveUserAccess(identity.user.id, identity.user.role);
  if (!hasPermission(access.permissions, "game_factory:read")) {
    return (
      <div className="rounded-2xl border border-[#e5decb] bg-white p-8 text-center">
        <h1 className="font-serif text-xl font-bold text-[#0f1d30]">
          Доступ к Game Factory ограничен
        </h1>
        <p className="mt-2 text-sm text-[#46566b]">
          Требуется разрешение{" "}
          <code className="rounded bg-[#f9f7f2] px-1.5 py-0.5">game_factory:read</code>.
        </p>
      </div>
    );
  }

  const [overview, metrics] = await Promise.all([
    listFactoryOverview(),
    getGameFactoryQualityMetrics(2000),
  ]);
  const featureFlags = getGameFactoryFeatureFlags();
  const canPublish = hasPermission(access.permissions, "game_factory:publish");

  return (
    <GameFactoryAdminClient
      initial={overview}
      initialMetrics={metrics}
      featureFlags={featureFlags}
      userRole={canPublish ? "admin" : "editor"}
    />
  );
}
