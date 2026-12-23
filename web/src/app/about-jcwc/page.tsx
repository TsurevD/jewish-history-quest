import type { Metadata } from "next";
import Link from "next/link";
import { BookOpenCheck, Database, Fingerprint, ScrollText, ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { getAllPublishedPersons, getPublishedRiddleCount } from "@/lib/persons-repo";
import { STATIC_DEMO } from "@/lib/runtime-mode";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "О реестре JCWC — Jewish History Quiz",
  description:
    "Что такое исследовательский реестр JCWC (Jewish Contribution to World Civilization): как отбираются личности, критерии K1–K5 и правила проверки источников.",
};

const CRITERIA: Array<{ code: string; text: string }> = [
  { code: "K1", text: "Рождение в еврейской семье, подтверждённое биографическими или архивными источниками." },
  { code: "K2", text: "Еврейское происхождение по матери или отцу, подтверждённое документами или авторитетными биографиями." },
  { code: "K3", text: "Принадлежность к еврейской общине, подтверждённая историческими документами." },
  {
    code: "K4",
    text: "Самоидентификация как еврея, подтверждённая собственными заявлениями, мемуарами или авторитетными биографическими источниками.",
  },
  {
    code: "K5",
    text: "Происхождение из еврейской семьи или общины у тех, кто впоследствии сменил религию, — с обязательным указанием факта смены веры.",
  },
];

export default async function AboutJcwcPage() {
  const persons = await getAllPublishedPersons();
  const personCount = persons.length;
  const riddleCount = await getPublishedRiddleCount();
  const ids = persons.map((person) => person.id).sort();
  const firstId = ids[0] ?? "JCWC-0001";
  const lastId = ids[ids.length - 1] ?? firstId;
  const fmt = (n: number) => n.toLocaleString("ru-RU");

  return (
    <>
      <PageHeader
        icon={Database}
        eyebrow="Исследовательский реестр"
        title="О реестре JCWC"
        description="JCWC — Jewish Contribution to World Civilization («Вклад евреев в мировую цивилизацию»). Это проверенная база данных о людях, на которой построены все игры сайта."
        stats={[
          { value: fmt(personCount), label: "личностей опубликовано" },
          { value: fmt(riddleCount), label: "загадок" },
          { value: 5, label: "критериев отбора" },
        ]}
      />

      <div className="mx-auto max-w-4xl space-y-10 px-4 py-10 sm:px-6">
        <section>
          <h2 className="flex items-center gap-2 font-display text-2xl font-bold text-[var(--color-ink)]">
            <ScrollText className="h-5 w-5 text-[var(--color-brass)]" /> Что это такое
          </h2>
          <div className="mt-4 space-y-3 leading-relaxed text-[var(--color-ink-muted)]">
            <p>
              Реестр JCWC — это исследовательская часть проекта: список исторических личностей с биографиями,
              датами, сферами деятельности, ключевыми достижениями и ссылками на источники. Каждой записи
              присвоен постоянный код от{" "}
              <code className="whitespace-nowrap font-mono text-[var(--color-ink)]">{firstId}</code> до{" "}
              <code className="whitespace-nowrap font-mono text-[var(--color-ink)]">{lastId}</code> — он указан на странице каждой
              личности в поле «Код реестра».
              {STATIC_DEMO
                ? " В этом статическом демо открыта выборка из 400 подтверждённых досье и 1 200 загадок."
                : ""}
            </p>
            <p>
              На основе каждой записи составлены по три загадки разной сложности. Игровые режимы — квизы,
              «Поле чудес», детектив и другие викторины — берут факты только из реестра и не добавляют к ним ничего от
              себя.
            </p>
          </div>
        </section>

        <section>
          <h2 className="flex items-center gap-2 font-display text-2xl font-bold text-[var(--color-ink)]">
            <Fingerprint className="h-5 w-5 text-[var(--color-brass)]" /> Кто попадает в реестр
          </h2>
          <p className="mt-4 leading-relaxed text-[var(--color-ink-muted)]">
            Личность включается, если выполнен хотя бы один из критериев и он подтверждён источником:
          </p>
          <ul className="mt-4 space-y-3">
            {CRITERIA.map((c) => (
              <li
                key={c.code}
                className="flex items-start gap-3 rounded-xl border border-[var(--color-border-warm)] bg-white/60 p-4"
              >
                <span className="shrink-0 rounded-md bg-[var(--color-brass)] px-2 py-0.5 font-mono text-sm font-semibold text-white">
                  {c.code}
                </span>
                <span className="text-sm leading-relaxed text-[var(--color-ink)]">{c.text}</span>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h2 className="flex items-center gap-2 font-display text-2xl font-bold text-[var(--color-ink)]">
            <ShieldCheck className="h-5 w-5 text-[var(--color-brass)]" /> Как проверяются данные
          </h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 leading-relaxed text-[var(--color-ink-muted)]">
            <li>
              Для каждой записи указаны отдельные источники о происхождении и о достижениях; спорные утверждения
              не включаются.
            </li>
            <li>
              На сайте показываются только записи со статусом «Подтверждено». Непроверенный контент никогда не
              публикуется автоматически.
            </li>
            <li>
              Изображения используются только с открытыми лицензиями (общественное достояние или Creative
              Commons); иллюстрации, созданные с помощью ИИ, помечены.
            </li>
            <li>Игровые механики отделены от исторических данных: очки, редкость карточек и т. п. не меняют факты.</li>
          </ul>
        </section>

        <section className="rounded-2xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)] p-6">
          <h2 className="flex items-center gap-2 font-display text-xl font-bold text-[var(--color-ink)]">
            <BookOpenCheck className="h-5 w-5 text-[var(--color-brass)]" /> Где посмотреть реестр
          </h2>
          <p className="mt-3 leading-relaxed text-[var(--color-ink-muted)]">
            Все опубликованные записи реестра доступны в каталоге «Исторические личности»: там можно искать по
            имени, эпохе и сфере деятельности и открыть досье с источниками.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              href="/personalities"
              className="inline-flex items-center rounded-full bg-[var(--color-brass)] px-5 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90"
            >
              Открыть каталог личностей
            </Link>
            <Link
              href="/play"
              className="inline-flex items-center rounded-full border border-[var(--color-border-warm)] px-5 py-2.5 text-sm font-semibold text-[var(--color-ink)] transition-colors hover:bg-white"
            >
              Играть
            </Link>
          </div>
        </section>
      </div>
    </>
  );
}
