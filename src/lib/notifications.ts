// Local (on-device) notifications. Nothing goes through a server.
// We schedule one-off notifications for the next 7 days and re-plan them whenever
// food is logged, settings change, or the app is opened. That lets reminders be
// smart: e.g. skip "log lunch" if lunch is already logged, and make the evening
// check-in reflect what you actually ate.
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { addDays, fromDateKey, todayKey } from './date';
import { totalsFor } from './nutrition';
import type { AppData } from './types';

const CHANNEL_ID = 'reminders';
const DAYS_AHEAD = 7;
const INSTANT_ID = 999_001;

export const isNative = () => Capacitor.isNativePlatform();

export interface PlannedNotification {
  id: number;
  title: string;
  body: string;
  at: Date;
}

/** True if a reminder's job is already done for that day (so it can be skipped). */
function reminderDone(data: AppData, meal: string, dateKey: string): boolean {
  if (meal === 'always') return false;
  if (meal === 'weight') return data.weights.some((w) => w.date === dateKey);
  return data.logs.some((l) => l.date === dateKey && (meal === 'any' || l.meal === meal));
}

function atTime(dateKey: string, hhmm: string): Date {
  const [h, m] = hhmm.split(':').map(Number);
  const d = fromDateKey(dateKey);
  d.setHours(h || 0, m || 0, 0, 0);
  return d;
}

export function summaryMessage(data: AppData, dateKey: string): { title: string; body: string } | null {
  const ns = data.settings.notifications;
  const goal = data.goals.calories;
  const eaten = Math.round(totalsFor(data.logs, dateKey).calories ?? 0);
  if (goal <= 0) return null;
  const pct = (eaten / goal) * 100;
  if (ns.overWarning && pct > 100 + ns.overPercent) {
    return {
      title: 'Over your calorie goal',
      body: `You're at ${eaten} of ${goal} kcal today (${Math.round(eaten - goal)} over).`,
    };
  }
  if (ns.underWarning && pct < ns.underPercent) {
    return eaten === 0
      ? { title: 'Nothing logged today', body: `Don't forget to log your meals. Goal: ${goal} kcal.` }
      : {
          title: 'Under your calorie goal',
          body: `You've logged ${eaten} of ${goal} kcal. Eating too little can slow progress — or log anything you missed.`,
        };
  }
  if (ns.onTrackNote) {
    return { title: 'On track today', body: `${eaten} of ${goal} kcal logged. Nice work!` };
  }
  return null;
}

/** Works out every notification for the next week. Pure, so it's easy to test. */
export function planNotifications(data: AppData, now = new Date()): PlannedNotification[] {
  const ns = data.settings.notifications;
  if (!ns.enabled) return [];
  const out: PlannedNotification[] = [];
  const today = todayKey();
  for (let day = 0; day < DAYS_AHEAD; day++) {
    const dateKey = addDays(today, day);
    ns.mealReminders.forEach((r, idx) => {
      if (!r.enabled) return;
      const at = atTime(dateKey, r.time);
      if (at <= now) return;
      if (ns.skipIfLogged && reminderDone(data, r.meal, dateKey)) return;
      const weight = r.meal === 'weight';
      out.push({
        id: day * 100 + idx + 1,
        title: r.label || (weight ? 'Time to log your weight' : 'Time to log a meal'),
        body: weight
          ? 'Tap to record this morning\'s weigh-in.'
          : r.meal === 'always'
            ? 'Tap to open Calorie Tracker.'
            : 'Tap to open Calorie Tracker and log what you ate.',
        at,
      });
    });
    if (ns.summaryEnabled) {
      const at = atTime(dateKey, ns.summaryTime);
      const msg = summaryMessage(data, dateKey);
      if (at > now && msg) out.push({ id: day * 100 + 99, ...msg, at });
    }
  }
  return out;
}

export async function ensureChannel() {
  if (Capacitor.getPlatform() !== 'android') return;
  try {
    await LocalNotifications.createChannel({
      id: CHANNEL_ID,
      name: 'Meal reminders & calorie alerts',
      description: 'Reminders to log meals and daily calorie check-ins',
      importance: 4,
      visibility: 1,
    });
  } catch {
    // channel may already exist
  }
}

export async function requestPermission(): Promise<boolean> {
  if (!isNative()) {
    if (typeof Notification === 'undefined') return false;
    const r = await Notification.requestPermission();
    return r === 'granted';
  }
  const status = await LocalNotifications.requestPermissions();
  await ensureChannel();
  return status.display === 'granted';
}

export async function permissionStatus(): Promise<string> {
  if (!isNative()) return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
  const s = await LocalNotifications.checkPermissions();
  return s.display;
}

/** Android 12+: exact alarms make reminders fire on the minute. */
export async function exactAlarmStatus(): Promise<string | null> {
  if (Capacitor.getPlatform() !== 'android') return null;
  try {
    const r = await LocalNotifications.checkExactNotificationSetting();
    return r.exact_alarm;
  } catch {
    return null;
  }
}

export async function openExactAlarmSettings() {
  try {
    await LocalNotifications.changeExactNotificationSetting();
  } catch {
    // not supported on this Android version
  }
}

let rescheduleTimer: ReturnType<typeof setTimeout> | undefined;

/** Debounced re-plan of all scheduled notifications. */
export function reschedule(data: AppData) {
  clearTimeout(rescheduleTimer);
  rescheduleTimer = setTimeout(() => void rescheduleNow(data), 400);
}

export async function rescheduleNow(data: AppData) {
  if (!isNative()) return;
  try {
    const pending = await LocalNotifications.getPending();
    const ours = pending.notifications.filter((n) => n.id !== INSTANT_ID);
    if (ours.length) {
      await LocalNotifications.cancel({ notifications: ours.map((n) => ({ id: n.id })) });
    }
    const planned = planNotifications(data);
    if (!planned.length) return;
    if ((await permissionStatus()) !== 'granted') return;
    await ensureChannel();
    await LocalNotifications.schedule({
      notifications: planned.map((p) => ({
        id: p.id,
        title: p.title,
        body: p.body,
        channelId: CHANNEL_ID,
        schedule: { at: p.at, allowWhileIdle: true },
        smallIcon: 'ic_stat_notify',
        extra: { tab: 'today' },
      })),
    });
  } catch (e) {
    console.warn('Could not schedule notifications', e);
  }
}

export async function notifyNow(title: string, body: string) {
  if (isNative()) {
    try {
      if ((await permissionStatus()) !== 'granted') return;
      await ensureChannel();
      await LocalNotifications.schedule({
        notifications: [
          {
            id: INSTANT_ID,
            title,
            body,
            channelId: CHANNEL_ID,
            schedule: { at: new Date(Date.now() + 1000), allowWhileIdle: true },
            smallIcon: 'ic_stat_notify',
          },
        ],
      });
    } catch (e) {
      console.warn(e);
    }
  } else if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
    new Notification(title, { body });
  }
}

export async function pendingCount(): Promise<number> {
  if (!isNative()) return 0;
  try {
    return (await LocalNotifications.getPending()).notifications.length;
  } catch {
    return 0;
  }
}
