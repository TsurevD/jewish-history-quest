import type { Metadata, Viewport } from "next";
import { Inter, Lora } from "next/font/google";
import "./globals.css";
import { Navbar } from "@/components/Navbar";
import { SiteFooter } from "@/components/SiteFooter";
import { PwaRegister } from "@/components/PwaRegister";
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
  applicationName: "Jewish History Quiz",
  appleWebApp: {
    capable: true,
    title: "Jewish History Quiz",
    statusBarStyle: "default",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // Keep pinch-zoom available (accessibility); iOS focus-zoom is prevented via 16px inputs in globals.css.
  themeColor: "#132030",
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
        <PwaRegister />
        <Navbar />
        <main id="main-content" className="flex-1">{children}</main>
        <SiteFooter />
        <GoogleAnalytics />
        <AnalyticsConsentBeacon />
        <FirstVisitTour />
      </body>
    </html>
  );
}
