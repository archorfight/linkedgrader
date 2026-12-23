"use client";

// The profile grader — the tool on the home page. The engine (lib/grader.ts)
// is pure and deterministic and runs in the visitor's browser: nothing pasted
// is uploaded. Every word a visitor reads comes from lib/ui-strings via the
// `strings` prop; the tool never imports lib/site-config.
//
// The job is instant (a parse and a weighted pass, milliseconds), so there is
// no working state to draw: the contract's instant-action rule applies — the
// handler calls track() at the start and at the actual outcome, and the root
// carries the real state (idle | result | error) for the acceptance probe.
import { useCallback, useRef, useState } from "react";
import { gradeProfile, reportToText } from "../../lib/grader";
import type { GraderFix, GraderReport, GraderSubscore } from "../../lib/grader";
import { formatMessage } from "../../lib/ui-strings";
import { track } from "../../lib/shipsite-events";

type Strings = Record<string, string>;
type ToolState = "idle" | "result" | "error";
type ErrorCode = "empty" | null;
type CopyState = "" | "ok" | "fail";

function cap(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function verdictKey(score: number): string {
  return score >= 75 ? "strong" : score >= 50 ? "fair" : score >= 25 ? "thin" : "missing";
}

function fixSentence(fix: GraderFix, t: Strings): string {
  const template = t[`fix_${fix.section}_${fix.key}`];
  if (!template) return fix.key;
  return formatMessage(template, fix.values ?? {});
}

/** Labels for the engine's plain-text report (download). */
function reportLabels(report: GraderReport, t: Strings): Record<string, string> {
  const labels: Record<string, string> = {
    reportTitle: t.reportTitle,
    totalLabel: t.totalLabel,
    totalOutOf: t.totalOutOf,
    fixesTitle: t.fixesTitle,
    fixesNone: t.fixesNone,
    keywordNote: t.keywordNote,
    section_headline: t.subscoreHeadline,
    section_about: t.subscoreAbout,
    section_experience: t.subscoreExperience,
    section_skills: t.subscoreSkills,
    verdict_strong: t.verdictStrong,
    verdict_fair: t.verdictFair,
    verdict_thin: t.verdictThin,
    verdict_missing: t.verdictMissing,
    severity_must: t.fixMust,
    severity_next: t.fixNext,
    severity_polish: t.fixPolish,
  };
  for (const fix of report.fixes) {
    labels[`fix_${fix.section}_${fix.key}`] = fixSentence(fix, t);
  }
  return labels;
}

/** The copyable fixes list, straight from the engine's data. */
function fixesToText(report: GraderReport, t: Strings): string {
  const lines: string[] = [];
  lines.push(`${t.totalLabel}: ${report.total} ${t.totalOutOf}`);
  for (const sub of report.subscores) {
    lines.push(`${t[`subscore${cap(sub.section)}`]}: ${sub.score}/100 — ${t[`verdict${cap(sub.verdict)}`]}`);
  }
  lines.push("");
  if (report.fixes.length === 0) {
    lines.push(t.fixesNone);
  } else {
    lines.push(t.fixesTitle);
    report.fixes.forEach((fix, index) => {
      lines.push(`${index + 1}. [${t[`fix${cap(fix.severity)}`]}] ${fixSentence(fix, t)}`);
    });
  }
  if (report.keywordNote) {
    lines.push("", t.keywordNote);
  }
  return lines.join("\n");
}

/** The JSON behind the sheet. The probe reads these top-level fields. */
function sheetJson(report: GraderReport) {
  const scoreOf = (section: string): GraderSubscore =>
    report.subscores.find((sub) => sub.section === section) ?? { section: section as GraderSubscore["section"], score: 0, weight: 0, verdict: "missing" };
  return {
    total: report.total,
    headline: { score: scoreOf("headline").score, ...report.fields.headline },
    about: { score: scoreOf("about").score, ...report.fields.about },
    experience: { score: scoreOf("experience").score, ...report.fields.experience },
    skills: { score: scoreOf("skills").score, ...report.fields.skills },
    subscores: report.subscores,
    fixes: report.fixes,
    inputChars: report.inputChars,
    thin: report.thin,
    keywordNote: report.keywordNote,
  };
}

const PARSED_CHIPS: Array<{ section: "headline" | "about" | "experience" | "skills"; ok: string }> = [
  { section: "headline", ok: "parsedHeadlineOk" },
  { section: "about", ok: "parsedAboutOk" },
  { section: "experience", ok: "parsedExperienceOk" },
  { section: "skills", ok: "parsedSkillsOk" },
];

function ScoreSheet({
  report,
  strings: t,
  onCopy,
  copyState,
  onDownload,
  onReset,
}: {
  report: GraderReport;
  strings: Strings;
  onCopy: () => void;
  copyState: CopyState;
  onDownload: () => void;
  onReset: () => void;
}) {
  return (
    <div className="ss-score-sheet">
      <div className="ss-total-line">
        <span className="ss-total">{report.total}</span>
        <span className="ss-of">{t.totalOutOf}</span>
        <span className="ss-verdict" data-verdict={verdictKey(report.total)}>
          {t[`verdict${cap(verdictKey(report.total))}`]}
        </span>
      </div>

      <ul className="ss-parsed-chips">
        {PARSED_CHIPS.map(({ section, ok }) => {
          const found = report.fields[section].found;
          return (
            <li className="ss-chip" key={section} data-found={found || undefined}>
              {found ? t[ok] : `${t[`subscore${cap(section)}`]}: ${t.parsedMissing}`}
            </li>
          );
        })}
      </ul>

      <div className="ss-score-rows">
        {report.subscores.map((sub) => (
          <div className="ss-score-row" key={sub.section}>
            <div className="ss-score-head">
              <span className="ss-score-name">{t[`subscore${cap(sub.section)}`]}</span>
              <span className="ss-score-weight">{formatMessage(t.weightLabel, { percent: sub.weight })}</span>
              <span className="ss-row-verdict" data-verdict={sub.verdict}>
                {t[`verdict${cap(sub.verdict)}`]}
              </span>
              <span className="ss-score-value">{sub.score}/100</span>
            </div>
            <div
              className="ss-score-bar"
              role="img"
              aria-label={`${t[`subscore${cap(sub.section)}`]}: ${sub.score} ${t.totalOutOf} 100 — ${t[`verdict${cap(sub.verdict)}`]}`}
            >
              <div className="ss-score-fill" data-verdict={sub.verdict} style={{ width: `${sub.score}%` }} />
            </div>
          </div>
        ))}
      </div>

      <div className="ss-fixes">
        <h3 className="ss-fixes-title">{t.fixesTitle}</h3>
        {report.fixes.length === 0 ? (
          <p className="ss-note-line">{t.fixesNone}</p>
        ) : (
          <ul>
            {report.fixes.map((fix, index) => (
              <li className="ss-fix" key={`${fix.section}-${fix.key}-${index}`} data-severity={fix.severity}>
                <span className="ss-fix-flag" aria-hidden="true" />
                <span className="ss-fix-text">{fixSentence(fix, t)}</span>
                <span className="ss-fix-label">{t[`fix${cap(fix.severity)}`]}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {report.thin ? (
        <p className="ss-note-line">{formatMessage(t.noteShort, { chars: report.inputChars })}</p>
      ) : null}
      {report.keywordNote ? <p className="ss-note-line">{t.keywordNote}</p> : null}

      <details className="ss-sheet-print">
        <summary>{t.reportJsonSummary}</summary>
        <pre>{JSON.stringify(sheetJson(report), null, 2)}</pre>
      </details>

      <div className="ss-result-actions">
        <button type="button" className="ss-secondary" onClick={onCopy}>
          {copyState === "ok" ? t.copied : copyState === "fail" ? t.copyFailed : t.copyFixes}
        </button>
        <button type="button" className="ss-secondary" onClick={onDownload}>
          {t.downloadReport}
        </button>
        <button type="button" className="ss-quiet" onClick={onReset}>
          {t.startOver}
        </button>
      </div>
    </div>
  );
}

export default function GraderTool({ strings: t, sample }: { strings: Strings; sample: string }) {
  const [text, setText] = useState(sample);
  const [state, setState] = useState<ToolState>("idle");
  const [report, setReport] = useState<GraderReport | null>(null);
  const [errCode, setErrCode] = useState<ErrorCode>(null);
  const [guided, setGuided] = useState(false);
  const [copyState, setCopyState] = useState<CopyState>("");
  const areaRef = useRef<HTMLTextAreaElement | null>(null);
  const runsRef = useRef(0);

  const ready = text.trim().length > 0;

  const run = useCallback(() => {
    if (!ready) {
      // Not ready keeps one shape and one hue and still answers: it names
      // what is missing and points at the empty input.
      setReport(null);
      setErrCode("empty");
      setState("error");
      areaRef.current?.focus();
      return;
    }
    runsRef.current += 1;
    track("task_start", { tool: "profile-grader", retry: runsRef.current > 1 });
    const outcome = gradeProfile(text);
    if (outcome.ok) {
      setReport(outcome);
      setErrCode(null);
      setGuided(false);
      setCopyState("");
      setState("result");
      track("task_complete", { tool: "profile-grader", total: outcome.total });
    } else if (outcome.code === "not_profile") {
      // A pasted link is not a scoring failure — the tool answers with the
      // one direction the visitor needs (open, copy, paste), as a guidance
      // result: no alert, no error state, the same calm voice as the sheet.
      setReport(null);
      setErrCode(null);
      setGuided(true);
      setState("result");
      track("task_complete", { tool: "profile-grader", guidance: "url" });
    } else {
      setReport(null);
      setErrCode(outcome.code);
      setGuided(false);
      setState("error");
      track("task_error", { tool: "profile-grader", reason: outcome.code });
    }
  }, [ready, text]);

  const reset = useCallback(() => {
    setText("");
    setReport(null);
    setErrCode(null);
    setGuided(false);
    setCopyState("");
    setState("idle");
    areaRef.current?.focus();
  }, []);

  const copyFixes = useCallback(async () => {
    if (!report) return;
    try {
      await navigator.clipboard.writeText(fixesToText(report, t));
      setCopyState("ok");
    } catch {
      setCopyState("fail");
    }
  }, [report, t]);

  const download = useCallback(() => {
    if (!report) return;
    track("download", { tool: "profile-grader", format: "txt" });
    track("download_report", { tool: "profile-grader", format: "txt" });
    const blob = new Blob([reportToText(report, reportLabels(report, t))], {
      type: "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = t.reportFileName || "linkedgrader-report.txt";
    anchor.click();
    URL.revokeObjectURL(url);
  }, [report, t]);

  return (
    <div
      className="ss-tool"
      data-capability="profile-grader"
      data-operation="tool-spec"
      data-state={state}
      data-error={errCode ?? undefined}
    >
      <label className="ss-field-label" htmlFor="profile-text">
        {t.scoreInputLabel}
      </label>
      <p className="ss-field-help">{t.scoreInputHelp}</p>
      <textarea
        ref={areaRef}
        id="profile-text"
        data-tool-input="profile-text"
        className="ss-grader-text"
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder={t.scorePlaceholder}
        rows={9}
        spellCheck={false}
      />
      <div className="capability-actions">
        <button
          type="button"
          className="ss-primary primary"
          data-jtbd-action="score-profile"
          aria-disabled={!ready || undefined}
          onClick={run}
        >
          {ready ? t.scoreActionReady : t.scoreActionNotReady}
        </button>
      </div>
      <p className="ss-field-help ss-tool-privacy">{t.scorePrivacy}</p>

      <div data-tool-output aria-live="polite">
        {errCode === "empty" ? (
          <div className="ss-error-line" role="alert">
            <strong>{t.errorEmptyTitle}</strong> {t.errorEmpty}
          </div>
        ) : null}
        {guided ? (
          <div className="ss-hint-line" data-guidance="url">
            <strong>{t.errorNotProfileTitle}</strong> {t.errorNotProfile}
          </div>
        ) : null}
        {state === "result" && report ? (
          <ScoreSheet
            report={report}
            strings={t}
            onCopy={copyFixes}
            copyState={copyState}
            onDownload={download}
            onReset={reset}
          />
        ) : null}
      </div>
    </div>
  );
}
