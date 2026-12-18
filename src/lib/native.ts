"use client";

// Native helpers for the Android app (Capacitor). Everything is a no-op on
// the web, and plugins are loaded lazily so the web bundle stays small.

import { registerPlugin } from "@capacitor/core";
import { upcomingRings, type AlarmConfig } from "@/lib/alarm";
import { randomMentorQuote } from "@/lib/quotes";

export const IS_APK = process.env.NEXT_PUBLIC_APP_MODE === "apk";

// ── Camera cutout → decides whether the Focus Island is shown ─────────

type CutoutRect = { left: number; top: number; right: number; bottom: number };
export type CutoutKind = "punch-hole" | "notch" | "none" | "unknown";
export type CutoutInfo = { kind: CutoutKind; centerX: number };

/**
 * Punch-hole cameras are round holes that float below the screen edge (or a
 * corner "pill" of two holes). Waterdrop / wide notches are centred, wider
 * than tall and attached to the top edge.
 */
export function classifyCutout(rects: CutoutRect[], screenWidth: number): CutoutInfo {
  const top = rects.filter((r) => r.top < 260 && r.right > r.left && r.bottom > r.top);
  if (top.length === 0 || screenWidth <= 0) return { kind: "none", centerX: 0.5 };
  const r = top[0];
  const w = r.right - r.left;
  const h = r.bottom - r.top;
  const ratio = w / h;
  const center = (r.left + r.right) / 2 / screenWidth;
  const centred = center > 0.4 && center < 0.6;
  const floating = r.top > 0; // a gap above it → a hole, not a notch
  const punchHole = ratio <= 1.6 || (floating && ratio <= 3) || (ratio <= 2.8 && !centred);
  return { kind: punchHole ? "punch-hole" : "notch", centerX: Math.min(0.82, Math.max(0.18, center)) };
}

function measureTopInset(): number {
  try {
    const probe = document.createElement("div");
    probe.style.cssText = "position:fixed;top:0;left:0;padding-top:env(safe-area-inset-top);visibility:hidden;pointer-events:none";
    document.body.appendChild(probe);
    const value = parseFloat(getComputedStyle(probe).paddingTop) || 0;
    probe.remove();
    return value;
  } catch {
    return 0;
  }
}

let cutoutPromise: Promise<CutoutInfo> | null = null;

export function getCutoutInfo(): Promise<CutoutInfo> {
  if (cutoutPromise) return cutoutPromise;
  cutoutPromise = (async (): Promise<CutoutInfo> => {
    if (IS_APK) {
      try {
        const Cutout = registerPlugin<{ getCutout(): Promise<{ rects: CutoutRect[]; screenWidth: number }> }>("Cutout");
        const res = await Cutout.getCutout();
        return classifyCutout(res.rects ?? [], res.screenWidth || window.innerWidth * window.devicePixelRatio);
      } catch {
        return { kind: "unknown", centerX: 0.5 };
      }
    }
    // Web: only iPhones with a Dynamic Island report a tall top safe area (~59px).
    const inset = measureTopInset();
    return { kind: inset >= 51 ? "punch-hole" : inset > 0 ? "notch" : "none", centerX: 0.5 };
  })();
  return cutoutPromise;
}

export type IslandMode = "auto" | "always" | "off";
const ISLAND_KEY = "habits-island-mode";
export const ISLAND_EVENT = "habits-island-mode";

export function getIslandMode(): IslandMode {
  try {
    const v = localStorage.getItem(ISLAND_KEY);
    return v === "always" || v === "off" ? v : "auto";
  } catch {
    return "auto";
  }
}

export function setIslandMode(mode: IslandMode) {
  try {
    localStorage.setItem(ISLAND_KEY, mode);
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event(ISLAND_EVENT));
}

// ── Real native alarm + notifications (our own Android plugin "HabitsNative") ───
//
// • Wake-up alarm  → AlarmManager alarm-clock + a foreground service that loops the sound on the ALARM
//   volume until the mission is finished. Survives swiping the notification away, removing the app
//   from Recents, Doze and reboots.
// • Quotes / 8 PM reminder → scheduled system notifications that appear in the phone's notification panel.
//
// IMPORTANT: never `await` or return the plugin object itself (Capacitor plugin proxies look "thenable"
// and the await never finishes). Only call its methods, and always through call() below.

type NativeStatus = {
  notifications: boolean;
  exactAlarms: boolean;
  batteryUnrestricted: boolean;
  ringing: boolean;
  ringAt: number;
  sdk: number;
  alarmsScheduled: number;
  nextAlarmAt: number;
  nudgesScheduled: number;
};
type NudgeItem = {
  id: number;
  at: number;
  title: string;
  body: string;
  /** Re-arm the same slot this many ms after it fired (keeps it coming even if the app is never opened). */
  renew?: number;
  renewTitle?: string;
  renewBody?: string;
};
interface HabitsNativePlugin {
  getStatus(): Promise<NativeStatus>;
  requestNotifications(): Promise<NativeStatus>;
  openAppSettings(): Promise<void>;
  openNotificationSettings(): Promise<void>;
  openExactAlarmSettings(): Promise<void>;
  requestBatteryExemption(): Promise<void>;
  scheduleAlarms(options: { times: number[] }): Promise<NativeStatus & { exact: boolean }>;
  cancelAlarms(): Promise<NativeStatus>;
  stopAlarm(): Promise<NativeStatus>;
  scheduleNudges(options: { group: string; items: NudgeItem[] }): Promise<{ scheduled: number; exact: boolean }>;
  cancelNudges(options: { group: string }): Promise<void>;
}
const Native = registerPlugin<HabitsNativePlugin>("HabitsNative");

const PERM_KEY = "habits-native-notify";
const BUILD_TAG = "momentum v6";
let lastError = "";
const noteError = (where: string, e: unknown) => {
  lastError = `${where}: ${e instanceof Error ? e.message : String(e)}`;
};

/** Fired after the notification permission question was answered, so schedules can be (re)built. */
export const NATIVE_PERM_EVENT = "habits-native-perm";
const QUOTE_DAYS = 14; // quotes keep coming for two weeks even if the app is not opened
const QUOTE_BASE = 1000;
const REMINDER_BASE = 2000;
const REMINDER_DAYS = 7;
const LATE_ID = 2020; // "last call" at 9:45 PM
const MISSED_ID = 2030; // next-morning "you missed ..." alert
const DAY_MS = 86_400_000;
const TEST_ID = 4000;
const ALARM_COUNT = 30; // the next 30 occurrences are always scheduled in advance

/** Run one native call: never throws, never hangs for more than 8 s. */
async function call<T>(where: string, fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await Promise.race([
      fn(),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timed out after 8 s")), 8000)),
    ]);
  } catch (e) {
    noteError(where, e);
    return fallback;
  }
}

function remember(granted: boolean) {
  try {
    localStorage.setItem(PERM_KEY, granted ? "granted" : "denied");
  } catch {
    /* ignore */
  }
}

export function nativeNotifyGranted(): boolean {
  try {
    return localStorage.getItem(PERM_KEY) === "granted";
  } catch {
    return false;
  }
}

export async function getNativeStatus(): Promise<NativeStatus | null> {
  if (!IS_APK) return null;
  return call<NativeStatus | null>("status", () => Native.getStatus(), null);
}

/** The real, current Android permission (the user may change it in system settings any time). */
export async function permissionGranted(): Promise<boolean> {
  const status = await getNativeStatus();
  const granted = Boolean(status?.notifications);
  if (status) remember(granted);
  return granted;
}

export async function requestNativeNotifications(exactAlarm = false): Promise<boolean> {
  if (!IS_APK) return false;
  const status = await call<NativeStatus | null>("permission", () => Native.requestNotifications(), null);
  const granted = Boolean(status?.notifications);
  if (status) remember(granted);
  if (exactAlarm && status && !status.exactAlarms) {
    await call("exact-alarm", () => Native.openExactAlarmSettings(), undefined);
  }
  try {
    window.dispatchEvent(new Event(NATIVE_PERM_EVENT)); // → schedules are rebuilt with the new permission
  } catch {
    /* ignore */
  }
  return granted;
}

export async function openNativeSettings(kind: "app" | "notifications" | "battery" | "exact") {
  if (!IS_APK) return;
  if (kind === "app") await call("settings", () => Native.openAppSettings(), undefined);
  else if (kind === "notifications") await call("settings", () => Native.openNotificationSettings(), undefined);
  else if (kind === "battery") await call("settings", () => Native.requestBatteryExemption(), undefined);
  else await call("settings", () => Native.openExactAlarmSettings(), undefined);
}

/** A random moment inside [fromHour, toHour) of the given day. */
function randomTimeIn(day: Date, fromHour: number, toHour: number): Date {
  const at = new Date(day);
  const minutes = fromHour * 60 + Math.floor(Math.random() * (toHour - fromHour) * 60);
  at.setHours(Math.floor(minutes / 60), minutes % 60, Math.floor(Math.random() * 60), 0);
  return at;
}

/**
 * Mentor quotes at random times: 3 a day (morning / afternoon / evening window, a different random minute
 * every time) for the next two weeks. Each slot also re-arms itself 14 days later, so quotes keep arriving
 * even if the app is not opened for weeks.
 */
export async function scheduleNativeQuotes(enabled: boolean) {
  if (!IS_APK) return;
  if (!enabled || !(await permissionGranted())) {
    await call("quotes", () => Native.cancelNudges({ group: "quotes" }), undefined);
    return;
  }
  const items: NudgeItem[] = [];
  const now = Date.now();
  const windows: [number, number][] = [
    [9, 12],
    [13, 17],
    [17.5, 21.5],
  ];
  for (let d = 0; d < QUOTE_DAYS; d += 1) {
    const day = new Date();
    day.setDate(day.getDate() + d);
    for (const [from, to] of windows) {
      const at = randomTimeIn(day, from, to);
      if (at.getTime() <= now + 60_000) continue;
      const { mentor, quote } = randomMentorQuote();
      items.push({
        id: QUOTE_BASE + items.length,
        at: at.getTime(),
        title: `${mentor.name} · ${mentor.title}`,
        body: quote,
        renew: QUOTE_DAYS * DAY_MS,
      });
    }
  }
  await call("quotes", () => Native.scheduleNudges({ group: "quotes", items }), undefined);
}

/**
 * Habit alerts (all built from what is still pending right now, and rebuilt whenever that changes):
 *  • 8:00 PM  every evening for a week: today's pending habits / a streak nudge
 *  • 9:45 PM  "last call" tonight, only while habits are still pending
 *  • 8:30 AM  tomorrow: "you missed ..." — only appears if the habits really stay undone (finish them and it is removed)
 */
export async function scheduleNativeReminder(pendingNames: string[], enabled: boolean) {
  if (!IS_APK) return;
  if (!enabled || !(await permissionGranted())) {
    await call("reminder", () => Native.cancelNudges({ group: "reminder" }), undefined);
    return;
  }
  const items: NudgeItem[] = [];
  const now = Date.now();
  const count = pendingNames.length;
  const names = pendingNames.slice(0, 2).join(", ") + (count > 2 ? ` +${count - 2} more` : "");
  const plural = count === 1 ? "" : "s";
  const generic = {
    renewTitle: "🔥 Don't break your streak",
    renewBody: "Open Momentum and clear today's quests before midnight.",
  };
  for (let d = 0; d < REMINDER_DAYS; d += 1) {
    const at = new Date();
    at.setDate(at.getDate() + d);
    at.setHours(20, 0, 0, 0);
    if (at.getTime() <= now) continue;
    if (d === 0 && count === 0) continue;
    items.push({
      id: REMINDER_BASE + d,
      at: at.getTime(),
      title: d === 0 ? `🔥 ${count} habit${plural} still pending` : generic.renewTitle,
      body: d === 0 ? `${names} — finish before midnight or face a penalty quest.` : generic.renewBody,
      renew: REMINDER_DAYS * DAY_MS,
      ...generic,
    });
  }
  if (count > 0) {
    const late = new Date();
    late.setHours(21, 45, 0, 0);
    if (late.getTime() > now) {
      items.push({
        id: LATE_ID,
        at: late.getTime(),
        title: `⏳ Last call — ${count} habit${plural} left`,
        body: `${names}. Midnight is close — finish now and keep your streak.`,
      });
    }
    const morning = new Date();
    morning.setDate(morning.getDate() + 1);
    morning.setHours(8, 30, 0, 0);
    items.push({
      id: MISSED_ID,
      at: morning.getTime(),
      title: `⚠️ You missed ${count} habit${plural} yesterday`,
      body: `${names} — a penalty quest is waiting for you today. Open Momentum and clear it.`,
    });
  }
  await call("reminder", () => Native.scheduleNudges({ group: "reminder", items }), undefined);
}

/**
 * Wake-up alarm that works with the app closed. The next 30 occurrences are scheduled as real
 * alarm-clock alarms (plus an optional one-off, e.g. a snooze). When one fires, a foreground service
 * rings on the alarm volume until stopNativeAlarm() is called after the mission.
 */
export async function scheduleNativeAlarm(cfg: AlarmConfig | null, overrideAt?: Date) {
  if (!IS_APK) return;
  const times: number[] = [];
  if (overrideAt) times.push(overrideAt.getTime());
  if (cfg?.enabled) for (const d of upcomingRings(cfg, ALARM_COUNT)) times.push(d.getTime());
  if (times.length === 0) {
    await call("alarm", () => Native.cancelAlarms(), null);
    return;
  }
  await call("alarm", () => Native.scheduleAlarms({ times }), null);
}

/** Stop the ringing (mission done, or snoozed). */
export async function stopNativeAlarm() {
  if (!IS_APK) return;
  await call("stop-alarm", () => Native.stopAlarm(), null);
}

/** True while the phone's own alarm is ringing right now. */
export async function isNativeRinging(): Promise<boolean> {
  const status = await getNativeStatus();
  return Boolean(status?.ringing);
}

/** "Does it really work with the app closed?" — a notification in `seconds` seconds. */
export async function testNativeNotification(seconds = 15): Promise<"sent" | "denied" | "error"> {
  if (!IS_APK) return "error";
  if (!(await requestNativeNotifications())) return "denied";
  const res = await call<{ scheduled: number } | null>(
    "test",
    () =>
      Native.scheduleNudges({
        group: "test",
        items: [{ id: TEST_ID, at: Date.now() + seconds * 1000, title: "✅ Notifications work", body: "This arrived with the app closed. You are all set." }],
      }),
    null,
  );
  return res && res.scheduled > 0 ? "sent" : "error";
}

/** Rings the REAL alarm in `seconds` seconds (then restores the normal schedule). Close the app to test. */
export async function testNativeAlarm(cfg: AlarmConfig | null, seconds = 30): Promise<boolean> {
  if (!IS_APK) return false;
  await requestNativeNotifications(true);
  const times = [Date.now() + seconds * 1000];
  if (cfg?.enabled) for (const d of upcomingRings(cfg, ALARM_COUNT - 1)) times.push(d.getTime());
  const res = await call<NativeStatus | null>("test-alarm", () => Native.scheduleAlarms({ times }), null);
  return Boolean(res && res.alarmsScheduled > 0);
}

export function lastNativeError(): string {
  return lastError;
}

/** Plain-language health check shown in the You tab, so a silent failure becomes visible. */
export async function nativeDiagnostics(): Promise<string[]> {
  const out: string[] = [`Build: ${BUILD_TAG} · APK mode: ${IS_APK ? "yes" : "NO (notifications are APK-only)"}`];
  if (!IS_APK) return out;
  const s = await getNativeStatus();
  if (!s) {
    out.push("Native alarm plugin: NOT RESPONDING ❌");
    if (lastError) out.push(`Last error: ${lastError}`);
    return out;
  }
  const when = (ms: number) => (ms > 0 ? new Date(ms).toLocaleString() : "none");
  out.push("Native alarm plugin: loaded ✅");
  out.push(`Notifications: ${s.notifications ? "allowed ✅" : "BLOCKED ❌ (tap “Allow notifications”)"}`);
  out.push(`Exact alarms: ${s.exactAlarms ? "allowed ✅" : "NOT allowed ❌ (needed for the alarm)"}`);
  out.push(`Battery: ${s.batteryUnrestricted ? "unrestricted ✅" : "optimised ⚠ (tap “Allow background”)"}`);
  out.push(`Alarms scheduled: ${s.alarmsScheduled} · next: ${when(s.nextAlarmAt)}`);
  out.push(`Quotes / reminders scheduled: ${s.nudgesScheduled}`);
  out.push(`Ringing right now: ${s.ringing ? "YES" : "no"} · Android API ${s.sdk}`);
  if (lastError) out.push(`Last error: ${lastError}`);
  return out;
}

/**
 * Calls back whenever the phone's alarm is ringing and the app is on screen (opened from the alarm
 * notification, or the lock-screen alarm screen), so the wake-up mission can start.
 */
export function onNativeAlarmTap(callback: () => void): () => void {
  if (!IS_APK) return () => undefined;
  let stopped = false;
  let busy = false;
  const check = async () => {
    if (stopped || busy || document.visibilityState !== "visible") return;
    busy = true;
    try {
      if (await isNativeRinging()) {
        if (!stopped) callback();
      }
    } finally {
      busy = false;
    }
  };
  void check();
  const timer = setInterval(() => void check(), 3000);
  const onWake = () => void check();
  document.addEventListener("visibilitychange", onWake);
  window.addEventListener("focus", onWake);
  return () => {
    stopped = true;
    clearInterval(timer);
    document.removeEventListener("visibilitychange", onWake);
    window.removeEventListener("focus", onWake);
  };
}

// ── Status-bar icon colour follows the app theme ───────────────────────

export async function setNativeBarStyle(mode: "dark" | "light") {
  if (!IS_APK) return;
  try {
    const { SystemBars, SystemBarsStyle } = await import("@capacitor/core");
    await SystemBars.setStyle({ style: mode === "light" ? SystemBarsStyle.Light : SystemBarsStyle.Dark });
  } catch {
    /* older shell */
  }
}

// ── Files: save/share a backup (downloads don't exist inside an APK) ──

export async function shareFileNative(name: string, text: string): Promise<boolean> {
  if (!IS_APK) return false;
  try {
    const { Directory, Encoding, Filesystem } = await import("@capacitor/filesystem");
    const { Share } = await import("@capacitor/share");
    const file = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
    await Share.share({ title: name, url: file.uri, dialogTitle: "Save your habits backup" });
    return true;
  } catch {
    return false;
  }
}
