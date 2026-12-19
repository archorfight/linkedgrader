// The words the site's own code writes, in every language the site serves.
//
// Page copy lives in content/*.json. Everything else a visitor reads comes
// from here: a tool's labels, buttons, placeholders, progress and result
// states, error messages and their fixes, aria-labels, the header's and the
// footer's own words. A component never writes a sentence inline.
//
// How a page uses it: the page (a server component) knows its language
// (the resolved locale's code, or siteConfig.language) and passes
// `uiStringsFor(language)` to its "use client" tool as a prop; the tool
// renders `t.someKey`. This module imports nothing, so a client component
// that does import it ships only these strings, never lib/site-config.json.
// A new language is then a data change: add its entry below and its pages
// under /{code}/, and no component changes.

/** Every string the site's code uses, in the primary language. */
const primary = {
  // Chrome
  skipToContent: "Skip to the tool",
  menuLabel: "Menu",
  navAria: "Main navigation",

  // Profile grader — frame and input
  scoreToolLabel: "LinkedIn profile score",
  scoreInputLabel: "Your profile text",
  scoreInputHelp:
    "Copy everything from your LinkedIn profile — headline, About, experience entries, skills — and paste it here.",
  scorePlaceholder:
    "Paste your LinkedIn profile text here — headline, About section, experience entries, skills…",
  scorePrivacy: "Scores in your browser — nothing you paste is uploaded.",

  // Profile grader — the one primary action, its states
  scoreActionReady: "Score my profile",
  scoreActionNotReady: "Paste your profile text first",
  scoreAgain: "Score again",

  // Profile grader — working state
  workingLabel: "Scoring your profile",
  stageParse: "Reading your text into headline, About, experience and skills…",
  stageCheck: "Checking each section against the weighted rules…",
  stageScore: "Adding up the subscores…",
  progressAria: "Scoring progress",
  parsedHeadlineOk: "Headline read",
  parsedAboutOk: "About read",
  parsedExperienceOk: "Experience read",
  parsedSkillsOk: "Skills read",
  parsedMissing: "Not found",

  // Profile grader — the score sheet (result)
  reportTitle: "Your score sheet",
  totalLabel: "Profile score",
  totalOutOf: "of 100",
  weightLabel: "{percent} of the total",
  subscoreHeadline: "Headline",
  subscoreAbout: "About",
  subscoreExperience: "Experience",
  subscoreSkills: "Skills",
  verdictStrong: "Solid",
  verdictFair: "Workable",
  verdictThin: "Thin",
  verdictMissing: "Missing",
  fixesTitle: "Fixes, highest impact first",
  fixMust: "Fix first",
  fixNext: "Then",
  fixPolish: "Polish",
  keywordNote:
    "Keyword check: none of the common job-title words in your headline or About appear — name your target role where recruiters search.",

  // Profile grader — fix lines, keyed by the engine's fix ids
  fix_headline_missing: "Your headline is empty or not readable. Add one line that names your role and who you help.",
  fix_headline_short:
    "Your headline is under 40 characters. Grow it to 40–120: role, specialty, and who you help, separated by | or –.",
  fix_headline_long:
    "Your headline runs past 120 characters and gets cut in search results. Tighten it to one clear line.",
  fix_headline_no_separator:
    "Break the headline into readable parts with | or – (role | specialty | proof) instead of one run-on line.",
  fix_headline_no_role:
    "The headline names no role or job-title keyword. Write the title a recruiter would search for.",
  fix_headline_no_number:
    "Add one concrete number or credential to the headline — years, company scale, or a certification.",
  fix_about_missing:
    "Your About section is missing or one line. Write 3–5 short paragraphs: what you do, one proof point, an invitation to connect.",
  fix_about_short:
    "Your About section is under 150 characters. Recruiters read the first three lines in search previews — give them substance.",
  fix_about_no_results:
    "The About section states no results. Add one or two numbers: %, $, years, or team size.",
  fix_about_not_first_person:
    "Write the About section in first person (\"I help…\"). Searchers connect with a person, not a brochure.",
  fix_about_one_paragraph:
    "Split the About section into 3 or more short paragraphs so it reads in search previews.",
  fix_experience_missing:
    "No experience entries were found. Add each role with a date range (e.g. 2021 – Present) and 2–3 bullets.",
  fix_experience_one_role:
    "Only one experience entry was found. List earlier roles too — tenure reads as depth.",
  fix_experience_no_bullets:
    "Add 2–3 bullets under each role: what you owned, what changed, what it earned.",
  fix_experience_bullets_no_numbers:
    "Most experience bullets carry no numbers. Put a %, $ or team size in at least two bullets.",
  fix_skills_missing:
    "No skills list was found. Add a Skills section — recruiter filters match on these words.",
  fix_skills_thin:
    "Only {count} skills listed. LinkedIn matches recruiter filters on skills — list at least 8–15.",
  fix_skills_many:
    "{count} skills listed. Trim to the 15 that match the roles you want, so the top ones stay credible.",

  // Profile grader — errors, reset, export
  errorEmptyTitle: "Paste your profile text first",
  errorEmpty:
    "The score box is empty. Paste the text of your LinkedIn profile, then press Score my profile.",
  errorNotProfileTitle: "That looks like a link, not a profile",
  errorNotProfile:
    "LinkedGrader scores pasted text. Open the profile on LinkedIn, copy the text, and paste it here.",
  noteShort:
    "Only {chars} characters pasted — this score uses what is there. A complete profile scores better.",
  copyFixes: "Copy fixes",
  copied: "Copied",
  copyFailed: "Copy failed — select the text manually",
  downloadReport: "Download report",
  reportFileName: "linkedgrader-report.txt",
  startOver: "Start over",
  fixesNone: "Nothing to fix from these rules — a complete, specific profile.",
  reportJsonSummary: "Score data (JSON)",

  // The one paid offer, at the result (the pricing contract's entry offer, rewrite-1)
  offerTitle: "Want the text written for you?",
  offerBullet1: "Your full LinkedIn profile rewritten as one coherent, recruiter-ready text",
  offerBullet2: "Tailored headline, About and experience bullets you can copy-paste as they are",
  offerBullet3: "One-time purchase: no subscription, no account, rewrites never expire",
  offerButton: "Rewrite my profile — $6.99",
  offerTerms: "One-time purchase — never expires.",
  offerWorkaround: "Scoring stays free — the fixes above are yours to keep.",
  rewriteCredits: "Rewrites left: {count}",

  // Sections the pages' own code writes
  faqTitle: "Frequently asked questions",
  tableChecked: "Plan facts checked {date}.",

  // Contact form
  contactEmailLabel: "Your email",
  contactEmailHelp: "The reply goes here — the owner answers within two working days.",
  contactMessageLabel: "Your message",
  contactMessageHelp: "Anything that helps the owner act on it — order email, the profile text, the page.",
  contactSubmit: "Send the message",
  contactSending: "Sending…",
  contactStored: "Message stored — the reply goes to your email.",
  contactSendFailed: "The message did not get through — try again in a minute.",
} satisfies Record<string, string>;

export type UiStringKey = keyof typeof primary;
export type UiStrings = Record<UiStringKey, string>;

/** Each secondary language, keyed by its locale code ("es", "pt"). Written
 * for that market, not translated word for word: its examples, units and
 * genres are the ones its visitors know. A key left out shows the primary
 * text, which QA reports on that locale's pages. */
const translations: Record<string, Partial<UiStrings>> = {};

/** The strings of one language, the primary text filling any key it lacks. */
export function uiStringsFor(language: string): UiStrings {
  const code = (language || "").trim().toLowerCase();
  const own = translations[code] ?? translations[code.split("-")[0]] ?? {};
  return { ...primary, ...own } as UiStrings;
}

/** Fill "{name}" slots: formatMessage(t.toolErrorTooLarge, { limit: "50 MB" }). */
export function formatMessage(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (slot, name: string) => (name in values ? String(values[name]) : slot));
}

/** A number as this language writes it (1,234.5 or 1.234,5). */
export function formatNumber(value: number, language: string, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(language || "en", options).format(value);
}

/** A price in its own currency, as this language writes it (R$ 29,90, 9,99 €). */
export function formatPrice(amount: number, currency: string, language: string): string {
  return new Intl.NumberFormat(language || "en", { style: "currency", currency }).format(amount);
}
