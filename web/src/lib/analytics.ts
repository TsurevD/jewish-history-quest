import crypto from "node:crypto";
import { db, analyticsEvents } from "@/db";

export async function trackEvent(params: {
  eventName: string;
  userId?: string | null;
  guestToken?: string | null;
  sessionId?: string | null;
  mode?: string | null;
  personId?: string | null;
  metadata?: Record<string, unknown>;
}) {
  try {
    await db
      .insert(analyticsEvents)
      .values({
        id: crypto.randomUUID(),
        eventName: params.eventName,
        userId: params.userId ?? null,
        guestToken: params.guestToken ?? null,
        sessionId: params.sessionId ?? null,
        mode: params.mode ?? null,
        personId: params.personId ?? null,
        metadataJson: JSON.stringify(params.metadata ?? {}),
        createdAt: new Date().toISOString(),
      })
      .run();
  } catch (err) {
    console.error("[analytics] Failed to record event:", err);
  }
}
