"use client";

import { useCallback, useEffect, useState } from "react";

const LS_KEY = "jhq_answered_ids_v1";

export interface RubricProgressState {
  loaded: boolean;
  isAuthenticated: boolean;
  displayName: string | null;
  answeredIds: Set<string>;
  totalCorrect: number;
  totalAnswered: number;
  rank: number | null;
  totalPlayers: number;
}

function readLocalIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function writeLocalIds(ids: Set<string>) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LS_KEY, JSON.stringify(Array.from(ids)));
  } catch {
    // ignore quota errors
  }
}

export function useRubricProgress() {
  const [state, setState] = useState<RubricProgressState>(() => ({
    loaded: false,
    isAuthenticated: false,
    displayName: null,
    answeredIds: new Set<string>(),
    totalCorrect: 0,
    totalAnswered: 0,
    rank: null,
    totalPlayers: 0,
  }));

  useEffect(() => {
    const localIds = readLocalIds();
    if (localIds.length > 0) {
      setState((prev) => ({
        ...prev,
        answeredIds: new Set([...prev.answeredIds, ...localIds]),
      }));
    }

    let cancelled = false;
    fetch("/api/rubrics/progress", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        const merged = new Set<string>([...localIds, ...(data.answeredIds ?? [])]);
        writeLocalIds(merged);
        setState({
          loaded: true,
          isAuthenticated: Boolean(data.isAuthenticated),
          displayName: data.displayName ?? null,
          answeredIds: merged,
          totalCorrect: Number(data.totalCorrect ?? 0),
          totalAnswered: Number(data.totalAnswered ?? merged.size),
          rank: typeof data.rank === "number" ? data.rank : null,
          totalPlayers: Number(data.totalPlayers ?? 0),
        });
      })
      .catch(() => {
        if (!cancelled) {
          setState((prev) => ({ ...prev, loaded: true }));
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const recordAnswer = useCallback(
    (
      rubricSlug: string,
      questionId: string,
      isCorrectOptimistic: boolean,
      submission?: { selectedIndex?: number; selectedBoolean?: boolean }
    ) => {
      setState((prev) => {
        const already = prev.answeredIds.has(questionId);
        const nextSet = new Set(prev.answeredIds);
        nextSet.add(questionId);
        writeLocalIds(nextSet);
        return {
          ...prev,
          answeredIds: nextSet,
          totalAnswered: already ? prev.totalAnswered : prev.totalAnswered + 1,
          totalCorrect:
            !already && isCorrectOptimistic ? prev.totalCorrect + 1 : prev.totalCorrect,
        };
      });

      if (
        submission?.selectedIndex === undefined &&
        submission?.selectedBoolean === undefined
      ) {
        return;
      }

      fetch("/api/rubrics/answer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rubricSlug,
          questionId,
          ...(submission.selectedIndex !== undefined
            ? { selectedIndex: submission.selectedIndex }
            : {}),
          ...(submission.selectedBoolean !== undefined
            ? { selectedBoolean: submission.selectedBoolean }
            : {}),
        }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!data) return;
          setState((prev) => ({
            ...prev,
            isAuthenticated: Boolean(data.isAuthenticated),
            totalCorrect: Number(data.totalCorrect ?? prev.totalCorrect),
            totalAnswered: Number(data.totalAnswered ?? prev.totalAnswered),
          }));
        })
        .catch(() => {});
    },
    []
  );

  return { progress: state, recordAnswer };
}
