"use client";

// The site's own chrome: the header row and the footer every page renders.
//
// Composed from the layout kit's Header and Footer (the platform's geometry:
// the brand at the left, links in one grouped row, one drawer when the row
// is too narrow) with this site's config and its own strings. The brand is
// the way home, so the kit folds a nav link that repeats it out of the row.
// aria-current comes from the router's pathname, so a page passes nothing;
// currentPath is accepted as an optional override for kit callers.
// This launch is free-first: no accounts and no selling yet, so the chrome
// renders neither the account controls nor a buy button. When the owner
// turns them on, the account controls take the header's right end after the
// links, and the same controls join the drawer's list.
import { usePathname } from "next/navigation";
import { Brand, Footer, Header } from "../Layout";
import { uiStringsFor } from "../../lib/ui-strings";
import type { SiteConfig } from "../../lib/site-config";

type ChromeProps = { config: SiteConfig; language: string; currentPath?: string };

// usePathname's trailing slash follows next.config's trailingSlash setting,
// while config hrefs always carry theirs: compare both with slashes removed.
function normalize(path: string): string {
  const trimmed = path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path;
  return trimmed || "/";
}

export function SiteHeader({ config, language, currentPath }: ChromeProps) {
  const t = uiStringsFor(language);
  const pathname = usePathname();
  const current = normalize(currentPath ?? pathname ?? "");
  const links = config.nav.map((link) => (
    <a
      key={link.href}
      className="ss-nav-link"
      href={link.href}
      aria-current={normalize(link.href) === current ? "page" : undefined}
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
          <Brand name={config.brandName} logo={config.brandLogo ? <img src={config.brandLogo} alt="" width={28} height={28} /> : null} />
        }
        links={links}
        menuLabel={t.menuLabel}
      />
    </>
  );
}

export function SiteFooter({ config, language, currentPath }: ChromeProps) {
  const pathname = usePathname();
  const current = normalize(currentPath ?? pathname ?? "");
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
                <a href={link.href} aria-current={normalize(link.href) === current ? "page" : undefined}>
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
