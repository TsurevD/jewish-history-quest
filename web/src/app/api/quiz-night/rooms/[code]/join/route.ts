import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db, quizNightRooms, quizNightTeams } from "@/db";
import { shouldUseSecureCookie, verifySameOriginRequest } from "@/lib/admin-rbac";
import { sha256 } from "@/lib/identity";
import { cookies } from "next/headers";
import { readTeamToken, TEAM_TOKEN_HEADER, teamCookieName } from "@/lib/quiz-night";
import { normalizeTeamColor, normalizeTeamEmblem } from "@/lib/quiz-night-marks";

const joinSchema = z.object({
  teamName: z.string().min(2, "Название команды от 2 символов").max(40).optional(),
  captainName: z.string().max(40).optional(),
  color: z.string().max(20).optional(),
  emblem: z.string().max(8).optional(),
  rejoin: z.boolean().optional(),
});

function teamCookieOptions(request: Request) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: shouldUseSecureCookie(request),
    path: "/",
    maxAge: 60 * 60 * 24,
  };
}

function jsonWithTeamCookie(
  request: Request,
  code: string,
  token: string,
  body: Record<string, unknown>,
  status: number
) {
  const res = NextResponse.json(body, { status });
  res.cookies.set(teamCookieName(code), token, teamCookieOptions(request));
  return res;
}

export async function POST(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  const originCheck = verifySameOriginRequest(request);
  if (!originCheck.ok) {
    return NextResponse.json({ error: originCheck.reason }, { status: 403 });
  }
  const { code } = await context.params;
  const upper = code.toUpperCase();

  const room = await db
    .select()
    .from(quizNightRooms)
    .where(eq(quizNightRooms.code, upper))
    .get();

  if (!room) {
    return NextResponse.json({ error: "Комната с таким кодом не найдена" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = joinSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Укажите название команды (от 2 символов)" },
      { status: 400 }
    );
  }

  const cookieStore = await cookies();
  const presentedToken = readTeamToken(
    cookieStore.get(teamCookieName(upper))?.value,
    request.headers.get(TEAM_TOKEN_HEADER)
  );

  if (presentedToken) {
    const byToken = await db
      .select()
      .from(quizNightTeams)
      .where(
        and(
          eq(quizNightTeams.roomCode, upper),
          eq(quizNightTeams.joinTokenHash, sha256(presentedToken))
        )
      )
      .get();
    if (byToken) {
      return jsonWithTeamCookie(
        request,
        upper,
        presentedToken,
        {
          teamId: byToken.id,
          teamName: byToken.name,
          code: upper,
          joinToken: presentedToken,
          rejoined: true,
        },
        200
      );
    }
  }

  if (parsed.data.rejoin) {
    return NextResponse.json(
      {
        error:
          "Не удалось вернуть команду. Откройте ту же ссылку на том же телефоне или зарегистрируйте команду заново.",
      },
      { status: 401 }
    );
  }

  const name = parsed.data.teamName?.trim() ?? "";
  if (name.length < 2) {
    return NextResponse.json(
      { error: "Укажите название команды (от 2 символов)" },
      { status: 400 }
    );
  }

  const existing = await db
    .select()
    .from(quizNightTeams)
    .where(and(eq(quizNightTeams.roomCode, upper), eq(quizNightTeams.name, name)))
    .get();

  if (existing) {
    return NextResponse.json(
      {
        error:
          "Команда с таким названием уже в комнате. Если это ваша команда, откройте ссылку в том же браузере, где регистрировались.",
      },
      { status: 409 }
    );
  }

  const joinToken = crypto.randomBytes(20).toString("hex");
  const teamId = crypto.randomUUID();
  await db
    .insert(quizNightTeams)
    .values({
      id: teamId,
      roomCode: upper,
      name,
      captainName: parsed.data.captainName?.trim() || null,
      joinTokenHash: sha256(joinToken),
      score: 0,
      color: normalizeTeamColor(parsed.data.color),
      emblem: normalizeTeamEmblem(parsed.data.emblem),
      createdAt: new Date().toISOString(),
    })
    .run();

  return jsonWithTeamCookie(
    request,
    upper,
    joinToken,
    { teamId, teamName: name, code: upper, joinToken },
    201
  );
}
