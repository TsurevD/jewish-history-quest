import { NextResponse } from "next/server";
import { requireGameFactoryRole } from "@/lib/game-factory/auth";
import { defaultGeneratorRegistry } from "@/lib/game-factory/registry";
import { resolveGeneratorAiRoute } from "@/lib/game-factory/runtime-policy";
import type { GameFormat, GeneratorStatus } from "@/lib/game-factory/types";

export async function GET(req: Request) {
  const auth = await requireGameFactoryRole(req, ["admin", "editor"], {
    auditAction: "gf_generators_read_denied",
    auditEntityId: "generators",
  });
  if (!auth.ok) return auth.response;

  const url = new URL(req.url);
  const format = url.searchParams.get("format") as GameFormat | null;
  const status = url.searchParams.get("status") as GeneratorStatus | null;

  const generators = defaultGeneratorRegistry.list({
    ...(format ? { format } : {}),
    ...(status ? { status } : {}),
  });

  const resolvedRoutes: Record<string, unknown> = {};
  for (const gen of generators) {
    resolvedRoutes[gen.generator_id] = await resolveGeneratorAiRoute(gen.generator_id, {
      registryEntry: gen,
    });
  }

  return NextResponse.json({ generators, resolvedRoutes });
}
