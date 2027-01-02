"use client";

export interface QuizNightStatsView {
  answeredCount: number;
  teamCount: number;
  questionPercentCorrect: number | null;
  fastest: { name: string; seconds: number | null; submittedAt: string } | null;
  leader: { teamId: string; name: string; score: number; leadBy: number } | null;
  standings: Array<{
    place: number;
    teamId: string;
    name: string;
    score: number;
    gapToLeader: number;
  }>;
  rounds: Array<{
    roundNumber: number;
    title: string;
    questionsCount: number;
    teams: Array<{
      teamId: string;
      name: string;
      points: number;
      answered: number;
      correct: number;
      graded: number;
    }>;
    winners: string[];
    winnerPoints: number;
    percentCorrect: number | null;
    answered: number;
  }>;
  currentRound: {
    roundNumber: number;
    title: string;
    winners: string[];
    winnerPoints: number;
    percentCorrect: number | null;
  } | null;
  correctTeams?: string[];
}

export function QuizNightStandings({
  stats,
  tone = "light",
  showRounds = false,
}: {
  stats: QuizNightStatsView;
  tone?: "light" | "dark";
  showRounds?: boolean;
}) {
  const dark = tone === "dark";
  const muted = dark ? "text-slate-300" : "text-[var(--color-ink-muted)]";
  const title = dark ? "text-amber-200" : "text-[var(--color-ink)]";

  return (
    <div className="space-y-4">
      {stats.leader && (
        <div
          className={`rounded-2xl px-4 py-3 ${
            dark ? "border border-amber-300/40 bg-amber-400/15" : "border border-amber-200 bg-amber-50"
          }`}
        >
          <div className={`text-xs font-semibold uppercase tracking-wider ${dark ? "text-amber-200" : "text-amber-900"}`}>
            Сейчас лидирует
          </div>
          <div className={`mt-1 font-display text-xl font-bold ${title}`}>
            {stats.leader.name} · {stats.leader.score} б.
          </div>
          <p className={`mt-1 text-sm ${muted}`}>
            {stats.leader.leadBy > 0
              ? `Отрыв от второго места: ${stats.leader.leadBy} б.`
              : "Пока равный счёт с ближайшей командой."}
          </p>
        </div>
      )}

      <div className="space-y-2">
        {stats.standings.map((row) => (
          <div
            key={row.teamId}
            className={`flex items-center justify-between rounded-2xl px-4 py-3 ${
              row.place === 1
                ? dark
                  ? "border border-amber-300/50 bg-amber-400/20"
                  : "border border-amber-200 bg-amber-50"
                : dark
                  ? "bg-white/10"
                  : "border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/40"
            }`}
          >
            <div className="flex items-center gap-3">
              <span className={`font-mono text-sm font-bold ${dark ? "text-amber-300" : "text-[var(--color-brass-dark)]"}`}>
                #{row.place}
              </span>
              <span className={`text-base font-semibold ${dark ? "text-white" : "text-[var(--color-ink)]"}`}>
                {row.name}
              </span>
            </div>
            <div className="text-right">
              <div className={`font-display text-2xl font-bold ${dark ? "text-white" : "text-[var(--color-ink)]"}`}>
                {row.score}
              </div>
              {row.gapToLeader > 0 && (
                <div className={`text-[11px] ${muted}`}>−{row.gapToLeader} от лидера</div>
              )}
            </div>
          </div>
        ))}
      </div>

      {(stats.questionPercentCorrect !== null || stats.fastest) && (
        <div className={`grid gap-2 text-sm ${muted} sm:grid-cols-2`}>
          {stats.questionPercentCorrect !== null && (
            <div>Верных ответов на вопрос: {stats.questionPercentCorrect}%</div>
          )}
          {stats.fastest && (
            <div>
              Быстрее всех: {stats.fastest.name}
              {stats.fastest.seconds !== null ? ` · ${stats.fastest.seconds} с` : ""}
            </div>
          )}
        </div>
      )}

      {showRounds && stats.rounds.some((r) => r.answered > 0) && (
        <div className="space-y-3">
          <div className={`text-sm font-semibold ${title}`}>Итоги по раундам</div>
          {stats.rounds
            .filter((round) => round.answered > 0)
            .map((round) => (
              <div
                key={round.roundNumber}
                className={`rounded-2xl p-3 ${dark ? "bg-white/10" : "border border-[var(--color-border-warm)] bg-white"}`}
              >
                <div className={`text-sm font-bold ${title}`}>
                  Раунд {round.roundNumber}. {round.title}
                </div>
                <div className={`mt-1 text-xs ${muted}`}>
                  {round.winners.length
                    ? `Победитель раунда: ${round.winners.join(", ")} (${round.winnerPoints} б.)`
                    : "Победитель раунда ещё не определён"}
                  {round.percentCorrect !== null ? ` · верных ${round.percentCorrect}%` : ""}
                </div>
                <div className="mt-2 space-y-1">
                  {round.teams
                    .filter((t) => t.answered > 0 || t.points !== 0)
                    .map((team) => (
                      <div key={team.teamId} className={`flex justify-between text-sm ${dark ? "text-white" : "text-[var(--color-ink)]"}`}>
                        <span>{team.name}</span>
                        <span>
                          {team.points} б. · {team.correct}/{team.graded || team.answered}
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            ))}
        </div>
      )}
    </div>
  );
}
