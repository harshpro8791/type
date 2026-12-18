// Habits licence server — Cloudflare Worker + D1.  24x7 online, laptop ki zaroorat nahi.
// Same API as the old laptop server, so the app works unchanged:
//   POST /api/activate   POST /api/check   GET /api/ping
// Admin panel:  https://<your-worker>.workers.dev/   (ADMIN_PASSWORD se login)

import { ADMIN_HTML } from "./admin.html.js";

const PLAN_DAYS = { trial: 1, hunter: 30, monarch: null };
const PREFIX = { trial: "T", hunter: "H", monarch: "M" };
const ALPHA = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const DAY = 86_400_000;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, ngrok-skip-browser-warning",
  "Access-Control-Max-Age": "86400",
};

const iso = (ms) => new Date(ms).toISOString();
const json = (data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...extra },
  });

// ── bytes / base64url ───────────────────────────────────────────────
const enc = new TextEncoder();
function b64u(bytes) {
  let s = "";
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function unb64(str) {
  const s = str.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(s + "=".repeat((4 - (s.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

// ── keys (cached per isolate) ───────────────────────────────────────
let keyCache = null;
async function getKeys(env) {
  if (keyCache) return keyCache;
  const priv = await crypto.subtle.importKey("pkcs8", unb64(env.PRIVATE_KEY), { name: "Ed25519" }, false, ["sign"]);
  const pub = await crypto.subtle.importKey("raw", unb64(env.PUBLIC_KEY), { name: "Ed25519" }, false, ["verify"]);
  keyCache = { priv, pub };
  return keyCache;
}

async function issueToken(env, p) {
  const { priv } = await getKeys(env);
  const grace = Number(env.GRACE_DAYS || 7);
  const now = Date.now();
  const body = enc.encode(
    JSON.stringify({
      v: 1,
      id: p.id,
      plan: p.plan,
      deviceId: p.deviceId,
      activatedAt: p.activatedAt,
      expiresAt: p.expiresAt,
      issuedAt: iso(now),
      validUntil: iso(now + grace * DAY),
    }),
  );
  const sig = await crypto.subtle.sign({ name: "Ed25519" }, priv, body);
  return `${b64u(body)}.${b64u(sig)}`;
}

async function readToken(env, token) {
  try {
    const { pub } = await getKeys(env);
    const [body, sig] = String(token).split(".");
    const bodyBytes = unb64(body);
    if (!(await crypto.subtle.verify({ name: "Ed25519" }, pub, unb64(sig), bodyBytes))) return null;
    return JSON.parse(new TextDecoder().decode(bodyBytes));
  } catch {
    return null;
  }
}

// ── db ──────────────────────────────────────────────────────────────
let ready = false;
async function initDb(env) {
  if (ready) return;
  await env.DB.batch([
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS passes (id TEXT PRIMARY KEY, password TEXT NOT NULL, plan TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', createdAt TEXT NOT NULL, activatedAt TEXT, expiresAt TEXT, deviceId TEXT, revoked INTEGER NOT NULL DEFAULT 0, lastCheckAt TEXT)",
    ),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS fails (k TEXT PRIMARY KEY, n INTEGER NOT NULL, resetAt INTEGER NOT NULL)"),
  ]);
  ready = true;
}

const getPass = (env, id) => env.DB.prepare("SELECT * FROM passes WHERE id = ?").bind(id).first();

function statusOf(p, now = Date.now()) {
  if (p.revoked) return "revoked";
  if (!p.activatedAt) return "unused";
  if (p.expiresAt && now >= Date.parse(p.expiresAt)) return "expired";
  return "active";
}
const view = (p) => ({ ...p, revoked: Boolean(p.revoked), status: statusOf(p) });

// ── id / password ───────────────────────────────────────────────────
function randomChars(n) {
  const bytes = crypto.getRandomValues(new Uint8Array(n * 2));
  let out = "";
  for (let i = 0; out.length < n; i += 1) {
    if (bytes[i] < 256 - (256 % ALPHA.length)) out += ALPHA[bytes[i] % ALPHA.length];
  }
  return out;
}
function canonicalId(raw) {
  const c = String(raw ?? "").toUpperCase().replace(/[^0-9A-Z]/g, "");
  if (c.length !== 9 || !"THM".includes(c[0])) return null;
  for (const ch of c.slice(1)) if (!ALPHA.includes(ch)) return null;
  return `${c[0]}-${c.slice(1, 5)}-${c.slice(5)}`;
}
function canonicalPassword(raw) {
  const c = String(raw ?? "").toUpperCase().replace(/[^0-9A-Z]/g, "");
  if (c.length !== 10) return null;
  for (const ch of c) if (!ALPHA.includes(ch)) return null;
  return `${c.slice(0, 5)}-${c.slice(5)}`;
}

// ── brute-force guard ───────────────────────────────────────────────
async function tooManyFails(env, k, max) {
  const row = await env.DB.prepare("SELECT n, resetAt FROM fails WHERE k = ?").bind(k).first();
  return Boolean(row && row.resetAt > Date.now() && row.n >= max);
}
async function noteFail(env, k) {
  const now = Date.now();
  await env.DB.prepare(
    "INSERT INTO fails (k, n, resetAt) VALUES (?, 1, ?) ON CONFLICT(k) DO UPDATE SET n = CASE WHEN resetAt <= ? THEN 1 ELSE n + 1 END, resetAt = CASE WHEN resetAt <= ? THEN ? ELSE resetAt END",
  )
    .bind(k, now + 10 * 60_000, now, now, now + 10 * 60_000)
    .run();
}
const clientIp = (req) => req.headers.get("cf-connecting-ip") || "?";

async function safeEqual(a, b) {
  const [x, y] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(String(a))),
    crypto.subtle.digest("SHA-256", enc.encode(String(b))),
  ]);
  const xa = new Uint8Array(x);
  const ya = new Uint8Array(y);
  let diff = 0;
  for (let i = 0; i < xa.length; i += 1) diff |= xa[i] ^ ya[i];
  return diff === 0;
}

// ── public API (used by the app) ────────────────────────────────────
async function readJson(req) {
  try {
    const text = await req.text();
    return text.length > 16_384 ? {} : JSON.parse(text || "{}");
  } catch {
    return {};
  }
}

async function activate(req, env) {
  const ip = clientIp(req);
  if (await tooManyFails(env, `u:${ip}`, 15)) return json({ error: "Too many wrong tries. Wait 10 minutes." }, 429, CORS);
  const body = await readJson(req);
  const id = canonicalId(body.id);
  const password = canonicalPassword(body.password);
  const deviceId = typeof body.deviceId === "string" ? body.deviceId.slice(0, 64) : "";
  const p = id ? await getPass(env, id) : null;
  if (!p || !password || !deviceId || p.password !== password) {
    await noteFail(env, `u:${ip}`);
    return json({ error: "Wrong ID or password." }, 401, CORS);
  }
  if (p.revoked) return json({ reason: "revoked", error: "This ID-pass was revoked." }, 403, CORS);
  if (statusOf(p) === "expired") return json({ reason: "expired", error: "This ID-pass has expired." }, 403, CORS);
  const bind = env.BIND_DEVICE !== "0";
  if (bind && p.deviceId && p.deviceId !== deviceId) {
    return json({ reason: "device", error: "This ID-pass is already used on another phone. Ask the admin to reset it." }, 403, CORS);
  }
  const now = Date.now();
  if (!p.activatedAt) {
    p.activatedAt = iso(now);
    const days = PLAN_DAYS[p.plan];
    p.expiresAt = days === null ? null : iso(now + days * DAY);
  }
  p.deviceId = deviceId;
  p.lastCheckAt = iso(now);
  await env.DB.prepare("UPDATE passes SET activatedAt = ?, expiresAt = ?, deviceId = ?, lastCheckAt = ? WHERE id = ?")
    .bind(p.activatedAt, p.expiresAt, p.deviceId, p.lastCheckAt, p.id)
    .run();
  return json({ token: await issueToken(env, p) }, 200, CORS);
}

async function check(req, env) {
  const body = await readJson(req);
  const payload = await readToken(env, body.token);
  const p = payload ? await getPass(env, payload.id) : null;
  if (!payload || !p) return json({ status: "unknown" }, 200, CORS);
  if (p.revoked) return json({ status: "revoked" }, 200, CORS);
  if (statusOf(p) === "expired") return json({ status: "expired" }, 200, CORS);
  const deviceId = typeof body.deviceId === "string" ? body.deviceId.slice(0, 64) : "";
  if (env.BIND_DEVICE !== "0" && (p.deviceId !== deviceId || payload.deviceId !== deviceId)) {
    return json({ status: "device" }, 200, CORS);
  }
  p.lastCheckAt = iso(Date.now());
  await env.DB.prepare("UPDATE passes SET lastCheckAt = ? WHERE id = ?").bind(p.lastCheckAt, p.id).run();
  return json({ status: "active", token: await issueToken(env, p) }, 200, CORS);
}

// ── admin API ───────────────────────────────────────────────────────
async function admin(req, env, url) {
  const ip = clientIp(req);
  if (await tooManyFails(env, `a:${ip}`, 8)) return json({ error: "Too many wrong tries. Wait 10 minutes." }, 429);
  const auth = req.headers.get("authorization") || "";
  const given = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!env.ADMIN_PASSWORD || !given || !(await safeEqual(given, env.ADMIN_PASSWORD))) {
    await noteFail(env, `a:${ip}`);
    return json({ error: "Unauthorized" }, 401);
  }
  const m = /^\/admin\/api\/passes(?:\/([A-Z0-9-]+)(?:\/(revoke|restore|reset-device))?)?$/.exec(url.pathname);
  if (!m) return json({ error: "Not found" }, 404);
  const [, id, action] = m;

  if (!id && req.method === "GET") {
    const { results } = await env.DB.prepare("SELECT * FROM passes ORDER BY createdAt DESC, rowid DESC").all();
    return json({ passes: results.map(view), graceDays: Number(env.GRACE_DAYS || 7), bindDevice: env.BIND_DEVICE !== "0" });
  }
  if (!id && req.method === "POST") {
    const body = await readJson(req);
    const plan = ["trial", "hunter", "monarch"].includes(body.plan) ? body.plan : "hunter";
    const count = Math.min(Math.max(Number(body.count) || 1, 1), 50);
    const note = String(body.note ?? "").slice(0, 80);
    const made = [];
    for (let i = 0; i < count; i += 1) {
      let pid;
      do {
        const b = randomChars(8);
        pid = `${PREFIX[plan]}-${b.slice(0, 4)}-${b.slice(4)}`;
      } while (await getPass(env, pid));
      const pw = randomChars(10);
      const p = {
        id: pid,
        password: `${pw.slice(0, 5)}-${pw.slice(5)}`,
        plan,
        note,
        createdAt: iso(Date.now()),
        activatedAt: null,
        expiresAt: null,
        deviceId: null,
        revoked: 0,
        lastCheckAt: null,
      };
      await env.DB.prepare("INSERT INTO passes (id, password, plan, note, createdAt, revoked) VALUES (?, ?, ?, ?, ?, 0)")
        .bind(p.id, p.password, p.plan, p.note, p.createdAt)
        .run();
      made.push(view(p));
    }
    return json({ created: made });
  }

  const p = id ? await getPass(env, id) : null;
  if (!p) return json({ error: "Unknown pass" }, 404);
  if (req.method === "POST" && action === "revoke") {
    await env.DB.prepare("UPDATE passes SET revoked = 1 WHERE id = ?").bind(id).run();
  } else if (req.method === "POST" && action === "restore") {
    await env.DB.prepare("UPDATE passes SET revoked = 0 WHERE id = ?").bind(id).run();
  } else if (req.method === "POST" && action === "reset-device") {
    await env.DB.prepare("UPDATE passes SET deviceId = NULL WHERE id = ?").bind(id).run();
  } else if (req.method === "DELETE" && !action) {
    await env.DB.prepare("DELETE FROM passes WHERE id = ?").bind(id).run();
    return json({ ok: true });
  } else {
    return json({ error: "Method not allowed" }, 405);
  }
  return json({ pass: view(await getPass(env, id)) });
}

// ── router ──────────────────────────────────────────────────────────
export default {
  async fetch(req, env) {
    try {
      const url = new URL(req.url);
      if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
      if (url.pathname === "/api/ping") return json({ ok: true, time: iso(Date.now()) }, 200, CORS);

      if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/admin")) {
        return new Response(ADMIN_HTML, {
          headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
        });
      }
      if (!env.DB) return json({ error: "Database not connected (wrangler.toml → d1_databases)" }, 500, CORS);
      if (!env.PRIVATE_KEY || !env.PUBLIC_KEY) return json({ error: "Keys not set (run worker/keygen.mjs)" }, 500, CORS);
      await initDb(env);

      if (url.pathname === "/api/activate" && req.method === "POST") return await activate(req, env);
      if (url.pathname === "/api/check" && req.method === "POST") return await check(req, env);
      if (url.pathname.startsWith("/admin/api/")) return await admin(req, env, url);
      return json({ error: "Not found" }, 404, CORS);
    } catch (error) {
      console.error(error);
      return json({ error: "Server error" }, 500, CORS);
    }
  },
};
