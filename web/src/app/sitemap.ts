import type { MetadataRoute } from "next";
import { getAllPublishedPersons } from "@/lib/persons-repo";
import { getSiteOrigin } from "@/lib/site-url";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = await getSiteOrigin();
  const staticPaths = ["/", "/personalities", "/play", "/map", "/collection", "/quiz-night", "/leaderboard", "/wheel", "/explore", "/about-jcwc"];
  return [
    ...staticPaths.map((p) => ({ url: `${origin}${p === "/" ? "" : p}` })),
    ...getAllPublishedPersons().map((p) => ({ url: `${origin}/personalities/${p.id}` })),
  ];
}
