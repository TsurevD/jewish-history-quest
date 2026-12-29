import { NextResponse } from "next/server";
import { searchPublishedPersons } from "@/lib/persons-repo";
import { PUBLIC_READ_CACHE_HEADERS } from "@/lib/http-cache";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") ?? "").trim();
  const matched = await searchPublishedPersons(q, 12);

  return NextResponse.json(
    {
      items: matched.map((p) => ({
        id: p.id,
        fullName: p.fullName,
        profession: p.profession,
        era: p.era,
        lifespan: p.lifespan,
        primaryCategory: p.primaryCategory,
        cardRarity: p.cardRarity,
        thumbSrc: p.visual?.thumbSrc ?? null,
      })),
    },
    { headers: PUBLIC_READ_CACHE_HEADERS }
  );
}
