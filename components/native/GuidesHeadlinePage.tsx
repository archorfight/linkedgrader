// /guides/headline/ — the approved solution page for the secondary keyword
// "linkedin headline examples" (strategy: it feeds the score-and-revise loop
// the supporting job "write a good headline" names). A content page in the
// same family as /pricing/: same chrome, type, palette and section kit; it
// renders the frozen copy in content/guides-headline.json as it stands and
// hands the reader to the free grader. No tool, no sign-in, no price here.
import { Fragment, type ReactNode } from "react";

import { Cards, Closing, Faq, Section, inline } from "../Layout";
import { uiStringsFor } from "../../lib/ui-strings";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import type { NativeRouteProps } from "./registry";

type Cta = { label?: string; href?: string; primary?: boolean };
type GuideItem = { title?: string; body?: string };
type GuideSection = { id?: string; title?: string; body?: string; more?: string[]; items?: GuideItem[] };
type GuideFaq = { question?: string; answer?: string };
type GuideClosing = { title?: string; line?: string; label?: string };
type GuideDoc = {
  h1?: string;
  heroText?: string;
  ctas?: Cta[];
  sections?: GuideSection[];
  faq?: GuideFaq[];
  closing?: GuideClosing;
};

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

// The copy's own markup beyond inline()'s markdown links: **emphasis** runs.
function rich(text: string): ReactNode {
  if (!text.includes("**")) return inline(text);
  return text.split(/\*\*(.+?)\*\*/g).map((part, index) =>
    index % 2 === 1 ? (
      <strong key={index}>{inline(part)}</strong>
    ) : (
      <Fragment key={index}>{inline(part)}</Fragment>
    ),
  );
}

// One role group's example headlines: an ordered list numbered from the
// copy's own first number, the role words before the first bar set bold so
// each line scans as role | proof | value.
function Examples({ item }: { item: GuideItem }) {
  const lines = (item.body ?? "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const parsed = lines.map((line) => {
    const match = line.match(/^(\d+)\.\s*(.*)$/);
    return match ? { start: Number(match[1]), text: match[2] } : { start: undefined, text: line };
  });
  const start = parsed.find((line) => line.start !== undefined)?.start ?? 1;
  return (
    <article className="ss-check-card">
      <h3>{item.title}</h3>
      <ol className="ss-points" start={start} style={{ counterReset: `ss-point ${start - 1}` }}>
        {parsed.map((line, index) => {
          const bar = line.text.indexOf(" | ");
          return (
            <li key={index}>
              <div className="ss-point">
                {bar > 0 ? (
                  <>
                    <strong className="ss-point-title">{line.text.slice(0, bar)}</strong>
                    <span>{inline(line.text.slice(bar + 1))}</span>
                  </>
                ) : (
                  <span>{inline(line.text)}</span>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </article>
  );
}

function ProseCard({ item }: { item: GuideItem }) {
  return (
    <article className="ss-check-card">
      <h3>{item.title}</h3>
      {(item.body ?? "")
        .split(/\n+/)
        .filter((para) => para.trim())
        .map((para, index) => (
          <p key={index}>{rich(para)}</p>
        ))}
    </article>
  );
}

export default function GuidesHeadlinePage({ route, content, config }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
  const doc = content as unknown as GuideDoc;
  const primary = doc.ctas?.find((cta) => cta.primary) ?? doc.ctas?.[0];
  return (
    <>
      <SiteHeader config={config} language={config.language} />
      <main id="main">
        <Section level={1} title={doc.h1} id="headline-examples" lead={doc.heroText}>
          {primary ? (
            <div className="ss-hero-ctas">
              <a className={primary.primary ? "ss-primary" : "ss-quiet"} href={primary.href ?? "/"}>
                {primary.label}
              </a>
            </div>
          ) : null}
        </Section>
        {(doc.sections ?? []).map((section) => (
          <Section key={section.id} id={section.id} title={section.title} lead={section.body}>
            {section.more?.map((para, index) => (
              <p key={`more-${index}`}>{rich(para)}</p>
            ))}
            {section.items?.length ? (
              <Cards>
                {section.items.map((item, index) =>
                  section.id === "examples" ? (
                    <Examples key={item.title ?? index} item={item} />
                  ) : (
                    <ProseCard key={item.title ?? index} item={item} />
                  ),
                )}
              </Cards>
            ) : null}
          </Section>
        ))}
        {doc.faq?.length ? (
          <Section id="faq" title={t.faqTitle}>
            <Faq items={doc.faq.map((entry) => ({ question: entry.question, answer: entry.answer }))} />
            {route.lastModified ? (
              <p className="ss-updated">
                Page updated <time dateTime={route.lastModified}>{formatDate(route.lastModified)}</time>.
              </p>
            ) : null}
          </Section>
        ) : null}
        <Closing
          id="start"
          title={doc.closing?.title ?? "Score your headline before a recruiter does"}
          line={
            doc.closing?.line ??
            "Paste your profile into the free grader and get a 0–100 score with your three priority fixes — free, no sign-up, nothing leaves your device."
          }
          action={
            <a className="ss-primary" href={primary?.href ?? "/"}>
              {doc.closing?.label ?? primary?.label ?? "Score my headline free"}
            </a>
          }
        />
      </main>
      <SiteFooter config={config} language={config.language} />
    </>
  );
}
