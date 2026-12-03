// Core data types. Everything is stored on the device only.

export type NutrientKey =
  | 'calories'
  | 'protein'
  | 'carbs'
  | 'fat'
  | 'fiber'
  | 'sugar'
  | 'satFat'
  | 'transFat'
  | 'cholesterol'
  | 'sodium'
  | 'potassium'
  | 'calcium'
  | 'iron'
  | 'vitaminC';

export type Nutrients = Partial<Record<NutrientKey, number>>;

export type FoodSource = 'usda' | 'off' | 'custom' | 'ai';

/** A way to measure a food. `factor` multiplies the food's base nutrients. */
export interface ServingOption {
  label: string;
  factor: number;
}

export interface FoodItem {
  id: string;
  name: string;
  brand?: string;
  source: FoodSource;
  /** What the base nutrients describe, e.g. "100 g" or "1 burger". */
  baseLabel: string;
  nutrients: Nutrients;
  servings: ServingOption[];
  notes?: string;
}

export type Meal = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export interface LogEntry {
  id: string;
  date: string; // YYYY-MM-DD (local)
  meal: Meal;
  foodId: string;
  name: string;
  brand?: string;
  source: FoodSource;
  quantity: number;
  servingLabel: string;
  /** Totals for this entry (already multiplied by quantity × serving factor). */
  nutrients: Nutrients;
  createdAt: number;
}

export interface WeightEntry {
  date: string;
  lbs: number;
}

export type Sex = 'male' | 'female';
export type UnitSystem = 'imperial' | 'metric';

export interface Profile {
  sex: Sex;
  age: number;
  heightCm: number;
  weightLbs: number;
  goalWeightLbs: number;
  activity: number; // multiplier
  units: UnitSystem;
}

export interface Goals {
  calories: number;
  protein: number; // grams
  carbs: number;
  fat: number;
  /** Planned weekly change in lbs (negative = loss). */
  weeklyRateLbs: number;
  macroPreset: string;
}

export interface MealReminder {
  id: string;
  label: string;
  /** What it's for: a meal ('any' = any food), 'weight' (skips if weighed in), or 'always'. */
  meal: Meal | 'any' | 'weight' | 'always';
  time: string; // HH:MM
  enabled: boolean;
}

export interface NotificationSettings {
  enabled: boolean;
  mealReminders: MealReminder[];
  /** Skip a meal reminder if that meal is already logged today. */
  skipIfLogged: boolean;
  summaryEnabled: boolean;
  summaryTime: string;
  /** Daily check: warn if under this % of the calorie goal. */
  underWarning: boolean;
  underPercent: number;
  /** Warn if over the goal by more than this %. */
  overWarning: boolean;
  overPercent: number;
  /** Send a notice right away when a log entry puts you over your goal. */
  instantOverAlert: boolean;
  /** Send a positive note when you're on track. */
  onTrackNote: boolean;
  /** Bumped when new default reminders are added, so existing installs get them once. */
  remindersVersion?: number;
}

export interface Settings {
  usdaApiKey: string;
  notifications: NotificationSettings;
}

export interface AppData {
  version: 1;
  logs: LogEntry[];
  customFoods: FoodItem[];
  recentFoods: FoodItem[];
  weights: WeightEntry[];
  profile: Profile;
  goals: Goals;
  settings: Settings;
}
