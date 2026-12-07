import { NextResponse } from "next/server";
import { getAllPublishedPersons } from "@/lib/persons-repo";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") ?? "").trim().toLowerCase();

  const all = getAllPublishedPersons();
  const matched = q
    ? all.filter((p) =>
        `${p.id} ${p.fullName} ${p.alternativeNames.join(" ")} ${p.profession} ${p.era} ${p.primaryCategory} ${p.birthPlace}`
          .toLowerCase()
          .includes(q)
      )
    : all.filter((p) => p.visual !== null);

  return NextResponse.json({
    items: matched.slice(0, 12).map((p) => ({
      id: p.id,
      fullName: p.fullName,
      profession: p.profession,
      era: p.era,
      lifespan: p.lifespan,
      primaryCategory: p.primaryCategory,
      cardRarity: p.cardRarity,
      thumbSrc: p.visual?.thumbSrc ?? null,
    })),
  });
}
