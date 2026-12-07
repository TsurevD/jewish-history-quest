import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  Gamepad2,
  MapPin,
  ShieldCheck,
  Sparkles,
  FileCheck2,
  Lightbulb,
} from "lucide-react";
import { getPublishedPersonById } from "@/lib/persons-repo";
import { RARITY_STYLES } from "@/lib/media";
import { PersonVisual } from "@/components/PersonVisual";

export const dynamic = "force-dynamic";

export default async function PersonalityDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const result = getPublishedPersonById(id);

  if (!result) {
    notFound();
  }

  const { person, related } = result;
  const rarityStyle =
    RARITY_STYLES[person.cardRarity] ?? RARITY_STYLES["Классическая"];

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <Link
        href="/personalities"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
      >
        <ArrowLeft className="h-4 w-4" />
        Вернуться в каталог личностей
      </Link>

      {/* Main Dossier Header */}
      <div className="mt-5 grid gap-8 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <PersonVisual
            fullName={person.fullName}
            era={person.era}
            primaryCategory={person.primaryCategory}
            cardRarity={person.cardRarity}
            visual={person.visual}
            size="hero"
            showAttribution
          />

          <div className="mt-4 rounded-2xl border border-[var(--color-border-warm)] bg-white p-4 shadow-sm">
            <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
              Паспорт записи
            </div>
            <dl className="mt-3 space-y-2.5 text-sm">
              <div className="flex justify-between gap-2">
                <dt className="text-[var(--color-ink-muted)]">Код реестра</dt>
                <dd className="font-mono font-semibold text-[var(--color-ink)]">{person.id}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[var(--color-ink-muted)]">Статус</dt>
                <dd className="inline-flex items-center gap-1 font-medium text-emerald-800">
                  <ShieldCheck className="h-4 w-4" />
                  {person.verificationStatus}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[var(--color-ink-muted)]">Достоверность</dt>
                <dd className="font-medium text-[var(--color-ink)]">{person.confidenceLevel}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[var(--color-ink-muted)]">Сложность загадок</dt>
                <dd className="font-medium text-[var(--color-ink)]">
                  {person.quizDifficulty} / 5
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[var(--color-ink-muted)]">Загадок в базе</dt>
                <dd className="font-medium text-[var(--color-ink)]">{person.riddleCount}</dd>
              </div>
            </dl>

            <Link
              href={`/play?mode=classic&category=${encodeURIComponent(person.primaryCategory)}`}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--color-ink)] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-[var(--color-brass-dark)]"
            >
              <Gamepad2 className="h-4 w-4" />
              Сыграть в категории «{person.primaryCategory}»
            </Link>
          </div>
        </div>

        {/* Right Content Column */}
        <div className="space-y-6 lg:col-span-8">
          <div className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-6 shadow-sm sm:p-8">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold ${rarityStyle.badge}`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                {person.cardRarity}
              </span>
              <span className="rounded-full bg-[var(--color-parchment)] px-3 py-1 text-xs font-medium text-[var(--color-ink)]">
                {person.era}
              </span>
              <span className="rounded-full bg-[var(--color-brass-soft)] px-3 py-1 text-xs font-medium text-[var(--color-brass-dark)]">
                {person.primaryCategory}
              </span>
            </div>

            <h1 className="mt-4 font-display text-3xl font-bold leading-tight text-[var(--color-ink)] sm:text-4xl">
              {person.fullName}
            </h1>

            {person.alternativeNames.length > 0 && (
              <p className="mt-1.5 text-sm text-[var(--color-ink-muted)]">
                Также известен(а) как: {person.alternativeNames.join(" · ")}
              </p>
            )}

            <p className="mt-3 text-base font-medium text-[var(--color-brass-dark)]">
              {person.profession}
            </p>

            <div className="mt-4 flex flex-wrap gap-4 border-y border-[var(--color-border-warm)]/70 py-3 text-sm text-[var(--color-ink-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-4 w-4 text-[var(--color-brass-dark)]" />
                {person.lifespan}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-[var(--color-brass-dark)]" />
                {person.birthPlace} ({person.countryRegion})
              </span>
            </div>

            {/* Key Achievement Callout */}
            <div className="mt-5 rounded-xl border border-[var(--color-brass)]/35 bg-[var(--color-brass-soft)]/70 p-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-brass-dark)]">
                Главный вклад в мировую цивилизацию
              </div>
              <p className="mt-1.5 text-sm font-medium leading-relaxed text-[var(--color-ink)] sm:text-base">
                {person.mainAchievement}
              </p>
            </div>

            {/* Full Biography */}
            <div className="mt-6">
              <h2 className="flex items-center gap-2 font-display text-xl font-bold text-[var(--color-ink)]">
                <BookOpen className="h-5 w-5 text-[var(--color-brass-dark)]" />
                Историческая биография
              </h2>
              <p className="mt-3 whitespace-pre-line text-sm leading-7 text-[var(--color-ink)]/90 sm:text-base">
                {person.detailedBiography}
              </p>
            </div>

            {/* Little Known Fact */}
            <div className="mt-6 rounded-xl border border-indigo-200 bg-indigo-50/50 p-4">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-indigo-900">
                <Lightbulb className="h-4 w-4 text-indigo-700" />
                Малоизвестный факт
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-indigo-950">
                {person.littleKnownFact}
              </p>
            </div>
          </div>

          {/* Academic Verification & Sources Block */}
          <div className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-2">
              <FileCheck2 className="h-5 w-5 text-emerald-700" />
              <h2 className="font-display text-xl font-bold text-[var(--color-ink)]">
                Подтверждение происхождения и источники (K1–K5)
              </h2>
            </div>

            <div className="mt-4 space-y-3 text-sm">
              <div className="rounded-xl bg-emerald-50/70 p-3.5">
                <div className="text-xs font-semibold uppercase tracking-wider text-emerald-900">
                  Тип подтверждения: {person.confirmationType}
                </div>
                <p className="mt-1 leading-relaxed text-emerald-950">
                  {person.jewishOriginConfirmation}
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-[var(--color-border-warm)] p-3.5">
                  <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
                    Источник по происхождению
                  </div>
                  <p className="mt-1 text-sm text-[var(--color-ink)]">{person.originSource}</p>
                </div>
                <div className="rounded-xl border border-[var(--color-border-warm)] p-3.5">
                  <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
                    Источник по достижениям
                  </div>
                  <p className="mt-1 text-sm text-[var(--color-ink)]">{person.achievementSource}</p>
                </div>
              </div>

              {person.additionalSources.length > 0 && (
                <div className="rounded-xl border border-[var(--color-border-warm)] p-3.5">
                  <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
                    Дополнительные академические источники
                  </div>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-[var(--color-ink)]">
                    {person.additionalSources.map((src, i) => (
                      <li key={i}>{src}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Related Personalities */}
      {related.length > 0 && (
        <section className="mt-12">
          <h2 className="font-display text-2xl font-bold text-[var(--color-ink)]">
            Связанные личности по эпохе и сфере
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {related.map((item) => (
              <Link
                key={item.id}
                href={`/personalities/${item.id}`}
                className="group rounded-2xl border border-[var(--color-border-warm)] bg-white p-3.5 shadow-sm transition hover:border-[var(--color-brass)]"
              >
                <PersonVisual
                  fullName={item.fullName}
                  era={item.era}
                  primaryCategory={item.primaryCategory}
                  cardRarity={item.cardRarity}
                  visual={item.visual}
                  size="card"
                />
                <div className="mt-2.5 text-xs text-[var(--color-ink-muted)]">{item.era}</div>
                <div className="mt-0.5 font-display text-base font-bold text-[var(--color-ink)] group-hover:text-[var(--color-brass-dark)]">
                  {item.fullName}
                </div>
                <div className="mt-1 line-clamp-2 text-xs text-[var(--color-ink-muted)]">
                  {item.profession}
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
