import Link from "next/link";

export function Footer() {
  return (
    <footer className="mt-16 border-t border-[var(--color-border-warm)] bg-[var(--color-parchment-deep)]/60 pb-20 lg:pb-8">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-3">
        <div>
          <div className="font-display text-lg font-bold text-[var(--color-ink)]">
            Jewish History Quest
          </div>
          <p className="mt-2 text-sm leading-relaxed text-[var(--color-ink-muted)]">
            Образовательная игровая платформа на базе верифицированного исследовательского
            реестра JCWC. Все биографии подкреплены проверяемыми источниками, а игровые
            механики отделены от исторического ядра.
          </p>
        </div>

        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
            Разделы платформы
          </div>
          <ul className="mt-3 grid grid-cols-2 gap-y-2 text-sm">
            <li><Link href="/play" className="hover:text-[var(--color-brass-dark)]">Играть</Link></li>
            <li><Link href="/explore" className="hover:text-[var(--color-brass-dark)]">Исследовать</Link></li>
            <li><Link href="/personalities" className="hover:text-[var(--color-brass-dark)]">Личности</Link></li>
            <li><Link href="/map" className="hover:text-[var(--color-brass-dark)]">Карта</Link></li>
            <li><Link href="/collection" className="hover:text-[var(--color-brass-dark)]">Коллекция</Link></li>
            <li><Link href="/quiz-night" className="hover:text-[var(--color-brass-dark)]">Quiz Night</Link></li>
          </ul>
        </div>

        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
            Стандарты достоверности
          </div>
          <p className="mt-2 text-sm leading-relaxed text-[var(--color-ink-muted)]">
            Критерии подтверждения K1–K5 · Архивные лицензии (Public Domain / CC) ·
            Прозрачная маркировка AI-реконструкций · Ручная модерация перед публикацией.
          </p>
        </div>
      </div>
    </footer>
  );
}
