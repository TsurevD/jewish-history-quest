import Link from "next/link";
import {
  ArrowRight,
  Compass,
  Gamepad2,
  Map as MapIcon,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
} from "lucide-react";
import {
  getAllPublishedPersons,
  getCatalogFacets,
  getFeaturedPersonOfDay,
  getPublishedRiddleCount,
} from "@/lib/persons-repo";
import { PersonVisual } from "@/components/PersonVisual";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const all = getAllPublishedPersons();
  const facets = getCatalogFacets(all);
  const riddleCount = getPublishedRiddleCount();
  const featured = getFeaturedPersonOfDay(all);

  const portraitHighlights = all.filter((p) => p.visual !== null).slice(0, 4);

  return (
    <div>
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-[var(--color-border-warm)] bg-gradient-to-b from-[#132238] via-[#182B47] to-[#1F3554] text-white">
        <div
          className="pointer-events-none absolute inset-0 opacity-15"
          style={{
            backgroundImage:
              "radial-gradient(circle at 20% 25%, #d4a64a 0, transparent 45%), radial-gradient(circle at 80% 70%, #b8862d 0, transparent 40%)",
          }}
        />
        <div className="relative mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:items-center lg:py-16">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-300/30 bg-amber-400/10 px-3 py-1 text-xs font-medium text-amber-200">
              <ShieldCheck className="h-3.5 w-3.5" />
              Верифицировано по академическим критериям K1–K5
            </div>

            <h1 className="mt-4 font-display text-3xl font-bold leading-tight tracking-tight sm:text-5xl">
              Исторические квесты о вкладе, изменившем мир
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-200 sm:text-lg">
              От древней Александрии до XXI века: исследуйте документально
              подтверждённые биографии, решайте загадки в 6 игровых режимах,
              собирайте коллекцию карточек и проводите живые командные Quiz Night.
            </p>

            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                href="/play"
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--color-brass)] px-5 py-3 text-sm font-semibold text-white shadow-md transition hover:bg-[var(--color-brass-dark)]"
              >
                <Gamepad2 className="h-4 w-4" />
                Начать игру
              </Link>
              <Link
                href="/personalities"
                className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-3 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/20"
              >
                <Users className="h-4 w-4" />
                Каталог личностей ({facets.total})
              </Link>
              <Link
                href="/quiz-night"
                className="inline-flex items-center gap-2 rounded-xl border border-amber-300/40 bg-amber-500/15 px-5 py-3 text-sm font-semibold text-amber-100 transition hover:bg-amber-500/25"
              >
                <Trophy className="h-4 w-4" />
                Quiz Night
              </Link>
            </div>

            {/* Live Metrics Bar */}
            <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-white/15 bg-white/5 p-3">
                <div className="font-display text-2xl font-bold text-amber-200">
                  {facets.total}
                </div>
                <div className="text-xs text-slate-300">подтверждённых личностей</div>
              </div>
              <div className="rounded-xl border border-white/15 bg-white/5 p-3">
                <div className="font-display text-2xl font-bold text-amber-200">
                  {riddleCount}
                </div>
                <div className="text-xs text-slate-300">авторских загадок</div>
              </div>
              <div className="rounded-xl border border-white/15 bg-white/5 p-3">
                <div className="font-display text-2xl font-bold text-amber-200">6</div>
                <div className="text-xs text-slate-300">исторических эпох</div>
              </div>
              <div className="rounded-xl border border-white/15 bg-white/5 p-3">
                <div className="font-display text-2xl font-bold text-amber-200">7</div>
                <div className="text-xs text-slate-300">раундов Quiz Night</div>
              </div>
            </div>
          </div>

          {/* Person of the Day Spotlight */}
          {featured && (
            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-white/15 bg-white p-4 text-[var(--color-ink)] shadow-xl">
                <div className="mb-2 flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[var(--color-brass-dark)]">
                  <span>Личность дня</span>
                  <span className="font-mono text-[var(--color-ink-muted)]">{featured.id}</span>
                </div>
                <PersonVisual
                  fullName={featured.fullName}
                  era={featured.era}
                  primaryCategory={featured.primaryCategory}
                  cardRarity={featured.cardRarity}
                  visual={featured.visual}
                  size="card"
                />
                <div className="mt-3">
                  <div className="text-xs text-[var(--color-ink-muted)]">
                    {featured.era} · {featured.lifespan}
                  </div>
                  <h2 className="mt-0.5 font-display text-xl font-bold text-[var(--color-ink)]">
                    {featured.fullName}
                  </h2>
                  <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-[var(--color-ink-muted)]">
                    {featured.mainAchievement}
                  </p>
                  <Link
                    href={`/personalities/${featured.id}`}
                    className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--color-brass-dark)] hover:underline"
                  >
                    Открыть полное досье <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Platform Pillars */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <h2 className="font-display text-2xl font-bold text-[var(--color-ink)] sm:text-3xl">
          Экосистема платформы
        </h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {
              href: "/play",
              icon: Gamepad2,
              title: "Игровые режимы и квесты",
              desc: "Классическая викторина, Исторический детектив с 3 подсказками, Хронология, «Кто из них?» и 20 сюжетных квестов.",
            },
            {
              href: "/explore",
              icon: Compass,
              title: "Исследовать по эпохам",
              desc: "Навигация по 6 эпохам и 8 дисциплинам — от античной алхимии и средневековых карт до современной науки.",
            },
            {
              href: "/map",
              icon: MapIcon,
              title: "Историческая карта мира",
              desc: "География открытий на карте мира: прослеживайте маршруты диаспоры и центры знаний разных столетий.",
            },
            {
              href: "/collection",
              icon: Sparkles,
              title: "Коллекционные карточки",
              desc: "Открывайте карточки 4 уровней редкости — от Классической до Архивной редкости — решая квесты.",
            },
            {
              href: "/quiz-night",
              icon: Trophy,
              title: "Quiz Night для компаний",
              desc: "Готовый 90-минутный командный квиз: пульт ведущего, экран проектора, вход команд с телефона и финальные ставки.",
            },
            {
              href: "/personalities",
              icon: ShieldCheck,
              title: "Академический реестр JCWC",
              desc: "Строго проверенные источники по происхождению и достижениям. Никаких непроверенных фактов в публикации.",
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.href}
                href={card.href}
                className="group rounded-2xl border border-[var(--color-border-warm)] bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-[var(--color-brass)] hover:shadow-md"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-brass-soft)] text-[var(--color-brass-dark)]">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 font-display text-lg font-bold text-[var(--color-ink)] group-hover:text-[var(--color-brass-dark)]">
                  {card.title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-ink-muted)]">
                  {card.desc}
                </p>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Archival Portraits Showcase */}
      {portraitHighlights.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pb-8 sm:px-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-2xl font-bold text-[var(--color-ink)]">
                Архивная галерея
              </h2>
              <p className="mt-1 text-sm text-[var(--color-ink-muted)]">
                Подлинные архивные портреты с указанием лицензии и музейного источника
              </p>
            </div>
            <Link
              href="/personalities"
              className="text-sm font-semibold text-[var(--color-brass-dark)] hover:underline"
            >
              Весь каталог →
            </Link>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {portraitHighlights.map((p) => (
              <Link
                key={p.id}
                href={`/personalities/${p.id}`}
                className="group rounded-2xl border border-[var(--color-border-warm)] bg-white p-3.5 shadow-sm transition hover:border-[var(--color-brass)]"
              >
                <PersonVisual
                  fullName={p.fullName}
                  era={p.era}
                  primaryCategory={p.primaryCategory}
                  cardRarity={p.cardRarity}
                  visual={p.visual}
                  size="card"
                />
                <div className="mt-2.5 text-xs text-[var(--color-ink-muted)]">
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
