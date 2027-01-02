import type { Metadata } from "next";
import { ProRequestForm } from "@/components/ProRequestForm";
import { ProPageView } from "@/components/ProPageView";

export const metadata: Metadata = {
  title: "Pro и Квиз-найт — Jewish History Quiz",
  description: "Pro стоит 35 ₪ в месяц или 315 ₪ в год. Квиз-найт для школ, общин и компаний — цена по запросу. Оплата пока не подключена.",
};

export default function ProPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <ProPageView />
      <h1 className="font-display text-4xl font-bold text-[var(--color-ink)]">Pro и Квиз-найт</h1>
      <p className="mt-3 max-w-2xl text-lg leading-relaxed text-[var(--color-ink-muted)]">
        Играть можно бесплатно. Pro — отдельная подписка. Квиз-найт для школы, общины или компании — отдельное предложение.
        Оплата на сайте пока не подключена, данные карты мы не принимаем.
      </p>

      <div className="mt-8 grid gap-4 md:grid-cols-2">
        <section className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-6">
          <h2 className="font-display text-2xl font-bold">Pro</h2>
          <p className="mt-2 text-3xl font-bold text-[var(--color-ink)]">35 ₪ <span className="text-lg font-medium">в месяц</span></p>
          <p className="mt-1 text-base text-[var(--color-ink-muted)]">или 315 ₪ в год</p>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base leading-relaxed">
            <li>Больше спокойной игры без лишних ограничений, когда подписка заработает.</li>
            <li>Сохранение прогресса, баллов и ранга в кабинете.</li>
            <li>Сейчас можно оставить заявку. Списания не будет.</li>
          </ul>
        </section>
        <section className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-6">
          <h2 className="font-display text-2xl font-bold">Квиз-найт</h2>
          <p className="mt-2 text-3xl font-bold">Цена по запросу</p>
          <p className="mt-1 text-base text-[var(--color-ink-muted)]">Для школ, общин и компаний</p>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base leading-relaxed">
            <li>Общий экран с вопросами для зала.</li>
            <li>Команды отвечают со своих телефонов.</li>
            <li>Ведущий запускает раунды и видит счёт.</li>
          </ul>
        </section>
      </div>

      <ProRequestForm />
    </div>
  );
}
