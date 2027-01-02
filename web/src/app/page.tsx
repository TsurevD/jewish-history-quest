import Link from "next/link";
import { HomeStarterQuiz } from "@/components/HomeStarterQuiz";
import { HOME_ARCHIVE_PHOTOS, HOME_STATS } from "@/lib/home-content";
import { getCurrentWeeklyParasha } from "@/lib/rubrics/parasha";

export const revalidate = 3600;

export default function HomePage() {
  const weeklyParasha = getCurrentWeeklyParasha();

  return (
    <div className="bg-[var(--color-parchment)] pb-10">
      <section className="mx-auto grid max-w-7xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-2 lg:items-start lg:gap-12 lg:py-12">
        <div className="order-1 lg:col-start-1">
          <h1 className="font-display text-[2rem] font-bold leading-[1.15] text-[var(--color-ink)] sm:text-5xl">
            Проверьте, как хорошо вы знаете еврейскую историю, культуру и Израиль
          </h1>
          <p className="mt-4 max-w-xl text-lg leading-relaxed text-[var(--color-ink-muted)]">
            Короткий квиз: вопрос и четыре ответа. Можно сыграть прямо сейчас, без регистрации.
          </p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
            <a
              href="#starter-quiz"
              className="btn-tactile inline-flex min-h-12 items-center justify-center rounded-xl bg-[var(--color-brass)] px-6 text-base font-semibold text-white"
            >
              Сыграть 3 вопроса
            </a>
            <Link
              href="/quiz-night"
              className="inline-flex min-h-12 items-center text-base font-semibold text-[var(--color-brass-dark)] underline underline-offset-4"
            >
              Квиз-найт для школы, общины или компании
            </Link>
          </div>
        </div>

        <div className="order-2 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <HomeStarterQuiz />
        </div>

        <div className="order-3 lg:col-start-1">
          <dl className="grid grid-cols-3 gap-3 border-t border-[var(--color-border-warm)] pt-5">
            <div>
              <dd className="font-display text-2xl font-bold text-[var(--color-ink)]">
                {HOME_STATS.biographies.toLocaleString("ru-RU")}
              </dd>
              <dt className="text-sm text-[var(--color-ink-muted)]">биографий</dt>
            </div>
            <div>
              <dd className="font-display text-2xl font-bold text-[var(--color-ink)]">
                {HOME_STATS.questions.toLocaleString("ru-RU")}
              </dd>
              <dt className="text-sm text-[var(--color-ink-muted)]">вопросов</dt>
            </div>
            <div>
              <dd className="font-display text-2xl font-bold text-[var(--color-ink)]">
                {HOME_STATS.archivePhotos}
              </dd>
              <dt className="text-sm text-[var(--color-ink-muted)]">архивных фото</dt>
            </div>
          </dl>
          <p className="mt-4 text-sm leading-relaxed text-[var(--color-ink-muted)]">
            Авторский проект Дана Цурева, Израиль. На сайте подлинные снимки из открытых архивов.
            Начать можно бесплатно.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <h2 className="font-display text-3xl font-bold text-[var(--color-ink)]">Как это работает</h2>
        <ol className="mt-5 grid gap-4 md:grid-cols-3">
          {[
            {
              n: "1",
              title: "Выберите игру",
              text: "На главной уже есть 3 вопроса. Или откройте «Играть» и выберите классический квиз, фото-квиз или испытание дня.",
            },
            {
              n: "2",
              title: "Ответьте на вопросы",
              text: "Нажмите один вариант. Мы сразу скажем, верно ли это, и коротко объясним.",
            },
            {
              n: "3",
              title: "Получите баллы и ранг",
              text: "За верные ответы копятся баллы. Ранг — это звание, которое растёт вместе с баллами. Регистрация нужна только чтобы сохранить прогресс.",
            },
          ].map((step) => (
            <li key={step.n} className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-5">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--color-brass)] text-lg font-bold text-white">
                {step.n}
              </div>
              <h3 className="mt-3 font-display text-xl font-bold text-[var(--color-ink)]">{step.title}</h3>
              <p className="mt-2 text-base leading-relaxed text-[var(--color-ink-muted)]">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto mt-10 max-w-7xl px-4 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="font-display text-3xl font-bold text-[var(--color-ink)]">Подлинные архивные фото</h2>
          <Link href="/photo-quiz" className="text-base font-semibold text-[var(--color-brass-dark)] underline underline-offset-4">
            Открыть фото-квиз
          </Link>
        </div>
        <p className="mt-2 max-w-2xl text-base text-[var(--color-ink-muted)]">
          Это настоящие снимки из открытых архивов, не компьютерные реконструкции.
        </p>
        <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {HOME_ARCHIVE_PHOTOS.map((photo) => (
            <figure key={photo.src} className="overflow-hidden rounded-2xl border border-[var(--color-border-warm)] bg-white">
              <img
                src={photo.src}
                alt={photo.alt}
                width={photo.width}
                height={photo.height}
                className="aspect-[4/3] w-full object-contain object-top bg-[var(--color-parchment)]"
              />
              <figcaption className="px-3 py-2 text-sm text-[var(--color-ink)]">{photo.caption}</figcaption>
            </figure>
          ))}
        </div>
      </section>

      <section className="mx-auto mt-10 max-w-7xl px-4 sm:px-6">
        <h2 className="font-display text-3xl font-bold text-[var(--color-ink)]">Куда зайти дальше</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { href: "/play", title: "Играть", text: "Классический квиз, фото и другие игры." },
            { href: "/photo-quiz", title: "Фото-квиз", text: `${HOME_STATS.archivePhotos} подлинных фотографий.` },
            { href: "/personalities", title: "Личности", text: "Короткие биографии с источниками." },
            { href: "/parasha", title: `Глава недели: ${weeklyParasha.nameRu}`, text: "Квиз по текущей главе Торы." },
            { href: "/help", title: "Помощь", text: "Как играть, нужна ли регистрация и что даёт Pro." },
            { href: "/pro", title: "Pro и Квиз-найт", text: "35 ₪ в месяц. Для школ и компаний — цена по запросу." },
          ].map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-5 hover:border-[var(--color-brass)]"
            >
              <h3 className="font-display text-xl font-bold text-[var(--color-ink)]">{item.title}</h3>
              <p className="mt-1 text-base text-[var(--color-ink-muted)]">{item.text}</p>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
