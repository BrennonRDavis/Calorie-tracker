import type { Sex } from './types';

export const LBS_PER_KG = 2.20462;
export const KCAL_PER_LB = 3500;
export const MAX_WEEKLY_LOSS_LBS = 2;

export const ACTIVITY_LEVELS = [
  { value: 1.2, label: 'Sedentary', hint: 'Little or no exercise' },
  { value: 1.375, label: 'Lightly active', hint: 'Exercise 1–3 days/week' },
  { value: 1.55, label: 'Moderately active', hint: 'Exercise 3–5 days/week' },
  { value: 1.725, label: 'Very active', hint: 'Hard exercise 6–7 days/week' },
  { value: 1.9, label: 'Extra active', hint: 'Physical job + training' },
];

/** Lowest daily intake we suggest without medical supervision. */
export function calorieFloor(sex: Sex): number {
  return sex === 'male' ? 1500 : 1200;
}

/** Mifflin-St Jeor resting energy expenditure, kcal/day. */
export function bmr(sex: Sex, weightLbs: number, heightCm: number, age: number): number {
  const kg = weightLbs / LBS_PER_KG;
  const base = 10 * kg + 6.25 * heightCm - 5 * age;
  return sex === 'male' ? base + 5 : base - 161;
}

export function tdee(bmrValue: number, activity: number): number {
  return bmrValue * activity;
}

export interface PlanRow {
  weeklyRateLbs: number; // negative = loss
  calories: number; // suggested daily intake (after floor)
  rawCalories: number; // before floor
  belowFloor: boolean;
  weeks: number | null; // null = never reaches goal at this rate
  targetDate: Date | null;
}

/** Clamp a requested weekly change so loss never exceeds 2 lbs/week. */
export function clampRate(rate: number): number {
  if (rate < -MAX_WEEKLY_LOSS_LBS) return -MAX_WEEKLY_LOSS_LBS;
  if (rate > MAX_WEEKLY_LOSS_LBS) return MAX_WEEKLY_LOSS_LBS;
  return rate;
}

export function planFor(
  tdeeValue: number,
  sex: Sex,
  currentLbs: number,
  goalLbs: number,
  weeklyRateLbs: number,
  from = new Date(),
): PlanRow {
  const rate = clampRate(weeklyRateLbs);
  const rawCalories = tdeeValue + (rate * KCAL_PER_LB) / 7;
  const floor = calorieFloor(sex);
  const belowFloor = rawCalories < floor;
  const calories = Math.round(Math.max(rawCalories, floor));
  // Real rate once the floor is applied.
  const effectiveRate = ((calories - tdeeValue) * 7) / KCAL_PER_LB;
  const diff = goalLbs - currentLbs;
  let weeks: number | null = null;
  if (Math.abs(diff) < 0.01) weeks = 0;
  else if (effectiveRate !== 0 && Math.sign(effectiveRate) === Math.sign(diff)) {
    weeks = Math.abs(diff / effectiveRate);
  }
  const targetDate =
    weeks === null ? null : new Date(from.getTime() + weeks * 7 * 24 * 3600 * 1000);
  return { weeklyRateLbs: rate, calories, rawCalories, belowFloor, weeks, targetDate };
}

/** Rate options shown in the goal table for the direction of the goal. */
export function rateOptions(currentLbs: number, goalLbs: number): number[] {
  if (goalLbs < currentLbs - 0.01) return [-0.5, -1, -1.5, -2];
  if (goalLbs > currentLbs + 0.01) return [0.25, 0.5, 1];
  return [0];
}

export const MACRO_PRESETS: Record<string, { label: string; carbs: number; protein: number; fat: number }> = {
  balanced: { label: 'Balanced (40/30/30)', carbs: 40, protein: 30, fat: 30 },
  highProtein: { label: 'High protein (35/40/25)', carbs: 35, protein: 40, fat: 25 },
  lowCarb: { label: 'Low carb (20/40/40)', carbs: 20, protein: 40, fat: 40 },
  standard: { label: 'Standard (50/20/30)', carbs: 50, protein: 20, fat: 30 },
};

export function macroGrams(calories: number, pct: { carbs: number; protein: number; fat: number }) {
  return {
    carbs: Math.round((calories * pct.carbs) / 100 / 4),
    protein: Math.round((calories * pct.protein) / 100 / 4),
    fat: Math.round((calories * pct.fat) / 100 / 9),
  };
}

export function cmToFtIn(cm: number): { ft: number; inch: number } {
  const totalIn = cm / 2.54;
  let ft = Math.floor(totalIn / 12);
  let inch = Math.round(totalIn - ft * 12);
  if (inch === 12) {
    ft += 1;
    inch = 0;
  }
  return { ft, inch };
}

export function ftInToCm(ft: number, inch: number): number {
  return (ft * 12 + inch) * 2.54;
}

export function weightUnit(units: 'imperial' | 'metric') {
  return units === 'metric' ? 'kg' : 'lbs';
}

/** lbs → value in the user's unit. */
export function showWeight(lbs: number, units: 'imperial' | 'metric'): number {
  const v = units === 'metric' ? lbs / LBS_PER_KG : lbs;
  return Math.round(v * 10) / 10;
}

/** value in the user's unit → lbs. */
export function toLbs(v: number, units: 'imperial' | 'metric'): number {
  return units === 'metric' ? v * LBS_PER_KG : v;
}
