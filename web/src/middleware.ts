import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  PUBLIC_READ_CACHE_CONTROL,
  PUBLIC_READ_CDN_CACHE_CONTROL,
  SITEMAP_CACHE_CONTROL,
} from "@/lib/http-cache";

const PUBLIC_EXACT = new Set([
  "/",
  "/personalities",
  "/map",
  "/explore",
  "/play",
  "/wheel",
  "/about-jcwc",
  "/leaderboard",
  "/sitemap.xml",
  "/robots.txt",
  "/crossword",
  "/photo-quiz",
  "/klezmer",
  "/klezmer/quiz",
  "/rubrics",
  "/parasha",
  "/israel",
  "/cuisine",
  "/words",
  "/cinema",
  "/myths",
  "/calendar",
  "/inventions",
  "/help",
  "/pro",
]);

function isPublicCatalogPath(pathname: string): boolean {
  if (PUBLIC_EXACT.has(pathname)) return true;
  if (pathname.startsWith("/personalities/")) return true;
  if (pathname === "/api/persons" || pathname.startsWith("/api/persons/")) return true;
  if (pathname === "/api/search") return true;
  return false;
}

export function middleware(request: NextRequest) {
  const response = NextResponse.next();
  if (request.method !== "GET" && request.method !== "HEAD") {
    return response;
  }
  if (!isPublicCatalogPath(request.nextUrl.pathname)) {
    return response;
  }
  // Person JSON also records a view event, so keep that API uncached at the edge.
  if (/^\/api\/persons\/JCWC-\d{4}$/.test(request.nextUrl.pathname)) {
    return response;
  }
  const cacheControl =
    request.nextUrl.pathname === "/sitemap.xml"
      ? SITEMAP_CACHE_CONTROL
      : PUBLIC_READ_CACHE_CONTROL;
  response.headers.set("Cache-Control", cacheControl);
  response.headers.set("CDN-Cache-Control", PUBLIC_READ_CDN_CACHE_CONTROL);
  return response;
}

export const config = {
  matcher: [
    "/",
    "/personalities",
    "/personalities/:path*",
    "/map",
    "/explore",
    "/play",
    "/wheel",
    "/about-jcwc",
    "/leaderboard",
    "/sitemap.xml",
    "/robots.txt",
    "/crossword",
    "/photo-quiz",
    "/klezmer",
    "/klezmer/quiz",
    "/rubrics",
    "/parasha",
    "/israel",
    "/cuisine",
    "/words",
    "/cinema",
    "/myths",
    "/calendar",
    "/inventions",
    "/help",
    "/pro",
    "/api/persons",
    "/api/persons/:path*",
    "/api/search",
  ],
};
