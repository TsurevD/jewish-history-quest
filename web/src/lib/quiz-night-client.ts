export const QN_TEAM_HEADER = "x-jhq-qn-team";
export const QN_LAST_ROOM_KEY = "jhq_qn_last_room";
export const QN_FETCH_TIMEOUT_MS = 8000;

export function teamStorageKey(code: string) {
  return `jhq_qn_team_${code.toUpperCase()}`;
}

export interface StoredTeamSession {
  token: string;
  teamName: string;
}

export function readTeamSession(code: string): StoredTeamSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(teamStorageKey(code));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredTeamSession;
    if (!parsed?.token || typeof parsed.token !== "string") return null;
    return { token: parsed.token, teamName: parsed.teamName ?? "" };
  } catch {
    return null;
  }
}

export function saveTeamSession(code: string, session: StoredTeamSession) {
  if (typeof window === "undefined") return;
  const upper = code.toUpperCase();
  try {
    window.localStorage.setItem(teamStorageKey(upper), JSON.stringify(session));
    window.localStorage.setItem(QN_LAST_ROOM_KEY, upper);
  } catch {
    // Private mode can block storage; the httpOnly cookie still keeps the team.
  }
}

export function readLastRoomCode(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const code = window.localStorage.getItem(QN_LAST_ROOM_KEY);
    return code && /^[A-Z0-9]{6}$/.test(code) ? code : null;
  } catch {
    return null;
  }
}

export function teamAuthHeaders(code: string): HeadersInit {
  const session = readTeamSession(code);
  return session?.token ? { [QN_TEAM_HEADER]: session.token } : {};
}

export async function qnFetch(
  input: string,
  init: RequestInit = {},
  timeoutMs = QN_FETCH_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, {
      ...init,
      cache: "no-store",
      credentials: "same-origin",
      signal: controller.signal,
    });
  } finally {
    window.clearTimeout(timer);
  }
}

export function quizNightPollMs(status: string | null | undefined, role: "host" | "screen" | "team") {
  if (typeof document !== "undefined" && document.hidden) return 0;
  if (status === "finished") return 0;
  if (!status) return role === "screen" ? 2000 : 2500;
  if (status === "lobby") return role === "screen" ? 3000 : 4000;
  return role === "screen" ? 2000 : 2500;
}

export function isAbortError(err: unknown) {
  return err instanceof DOMException && err.name === "AbortError";
}

export function playJoinUrl(origin: string, code: string) {
  return `${origin.replace(/\/+$/, "")}/quiz-night/play/${code.toUpperCase()}`;
}

export function shortPlayUrl(origin: string, code: string) {
  try {
    const host = new URL(origin).host;
    return `${host}/quiz-night/play/${code.toUpperCase()}`;
  } catch {
    return `/quiz-night/play/${code.toUpperCase()}`;
  }
}
