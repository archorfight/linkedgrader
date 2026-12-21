"use client";

// The owner's analytics and ad tags, from lib/site-config.json "analyticsTags"
// (Shipsite keeps it current). Rendered in the root layout; the component
// itself renders nothing — in a production build's useEffect it appends each
// configured tag to document.head, so preview and local builds measure
// nothing and the static export stays self-contained.
//
// Every tag's vendor bootstrap is ordinary code here (never script text), and
// the only addresses in this file are the vendors' own loaders:
//   googletagmanager.com (GA4 gtag.js and GTM gtm.js), clarity.ms,
//   static.cloudflareinsights.com, and analyticsTags.plausible.src
// (read from the config, never written).
import { useEffect } from "react";
import siteConfig from "../lib/site-config.json";

type AnalyticsTagsConfig = {
  ga4?: string;
  gtm?: string;
  clarity?: string;
  cloudflare?: string;
  plausible?: { src?: string; domain?: string };
};

// The vendor bootstrap objects gtag/GTM/Clarity hang off window.
type MeasureWindow = Window & {
    dataLayer?: unknown[];
    clarity?: ((...args: unknown[]) => void) & { q?: unknown[] };
    gtag?: (...args: unknown[]) => void;
  };

function scriptOnce(src: string, attrs?: Record<string, string>): HTMLScriptElement | null {
  const existing = document.head.querySelector<HTMLScriptElement>(`script[src="${src}"]`);
  if (existing) return null; // never duplicate a tag
  const script = document.createElement("script");
  script.src = src;
  script.async = true;
  // Vendor attributes go on before the append: an async script may run as
  // soon as it lands, and it reads these at execution time.
  for (const [name, value] of Object.entries(attrs ?? {})) script.setAttribute(name, value);
  document.head.appendChild(script);
  return script;
}

export default function AnalyticsTags() {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_BUILD_ENV !== "production") return;
    const tags = (siteConfig as { analyticsTags?: AnalyticsTagsConfig }).analyticsTags;
    if (!tags) return;
    const win = window as MeasureWindow;

    if (typeof tags.ga4 === "string" && tags.ga4) {
      win.dataLayer = win.dataLayer || [];
      win.gtag = function gtag() {
        // eslint-disable-next-line prefer-rest-params
        win.dataLayer!.push(arguments);
      };
      win.gtag("js", new Date());
      win.gtag("config", tags.ga4);
      scriptOnce(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(tags.ga4)}`);
    }

    if (typeof tags.gtm === "string" && tags.gtm) {
      win.dataLayer = win.dataLayer || [];
      win.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      scriptOnce(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(tags.gtm)}`);
    }

    if (typeof tags.clarity === "string" && tags.clarity) {
      win.clarity =
        win.clarity ||
        function clarity(...args: unknown[]) {
          const fn = win.clarity as ((...a: unknown[]) => void) & { q?: unknown[] };
          (fn.q = fn.q || []).push(args);
        };
      scriptOnce(`https://www.clarity.ms/tag/${encodeURIComponent(tags.clarity)}`);
    }

    if (typeof tags.cloudflare === "string" && tags.cloudflare) {
      scriptOnce("https://static.cloudflareinsights.com/beacon.min.js", {
        "data-cf-beacon": JSON.stringify({ token: tags.cloudflare }),
      });
    }

    if (tags.plausible && typeof tags.plausible.src === "string" && tags.plausible.src) {
      try {
        if (new URL(tags.plausible.src).protocol === "https:") {
          const attrs: Record<string, string> = {};
          if (typeof tags.plausible.domain === "string" && tags.plausible.domain) {
            attrs["data-domain"] = tags.plausible.domain;
          }
          scriptOnce(tags.plausible.src, attrs);
        }
      } catch {
        // An invalid configured address contributes no tag.
      }
    }
  }, []);

  return null;
}
