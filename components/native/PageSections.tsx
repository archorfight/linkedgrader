// The approved sections of a content page, rendered once, in the content
// array's order: the owner reorders sections from the Studio and this flow
// follows — nothing here is placed by id. A section renders its body
// paragraphs when it has them and its items as points when it has them.
import { Points, Section, inline } from "../Layout";

export type PageSection = {
  id: string;
  title: string;
  body?: string;
  items?: Array<{ title: string; body: string }>;
};

export function SectionsFlow({ sections }: { sections: readonly PageSection[] }) {
  return (
    <>
      {sections.map((section) => (
        <Section key={section.id} id={section.id} title={section.title}>
          {section.body ? <p>{inline(section.body)}</p> : null}
          {section.items?.length ? (
            <Points
              items={section.items.map((item) => ({ title: item.title, text: item.body, key: item.title }))}
            />
          ) : null}
        </Section>
      ))}
    </>
  );
}
