import { NextResponse } from "next/server";
import { getRequestIdentity } from "@/lib/identity";
import { importCoreDatasets } from "@/lib/importer";

export async function POST() {
  const identity = await getRequestIdentity();
  if (!identity.user || identity.user.role !== "admin") {
    return NextResponse.json({ error: "Требуются права администратора" }, { status: 403 });
  }

  // Strictly safe import: new records enter as draft, never auto-published!
  const summary = importCoreDatasets({
    publishVerified: false,
    actor: identity.user.email,
  });

  if (summary.validationErrors.length > 0) {
    return NextResponse.json(
      { error: "Ошибка валидации JSON Schema", summary },
      { status: 422 }
    );
  }

  return NextResponse.json({ ok: true, summary });
}
