"use client";

import { useEffect } from "react";
import { installStaticDemoFetch } from "@/lib/static-demo/client-api";

if (typeof window !== "undefined" && process.env.NEXT_PUBLIC_STATIC_DEMO === "1") {
  installStaticDemoFetch();
}

export function StaticDemoFetchShim() {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_STATIC_DEMO === "1") installStaticDemoFetch();
  }, []);
  return null;
}
