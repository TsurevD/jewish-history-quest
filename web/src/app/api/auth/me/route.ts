import { NextResponse } from "next/server";
import { getRequestIdentity } from "@/lib/identity";

export async function GET() {
  const identity = await getRequestIdentity();
  return NextResponse.json({ user: identity.user });
}
