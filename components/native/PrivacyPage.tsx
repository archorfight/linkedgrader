// /privacy/ — the approved privacy policy on the site's own chrome. The
// sections render once, in the content array's order.
import { Section } from "../Layout";
import { SectionsFlow } from "./PageSections";
import type { PageSection } from "./PageSections";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import type { NativeRouteProps } from "./registry";

type Doc = { title?: string; h1?: string; heroText?: string; sections?: PageSection[] };

export default function PrivacyPage({ content, config }: NativeRouteProps) {
  const c = content as unknown as Doc;
  const h1 = c.h1 ?? c.title?.split(" — ")[0] ?? "Privacy Policy";
  return (
    <>
      <SiteHeader config={config} language={config.language} path="/privacy/" />
      <main id="main">
        <Section level={1} title={h1} lead={c.heroText} />
        <SectionsFlow sections={c.sections ?? []} />
      </main>
      <SiteFooter config={config} language={config.language} path="/privacy/" />
    </>
  );
}
