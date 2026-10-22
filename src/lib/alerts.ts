import { todayKey } from './date';
import { notifyNow } from './notifications';
import { totalsFor } from './nutrition';
import type { AppData } from './types';

/** Fires an instant notice the moment today's log goes past the calorie goal. */
export function afterLogChange(before: AppData, after: AppData, date: string) {
  const ns = after.settings.notifications;
  if (!ns.enabled || !ns.instantOverAlert || date !== todayKey()) return;
  const goal = after.goals.calories;
  const was = totalsFor(before.logs, date).calories ?? 0;
  const now = totalsFor(after.logs, date).calories ?? 0;
  if (was <= goal && now > goal) {
    void notifyNow('You just passed your calorie goal', `${Math.round(now)} of ${goal} kcal today (${Math.round(now - goal)} over).`);
  }
}

export type Status = { kind: 'good' | 'warn' | 'bad' | 'info'; text: string };

/** In-app warning shown on the Today screen. */
export function dayStatus(data: AppData, date: string, now = new Date()): Status | null {
  const ns = data.settings.notifications;
  const goal = data.goals.calories;
  const eaten = totalsFor(data.logs, date).calories ?? 0;
  if (goal <= 0) return null;
  const pct = (eaten / goal) * 100;
  if (pct > 100 + ns.overPercent) {
    return { kind: 'bad', text: `You're ${Math.round(eaten - goal)} kcal over your goal of ${goal}.` };
  }
  if (pct > 100) return { kind: 'warn', text: `Slightly over your goal (${Math.round(eaten - goal)} kcal over).` };
  const isToday = date === todayKey();
  const [h, m] = ns.summaryTime.split(':').map(Number);
  const late = !isToday || now.getHours() * 60 + now.getMinutes() >= h * 60 + m;
  if (late && eaten > 0 && pct < ns.underPercent) {
    return {
      kind: 'warn',
      text: `Only ${Math.round(eaten)} of ${goal} kcal logged. Eating well under your goal can backfire — did you miss a meal?`,
    };
  }
  if (eaten > 0 && pct >= 90) return { kind: 'good', text: 'Right on track with your goal.' };
  return null;
}
