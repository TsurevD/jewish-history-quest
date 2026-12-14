import Link from "next/link";
import { Lock } from "lucide-react";
import { getRequestIdentity } from "@/lib/identity";
import { QuizNightHostClient } from "@/components/QuizNightHostClient";

export const dynamic = "force-dynamic";

export default async function QuizNightHostPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const identity = await getRequestIdentity();
  const isAuthorized =
    identity.user && ["admin", "editor"].includes(identity.user.role);

  if (!isAuthorized) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-3xl border border-[var(--color-border-warm)] bg-white p-8 shadow-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--color-parchment)] text-[var(--color-ink)]">
            <Lock className="h-7 w-7" />
          </div>
          <h1 className="mt-4 font-display text-2xl font-bold text-[var(--color-ink)]">
            Пульт ведущего закрыт
          </h1>
          <p className="mt-2 text-sm text-[var(--color-ink-muted)]">
            Управление живой комнатой Quiz Night доступно только владельцу платформы.
          </p>
          <Link
            href="/profile"
            className="mt-6 inline-block rounded-xl bg-[var(--color-ink)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-brass-dark)]"
          >
            Войти как администратор
          </Link>
        </div>
      </div>
    );
  }

  const { code } = await params;
  return <QuizNightHostClient code={code.toUpperCase()} />;
}
