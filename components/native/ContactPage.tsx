// /contact/ — the page's job: a genuine, working way to reach the site's
// owner. The form sits where the eye lands, right under the headline; the
// approved sections (what to include, what the owner cannot help with) are
// under it in the content array's order.
import { HeroTool } from "../Layout";
import { uiStringsFor } from "../../lib/ui-strings";
import ContactForm from "./ContactForm";
import { SectionsFlow } from "./PageSections";
import type { PageSection } from "./PageSections";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import type { NativeRouteProps } from "./registry";

type Cta = { label: string; href: string; primary?: boolean };
type ContactDoc = { h1: string; heroText?: string; ctas?: Cta[]; sections?: PageSection[] };

export default function ContactPage({ content, config }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
  const c = content as unknown as ContactDoc;
  const ctas = c.ctas ?? [];
  return (
    <>
      <SiteHeader config={config} language={config.language} path="/contact/" />
      <main id="main">
        <HeroTool
          id="contact-form"
          title={c.h1}
          intro={
            <>
              <p>{c.heroText}</p>
              {ctas.length ? (
                <div className="ss-hero-ctas">
                  {ctas.map((cta) => (
                    <a key={cta.href} className={cta.primary ? "ss-primary" : "ss-quiet"} href={cta.href}>
                      {cta.label}
                    </a>
                  ))}
                </div>
              ) : null}
            </>
          }
        >
          <ContactForm strings={t} />
        </HeroTool>
        <SectionsFlow sections={c.sections ?? []} />
      </main>
      <SiteFooter config={config} language={config.language} path="/contact/" />
    </>
  );
}
