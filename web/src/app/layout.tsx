import type { Metadata, Viewport } from "next";
import { Inter, Lora } from "next/font/google";
import "./globals.css";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { GoogleAnalytics } from "@/components/GoogleAnalytics";
import { AnalyticsConsentBeacon } from "@/components/AnalyticsConsentBeacon";
import { FirstVisitTour } from "@/components/FirstVisitTour";
import { StaticDemoFetchShim } from "@/components/StaticDemoFetchShim";
import { STATIC_DEMO } from "@/lib/runtime-mode";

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
  title: "Jewish History Quiz — квиз по еврейской истории и Израилю",
  description:
    "Проверьте, как хорошо вы знаете еврейскую историю, культуру и Израиль. Можно сыграть 3 вопроса сразу, без регистрации.",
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
        {STATIC_DEMO ? <StaticDemoFetchShim /> : null}
        <Navbar />
        <main id="main-content" className="flex-1">{children}</main>
        <Footer />
        <GoogleAnalytics />
        <AnalyticsConsentBeacon />
        <FirstVisitTour />
      </body>
    </html>
  );
}
