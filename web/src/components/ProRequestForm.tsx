"use client";

import { useState } from "react";

export function ProRequestForm() {
  const [kind, setKind] = useState<"pro" | "quiz-night">("pro");
  const [name, setName] = useState("");
  const [org, setOrg] = useState("");
  const [note, setNote] = useState("");
  const [copied, setCopied] = useState(false);

  const text = [
    kind === "pro" ? "Заявка на Pro" : "Заявка на Квиз-найт",
    name ? `Имя: ${name}` : null,
    org ? `Организация: ${org}` : null,
    note ? `Комментарий: ${note}` : null,
    "Оплату на сайте пока не подключали.",
  ]
    .filter(Boolean)
    .join("\n");

  return (
    <section className="mt-8 rounded-2xl border border-[var(--color-border-warm)] bg-white p-6">
      <h2 className="font-display text-2xl font-bold text-[var(--color-ink)]">Оставить заявку</h2>
      <p className="mt-2 text-base leading-relaxed text-[var(--color-ink-muted)]">
        Оплата ещё не подключена, поэтому email и карту мы здесь не сохраняем.
        Заполните короткую заявку и скопируйте текст. Когда появится контакт для заявок, его добавят на эту страницу.
      </p>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          onClick={() => setKind("pro")}
          className={`min-h-12 rounded-xl px-4 text-base font-semibold ${kind === "pro" ? "bg-[var(--color-ink)] text-white" : "border border-[var(--color-border-warm)]"}`}
        >
          Хочу Pro
        </button>
        <button
          type="button"
          onClick={() => setKind("quiz-night")}
          className={`min-h-12 rounded-xl px-4 text-base font-semibold ${kind === "quiz-night" ? "bg-[var(--color-ink)] text-white" : "border border-[var(--color-border-warm)]"}`}
        >
          Хочу Квиз-найт
        </button>
      </div>
      <label className="mt-4 block text-base font-medium">
        Ваше имя
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="mt-1 min-h-12 w-full rounded-xl border border-[var(--color-border-warm)] px-3 text-base"
        />
      </label>
      <label className="mt-3 block text-base font-medium">
        Школа, община или компания
        <input
          value={org}
          onChange={(e) => setOrg(e.target.value)}
          className="mt-1 min-h-12 w-full rounded-xl border border-[var(--color-border-warm)] px-3 text-base"
        />
      </label>
      <label className="mt-3 block text-base font-medium">
        Комментарий
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={3}
          className="mt-1 w-full rounded-xl border border-[var(--color-border-warm)] px-3 py-2 text-base"
        />
      </label>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setCopied(true);
          } catch {
            setCopied(false);
          }
        }}
        className="btn-tactile mt-4 inline-flex min-h-12 items-center justify-center rounded-xl bg-[var(--color-brass)] px-5 text-base font-semibold text-white"
      >
        {copied ? "Текст заявки скопирован" : "Скопировать текст заявки"}
      </button>
      <pre className="mt-4 whitespace-pre-wrap rounded-xl bg-[var(--color-parchment)] p-4 text-sm text-[var(--color-ink)]">{text}</pre>
    </section>
  );
}
