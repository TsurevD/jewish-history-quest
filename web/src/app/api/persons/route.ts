import { NextResponse } from "next/server";
import { z } from "zod";
import {
  CATALOG_SORT_KEYS,
  getAllPublishedPersons,
  getCatalogFacets,
  listPublishedPersons,
  queryCatalogPage,
} from "@/lib/persons-repo";

const querySchema = z.object({
  q: z.string().max(120).optional(),
  era: z.string().max(80).optional(),
  category: z.string().max(100).optional(),
  rarity: z.string().max(60).optional(),
  difficulty: z.coerce.number().int().min(1).max(5).optional(),
  hasPortrait: z.enum(["true", "false"]).optional(),
  sort: z.enum(CATALOG_SORT_KEYS).optional(),
  // Paginated slim mode (used by the personalities catalog). Without `limit`
  // the endpoint keeps its original full-list response for compatibility.
  offset: z.coerce.number().int().min(0).max(100000).optional(),
  limit: z.coerce.number().int().min(1).max(120).optional(),
});

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const parsed = querySchema.safeParse({
    q: searchParams.get("q") ?? undefined,
    era: searchParams.get("era") ?? undefined,
    category: searchParams.get("category") ?? undefined,
    rarity: searchParams.get("rarity") ?? undefined,
    difficulty: searchParams.get("difficulty") ?? undefined,
    hasPortrait: searchParams.get("hasPortrait") ?? undefined,
    sort: searchParams.get("sort") ?? undefined,
    offset: searchParams.get("offset") ?? undefined,
    limit: searchParams.get("limit") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid filter parameters", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const filters = {
    q: parsed.data.q,
    era: parsed.data.era,
    category: parsed.data.category,
    rarity: parsed.data.rarity,
    difficulty: parsed.data.difficulty,
    hasPortrait: parsed.data.hasPortrait === "true",
    sort: parsed.data.sort,
  };

  const cacheHeaders = {
    "Cache-Control": "public, max-age=60, s-maxage=600, stale-while-revalidate=3600",
  };

  if (parsed.data.limit !== undefined) {
    return NextResponse.json(
      await queryCatalogPage(filters, parsed.data.offset ?? 0, parsed.data.limit),
      { headers: cacheHeaders }
    );
  }

  const all = await getAllPublishedPersons();
  const items = await listPublishedPersons(filters, all);

  return NextResponse.json(
    {
      total: items.length,
      facets: await getCatalogFacets(all),
      items,
    },
    { headers: cacheHeaders }
  );
}
