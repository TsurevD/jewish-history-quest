import { NextResponse } from "next/server";

export async function GET(
  req: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path: segments } = await context.params;
  if (!segments || segments.length === 0) {
    return NextResponse.json({ error: "Missing media path" }, { status: 400 });
  }

  const normalized = segments[0] === "assets" ? segments.slice(1) : segments;
  const clean = normalized.map((s) => encodeURIComponent(s)).join("/");
  const target = new URL(`/media/${clean}`, req.url);
  return NextResponse.redirect(target, 301);
}
