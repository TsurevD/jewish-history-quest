import type { MetadataRoute } from "next";
import { getPublishedPersonIds } from "@/lib/persons-repo";
import { getSiteOrigin } from "@/lib/site-url";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = await getSiteOrigin();
  const staticPaths = [
    "/",
    "/personalities",
    "/play",
    "/map",
    "/collection",
    "/leaderboard",
    "/wheel",
    "/crossword",
    "/quiz-night",
    "/explore",
    "/about-jcwc",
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
  ];
  const personIds = await getPublishedPersonIds();
  return [
    ...staticPaths.map((p) => ({ url: `${origin}${p === "/" ? "" : p}` })),
    ...personIds.map((id) => ({ url: `${origin}/personalities/${id}` })),
  ];
}
