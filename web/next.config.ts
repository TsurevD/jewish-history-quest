import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

const isDev = process.env.NODE_ENV !== "production";
const staticDemo = process.env.STATIC_DEMO === "1" || process.env.NEXT_PUBLIC_STATIC_DEMO === "1";
const pagesBasePath = (process.env.NEXT_PUBLIC_BASE_PATH || "/jewish-history-quest").replace(/\/+$/, "");

const cspDirectives = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} https://www.googletagmanager.com`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "media-src 'self' data: blob:",
  "connect-src 'self' https://www.google-analytics.com https://region1.google-analytics.com https://www.googletagmanager.com https://accounts.google.com",
  "frame-ancestors 'self'",
  "form-action 'self' https://accounts.google.com",
  "object-src 'none'",
  "base-uri 'self'",
].join("; ");

const securityHeaders = [
  {
    key: "Strict-Transport-Security",
    value: "max-age=31536000; includeSubDomains",
  },
  {
    key: "Content-Security-Policy",
    value: cspDirectives,
  },
  {
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  {
    key: "X-Frame-Options",
    value: "SAMEORIGIN",
  },
  {
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
];

const nextConfig: NextConfig = {
  // Separate output dir lets a production build (`next start`) coexist with
  // a parallel `next dev` session in the same folder without wiping its chunks.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  poweredByHeader: false,
  images: {
    unoptimized: true,
  },
  serverExternalPackages: ["better-sqlite3"],
  ...(staticDemo
    ? {
        output: "export" as const,
        trailingSlash: true,
        basePath: pagesBasePath,
        assetPrefix: pagesBasePath,
      }
    : {
        async headers() {
          const publicReadCache = [
            {
              key: "Cache-Control",
              value: "public, max-age=300, stale-while-revalidate=86400",
            },
            {
              key: "CDN-Cache-Control",
              value: "max-age=86400, stale-while-revalidate=604800",
            },
          ];
          const sitemapCache = [
            {
              key: "Cache-Control",
              value: "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
            },
            {
              key: "CDN-Cache-Control",
              value: "max-age=86400, stale-while-revalidate=604800",
            },
          ];
          const noStoreCache = [
            {
              key: "Cache-Control",
              value: "private, no-store",
            },
          ];
          const publicReadSources = [
            "/",
            "/personalities",
            "/personalities/:path*",
            "/map",
            "/explore",
            "/play",
            "/wheel",
            "/about-jcwc",
            "/parasha",
            "/leaderboard",
            "/robots.txt",
            "/api/persons",
            "/api/search",
          ];
          const privateSources = [
            "/admin",
            "/admin/:path*",
            "/api/auth/:path*",
            "/profile",
            "/profile/:path*",
          ];
          return [
            {
              source: "/(.*)",
              headers: securityHeaders,
            },
            ...publicReadSources.map((source) => ({
              source,
              headers: publicReadCache,
            })),
            {
              source: "/sitemap.xml",
              headers: sitemapCache,
            },
            ...privateSources.map((source) => ({
              source,
              headers: noStoreCache,
            })),
          ];
        },
      }),
};

export default nextConfig;

if (!staticDemo) {
  initOpenNextCloudflareForDev();
}
