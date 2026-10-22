import { addDays, dateRange, fromDateKey, todayKey, toDateKey } from './date';
import { sumNutrients } from './nutrition';
import type { LogEntry, Nutrients, WeightEntry } from './types';

export interface DayTotal {
  date: string;
  logged: boolean;
  n: Nutrients;
  entries: number;
}

export function dailyTotals(logs: LogEntry[], start: string, end: string): DayTotal[] {
  const byDate = new Map<string, LogEntry[]>();
  for (const l of logs) {
    if (l.date < start || l.date > end) continue;
    const arr = byDate.get(l.date) ?? [];
    arr.push(l);
    byDate.set(l.date, arr);
  }
  return dateRange(start, end).map((date) => {
    const list = byDate.get(date) ?? [];
    return { date, logged: list.length > 0, n: sumNutrients(list.map((l) => l.nutrients)), entries: list.length };
  });
}

export function firstLogDate(logs: LogEntry[], weights: WeightEntry[] = []): string | null {
  let min: string | null = null;
  for (const l of logs) if (!min || l.date < min) min = l.date;
  for (const w of weights) if (!min || w.date < min) min = w.date;
  return min;
}

export function rangeStart(range: string, logs: LogEntry[], weights: WeightEntry[]): string {
  const today = todayKey();
  if (range === 'all') return firstLogDate(logs, weights) ?? addDays(today, -6);
  return addDays(today, -(Number(range) - 1));
}

export interface Bucket {
  label: string;
  start: string;
  end: string;
  days: number; // days with logs
  avg: Nutrients;
  total: Nutrients;
}

/** Groups days into weeks (averages over logged days). Used for long ranges. */
export function weeklyBuckets(days: DayTotal[]): Bucket[] {
  const out: Bucket[] = [];
  let cur: DayTotal[] = [];
  const flush = () => {
    if (!cur.length) return;
    const logged = cur.filter((d) => d.logged);
    const total = sumNutrients(logged.map((d) => d.n));
    const avg: Nutrients = {};
    for (const [k, v] of Object.entries(total)) avg[k as keyof Nutrients] = logged.length ? v / logged.length : 0;
    const s = fromDateKey(cur[0].date);
    out.push({
      label: `Wk of ${s.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`,
      start: cur[0].date,
      end: cur[cur.length - 1].date,
      days: logged.length,
      avg,
      total,
    });
    cur = [];
  };
  for (const d of days) {
    if (cur.length && fromDateKey(d.date).getDay() === 1) flush(); // weeks start Monday
    cur.push(d);
  }
  flush();
  return out;
}

export function averages(days: DayTotal[]): { n: Nutrients; loggedDays: number } {
  const logged = days.filter((d) => d.logged);
  const total = sumNutrients(logged.map((d) => d.n));
  const n: Nutrients = {};
  for (const [k, v] of Object.entries(total)) n[k as keyof Nutrients] = logged.length ? v / logged.length : 0;
  return { n, loggedDays: logged.length };
}

export function weightSeries(weights: WeightEntry[], days: string[]): (number | null)[] {
  const map = new Map(weights.map((w) => [w.date, w.lbs]));
  return days.map((d) => map.get(d) ?? null);
}

export function streak(logs: LogEntry[]): number {
  const dates = new Set(logs.map((l) => l.date));
  let n = 0;
  let d = new Date();
  if (!dates.has(toDateKey(d))) d.setDate(d.getDate() - 1); // today not logged yet is fine
  while (dates.has(toDateKey(d))) {
    n++;
    d = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1);
  }
  return n;
}
