import type { Metadata, Viewport } from "next";
import { Inter, Lora } from "next/font/google";
import "./globals.css";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { GoogleAnalytics } from "@/components/GoogleAnalytics";
import { AnalyticsConsentBeacon } from "@/components/AnalyticsConsentBeacon";

const inter = Inter({
  subsets: ["cyrillic", "latin"],
  variable: "--font-inter",
  display: "swap",
});

const lora = Lora({
  subsets: ["cyrillic", "latin"],
  variable: "--font-lora",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Jewish History Quest — Верифицированная история и интерактивные квесты",
  description:
    "Образовательная игровая платформа о подтверждённом вкладе еврейских исторических личностей в мировую цивилизацию: 1 200+ биографий, 3 600+ загадок, карта, спецрубрики и Quiz Night.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Keep pinch-zoom available (accessibility); iOS focus-zoom is prevented via 16px inputs in globals.css.
  themeColor: "#f9f7f2",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ru" className={`${inter.variable} ${lora.variable}`}>
      <body className="flex min-h-screen flex-col">
        <Navbar />
        <main id="main-content" className="flex-1">{children}</main>
        <Footer />
        <GoogleAnalytics />
        <AnalyticsConsentBeacon />
      </body>
    </html>
  );
}
