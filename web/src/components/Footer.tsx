import Link from "next/link";
import { BookOpen, ShieldCheck } from "lucide-react";

const LINK_GROUPS = [
  {
    title: "Играть",
    links: [
      { href: "/play", label: "Все игровые режимы" },
      { href: "/crossword", label: "Кроссворд 15×15" },
      { href: "/wheel", label: "Поле чудес" },
      { href: "/quiz-night", label: "Вечер квизов" },
      { href: "/photo-quiz", label: "Фото-конкурс" },
      { href: "/myths", label: "Правда или миф" },
    ],
  },
  {
    title: "Архив",
    links: [
      { href: "/personalities", label: "Исторические личности" },
      { href: "/explore", label: "Эпохи и дисциплины" },
      { href: "/map", label: "Карта мира" },
      { href: "/collection", label: "Коллекция карточек" },
      { href: "/klezmer", label: "Фонотека клезмеров" },
      { href: "/about-jcwc", label: "О реестре JCWC" },
    ],
  },
  {
    title: "Разделы",
    links: [
      { href: "/rubrics", label: "Все рубрики и головоломки" },
      { href: "/parasha", label: "Недельная глава" },
      { href: "/israel", label: "Израиль и народы" },
      { href: "/calendar", label: "Календарь и кухня" },
      { href: "/words", label: "Иврит и идиш" },
      { href: "/inventions", label: "Кино и изобретения" },
    ],
  },
];

export function Footer() {
  return (
    <footer className="mt-20 bg-[#0d1828] pb-[calc(5rem+env(safe-area-inset-bottom))] text-slate-300 lg:pb-0">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--color-brass)] text-white">
                <BookOpen className="h-4 w-4" />
              </span>
              <span className="font-display text-lg font-bold text-white">
                Jewish History Quest
              </span>
            </Link>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-400">
              Образовательная игровая платформа на базе верифицированного исследовательского{" "}
              <Link href="/about-jcwc" className="text-slate-300 underline underline-offset-2 hover:text-white">
                реестра JCWC
              </Link>
              . Каждая биография подкреплена проверяемыми источниками, а игровые
              механики строго отделены от исторического ядра.
            </p>
            <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-slate-300">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              Критерии K1–K5 · Лицензии PD / CC · Маркировка AI
            </div>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:col-span-7">
            {LINK_GROUPS.map((group) => (
              <div key={group.title}>
                <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--color-brass)]">
                  {group.title}
                </div>
                <ul className="mt-3 space-y-0.5 text-sm lg:mt-4 lg:space-y-1">
                  {group.links.map((l) => (
                    <li key={l.href}>
                      <Link
                        href={l.href}
                        className="inline-block py-1.5 text-slate-400 transition-colors hover:text-white lg:py-0.5"
                      >
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-2 border-t border-white/10 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <span>
            © {new Date().getFullYear()} Jewish History Quest ·{" "}
            <Link href="/about-jcwc" className="underline-offset-2 transition-colors hover:text-white hover:underline">
              Исследовательский реестр JCWC
            </Link>
          </span>
          <span>Непроверенный контент никогда не публикуется автоматически</span>
        </div>
      </div>
    </footer>
  );
}
