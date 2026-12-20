"use client";

import { useState } from "react";
import { Bell, ShieldCheck } from "lucide-react";
import { useAdminI18n } from "@/components/AdminI18nProvider";
import type { listNotificationDrafts } from "@/lib/admin-subscriptions-service";

type NotifData = Awaited<ReturnType<typeof listNotificationDrafts>>;

export function AdminNotificationsClient({ initialData }: { initialData: NotifData }) {
  const { locale } = useAdminI18n();
  const [data, setData] = useState(initialData);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [campaignType, setCampaignType] = useState("daily_challenge");
  const [channel, setChannel] = useState("in_app");
  const [targetLanguage, setTargetLanguage] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  async function refresh() {
    const res = await fetch("/api/admin/notifications");
    if (res.ok) setData(await res.json());
  }

  async function createDraft(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    const res = await fetch("/api/admin/notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        body,
        campaignType,
        channel,
        targetLanguage: targetLanguage || undefined,
      }),
    });
    const out = await res.json();
    setBusy(false);
    if (!res.ok) {
      setNotice(`Error: ${out.error}`);
      return;
    }
    setTitle("");
    setBody("");
    setNotice(
      `Saved draft ${out.id} (estimated consented audience: ${out.estimatedAudienceCount}, auto-send: OFF).`
    );
    await refresh();
  }

  async function updateDraftStatus(
    id: string,
    status: "awaiting_approval" | "approved_manual_only" | "cancelled"
  ) {
    setBusy(true);
    setNotice(null);
    const res = await fetch("/api/admin/notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "update_status", id, status }),
    });
    const out = await res.json();
    setBusy(false);
    if (!res.ok) {
      setNotice(`Error: ${out.error}`);
      return;
    }
    setNotice(`Draft ${id} -> ${status} (auto-send: OFF).`);
    await refresh();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-bold text-[#0f1d30]">
          {locale === "ru" ? "Кампании и черновики уведомлений" : "Notification Campaigns (Draft Only)"}
        </h1>
        <p className="mt-1 text-sm text-[#46566b]">{data.autoSendPolicy}</p>
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-[#c08a2b]/40 bg-[#c08a2b]/10 p-3 text-xs text-[#0f1d30]">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#966819]" />
        <span>
          {locale === "ru"
            ? "Учитывается согласие пользователей (notification_channels_json). Автоотправка в этой сборке полностью отключена."
            : "Respects user notification consent (`notification_channels_json`). Auto-send is permanently disabled in this build."}
        </span>
      </div>

      {notice && (
        <div className="rounded-xl border border-[#e5decb] bg-white px-4 py-2 text-xs">{notice}</div>
      )}

      <form
        onSubmit={createDraft}
        className="rounded-2xl border border-[#e5decb] bg-white p-4 space-y-3 text-xs"
      >
        <div className="flex items-center gap-2 font-serif text-base font-bold text-[#0f1d30]">
          <Bell className="h-4 w-4 text-[#966819]" />
          {locale === "ru" ? "Новый черновик кампании" : "New Campaign Draft"}
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <select
            value={campaignType}
            onChange={(e) => setCampaignType(e.target.value)}
            className="rounded-lg border border-[#e5decb] px-2.5 py-2"
          >
            <option value="daily_challenge">Daily challenge reminder</option>
            <option value="weekly_summary">Weekly historical summary</option>
            <option value="new_game">New game announcement</option>
            <option value="new_crossword">New crossword announcement</option>
            <option value="reactivation">User reactivation</option>
            <option value="personalized_learning">Personalized recommendation</option>
          </select>
          <select
            value={channel}
            onChange={(e) => setChannel(e.target.value)}
            className="rounded-lg border border-[#e5decb] px-2.5 py-2"
          >
            <option value="in_app">in_app</option>
            <option value="email">email (opt-in only)</option>
            <option value="telegram">telegram (opt-in only)</option>
            <option value="push">push (opt-in only)</option>
          </select>
          <select
            value={targetLanguage}
            onChange={(e) => setTargetLanguage(e.target.value)}
            className="rounded-lg border border-[#e5decb] px-2.5 py-2"
          >
            <option value="">All languages</option>
            <option value="ru">RU</option>
            <option value="en">EN</option>
            <option value="he">HE</option>
          </select>
        </div>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
          placeholder="Campaign title..."
          className="w-full rounded-lg border border-[#e5decb] px-3 py-2"
        />
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          required
          rows={3}
          placeholder="Message body..."
          className="w-full rounded-lg border border-[#e5decb] px-3 py-2"
        />
        <button
          type="submit"
          disabled={busy}
          className="rounded-lg bg-[#0f1d30] px-4 py-2 font-medium text-white"
        >
          {locale === "ru" ? "Сохранить черновик (без автоотправки)" : "Save Draft (never auto-sends)"}
        </button>
      </form>

      <div className="space-y-2">
        {data.drafts.map((d) => (
          <div key={d.id} className="rounded-xl border border-[#e5decb] bg-white p-4 text-xs space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-[#0f1d30]">{d.title}</span>
              <span className="rounded-full bg-[#f9f7f2] px-2 py-0.5 text-[11px]">
                {d.status} · {d.channel} · est. {d.estimatedAudienceCount ?? 0}
              </span>
            </div>
            <p className="text-[#46566b]">{d.body}</p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {d.status === "draft" && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => updateDraftStatus(d.id, "awaiting_approval")}
                  className="rounded border border-amber-300 px-2.5 py-1 text-[11px] text-amber-800"
                >
                  {locale === "ru" ? "На согласование" : "Submit for approval"}
                </button>
              )}
              {(d.status === "draft" || d.status === "awaiting_approval") && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => updateDraftStatus(d.id, "approved_manual_only")}
                  className="rounded bg-emerald-700 px-2.5 py-1 text-[11px] text-white"
                >
                  {locale === "ru" ? "Одобрить (ручной режим)" : "Approve (manual only)"}
                </button>
              )}
              {d.status !== "cancelled" && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => updateDraftStatus(d.id, "cancelled")}
                  className="rounded border border-red-200 px-2.5 py-1 text-[11px] text-red-700"
                >
                  {locale === "ru" ? "Отменить" : "Cancel"}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
