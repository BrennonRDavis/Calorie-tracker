import type { LogEntry, Meal, NutrientKey, Nutrients } from './types';

export interface NutrientInfo {
  key: NutrientKey;
  label: string;
  unit: string;
}

export const MACROS: NutrientInfo[] = [
  { key: 'protein', label: 'Protein', unit: 'g' },
  { key: 'carbs', label: 'Carbs', unit: 'g' },
  { key: 'fat', label: 'Fat', unit: 'g' },
];

export const NUTRIENTS: NutrientInfo[] = [
  { key: 'calories', label: 'Calories', unit: 'kcal' },
  ...MACROS,
  { key: 'fiber', label: 'Fiber', unit: 'g' },
  { key: 'sugar', label: 'Sugar', unit: 'g' },
  { key: 'satFat', label: 'Saturated fat', unit: 'g' },
  { key: 'transFat', label: 'Trans fat', unit: 'g' },
  { key: 'cholesterol', label: 'Cholesterol', unit: 'mg' },
  { key: 'sodium', label: 'Sodium', unit: 'mg' },
  { key: 'potassium', label: 'Potassium', unit: 'mg' },
  { key: 'calcium', label: 'Calcium', unit: 'mg' },
  { key: 'iron', label: 'Iron', unit: 'mg' },
  { key: 'vitaminC', label: 'Vitamin C', unit: 'mg' },
];

export const EXTRA_NUTRIENTS = NUTRIENTS.filter(
  (n) => !['calories', 'protein', 'carbs', 'fat'].includes(n.key),
);

export const MEALS: { key: Meal; label: string }[] = [
  { key: 'breakfast', label: 'Breakfast' },
  { key: 'lunch', label: 'Lunch' },
  { key: 'dinner', label: 'Dinner' },
  { key: 'snack', label: 'Snacks' },
];

export function scaleNutrients(n: Nutrients, factor: number): Nutrients {
  const out: Nutrients = {};
  for (const [k, v] of Object.entries(n)) {
    if (typeof v === 'number' && Number.isFinite(v)) {
      out[k as NutrientKey] = v * factor;
    }
  }
  return out;
}

export function sumNutrients(list: Nutrients[]): Nutrients {
  const out: Nutrients = {};
  for (const n of list) {
    for (const [k, v] of Object.entries(n)) {
      if (typeof v === 'number' && Number.isFinite(v)) {
        const key = k as NutrientKey;
        out[key] = (out[key] ?? 0) + v;
      }
    }
  }
  return out;
}

export function totalsFor(logs: LogEntry[], date: string): Nutrients {
  return sumNutrients(logs.filter((l) => l.date === date).map((l) => l.nutrients));
}

export function fmt(v: number | undefined, digits = 0): string {
  if (v === undefined || !Number.isFinite(v)) return '–';
  return v.toLocaleString(undefined, {
    maximumFractionDigits: digits,
    minimumFractionDigits: 0,
  });
}

/** Rounds to 1 decimal under 10, otherwise whole numbers. */
export function fmtAuto(v: number | undefined): string {
  if (v === undefined || !Number.isFinite(v)) return '–';
  return fmt(v, Math.abs(v) < 10 ? 1 : 0);
}

/** Share of calories coming from each macro (by kcal). */
export function macroCaloriePercents(n: Nutrients) {
  const p = (n.protein ?? 0) * 4;
  const c = (n.carbs ?? 0) * 4;
  const f = (n.fat ?? 0) * 9;
  const total = p + c + f;
  if (total <= 0) return { protein: 0, carbs: 0, fat: 0 };
  return {
    protein: (p / total) * 100,
    carbs: (c / total) * 100,
    fat: (f / total) * 100,
  };
}
