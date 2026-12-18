// Admin panel page (served by index.js at "/" and "/admin"). Login = ADMIN_PASSWORD.
export const ADMIN_HTML = String.raw`<!doctype html>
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
