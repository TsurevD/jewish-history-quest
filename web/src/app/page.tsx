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
      <section className="relative overflow-hidden border-b border-[var(--color-border-warm)] bg-gradient-to-br from-[#0E1A2B] via-[#13243B] to-[#1D3352] text-white">
        <div
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              "radial-gradient(circle at 15% 20%, #e0ab43 0, transparent 42%), radial-gradient(circle at 85% 75%, #c08a2b 0, transparent 38%)",
          }}
        />
        <div className="relative mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-12 lg:items-center lg:gap-10 lg:py-16">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-300/30 bg-amber-400/10 px-3.5 py-1 text-xs font-medium text-amber-200 backdrop-blur-xs">
              <ShieldCheck className="h-3.5 w-3.5 text-amber-300" />
              <span>Академическая база JCWC · Критерии достоверности K1–K5</span>
            </div>

            <h1 className="mt-4 font-display text-3xl font-bold leading-[1.15] tracking-tight sm:text-5xl">
              Живая история открытий в формате умных квестов
            </h1>
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-200/95 sm:text-lg">
              Исследуйте подтверждённые биографии от античной Александрии до XXI века,
              играйте в 6 интерактивных режимах, открывайте редкие карточки и проводите
              командные вечера Quiz Night.
            </p>

            {/* Primary & Secondary Action Hierarchy */}
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link
                href="/play"
                className="btn-tactile inline-flex items-center gap-2 rounded-full bg-[var(--color-brass)] px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-amber-950/30 hover:bg-[var(--color-brass-dark)]"
              >
                <Gamepad2 className="h-4 w-4" />
                Начать игру
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/personalities"
                className="btn-tactile inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-5 py-3 text-sm font-semibold text-white backdrop-blur-xs hover:bg-white/20"
              >
                <Users className="h-4 w-4" />
                Каталог ({facets.total})
              </Link>
              <Link
                href="/quiz-night"
                className="btn-tactile inline-flex items-center gap-2 rounded-full border border-amber-300/35 bg-amber-400/10 px-5 py-3 text-sm font-semibold text-amber-100 hover:bg-amber-400/20"
              >
                <Trophy className="h-4 w-4 text-amber-300" />
                Quiz Night
              </Link>
            </div>

            {/* Crisp Tabular Metrics Strip */}
            <div className="mt-8 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {[
                { val: facets.total, label: "проверенных досье" },
                { val: riddleCount, label: "авторских загадок" },
                { val: "20", label: "сюжетных квестов" },
                { val: "7", label: "раундов Quiz Night" },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-2xl border border-white/12 bg-white/[0.06] px-3.5 py-3 backdrop-blur-xs"
                >
                  <div className="tabular-nums font-display text-2xl font-bold text-amber-200">
                    {stat.val}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-300">{stat.label}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Person of the Day Floating Card */}
          {featured && (
            <div className="lg:col-span-5">
              <Link
                href={`/personalities/${featured.id}`}
                className="group block rounded-3xl border border-white/15 bg-white p-4 text-[var(--color-ink)] shadow-2xl transition-transform duration-200 hover:-translate-y-0.5 sm:p-5"
              >
                <div className="mb-2.5 flex items-center justify-between text-xs font-semibold uppercase tracking-wider">
                  <span className="inline-flex items-center gap-1.5 text-[var(--color-brass-dark)]">
                    <Sparkles className="h-3.5 w-3.5" />
                    Личность дня
                  </span>
                  <span className="rounded-full bg-[var(--color-parchment)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--color-ink-muted)]">
                    {featured.id}
                  </span>
                </div>

                <PersonVisual
                  fullName={featured.fullName}
                  era={featured.era}
                  primaryCategory={featured.primaryCategory}
                  cardRarity={featured.cardRarity}
                  visual={featured.visual}
                  size="card"
                />

                <div className="mt-3.5">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--color-ink-muted)]">
                    <span className="font-medium text-[var(--color-brass-dark)]">
                      {featured.era}
                    </span>
                    <span>·</span>
                    <span>{featured.lifespan}</span>
                  </div>
                  <h2 className="mt-1 font-display text-xl font-bold text-[var(--color-ink)] group-hover:text-[var(--color-brass-dark)]">
                    {featured.fullName}
                  </h2>
                  <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[var(--color-ink-muted)] sm:text-sm">
                    {featured.mainAchievement}
                  </p>
                  <div className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-brass-dark)]">
                    Читать полное досье и источники <ArrowUpRight className="h-4 w-4" />
                  </div>
                </div>
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* Zero-Friction Interactive Mini-Quiz + Quick Era Strip */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <QuickQuizTeaser />

        {/* 1-Tap Era Quick Pills */}
        <div className="mt-6 flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          <span className="shrink-0 text-xs font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
            Эпохи:
          </span>
          {ERA_ORDER.map((era) => (
            <Link
              key={era}
              href={`/personalities?era=${encodeURIComponent(era)}`}
              className="btn-tactile shrink-0 rounded-full border border-[var(--color-border-warm)] bg-white px-3.5 py-1.5 text-xs font-medium text-[var(--color-ink)] shadow-2xs hover:border-[var(--color-brass)] hover:bg-[var(--color-brass-soft)]"
            >
              {era}{" "}
              <span className="tabular-nums text-[var(--color-ink-muted)]">
                ({facets.byEra[era] ?? 0})
              </span>
            </Link>
          ))}
        </div>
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
