import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Помощь — Jewish History Quiz",
  description: "Как играть в Jewish History Quiz, нужна ли регистрация, что даёт Pro и как устроен Квиз-найт.",
};

const FAQ = [
  {
    q: "Что это за сайт?",
    a: "Это квиз про еврейскую историю, культуру, традиции и Израиль. Вы читаете вопрос и выбираете ответ.",
  },
  {
    q: "Как начать играть?",
    a: "На главной странице нажмите «Сыграть 3 вопроса». Регистрация не нужна. Потом можно открыть раздел «Играть».",
  },
  {
    q: "Нужно ли регистрироваться?",
    a: "Нет. Играть можно сразу. Вход нужен, только если хотите сохранить баллы, карточки и ранг на другом устройстве.",
  },
  {
    q: "Что такое баллы и ранг?",
    a: "Баллы начисляются за верные ответы. Ранг — это звание игрока. Чем больше баллов, тем выше ранг. Иногда баллы называют XP — это то же самое.",
  },
  {
    q: "Что такое Поле чудес?",
    a: "Это игра, где нужно угадать слово по буквам. Вы крутите барабан и называете буквы, пока слово не откроется.",
  },
  {
    q: "Что такое Квиз-найт?",
    a: "Это командный вечер. Ведущий показывает вопросы на общем экране, а команды отвечают со своих телефонов. Подходит школе, общине или компании.",
  },
  {
    q: "Что даёт Pro?",
    a: "Pro стоит 35 ₪ в месяц или 315 ₪ в год. Оплата пока не подключена, поэтому купить подписку сейчас нельзя. Бесплатно можно играть и без Pro.",
  },
  {
    q: "Как провести Квиз-найт для школы или общины?",
    a: "Это отдельная услуга, цена по запросу. На странице Pro можно оставить заявку: имя и почту или телефон. Оплату сайт пока не принимает.",
  },
];

export default function HelpPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <h1 className="font-display text-4xl font-bold text-[var(--color-ink)]">Помощь</h1>
      <p className="mt-3 text-lg leading-relaxed text-[var(--color-ink-muted)]">
        Короткие ответы простыми словами. Если останется вопрос, начните с трёх пробных вопросов на главной.
      </p>
      <div className="mt-8 space-y-4">
        {FAQ.map((item) => (
          <section key={item.q} className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-5">
            <h2 className="font-display text-xl font-bold text-[var(--color-ink)]">{item.q}</h2>
            <p className="mt-2 text-base leading-relaxed text-[var(--color-ink)]">{item.a}</p>
          </section>
        ))}
      </div>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <Link href="/#starter-quiz" className="btn-tactile inline-flex min-h-12 items-center justify-center rounded-xl bg-[var(--color-brass)] px-5 text-base font-semibold text-white">
          Сыграть 3 вопроса
        </Link>
        <Link href="/pro" className="btn-tactile inline-flex min-h-12 items-center justify-center rounded-xl border border-[var(--color-border-warm)] bg-white px-5 text-base font-semibold">
          Pro и Квиз-найт
        </Link>
      </div>
    </div>
  );
}
