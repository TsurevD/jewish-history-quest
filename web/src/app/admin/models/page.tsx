import Link from "next/link";
import { ArrowLeft, Cpu, Lock } from "lucide-react";
import { getRequestIdentity } from "@/lib/identity";
import { getAiModelLabOverview } from "@/lib/ai-models-service";
import { AiModelLabClient } from "@/components/AiModelLabClient";

export const dynamic = "force-dynamic";

export default async function AdminAiModelLabPage() {
  const identity = await getRequestIdentity();
  const isAuthorized =
    identity.user && ["admin", "editor"].includes(identity.user.role);

  if (!isAuthorized || !identity.user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-14 text-center">
        <div className="rounded-3xl border border-[var(--color-border-warm)] bg-white p-8 shadow-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--color-parchment)] text-[var(--color-ink)]">
            <Lock className="h-7 w-7" />
          </div>
          <h1 className="mt-4 font-display text-2xl font-bold text-[var(--color-ink)]">
            Доступ только для редакторов и администраторов
          </h1>
          <p className="mt-2 text-sm text-[var(--color-ink-muted)]">
            AI Model Lab защищена ролевой авторизацией (RBAC). API-токены никогда не передаются в браузер.
          </p>
          <Link
            href="/profile"
            className="mt-6 inline-block rounded-xl bg-[var(--color-ink)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-brass-dark)]"
          >
            Войти в профиль
          </Link>
        </div>
      </div>
    );
  }

  const overview = getAiModelLabOverview();

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link
            href="/admin"
            className="mb-2 inline-flex items-center gap-1 text-xs font-medium text-[var(--color-brass-dark)] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Назад в админ-панель
          </Link>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-[var(--color-brass-dark)] ml-3">
            <Cpu className="h-4 w-4" />
            Open AI Model Ecosystem · Hugging Face &amp; Kaggle
          </div>
          <h1 className="mt-1 font-display text-3xl font-bold text-[var(--color-ink)] sm:text-4xl">
            AI Model Lab
          </h1>
        </div>
        <div className="text-xs text-[var(--color-ink-muted)]">
          Вы вошли как <strong className="text-[var(--color-ink)]">{identity.user.email}</strong> (
          {identity.user.role})
        </div>
      </div>

      <AiModelLabClient initialData={overview} userRole={identity.user.role} />
    </div>
  );
}
