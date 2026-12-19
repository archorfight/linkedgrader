// The site's own chrome: the header row and the footer every page renders.
//
// Composed from the layout kit's Header and Footer (the platform's geometry:
// the brand at the left, links in one grouped row, one drawer when the row
// is too narrow) with this site's config and its own strings. The brand is
// the way home, so the kit folds a nav link that repeats it out of the row.
// When sign-in or paid plans turn on, the account area takes the header's
// right end (<AccountArea /> after the links, and <AccountArea layout="list" />
// inside the kit's drawer) — neither is rendered while selling and sign-in
// are deferred for the free-first launch.
import { Brand, Footer, Header } from "../Layout";
import { uiStringsFor } from "../../lib/ui-strings";
import type { SiteConfig } from "../../lib/site-config";

type ChromeProps = { config: SiteConfig; language: string; path: string };

export function SiteHeader({ config, language, path }: ChromeProps) {
  const t = uiStringsFor(language);
  const links = config.nav.map((link) => (
    <a
      key={link.href}
      className="ss-nav-link"
      href={link.href}
      aria-current={path === link.href ? "page" : undefined}
    >
      {link.label}
    </a>
  ));
  return (
    <>
      <a className="skip-link" href="#main">
        {t.skipToContent}
      </a>
      <Header
        brand={
          <Brand name={config.brandName} logo={config.brandLogo ?? undefined} />
        }
        links={links}
        menuLabel={t.menuLabel}
      />
    </>
  );
}

export function SiteFooter({ config, language, path }: ChromeProps) {
  const year = new Date().getFullYear();
  return (
    <Footer
      smallprint={
        <>
          <p className="ss-smallprint">{config.footerNote}</p>
          <p className="ss-smallprint">© {year} {config.brandName}</p>
        </>
      }
    >
      {(config.footerGroups ?? []).map((group) => (
        <nav key={group.title} className="ss-footer-group" aria-label={group.title}>
          <h2 className="ss-footer-group-title">{group.title}</h2>
          <ul className="ss-footer-links">
            {group.links.map((link) => (
              <li key={link.href}>
                <a href={link.href} aria-current={path === link.href ? "page" : undefined}>
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      ))}
    </Footer>
  );
}
