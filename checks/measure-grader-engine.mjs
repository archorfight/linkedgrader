// MEASURE — independent audit of LinkedGrader's scoring engine.
//
// Compiles lib/grader.ts with tsc into .cache (never shipped), runs five
// realistic pastes through it and re-derives every number the UI shows from
// the report's own parts: the weighted total, the verdict thresholds, the
// fix shape, the character count, the failure codes and determinism.
// Exits 1 when any line is out of bounds.
import { execSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const OUT = ".cache/measure-grader";
mkdirSync(OUT, { recursive: true });
execSync(
  `npx tsc --ignoreConfig lib/grader.ts --outDir ${OUT} --skipLibCheck --target es2020 --module esnext --moduleResolution bundler`,
  { stdio: ["ignore", "ignore", "inherit"] },
);
const { gradeProfile, SECTION_WEIGHTS } = await import(pathToFileURL(resolve(OUT, "grader.js")).href);

const STRONG = [
  "Headline: Senior Product Manager | B2B SaaS | Billing & Monetization",
  "About: I am a product manager with 12 years building B2B SaaS products. I led the billing platform at Acme from zero to $4M ARR and write about pricing and product-led growth. I mentor early-career PMs and hire product teams.",
  "Experience: Senior Product Manager, Acme Corp, 2019-present.",
  "- Led the billing platform used by 4,000 customers, growing ARR from $0 to $4M.",
  "- Shipped usage-based pricing with a team of 8 engineers and 2 designers.",
  "- Cut churn 18% by redesigning onboarding and dunning emails.",
  "Product Manager, Northwind, 2015-2019.",
  "- Owned checkout and payments; grew conversion 23% year over year.",
  "Skills: Product Strategy, Roadmapping, Pricing, SQL, A/B Testing, Product Analytics, Hiring, Go-to-market, B2B SaaS, Stakeholder Management",
].join("\n");

const MID = [
  "Headline: Senior Product Manager | B2B SaaS",
  "About: 12 years building B2B products, three launched to market.",
  "Experience: Senior Product Manager at Acme, 2019-present. Led billing platform.",
  "Skills: Product strategy, Roadmapping, SQL, Pricing, A/B testing, Hiring",
].join("\n");

const WEAK = "Software engineer. I like computers.";

const URL_PASTE = "https://www.linkedin.com/in/jane-doe/";

const EMPTY_PASTE = " .  ";

// A URL inside real prose (13 words): the engine scores this, it does not refuse it.
const MIXED = "Check my profile https://linkedin.com/in/a and tell me what to improve about it please";

let failed = false;
function measure(name, ok, value, unit, detail) {
  console.log(`MEASURE ${JSON.stringify({ name, ok, value, unit, detail: String(detail).slice(0, 140) })}`);
  if (!ok) failed = true;
}

const weightSum = Object.values(SECTION_WEIGHTS).reduce((a, b) => a + b, 0);
measure("weights sum", weightSum === 100, weightSum, "%", "SECTION_WEIGHTS headline+about+experience+skills");

function verdictOf(score) {
  return score >= 75 ? "strong" : score >= 50 ? "fair" : score >= 25 ? "thin" : "missing";
}

const reports = {};
for (const [name, text] of [["strong", STRONG], ["mid", MID], ["weak", WEAK], ["mixed", MIXED]]) {
  const report = gradeProfile(text);
  if (!report.ok) {
    measure(`${name} scores`, false, "error", "", `expected a report, got ${report.code}`);
    continue;
  }
  reports[name] = report;
  const weighted = Math.round(report.subscores.reduce((a, s) => a + s.score * s.weight, 0) / 100);
  measure(`${name} total formula`, report.total === weighted && report.total >= 0 && report.total <= 100, report.total, "score", `recomputed weighted total ${weighted}`);
  const inRange = report.subscores.every((s) => Number.isInteger(s.score) && s.score >= 0 && s.score <= 100);
  measure(`${name} subscores 0-100`, inRange && report.subscores.length === 4, report.subscores.map((s) => s.score).join("/"), "score", "four integer subscores");
  const verdictsOk = report.subscores.every((s) => s.verdict === verdictOf(s.score));
  measure(`${name} verdicts match thresholds`, verdictsOk, report.subscores.map((s) => s.verdict).join(","), "", "strong>=75 fair>=50 thin>=25 else missing");
  const shapeOk = report.fixes.every(
    (f) => ["must", "next", "polish"].includes(f.severity) && ["headline", "about", "experience", "skills"].includes(f.section) && typeof f.key === "string",
  );
  measure(`${name} fix shape`, shapeOk, report.fixes.length, "fixes", "severity in must/next/polish, section known, keyed sentence");
  measure(`${name} inputChars`, report.inputChars === text.length, report.inputChars, "chars", `trimmed length ${text.length}`);
}

const orderOk = reports.strong.total > reports.mid.total && reports.mid.total > reports.weak.total;
measure("ranking strong>mid>weak", orderOk, `${reports.strong.total}>${reports.mid.total}>${reports.weak.total}`, "score", "a fuller paste never scores lower");
measure("strong is strong", reports.strong.total >= 60, reports.strong.total, "score", "complete four-section paste scores at least 60");
measure("weak is weak", reports.weak.total <= 45, reports.weak.total, "score", "two-line paste scores at most 45");

const urlResult = gradeProfile(URL_PASTE);
measure("url refused as guidance", urlResult === Object(urlResult) && urlResult.ok === false && urlResult.code === "not_profile", urlResult.code ?? "scored", "code", "a pasted link gets the paste-the-text guidance, not a score");
const emptyResult = gradeProfile(EMPTY_PASTE);
measure("empty refused", emptyResult.ok === false && emptyResult.code === "empty", emptyResult.code, "code", "under 3 non-space characters");

const again = gradeProfile(STRONG);
measure("deterministic", JSON.stringify(again) === JSON.stringify(reports.strong), "equal", "", "same input, byte-equal report");

process.exit(failed ? 1 : 0);
