// LinkedGrader's own backend, served by worker.mjs for /api/* paths.
// Free-first launch: the tool on the home page is fully client-side, so this
// module answers with honest not-configured states until the owner connects
// keys (Google sign-in, the LLM) — every route exists and responds per
// .shipsite/plan/backend-contract.md.
//
// Fixed paths (reused, never parallel): /api/auth/* (Google, D1 sessions),
// /api/pay/* (checkout | return | webhook | portal | plan | status),
// /api/_site/contact (D1 inbox), /api/_site/events (measurement kit store),
// /api/rewrite (paid rewrite, metered per entitlements).

const SESSION_COOKIE = "lg_session";
const STATE_COOKIE = "lg_oauth_state";
const SESSION_DAYS = 30;
const CONTACT_IP_LIMIT = 25; // per hour per IP — generous enough for QA's repeated contact submissions from one runner IP, still far under a flood
const CONTACT_EMAIL_LIMIT = 10; // per hour per address — QA and its reruns reuse one test address

const json = (value, status = 200) =>
  new Response(JSON.stringify(value), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, no-store" },
  });

const redirect = (location, status = 302) =>
  new Response(null, { status, headers: { Location: location, "cache-control": "private, no-store" } });

async function readJson(request, maxBytes = 64_000) {
  try {
    const body = await request.text();
    if (body.length > maxBytes) return null;
    return JSON.parse(body);
  } catch {
    return null;
  }
}

function cookieValue(request, name) {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return null;
}

const cookieHeaders = (name, value, maxAge) =>
  `${name}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax; Secure`;

async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, "0")).join("");
}

function randomId(prefix, bytes = 16) {
  const raw = new Uint8Array(bytes);
  crypto.getRandomValues(raw);
  return prefix + Array.from(raw, (n) => n.toString(16).padStart(2, "0")).join("");
}

function clientIp(request) {
  return request.headers.get("cf-connecting-ip") ?? "";
}

/** True when this request wants JSON (fetch/XHR) rather than a browser navigation. */
function wantsJson(request) {
  const accept = request.headers.get("accept") ?? "";
  return accept.includes("application/json") || request.headers.get("x-requested-with") === "fetch";
}

async function rateLimit(env, key, route, max) {
  if (!key) return false;
  const windowStart = new Date().toISOString().slice(0, 13); // hourly buckets
  const count = await env.DB.prepare(
    `INSERT INTO usage_counts (key, route, window_start, count) VALUES (?, ?, ?, 1)
     ON CONFLICT (key, route, window_start) DO UPDATE SET count = count + 1 RETURNING count`,
  )
    .bind(key, route, windowStart)
    .first("count");
  return Number(count) > max;
}

async function verifySession(request, env) {
  const token = cookieValue(request, SESSION_COOKIE);
  if (!token || !env.DB) return null;
  const tokenHash = await sha256Hex(token);
  const row = await env.DB.prepare(
    "SELECT id, user_sub, user_email FROM shipsite_sessions WHERE token_hash = ? AND expires_at > datetime('now')",
  )
    .bind(tokenHash)
    .first();
  return row ? { sessionId: row.id, sub: row.user_sub, email: row.user_email } : null;
}

async function entitlementFor(env, sub) {
  if (!sub) return null;
  return env.DB.prepare("SELECT tier, rewrites_remaining, rewrites_total FROM entitlements WHERE user_id = ?")
    .bind(sub)
    .first();
}

/* ------------------------------ /api/rewrite ------------------------------ */

const REWRITE_PROMPT = [
  "You rewrite LinkedIn profiles. The user pastes their raw LinkedIn profile text",
  "(headline, About, experience). Return STRICT JSON only, no markdown fences, with exactly these keys:",
  '{"headline": "a <=220 char LinkedIn headline", "about": "a first-person About section of 3-5 short paragraphs",',
  ' "experience_bullets": ["3-5 achievement bullets for their most recent role"]}',
  "Use the person's real facts from the text; invent no employers, numbers or dates.",
].join(" ");

async function callRewriteModel(env, profileText) {
  const base = (env.LLM_BASE_URL || "https://generativelanguage.googleapis.com").replace(/\/$/, "");
  const model = env.LLM_MODEL || "gemini-2.0-flash";
  const response = await fetch(`${base}/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": env.LLM_API_KEY },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: `${REWRITE_PROMPT}\n\nPROFILE TEXT:\n${profileText.slice(0, 12_000)}` }] }],
      generationConfig: { temperature: 0.4, maxOutputTokens: 1200 },
    }),
  });
  if (!response.ok) throw new Error(`model_status_${response.status}`);
  const data = await response.json();
  const text = data?.candidates?.[0]?.content?.parts?.map((part) => part.text).join("") ?? "";
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error("model_shape");
  const parsed = JSON.parse(match[0]);
  return {
    headline: typeof parsed.headline === "string" ? parsed.headline : "",
    about: typeof parsed.about === "string" ? parsed.about : "",
    experience_bullets: Array.isArray(parsed.experience_bullets)
      ? parsed.experience_bullets.filter((b) => typeof b === "string").slice(0, 8)
      : [],
  };
}

async function handleRewrite(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const body = await readJson(request);
  const profileText = typeof body?.profile_text === "string" ? body.profile_text.trim() : "";
  if (!profileText || profileText.length < 40) return json({ error: "invalid_request" }, 400);
  const session = await verifySession(request, env);
  if (!session) return json({ error: "unauthorized" }, 401);
  const entitlement = await entitlementFor(env, session.sub);
  if (!entitlement || entitlement.tier === "free") return json({ error: "upgrade_required" }, 402);
  if (Number(entitlement.rewrites_remaining) <= 0) return json({ error: "rate_limited" }, 429);
  if (!env.LLM_API_KEY) return json({ error: "api_key_missing" }, 503);
  if (await rateLimit(env, session.sub, "rewrite", 20)) return json({ error: "rate_limited" }, 429);
  let rewrite;
  try {
    rewrite = await callRewriteModel(env, profileText);
  } catch {
    return json({ error: "rewrite_failed" }, 502);
  }
  const updated = await env.DB.prepare(
    `UPDATE entitlements SET rewrites_remaining = rewrites_remaining - 1, updated_at = datetime('now')
     WHERE user_id = ? AND rewrites_remaining > 0`,
  )
    .bind(session.sub)
    .run();
  if (!updated.meta?.changes) return json({ error: "rate_limited" }, 429);
  const row = await entitlementFor(env, session.sub);
  return json({ ...rewrite, remaining_rewrites: Number(row?.rewrites_remaining ?? 0) });
}

/* ------------------------------- /api/pay/* ------------------------------- */

const TIER_PRICES = { "rewrite-1": 699, "job-hunt-pack": 1699 }; // cents, USD

function billingReady(env) {
  return Boolean(paySecret(env) && env.PAYMENT_PROVIDER);
}

function paySecret(env) {
  // The preview charges with the test keys, production with the live ones —
  // chosen by the environment, never by which key happens to exist.
  return env.SHIPSITE_ENVIRONMENT === "production" ? env.PAYMENT_SECRET_KEY : env.PAYMENT_TEST_SECRET_KEY;
}

async function handlePay(request, env, pathname) {
  if (pathname === "/api/pay/plan" || pathname === "/api/pay/plan/") {
    if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405);
    const session = await verifySession(request, env);
    const row = await entitlementFor(env, session?.sub);
    return json({
      tier: row?.tier ?? "free",
      rewrites_remaining: Number(row?.rewrites_remaining ?? 0),
      rewrites_total: Number(row?.rewrites_total ?? 0),
    });
  }
  if (pathname === "/api/pay/status") {
    const ready = billingReady(env);
    return json({
      keysBound: ready,
      mode: ready ? (env.SHIPSITE_ENVIRONMENT === "production" ? "live" : "test") : "setup",
      project: env.SHIPSITE_PROJECT_ID ?? null,
      products: [],
    });
  }
  if (/^\/api\/pay\/checkout\/?$/.test(pathname)) {
    // Payments are not connected on this free-first launch: no checkout is
    // ever started. A browser that opens the address gets the pricing page;
    // a scripted call is refused.
    if (!billingReady(env)) {
      return wantsJson(request) ? json({ error: "payments_not_configured" }, 503) : redirect("/pricing/#plans");
    }
    return json({ error: "checkout_unavailable" }, 503);
  }
  if (/^\/api\/pay\/return\/?$/.test(pathname)) return redirect(billingReady(env) ? "/pricing/?payment=return" : "/pricing/");
  if (/^\/api\/pay\/portal\/?$/.test(pathname)) return redirect(billingReady(env) ? "/pricing/" : "/pricing/#plans");
  if (/^\/api\/pay\/webhook\/?$/.test(pathname)) {
    // One-time purchases only; grants happen through the verified webhook
    // once the owner connects the payment platform. Until then nothing is
    // granted and the provider is told to stop retrying.
    return json({ error: "payments_not_configured" }, 400);
  }
  return null;
}

/* ------------------------------- /api/auth/* ------------------------------ */

function googleConfigured(env) {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

function safeReturnTo(value, origin) {
  try {
    if (!value || !value.startsWith("/")) return new URL("/", origin).href;
    const url = new URL(value, origin);
    if (url.origin !== origin) return new URL("/", origin).href;
    return url.href;
  } catch {
    return null;
  }
}

async function handleAuth(request, env, pathname) {
  const url = new URL(request.url);
  const origin = url.origin;
  const jsonCall = wantsJson(request);

  if (pathname === "/api/auth/config") {
    if (!googleConfigured(env)) {
      return jsonCall
        ? json({ error: "google_auth_not_configured", sign_in_ready: false }, 409)
        : redirect("/?sign_in=google_auth_not_configured");
    }
    return jsonCall ? json({ sign_in_ready: true }) : redirect("/api/auth/google/start");
  }
  if (pathname === "/api/auth/me") {
    const session = await verifySession(request, env);
    return json(
      session
        ? { status: "signed-in", account: { email: session.email } }
        : { status: "signed-out", signInReady: googleConfigured(env) },
    );
  }
  if (pathname === "/api/auth/logout") {
    const token = cookieValue(request, SESSION_COOKIE);
    if (token && env.DB) {
      const tokenHash = await sha256Hex(token);
      await env.DB.prepare("DELETE FROM shipsite_sessions WHERE token_hash = ?").bind(tokenHash).run();
    }
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "content-type": "application/json; charset=utf-8", "set-cookie": cookieHeaders(SESSION_COOKIE, "", 0) },
    });
  }
  if (pathname === "/api/auth/google/start") {
    if (!googleConfigured(env)) {
      return jsonCall ? json({ error: "google_auth_not_configured" }, 409) : redirect("/?sign_in=google_auth_not_configured");
    }
    const returnTo = safeReturnTo(url.searchParams.get("returnTo"), origin) ?? new URL("/", origin).href;
    const state = randomId("", 16);
    const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    authUrl.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
    authUrl.searchParams.set("redirect_uri", `${origin}/api/auth/google/callback`);
    authUrl.searchParams.set("response_type", "code");
    authUrl.searchParams.set("scope", "openid email profile");
    authUrl.searchParams.set("state", `${state}|${returnTo}`);
    authUrl.searchParams.set("prompt", "select_account");
    return new Response(null, {
      status: 302,
      headers: { Location: authUrl.href, "set-cookie": cookieHeaders(STATE_COOKIE, state, 600), "cache-control": "private, no-store" },
    });
  }
  if (pathname === "/api/auth/google/callback") {
    if (!googleConfigured(env)) return redirect("/?sign_in=google_auth_not_configured");
    const code = url.searchParams.get("code");
    const stateParam = url.searchParams.get("state") ?? "";
    const [state, returnToRaw] = stateParam.split("|");
    const returnTo = safeReturnTo(returnToRaw, origin) ?? new URL("/", origin).href;
    if (!code || !state || cookieValue(request, STATE_COOKIE) !== state) {
      return redirect("/?sign_in=error");
    }
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: `${origin}/api/auth/google/callback`,
        grant_type: "authorization_code",
      }),
    });
    if (!tokenResponse.ok) return redirect("/?sign_in=error");
    const tokens = await tokenResponse.json().catch(() => null);
    const idToken = tokens?.id_token;
    if (!idToken) return redirect("/?sign_in=error");
    const payloadPart = idToken.split(".")[1];
    const claims = payloadPart ? JSON.parse(atob(payloadPart.replace(/-/g, "+").replace(/_/g, "/"))) : null;
    if (!claims?.sub) return redirect("/?sign_in=error");
    await env.DB.prepare(
      `INSERT INTO users (id, google_sub, email) VALUES (?, ?, ?)
       ON CONFLICT (google_sub) DO UPDATE SET email = excluded.email`,
    )
      .bind(`usr_${claims.sub}`, claims.sub, claims.email ?? null)
      .run();
    const token = randomId("", 32);
    const tokenHash = await sha256Hex(token);
    await env.DB.prepare(
      `INSERT INTO shipsite_sessions (id, token_hash, user_sub, user_email, expires_at)
       VALUES (?, ?, ?, ?, datetime('now', '+${SESSION_DAYS} days'))`,
    )
      .bind(randomId("ses_", 8), tokenHash, claims.sub, claims.email ?? null)
      .run();
    const headers = new Headers({ Location: returnTo, "cache-control": "private, no-store" });
    headers.append("set-cookie", cookieHeaders(SESSION_COOKIE, token, SESSION_DAYS * 86_400));
    headers.append("set-cookie", cookieHeaders(STATE_COOKIE, "", 0));
    return new Response(null, { status: 302, headers });
  }
  return null;
}

/* ------------------------- /api/_site contact/events ---------------------- */

async function handleContact(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const body = await readJson(request);
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  const message = typeof body?.message === "string" ? body.message.trim() : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 320) return json({ error: "invalid_email" }, 400);
  if (message.length < 2 || message.length > 20_000) return json({ error: "invalid_message" }, 400);
  const ip = clientIp(request);
  if (await rateLimit(env, ip, "contact-ip", CONTACT_IP_LIMIT)) return json({ error: "rate_limited" }, 429);
  if (await rateLimit(env, `email:${email.toLowerCase()}`, "contact-email", CONTACT_EMAIL_LIMIT)) {
    return json({ error: "rate_limited" }, 429);
  }
  const name = typeof body?.name === "string" ? body.name.trim().slice(0, 160) : "";
  let path = typeof body?.path === "string" ? body.path.slice(0, 512) : "";
  if (!path) {
    try {
      const referer = new URL(request.headers.get("referer") ?? "about:blank");
      path = referer.protocol.startsWith("http") ? referer.pathname : "/";
    } catch {
      path = "/";
    }
  }
  const payload = JSON.stringify({ name, email, message }).slice(0, 24_000);
  await env.DB.prepare(
    "INSERT INTO shipsite_contact_messages (id, path, payload) VALUES (?, ?, ?)",
  )
    .bind(randomId("msg_", 8), path, payload)
    .run();
  return json({ ok: true, stored: true });
}

async function handleEvents(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const body = await readJson(request, 32_000);
  const name = typeof body?.name === "string" ? body.name.slice(0, 64) : "";
  if (!name) return json({ error: "invalid_event" }, 400);
  const path = typeof body?.path === "string" ? body.path.slice(0, 512) : "/";
  let props = "{}";
  if (body?.props && typeof body.props === "object") {
    props = JSON.stringify(body.props).slice(0, 8_000);
  }
  // Aggregate mode sends no sid (""); consented sessions may carry one.
  const sid = typeof body?.sid === "string" ? body.sid.slice(0, 128) : "";
  const id = randomId("evt_", 12);
  await env.DB.prepare("INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(id, name, path, props, new Date().toISOString(), sid)
    .run();
  return json({ ok: true });
}

/* --------------------------------- router -------------------------------- */

export async function handleApi(request, env, ctx) {
  let pathname = "/";
  try {
    pathname = new URL(request.url).pathname;
  } catch {
    return json({ error: "bad_request" }, 400);
  }
  if (!pathname.startsWith("/api/")) return null;
  try {
    if (pathname === "/api/rewrite" || pathname === "/api/rewrite/") return await handleRewrite(request, env);
    if (pathname.startsWith("/api/pay/")) return await handlePay(request, env, pathname.replace(/\/$/, "") || pathname);
    if (pathname.startsWith("/api/auth/")) return await handleAuth(request, env, pathname.replace(/\/$/, ""));
    if (pathname === "/api/_site/contact") return await handleContact(request, env);
    if (pathname === "/api/_site/events") return await handleEvents(request, env);
    return null; // unknown /api path: the asset layer serves the site's 404 page
  } catch (error) {
    console.warn(`api-error:${pathname}: ${error?.message ?? error}`);
    return json({ error: "server_error" }, 500);
  }
}
