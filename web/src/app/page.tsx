import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Clock,
  Compass,
  Disc3,
  FileSearch,
  Gamepad2,
  Grid3X3,
  Headphones,
  Landmark,
  Map as MapIcon,
  ScrollText,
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
import { getCurrentWeeklyParasha } from "@/lib/rubrics/parasha";

export const dynamic = "force-dynamic";

const COMPACT_SECTIONS = [
  {
    id: "puzzles",
    title: "Кроссворды и слова",
    subtitle: "Новые головоломки и ребусы",
    icon: Grid3X3,
    href: "/rubrics#puzzles",
    accent: "from-amber-500/18 to-emerald-500/10",
    isNew: true,
    chips: [
      { label: "Кроссворд 15×15", href: "/crossword" },
      { label: "Логический", href: "/play?mode=cryptic_crossword" },
      { label: "Поиск слов", href: "/play?mode=word_search" },
      { label: "Ребусы", href: "/play?mode=rebus" },
    ],
  },
  {
    id: "stories",
    title: "Детектив и сатира",
    subtitle: "Улики, шаржи и проверка фактов",
    icon: FileSearch,
    href: "/rubrics#stories",
    accent: "from-slate-500/15 to-amber-500/10",
    isNew: true,
    chips: [
      { label: "Расследования", href: "/play?mode=investigation" },
      { label: "Сатира и шаржи", href: "/play?mode=satire" },
      { label: "Правда или сатира", href: "/play?mode=truth_or_satire" },
      { label: "Правда или миф", href: "/myths" },
    ],
  },
  {
    id: "media",
    title: "Фото и музыка",
    subtitle: "479 фото, 20 квизов и 294 записи",
    icon: Headphones,
    href: "/rubrics#media",
    accent: "from-orange-500/15 to-yellow-500/10",
    isNew: false,
    chips: [
      { label: "Фото-конкурс", href: "/photo-quiz" },
      { label: "Клезмер-квизы", href: "/klezmer/quiz" },
      { label: "Фонотека", href: "/klezmer" },
    ],
  },
  {
    id: "tradition",
    title: "Традиция и Израиль",
    subtitle: "Недельная глава, народы и кухня",
    icon: ScrollText,
    href: "/rubrics#tradition",
    accent: "from-sky-500/15 to-amber-500/10",
    isNew: false,
    chips: [
      { label: "Глава недели", href: "/parasha" },
      { label: "Израиль и народы", href: "/israel" },
      { label: "Календарь", href: "/calendar" },
      { label: "Кухня", href: "/cuisine" },
    ],
  },
  {
    id: "culture",
    title: "Язык, культура и наука",
    subtitle: "Иврит, кино и великие открытия",
    icon: Landmark,
    href: "/rubrics#culture",
    accent: "from-violet-500/15 to-cyan-500/10",
    isNew: false,
    chips: [
      { label: "Иврит и идиш", href: "/words" },
      { label: "Кино и театр", href: "/cinema" },
      { label: "Изобретения", href: "/inventions" },
    ],
  },
];

export default async function HomePage() {
  const all = await getAllPublishedPersons();
  const facets = await getCatalogFacets(all);
  const riddleCount = await getPublishedRiddleCount();
  const featured = await getFeaturedPersonOfDay(all);
  const weeklyParasha = getCurrentWeeklyParasha();

  const withVisual = all.filter((p) => p.visual !== null);
  const portraitCount = withVisual.length;
  const portraitHighlights = withVisual.slice(0, 4);
  const heroMiniPortraits = withVisual
    .filter((p) => p.id !== featured?.id)
    .slice(0, 3);

  return (
    <div className="space-y-9 pb-6 sm:space-y-11">
      {/* 1. Compact Hero */}
      <section className="relative overflow-hidden bg-[#0a1524] text-white">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.2] mix-blend-luminosity [mask-image:radial-gradient(95%_90%_at_70%_40%,#000_25%,transparent_85%)]"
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
              "radial-gradient(55% 65% at 15% 15%, rgba(224,171,67,0.24), transparent 62%), radial-gradient(50% 60% at 88% 85%, rgba(61,139,214,0.18), transparent 60%)",
          }}
        />

        <div className="relative mx-auto grid max-w-7xl gap-8 px-4 pb-9 pt-7 sm:px-6 lg:grid-cols-12 lg:items-center lg:gap-10 lg:pb-12 lg:pt-11">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-300/30 bg-amber-400/12 px-3 py-1 text-[11px] font-medium text-amber-200 sm:text-xs">
              <ShieldCheck className="h-3.5 w-3.5 text-amber-300" />
              <span>Проверенный архив · история в играх и фактах</span>
            </div>

            <h1 className="mt-4 font-display text-[2rem] font-bold leading-[1.08] sm:text-5xl">
              Живая история{" "}
              <span className="bg-gradient-to-r from-amber-200 via-amber-300 to-[#e0ab43] bg-clip-text text-transparent">
                в играх и квестах
              </span>
            </h1>
            <p className="mt-3 max-w-lg text-[15px] leading-relaxed text-slate-200/90 sm:text-base">
              Викторины, кроссворды, расследования, фото- и аудио-конкурсы — всё на одном сайте,
              кратко и понятно.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                href="/play"
                className="btn-tactile inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#c08a2b] via-[#d49b35] to-[#b87e1b] px-5 py-3 text-sm font-semibold text-white shadow-[0_10px_28px_-6px_rgba(224,171,67,0.6)] hover:brightness-105"
              >
                <Gamepad2 className="h-4 w-4" />
                Начать игру
              </Link>
              <Link
                href="/personalities"
                className="btn-tactile inline-flex items-center gap-2 rounded-full bg-white/12 px-5 py-3 text-sm font-semibold text-white ring-1 ring-white/25 backdrop-blur-md hover:bg-white/18"
              >
                <Users className="h-4 w-4 text-amber-200" />
                Личности
              </Link>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-4 border-t border-white/12 pt-4">
              {heroMiniPortraits.length > 0 && (
                <Link
                  href="/personalities"
                  className="inline-flex items-center gap-2.5 rounded-full border border-white/15 bg-white/[0.06] py-1 pl-1.5 pr-3 text-xs text-amber-100 hover:bg-white/10"
                >
                  <div className="flex -space-x-2">
                    {heroMiniPortraits.map((p) => (
                      <img
                        key={p.id}
                        src={p.visual!.thumbSrc}
                        alt={p.fullName}
                        className="h-7 w-7 rounded-full border-2 border-[#0c1726] bg-[#ece4d3] object-cover"
                      />
                    ))}
                  </div>
                  <span>{portraitCount} портретов</span>
                </Link>
              )}

              <dl className="flex flex-wrap gap-x-5 gap-y-1 text-white">
                {[
                  { val: facets.total.toLocaleString("ru-RU"), label: "досье" },
                  { val: riddleCount.toLocaleString("ru-RU"), label: "загадок" },
                  { val: "6", label: "эпох" },
                ].map((stat) => (
                  <div key={stat.label} className="flex items-baseline gap-1.5">
                    <dd className="tabular-nums font-display text-lg font-bold sm:text-xl">
                      {stat.val}
                    </dd>
                    <dt className="text-[11px] uppercase tracking-wider text-slate-300/80">
                      {stat.label}
                    </dt>
                  </div>
                ))}
              </dl>
            </div>
          </div>

          {featured && (
            <div className="relative lg:col-span-5">
              <Link
                href={`/personalities/${featured.id}`}
                className="foil-rare-ring group relative block rounded-3xl bg-white p-2.5 text-[var(--color-ink)] shadow-2xl transition-transform duration-300 hover:-translate-y-1 sm:p-3"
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
                  <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--color-brass-dark)] shadow-sm">
                    <Sparkles className="h-3 w-3" />
                    Личность дня
                  </span>
                </div>

                <div className="flex items-center justify-between gap-3 px-2 pb-1 pt-3">
                  <div className="min-w-0">
                    <div className="text-[11px] text-[var(--color-ink-muted)]">
                      {featured.era} · {featured.lifespan}
                    </div>
                    <h2 className="truncate font-display text-lg font-bold text-[var(--color-ink)] group-hover:text-[var(--color-brass-dark)]">
                      {featured.fullName}
                    </h2>
                  </div>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--color-ink)] text-white group-hover:bg-[var(--color-brass)]">
                    <ArrowUpRight className="h-4 w-4" />
                  </span>
                </div>
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* 2. Quick Start — 3 Compact Paths */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="grid gap-3.5 md:grid-cols-3">
          <div className="card-surface flex flex-col justify-between rounded-2xl p-4 sm:p-5">
            <div>
              <h2 className="font-display text-lg font-bold text-[var(--color-ink)]">
                В одиночку
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[var(--color-ink-muted)]">
                Быстрая викторина, блиц, детектив или классический кроссворд.
              </p>
            </div>
            <div className="mt-3.5 flex flex-wrap gap-2">
              <Link
                href="/play"
                className="btn-tactile inline-flex items-center gap-1.5 rounded-full bg-[var(--color-ink)] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[var(--color-brass-dark)]"
              >
                <Gamepad2 className="h-3.5 w-3.5" />
                Играть
              </Link>
              <Link
                href="/crossword"
                className="btn-tactile inline-flex items-center gap-1.5 rounded-full border border-[var(--color-border-warm)] bg-[var(--color-parchment)] px-3.5 py-1.5 text-xs font-semibold text-[var(--color-ink)] hover:border-[var(--color-brass)]"
              >
                <Grid3X3 className="h-3.5 w-3.5 text-[var(--color-brass-dark)]" />
                Кроссворд 15×15
              </Link>
            </div>
          </div>

          <div className="card-surface flex flex-col justify-between rounded-2xl p-4 sm:p-5">
            <div>
              <h2 className="font-display text-lg font-bold text-[var(--color-ink)]">
                Для компании
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[var(--color-ink-muted)]">
                Командный вечер квизов с проектором или барабан «Поле чудес».
              </p>
            </div>
            <div className="mt-3.5 flex flex-wrap gap-2">
              <Link
                href="/quiz-night"
                className="btn-tactile inline-flex items-center gap-1.5 rounded-full bg-[var(--color-ink)] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[var(--color-brass-dark)]"
              >
                <Trophy className="h-3.5 w-3.5" />
                Вечер квизов
              </Link>
              <Link
                href="/wheel"
                className="btn-tactile inline-flex items-center gap-1.5 rounded-full border border-[var(--color-border-warm)] bg-[var(--color-parchment)] px-3.5 py-1.5 text-xs font-semibold text-[var(--color-ink)] hover:border-[var(--color-brass)]"
              >
                <Disc3 className="h-3.5 w-3.5 text-[var(--color-brass-dark)]" />
                Поле чудес
              </Link>
            </div>
          </div>

          <Link
            href="/parasha"
            className="group flex flex-col justify-between rounded-2xl border border-[var(--color-brass)]/45 bg-gradient-to-br from-[#faf5ea] to-[#efe3c6] p-4 shadow-[var(--shadow-card)] transition hover:border-[var(--color-brass)] sm:p-5"
          >
            <div>
              <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                <span className="inline-flex items-center gap-1 text-[var(--color-brass-dark)]">
                  <ScrollText className="h-3.5 w-3.5" />
                  Глава недели
                </span>
                <span className="font-mono text-[var(--color-ink-muted)]">
                  {weeklyParasha.hebrewDateRu}
                </span>
              </div>
              <h2 className="mt-1.5 font-display text-lg font-bold text-[var(--color-ink)] group-hover:text-[var(--color-brass-dark)]">
                {weeklyParasha.nameRu}
              </h2>
              <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--color-ink-muted)]">
                {weeklyParasha.rashiHighlight}
              </p>
            </div>
            <div className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-ink)] group-hover:text-[var(--color-brass-dark)]">
              <BookOpen className="h-3.5 w-3.5 text-[var(--color-brass-dark)]" />
              Квиз (30 вопросов) <ArrowRight className="h-3.5 w-3.5" />
            </div>
          </Link>
        </div>
      </section>

      {/* 3. Compact Merged Sections (5 hubs instead of 17 scattered cards) */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-display text-2xl font-bold text-[var(--color-ink)] sm:text-3xl">
              Разделы сайта
            </h2>
            <p className="mt-0.5 text-sm text-[var(--color-ink-muted)]">
              Похожие игры и рубрики объединены вместе — выберите нужное в один клик.
            </p>
          </div>
          <Link
            href="/rubrics"
            className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--color-brass-dark)] hover:underline"
          >
            Открыть каталог <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-4 grid gap-3.5 md:grid-cols-2 lg:grid-cols-3">
          {COMPACT_SECTIONS.map((sec) => {
            const Icon = sec.icon;
            return (
              <div
                key={sec.id}
                className={`card-surface flex flex-col justify-between rounded-2xl bg-gradient-to-br ${sec.accent} bg-white/95 p-4 sm:p-5`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      href={sec.href}
                      className="inline-flex items-center gap-2.5 group"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--color-ink)] text-white">
                        <Icon className="h-4 w-4" />
                      </span>
                      <div>
                        <h3 className="font-display text-lg font-bold leading-tight text-[var(--color-ink)] group-hover:text-[var(--color-brass-dark)]">
                          {sec.title}
                        </h3>
                        <p className="text-xs text-[var(--color-ink-muted)]">{sec.subtitle}</p>
                      </div>
                    </Link>
                    {sec.isNew && (
                      <span className="shrink-0 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                        Новое
                      </span>
                    )}
                  </div>

                  <div className="mt-3.5 flex flex-wrap gap-1.5">
                    {sec.chips.map((chip) => (
                      <Link
                        key={chip.href}
                        href={chip.href}
                        className="btn-tactile rounded-full border border-[var(--color-border-warm)] bg-white/92 px-3 py-1 text-xs font-medium text-[var(--color-ink)] hover:border-[var(--color-brass)] hover:bg-[var(--color-brass-soft)]"
                      >
                        {chip.label}
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}

          {/* 6th compact card: Archive Shortcuts (Map + Collection + Explore) */}
          <div className="card-surface flex flex-col justify-between rounded-2xl bg-gradient-to-br from-[#101e33] to-[#1d3557] p-4 text-white sm:p-5">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-400/20 text-amber-200 ring-1 ring-amber-300/35">
                <MapIcon className="h-4 w-4" />
              </span>
              <div>
                <h3 className="font-display text-lg font-bold leading-tight text-white">
                  Архив и карта
                </h3>
                <p className="text-xs text-slate-300">Города, карточки и эпохи</p>
              </div>
            </div>
            <div className="mt-3.5 flex flex-wrap gap-1.5">
              <Link
                href="/map"
                className="btn-tactile rounded-full bg-white/15 px-3 py-1 text-xs font-medium text-white hover:bg-white/25"
              >
                Карта мира
              </Link>
              <Link
                href="/collection"
                className="btn-tactile rounded-full bg-white/15 px-3 py-1 text-xs font-medium text-white hover:bg-white/25"
              >
                Коллекция карт
              </Link>
              <Link
                href="/explore"
                className="btn-tactile rounded-full bg-white/15 px-3 py-1 text-xs font-medium text-white hover:bg-white/25"
              >
                6 эпох
              </Link>
              <Link
                href="/leaderboard"
                className="btn-tactile rounded-full bg-white/15 px-3 py-1 text-xs font-medium text-white hover:bg-white/25"
              >
                Лидеры
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Instant Mini-Quiz + Compact Era List */}
      <section className="mx-auto grid max-w-7xl gap-4 px-4 sm:px-6 lg:grid-cols-12">
        <div className="lg:col-span-8 [&>div]:h-full">
          <QuickQuizTeaser />
        </div>

        <aside className="card-surface rounded-2xl p-4 sm:p-5 lg:col-span-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-brass-dark)]">
              По эпохам
            </span>
            <Clock className="h-4 w-4 text-[var(--color-ink-muted)]" />
          </div>
          <ol className="mt-3 space-y-1">
            {ERA_ORDER.map((era, idx) => (
              <li key={era}>
                <Link
                  href={`/personalities?era=${encodeURIComponent(era)}`}
                  className="group flex items-center gap-2.5 rounded-xl px-2 py-1.5 hover:bg-[var(--color-parchment)]"
                >
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[var(--color-border-warm)] bg-white text-[10px] font-bold text-[var(--color-ink-muted)] group-hover:bg-[var(--color-brass)] group-hover:text-white">
                    {idx + 1}
                  </span>
                  <span className="flex-1 text-sm font-medium text-[var(--color-ink)]">{era}</span>
                  <span className="tabular-nums text-xs text-[var(--color-ink-muted)]">
                    {facets.byEra[era] ?? 0}
                  </span>
                </Link>
              </li>
            ))}
          </ol>
          <Link
            href="/explore"
            className="btn-tactile mt-3 flex items-center justify-center gap-1.5 rounded-full border border-[var(--color-border-warm)] bg-[var(--color-parchment)] py-2 text-xs font-semibold text-[var(--color-ink)] hover:border-[var(--color-brass)]"
          >
            <Compass className="h-3.5 w-3.5 text-[var(--color-brass-dark)]" />
            Все эпохи и сферы
          </Link>
        </aside>
      </section>

      {/* 5. Archival Portraits Preview (4 compact cards) */}
      {portraitHighlights.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h2 className="font-display text-2xl font-bold text-[var(--color-ink)]">
              Из архива портретов
            </h2>
            <Link
              href="/personalities"
              className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--color-brass-dark)] hover:underline"
            >
              Все {facets.total.toLocaleString("ru-RU")} досье <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3.5 lg:grid-cols-4">
            {portraitHighlights.map((p) => (
              <Link
                key={p.id}
                href={`/personalities/${p.id}`}
                prefetch={false}
                className="card-surface card-interactive group flex flex-col rounded-2xl p-2.5 sm:p-3"
              >
                <PersonVisual
                  fullName={p.fullName}
                  era={p.era}
                  primaryCategory={p.primaryCategory}
                  cardRarity={p.cardRarity}
                  visual={p.visual}
                  size="card"
                />
                <div className="mt-2.5 text-[11px] text-[var(--color-ink-muted)]">
                  {p.era} · {p.lifespan}
                </div>
                <div className="mt-0.5 line-clamp-1 font-display text-sm font-bold text-[var(--color-ink)] group-hover:text-[var(--color-brass-dark)] sm:text-base">
                  {p.fullName}
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
