// Ek baar chalao (project folder me):   node worker/keygen.mjs https://habits-license.<tumhara-naam>.workers.dev
// - signing keys banata hai (worker/keys.local.json — PRIVATE, GitHub pe mat daalna)
// - PUBLIC key + server URL ko src/lib/license-config.ts me likh deta hai
// - PUBLIC key ko worker/wrangler.toml me likh deta hai
// - tumhe 2 secret commands print karta hai
import { generateKeyPairSync } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const keysFile = join(here, "keys.local.json");
const url = (process.argv[2] || "").trim().replace(/\/+$/, "");
if (url && !/^https:\/\/[^\s"']+$/.test(url)) {
  console.error("✗ URL https:// se shuru hona chahiye");
  process.exit(1);
}

let keys;
if (existsSync(keysFile)) {
  keys = JSON.parse(readFileSync(keysFile, "utf8"));
  console.log("✓ Purani keys use ho rahi hain (keys.local.json)");
} else {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const der = publicKey.export({ type: "spki", format: "der" });
  keys = {
    note: "PRIVATE FILE. Kabhi GitHub pe upload mat karna. Kho gayi to sabko naye pass dene padenge.",
    privateKey: privateKey.export({ type: "pkcs8", format: "der" }).toString("base64"),
    publicKey: der.subarray(der.length - 32).toString("base64"),
  };
  writeFileSync(keysFile, JSON.stringify(keys, null, 2));
  console.log("✓ Nayi keys bani: worker/keys.local.json");
}

const toml = join(here, "wrangler.toml");
writeFileSync(toml, readFileSync(toml, "utf8").replace(/PUBLIC_KEY = ".*"/, `PUBLIC_KEY = "${keys.publicKey}"`));
console.log("✓ Public key wrangler.toml me likh di");

const cfg = join(here, "..", "src", "lib", "license-config.ts");
if (existsSync(cfg)) {
  let t = readFileSync(cfg, "utf8");
  t = t.replace(/export const LICENSE_PUBLIC_KEY = ".*";/, `export const LICENSE_PUBLIC_KEY = "${keys.publicKey}";`);
  if (url) t = t.replace(/export const LICENSE_SERVER_URL = ".*";/, `export const LICENSE_SERVER_URL = "${url}";`);
  writeFileSync(cfg, t);
  console.log("✓ src/lib/license-config.ts update ho gaya" + (url ? "" : "  (URL abhi khali hai — URL ke saath dobara chalao)"));
} else {
  console.log("\nsrc/lib/license-config.ts GitHub pe aisa banao:\n");
  console.log(`export const LICENSE_SERVER_URL = "${url}";`);
  console.log(`export const LICENSE_PUBLIC_KEY = "${keys.publicKey}";`);
}

console.log("\nAb ye 2 commands (worker folder me) chalao — password/value poochega, paste karo:\n");
console.log("  npx wrangler secret put ADMIN_PASSWORD     ← apna admin panel password (lamba rakho)");
console.log("  npx wrangler secret put PRIVATE_KEY        ← ye paste karo:\n");
console.log(keys.privateKey + "\n");
