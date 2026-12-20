import { NextResponse } from "next/server";
import { z } from "zod";
import { verifySameOriginRequest } from "@/lib/admin-rbac";
import { createQuizNightRoom, hostCookieName } from "@/lib/quiz-night";
import { getRequestIdentity } from "@/lib/identity";

const createRoomSchema = z.object({
  packId: z.string().min(3).max(50).default("QUIZ_NIGHT_01"),
  title: z.string().max(120).optional(),
});

export async function POST(request: Request) {
  const originCheck = verifySameOriginRequest(request);
  if (!originCheck.ok) {
    return NextResponse.json({ error: originCheck.reason }, { status: 403 });
  }
  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const parsed = createRoomSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid room settings" }, { status: 400 });
  }

  const identity = await getRequestIdentity();
  if (!identity.user || !["admin", "editor"].includes(identity.user.role)) {
    return NextResponse.json(
      { error: "Доступ к созданию комнат Quiz Night открыт только владельцу/администратору." },
      { status: 403 }
    );
  }
  try {
    const created = await createQuizNightRoom({
      packId: parsed.data.packId,
      title: parsed.data.title,
      hostUserId: identity.user?.id ?? null,
    });

    const res = NextResponse.json(
      { code: created.code, title: created.title },
      { status: 201 }
    );
    res.cookies.set(hostCookieName(created.code), created.hostToken, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 12,
    });
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create room" },
      { status: 400 }
    );
  }
}
