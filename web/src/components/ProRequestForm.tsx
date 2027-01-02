"use client";

import { useState } from "react";
import { gaEvent } from "@/lib/gtag";

export function ProRequestForm() {
  const [kind, setKind] = useState<"pro" | "quiz-night">("pro");
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [org, setOrg] = useState("");
  const [note, setNote] = useState("");
  const [website, setWebsite] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [error, setError] = useState("");

  const submit = async () => {
    setStatus("sending");
    setError("");
    try {
      const res = await fetch("/api/offer-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind,
          name,
          contact,
          organization: org,
          message: note,
          companyWebsite: website,
        }),
      });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        setStatus("error");
        setError(data?.error || "Не получилось отправить заявку.");
        return;
      }
      gaEvent("lead_submitted", { kind });
      setStatus("sent");
    } catch {
      setStatus("error");
      setError("Не получилось отправить заявку. Проверьте связь и попробуйте ещё раз.");
    }
  };

  if (status === "sent") {
    return (
      <section className="mt-8 rounded-2xl border border-[var(--color-border-warm)] bg-white p-6">
        <h2 className="font-display text-2xl font-bold text-[var(--color-ink)]">Заявка сохранена</h2>
        <p className="mt-2 text-base leading-relaxed text-[var(--color-ink-muted)]">
          Спасибо. Мы получили имя и контакт. Оплата не списывалась. Когда появится ответ, с вами свяжутся по указанной почте или телефону.
        </p>
      </section>
    );
  }

  return (
    <section className="mt-8 rounded-2xl border border-[var(--color-border-warm)] bg-white p-6">
      <h2 className="font-display text-2xl font-bold text-[var(--color-ink)]">Оставить заявку</h2>
      <p className="mt-2 text-base leading-relaxed text-[var(--color-ink-muted)]">
        Оплата ещё не подключена. Напишите имя и почту или телефон — заявка сохранится, и с вами смогут связаться.
        Карту указывать не нужно.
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
          autoComplete="name"
          className="mt-1 min-h-12 w-full rounded-xl border border-[var(--color-border-warm)] px-3 text-base"
        />
      </label>
      <label className="mt-3 block text-base font-medium">
        Почта или телефон
        <input
          value={contact}
          onChange={(e) => setContact(e.target.value)}
          autoComplete="email"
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
      <div className="hidden" aria-hidden="true">
        <label>
          Сайт компании
          <input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
        </label>
      </div>
      {error && <p className="mt-3 text-base text-rose-800">{error}</p>}
      <button
        type="button"
        onClick={submit}
        disabled={status === "sending"}
        className="btn-tactile mt-4 inline-flex min-h-12 items-center justify-center rounded-xl bg-[var(--color-brass)] px-5 text-base font-semibold text-white disabled:opacity-60"
      >
        {status === "sending" ? "Отправляем…" : "Отправить заявку"}
      </button>
    </section>
  );
}
