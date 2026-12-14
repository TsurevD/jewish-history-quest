"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { gaEvent, personIdFromPath } from "@/lib/gtag";

/** Route-level GA4 events (currently: opening a personality card). */
export function GoogleAnalyticsRouteEvents() {
  const pathname = usePathname();
  useEffect(() => {
    const personId = personIdFromPath(pathname);
    if (personId) gaEvent("card_opened", { person_id: personId });
  }, [pathname]);
  return null;
}
