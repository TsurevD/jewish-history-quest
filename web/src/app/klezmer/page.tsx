import type { Metadata } from "next";
import Link from "next/link";
import { Headphones, Music } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { KlezmerPlayer } from "@/components/KlezmerPlayer";
import { KLEZMER_TRACKS, KLEZMER_HISTORY_SECTIONS } from "@/lib/klezmer-data";

export const metadata: Metadata = {
  title: "Клезмерская музыка: песни и история — Jewish History Quest",
  description:
    "Архивная клезмерская музыка и история жанра: от восточноевропейских штетлов до американского возрождения. 16 исторических записей и режим музыкального раунда.",
};

export default function KlezmerPage() {
  return (
    <>
      <PageHeader
        icon={Music}
        eyebrow="Музыкальное наследие"
        title="Песни клезмеров и их история"
        description="Архивная фонотека знаменитых клезмерских мелодий с историями их создания и встроенным режимом для проведения музыкальных раундов."
        stats={[
          { value: KLEZMER_TRACKS.length, label: "архивных записей" },
          { value: "1920–1960-е", label: "эпоха записей" },
          { value: "PD", label: "общественное достояние" },
        ]}
        actions={
          <Link
            href="/klezmer/quiz"
            className="btn-tactile inline-flex items-center gap-2 rounded-xl bg-[var(--color-ink)] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[var(--color-brass-dark)]"
          >
            <Headphones className="h-4 w-4" />
            Квизы по клезмеру (12 раундов)
          </Link>
        }
      />

      <div className="mx-auto max-w-4xl space-y-10 px-4 py-10 sm:px-6">
        <KlezmerPlayer tracks={KLEZMER_TRACKS} />

        {KLEZMER_HISTORY_SECTIONS.map((section) => (
          <section
            key={section.title}
            className="rounded-2xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)] p-6 sm:p-8"
          >
            <h2 className="flex items-center gap-2 font-display text-2xl font-bold text-[var(--color-ink)]">
              {section.title}
            </h2>
            <div className="mt-4 space-y-3 leading-relaxed text-[var(--color-ink-muted)]">
              <p>{section.content}</p>
            </div>
          </section>
        ))}
      </div>
    </>
  );
}