// Makes worker/dashboard-worker.js — ek hi file, Cloudflare dashboard ke editor me paste karne ke liye.
//   node worker/build-single.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "admin.html.js"), "utf8").replace(/^export const ADMIN_HTML/m, "const ADMIN_HTML");
const main = readFileSync(join(here, "index.js"), "utf8").replace(/^import \{ ADMIN_HTML \} from .*\n/m, "");
writeFileSync(join(here, "dashboard-worker.js"), `// AUTO-GENERATED (node worker/build-single.mjs) — poori file Cloudflare editor me paste karo.\n${html}\n${main}`);
console.log("✓ worker/dashboard-worker.js ready");
