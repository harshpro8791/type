"use client";

import { useEffect, useState } from "react";

import { canonicalId, verifyLicense } from "@/lib/license";
import { saveLicense, type StoredLicense } from "@/lib/license-client";
import { activateOnServer, SERVER_MODE } from "@/lib/license-server";
import ContactSupport from "@/components/ContactSupport";
import TermsModal, { TERMS_VERSION } from "@/components/TermsModal";
import { PLAN_ORDER, PLANS } from "@/lib/plans";

type Props = {
  message?: string;
  onUnlock: (license: StoredLicense) => void;
};

function vibrate(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* ignore */
  }
}

const TERMS_KEY = "momentum-terms-accepted";

/** Full-app gate. The ID + password are verified right here on the device — no internet needed. */
export default function LoginScreen({ message, onUnlock }: Props) {
  const [id, setId] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState<string | null>(message ?? null);
  const [busy, setBusy] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [showTerms, setShowTerms] = useState(false);

  // Remember that the terms were accepted on this phone.
  useEffect(() => {
    try {
      if (localStorage.getItem(TERMS_KEY) === TERMS_VERSION) setAccepted(true);
    } catch {
      /* ignore */
    }
  }, []);

  const submit = async () => {
    if (busy) return;
    if (!id.trim() || !password.trim()) {
      setError("Enter your ID and password.");
      return;
    }
    if (!accepted) {
      setError("Please confirm you are 12+ and accept the Terms & Conditions.");
      vibrate([40, 60, 40]);
      return;
    }
    try {
      localStorage.setItem(TERMS_KEY, TERMS_VERSION);
    } catch {
      /* ignore */
    }
    if (SERVER_MODE) {
      // APK + licence server: the server checks the pair and signs a pass for this phone.
      setBusy(true);
      setError(null);
      const result = await activateOnServer(id, password);
      setBusy(false);
      if (!result.ok) {
        setError(result.error);
        vibrate([40, 60, 40]);
        return;
      }
      saveLicense(result.license);
      vibrate([10, 30, 10, 30, 40]);
      onUnlock(result.license);
      return;
    }
    if (!canonicalId(id)) {
      setError("ID looks wrong — it should look like H-7KX2-QM4P.");
      vibrate([40, 60, 40]);
      return;
    }
    const license = verifyLicense(id, password);
    if (!license) {
      setError("Wrong ID or password.");
      vibrate([40, 60, 40]);
      return;
    }
    const now = new Date();
    const days = PLANS[license.plan].days;
    const stored: StoredLicense = {
      id: license.id,
      password: password.toUpperCase().replace(/[^0-9A-Z]/g, "").replace(/^(.{5})(.{5})$/, "$1-$2"),
      plan: license.plan,
      isAdmin: license.isAdmin,
      activatedAt: now.toISOString(),
      expiresAt: days === null ? null : new Date(now.getTime() + days * 86_400_000).toISOString(),
    };
    saveLicense(stored);
    vibrate([10, 30, 10, 30, 40]);
    onUnlock(stored);
  };

  return (
    <div className="no-scrollbar relative flex h-full w-full flex-col overflow-y-auto bg-black px-6 pb-8 pt-[max(env(safe-area-inset-top),2.5rem)] text-white">
      <div
        className="pointer-events-none absolute left-1/2 top-0 h-80 w-80 -translate-x-1/2 rounded-full"
        style={{ background: "radial-gradient(circle, rgba(61,155,255,0.26) 0%, transparent 68%)" }}
      />

      <div className="relative flex flex-col items-center text-center">
        <img src="/icons/icon-192.png" alt="Momentum" width={76} height={76} className="h-[76px] w-[76px] rounded-[22px] shadow-[0_18px_40px_-14px_rgba(61,155,255,0.7)]" />
        <h1 className="mt-4 text-[26px] font-semibold tracking-[-0.02em]">
          Momentum
        </h1>
        <p className="mt-1 text-[12.5px] text-white/55">Enter your ID-pass to unlock the app</p>
      </div>

      <form
        className="relative mx-auto mt-7 w-full max-w-[320px] space-y-2.5"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <input
          value={id}
          onChange={(e) => setId(e.target.value.toUpperCase())}
          placeholder="ID  ·  e.g. H-7KX2-QM4P"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          autoComplete="username"
          className="w-full rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-3.5 text-[15px] font-semibold tracking-[0.06em] text-white outline-none placeholder:font-medium placeholder:tracking-normal placeholder:text-white/35 focus:border-[#3d9bff]/70"
        />
        <div className="relative">
          <input
            type={showPass ? "text" : "password"}
            value={password}
            onChange={(e) => setPassword(e.target.value.toUpperCase())}
            placeholder="Password  ·  e.g. AB2CD-EF3GH"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            autoComplete="current-password"
            className="w-full rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-3.5 pr-16 text-[15px] font-semibold tracking-[0.06em] text-white outline-none placeholder:font-medium placeholder:tracking-normal placeholder:text-white/35 focus:border-[#3d9bff]/70"
          />
          <button
            type="button"
            onClick={() => setShowPass((v) => !v)}
            className="tap absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-[#86ecff]"
          >
            {showPass ? "hide" : "show"}
          </button>
        </div>
        <label className="flex cursor-pointer items-start gap-2.5 px-1 pt-1">
          <input
            type="checkbox"
            checked={accepted}
            onChange={(e) => {
              setAccepted(e.target.checked);
              if (e.target.checked) setError(null);
            }}
            className="mt-0.5 h-4 w-4 shrink-0 accent-[#3d9bff]"
          />
          <span className="text-[11px] leading-snug text-white/60">
            I am <b className="text-white/85">12 years or older</b> and I accept the{" "}
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                setShowTerms(true);
              }}
              className="font-semibold text-[#86ecff] underline underline-offset-2"
            >
              Terms &amp; Conditions
            </button>
            .
          </span>
        </label>
        {error ? <p className="px-1 text-[11.5px] font-semibold text-[#ff6b5b]">{error}</p> : null}
        <button
          type="submit"
          disabled={busy}
          className="tap w-full rounded-2xl py-3.5 text-[14px] font-semibold text-[#04122b] disabled:opacity-60"
          style={{ background: "linear-gradient(90deg, #86ecff, #3d9bff)" }}
        >
          {busy ? "Checking…" : "Unlock"}
        </button>
        <p className="text-center text-[10px] text-white/35">
          {SERVER_MODE ? "🔒 Needs internet to log in — then works offline" : "🔒 Checked on this device — works offline"}
        </p>
        <ContactSupport className="pt-3" />
      </form>

      <p className="relative mt-5 text-center text-[10.5px] text-white/40">
        <button type="button" onClick={() => setShowTerms(true)} className="tap font-semibold text-[#86ecff]/90 underline underline-offset-2">
          Terms &amp; Conditions
        </button>
        {" · 12+ only"}
      </p>
      {showTerms ? <TermsModal onClose={() => setShowTerms(false)} /> : null}

      <div className="relative mx-auto mt-8 w-full max-w-[320px]">
        <p className="text-center text-[9.5px] font-semibold uppercase tracking-[0.22em] text-white/40">ID-pass types</p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {PLAN_ORDER.map((planId) => {
            const plan = PLANS[planId];
            return (
              <div key={planId} className="rounded-2xl border border-white/10 bg-white/[0.04] p-2.5 text-center">
                <p className="text-[20px]">{plan.icon}</p>
                <p className="mt-1 text-[11px] font-semibold" style={{ color: plan.color }}>
                  {plan.label}
                </p>
                <p className="mt-0.5 text-[9.5px] text-white/45">{plan.short}</p>
              </div>
            );
          })}
        </div>
        <p className="mt-4 text-center text-[10.5px] leading-relaxed text-white/35">
          Every user gets their own unique ID & password. The pass starts at your first login.
        </p>
      </div>
    </div>
  );
}
