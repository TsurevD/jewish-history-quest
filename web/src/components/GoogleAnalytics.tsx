import Script from "next/script";
import { GA_ENABLED, GA_MEASUREMENT_ID } from "@/lib/gtag";
import { GoogleAnalyticsRouteEvents } from "@/components/GoogleAnalyticsRouteEvents";

/**
 * Google Analytics 4 for every page of the site (rendered once in the root layout).
 *
 * The gtag stub + `config` run before hydration so that events fired from React
 * effects are queued in dataLayer even if gtag.js itself is still downloading.
 * Page views: the initial one comes from `config`; client-side navigations are
 * recorded by GA4 Enhanced Measurement ("page changes based on browser history
 * events", on by default), so we do not send manual page_view events (that would
 * double-count).
 */
export function GoogleAnalytics() {
  if (!GA_ENABLED || !GA_MEASUREMENT_ID) return null;
  const id = GA_MEASUREMENT_ID;
  return (
    <>
      <Script
        id="ga4-init"
        strategy="beforeInteractive"
        dangerouslySetInnerHTML={{
          __html: `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=gtag;gtag('js',new Date());gtag('config','${id}');`,
        }}
      />
      <Script
        id="ga4-lib"
        src={`https://www.googletagmanager.com/gtag/js?id=${id}`}
        strategy="afterInteractive"
      />
      <GoogleAnalyticsRouteEvents />
    </>
  );
}
