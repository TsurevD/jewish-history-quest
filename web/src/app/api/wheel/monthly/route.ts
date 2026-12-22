import { NextResponse } from "next/server";
import { getRequestIdentity } from "@/lib/identity";
import { getMonthlyWheelStatus } from "@/lib/monthly-wheel";

export const dynamic = "force-dynamic";

export async function GET() {
  const identity = await getRequestIdentity();
  const status = await getMonthlyWheelStatus({
    userId: identity.user?.id ?? null,
    guestToken: identity.guestToken,
  });
  return NextResponse.json(status);
}
