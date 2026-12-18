"use client";

export const TELEGRAM_HANDLE = "@trackwithharsh";
export const TELEGRAM_URL = "https://t.me/trackwithharsh";

/** "ID-pass not working? Contact us on Telegram" line shown under the login / lock screens. */
export default function ContactSupport({ className = "" }: { className?: string }) {
  return (
    <div className={`text-center ${className}`}>
      <p className="text-[11px] text-white/45">ID-pass kaam nahi kar raha? / ID-pass won&apos;t work?</p>
      <a
        href={TELEGRAM_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="tap mt-1.5 inline-flex items-center gap-1.5 rounded-full border border-[#3d9bff]/40 bg-[#3d9bff]/10 px-4 py-2 text-[12px] font-semibold text-[#86ecff]"
      >
        <span aria-hidden>✈️</span> Contact us on Telegram · {TELEGRAM_HANDLE}
      </a>
    </div>
  );
}
