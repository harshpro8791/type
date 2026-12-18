"use client";

export const TERMS_VERSION = "1";

const SECTIONS: { title: string; body: string }[] = [
  {
    title: "1. Age requirement (12+)",
    body: "You must be at least 12 years old to use Momentum. If you are under 18, please use the app with the knowledge and permission of a parent or guardian. If you are younger than 12 you must not create an account or log in.",
  },
  {
    title: "2. Your ID & password",
    body: "Your ID-pass is personal. Do not share, sell or publish it. Each ID-pass belongs to one user and may be used on a limited number of devices. You are responsible for everything done with your ID-pass.",
  },
  {
    title: "3. Validity, plans & revoking",
    body: "An ID-pass is valid for the plan it was issued for (for example 1 month, 6 months or lifetime). The validity starts at your first login. An ID-pass that is shared, resold, misused or abused can be blocked or revoked at any time, without a refund.",
  },
  {
    title: "4. Your data stays on your phone",
    body: "Your habits, notes, photos, measurements and focus history are stored on your device. Nothing of this is uploaded unless you export a backup yourself. If you uninstall the app or clear its data, this information is lost, so please use Backup → Export regularly.",
  },
  {
    title: "5. Notifications & alarm",
    body: "Quotes, reminders and the wake-up alarm use your phone's notification and alarm system. Some phones (Xiaomi, Realme, Oppo, Vivo, Samsung, etc.) stop apps in the background, which can delay or block them. Allow notifications, alarms & reminders and set battery to “No restrictions” for the best result. We cannot guarantee that every notification or alarm arrives on time. Do not rely on Momentum alone for anything critical such as medicine, flights or exams.",
  },
  {
    title: "6. Health & wellbeing",
    body: "Momentum is a self-improvement tool. It is not medical advice. Habits, workouts, diet or sleep changes are your own choice and responsibility. Talk to a doctor before making major changes to your health routine.",
  },
  {
    title: "7. Acceptable use",
    body: "Do not copy, modify, reverse-engineer, redistribute or resell the app or its ID-passes. Do not try to bypass the login or licence check.",
  },
  {
    title: "8. No warranty",
    body: "The app is provided “as is”. We work hard to keep it reliable, but we do not promise that it will be error-free or always available, and we are not liable for any loss of data, streaks, time or other damage arising from its use.",
  },
  {
    title: "9. Changes & contact",
    body: "These terms may be updated when the app is updated. Continuing to use Momentum means you accept the current terms. For help, use the Contact support option on the login screen.",
  },
];

/** Full-screen Terms & Conditions sheet. */
export default function TermsModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[300] flex flex-col justify-end bg-black/70 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Terms and conditions">
      <button type="button" aria-label="Close" className="absolute inset-0 cursor-default" onClick={onClose} />
      <div className="relative mx-auto flex max-h-[86%] w-full max-w-[480px] flex-col rounded-t-[28px] border border-white/10 bg-[#0c0c0e] text-white shadow-2xl">
        <div className="flex items-center justify-between px-5 pb-2 pt-4">
          <div>
            <h2 className="text-[17px] font-semibold tracking-[-0.01em]">Terms &amp; Conditions</h2>
            <p className="text-[10.5px] text-white/45">Momentum · please read before you continue</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="tap rounded-full border border-white/10 bg-white/[0.06] px-3 py-1.5 text-[11.5px] font-semibold"
          >
            Close
          </button>
        </div>

        <div className="mx-5 mb-3 rounded-2xl border border-[#3d9bff]/40 bg-[#3d9bff]/10 px-3.5 py-2.5 text-[12px] font-semibold leading-snug text-[#bfe3ff]">
          🔞 You must be 12 years or older to use this app.
        </div>

        <div className="no-scrollbar flex-1 space-y-3.5 overflow-y-auto px-5 pb-4">
          {SECTIONS.map((section) => (
            <section key={section.title}>
              <h3 className="text-[12.5px] font-semibold text-[#86ecff]">{section.title}</h3>
              <p className="mt-1 text-[11.5px] leading-relaxed text-white/65">{section.body}</p>
            </section>
          ))}
        </div>

        <div className="px-5 pb-[max(env(safe-area-inset-bottom),1rem)] pt-2">
          <button
            type="button"
            onClick={onClose}
            className="tap w-full rounded-2xl py-3 text-[13.5px] font-semibold text-[#04122b]"
            style={{ background: "linear-gradient(90deg, #86ecff, #3d9bff)" }}
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
