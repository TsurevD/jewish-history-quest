import Link from "next/link";
import { BookOpen } from "lucide-react";

const LINK_GROUPS = [
  {
    title: "Играть",
    links: [
      { href: "/play", label: "Играть" },
      { href: "/crossword", label: "Кроссворд" },
      { href: "/wheel", label: "Поле чудес — слово по буквам" },
      { href: "/quiz-night", label: "Квиз-найт — командный вечер" },
      { href: "/photo-quiz", label: "Фото-квиз" },
      { href: "/help", label: "Помощь" },
      { href: "/pro", label: "Pro и Квиз-найт" },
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
      { href: "/about-jcwc", label: "Откуда биографии" },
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
    <footer className="mt-20 bg-[#132030] pb-[calc(5rem+env(safe-area-inset-bottom))] text-[#E8EEF5] lg:pb-0">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--color-brass)] text-white">
                <BookOpen className="h-4 w-4" />
              </span>
              <span className="font-display text-lg font-bold text-white">
                Jewish History Quiz
              </span>
            </Link>
            <p className="mt-4 max-w-md text-base leading-relaxed text-[#D5DEE8]">
              Квиз про еврейскую историю, культуру и Израиль. Биографии опираются на проверяемые источники.
              Подробнее — на странице{" "}
              <Link href="/about-jcwc" className="text-white underline underline-offset-2">
                откуда взяты биографии
              </Link>
              .
            </p>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:col-span-7">
            {LINK_GROUPS.map((group) => (
              <div key={group.title}>
                <div className="text-sm font-semibold uppercase tracking-[0.16em] text-[#E8EEF5]">
                  {group.title}
                </div>
                <ul className="mt-3 space-y-0.5 text-sm lg:mt-4 lg:space-y-1">
                  {group.links.map((l) => (
                    <li key={l.href}>
                      <Link
                        href={l.href}
                        className="inline-block min-h-11 py-2 text-base text-[#D5DEE8] transition-colors hover:text-white lg:min-h-0 lg:py-1"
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

        <div className="mt-12 flex flex-col gap-2 border-t border-white/15 pt-6 text-sm text-[#D5DEE8] sm:flex-row sm:items-center sm:justify-between">
          <span>
            © {new Date().getFullYear()} Jewish History Quiz · Авторский проект Дана Цурева
          </span>
          <Link href="/help" className="underline underline-offset-2 hover:text-white">
            Помощь: как играть
          </Link>
        </div>
      </div>
    </footer>
  );
}
