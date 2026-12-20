import { Cpu } from "lucide-react";
import { getRequestIdentity } from "@/lib/identity";
import { hasPermission, resolveUserAccess } from "@/lib/admin-rbac";
import { getAiModelLabOverview } from "@/lib/ai-models-service";
import { AiModelLabClient } from "@/components/AiModelLabClient";

export const dynamic = "force-dynamic";

export default async function AdminAiModelLabPage() {
  const identity = await getRequestIdentity();
  if (!identity.user) {
    return null;
  }

  const access = await resolveUserAccess(identity.user.id, identity.user.role);
  if (!hasPermission(access.permissions, "ai_models:view")) {
    return (
      <div className="rounded-2xl border border-[#e5decb] bg-white p-8 text-center">
        <h1 className="font-serif text-xl font-bold text-[#0f1d30]">
          Доступ к AI Model Lab ограничен
        </h1>
        <p className="mt-2 text-sm text-[#46566b]">
          Требуется разрешение{" "}
          <code className="rounded bg-[#f9f7f2] px-1.5 py-0.5">ai_models:view</code>.
        </p>
      </div>
    );
  }

  const overview = await getAiModelLabOverview();
  const canManageProviders = hasPermission(access.permissions, "ai_models:providers");

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div>
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-[#966819]">
          <Cpu className="h-4 w-4" />
          Open AI Model Ecosystem · Hugging Face &amp; Kaggle
        </div>
        <h1 className="mt-1 font-serif text-2xl font-bold text-[#0f1d30] sm:text-3xl">
          AI Model Lab
        </h1>
      </div>

      <AiModelLabClient
        initialData={overview}
        userRole={canManageProviders ? "admin" : identity.user.role}
      />
    </div>
  );
}
