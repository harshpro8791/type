// AUTO-GENERATED (node worker/build-single.mjs) — poori file Cloudflare editor me paste karo.
// Admin panel page (served by index.js at "/" and "/admin"). Login = ADMIN_PASSWORD.
const ADMIN_HTML = String.raw`<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>Habits · Admin</title>
<style>
  :root { color-scheme: dark; --bg:#05070d; --card:#0e1320; --line:#1f2740; --tx:#e8ecf8; --mut:#8a94b4; --ac:#3d9bff; }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--bg); color:var(--tx); font:14px/1.45 system-ui,"Segoe UI",sans-serif; }
  main { max-width: 860px; margin: 0 auto; padding: 24px 16px 60px; }
  h1 { font-size: 22px; margin: 0 0 4px; } .sub { color: var(--mut); margin: 0 0 20px; font-size: 13px; }
  .card { background: var(--card); border: 1px solid var(--line); border-radius: 16px; padding: 16px; margin-bottom: 14px; }
  .row { display:flex; gap:10px; flex-wrap:wrap; align-items:end; }
  label { display:block; font-size:11px; color:var(--mut); margin-bottom:4px; text-transform:uppercase; letter-spacing:.08em; }
  select,input { background:#0a0f1c; color:var(--tx); border:1px solid var(--line); border-radius:10px; padding:10px 12px; font:inherit; }
  input[type=number]{width:80px} input.note{width:220px} input.search{width:100%;margin-bottom:12px}
  button { background:#16203a; color:var(--tx); border:1px solid var(--line); border-radius:10px; padding:8px 12px; font:inherit; cursor:pointer; }
  button:hover { border-color: var(--ac); } button.pri { background:linear-gradient(90deg,#86ecff,#3d9bff); color:#04122b; font-weight:700; border:0; padding:10px 18px; }
  button.bad{color:#ff8a7a} button.good{color:#7fe3a1}
  .pass{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}
  .ids{font:600 15px ui-monospace,Consolas,monospace;letter-spacing:.04em}
  .meta{color:var(--mut);font-size:12px;margin-top:4px}
  .badge{display:inline-block;padding:2px 9px;border-radius:99px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;height:fit-content}
  .unused{background:#1b2540;color:#9db4ff}.active{background:#10321f;color:#7fe3a1}.expired{background:#33290f;color:#f5b94d}.revoked{background:#3a1512;color:#ff8a7a}
  .acts{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
  .toast{position:fixed;bottom:18px;left:50%;transform:translateX(-50%);background:#16203a;border:1px solid var(--ac);padding:10px 16px;border-radius:12px;display:none}
  .empty{color:var(--mut);text-align:center;padding:24px}
  #login{max-width:340px;margin:12vh auto 0}
  #login input{width:100%;margin:10px 0}
</style></head>
<body>
<main id="login" style="display:none">
  <h1>👑 Habits · Admin</h1>
  <p class="sub">Admin password daalo</p>
  <input id="pw" type="password" placeholder="Admin password" autocomplete="current-password">
  <button class="pri" id="go" style="width:100%">Login</button>
  <p class="sub" id="lerr" style="color:#ff8a7a"></p>
</main>

<main id="app" style="display:none">
  <div class="row" style="justify-content:space-between;align-items:center">
    <div><h1>👑 Habits · Admin</h1><p class="sub"><span id="info"></span></p></div>
    <button id="out">Logout</button>
  </div>
  <div class="card"><div class="row">
    <div><label>Plan</label>
      <select id="plan"><option value="trial">🌱 Day Trial (1 day)</option><option value="hunter" selected>🗡 Hunter Pass (30 days)</option><option value="monarch">👑 Monarch Pass (lifetime)</option></select></div>
    <div><label>How many</label><input id="count" type="number" min="1" max="50" value="1"></div>
    <div><label>Note (kiske liye)</label><input id="note" class="note" placeholder="e.g. Rahul"></div>
    <button class="pri" id="create">Create pass</button>
  </div></div>
  <input id="q" class="search" placeholder="Search ID / note…">
  <div id="list"></div>
</main>
<div class="toast" id="toast"></div>

<script>
const $=(i)=>document.getElementById(i);
const PLAN={trial:"🌱 Day Trial",hunter:"🗡 Hunter",monarch:"👑 Monarch"};
let PW=sessionStorage.getItem("hpw")||"", ALL=[];
function toast(m){const t=$("toast");t.textContent=m;t.style.display="block";clearTimeout(toast.t);toast.t=setTimeout(()=>t.style.display="none",1800)}
async function api(path,method="GET",body){
  const res=await fetch("/admin/api/passes"+path,{method,headers:{"Authorization":"Bearer "+PW,"Content-Type":"application/json"},body:body?JSON.stringify(body):undefined});
  if(res.status===401){showLogin("Wrong password");throw new Error("Unauthorized")}
  if(!res.ok)throw new Error((await res.json().catch(()=>({}))).error||res.statusText);
  return res.json();
}
async function copy(t){try{await navigator.clipboard.writeText(t);toast("Copied ✓")}catch{prompt("Copy this:",t)}}
const fmt=(i)=>i?new Date(i).toLocaleString():"—";
function el(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e}
function btn(l,c,f){const b=el("button",c,l);b.onclick=f;return b}
function card(p){
  const c=el("div","card"),top=el("div","pass"),left=el("div");
  left.append(el("div","ids",p.id+"   ·   "+p.password),
    el("div","meta",(PLAN[p.plan]||p.plan)+(p.note?"  ·  "+p.note:"")+"  ·  "+(p.status==="unused"?"not used yet":"expires: "+(p.expiresAt?fmt(p.expiresAt):"never"))+(p.deviceId?"  ·  phone linked":"")+(p.lastCheckAt?"  ·  last seen "+fmt(p.lastCheckAt):"")));
  top.append(left,el("span","badge "+p.status,p.status));
  const acts=el("div","acts");acts.style.marginTop="12px";
  const run=(fn,ok)=>async()=>{try{await fn();toast(ok);load()}catch(e){toast("Error: "+e.message)}};
  acts.append(btn("📋 Copy login","",()=>copy("Habits app login\nID: "+p.id+"\nPassword: "+p.password)));
  if(p.revoked)acts.append(btn("↩ Restore","good",run(()=>api("/"+p.id+"/restore","POST"),"Restored")));
  else acts.append(btn("⛔ Revoke","bad",()=>{if(confirm("Revoke "+p.id+"? User next time online hone par lock ho jayega."))run(()=>api("/"+p.id+"/revoke","POST"),"Revoked")()}));
  if(p.deviceId)acts.append(btn("📱 Reset phone","",()=>{if(confirm("Let "+p.id+" log in on a different phone?"))run(()=>api("/"+p.id+"/reset-device","POST"),"Phone reset")()}));
  acts.append(btn("🗑 Delete","bad",()=>{if(confirm("Delete "+p.id+" permanently?"))run(()=>api("/"+p.id,"DELETE"),"Deleted")()}));
  c.append(top,acts);return c;
}
function render(){
  const q=$("q").value.trim().toLowerCase(),list=$("list");list.replaceChildren();
  const rows=ALL.filter(p=>!q||p.id.toLowerCase().includes(q)||(p.note||"").toLowerCase().includes(q));
  if(!rows.length)list.append(el("div","empty",ALL.length?"No match":"Abhi koi pass nahi — upar se pehla banao."));
  rows.forEach(p=>list.append(card(p)));
}
async function load(){
  try{const d=await api("");ALL=d.passes;
    $("info").textContent="Total "+ALL.length+" · offline grace "+d.graceDays+" days · one phone per pass: "+(d.bindDevice?"yes":"no");render();
  }catch(e){}
}
function showLogin(msg){PW="";sessionStorage.removeItem("hpw");$("app").style.display="none";$("login").style.display="block";$("lerr").textContent=msg||""}
function showApp(){$("login").style.display="none";$("app").style.display="block";load()}
$("go").onclick=async()=>{PW=$("pw").value;if(!PW)return;try{await api("");sessionStorage.setItem("hpw",PW);showApp()}catch(e){if(e.message!=="Unauthorized")$("lerr").textContent=e.message}};
$("pw").addEventListener("keydown",e=>{if(e.key==="Enter")$("go").click()});
$("out").onclick=()=>showLogin("");
$("q").oninput=render;
$("create").onclick=async()=>{try{const r=await api("","POST",{plan:$("plan").value,count:Number($("count").value),note:$("note").value});toast("Created "+r.created.length+" pass(es)");$("note").value="";load()}catch(e){toast("Error: "+e.message)}};
if(PW){api("").then(showApp).catch(()=>showLogin(""))}else showLogin("");
setInterval(()=>{if(PW)load()},30000);
</script></body></html>`;

// Habits licence server — Cloudflare Worker + D1.  24x7 online, laptop ki zaroorat nahi.
// Same API as the old laptop server, so the app works unchanged:
//   POST /api/activate   POST /api/check   GET /api/ping
// Admin panel:  https://<your-worker>.workers.dev/   (ADMIN_PASSWORD se login)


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
