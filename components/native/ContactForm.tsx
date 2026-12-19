"use client";

// The contact form: the site's own Worker stores the message in D1 and the
// status line says whether it was stored. Every word a visitor reads comes
// from lib/ui-strings via props.
import { useState } from "react";

type Strings = Record<string, string>;

export default function ContactForm({ strings: t }: { strings: Strings }) {
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setStatus(t.contactSending ?? "");
    try {
      const response = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          path: window.location.pathname,
          email: String(data.get("email") ?? ""),
          message: String(data.get("message") ?? ""),
        }),
      });
      const body = (await response.json().catch(() => null)) as { stored?: boolean } | null;
      const stored = response.ok && body?.stored === true;
      setStatus(stored ? t.contactStored ?? "" : t.contactSendFailed ?? "");
      if (stored) form.reset();
    } catch {
      setStatus(t.contactSendFailed ?? "");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="ss-contact" data-shipsite-contact onSubmit={submit}>
      <div className="ss-field">
        <label className="ss-field-label" htmlFor="contact-email">
          {t.contactEmailLabel}
        </label>
        <div className="ss-field-control">
          <input className="ss-contact-input" id="contact-email" name="email" type="email" required autoComplete="email" />
        </div>
        <p className="ss-field-help">{t.contactEmailHelp}</p>
      </div>
      <div className="ss-field">
        <label className="ss-field-label" htmlFor="contact-message">
          {t.contactMessageLabel}
        </label>
        <div className="ss-field-control">
          <textarea className="ss-contact-input" id="contact-message" name="message" rows={6} required />
        </div>
        <p className="ss-field-help">{t.contactMessageHelp}</p>
      </div>
      <div className="capability-actions">
        <button className="ss-primary" type="submit" aria-busy={busy || undefined}>
          {busy ? t.contactSending : t.contactSubmit}
        </button>
      </div>
      <p className="ss-contact-status" data-shipsite-status role="status" aria-live="polite">
        {status}
      </p>
    </form>
  );
}
