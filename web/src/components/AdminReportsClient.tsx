"use client";

import { useState } from "react";
import { Download, Save, Trash2 } from "lucide-react";
import { useAdminI18n } from "@/components/AdminI18nProvider";
import type { ExportFormat, ReportType } from "@/lib/reports-system-health-service";

interface SavedConfig {
  id: string;
  name: string;
  reportType: string;
  exportFormat: string;
  createdAt: string;
}

const REPORT_LABELS: Record<ReportType, { ru: string; en: string }> = {
  users: { ru: "Активность пользователей", en: "User activity" },
  games: { ru: "Эффективность игр", en: "Game performance" },
  content: { ru: "Качество и ёмкость контента", en: "Content quality & capacity" },
  moderation: { ru: "Работа модераторов", en: "Moderation team report" },
  learning: { ru: "Прогресс обучения (категории)", en: "Learning progress (categories)" },
  retention: { ru: "Когорты удержания (D1–D30)", en: "Retention cohorts (D1–D30)" },
  epochs: { ru: "Ёмкость по 6 эпохам", en: "Historical epoch capacity" },
};

export function AdminReportsClient({
  initialConfigs,
}: {
  initialConfigs: SavedConfig[];
}) {
  const { locale } = useAdminI18n();
  const [configs, setConfigs] = useState(initialConfigs);
  const [name, setName] = useState("");
  const [reportType, setReportType] = useState<ReportType>("users");
  const [exportFormat, setExportFormat] = useState<ExportFormat>("excel_csv");
  const [busy, setBusy] = useState(false);

  async function refresh() {
    const res = await fetch("/api/admin/reports");
    if (res.ok) {
      const data = await res.json();
      setConfigs(data.savedConfigs ?? []);
    }
  }

  async function saveConfig(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    await fetch("/api/admin/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, reportType, exportFormat }),
    });
    setName("");
    setBusy(false);
    await refresh();
  }

  async function removeConfig(id: string) {
    setBusy(true);
    await fetch("/api/admin/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete", id }),
    });
    setBusy(false);
    await refresh();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-bold text-[#0f1d30]">
          {locale === "ru" ? "Отчёты и экспорт" : "Reports & Exports"}
        </h1>
        <p className="mt-1 text-sm text-[#46566b]">
          {locale === "ru"
            ? "CSV и Excel-совместимый UTF-8 BOM экспорт с защитой от инъекции формул."
            : "Formula-injection-safe CSV and Excel-ready UTF-8 BOM exports with saved report presets."}
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {(Object.keys(REPORT_LABELS) as ReportType[]).map((rt) => (
          <div key={rt} className="rounded-2xl border border-[#e5decb] bg-white p-4 space-y-3">
            <div className="font-serif text-base font-bold text-[#0f1d30]">
              {REPORT_LABELS[rt][locale]}
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              <a
                href={`/api/admin/reports?type=${rt}&format=csv`}
                className="inline-flex items-center gap-1 rounded-lg border border-[#e5decb] px-3 py-1.5 font-medium text-[#0f1d30] hover:bg-[#f9f7f2]"
              >
                <Download className="h-3.5 w-3.5" /> CSV
              </a>
              <a
                href={`/api/admin/reports?type=${rt}&format=excel_csv`}
                className="inline-flex items-center gap-1 rounded-lg bg-[#0f1d30] px-3 py-1.5 font-medium text-white hover:bg-[#1a2e4a]"
              >
                <Download className="h-3.5 w-3.5" /> Excel CSV
              </a>
            </div>
          </div>
        ))}
      </div>

      <form
        onSubmit={saveConfig}
        className="rounded-2xl border border-[#e5decb] bg-white p-4 space-y-3 text-xs"
      >
        <div className="font-serif text-base font-bold text-[#0f1d30]">
          {locale === "ru" ? "Сохранить конфигурацию отчёта" : "Save Report Configuration"}
        </div>
        <div className="grid gap-2 sm:grid-cols-4">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            placeholder="Preset name..."
            className="rounded-lg border border-[#e5decb] px-3 py-2"
          />
          <select
            value={reportType}
            onChange={(e) => setReportType(e.target.value as ReportType)}
            className="rounded-lg border border-[#e5decb] px-2.5 py-2"
          >
            {(Object.keys(REPORT_LABELS) as ReportType[]).map((rt) => (
              <option key={rt} value={rt}>
                {REPORT_LABELS[rt][locale]}
              </option>
            ))}
          </select>
          <select
            value={exportFormat}
            onChange={(e) => setExportFormat(e.target.value as ExportFormat)}
            className="rounded-lg border border-[#e5decb] px-2.5 py-2"
          >
            <option value="excel_csv">Excel CSV (UTF-8 BOM)</option>
            <option value="csv">Standard CSV</option>
          </select>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0f1d30] px-3 py-2 font-medium text-white"
          >
            <Save className="h-3.5 w-3.5" /> {locale === "ru" ? "Сохранить шаблон" : "Save Preset"}
          </button>
        </div>
        {configs.length > 0 && (
          <div className="space-y-1.5 pt-2">
            {configs.map((cfg) => (
              <div
                key={cfg.id}
                className="flex items-center justify-between rounded-lg bg-[#f9f7f2] px-3 py-2"
              >
                <div>
                  <span className="font-semibold text-[#0f1d30]">{cfg.name}</span>{" "}
                  <span className="text-[#46566b]">
                    ({cfg.reportType} · {cfg.exportFormat})
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={`/api/admin/reports?type=${cfg.reportType}&format=${cfg.exportFormat}`}
                    className="rounded border border-[#e5decb] bg-white px-2.5 py-1 text-[11px]"
                  >
                    {locale === "ru" ? "Скачать" : "Download"}
                  </a>
                  <button
                    type="button"
                    aria-label={locale === "ru" ? "Удалить шаблон отчёта" : "Delete report preset"}
                    onClick={() => removeConfig(cfg.id)}
                    className="text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </form>
    </div>
  );
}
