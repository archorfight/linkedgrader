// /guides/rewrite/ — the approved guide for the secondary keyword
// "linkedin profile rewrite" (strategy: it teaches the section-by-section
// method with before/after examples, then feeds the score-and-revise loop
// through the free grader). A content page in the same family as
// /guides/headline/: same chrome, type, palette and section kit; it renders
// the frozen copy in content/guides-rewrite.json as it stands. No tool, no
// sign-in, no price here.
import { Fragment, type ReactNode } from "react";

import { Section, inline } from "../Layout";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import type { NativeRouteProps } from "./registry";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

type Cta = { label?: string; href?: string; primary?: boolean };
type GuideItem = { title?: string; body?: string };
type GuideSection = { id?: string; title?: string; body?: string; items?: GuideItem[] };
type GuideDoc = {
  h1?: string;
  heroText?: string;
  ctas?: Cta[];
  sections?: GuideSection[];
};

// The copy's own markup beyond inline()'s markdown links: **emphasis** runs.
function rich(text: string): ReactNode {
  if (!text.includes("**")) return inline(text);
  return text.split(/\*\*(.+?)\*\*/g).map((part, index) =>
    index % 2 === 1 ? <strong key={index}>{inline(part)}</strong> : <Fragment key={index}>{inline(part)}</Fragment>,
  );
}

// A before/after card's paragraphs start "Before:", "After:" or "Why it
// works:"; their own words set the prefix bold so each line scans.
function leads(label: string): string | undefined {
  const match = label.match(/^(Before:|After:|Why it works:)\s*/);
  return match?.[1];
}

// Every step and before/after card gets its own jump anchor, sluged from
// its own title ("headline-before-and-after"), so related links can land
// on the exact part instead of the top of the page.
function slug(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

function ProseCard({ item, anchorId }: { item: GuideItem; anchorId?: string }) {
  return (
    <article className="ss-check-card" id={item.title ? slug(item.title) : undefined}>
      {anchorId ? <span id={anchorId} aria-hidden="true" /> : null}
      <h3>{item.title}</h3>
      {(item.body ?? "")
        .split(/\n+/)
        .filter((para) => para.trim())
        .map((para, index) => {
          const lead = leads(para);
          return (
            <p key={index}>
              {lead ? (
                <>
                  <strong>{lead}</strong> {rich(para.slice(lead.length))}
                </>
              ) : (
                rich(para)
              )}
            </p>
          );
        })}
    </article>
  );
}

export default function GuidesRewritePage({ route, content, config }: NativeRouteProps) {
  const doc = content as unknown as GuideDoc;
  const primary = doc.ctas?.find((cta) => cta.primary) ?? doc.ctas?.[0];
  return (
    <>
      <SiteHeader config={config} language={config.language} />
      <main id="main">
        <Section level={1} title={doc.h1} id="profile-rewrite" lead={doc.heroText}>
          {primary ? (
            <div className="ss-hero-ctas">
              <a className={primary.primary ? "ss-primary" : "ss-quiet"} href={primary.href ?? "/"}>
                {primary.label}
              </a>
            </div>
          ) : null}
        </Section>
        {(doc.sections ?? []).map((section, index, all) => (
          <Section
            key={section.id}
            id={section.id}
            title={section.title}
            lead={section.items?.length ? section.body : undefined}
            className={section.items?.length ? "ss-measured" : undefined}
          >
            {section.id === "rewrite-headline" ? <span id="rewrite-steps" aria-hidden="true" /> : null}
            {section.items?.length ? (
              <div className="ss-stack">
                {section.items.map((item, index) => (
                  <ProseCard
                    key={item.title ?? index}
                    item={item}
                    anchorId={
                      section.id === "rewrite-headline" && /before and after/i.test(item.title ?? "")
                        ? "before-after"
                        : undefined
                    }
                  />
                ))}
              </div>
            ) : (
              (section.body ?? "")
                .split(/\n{2,}/)
                .filter((para) => para.trim())
                .map((para, index) => <p key={index}>{rich(para)}</p>)
            )}
            {index === all.length - 1 && route.lastModified ? (
              <p className="ss-updated">
                Page updated <time dateTime={route.lastModified}>{formatDate(route.lastModified)}</time>.
              </p>
            ) : null}
          </Section>
        ))}
      </main>
      <SiteFooter config={config} language={config.language} />
    </>
  );
}
