export default function QuizNightScreenIndexPage() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center px-4 text-center">
      <h1 className="font-display text-3xl font-bold text-[var(--color-ink)]">Экран проектора</h1>
      <p className="mt-3 text-base leading-relaxed text-[var(--color-ink-muted)]">
        Откройте экран из пульта ведущего: там будет ссылка с кодом комнаты и QR для команд.
      </p>
      <a
        href="/quiz-night"
        className="mt-5 inline-flex min-h-12 items-center rounded-xl bg-[var(--color-brass)] px-5 text-base font-semibold text-white"
      >
        К странице Квиз-найт
      </a>
    </div>
  );
}
