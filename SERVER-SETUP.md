# 🛠 Server + Admin panel banane ka poora process (bina laptop ke)

Tumhara server = **Cloudflare Worker** (free, 24x7). Admin panel usi URL pe khulta hai.
Is rasste me **Node / PC / terminal ki zaroorat nahi** — sab browser se ho jaata hai.
(Cloudflare ke menu ke naam kabhi-kabhi badal jaate hain; agar thoda alag dikhe to naam se milte-julte option dhoondo.)

## Step 1 — Worker banao
1. dash.cloudflare.com pe login karo (free account).
2. **Workers & Pages** → **Create** → **Create Worker** → naam: `habits-license` → **Deploy**.
3. Deploy hone ke baad upar tumhara URL dikhega, jaise `https://habits-license.tumhara-naam.workers.dev`. **Ise copy kar lo.**
4. **Edit code** dabao → editor ka saara code delete karo → repo ki file `worker/dashboard-worker.js` ka **poora content** paste karo → **Deploy**.

## Step 2 — Database (D1) banao aur jodo
1. Left menu: **Storage & databases → D1 SQL database → Create database** → naam `habits-licenses`.
2. Apne Worker pe wapas jao → **Settings → Bindings → Add → D1 database**
   - Variable name: **`DB`** (bilkul yahi, capital me)
   - Database: `habits-licenses` → Save/Deploy.
   (Table apne-aap ban jaati hai, kuch SQL nahi chalani.)

## Step 3 — Keys banao
1. Repo ki file `worker/keygen.html` apne phone/PC ke browser me kholo (download karke).
2. Apna worker URL daalo → **Keys banao**.
3. Teen cheezein milengi: **PUBLIC_KEY**, **PRIVATE_KEY**, aur `license-config.ts` ka content.
   PRIVATE_KEY ko kahin safe save kar lo (notes/password manager). **Kho gayi to sabko naye pass dene padenge.**

## Step 4 — Worker me variables/secrets daalo
Worker → **Settings → Variables and Secrets → Add**:

| Name | Type | Value |
| --- | --- | --- |
| `PUBLIC_KEY` | Text | keygen wali PUBLIC_KEY |
| `PRIVATE_KEY` | **Secret** | keygen wali PRIVATE_KEY |
| `ADMIN_PASSWORD` | **Secret** | apna admin password (lamba, mushkil) |
| `GRACE_DAYS` | Text (optional) | `7` |
| `BIND_DEVICE` | Text (optional) | `1` (ek pass = ek phone) · `0` = kai phones |

**Deploy/Save** dabao.

## Step 5 — Admin panel test karo
Browser me apna worker URL kholo → **Admin password** daalo → **Create pass** →
**Copy login** → ID + password mil gaya. Revoke / Restore / Reset phone / Delete yahin hain.

## Step 6 — App ko server se jodo (GitHub)
1. GitHub repo me `src/lib/license-config.ts` kholo → **Edit** → keygen page ka teesra box (3rd) paste karo → Commit.
2. Wahi push hote hi APK build ho jaata hai (Actions → **Build Android APK**).
3. APK install karo → login screen me Step 5 wala ID + password daalo ✅

## Roz ka kaam
Admin URL kholo → pass banao → user ko bhejo. Kisi ko band karna ho → **Revoke**.
Revoke tab lagta hai jab user ka phone online ho (offline ho to max `GRACE_DAYS` din tak chalega).

## Problem aaye to
| Dikha | Matlab |
| --- | --- |
| Admin page pe "Database not connected" | Step 2 ka binding (`DB`) nahi laga |
| "Keys not set" | `PUBLIC_KEY` / `PRIVATE_KEY` Step 4 me nahi daali |
| App: "answer could not be verified" | APK ki public key worker ki public key se alag hai → Step 3 ka 3rd box dobara `license-config.ts` me daalo, APK dobara banao |
| App: "Can't reach the server" | Phone me internet nahi, ya `LICENSE_SERVER_URL` galat hai |
| "Too many wrong tries" | 10 min ruko |

> Code badalne par `worker/index.js` ya `admin.html.js` edit kiya ho to `node worker/build-single.mjs` chalao — `dashboard-worker.js` dobara ban jaayegi.
