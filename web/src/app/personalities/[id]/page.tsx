import Link from "next/link";
import { existsSync } from "node:fs";
import path from "node:path";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calendar,
  ChevronRight,
  FileCheck2,
  Gamepad2,
  Lightbulb,
  MapPin,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { getPublishedPersonById } from "@/lib/persons-repo";
import { getSiteOrigin } from "@/lib/site-url";
import { RARITY_STYLES } from "@/lib/ui-tokens";
import { PersonVisual } from "@/components/PersonVisual";

export const dynamic = "force-dynamic";

/** Share card (public/cards/<id>.png) is rendered by `scripts/build_site.py --cards-only`. */
function shareCardPath(id: string): string | null {
  if (!/^JCWC-\d{4}$/.test(id)) return null;
  return existsSync(path.join(process.cwd(), "public", "cards", `${id}.png`)) ? `/cards/${id}.png` : null;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const result = getPublishedPersonById(id);
  if (!result) return { title: "Личность не найдена" };
  const { person } = result;
  const origin = await getSiteOrigin();
  const url = `${origin}/personalities/${person.id}`;
  const years = person.birthYear === person.deathYear ? person.birthYear : person.lifespan;
  const title = `${person.fullName} (${years}) — ${person.cardTagline}`;
  const description =
    person.mainAchievement.length > 160 ? `${person.mainAchievement.slice(0, 157)}…` : person.mainAchievement;
  const card = shareCardPath(person.id);
  const images = card ? [{ url: `${origin}${card}`, width: 1200, height: 630, alt: person.fullName }] : undefined;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { type: "article", url, title, description, siteName: "Jewish History Quest", locale: "ru_RU", images },
    twitter: { card: images ? "summary_large_image" : "summary", title, description, images: images?.map((i) => i.url) },
  };
}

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

  const { person, related, prevPerson, nextPerson } = result;
  const rarityStyle =
    RARITY_STYLES[person.cardRarity] ?? RARITY_STYLES["Классическая"];
  const origin = await getSiteOrigin();
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: person.fullName,
    alternateName: person.alternativeNames,
    jobTitle: person.profession,
    description: person.mainAchievement,
    birthPlace: person.birthPlace,
    url: `${origin}/personalities/${person.id}`,
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      {/* Breadcrumb Navigation */}
      <nav
        className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-[var(--color-ink-muted)]"
        aria-label="Хлебные крошки"
      >
        <Link href="/" className="hover:text-[var(--color-ink)]">
          Главная
        </Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <Link href="/personalities" className="hover:text-[var(--color-ink)]">
          Личности
        </Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <Link
          href={`/personalities?era=${encodeURIComponent(person.era)}`}
          className="hover:text-[var(--color-ink)]"
        >
          {person.era}
        </Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <span className="font-semibold text-[var(--color-ink)]">{person.fullName}</span>
      </nav>

      {/* Main Dossier Layout */}
      <div className="mt-5 grid gap-6 sm:gap-8 lg:grid-cols-12">
        {/* Sticky Left Column */}
        <div className="min-w-0 lg:col-span-4">
          <div className="space-y-4 lg:sticky lg:top-22">
            <PersonVisual
              fullName={person.fullName}
              era={person.era}
              primaryCategory={person.primaryCategory}
              cardRarity={person.cardRarity}
              visual={person.visual}
              size="hero"
              showAttribution
            />

            <div className="card-surface hidden rounded-2xl p-4 lg:block">
              <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
                Паспорт верифицированной записи
              </div>
              <dl className="mt-3 space-y-2.5 text-sm">
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--color-ink-muted)]">Код реестра</dt>
                  <dd className="font-mono font-semibold text-[var(--color-ink)]">
                    {person.id}
                  </dd>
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
                  <dd className="font-medium text-[var(--color-ink)]">
                    {person.confidenceLevel}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--color-ink-muted)]">Сложность</dt>
                  <dd className="tabular-nums font-medium text-[var(--color-ink)]">
                    {person.quizDifficulty} / 5
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--color-ink-muted)]">Загадок в базе</dt>
                  <dd className="tabular-nums font-medium text-[var(--color-ink)]">
                    {person.riddleCount}
                  </dd>
                </div>
              </dl>

              <Link
                href={`/play?mode=classic&category=${encodeURIComponent(person.primaryCategory)}`}
                className="btn-tactile mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-[var(--color-ink)] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[var(--color-brass-dark)]"
              >
                <Gamepad2 className="h-4 w-4" />
                Играть в теме «{person.primaryCategory}»
              </Link>
            </div>
          </div>
        </div>

        {/* Right Reading Column */}
        <div className="min-w-0 space-y-6 [overflow-wrap:anywhere] lg:col-span-8">
          <article className="card-surface rounded-3xl p-5 sm:p-8">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold ${rarityStyle.badge}`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                {person.cardRarity}
              </span>
              <Link
                href={`/personalities?era=${encodeURIComponent(person.era)}`}
                className="rounded-full bg-[var(--color-parchment)] px-3 py-1 text-xs font-medium text-[var(--color-ink)] hover:bg-[var(--color-parchment-deep)]"
              >
                {person.era}
              </Link>
              <Link
                href={`/personalities?category=${encodeURIComponent(person.primaryCategory)}`}
                className="rounded-full bg-[var(--color-brass-soft)] px-3 py-1 text-xs font-medium text-[var(--color-brass-dark)] hover:bg-amber-100"
              >
                {person.primaryCategory}
              </Link>
            </div>

            <h1 className="mt-4 font-display text-[1.625rem] font-bold leading-tight text-[var(--color-ink)] [hyphens:auto] [overflow-wrap:break-word] min-[400px]:text-3xl sm:text-4xl">
              {person.fullName}
            </h1>

            {person.alternativeNames.length > 0 && (
              <p className="mt-1.5 text-sm text-[var(--color-ink-muted)]">
                Также известен(а) как: {person.alternativeNames.join(" · ")}
              </p>
            )}

            <p className="mt-3 text-base font-semibold text-[var(--color-brass-dark)]">
              {person.profession}
            </p>

            <div className="mt-4 flex flex-wrap gap-4 border-y border-[var(--color-border-warm)]/70 py-3 text-sm text-[var(--color-ink-muted)]">
              <span className="tabular-nums inline-flex items-center gap-1.5">
                <Calendar className="h-4 w-4 text-[var(--color-brass-dark)]" />
                {person.lifespan}
              </span>
              <Link
                href="/map"
                className="inline-flex items-center gap-1.5 hover:text-[var(--color-ink)]"
              >
                <MapPin className="h-4 w-4 shrink-0 text-[var(--color-brass-dark)]" />
                <span>
                  <span className="font-medium text-[var(--color-ink)]">{person.birthPlace}</span>
                  <span className="text-[var(--color-ink-muted)]"> · {person.countryRegion}</span>
                </span>
              </Link>
            </div>

            {/* Key Achievement Callout */}
            <div className="mt-5 rounded-2xl border border-[var(--color-brass)]/35 bg-[var(--color-brass-soft)]/70 p-4 sm:p-5">
              <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-brass-dark)]">
                Главный вклад в мировую цивилизацию
              </div>
              <p className="mt-1.5 text-sm font-medium leading-relaxed text-[var(--color-ink)] sm:text-base">
                {person.mainAchievement}
              </p>
            </div>

            {/* Full Biography (optimal 65ch measure) */}
            <div className="mt-6 max-w-[68ch]">
              <h2 className="flex items-center gap-2 font-display text-xl font-bold text-[var(--color-ink)]">
                <BookOpen className="h-5 w-5 text-[var(--color-brass-dark)]" />
                Историческая биография
              </h2>
              <p className="mt-3 whitespace-pre-line text-sm leading-7 text-[var(--color-ink)]/90 sm:text-base sm:leading-8">
                {person.detailedBiography}
              </p>
            </div>

            {/* Little Known Fact */}
            <div className="mt-6 rounded-2xl border border-indigo-200 bg-indigo-50/55 p-4 sm:p-5">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-indigo-900">
                <Lightbulb className="h-4 w-4 text-indigo-700" />
                Малоизвестный исторический факт
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-indigo-950">
                {person.littleKnownFact}
              </p>
            </div>
          </article>
          {/* Phones/tablets: passport after the reading column so the name and biography come first */}
          <div className="card-surface rounded-2xl p-4 lg:hidden">
              <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
                Паспорт верифицированной записи
              </div>
              <dl className="mt-3 space-y-2.5 text-sm">
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--color-ink-muted)]">Код реестра</dt>
                  <dd className="font-mono font-semibold text-[var(--color-ink)]">
                    {person.id}
                  </dd>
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
                  <dd className="font-medium text-[var(--color-ink)]">
                    {person.confidenceLevel}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--color-ink-muted)]">Сложность</dt>
                  <dd className="tabular-nums font-medium text-[var(--color-ink)]">
                    {person.quizDifficulty} / 5
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--color-ink-muted)]">Загадок в базе</dt>
                  <dd className="tabular-nums font-medium text-[var(--color-ink)]">
                    {person.riddleCount}
                  </dd>
                </div>
              </dl>
              <Link
                href={`/play?mode=classic&category=${encodeURIComponent(person.primaryCategory)}`}
                className="btn-tactile mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-[var(--color-ink)] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[var(--color-brass-dark)]"
              >
                <Gamepad2 className="h-4 w-4" />
                Играть в теме «{person.primaryCategory}»
              </Link>
            </div>

          {/* Academic Verification & Sources Block */}
          <div className="card-surface rounded-3xl border-emerald-200 p-6 sm:p-7">
            <div className="flex items-center gap-2">
              <FileCheck2 className="h-5 w-5 text-emerald-700" />
              <h2 className="font-display text-xl font-bold text-[var(--color-ink)]">
                Подтверждение происхождения и источники (K1–K5)
              </h2>
            </div>

            <div className="mt-4 space-y-3 text-sm">
              <div className="rounded-2xl bg-emerald-50/75 p-4">
                <div className="text-xs font-semibold uppercase tracking-wider text-emerald-900">
                  Тип подтверждения: {person.confirmationType}
                </div>
                <p className="mt-1 leading-relaxed text-emerald-950">
                  {person.jewishOriginConfirmation}
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-[var(--color-border-warm)] p-4">
                  <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
                    Источник по происхождению
                  </div>
                  <p className="mt-1 text-sm text-[var(--color-ink)]">
                    {person.originSource}
                  </p>
                </div>
                <div className="rounded-2xl border border-[var(--color-border-warm)] p-4">
                  <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
                    Источник по достижениям
                  </div>
                  <p className="mt-1 text-sm text-[var(--color-ink)]">
                    {person.achievementSource}
                  </p>
                </div>
              </div>

              {person.additionalSources.length > 0 && (
                <div className="rounded-2xl border border-[var(--color-border-warm)] p-4">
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

          {/* Chronological Prev / Next Navigation */}
          <div className="grid gap-3 sm:grid-cols-2">
            {prevPerson ? (
              <Link
                href={`/personalities/${prevPerson.id}`}
                className="card-surface card-interactive flex items-center gap-3 rounded-2xl p-4"
              >
                <ArrowLeft className="h-5 w-5 shrink-0 text-[var(--color-brass-dark)]" />
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-[var(--color-ink-muted)]">
                    Ранее в хронологии · {prevPerson.era}
                  </div>
                  <div className="truncate font-display text-sm font-bold text-[var(--color-ink)]">
                    {prevPerson.fullName}
                  </div>
                </div>
              </Link>
            ) : (
              <div />
            )}

            {nextPerson && (
              <Link
                href={`/personalities/${nextPerson.id}`}
                className="card-surface card-interactive flex items-center justify-end gap-3 rounded-2xl p-4 text-right"
              >
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-[var(--color-ink-muted)]">
                    Далее в хронологии · {nextPerson.era}
                  </div>
                  <div className="truncate font-display text-sm font-bold text-[var(--color-ink)]">
                    {nextPerson.fullName}
                  </div>
                </div>
                <ArrowRight className="h-5 w-5 shrink-0 text-[var(--color-brass-dark)]" />
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Related Personalities */}
      {related.length > 0 && (
        <section className="mt-12">
          <h2 className="font-display text-2xl font-bold text-[var(--color-ink)]">
            Современники и близкие сферы вклада
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {related.map((item) => (
              <Link
                key={item.id}
                href={`/personalities/${item.id}`}
                className="card-surface card-interactive group rounded-2xl p-3.5"
              >
                <PersonVisual
                  fullName={item.fullName}
                  era={item.era}
                  primaryCategory={item.primaryCategory}
                  cardRarity={item.cardRarity}
                  visual={item.visual}
                  size="card"
                />
                <div className="mt-2.5 text-xs text-[var(--color-ink-muted)]">
                  {item.era}
                </div>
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
