"use client";

import { usePathname } from "next/navigation";
import { Footer } from "@/components/Footer";

export function SiteFooter() {
  const pathname = usePathname();
  if (/^\/quiz-night\/(play|screen)(\/|$)/.test(pathname)) return null;
  return <Footer />;
}
