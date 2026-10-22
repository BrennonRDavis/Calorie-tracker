// Free food databases:
//  - USDA FoodData Central (https://fdc.nal.usda.gov) – free key from api.data.gov,
//    "DEMO_KEY" works for light use.
//  - Open Food Facts (https://world.openfoodfacts.org) – no key, great for packaged
//    foods and barcodes.
import type { FoodItem, NutrientKey, Nutrients, ServingOption } from './types';

const USDA_BASE = 'https://api.nal.usda.gov/fdc/v1';
const OFF_BASE = 'https://world.openfoodfacts.org';

// ---------- USDA ----------

/** USDA nutrient id → our key. Values are per 100 g in search results. */
const USDA_IDS: Record<number, NutrientKey> = {
  1003: 'protein',
  1004: 'fat',
  1005: 'carbs',
  1079: 'fiber',
  2000: 'sugar',
  1063: 'sugar',
  1258: 'satFat',
  1257: 'transFat',
  1253: 'cholesterol',
  1093: 'sodium',
  1092: 'potassium',
  1087: 'calcium',
  1089: 'iron',
  1162: 'vitaminC',
};

interface UsdaNutrient {
  nutrientId?: number;
  nutrientNumber?: string;
  nutrientName?: string;
  unitName?: string;
  value?: number;
  // detail endpoint shape
  amount?: number;
  nutrient?: { id?: number; name?: string; unitName?: string };
}

interface UsdaFood {
  fdcId: number;
  description: string;
  dataType?: string;
  brandOwner?: string;
  brandName?: string;
  servingSize?: number;
  servingSizeUnit?: string;
  householdServingFullText?: string;
  foodNutrients?: UsdaNutrient[];
  foodMeasures?: { disseminationText?: string; gramWeight?: number }[];
}

function titleCase(s: string): string {
  // USDA branded names are often ALL CAPS.
  if (s !== s.toUpperCase()) return s;
  return s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

export function parseUsdaFood(f: UsdaFood): FoodItem {
  const n: Nutrients = {};
  let kcal: number | undefined;
  let atwater: number | undefined;
  let kj: number | undefined;
  for (const raw of f.foodNutrients ?? []) {
    const id = raw.nutrientId ?? raw.nutrient?.id;
    const value = raw.value ?? raw.amount;
    const unit = (raw.unitName ?? raw.nutrient?.unitName ?? '').toUpperCase();
    if (id === undefined || typeof value !== 'number') continue;
    if (id === 1008) {
      if (unit === 'KJ') kj = value;
      else kcal = value;
    } else if (id === 2047 || id === 2048) {
      atwater ??= value;
    } else if (id === 1062) {
      kj = value;
    } else {
      const key = USDA_IDS[id];
      if (!key) continue;
      let v = value;
      if (unit === 'G' && ['cholesterol', 'sodium', 'potassium', 'calcium', 'iron', 'vitaminC'].includes(key)) {
        v = value * 1000;
      } else if (unit === 'MG' && ['protein', 'fat', 'carbs', 'fiber', 'sugar', 'satFat', 'transFat'].includes(key)) {
        v = value / 1000;
      }
      if (n[key] === undefined) n[key] = v;
    }
  }
  n.calories = kcal ?? atwater ?? (kj !== undefined ? kj / 4.184 : undefined);
  if (n.calories === undefined) {
    n.calories = (n.protein ?? 0) * 4 + (n.carbs ?? 0) * 4 + (n.fat ?? 0) * 9;
  }

  const servings: ServingOption[] = [{ label: '100 g', factor: 1 }];
  const unit = (f.servingSizeUnit ?? '').toLowerCase();
  if (f.servingSize && (unit === 'g' || unit === 'grm' || unit === 'ml' || unit === 'mlt')) {
    const u = unit.startsWith('m') ? 'ml' : 'g';
    const house = f.householdServingFullText ? `${f.householdServingFullText} · ` : '';
    servings.unshift({
      label: `1 serving (${house}${round(f.servingSize)} ${u})`,
      factor: f.servingSize / 100,
    });
  }
  for (const m of f.foodMeasures ?? []) {
    if (m.disseminationText && m.gramWeight && m.disseminationText.toLowerCase() !== 'quantity not specified') {
      servings.push({ label: `${m.disseminationText} (${round(m.gramWeight)} g)`, factor: m.gramWeight / 100 });
    }
  }
  servings.push({ label: 'gram', factor: 0.01 });
  servings.push({ label: 'ounce (28 g)', factor: 0.2835 });

  const brand = f.brandName || f.brandOwner;
  return {
    id: `usda-${f.fdcId}`,
    name: titleCase(f.description ?? 'Unknown food'),
    brand: brand ? titleCase(brand) : undefined,
    source: 'usda',
    baseLabel: '100 g',
    nutrients: n,
    servings: dedupeServings(servings).slice(0, 12),
  };
}

export async function searchUsda(query: string, apiKey: string, signal?: AbortSignal): Promise<FoodItem[]> {
  const params = new URLSearchParams({
    api_key: apiKey || 'DEMO_KEY',
    query,
    pageSize: '25',
    dataType: 'Foundation,SR Legacy,Survey (FNDDS),Branded',
  });
  const res = await fetch(`${USDA_BASE}/foods/search?${params}`, { signal });
  if (res.status === 429 || res.status === 403) {
    throw new Error(
      'USDA rate limit reached. Add your own free API key in Settings (takes 1 minute at api.data.gov).',
    );
  }
  if (!res.ok) throw new Error(`USDA search failed (${res.status})`);
  const data = (await res.json()) as { foods?: UsdaFood[] };
  return (data.foods ?? []).map(parseUsdaFood).filter((f) => f.nutrients.calories !== undefined);
}

// ---------- Open Food Facts ----------

interface OffProduct {
  code?: string;
  _id?: string;
  product_name?: string;
  product_name_en?: string;
  generic_name?: string;
  brands?: string;
  serving_size?: string;
  serving_quantity?: number | string;
  nutriments?: Record<string, number | string | undefined>;
}

const OFF_FIELDS =
  'code,product_name,product_name_en,generic_name,brands,serving_size,serving_quantity,nutriments';

function num(v: unknown): number | undefined {
  const n = typeof v === 'string' ? parseFloat(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : undefined;
}

export function parseOffProduct(p: OffProduct): FoodItem | null {
  const nm = p.nutriments ?? {};
  const get = (k: string) => num(nm[`${k}_100g`]);
  const kcal = get('energy-kcal') ?? (get('energy') !== undefined ? get('energy')! / 4.184 : undefined);
  const name = p.product_name || p.product_name_en || p.generic_name;
  if (!name || kcal === undefined) return null;
  const mg = (v: number | undefined) => (v === undefined ? undefined : v * 1000);
  const n: Nutrients = {
    calories: kcal,
    protein: get('proteins'),
    carbs: get('carbohydrates'),
    fat: get('fat'),
    fiber: get('fiber'),
    sugar: get('sugars'),
    satFat: get('saturated-fat'),
    transFat: get('trans-fat'),
    cholesterol: mg(get('cholesterol')),
    sodium: mg(get('sodium') ?? (get('salt') !== undefined ? get('salt')! / 2.5 : undefined)),
    potassium: mg(get('potassium')),
    calcium: mg(get('calcium')),
    iron: mg(get('iron')),
    vitaminC: mg(get('vitamin-c')),
  };
  for (const k of Object.keys(n) as NutrientKey[]) if (n[k] === undefined) delete n[k];

  const servings: ServingOption[] = [{ label: '100 g', factor: 1 }];
  const sq = num(p.serving_quantity);
  if (sq && sq > 0) {
    servings.unshift({ label: `1 serving (${p.serving_size ?? `${round(sq)} g`})`, factor: sq / 100 });
  }
  servings.push({ label: 'gram', factor: 0.01 });
  servings.push({ label: 'ounce (28 g)', factor: 0.2835 });
  const code = p.code ?? p._id ?? Math.random().toString(36).slice(2);
  return {
    id: `off-${code}`,
    name: name.trim(),
    brand: p.brands?.split(',')[0]?.trim() || undefined,
    source: 'off',
    baseLabel: '100 g',
    nutrients: n,
    servings,
  };
}

const OFF_HEADERS = { 'User-Agent': 'CalorieTracker-Android/1.0 (personal use)' };

export async function searchOff(query: string, signal?: AbortSignal): Promise<FoodItem[]> {
  const params = new URLSearchParams({
    search_terms: query,
    search_simple: '1',
    action: 'process',
    json: '1',
    page_size: '25',
    fields: OFF_FIELDS,
  });
  const res = await fetch(`${OFF_BASE}/cgi/search.pl?${params}`, { signal, headers: OFF_HEADERS });
  if (!res.ok) throw new Error(`Open Food Facts search failed (${res.status})`);
  const data = (await res.json()) as { products?: OffProduct[] };
  return (data.products ?? []).map(parseOffProduct).filter((f): f is FoodItem => f !== null);
}

export async function lookupBarcode(code: string, signal?: AbortSignal): Promise<FoodItem | null> {
  const clean = code.replace(/\D/g, '');
  if (!clean) return null;
  const res = await fetch(`${OFF_BASE}/api/v2/product/${clean}.json?fields=${OFF_FIELDS}`, {
    signal,
    headers: OFF_HEADERS,
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Barcode lookup failed (${res.status})`);
  const data = (await res.json()) as { status?: number; product?: OffProduct };
  if (data.status !== 1 || !data.product) return null;
  return parseOffProduct({ code: clean, ...data.product });
}

// ---------- helpers ----------

function round(v: number): string {
  return String(Math.round(v * 10) / 10);
}

function dedupeServings(list: ServingOption[]): ServingOption[] {
  const seen = new Set<string>();
  return list.filter((s) => {
    const k = s.label.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export interface SearchResult {
  foods: FoodItem[];
  errors: string[];
}

/** Searches both databases at once; one failing doesn't block the other. */
export async function searchAll(
  query: string,
  apiKey: string,
  sources: { usda: boolean; off: boolean },
  signal?: AbortSignal,
): Promise<SearchResult> {
  const tasks: Promise<FoodItem[]>[] = [];
  const names: string[] = [];
  if (sources.usda) {
    tasks.push(searchUsda(query, apiKey, signal));
    names.push('USDA');
  }
  if (sources.off) {
    tasks.push(searchOff(query, signal));
    names.push('Open Food Facts');
  }
  const settled = await Promise.allSettled(tasks);
  const lists: FoodItem[][] = [];
  const errors: string[] = [];
  settled.forEach((r, i) => {
    if (r.status === 'fulfilled') lists.push(r.value);
    else if (!(r.reason instanceof DOMException && r.reason.name === 'AbortError')) {
      errors.push(r.reason instanceof Error ? r.reason.message : `${names[i]} search failed`);
    }
  });
  // Interleave results so both sources show near the top.
  const foods: FoodItem[] = [];
  const max = Math.max(0, ...lists.map((l) => l.length));
  for (let i = 0; i < max; i++) for (const l of lists) if (l[i]) foods.push(l[i]);
  return { foods, errors };
}
