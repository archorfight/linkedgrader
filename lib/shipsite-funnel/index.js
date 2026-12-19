// Stand-in for the platform's lib/shipsite-funnel.js while its build-time emitter
// (shared/selling-funnel.ts FUNNEL_RUNTIME_SOURCE, per lib/shipsite-funnel.d.ts) is
// missing from this tree (handed to the platform team, 2026-12-19). Written to that
// interface: reports paywall_shown from [data-shipsite-paywall] and cta_click from
// [data-shipsite-cta] (moment, offer, variant, experiment), deduped per element,
// first install on a page wins. Module resolution tries the file lib/shipsite-funnel.js
// before this directory, so the platform's own file takes over as soon as the build
// writes it again — delete this folder then.
export const eventAliases = {};

const CARDS = "[data-shipsite-paywall]";
const CTAS = "[data-shipsite-cta]";

function markProps(el) {
  const props = {};
  const moment = el.getAttribute("data-shipsite-moment");
  const offer = el.getAttribute("data-shipsite-offer");
  if (moment) props.moment = moment;
  if (offer) props.offer = offer;
  const variant = el.getAttribute("data-shipsite-variant");
  if (variant) props.variant = variant;
  const experiment = el.getAttribute("data-experiment");
  if (experiment) {
    props.experiment = experiment;
    const variant2 = el.getAttribute("data-variant");
    if (variant2) props.variant = props.variant || variant2;
  }
  const product = el.getAttribute("data-product");
  if (product) props.product = product;
  return props;
}

// A 16-hex checkout reference, kept first-party so the return view (and page_view)
// can carry it even when the browser left while the CTA was reported.
function refCookie() {
  try {
    const match = document.cookie.match(/(?:^|;\s*)shipsite_ref=([0-9a-f]{16})/);
    return match ? match[1] : undefined;
  } catch { return undefined; }
}

function newRef() {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let hex = "";
  for (const byte of bytes) hex += byte.toString(16).padStart(2, "0");
  try {
    document.cookie = "shipsite_ref=" + hex + "; path=/; max-age=2592000; SameSite=Lax";
  } catch { /* the click still navigates; nothing else depends on it */ }
  return hex;
}

export function installShipsiteFunnel(track, mayReport = () => true) {
  const w = typeof window === "undefined" ? undefined : window;
  if (!w || typeof document === "undefined") return null;
  if (w.__shipsiteFunnel) return w.__shipsiteFunnel; // the first install on a page wins
  const seen = new WeakSet();

  const scan = () => {
    if (!mayReport()) return;
    for (const card of document.querySelectorAll(CARDS)) {
      if (seen.has(card)) continue;
      seen.add(card);
      const props = markProps(card);
      props.where = props.moment;
      track("paywall_shown", props);
    }
  };

  document.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target.closest(CTAS) : null;
    if (!target || !mayReport()) return;
    const props = markProps(target);
    props.where = props.moment;
    track("cta_click", props);
    if (target.hasAttribute("data-shipsite-checkout")) newRef();
  }, true);

  scan();
  // Cards can mount after the first scan (client navigation, a state change).
  let queued = false;
  const observer = new MutationObserver(() => {
    if (queued) return;
    queued = true;
    setTimeout(() => { queued = false; scan(); }, 200);
  });
  observer.observe(document.documentElement, { subtree: true, childList: true });

  const handle = { refresh: scan, ref: refCookie() };
  w.__shipsiteFunnel = handle;
  return handle;
}
