# Momentum · Online licence server (Cloudflare Worker)

Laptop / ngrok / Termux ki zaroorat **nahi**. Cloudflare free plan pe 24x7 chalta hai.
Yahi se tum ID + password banaoge, aur **Revoke** dabate hi user ka app lock ho jayega
(jab user ka phone online hoga; offline hai to max 7 din me).

## Ek baar ka setup (10 min)

Node.js (nodejs.org → LTS) aur free Cloudflare account chahiye.

```
cd worker
npx wrangler login
npx wrangler d1 create habits-licenses
```
Last command ek `database_id` dikhayegi → `worker/wrangler.toml` me `PASTE_DATABASE_ID_HERE` ki jagah paste karo.

```
npx wrangler deploy
```
Ye tumhe URL dega, jaise `https://habits-license.TUMHARA-NAAM.workers.dev`. Ab **project ke root folder** me:

```
node worker/keygen.mjs https://habits-license.TUMHARA-NAAM.workers.dev
```
Ye keys banata hai, `src/lib/license-config.ts` aur `wrangler.toml` me public key + URL bhar deta hai,
aur 2 secret commands print karta hai. Unhe `worker` folder me chalao:

```
cd worker
npx wrangler secret put ADMIN_PASSWORD     (apna admin password — lamba rakho)
npx wrangler secret put PRIVATE_KEY        (keygen ne jo lambi line print ki wo paste karo)
npx wrangler deploy
```

Last me `src/lib/license-config.ts` GitHub pe upload karo aur APK build karo. Bas.

## Roz ka kaam

Browser me apna worker URL kholo → admin password → **Create pass** → **Copy login** → user ko bhejo.
Revoke / Restore / Reset phone / Delete wahin se.

## Dhyan rakho

- `worker/keys.local.json` **kabhi GitHub pe upload mat karo** (private key). Iska backup rakho — kho gayi to sabko naye pass dene padenge.
- Public key badli to purane APK kaam nahi karenge, isliye keygen dobara chalane par purani keys hi use hoti hain.
- Offline grace badalna ho: `wrangler.toml` me `GRACE_DAYS`. Ek pass kai phones pe: `BIND_DEVICE = "0"`.
- Wrong password 15 baar (user) / 8 baar (admin) → 10 min ke liye block.
