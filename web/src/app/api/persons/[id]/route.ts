import { NextResponse } from "next/server";
import { getPublishedPersonById } from "@/lib/persons-repo";
import { trackEvent } from "@/lib/analytics";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!/^JCWC-\d{4}$/.test(id)) {
    return NextResponse.json({ error: "Invalid person ID format" }, { status: 400 });
  }

  const data = await getPublishedPersonById(id);
  if (!data) {
    return NextResponse.json({ error: "Person not found" }, { status: 404 });
  }

  await trackEvent({
    eventName: "person_viewed",
    personId: id,
    metadata: { era: data.person.era, category: data.person.primaryCategory },
  });

  return NextResponse.json(data);
}
