import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Clock,
  Compass,
  Gamepad2,
  Map as MapIcon,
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

export const dynamic = "force-dynamic";

export default function HomePage() {
  const all = getAllPublishedPersons();
  const facets = getCatalogFacets(all);
  const riddleCount = getPublishedRiddleCount();
  const featured = getFeaturedPersonOfDay(all);

  const portraitHighlights = all.filter((p) => p.visual !== null).slice(0, 4);

  return (
    <div className="space-y-12 pb-8 sm:space-y-16">
      {/* Modern Editorial Hero */}
      <section className="relative overflow-hidden bg-[#0c1726] text-white">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              "radial-gradient(60% 70% at 12% 10%, rgba(224,171,67,0.22), transparent 60%), radial-gradient(50% 60% at 90% 90%, rgba(61,139,214,0.16), transparent 60%)",
          }}
        />
        <div className="pointer-events-none absolute inset-0 opacity-[0.35] [background-image:radial-gradient(rgba(255,255,255,0.07)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(to_bottom,#000_30%,transparent)]" />
        <div className="relative mx-auto grid max-w-7xl gap-12 px-4 pb-14 pt-10 sm:px-6 lg:grid-cols-12 lg:items-center lg:gap-14 lg:pb-20 lg:pt-16">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-300/25 bg-amber-400/10 px-3 py-1 text-[11px] font-medium text-amber-200 backdrop-blur-xs sm:text-xs">
              <ShieldCheck className="h-3.5 w-3.5 text-amber-300" />
              <span>Верифицировано по критериям K1–K5</span>
            </div>

            <h1 className="mt-5 font-display text-[2.1rem] font-bold leading-[1.08] sm:text-6xl">
              Живая история открытий{" "}
              <span className="bg-gradient-to-r from-amber-200 via-amber-300 to-[#e0ab43] bg-clip-text text-transparent">
                в формате квестов
              </span>
            </h1>
            <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-slate-300 sm:text-lg">
              Подтверждённые биографии от античной Александрии до XXI века — в 6 игровых
              режимах, коллекции карточек и командных вечерах Quiz Night.
            </p>

            {/* Clear primary → secondary → tertiary hierarchy */}
            <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
              <Link
                href="/play"
                className="btn-tactile inline-flex items-center gap-2 rounded-full bg-[var(--color-brass)] px-6 py-3.5 text-sm font-semibold text-white shadow-[0_10px_30px_-8px_rgba(192,138,43,0.7)] hover:bg-[#d29a35]"
              >
                <Gamepad2 className="h-4 w-4" />
                Начать игру
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/personalities"
                className="btn-tactile inline-flex items-center gap-2 rounded-full bg-white/10 px-5 py-3.5 text-sm font-semibold text-white ring-1 ring-white/20 backdrop-blur-xs hover:bg-white/15"
              >
                <Users className="h-4 w-4" />
                Каталог личностей
              </Link>
              <Link
                href="/quiz-night"
                className="group inline-flex items-center gap-1.5 text-sm font-semibold text-amber-200/90 hover:text-amber-100"
              >
                <Trophy className="h-4 w-4" />
                Quiz Night
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </Link>
            </div>

            {/* Airy inline metrics (no boxes) */}
            <dl className="mt-10 grid max-w-xl grid-cols-4 divide-x divide-white/10 border-t border-white/10 pt-6">
              {[
                { val: facets.total, label: "досье" },
                { val: riddleCount, label: "загадок" },
                { val: "20", label: "квестов" },
                { val: "6", label: "эпох" },
              ].map((stat, i) => (
                <div key={stat.label} className={i === 0 ? "pr-3" : "px-3 sm:px-4"}>
                  <dt className="sr-only">{stat.label}</dt>
                  <dd className="tabular-nums font-display text-2xl font-bold text-white sm:text-3xl">
                    {stat.val}
                  </dd>
                  <div className="mt-0.5 text-[11px] uppercase tracking-wider text-slate-400 sm:text-xs">
                    {stat.label}
                  </div>
                </div>
              ))}
            </dl>
          </div>

          {/* Person of the Day — stacked card */}
          {featured && (
            <div className="relative lg:col-span-5">
              <div className="pointer-events-none absolute inset-0 hidden translate-x-4 translate-y-3 rotate-[4deg] rounded-[28px] bg-white/10 ring-1 ring-white/15 sm:block" />
              <div className="pointer-events-none absolute inset-0 hidden -translate-x-2 translate-y-1.5 -rotate-[2deg] rounded-[28px] bg-[var(--color-brass)]/20 ring-1 ring-amber-300/20 sm:block" />
              <Link
                href={`/personalities/${featured.id}`}
                className="group relative block rounded-[28px] bg-white p-3 text-[var(--color-ink)] shadow-[0_30px_60px_-20px_rgba(0,0,0,0.6)] transition-transform duration-300 [transition-timing-function:var(--ease-out-strong)] hover:-translate-y-1 sm:p-3.5"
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
                  <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--color-brass-dark)] shadow-sm backdrop-blur-md">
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
                  <h2 className="mt-1 font-display text-2xl font-bold leading-tight text-[var(--color-ink)]">
                    {featured.fullName}
                  </h2>
                  <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-[var(--color-ink-muted)]">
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

      {/* Zero-Friction Interactive Mini-Quiz + Era navigator side panel */}
      <section className="mx-auto grid max-w-7xl gap-5 px-4 sm:px-6 lg:grid-cols-12">
        <div className="lg:col-span-8 [&>div]:h-full">
          <QuickQuizTeaser />
        </div>

        <aside className="card-surface rounded-3xl p-5 sm:p-6 lg:col-span-4">
          <div className="flex items-center justify-between">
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
            className="btn-tactile mt-4 flex items-center justify-center gap-2 rounded-full border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/60 py-2.5 text-xs font-semibold text-[var(--color-ink)] hover:border-[var(--color-brass)]"
          >
            <MapIcon className="h-3.5 w-3.5 text-[var(--color-brass-dark)]" />
            Открыть на карте мира
          </Link>
        </aside>
      </section>

      {/* Modern Bento Grid for Platform Modes & Sections */}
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
          {/* Featured Large Bento Card: Play Modes */}
          <Link
            href="/play"
            className="card-surface card-interactive group flex flex-col justify-between rounded-3xl p-6 md:col-span-7"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--color-ink)] text-amber-200">
                  <Gamepad2 className="h-5 w-5" />
                </span>
                <span className="rounded-full bg-[var(--color-brass-soft)] px-3 py-1 text-xs font-semibold text-[var(--color-brass-dark)]">
                  6 игровых режимов
                </span>
              </div>
              <h3 className="mt-4 font-display text-2xl font-bold text-[var(--color-ink)] group-hover:text-[var(--color-brass-dark)]">
                Игровая арена и 20 сюжетных квестов
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--color-ink-muted)]">
                Классическая викторина, Исторический детектив с 3 уликами, хронологическая
                «Машина времени», «Кто из них?», География открытий и документальные квесты.
              </p>
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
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
          </Link>

          {/* Featured Bento Card: Live Quiz Night */}
          <Link
            href="/quiz-night"
            className="group flex flex-col justify-between rounded-3xl border border-[#243B5E] bg-gradient-to-br from-[#132238] to-[#1D3557] p-6 text-white shadow-md transition-transform duration-200 hover:-translate-y-0.5 md:col-span-5"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-400/20 text-amber-200">
                  <Trophy className="h-5 w-5" />
                </span>
                <span className="rounded-full border border-amber-300/30 bg-amber-400/10 px-3 py-1 text-xs font-semibold text-amber-200">
                  Для компаний и клубов
                </span>
              </div>
              <h3 className="mt-4 font-display text-2xl font-bold text-white">
                Командный Quiz Night
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-200/90">
                Готовый 90-минутный сценарий из 7 раундов: пульт ведущего, экран проектора,
                подключение команд со смартфонов по коду и финальные ставки.
              </p>
            </div>
            <div className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-amber-200">
              Создать комнату или войти по коду <ArrowRight className="h-4 w-4" />
            </div>
          </Link>

          {/* Bottom Row: 3 Equal Bento Cards */}
          <Link
            href="/map"
            className="card-surface card-interactive group rounded-3xl p-5 md:col-span-4"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-brass-soft)] text-[var(--color-brass-dark)]">
              <MapIcon className="h-5 w-5" />
            </div>
            <h3 className="mt-3.5 font-display text-lg font-bold text-[var(--color-ink)] group-hover:text-[var(--color-brass-dark)]">
              Историческая карта мира
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-ink-muted)] sm:text-sm">
              Интерактивные точки рождения и 3 кураторских маршрута от античности до современности.
            </p>
          </Link>

          <Link
            href="/collection"
            className="card-surface card-interactive group rounded-3xl p-5 md:col-span-4"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-brass-soft)] text-[var(--color-brass-dark)]">
              <Sparkles className="h-5 w-5" />
            </div>
            <h3 className="mt-3.5 font-display text-lg font-bold text-[var(--color-ink)] group-hover:text-[var(--color-brass-dark)]">
              Альбом коллекционных карт
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-ink-muted)] sm:text-sm">
              4 уровня редкости вплоть до «Архивной редкости» — открываются за точные ответы в играх.
            </p>
          </Link>

          <Link
            href="/explore"
            className="card-surface card-interactive group rounded-3xl p-5 md:col-span-4"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-brass-soft)] text-[var(--color-brass-dark)]">
              <Compass className="h-5 w-5" />
            </div>
            <h3 className="mt-3.5 font-display text-lg font-bold text-[var(--color-ink)] group-hover:text-[var(--color-brass-dark)]">
              Навигатор по 8 дисциплинам
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-ink-muted)] sm:text-sm">
              Наука, медицина, философия, культура, кино и неожиданные исторические открытия.
            </p>
          </Link>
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
              <h2 className="mt-1 font-display text-2xl font-bold text-[var(--color-ink)]">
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
                  {p.era} · {p.lifespan}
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
