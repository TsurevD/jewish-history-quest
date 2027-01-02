"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { LogIn, LogOut, UserPlus } from "lucide-react";

export function AuthForms({ guestSessionsCount }: { guestSessionsCount: number }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const oauthNotice = searchParams.get("oauth");
  const [tab, setTab] = useState<"login" | "register">("login");
  const [login, setLogin] = useState("");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const endpoint = tab === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        tab === "login"
          ? { login, password }
          : { email, username, displayName, password };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Ошибка авторизации");
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md rounded-3xl border border-[var(--color-border-warm)] bg-white p-6 shadow-sm sm:p-8">
      <div className="grid grid-cols-2 rounded-xl bg-[var(--color-parchment)] p-1">
        <button
          type="button"
          onClick={() => {
            setTab("login");
            setError(null);
          }}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-semibold transition ${
            tab === "login"
              ? "bg-white text-[var(--color-ink)] shadow-sm"
              : "text-[var(--color-ink-muted)]"
          }`}
        >
          <LogIn className="h-4 w-4" />
          Вход
        </button>
        <button
          type="button"
          onClick={() => {
            setTab("register");
            setError(null);
          }}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-semibold transition ${
            tab === "register"
              ? "bg-white text-[var(--color-ink)] shadow-sm"
              : "text-[var(--color-ink-muted)]"
          }`}
        >
          <UserPlus className="h-4 w-4" />
          Регистрация
        </button>
      </div>

      {guestSessionsCount > 0 && (
        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-950">
          У вас уже есть <strong>{guestSessionsCount}</strong>{" "}
          {guestSessionsCount === 1 ? "сыгранная партия" : "сыгранных партий"} без входа.
          После входа или регистрации они сохранятся в кабинете.
        </div>
      )}

      <div className="mt-4">
        <a
          href="/api/auth/google"
          className="btn-tactile flex w-full items-center justify-center gap-2.5 rounded-xl border border-[var(--color-border-warm)] bg-white px-4 py-2.5 text-sm font-semibold text-[var(--color-ink)] shadow-2xs transition hover:border-[var(--color-brass)] hover:bg-[var(--color-parchment)]/60"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.56-5.17 3.56-8.65z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.88-3c-1.07.72-2.44 1.15-4.05 1.15-3.12 0-5.76-2.1-6.7-4.93H1.29v3.1A12 12 0 0 0 12 24z"
            />
            <path
              fill="#FBBC05"
              d="M5.3 14.32a7.2 7.2 0 0 1 0-4.64v-3.1H1.29a12 12 0 0 0 0 10.84l4.01-3.1z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.76 0 3.34.6 4.58 1.79l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.58l4.01 3.1c.94-2.83 3.58-4.93 6.7-4.93z"
            />
          </svg>
          Войти или зарегистрироваться через Google
        </a>

        {oauthNotice === "google_not_configured" && (
          <div className="mt-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            Вход через Google готов к работе — администратору нужно добавить ключи{" "}
            <code className="font-mono">GOOGLE_CLIENT_ID</code> и{" "}
            <code className="font-mono">GOOGLE_CLIENT_SECRET</code> в Cloudflare Secrets. Пока
            можно мгновенно войти по email ниже.
          </div>
        )}
        {oauthNotice && oauthNotice !== "google_not_configured" && (
          <div className="mt-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
            Не удалось завершить вход через Google. Попробуйте ещё раз или используйте email.
          </div>
        )}

        <div className="relative my-4 flex items-center">
          <div className="flex-1 border-t border-[var(--color-border-warm)]" />
          <span className="px-3 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
            или по email
          </span>
          <div className="flex-1 border-t border-[var(--color-border-warm)]" />
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {tab === "login" ? (
          <div>
            <label className="block text-xs font-semibold text-[var(--color-ink-muted)]">
              Email или логин
            </label>
            <input
              type="text"
              required
              value={login}
              onChange={(e) => setLogin(e.target.value)}
              placeholder="name@example.com или username"
              className="mt-1 w-full rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/40 px-3.5 py-2.5 text-sm focus:border-[var(--color-brass)] focus:bg-white focus:outline-none"
            />
          </div>
        ) : (
          <>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-muted)]">
                Отображаемое имя
              </label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Давид Леви"
                className="mt-1 w-full rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/40 px-3.5 py-2.5 text-sm focus:border-[var(--color-brass)] focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-muted)]">
                Логин (латиница)
              </label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="david_levi"
                className="mt-1 w-full rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/40 px-3.5 py-2.5 text-sm focus:border-[var(--color-brass)] focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink-muted)]">
                Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="david@example.com"
                className="mt-1 w-full rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/40 px-3.5 py-2.5 text-sm focus:border-[var(--color-brass)] focus:bg-white focus:outline-none"
              />
            </div>
          </>
        )}

        <div>
          <label className="block text-xs font-semibold text-[var(--color-ink-muted)]">
            Пароль
          </label>
          <input
            type="password"
            required
            minLength={tab === "register" ? 8 : 1}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="mt-1 w-full rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-parchment)]/40 px-3.5 py-2.5 text-sm focus:border-[var(--color-brass)] focus:bg-white focus:outline-none"
          />
        </div>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-800">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-xl bg-[var(--color-ink)] py-3 text-sm font-semibold text-white transition hover:bg-[var(--color-brass-dark)] disabled:opacity-50"
        >
          {loading
            ? "Подождите..."
            : tab === "login"
              ? "Войти в аккаунт"
              : "Создать профиль"}
        </button>
      </form>
    </div>
  );
}

export function LogoutButton() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const oauthNotice = searchParams.get("oauth");
  const [loading, setLoading] = useState(false);

  const handleLogout = async () => {
    setLoading(true);
    await fetch("/api/auth/logout", { method: "POST" });
    router.refresh();
    setLoading(false);
  };

  return (
    <button
      type="button"
      onClick={handleLogout}
      disabled={loading}
      className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-border-warm)] bg-white px-3.5 py-2 text-xs font-semibold text-[var(--color-ink-muted)] hover:border-rose-300 hover:text-rose-700"
    >
      <LogOut className="h-4 w-4" />
      Выйти
    </button>
  );
}
