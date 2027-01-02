import crypto from "node:crypto";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getSqlite } from "@/db";
import { offerRequestNotifyEmail } from "@/lib/offer-request-config";

export type OfferRequestKind = "pro" | "quiz_night";

export interface OfferRequestInput {
  kind: OfferRequestKind;
  name: string;
  contact: string;
  organization: string;
  message: string;
}

export interface OfferRequestRow extends OfferRequestInput {
  id: string;
  createdAt: string;
}

const CREATE_SQL = `
CREATE TABLE IF NOT EXISTS offer_requests (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('pro', 'quiz_night')),
  name TEXT NOT NULL,
  contact TEXT NOT NULL,
  organization TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_offer_requests_created ON offer_requests(created_at);
CREATE INDEX IF NOT EXISTS idx_offer_requests_kind_created ON offer_requests(kind, created_at);
`;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^[+0-9][0-9\s().-]{6,24}$/;

export function validateOfferRequest(raw: unknown):
  | { ok: true; value: OfferRequestInput; honeypot: boolean }
  | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") return { ok: false, error: "Проверьте поля заявки." };
  const body = raw as Record<string, unknown>;
  const honeypot = typeof body.companyWebsite === "string" && body.companyWebsite.trim().length > 0;
  const kind = body.kind === "quiz_night" || body.kind === "quiz-night" ? "quiz_night" : body.kind === "pro" ? "pro" : null;
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const contact = typeof body.contact === "string" ? body.contact.trim() : "";
  const organization = typeof body.organization === "string" ? body.organization.trim() : "";
  const message = typeof body.message === "string" ? body.message.trim() : "";

  if (!kind) return { ok: false, error: "Выберите Pro или Квиз-найт." };
  if (name.length < 2 || name.length > 80) return { ok: false, error: "Напишите имя, от 2 до 80 знаков." };
  if (!EMAIL_RE.test(contact) && !PHONE_RE.test(contact)) {
    return { ok: false, error: "Укажите почту или телефон, чтобы с вами можно было связаться." };
  }
  if (organization.length > 120) return { ok: false, error: "Название организации слишком длинное." };
  if (message.length > 1000) return { ok: false, error: "Комментарий слишком длинный." };

  return {
    ok: true,
    honeypot,
    value: { kind, name, contact, organization, message },
  };
}

interface OfferStmt {
  bind(...values: unknown[]): OfferStmt;
  run(): Promise<unknown>;
  all<T>(): Promise<{ results?: T[] }>;
}

interface OfferD1 {
  prepare(query: string): OfferStmt;
}

function cloudflareDb(): OfferD1 | null {
  if (process.env.NODE_ENV !== "production" && process.env.JHQ_FORCE_SQLITE === "1") return null;
  try {
    const ctx = getCloudflareContext();
    return ((ctx?.env as { DB?: OfferD1 } | undefined)?.DB ?? null) as OfferD1 | null;
  } catch {
    return null;
  }
}

function ensureLocalTable(): void {
  if (process.env.NODE_ENV === "production" && !process.env.JHQ_FORCE_SQLITE) return;
  if (cloudflareDb()) return;
  getSqlite().exec(CREATE_SQL);
}

function missingTable(error: unknown): boolean {
  const text = error instanceof Error ? error.message : String(error);
  return /no such table:\s*offer_requests/i.test(text);
}

export async function saveOfferRequest(input: OfferRequestInput): Promise<OfferRequestRow> {
  const row: OfferRequestRow = {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    ...input,
  };
  const d1 = cloudflareDb();
  try {
    if (d1) {
      await d1
        .prepare(
          `INSERT INTO offer_requests (id, kind, name, contact, organization, message, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(row.id, row.kind, row.name, row.contact, row.organization, row.message, row.createdAt)
        .run();
    } else {
      ensureLocalTable();
      getSqlite()
        .prepare(
          `INSERT INTO offer_requests (id, kind, name, contact, organization, message, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(row.id, row.kind, row.name, row.contact, row.organization, row.message, row.createdAt);
    }
  } catch (error) {
    if (missingTable(error)) {
      const err = new Error("OFFER_REQUESTS_TABLE_MISSING");
      throw err;
    }
    throw error;
  }

  await notifyOfferRequest(row);
  return row;
}

/**
 * Placeholder for a later notification email.
 * CONFIG lives in offer-request-config.ts (`OFFER_REQUEST_NOTIFY_EMAIL`).
 * Until that address is set and a mail sender is connected, this function does nothing.
 */
export async function notifyOfferRequest(row: OfferRequestRow): Promise<void> {
  const to = offerRequestNotifyEmail();
  if (!to) return;
  // Intentionally not sending mail yet. The address is the hook for a later change.
  void row;
  void to;
}

export async function listOfferRequests(limit = 200): Promise<OfferRequestRow[]> {
  const cap = Math.min(Math.max(limit, 1), 500);
  const d1 = cloudflareDb();
  try {
    if (d1) {
      const result = await d1
        .prepare(
          `SELECT id, kind, name, contact, organization, message, created_at AS createdAt
           FROM offer_requests ORDER BY created_at DESC LIMIT ?`
        )
        .bind(cap)
        .all<OfferRequestRow>();
      return result.results ?? [];
    }
    ensureLocalTable();
    return getSqlite()
      .prepare(
        `SELECT id, kind, name, contact, organization, message, created_at AS createdAt
         FROM offer_requests ORDER BY created_at DESC LIMIT ?`
      )
      .all(cap) as OfferRequestRow[];
  } catch (error) {
    if (missingTable(error)) return [];
    throw error;
  }
}

export function offerRequestsToCsv(rows: OfferRequestRow[]): string {
  const header = ["id", "kind", "name", "contact", "organization", "message", "created_at"];
  const escape = (value: string) => `"${value.replace(/"/g, '""')}"`;
  const lines = [header.join(",")];
  for (const row of rows) {
    lines.push(
      [row.id, row.kind, row.name, row.contact, row.organization, row.message, row.createdAt]
        .map((value) => escape(String(value ?? "")))
        .join(",")
    );
  }
  return `\uFEFF${lines.join("\n")}\n`;
}

export async function offerRequestsTableReady(): Promise<boolean> {
  const d1 = cloudflareDb();
  try {
    if (d1) {
      await d1.prepare(`SELECT 1 FROM offer_requests LIMIT 1`).all();
      return true;
    }
    ensureLocalTable();
    getSqlite().prepare(`SELECT 1 FROM offer_requests LIMIT 1`).get();
    return true;
  } catch (error) {
    if (missingTable(error)) return false;
    throw error;
  }
}
