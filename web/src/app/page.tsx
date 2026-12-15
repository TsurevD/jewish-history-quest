import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Camera,
  Clock,
  Compass,
  Gamepad2,
  Headphones,
  Landmark,
  Map as MapIcon,
  Music,
  ScrollText,
  Search,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
} from "lucide-react";
import {
  ERA_ORDER,
  getAllPublishedPersons,
  getCatalogFacets,
  getFeaturedPersonOfDay,
  getPublishedRiddleCount,
} from "@/lib/persons-repo";
import { PersonVisual } from "@/components/PersonVisual";
import { QuickQuizTeaser } from "@/components/QuickQuizTeaser";
import { ALL_RUBRICS } from "@/lib/rubrics";
import { getCurrentWeeklyParasha } from "@/lib/rubrics/parasha";

export const dynamic = "force-dynamic";

const HISTORICAL_PANORAMAS = [
  {
    title: "Античная Александрия",
    era: "Древний мир",
    subtitle: "Философия, алхимия и великая библиотека Средиземноморья",
    img: "/media/derived/webp/environments/JQV-ENV-0001_tablet_768w.webp",
    href: "/personalities?era=%D0%94%D1%80%D0%B5%D0%B2%D0%BD%D0%B8%D0%B9%20%D0%BC%D0%B8%D1%80",
  },
  {
    title: "Золотой век Аль-Андалуса",
    era: "Средние века",
    subtitle: "Поэзия, астрономия и медицина Гранады, Кордовы и Толедо",
    img: "/media/derived/webp/environments/JQV-ENV-0002_tablet_768w.webp",
    href: "/personalities?era=%D0%A1%D1%80%D0%B5%D0%B4%D0%BD%D0%B8%D0%B5%20%D0%B2%D0%B5%D0%BA%D0%B0",
  },
  {
    title: "Амстердам и Венеция",
    era: "Раннее Новое время",
    subtitle: "Книгопечатание, морская навигация, оптика и музыка барокко",
    img: "/media/derived/webp/environments/JQV-ENV-0009_tablet_768w.webp",
    href: "/personalities?era=%D0%A0%D0%B0%D0%BD%D0%BD%D0%B5%D0%B5%20%D0%9D%D0%BE%D0%B2%D0%BE%D0%B5%20%D0%B2%D1%80%D0%B5%D0%BC%D1%8F",
  },
  {
    title: "Лаборатории XX века",
    era: "XX век",
    subtitle: "Квантовая физика, биохимия, кинематограф и цифровая эра",
    img: "/media/derived/webp/environments/JQV-ENV-0006_tablet_768w.webp",
    href: "/personalities?era=XX%20%D0%B2%D0%B5%D0%BA",
  },
];

export default async function HomePage() {
  const all = await getAllPublishedPersons();
  const facets = await getCatalogFacets(all);
  const riddleCount = await getPublishedRiddleCount();
  const featured = await getFeaturedPersonOfDay(all);
  const weeklyParasha = getCurrentWeeklyParasha();

  const portraitHighlights = all.filter((p) => p.visual !== null).slice(0, 8);
  const heroMiniPortraits = portraitHighlights
    .filter((p) => p.id !== featured?.id)
    .slice(0, 3);

  return (
    <div className="space-y-12 pb-8 sm:space-y-16">
      {/* Cinematic Illustrated Hero */}
      <section className="relative overflow-hidden bg-[#0a1524] text-white">
        {/* Blended Historical Panorama Backdrop */}
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.22] mix-blend-luminosity [mask-image:radial-gradient(95%_90%_at_70%_40%,#000_25%,transparent_85%)]"
          aria-hidden="true"
        >
          <img
            src="/media/derived/webp/environments/JQV-ENV-0001_tablet_768w.webp"
            alt=""
            className="h-full w-full object-cover object-center"
          />
        </div>
        <div
          className="aurora-glow pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              "radial-gradient(55% 65% at 15% 15%, rgba(224,171,67,0.28), transparent 62%), radial-gradient(50% 60% at 88% 85%, rgba(61,139,214,0.22), transparent 60%)",
          }}
        />
        <div className="pointer-events-none absolute inset-0 opacity-[0.32] [background-image:radial-gradient(rgba(255,255,255,0.09)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(to_bottom,#000_30%,transparent)]" />

        <div className="relative mx-auto grid max-w-7xl gap-10 px-4 pb-12 pt-8 sm:px-6 lg:grid-cols-12 lg:items-center lg:gap-14 lg:pb-20 lg:pt-16">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-300/30 bg-amber-400/12 px-3.5 py-1 text-[11px] font-medium text-amber-200 shadow-[0_0_24px_-6px_rgba(224,171,67,0.5)] backdrop-blur-xs sm:text-xs">
              <ShieldCheck className="h-3.5 w-3.5 text-amber-300" />
              <span>Верифицировано по критериям K1–K5 · Музейный архив</span>
            </div>

            <h1 className="mt-5 font-display text-[2.15rem] font-bold leading-[1.07] sm:text-6xl">
              Живая история открытий{" "}
              <span className="bg-gradient-to-r from-amber-200 via-amber-300 to-[#e0ab43] bg-clip-text text-transparent">
                в формате квестов
              </span>
            </h1>
            <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-slate-200/90 sm:mt-5 sm:text-lg">
              Подтверждённые биографии от античной Александрии до XXI века — в 6 игровых
              режимах, фото-квизах, фонотеке клезмеров и тематических спецрубриках.
            </p>

            {/* Primary → Secondary → Tertiary CTA hierarchy */}
            <div className="mt-7 flex flex-wrap items-center gap-x-4 gap-y-3 sm:mt-8">
              <Link
                href="/play"
                className="btn-tactile card-sheen inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#c08a2b] via-[#d49b35] to-[#b87e1b] px-6 py-3.5 text-sm font-semibold text-white shadow-[0_12px_32px_-6px_rgba(224,171,67,0.65)] ring-1 ring-amber-200/30 hover:brightness-105"
              >
                <Gamepad2 className="h-4 w-4" />
                Начать игру
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/personalities"
                className="btn-tactile inline-flex items-center gap-2 rounded-full bg-white/12 px-5 py-3.5 text-sm font-semibold text-white ring-1 ring-white/25 backdrop-blur-md hover:bg-white/18"
              >
                <Users className="h-4 w-4 text-amber-200" />
                Каталог личностей
              </Link>
              <Link
                href="/rubrics"
                className="group inline-flex min-h-[44px] items-center gap-1.5 px-1 text-sm font-semibold text-amber-200/95 hover:text-amber-100"
              >
                <Sparkles className="h-4 w-4" />
                Спецрубрики
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </Link>
            </div>

            {/* Avatar Strip + Metrics */}
            <div className="mt-8 flex flex-wrap items-center gap-4 border-t border-white/12 pt-6 sm:mt-10">
              {heroMiniPortraits.length > 0 && (
                <Link
                  href="/personalities"
                  className="group inline-flex items-center gap-3 rounded-full border border-white/15 bg-white/[0.06] py-1.5 pl-2 pr-4 backdrop-blur-md transition hover:border-amber-300/40 hover:bg-white/10"
                >
                  <div className="flex -space-x-2.5">
                    {heroMiniPortraits.map((p) => (
                      <img
                        key={p.id}
                        src={p.visual!.thumbSrc}
                        alt={p.fullName}
                        className="h-8 w-8 rounded-full border-2 border-[#0c1726] bg-[#ece4d3] object-cover"
                      />
                    ))}
                  </div>
                  <span className="text-xs font-medium text-amber-100 group-hover:text-white">
                    +90 архивных портретов →
                  </span>
                </Link>
              )}

              <dl className="grid flex-1 grid-cols-4 divide-x divide-white/10 min-w-[260px]">
                {[
                  { val: facets.total, label: "досье" },
                  { val: riddleCount, label: "загадок" },
                  { val: "20", label: "квестов" },
                  { val: "6", label: "эпох" },
                ].map((stat, i) => (
                  <div key={stat.label} className={i === 0 ? "pr-3" : "px-3"}>
                    <dt className="sr-only">{stat.label}</dt>
                    <dd className="tabular-nums font-display text-xl font-bold text-white sm:text-2xl">
                      {stat.val}
                    </dd>
                    <div className="text-[10px] uppercase tracking-wider text-slate-300/80 sm:text-[11px]">
                      {stat.label}
                    </div>
                  </div>
                ))}
              </dl>
            </div>
          </div>

          {/* Person of the Day — Glowing Stacked Showcase Card */}
          {featured && (
            <div className="relative lg:col-span-5">
              <div className="aurora-glow pointer-events-none absolute -inset-4 rounded-[36px] bg-gradient-to-tr from-amber-500/25 via-amber-300/10 to-sky-400/20 blur-2xl" />
              <div className="pointer-events-none absolute inset-0 hidden translate-x-4 translate-y-3 rotate-[4deg] rounded-[28px] bg-white/10 ring-1 ring-white/15 sm:block" />
              <div className="pointer-events-none absolute inset-0 hidden -translate-x-2 translate-y-1.5 -rotate-[2deg] rounded-[28px] bg-[var(--color-brass)]/25 ring-1 ring-amber-300/30 sm:block" />

              {/* Floating Collectible Artifact Badge */}
              <div className="float-gentle pointer-events-none absolute -right-2 -top-4 z-20 hidden items-center gap-2 rounded-2xl border border-amber-200/40 bg-[#102036]/90 px-3 py-2 text-xs text-amber-100 shadow-xl backdrop-blur-md sm:flex">
                <img
                  src="/media/derived/webp/quiz_illustrations/JQV-QIZ-0003_tablet_768w.webp"
                  alt=""
                  className="h-8 w-8 rounded-lg object-cover ring-1 ring-amber-300/40"
                />
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                    Артефакт дня
                  </div>
                  <div className="font-semibold text-white">Коллекция открыта</div>
                </div>
              </div>

              <Link
                href={`/personalities/${featured.id}`}
                className="foil-rare-ring group relative block rounded-[28px] bg-white p-3 text-[var(--color-ink)] shadow-[0_30px_60px_-20px_rgba(0,0,0,0.7)] transition-transform duration-300 [transition-timing-function:var(--ease-out-strong)] hover:-translate-y-1.5 sm:p-3.5"
              >
                <div className="relative">
                  <PersonVisual
                    fullName={featured.fullName}
                    era={featured.era}
                    primaryCategory={featured.primaryCategory}
                    cardRarity={featured.cardRarity}
                    visual={featured.visual}
                    size="card"
                  />
                  <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-white/92 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--color-brass-dark)] shadow-sm backdrop-blur-md">
                    <Sparkles className="h-3 w-3" />
                    Личность дня
                  </span>
                </div>

                <div className="px-2 pb-2 pt-4">
                  <div className="flex items-center gap-2 text-xs text-[var(--color-ink-muted)]">
                    <span className="font-semibold text-[var(--color-brass-dark)]">{featured.era}</span>
                    <span className="h-1 w-1 rounded-full bg-[var(--color-border-warm)]" />
                    <span className="tabular-nums">{featured.lifespan}</span>
                  </div>
                  <h2 className="mt-1 font-display text-2xl font-bold leading-tight text-[var(--color-ink)] group-hover:text-[var(--color-brass-dark)]">
                    {featured.fullName}
                  </h2>
                  <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[var(--color-ink-muted)]">
                    {featured.mainAchievement}
                  </p>
                  <div className="mt-4 flex items-center justify-between border-t border-[var(--color-border-warm)]/70 pt-3">
                    <span className="text-xs font-semibold text-[var(--color-ink)]">
                      Полное досье и источники
                    </span>
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--color-ink)] text-white transition-colors group-hover:bg-[var(--color-brass)]">
                      <ArrowUpRight className="h-4 w-4" />
                    </span>
                  </div>
                </div>
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* Weekly Torah Portion (Parashat HaShavua) Live Spotlight */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="overflow-hidden rounded-3xl border border-[var(--color-brass)]/45 bg-gradient-to-br from-[#faf5ea] via-[#f6eedb] to-[#efe3c6] p-5 shadow-[var(--shadow-card)] sm:p-7">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0 flex-1 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-ink)] px-3 py-1 text-amber-200">
                  <ScrollText className="h-3.5 w-3.5" />
                  Сегодня · Недельная глава Торы
                </span>
                <span className="rounded-full border border-[var(--color-border-warm)] bg-white/85 px-3 py-1 font-mono text-[var(--color-ink-muted)]">
                  {weeklyParasha.hebrewDateRu} · Книга {weeklyParasha.bookRu}
                </span>
              </div>

              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h2 className="font-display text-2xl font-bold text-[var(--color-ink)] sm:text-3xl">
                  Глава недели: {weeklyParasha.nameRu}
                </h2>
                <span className="font-display text-xl font-bold text-[var(--color-brass-dark)]" dir="rtl">
                  {weeklyParasha.nameHe}
                </span>
                <span className="text-sm font-medium text-[var(--color-ink-muted)]">
                  {weeklyParasha.meaning}
                </span>
              </div>

              <p className="max-w-3xl text-sm leading-relaxed text-[var(--color-ink-muted)]">
                {weeklyParasha.summary}
              </p>

              <p className="max-w-3xl rounded-2xl border border-[var(--color-border-warm)] bg-white/80 px-4 py-2.5 text-xs leading-relaxed text-[var(--color-ink)]">
                <strong className="text-[var(--color-brass-dark)]">Раши:</strong>{" "}
                {weeklyParasha.rashiHighlight}
              </p>
            </div>

            <div className="flex shrink-0 flex-col gap-2.5 sm:flex-row lg:flex-col">
              <Link
                href="/parasha"
                className="btn-tactile inline-flex items-center justify-center gap-2 rounded-2xl bg-[var(--color-ink)] px-5 py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-[var(--color-brass-dark)]"
              >
                <BookOpen className="h-4 w-4 text-amber-300" />
                Квиз главы {weeklyParasha.nameRu} (30)
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/israel"
                className="btn-tactile inline-flex items-center justify-center gap-2 rounded-2xl border border-[var(--color-border-warm)] bg-white/90 px-5 py-2.5 text-xs font-semibold text-[var(--color-ink)] hover:bg-[var(--color-brass-soft)]"
              >
                Израиль, Иудея и Самария, народы →
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Zero-Friction Interactive Mini-Quiz + Era navigator side panel */}
      <section className="mx-auto grid max-w-7xl gap-5 px-4 sm:px-6 lg:grid-cols-12">
        <div className="lg:col-span-8 [&>div]:h-full">
          <QuickQuizTeaser />
        </div>

        <aside className="card-surface relative overflow-hidden rounded-3xl p-5 sm:p-6 lg:col-span-4">
          <img
            src="/media/derived/webp/maps/JQV-MAP-0001_tablet_768w.webp"
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-32 w-full object-cover opacity-[0.12] mix-blend-multiply [mask-image:linear-gradient(to_top,#000,transparent)]"
          />
          <div className="relative flex items-center justify-between">
            <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--color-brass-dark)]">
              Путешествие по эпохам
            </div>
            <Clock className="h-4 w-4 text-[var(--color-ink-muted)]" />
          </div>
          <ol className="relative mt-4 space-y-1 before:absolute before:bottom-3 before:left-[11px] before:top-3 before:w-px before:bg-[var(--color-border-warm)]">
            {ERA_ORDER.map((era, idx) => (
              <li key={era}>
                <Link
                  href={`/personalities?era=${encodeURIComponent(era)}`}
                  className="group relative flex items-center gap-3 rounded-xl py-2 pl-0 pr-2 transition-colors hover:bg-[var(--color-parchment)]"
                >
                  <span className="relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[var(--color-border-warm)] bg-white text-[10px] font-bold text-[var(--color-ink-muted)] transition-colors group-hover:border-[var(--color-brass)] group-hover:bg-[var(--color-brass)] group-hover:text-white">
                    {idx + 1}
                  </span>
                  <span className="flex-1 text-sm font-medium text-[var(--color-ink)]">{era}</span>
                  <span className="tabular-nums text-xs text-[var(--color-ink-muted)]">
                    {facets.byEra[era] ?? 0}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 -translate-x-1 text-[var(--color-brass-dark)] opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-100" />
                </Link>
              </li>
            ))}
          </ol>
          <Link
            href="/map"
            className="btn-tactile relative mt-4 flex min-h-[42px] items-center justify-center gap-2 rounded-full border border-[var(--color-border-warm)] bg-white/90 py-2.5 text-xs font-semibold text-[var(--color-ink)] shadow-2xs hover:border-[var(--color-brass)]"
          >
            <MapIcon className="h-3.5 w-3.5 text-[var(--color-brass-dark)]" />
            Открыть на карте мира
          </Link>
        </aside>
      </section>

      {/* Illustrated Bento Grid for Platform Modes & Sections */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-widest text-[var(--color-brass-dark)]">
              Навигация по платформе
            </div>
            <h2 className="mt-1 font-display text-2xl font-bold text-[var(--color-ink)] sm:text-3xl">
              Выберите свой формат знакомства с историей
            </h2>
          </div>
          <Link
            href="/explore"
            className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--color-brass-dark)] hover:underline"
          >
            Обзор всех эпох и тем <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-12">
          {/* Featured Large Bento Card: Play Modes with Illustrated Artifact Header */}
          <Link
            href="/play"
            className="card-surface card-interactive group flex flex-col justify-between overflow-hidden rounded-3xl md:col-span-7"
          >
            <div className="card-sheen relative h-44 w-full overflow-hidden bg-[#101e33] sm:h-48">
              <img
                src="/media/derived/webp/mystery_backgrounds/JQV-MYS-0002_tablet_768w.webp"
                alt=""
                loading="lazy"
                className="img-zoom h-full w-full object-cover opacity-80"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0c1726]/85 via-[#0c1726]/40 to-transparent" />
              {/* Floating Quiz Artifacts Trio */}
              <div className="pointer-events-none absolute bottom-3 right-4 flex items-end gap-2.5">
                <img
                  src="/media/derived/webp/quiz_illustrations/JQV-QIZ-0001_tablet_768w.webp"
                  alt=""
                  className="hidden h-20 w-20 -rotate-3 rounded-2xl border-2 border-white/30 object-cover shadow-lg sm:block"
                />
                <img
                  src="/media/derived/webp/quiz_illustrations/JQV-QIZ-0003_tablet_768w.webp"
                  alt=""
                  className="h-24 w-24 rotate-3 rounded-2xl border-2 border-amber-300/60 object-cover shadow-xl"
                />
              </div>
              <div className="absolute left-5 top-4 flex items-center gap-2.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-400/20 text-amber-200 ring-1 ring-amber-300/40 backdrop-blur-md">
                  <Gamepad2 className="h-5 w-5" />
                </span>
                <span className="rounded-full border border-amber-200/30 bg-black/45 px-3 py-1 text-xs font-semibold text-amber-200 backdrop-blur-md">
                  6 игровых режимов
                </span>
              </div>
            </div>

            <div className="flex flex-1 flex-col justify-between p-5 sm:p-6">
              <div>
                <h3 className="font-display text-2xl font-bold text-[var(--color-ink)] group-hover:text-[var(--color-brass-dark)]">
                  Игровая арена и 20 сюжетных квестов
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--color-ink-muted)]">
                  Классическая викторина, Исторический детектив с 3 уликами, хронологическая
                  «Машина времени», «Кто из них?», География открытий и документальные квесты.
                </p>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                {[
                  { icon: Search, text: "Детектив (100/70/40 б.)" },
                  { icon: Clock, text: "Хронология" },
                  { icon: BookOpen, text: "20 сюжетных историй" },
                ].map((chip) => {
                  const ChipIcon = chip.icon;
                  return (
                    <span
                      key={chip.text}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-parchment)] px-3 py-1 text-xs font-medium text-[var(--color-ink)]"
                    >
                      <ChipIcon className="h-3.5 w-3.5 text-[var(--color-brass-dark)]" />
                      {chip.text}
                    </span>
                  );
                })}
              </div>
            </div>
          </Link>

          {/* Featured Bento Card: True or Myth Fast Card Game */}
          <Link
            href="/myths"
            className="card-sheen group relative flex flex-col justify-between overflow-hidden rounded-3xl border border-[#243B5E] bg-gradient-to-br from-[#101e33] to-[#1D3557] p-6 text-white shadow-md transition-transform duration-200 hover:-translate-y-1 md:col-span-5"
          >
            <img
              src="/media/derived/webp/environments/JQV-ENV-0007_tablet_768w.webp"
              alt=""
              loading="lazy"
              className="img-zoom pointer-events-none absolute inset-0 h-full w-full object-cover opacity-28 mix-blend-luminosity"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0c1726] via-[#132238]/80 to-[#132238]/55" />

            <div className="relative">
              <div className="flex items-center justify-between">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-400/20 text-amber-200 ring-1 ring-amber-300/35 backdrop-blur-xs">
                  <Sparkles className="h-5 w-5" />
                </span>
                <span className="rounded-full border border-amber-300/35 bg-amber-400/15 px-3 py-1 text-xs font-semibold text-amber-200 backdrop-blur-xs">
                  4 колоды · 40 карточек
                </span>
              </div>
              <h3 className="mt-5 font-display text-2xl font-bold text-white">
                Правда или миф
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-200/95">
                Быстрая карточная игра «Верю — не верю»: отделяйте реальные исторические факты
                об изобретениях, кино и традициях от красивых мифов и собирайте серию побед.
              </p>
            </div>
            <div className="relative mt-6 inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 group-hover:text-amber-200">
              Открыть колоды «Правда или миф» <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </div>
          </Link>

          {/* Bottom Row: 3 Illustrated Bento Cards */}
          <Link
            href="/map"
            className="card-surface card-interactive group overflow-hidden rounded-3xl md:col-span-4"
          >
            <div className="card-sheen relative h-36 w-full overflow-hidden bg-[#dfd4be]">
              <img
                src="/media/derived/webp/maps/JQV-MAP-0001_tablet_768w.webp"
                alt=""
                loading="lazy"
                className="img-zoom h-full w-full object-cover"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 to-transparent" />
              <span className="absolute bottom-2.5 left-3.5 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-[var(--color-ink)] shadow-xs backdrop-blur-md">
                <MapIcon className="h-3.5 w-3.5 text-[var(--color-brass-dark)]" />
                126 городов · 3 маршрута
              </span>
            </div>
            <div className="p-5">
              <h3 className="font-display text-lg font-bold text-[var(--color-ink)] group-hover:text-[var(--color-brass-dark)]">
                Историческая карта мира
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-ink-muted)] sm:text-sm">
                Интерактивный атлас с границами стран, зумом до отдельных городов и золотыми маршрутами.
              </p>
            </div>
          </Link>

          <Link
            href="/collection"
            className="card-surface card-interactive group overflow-hidden rounded-3xl md:col-span-4"
          >
            <div className="card-sheen relative flex h-36 w-full items-center justify-center overflow-hidden bg-gradient-to-br from-[#162740] via-[#1f3454] to-[#0f1d30]">
              <div className="aurora-glow pointer-events-none absolute h-32 w-32 rounded-full bg-amber-400/25 blur-2xl" />
              {/* Fanned 3 Collectible Character Cards */}
              <div className="relative flex items-center justify-center pt-3">
                <img
                  src="/media/derived/webp/character_cards/JQV-CRD-0006_card_600x840.webp"
                  alt=""
                  loading="lazy"
                  className="h-28 w-20 -translate-x-3 translate-y-1 -rotate-12 rounded-lg object-cover shadow-lg ring-1 ring-white/25 transition-transform duration-300 group-hover:-translate-x-5 group-hover:-rotate-15"
                />
                <img
                  src="/media/derived/webp/character_cards/JQV-CRD-0005_card_600x840.webp"
                  alt=""
                  loading="lazy"
                  className="z-10 h-30 w-22 -translate-y-1 rounded-lg object-cover shadow-2xl ring-2 ring-amber-300/70 transition-transform duration-300 group-hover:-translate-y-2.5"
                />
                <img
                  src="/media/derived/webp/character_cards/JQV-CRD-0008_card_600x840.webp"
                  alt=""
                  loading="lazy"
                  className="h-28 w-20 translate-x-3 translate-y-1 rotate-12 rounded-lg object-cover shadow-lg ring-1 ring-white/25 transition-transform duration-300 group-hover:translate-x-5 group-hover:rotate-15"
                />
              </div>
            </div>
            <div className="p-5">
              <h3 className="font-display text-lg font-bold text-[var(--color-ink)] group-hover:text-[var(--color-brass-dark)]">
                Альбом коллекционных карт
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-ink-muted)] sm:text-sm">
                Иллюстрированные карты 4 уровней редкости вплоть до «Архивной редкости» за победы в квестах.
              </p>
            </div>
          </Link>

          <Link
            href="/explore"
            className="card-surface card-interactive group overflow-hidden rounded-3xl md:col-span-4"
          >
            <div className="card-sheen relative h-36 w-full overflow-hidden bg-[#221a13]">
              <img
                src="/media/derived/webp/illustrations/JQV-ILL-0004_tablet_768w.webp"
                alt=""
                loading="lazy"
                className="img-zoom h-full w-full object-cover"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />
              <span className="absolute bottom-2.5 left-3.5 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-[var(--color-ink)] shadow-xs backdrop-blur-md">
                <Compass className="h-3.5 w-3.5 text-[var(--color-brass-dark)]" />
                6 эпох · 8 сфер вклада
              </span>
            </div>
            <div className="p-5">
              <h3 className="font-display text-lg font-bold text-[var(--color-ink)] group-hover:text-[var(--color-brass-dark)]">
                Навигатор по 8 дисциплинам
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-ink-muted)] sm:text-sm">
                Наука, медицина, философия, культура, кино и неожиданные исторические открытия.
              </p>
            </div>
          </Link>
        </div>
      </section>

      {/* Historical Panoramas Strip (Atmospheric Environments) */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-[var(--color-brass-dark)]">
              <Landmark className="h-3.5 w-3.5" />
              Атмосфера эпох
            </div>
            <h2 className="mt-1 font-display text-2xl font-bold text-[var(--color-ink)] sm:text-3xl">
              Исторические панорамы и центры мысли
            </h2>
          </div>
          <Link
            href="/explore"
            className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--color-brass-dark)] hover:underline"
          >
            Все 6 эпох <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {HISTORICAL_PANORAMAS.map((item) => (
            <Link
              key={item.title}
              href={item.href}
              className="card-sheen group relative flex h-60 flex-col justify-end overflow-hidden rounded-3xl bg-[#0e1b2e] p-5 text-white shadow-md transition-transform duration-300 [transition-timing-function:var(--ease-out-strong)] hover:-translate-y-1"
            >
              <img
                src={item.img}
                alt={item.title}
                loading="lazy"
                className="img-zoom pointer-events-none absolute inset-0 h-full w-full object-cover opacity-80"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#091220] via-[#0c1726]/55 to-transparent" />
              <div className="relative">
                <span className="inline-block rounded-full border border-amber-300/35 bg-black/45 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-200 backdrop-blur-xs">
                  {item.era}
                </span>
                <h3 className="mt-2 font-display text-lg font-bold leading-snug text-white group-hover:text-amber-200">
                  {item.title}
                </h3>
                <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-200/90">
                  {item.subtitle}
                </p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* New Media & Special Rounds Showcase: Photo Quiz + Klezmer */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <div className="text-xs font-semibold uppercase tracking-widest text-[var(--color-brass-dark)]">
              Медиа-архив и спецраунды
            </div>
            <h2 className="mt-1 font-display text-2xl font-bold text-[var(--color-ink)] sm:text-3xl">
              Фото-квизы и музыка клезмеров
            </h2>
          </div>
        </div>

        <div className="mt-5 grid gap-5 md:grid-cols-3">
          <Link
            href="/photo-quiz"
            className="card-surface card-interactive group flex flex-col justify-between rounded-2xl p-6"
          >
            <div>
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-brass-soft)] text-[var(--color-brass-dark)]">
                <Camera className="h-5 w-5" />
              </div>
              <div className="mt-4 text-xs font-semibold uppercase tracking-wider text-[var(--color-brass-dark)]">
                21 раунд · 460 реальных фото
              </div>
              <h3 className="mt-1 font-display text-xl font-bold text-[var(--color-ink)] group-hover:text-[var(--color-brass-dark)]">
                Фото-квиз по истории
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--color-ink-muted)]">
                Подлинные снимки Wikimedia Commons: исторические моменты и церемонии, Старый Иерусалим, штетл, синагоги мира и личности.
              </p>
            </div>
            <div className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--color-brass-dark)]">
              Открыть фото-квизы <ArrowRight className="h-4 w-4" />
            </div>
          </Link>

          <Link
            href="/klezmer/quiz"
            className="card-surface card-interactive group flex flex-col justify-between rounded-2xl p-6"
          >
            <div>
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-brass-soft)] text-[var(--color-brass-dark)]">
                <Headphones className="h-5 w-5" />
              </div>
              <div className="mt-4 text-xs font-semibold uppercase tracking-wider text-[var(--color-brass-dark)]">
                12 раундов · 96 вопросов
              </div>
              <h3 className="mt-1 font-display text-xl font-bold text-[var(--color-ink)] group-hover:text-[var(--color-brass-dark)]">
                Музыкальные клезмер-квизы
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--color-ink-muted)]">
                Угадай мелодию, золотой век кларнета, великие канторы, архив YIVO и генератор случайных музыкальных раундов.
              </p>
            </div>
            <div className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--color-brass-dark)]">
              Играть в аудио-квиз <ArrowRight className="h-4 w-4" />
            </div>
          </Link>

          <Link
            href="/klezmer"
            className="card-surface card-interactive group flex flex-col justify-between rounded-2xl p-6"
          >
            <div>
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-brass-soft)] text-[var(--color-brass-dark)]">
                <Music className="h-5 w-5" />
              </div>
              <div className="mt-4 text-xs font-semibold uppercase tracking-wider text-[var(--color-brass-dark)]">
                94 очищенные записи · 1911–2023
              </div>
              <h3 className="mt-1 font-display text-xl font-bold text-[var(--color-ink)] group-hover:text-[var(--color-brass-dark)]">
                Фонотека и история клезмеров
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--color-ink-muted)]">
                Очищенные архивные записи 78 об/мин, истории каждой песни и режим ведущего для проведения живых музыкальных раундов.
              </p>
            </div>
            <div className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--color-brass-dark)]">
              Слушать фонотеку <ArrowRight className="h-4 w-4" />
            </div>
          </Link>
        </div>
      </section>

      {/* 6 New Special Rubrics */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <div className="text-xs font-semibold uppercase tracking-widest text-[var(--color-brass-dark)]">
              10 спецрубрик и конкурсов · 956 вопросов
            </div>
            <h2 className="mt-1 font-display text-2xl font-bold text-[var(--color-ink)] sm:text-3xl">
              Спецрубрики и «Правда или миф»
            </h2>
          </div>
          <Link
            href="/rubrics"
            className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--color-brass-dark)] hover:underline"
          >
            Все рубрики <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {ALL_RUBRICS.map((rubric) => (
            <Link
              key={rubric.slug}
              href={rubric.href}
              className="card-surface card-interactive group flex flex-col justify-between rounded-2xl p-5"
            >
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-brass-dark)]">
                  {rubric.statsLabel}
                </div>
                <h3 className="mt-1.5 font-display text-lg font-bold text-[var(--color-ink)] group-hover:text-[var(--color-brass-dark)]">
                  {rubric.title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-ink-muted)]">
                  {rubric.tagline}
                </p>
              </div>
              <div className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-brass-dark)]">
                Открыть <ArrowRight className="h-3.5 w-3.5" />
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Archival Portraits Gallery */}
      {portraitHighlights.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <div className="text-xs font-semibold uppercase tracking-widest text-[var(--color-brass-dark)]">
                Подлинные музейные материалы
              </div>
              <h2 className="mt-1 font-display text-2xl font-bold text-[var(--color-ink)] sm:text-3xl">
                Архивная галерея портретов
              </h2>
            </div>
            <Link
              href="/personalities"
              className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--color-brass-dark)] hover:underline"
            >
              Смотреть все {facets.total} досье <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {portraitHighlights.map((p) => (
              <Link
                key={p.id}
                href={`/personalities/${p.id}`}
                prefetch={false}
                className="card-surface card-interactive group flex flex-col rounded-2xl p-3.5"
              >
                <PersonVisual
                  fullName={p.fullName}
                  era={p.era}
                  primaryCategory={p.primaryCategory}
                  cardRarity={p.cardRarity}
                  visual={p.visual}
                  size="card"
                />
                <div className="mt-3 text-xs text-[var(--color-ink-muted)]">
                  <span className="font-semibold text-[var(--color-brass-dark)]">{p.era}</span> · {p.lifespan}
                </div>
                <div className="mt-0.5 font-display text-base font-bold text-[var(--color-ink)] group-hover:text-[var(--color-brass-dark)]">
                  {p.fullName}
                </div>
                <div className="mt-1 line-clamp-2 text-xs text-[var(--color-ink-muted)]">
                  {p.profession}
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
