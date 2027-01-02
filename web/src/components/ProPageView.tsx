"use client";

import { useEffect } from "react";
import { gaEvent } from "@/lib/gtag";

export function ProPageView() {
  useEffect(() => {
    gaEvent("pro_page_viewed");
  }, []);
  return null;
}
