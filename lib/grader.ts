// LinkedGrader's scoring engine — pure, deterministic, no dependencies.
//
// The free score runs entirely in the visitor's browser: it parses pasted
// LinkedIn profile text into headline / About / experience / skills, scores
// each section 0–100 against public weighted rules, and ranks the fixes that
// most improve recruiter search visibility. Fix lines are keyed, not written
// here — the tool renders their wording from lib/ui-strings.ts so the words
// a visitor reads stay in one place.

export type SectionKey = "headline" | "about" | "experience" | "skills";
export type Verdict = "strong" | "fair" | "thin" | "missing";
export type FixSeverity = "must" | "next" | "polish";

export type GraderFix = {
  severity: FixSeverity;
  section: SectionKey;
  /** Stable id; the sentence lives in lib/ui-strings.ts (fix_<id with - > _). */
  key: string;
  values?: Record<string, string | number>;
};

export type GraderSubscore = {
  section: SectionKey;
  score: number;
  weight: number;
  verdict: Verdict;
};

export type GraderReport = {
  ok: true;
  total: number;
  subscores: GraderSubscore[];
  fixes: GraderFix[];
  fields: Record<SectionKey, { found: boolean; chars: number; roles: number; bullets: number; skills: number }>;
  inputChars: number;
  thin: boolean;
  keywordNote: boolean;
};

export type GraderFailure = { ok: false; code: "empty" | "not_profile" };
export type GraderResult = GraderReport | GraderFailure;

export const SECTION_WEIGHTS: Record<SectionKey, number> = {
  headline: 25,
  about: 25,
  experience: 30,
  skills: 20,
};

const ROLE_WORDS =
  /\b(engineer|engineering|developer|development|manager|management|designer|design|analyst|analytics|marketer|marketing|consultant|consulting|architect|recruiter|recruiting|director|founder|co[-\s]?founder|lead|specialist|coordinator|accountant|accounting|writer|editor|scientist|researcher|nurse|teacher|professor|sales|product|project|program|data|devops|finance|financial|operations|strategy|strategist|attorney|lawyer|paralegal|pharmacist|dentist|therapist|electrician|plumber|mechanic|driver|chef|barista|photographer|journalist|producer|artist|musician|librarian|translator|underwriter|auditor|actuary|economist|statistician|administrator|assistant|secretary|receptionist|technician|mechanic|operator|welder|carpenter)\b/i;

const CREDENTIALS = /\b(pmp|cpa|cfa|cisa|cism|cissp|phd|mba|md|esq|rn|cpa|cpc|csm|safe|aws|gcp|azure|scrum master|six sigma|shrm|phr|ccna|ccnp)\b/i;

const HEADING =
  /^(about(\s+me)?|summary|profile\s+summary|experience|work\s+experience|employment|employment\s+history|professional\s+experience|skills(\s*&\s*endorsements)?|education|certifications|licenses\s*&\s*certifications|projects|volunteering|awards|honors\s*&\s*awards|publications|courses|interests|languages|recommendations)\s*:?\s*$/i;

const INLINE_LABEL =
  /^(headline|about(\s+me)?|summary|profile\s+summary|experience|work\s+experience|employment(\s+history)?|professional\s+experience|skills(\s*(&|and)\s*endorsements)?)\s*:\s+/i;

const DATE_RANGE =
  /(((19|20)\d{2})\s*(–|—|-|to|until)\s*((19|20)\d{2}|present|current|now)|(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|jun(e)?|jul(y)?|aug(ust)?|sep(t|tember)?|oct(ober)?|nov(ember)?|dec(ember)?)\.?\s*((19|20)\d{2})\s*(–|—|-|to)?\s*((19|20)\d{2}|present)?|present\s*day|\bpresent\b)/i;

const BULLET_START = /^\s*([•‣▪◦·*\-–—]|\d+[.)])\s+/;
const RESULT_NUMBER = /(\d+\s*%|\$\s?\d|\b\d+\+?\s*(years?|yrs?|customers?|users?|clients?|people|employees?|teams?|members?|countries|markets|projects?|accounts?|students?|patients?|stores?|products?)\b|\b[x×]\s?\d+|\d+\s*(k|m|million|billion)\b)/i;

const URL_ONLY = /^(https?:\/\/\S+|www\.\S+)$/i;

type Parsed = {
  headline: string;
  about: string;
  experience: string;
  skills: string;
  roles: number;
  bullets: number;
  numberedBullets: number;
  skillCount: number;
  aboutFoundExplicitly: boolean;
  experienceFound: boolean;
  skillsFound: boolean;
};

function clampScore(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function paragraphsOf(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
}

export function parseProfile(raw: string): Parsed {
  const text = raw.replace(/\r\n?/g, "\n").trim();
  const lines = text.split("\n");

  let headline = "";
  let about = "";
  let experience = "";
  let skills = "";
  let aboutFoundExplicitly = false;
  let experienceFound = false;
  let skillsFound = false;

  let current: "free" | "about" | "experience" | "skills" | "other" = "free";
  const free: string[] = [];
  const buckets: Record<string, string[]> = { about: [], experience: [], skills: [], other: [], free: [] };

  for (const lineRaw of lines) {
    const line = lineRaw.trim();
    if (line.length > 0 && line.length <= 48 && HEADING.test(line)) {
      const key = /^(about|summary)/i.test(line)
        ? "about"
        : /^(experience|work\s|employment|professional\s)/i.test(line)
          ? "experience"
          : /^skills/i.test(line)
            ? "skills"
            : "other";
      current = key;
      if (key === "about") aboutFoundExplicitly = true;
      if (key === "experience") experienceFound = true;
      if (key === "skills") skillsFound = true;
      continue;
    }
    // Inline labels pasted from LinkedIn's edit fields ("Headline: …",
    // "About: …", "Experience: …", "Skills: …") route the rest of the line
    // into that section and switch the current bucket, like a heading does.
    const inlineLabel = INLINE_LABEL.exec(line);
    if (inlineLabel) {
      const label = inlineLabel[1].toLowerCase();
      const rest = line.slice(inlineLabel[0].length).trim();
      if (/^head/.test(label)) {
        if (!headline) headline = rest;
        continue;
      }
      if (/^(about|summary)/.test(label)) {
        current = "about";
        aboutFoundExplicitly = true;
      } else if (/^(experience|work\s|employment|professional\s)/.test(label)) {
        current = "experience";
        experienceFound = true;
      } else if (/^skills/.test(label)) {
        current = "skills";
        skillsFound = true;
      } else {
        current = "other";
      }
      if (rest.length > 0) buckets[current].push(rest);
      continue;
    }
    if (line.length === 0) {
      // Paragraph breaks survive inside the About bucket so the paragraphs
      // check scores a real multi-paragraph About instead of always flagging
      // one_paragraph; the other buckets re-join lines, so empty ones are noise.
      if (current === "about") buckets.about.push("");
      continue;
    }
    buckets[current].push(line);
  }

  // Headline: the first substantial line before any recognized heading (a
  // short name line alone is skipped in favour of the next title line).
  const pre = buckets.free.length > 0 ? buckets.free : lines.filter((l) => l.trim().length > 0);
  const preLines = pre.map((l) => l.trim()).filter((l) => l.length > 0);
  if (!headline) headline = preLines.find((l) => l.length >= 24) ?? preLines[0] ?? "";

  // About fallback: no About/Summary heading, but real paragraphs sit between
  // the headline and the first recognized heading — read them as the About.
  // Only for fully unstructured pastes: once any section label was seen, a
  // missing About is a real missing section, not an unlabeled one.
  if (!aboutFoundExplicitly && !experienceFound && !skillsFound) {
    const afterHeadline = preLines.slice(preLines.indexOf(headline) + 1);
    const joined = afterHeadline.join("\n");
    if (joined.length >= 200) {
      about = joined;
      buckets.about = afterHeadline;
    }
  } else {
    about = buckets.about.join("\n");
  }

  experience = buckets.experience.join("\n");
  skills = buckets.skills.join("\n");

  // Experience structure: date-range lines are roles; bullet-like lines are
  // bullets, and the ones carrying numbers are the results recruiters weigh.
  const expLines = buckets.experience.length > 0 ? buckets.experience : lines;
  let roles = 0;
  let bullets = 0;
  let numberedBullets = 0;
  for (const line of expLines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (DATE_RANGE.test(trimmed) && trimmed.length < 120) roles += 1;
    if (BULLET_START.test(trimmed) || (RESULT_NUMBER.test(trimmed) && trimmed.length > 40)) {
      bullets += 1;
      if (RESULT_NUMBER.test(trimmed)) numberedBullets += 1;
    }
  }

  // Skills: comma / bullet / slash separated tokens under the Skills heading.
  let skillCount = 0;
  if (skillsFound) {
    const seen = new Set<string>();
    for (const token of skills.split(/[,;•|/\n]/)) {
      const value = token.trim().replace(/\s+/g, " ").toLowerCase();
      if (value.length >= 2 && value.length <= 40 && !seen.has(value)) seen.add(value);
    }
    skillCount = seen.size;
  }

  return {
    headline,
    about,
    experience,
    skills,
    roles,
    bullets,
    numberedBullets,
    skillCount,
    aboutFoundExplicitly,
    experienceFound,
    skillsFound,
  };
}

function scoreHeadline(parsed: Parsed, fixes: GraderFix[]): number {
  const value = parsed.headline.trim();
  if (!value) {
    fixes.push({ severity: "must", section: "headline", key: "missing" });
    return 0;
  }
  let score = 30;
  const len = value.length;
  if (len >= 40 && len <= 120) score += 25;
  else if ((len >= 20 && len < 40) || (len > 120 && len <= 180)) score += 12;
  else score += 4;
  if (len < 40) fixes.push({ severity: "next", section: "headline", key: "short" });
  if (len > 120) fixes.push({ severity: "polish", section: "headline", key: "long" });
  if (/[|•·–—]| at /.test(value)) score += 15;
  else fixes.push({ severity: "polish", section: "headline", key: "no_separator" });
  if (ROLE_WORDS.test(value)) score += 15;
  else fixes.push({ severity: "next", section: "headline", key: "no_role" });
  if (/\d|%/.test(value) || CREDENTIALS.test(value)) score += 15;
  else fixes.push({ severity: "polish", section: "headline", key: "no_number" });
  return clampScore(score);
}

function scoreAbout(parsed: Parsed, fixes: GraderFix[]): number {
  const value = parsed.about.trim();
  if (!value) {
    fixes.push({ severity: "must", section: "about", key: "missing" });
    return 0;
  }
  let score = 25;
  const len = value.length;
  if (len >= 400) score += 30;
  else if (len >= 150) score += 20;
  else fixes.push({ severity: "must", section: "about", key: "short" });
  const paras = paragraphsOf(value);
  if (paras.length >= 3) score += 15;
  else if (paras.length === 2) score += 8;
  else fixes.push({ severity: "polish", section: "about", key: "one_paragraph" });
  if (/\b(i|i'm|i've|i'm|i am|my|me)\b/i.test(value)) score += 10;
  else fixes.push({ severity: "polish", section: "about", key: "not_first_person" });
  if (RESULT_NUMBER.test(value)) score += 15;
  else fixes.push({ severity: "next", section: "about", key: "no_results" });
  return clampScore(score);
}

function scoreExperience(parsed: Parsed, fixes: GraderFix[]): number {
  if (!parsed.experienceFound || (!parsed.roles && !parsed.bullets && !parsed.experience.trim())) {
    fixes.push({ severity: "must", section: "experience", key: "missing" });
    return 0;
  }
  let score = 20;
  if (parsed.roles >= 2) {
    score += 35;
  } else if (parsed.roles === 1) {
    score += 15;
    fixes.push({ severity: "next", section: "experience", key: "one_role" });
  }
  if (parsed.bullets >= Math.max(2, parsed.roles)) score += 20;
  else fixes.push({ severity: "next", section: "experience", key: "no_bullets" });
  if (parsed.numberedBullets >= 2) score += 25;
  else if (parsed.numberedBullets === 1) score += 10;
  else fixes.push({ severity: "next", section: "experience", key: "bullets_no_numbers" });
  return clampScore(score);
}

function scoreSkills(parsed: Parsed, fixes: GraderFix[]): number {
  if (!parsed.skillsFound) {
    fixes.push({ severity: "must", section: "skills", key: "missing" });
    return 0;
  }
  const count = parsed.skillCount;
  let score: number;
  if (count === 0) score = 10;
  else if (count <= 4) score = 35;
  else if (count <= 7) score = 60;
  else if (count <= 15) score = 85;
  else if (count <= 25) score = 75;
  else score = 65;
  if (count > 0 && count <= 4) {
    fixes.push({ severity: "must", section: "skills", key: "thin", values: { count } });
  } else if (count > 25) {
    fixes.push({ severity: "polish", section: "skills", key: "many", values: { count } });
  }
  return clampScore(score);
}

const SEVERITY_ORDER: Record<FixSeverity, number> = { must: 0, next: 1, polish: 2 };
const SECTION_ORDER: Record<SectionKey, number> = { headline: 0, about: 1, experience: 2, skills: 3 };

/**
 * Grade pasted profile text. Errors only for what truly cannot be scored:
 * an empty box, or a pasted URL instead of profile text. Everything else —
 * a thin paste, an unusual layout — still gets its honest score.
 */
export function gradeProfile(raw: string): GraderResult {
  const text = (raw ?? "").replace(/\r\n?/g, "\n").trim();

  if (text.replace(/\s/g, "").length < 3) {
    return { ok: false, code: "empty" };
  }

  const wordCount = text.split(/\s+/).length;
  const looksLikeUrl = URL_ONLY.test(text) || (/(https?:\/\/|www\.)/i.test(text) && wordCount <= 12);
  if (looksLikeUrl) {
    return { ok: false, code: "not_profile" };
  }

  const parsed = parseProfile(text);
  const fixes: GraderFix[] = [];
  const headline = scoreHeadline(parsed, fixes);
  const about = scoreAbout(parsed, fixes);
  const experience = scoreExperience(parsed, fixes);
  const skills = scoreSkills(parsed, fixes);

  fixes.sort(
    (a, b) =>
      SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
      SECTION_ORDER[a.section] - SECTION_ORDER[b.section],
  );

  const total = clampScore(
    Math.round(
      (headline * SECTION_WEIGHTS.headline +
        about * SECTION_WEIGHTS.about +
        experience * SECTION_WEIGHTS.experience +
        skills * SECTION_WEIGHTS.skills) /
        100,
    ),
  );

  const subscores: GraderSubscore[] = [
    { section: "headline", score: headline, weight: SECTION_WEIGHTS.headline, verdict: verdictOf(headline) },
    { section: "about", score: about, weight: SECTION_WEIGHTS.about, verdict: verdictOf(about) },
    { section: "experience", score: experience, weight: SECTION_WEIGHTS.experience, verdict: verdictOf(experience) },
    { section: "skills", score: skills, weight: SECTION_WEIGHTS.skills, verdict: verdictOf(skills) },
  ];

  const keywordNote =
    !ROLE_WORDS.test(parsed.headline) && !ROLE_WORDS.test(parsed.about) && (parsed.headline.length > 0 || parsed.about.length > 0);

  const inputChars = text.length;

  return {
    ok: true,
    total,
    subscores,
    fixes,
    fields: {
      headline: { found: parsed.headline.length > 0, chars: parsed.headline.length, roles: 0, bullets: 0, skills: 0 },
      about: { found: parsed.about.length > 0, chars: parsed.about.length, roles: 0, bullets: 0, skills: 0 },
      experience: {
        found: parsed.experienceFound,
        chars: parsed.experience.length,
        roles: parsed.roles,
        bullets: parsed.bullets,
        skills: 0,
      },
      skills: {
        found: parsed.skillsFound,
        chars: parsed.skills.length,
        roles: 0,
        bullets: 0,
        skills: parsed.skillCount,
      },
    },
    inputChars,
    thin: inputChars < 400,
    keywordNote,
  };
}

function verdictOf(score: number): Verdict {
  if (score >= 75) return "strong";
  if (score >= 50) return "fair";
  if (score >= 25) return "thin";
  return "missing";
}

/** Plain-text report for download / copy. Labels are passed in so the words
 * stay in ui-strings; the numbers and structure come from the engine. */
export function reportToText(report: GraderReport, labels: Record<string, string>): string {
  const lines: string[] = [];
  lines.push(labels.reportTitle ?? "Your score sheet");
  lines.push(`${labels.totalLabel ?? "Profile score"}: ${report.total} ${labels.totalOutOf ?? "of 100"}`);
  lines.push("");
  for (const sub of report.subscores) {
    lines.push(
      `${labels[`section_${sub.section}`] ?? sub.section}: ${sub.score}/100  (${formatWeight(sub.weight)})  ${labels[`verdict_${sub.verdict}`] ?? sub.verdict}`,
    );
  }
  lines.push("");
  if (report.fixes.length > 0) {
    lines.push(labels.fixesTitle ?? "Fixes, highest impact first");
    for (const fix of report.fixes) {
      lines.push(`- [${labels[`severity_${fix.severity}`] ?? fix.severity}] ${labels[`fix_${fix.section}_${fix.key}`] ?? labels[`fix_${fix.key}`] ?? fix.key}`);
    }
  } else {
    lines.push(labels.fixesNone ?? "No fixes found — a strong profile.");
  }
  if (report.keywordNote) lines.push("");
  if (report.keywordNote) lines.push(labels.keywordNote ?? "");
  return lines.join("\n");
}

function formatWeight(weight: number): string {
  return `${weight}%`;
}
