// /pricing/ — the conventional, scannable pricing page: the plans side by
// side, the comparison table, then the billing questions. Selling is paused
// for this launch (publicSalesAllowed: false), so the page sells nothing
// yet: no buy buttons, no offers — the plans, their one-time prices,
// and the way into the free tool. When the owner turns sales on, each paid
// card takes its own buy link straight to that plan's hosted checkout,
// led by the entry offer.
//
// Sections render in the content array's order, by shape: a table section
// renders the comparison, an items section renders plan cards, and the last
// prose section carries the FAQ list.
import { Cards, Faq, Section, inline } from "../Layout";
import { formatMessage, uiStringsFor } from "../../lib/ui-strings";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import type { NativeRouteProps } from "./registry";

type Cta = { label: string; href: string; primary?: boolean };
type PlanTable = {
  caption?: string;
  columns: string[];
  rows: Array<{ cells: string[] }>;
  lastCheckedAt?: string;
};
type PricingDoc = {
  h1: string;
  heroText?: string;
  ctas?: Cta[];
  sections?: Array<{
    id: string;
    title: string;
    body?: string;
    items?: Array<{ title: string; body: string }>;
    table?: PlanTable;
  }>;
  faq?: Array<{ question: string; answer: string }>;
};

export default function PricingPage({ content, config }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
  const c = content as unknown as PricingDoc;
  const sections = c.sections ?? [];
  const faq = c.faq ?? [];
  const ctas = c.ctas ?? [];

  return (
    <>
      <SiteHeader config={config} language={config.language} />
      <main id="main">
        <Section level={1} title={c.h1} lead={c.heroText}>
          {ctas.length ? (
            <div className="ss-hero-ctas">
              {ctas.map((cta) => (
                <a key={cta.href} className={cta.primary ? "ss-primary" : "ss-quiet"} href={cta.href}>
                  {cta.label}
                </a>
              ))}
            </div>
          ) : null}
        </Section>

        {sections.map((section, index) => {
          if (section.table) {
            const table = section.table;
            return (
              <Section key={section.id} id={section.id} title={section.title}>
                {table.lastCheckedAt ? (
                  <p className="ss-field-help">
                    <time dateTime={table.lastCheckedAt}>
                      {formatMessage(t.tableChecked, { date: table.lastCheckedAt })}
                    </time>
                  </p>
                ) : null}
                {/* .ss-scroll keeps the plan columns at their natural width on
                    narrow screens (the "Full Rewrite" header stays on one
                    line and the table scrolls instead of crushing cells). */}
                <div className="ss-scroll">
                <table>
                  {table.caption ? <caption>{table.caption}</caption> : null}
                  <thead>
                    <tr>
                      <th scope="col">
                        <span className="ss-table-corner" aria-hidden="true" />
                      </th>
                      {table.columns.map((col) => (
                        <th scope="col" key={col} className="ss-plan-col">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {table.rows.map((row) => (
                      <tr key={row.cells[0]}>
                        <th scope="row">{row.cells[0]}</th>
                        {row.cells.slice(1).map((cell, cellIndex) => (
                          <td key={cellIndex}>{inline(cell)}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              </Section>
            );
          }
          if (section.items?.length) {
            return (
              <Section key={section.id} id={section.id} title={section.title} lead={section.body}>
                <Cards className="ss-plan-stack">
                  {section.items.map((item) => (
                    <article
                      key={item.title}
                      className="ss-plan-card"
                      data-featured={/best value/i.test(item.body) ? "" : undefined}
                    >
                      <h3>{item.title}</h3>
                      <p>{inline(item.body)}</p>
                    </article>
                  ))}
                </Cards>
              </Section>
            );
          }
          const isLast = index === sections.length - 1;
          if (isLast && faq.length) {
            // The last prose section is the billing questions: its approved
            // heading and lead carry the FAQ list. Nothing renders after it.
            return (
              <Section key={section.id} id={section.id} title={section.title} lead={section.body}>
                <Faq items={faq.map((item) => ({ question: item.question, answer: item.answer, key: item.question }))} />
              </Section>
            );
          }
          return (
            <Section key={section.id} id={section.id} title={section.title}>
              {section.body ? <p>{inline(section.body)}</p> : null}
            </Section>
          );
        })}
      </main>
      <SiteFooter config={config} language={config.language} />
    </>
  );
}
