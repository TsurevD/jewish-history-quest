import { NextResponse } from "next/server";
import { requireAdminPermission } from "@/lib/admin-rbac";
import {
  generateCrosswordDraft,
  getClassicSeedPayload,
  listCrosswordStudioOverview,
  runCrosswordStudioChecks,
  saveCrosswordDraft,
  type CrosswordStudioPayload,
} from "@/lib/crossword-studio-service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdminPermission(request, "crossword:edit", {
    auditAction: "crossword_studio_read_denied",
    auditEntityType: "crossword_studio",
    auditEntityId: "overview",
  });
  if (!auth.ok) return auth.response;

  const seedParam = new URL(request.url).searchParams.get("seed");
  if (seedParam === "classic") {
    const classic = getClassicSeedPayload();
    const validation = runCrosswordStudioChecks(classic);
    return NextResponse.json({ payload: classic, validation });
  }

  const overview = await listCrosswordStudioOverview();
  return NextResponse.json(overview);
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const mode = body.mode === "generate" ? "generate" : body.mode === "check" ? "check" : "manual";
  const requiredPerm = mode === "generate" ? "crossword:generate" : "crossword:edit";

  const auth = await requireAdminPermission(request, requiredPerm, {
    requireSameOrigin: mode !== "check",
    auditAction: `crossword_studio_${mode}_denied`,
    auditEntityType: "crossword_studio",
    auditEntityId: String(body.gameId ?? "new"),
  });
  if (!auth.ok) return auth.response;

  try {
    if (mode === "generate") {
      const result = await generateCrosswordDraft(
        {
          seed: typeof body.seed === "number" ? body.seed : undefined,
          size: typeof body.size === "number" ? body.size : undefined,
          targetWords: typeof body.targetWords === "number" ? body.targetWords : undefined,
          title: typeof body.title === "string" ? body.title.slice(0, 120) : undefined,
          theme: typeof body.theme === "string" ? body.theme.slice(0, 80) : undefined,
          language: body.language === "en" || body.language === "he" ? body.language : "ru",
          difficulty:
            typeof body.difficulty === "number" && body.difficulty >= 1 && body.difficulty <= 5
              ? (Math.round(body.difficulty) as 1 | 2 | 3 | 4 | 5)
              : 3,
          useAiClueAssist: Boolean(body.useAiClueAssist),
          explicitApprovePaid: Boolean(body.explicitApprovePaid),
        },
        auth.identity.user.username || auth.identity.user.email,
        auth.identity.user.id
      );
      return NextResponse.json(result, { status: 201 });
    }

    const words = Array.isArray(body.words) ? body.words : [];
    const sources = Array.isArray(body.sources) ? body.sources : [];
    const payload: CrosswordStudioPayload = {
      gameId: typeof body.gameId === "string" ? body.gameId : undefined,
      title: typeof body.title === "string" && body.title.trim() ? body.title.trim().slice(0, 120) : "Новый кроссворд",
      description: typeof body.description === "string" ? body.description.slice(0, 240) : undefined,
      theme: typeof body.theme === "string" ? body.theme.slice(0, 80) : "jewish_history",
      language: body.language === "en" || body.language === "he" ? body.language : "ru",
      difficulty:
        typeof body.difficulty === "number" && body.difficulty >= 1 && body.difficulty <= 5
          ? (Math.round(body.difficulty) as 1 | 2 | 3 | 4 | 5)
          : 3,
      rows: typeof body.rows === "number" ? Math.round(body.rows) : 13,
      cols: typeof body.cols === "number" ? Math.round(body.cols) : 13,
      words: words.slice(0, 60).map((w) => {
        const rec = (w ?? {}) as Record<string, unknown>;
        return {
          id: typeof rec.id === "string" ? rec.id.slice(0, 16) : undefined,
          number: typeof rec.number === "number" ? Math.round(rec.number) : undefined,
          dir: rec.dir === "V" ? "V" : "H",
          row: typeof rec.row === "number" ? Math.round(rec.row) : 0,
          col: typeof rec.col === "number" ? Math.round(rec.col) : 0,
          answer: typeof rec.answer === "string" ? rec.answer.slice(0, 40) : "",
          clue: typeof rec.clue === "string" ? rec.clue.slice(0, 300) : "",
          fact: typeof rec.fact === "string" ? rec.fact.slice(0, 400) : "",
          sourceRefId: typeof rec.sourceRefId === "string" ? rec.sourceRefId.slice(0, 64) : undefined,
        };
      }),
      sources: sources.slice(0, 40).map((s, idx) => {
        const rec = (s ?? {}) as Record<string, unknown>;
        return {
          id: typeof rec.id === "string" && rec.id.trim() ? rec.id.trim().slice(0, 64) : `SRC-${idx + 1}`,
          citation: typeof rec.citation === "string" ? rec.citation.trim().slice(0, 300) : "",
          url: typeof rec.url === "string" && /^https?:\/\//i.test(rec.url.trim()) ? rec.url.trim().slice(0, 300) : undefined,
        };
      }),
      notes: typeof body.notes === "string" ? body.notes.slice(0, 400) : undefined,
      aiConfidence:
        typeof body.aiConfidence === "number" && Number.isFinite(body.aiConfidence)
          ? Math.max(0, Math.min(1, body.aiConfidence))
          : null,
    };

    if (mode === "check") {
      const validation = runCrosswordStudioChecks(payload);
      return NextResponse.json({ validation });
    }

    const saved = await saveCrosswordDraft(
      payload,
      auth.identity.user.username || auth.identity.user.email,
      auth.identity.user.id
    );
    return NextResponse.json(saved, { status: 201 });
  } catch (err) {
    const code = err instanceof Error ? err.message : "CROSSWORD_STUDIO_ERROR";
    return NextResponse.json({ error: code }, { status: 400 });
  }
}
