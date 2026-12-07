import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getAllPublishedPersons,
  getCatalogFacets,
  listPublishedPersons,
} from "@/lib/persons-repo";

const querySchema = z.object({
  q: z.string().max(120).optional(),
  era: z.string().max(80).optional(),
  category: z.string().max(100).optional(),
  rarity: z.string().max(60).optional(),
  difficulty: z.coerce.number().int().min(1).max(5).optional(),
  hasPortrait: z.enum(["true", "false"]).optional(),
  sort: z
    .enum(["era_asc", "era_desc", "name_asc", "difficulty_desc", "rarity"])
    .optional(),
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
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid filter parameters", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const all = getAllPublishedPersons();
  const items = listPublishedPersons({
    q: parsed.data.q,
    era: parsed.data.era,
    category: parsed.data.category,
    rarity: parsed.data.rarity,
    difficulty: parsed.data.difficulty,
    hasPortrait: parsed.data.hasPortrait === "true",
    sort: parsed.data.sort,
  });

  return NextResponse.json({
    total: items.length,
    facets: getCatalogFacets(all),
    items,
  });
}
