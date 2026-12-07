import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Separate output dir lets a production build (`next start`) coexist with
  // a parallel `next dev` session in the same folder without wiping its chunks.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  images: {
    unoptimized: true,
  },
  serverExternalPackages: ["better-sqlite3"],
};

export default nextConfig;
