import { useSyncExternalStore } from 'react';
import type { AppData, FoodItem, Goals, MealReminder, NotificationSettings, Profile } from './types';

const STORAGE_KEY = 'calorie-tracker:data:v1';

/** Daily weigh-in and evening check-in, added in version 2. */
const V2_REMINDERS: MealReminder[] = [
  { id: 'r-weight', label: 'Time to log your weight', meal: 'weight', time: '07:00', enabled: true },
  { id: 'r-evening', label: "Log today's food and exercise", meal: 'always', time: '20:00', enabled: true },
];

export const DEFAULT_NOTIFICATIONS: NotificationSettings = {
  enabled: false,
  mealReminders: [
    { id: 'r-breakfast', label: 'Log your breakfast', meal: 'breakfast', time: '09:00', enabled: true },
    { id: 'r-lunch', label: 'Log your lunch', meal: 'lunch', time: '13:00', enabled: true },
    { id: 'r-dinner', label: 'Log your dinner', meal: 'dinner', time: '19:00', enabled: true },
    ...V2_REMINDERS,
  ],
  remindersVersion: 2,
  skipIfLogged: true,
  summaryEnabled: true,
  summaryTime: '20:30',
  underWarning: true,
  underPercent: 75,
  overWarning: true,
  overPercent: 10,
  instantOverAlert: true,
  onTrackNote: false,
};

export const DEFAULT_PROFILE: Profile = {
  sex: 'male',
  age: 35,
  heightCm: 177.8,
  weightLbs: 200,
  goalWeightLbs: 180,
  activity: 1.375,
  units: 'imperial',
};

export const DEFAULT_GOALS: Goals = {
  calories: 2000,
  protein: 150,
  carbs: 200,
  fat: 67,
  weeklyRateLbs: -1,
  macroPreset: 'balanced',
};

export function defaultData(): AppData {
  return {
    version: 1,
    logs: [],
    customFoods: [],
    recentFoods: [],
    weights: [],
    profile: { ...DEFAULT_PROFILE },
    goals: { ...DEFAULT_GOALS },
    settings: { usdaApiKey: '', notifications: structuredClone(DEFAULT_NOTIFICATIONS) },
  };
}

/** Fills in any fields missing from older or imported data. */
export function normalize(raw: unknown): AppData {
  const d = defaultData();
  if (!raw || typeof raw !== 'object') return d;
  const r = raw as Partial<AppData>;
  const notifications = { ...d.settings.notifications, ...(r.settings?.notifications ?? {}) };
  const savedNs = r.settings?.notifications;
  if (savedNs && (savedNs.remindersVersion ?? 1) < 2) {
    // Existing installs: add the weigh-in and evening reminders once.
    const have = new Set(notifications.mealReminders.map((m) => m.id));
    notifications.mealReminders = [...notifications.mealReminders, ...V2_REMINDERS.filter((m) => !have.has(m.id))];
    notifications.remindersVersion = 2;
  }
  return {
    version: 1,
    logs: Array.isArray(r.logs) ? r.logs : [],
    customFoods: Array.isArray(r.customFoods) ? r.customFoods : [],
    recentFoods: Array.isArray(r.recentFoods) ? r.recentFoods : [],
    weights: Array.isArray(r.weights) ? r.weights : [],
    profile: { ...d.profile, ...(r.profile ?? {}) },
    goals: { ...d.goals, ...(r.goals ?? {}) },
    settings: {
      ...d.settings,
      ...(r.settings ?? {}),
      notifications,
    },
  };
}

function load(): AppData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return normalize(JSON.parse(raw));
  } catch {
    // fall through to defaults
  }
  return defaultData();
}

let state: AppData = load();
const listeners = new Set<() => void>();

export function getState(): AppData {
  return state;
}

export function setState(updater: (s: AppData) => AppData) {
  state = updater(state);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // storage full or unavailable; keep in memory
  }
  listeners.forEach((l) => l());
}

export function replaceAll(data: AppData) {
  setState(() => normalize(data));
}

export function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useStore<T>(selector: (s: AppData) => T): T {
  return useSyncExternalStore(subscribe, () => selector(state));
}

/** Keep the 40 most recently used non-custom foods for quick re-logging. */
export function rememberFood(food: FoodItem) {
  if (food.source === 'custom') return;
  setState((s) => ({
    ...s,
    recentFoods: [food, ...s.recentFoods.filter((f) => f.id !== food.id)].slice(0, 40),
  }));
}
