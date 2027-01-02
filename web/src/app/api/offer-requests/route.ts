import { NextResponse } from "next/server";
import { verifySameOriginRequest } from "@/lib/admin-rbac";
import {
  RATE_LIMIT_POLICIES,
  checkRateLimit,
  deriveRateLimitSubject,
  rateLimitExceededResponse,
} from "@/lib/rate-limit";
import { saveOfferRequest, validateOfferRequest } from "@/lib/offer-requests";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const originCheck = verifySameOriginRequest(request);
  if (!originCheck.ok) {
    return NextResponse.json({ error: originCheck.reason }, { status: 403 });
  }

  const rl = checkRateLimit(RATE_LIMIT_POLICIES.offerRequest, deriveRateLimitSubject(request));
  if (!rl.allowed) return rateLimitExceededResponse(rl);

  const parsed = validateOfferRequest(await request.json().catch(() => null));
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  // Honeypot: pretend success and store nothing.
  if (parsed.honeypot) {
    return NextResponse.json({ ok: true });
  }

  try {
    await saveOfferRequest(parsed.value);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "OFFER_REQUESTS_TABLE_MISSING") {
      return NextResponse.json(
        { error: "Заявки пока нельзя сохранить: таблица ещё не создана на сервере." },
        { status: 503 }
      );
    }
    return NextResponse.json({ error: "Не получилось сохранить заявку. Попробуйте ещё раз." }, { status: 500 });
  }
}
