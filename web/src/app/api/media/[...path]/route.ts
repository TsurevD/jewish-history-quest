import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { REPO_ROOT } from "@/db";

const ASSETS_ROOT = path.resolve(REPO_ROOT, "assets");

const MIME_BY_EXT: Record<string, string> = {
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
};

export async function GET(
  _req: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path: segments } = await context.params;
  if (!segments || segments.length === 0) {
    return NextResponse.json({ error: "Missing media path" }, { status: 400 });
  }

  // Strip optional leading "assets" segment so both "assets/derived/..." and "derived/..." resolve cleanly
  const normalized = segments[0] === "assets" ? segments.slice(1) : segments;
  const resolved = path.resolve(ASSETS_ROOT, ...normalized);

  // Strict path traversal guard
  if (!resolved.startsWith(ASSETS_ROOT + path.sep)) {
    return NextResponse.json({ error: "Forbidden path" }, { status: 403 });
  }

  const ext = path.extname(resolved).toLowerCase();
  const contentType = MIME_BY_EXT[ext];
  if (!contentType) {
    return NextResponse.json({ error: "Unsupported media format" }, { status: 415 });
  }

  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
    return NextResponse.json({ error: "Asset not found" }, { status: 404 });
  }

  const fileBuffer = fs.readFileSync(resolved);
  return new NextResponse(fileBuffer, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
