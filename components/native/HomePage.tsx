// / — the home: the grader first. The first screen is the frozen headline
// line and the working tool; the short answer sits directly under it with
// the page's two calls to action; the approved sections follow in the
// content array's order (steps render as steps, item sections as cards), the
// FAQ after them, and the page ends back at the tool with the tool's own
// verb. A closing-type section (prose only, no steps or items) is the
// page's ending, so it renders after the FAQ whatever order the owner gives
// the content sections.
import { Cards, Closing, Faq, HeroTool, Section, inline } from "../Layout";
import { uiStringsFor } from "../../lib/ui-strings";
import GraderTool from "./GraderTool";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import type { NativeRouteProps } from "./registry";

type Cta = { label: string; href: string; primary?: boolean };
type HomeDoc = {
  h1: string;
  heroText?: string;
  ctas?: Cta[];
  sections?: Array<{
    id: string;
    title: string;
    body?: string;
    steps?: Array<{ title: string; body: string }>;
    items?: Array<{ title: string; body: string }>;
  }>;
  faq?: Array<{ question: string; answer: string }>;
};

// The tool's own example: the acceptance profile from the plan's tool spec.
// A real mid-career paste with inline labels, so the first score shows what
// the tool is for.
const SAMPLE_PROFILE = [
  "Headline: Senior Product Manager | B2B SaaS",
  "About: 12 years building B2B products, three launched to market.",
  "Experience: Senior Product Manager at Acme, 2019–present. Led billing platform.",
  "Skills: Product strategy, Roadmapping, SQL, Pricing, A/B testing, Hiring",
].join("\n");

export default function HomePage({ content, config }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
  const c = content as unknown as HomeDoc;
  const sections = c.sections ?? [];
  const closings = sections.filter((s) => !s.steps?.length && !s.items?.length);
  const body = sections.filter((s) => s.steps?.length || s.items?.length);
  const ctas = c.ctas ?? [];
  const primaryCta = ctas.find((cta) => cta.primary) ?? ctas[0];

  return (
    <>
      <SiteHeader config={config} language={config.language} path="/" />
      <main id="main">
        <HeroTool
          id="grader"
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
          <GraderTool strings={t} sample={SAMPLE_PROFILE} />
        </HeroTool>

        {body.map((section) =>
          section.steps?.length ? (
            <Section key={section.id} id={section.id} title={section.title} lead={section.body}>
              <ol className="ss-steps">
                {section.steps.map((step) => (
                  <li key={step.title}>
                    <h3>{step.title}</h3>
                    <p>{inline(step.body)}</p>
                  </li>
                ))}
              </ol>
            </Section>
          ) : (
            <Section key={section.id} id={section.id} title={section.title} lead={section.body}>
              <Cards>
                {section.items?.map((item) => (
                  <article key={item.title} className="ss-check-card">
                    <h3>{item.title}</h3>
                    <p>{inline(item.body)}</p>
                  </article>
                ))}
              </Cards>
            </Section>
          ),
        )}

        {c.faq?.length ? (
          <Section id="faq" title={t.faqTitle}>
            <Faq items={c.faq.map((f) => ({ question: f.question, answer: f.answer, key: f.question }))} />
          </Section>
        ) : null}

        {closings.map((section) => (
          <Closing
            key={section.id}
            id={section.id}
            title={section.title}
            line={section.body}
            action={primaryCta ? <a href="#grader">{primaryCta.label}</a> : undefined}
          />
        ))}
      </main>
      <SiteFooter config={config} language={config.language} path="/" />
    </>
  );
}
