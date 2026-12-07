"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LogIn, LogOut, UserPlus } from "lucide-react";

export function AuthForms({ guestSessionsCount }: { guestSessionsCount: number }) {
  const router = useRouter();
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
          У вас уже есть <strong>{guestSessionsCount}</strong> гостевых игровых сессий —
          они автоматически сохранятся в вашем профиле после входа или регистрации.
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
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
