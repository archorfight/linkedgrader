// / — the home: the grader first. The first screen is the frozen headline
// line and the working tool, with one short hint under it; the approved
// sections follow in the content array's order — the scored-twice example
// (paste panels + movement table), item sections as cards, a table section
// for the subscore meanings — the FAQ after them, and the page ends back at
// the tool with the tool's own verb. A closing-type section (prose only, no
// blocks) is the page's ending, so it renders after the FAQ whatever order
// the owner gives the content sections.
import type { CSSProperties, ReactNode } from "react";

import { Cards, Closing, Faq, HeroTool, Section, inline } from "../Layout";
import { uiStringsFor } from "../../lib/ui-strings";
import GraderTool from "./GraderTool";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import type { NativeRouteProps } from "./registry";

type Cta = { label: string; href: string; primary?: boolean };
type HomeSection = {
  id: string;
  title: string;
  body?: string;
  afterBody?: string;
  steps?: Array<{ title: string; body: string }>;
  items?: Array<{ title: string; body: string }>;
  profiles?: Array<{ label: string; score: number; flagged?: string; text: string }>;
  table?: { head: string[]; rows: string[][] };
  image?: { src: string; alt: string; width: number; height: number; caption?: string };
};
type HomeDoc = {
  h1: string;
  heroText?: string;
  ctas?: Cta[];
  sections?: HomeSection[];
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

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

function ScoreTable({ table }: { table: NonNullable<HomeSection["table"]> }) {
  return (
    <div className="ss-scroll">
      <table>
        <thead>
          <tr>
            {table.head.map((h) => (
              <th key={h} scope="col">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row) => (
            <tr key={row.join("|")}>
              {row.map((cell, i) =>
                i === 0 ? (
                  <th key={cell} scope="row">{inline(cell)}</th>
                ) : (
                  <td key={cell}>{inline(cell)}</td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// The section's closing prose: paragraphs, and any "- " line becomes a bullet
// so the scan structure the copy asks for is what renders.
function AfterBody({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let bullets: string[] = [];
  const flush = () => {
    if (bullets.length) {
      const items = bullets;
      blocks.push(
        <ul key={`b${blocks.length}`} className="ss-points">
          {items.map((b, i) => (
            <li key={i}>{inline(b)}</li>
          ))}
        </ul>,
      );
      bullets = [];
    }
  };
  for (const line of text.split("\n")) {
    const t = line.trim();
    if (!t) continue;
    if (t.startsWith("- ")) {
      bullets.push(t.slice(2));
      continue;
    }
    flush();
    blocks.push(<p key={blocks.length}>{inline(t)}</p>);
  }
  flush();
  return <>{blocks}</>;
}

export default function HomePage({ route, content, config }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
  const c = content as unknown as HomeDoc;
  const sections = c.sections ?? [];
  const hasBlock = (s: HomeSection) =>
    Boolean(s.steps?.length || s.items?.length || s.profiles?.length || s.table);
  const closings = sections.filter((s) => !hasBlock(s));
  const body = sections.filter(hasBlock);
  const ctas = c.ctas ?? [];
  const primaryCta = ctas.find((cta) => cta.primary) ?? ctas[0];

  return (
    <>
      <SiteHeader config={config} language={config.language} />
      <main id="main">
        <HeroTool
          id="grader"
          title={c.h1}
          intro={
            <>
              {/* CTAs live inside the intro text block so the hero's text ends
                  where the section token gap starts, like every other section. */}
              <p>
                {c.heroText}
                {ctas.length ? (
                  <span className="ss-hero-ctas">
                    {ctas.map((cta) => (
                      <a key={cta.href} className={cta.primary ? "ss-primary" : "ss-quiet"} href={cta.href}>
                        {cta.label}
                      </a>
                    ))}
                  </span>
                ) : null}
              </p>
            </>
          }
        >
          <GraderTool strings={t} sample={SAMPLE_PROFILE} />
        </HeroTool>

        {body.map((section) => (
          <Section key={section.id} id={section.id} title={section.title} lead={section.body}>
            {section.profiles?.length ? (
              <div className="ss-grid" style={{ "--min": "22rem" } as CSSProperties}>
                {section.profiles.map((p) => (
                  <figure key={p.label} className="ss-paste-figure">
                    <figcaption className="ss-paste-head">
                      <strong>{p.label}</strong>
                      <span className="ss-paste-score">{p.score}/100</span>
                    </figcaption>
                    <pre>{p.text}</pre>
                    {p.flagged ? <p className="ss-paste-flag">{inline(p.flagged)}</p> : null}
                  </figure>
                ))}
              </div>
            ) : null}
            {section.table ? <ScoreTable table={section.table} /> : null}
            {section.steps?.length ? (
              <ol className="ss-steps">
                {section.steps.map((step) => (
                  <li key={step.title}>
                    <h3>{step.title}</h3>
                    <p>{inline(step.body)}</p>
                  </li>
                ))}
              </ol>
            ) : null}
            {section.items?.length ? (
              <Cards>
                {section.items.map((item) => (
                  <article key={item.title} className="ss-check-card">
                    <h3>{item.title}</h3>
                    <p>{inline(item.body)}</p>
                  </article>
                ))}
              </Cards>
            ) : null}
            {section.image ? (
              <figure className="ss-sheet-figure">
                <img
                  src={section.image.src}
                  alt={section.image.alt}
                  width={section.image.width}
                  height={section.image.height}
                  loading="lazy"
                />
                {section.image.caption ? <figcaption>{inline(section.image.caption)}</figcaption> : null}
              </figure>
            ) : null}
            {section.afterBody ? <AfterBody text={section.afterBody} /> : null}
          </Section>
        ))}

        {c.faq?.length ? (
          <Section id="faq" title={t.faqTitle}>
            <Faq items={c.faq.map((f) => ({ question: f.question, answer: f.answer, key: f.question }))} />
            {route.lastModified ? (
              <p className="ss-updated">
                Page updated{" "}
                <time dateTime={route.lastModified}>{formatDate(route.lastModified)}</time>.
              </p>
            ) : null}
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
      <SiteFooter config={config} language={config.language} />
    </>
  );
}
