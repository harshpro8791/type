// Verifies the signed licence tokens that the laptop licence server hands out.
// Pure functions only (no app imports) so it can be unit-tested with plain node.

import nacl from "tweetnacl";

export type TokenPayload = {
  v: 1;
  id: string;
  plan: "trial" | "hunter" | "monarch";
  deviceId: string;
  activatedAt: string;
  expiresAt: string | null;
  issuedAt: string;
  /** Offline grace: the app must reach the server again before this moment. */
  validUntil: string;
};

function b64ToBytes(input: string): Uint8Array {
  const std = input.replace(/-/g, "+").replace(/_/g, "/");
  const padded = std + "=".repeat((4 - (std.length % 4)) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

const isIso = (v: unknown): v is string => typeof v === "string" && !Number.isNaN(Date.parse(v));

// A public key copied by eye from a screen is easy to get wrong: l / I / 1 and 0 / O look alike.
// If the exact key does not verify, try those look-alike spellings (at most 1024 combinations).
// A wrong spelling can never verify a forged token: only the real key's private half can sign.
const LOOKALIKES: Record<string, string> = { l: "lI1", I: "lI1", "1": "lI1", "0": "0O", O: "0O" };
const resolvedKeys = new Map<string, Uint8Array>();

function lookAlikeKeys(key: string): string[] {
  let out = [""];
  for (const ch of key) {
    const options = LOOKALIKES[ch] ?? ch;
    const next: string[] = [];
    for (const prefix of out) for (const o of options) next.push(prefix + o);
    out = next;
    if (out.length > 1024) return [key];
  }
  return out;
}

function verifySignature(message: Uint8Array, signature: Uint8Array, publicKeyB64: string): boolean {
  const known = resolvedKeys.get(publicKeyB64);
  if (known) return nacl.sign.detached.verify(message, signature, known);
  for (const candidate of lookAlikeKeys(publicKeyB64)) {
    try {
      const bytes = b64ToBytes(candidate);
      if (bytes.length === 32 && nacl.sign.detached.verify(message, signature, bytes)) {
        resolvedKeys.set(publicKeyB64, bytes);
        return true;
      }
    } catch {
      /* not valid base64 → next spelling */
    }
  }
  return false;
}

/** Returns the payload only if the signature is valid for this public key. */
export function verifyToken(token: string | undefined | null, publicKeyB64: string): TokenPayload | null {
  try {
    if (!token || !publicKeyB64) return null;
    const [body, sig] = token.split(".");
    if (!body || !sig) return null;
    const message = b64ToBytes(body);
    const signature = b64ToBytes(sig);
    if (signature.length !== 64) return null;
    if (!verifySignature(message, signature, publicKeyB64)) return null;
    const p = JSON.parse(new TextDecoder().decode(message)) as Partial<TokenPayload>;
    if (p.v !== 1 || typeof p.id !== "string" || typeof p.deviceId !== "string") return null;
    if (p.plan !== "trial" && p.plan !== "hunter" && p.plan !== "monarch") return null;
    if (!isIso(p.activatedAt) || !isIso(p.issuedAt) || !isIso(p.validUntil)) return null;
    if (p.expiresAt !== null && !isIso(p.expiresAt)) return null;
    return p as TokenPayload;
  } catch {
    return null;
  }
}
