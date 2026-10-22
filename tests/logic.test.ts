import { describe, expect, it } from 'vitest';
import { bmr, clampRate, planFor, rateOptions, tdee } from '../src/lib/bmr';
import { parseOffProduct, parseUsdaFood } from '../src/lib/foodApi';
import { scaleNutrients, sumNutrients } from '../src/lib/nutrition';
import { planNotifications, summaryMessage } from '../src/lib/notifications';
import { defaultData } from '../src/lib/store';
import { todayKey } from '../src/lib/date';
import { buildCsv } from '../src/lib/report';

describe('BMR & goals', () => {
  it('matches Mifflin-St Jeor', () => {
    // 200 lb (90.72 kg), 177.8 cm, 35 y male: 10*90.72 + 6.25*177.8 - 175 + 5
    expect(bmr('male', 200, 177.8, 35)).toBeCloseTo(1848.4, 0);
    expect(bmr('female', 150, 165, 30)).toBeCloseTo(1400.7, 0);
  });
  it('never allows more than 2 lbs/week loss', () => {
    expect(clampRate(-3)).toBe(-2);
    const t = tdee(1848, 1.55);
    const row = planFor(t, 'male', 200, 180, -5);
    expect(row.weeklyRateLbs).toBe(-2);
    expect(row.calories).toBe(Math.round(t - 1000));
    expect(row.weeks).toBeCloseTo(10, 0);
  });
  it('applies the safe calorie floor', () => {
    const row = planFor(1700, 'female', 150, 130, -2);
    expect(row.belowFloor).toBe(true);
    expect(row.calories).toBe(1200);
  });
  it('offers loss rates up to 2 lbs only', () => {
    expect(rateOptions(200, 180)).toEqual([-0.5, -1, -1.5, -2]);
    expect(rateOptions(150, 160)[0]).toBeGreaterThan(0);
  });
});

describe('food parsing', () => {
  it('parses USDA search results', () => {
    const f = parseUsdaFood({
      fdcId: 1,
      description: 'CHICKEN BREAST',
      dataType: 'Branded',
      brandOwner: 'ACME',
      servingSize: 112,
      servingSizeUnit: 'g',
      foodNutrients: [
        { nutrientId: 1008, unitName: 'KCAL', value: 120 },
        { nutrientId: 1003, unitName: 'G', value: 23 },
        { nutrientId: 1004, unitName: 'G', value: 2.5 },
        { nutrientId: 1005, unitName: 'G', value: 0 },
        { nutrientId: 1093, unitName: 'MG', value: 300 },
      ],
    });
    expect(f.name).toBe('Chicken Breast');
    expect(f.nutrients).toMatchObject({ calories: 120, protein: 23, fat: 2.5, carbs: 0, sodium: 300 });
    expect(f.servings[0].factor).toBeCloseTo(1.12);
  });
  it('falls back to kJ / Atwater energy', () => {
    const f = parseUsdaFood({ fdcId: 2, description: 'Apple', foodNutrients: [{ nutrientId: 2047, unitName: 'KCAL', value: 52 }] });
    expect(f.nutrients.calories).toBe(52);
  });
  it('parses Open Food Facts products', () => {
    const f = parseOffProduct({
      code: '123',
      product_name: 'Oat bar',
      brands: 'Brand A, Brand B',
      serving_quantity: 40,
      serving_size: '1 bar (40 g)',
      nutriments: { 'energy-kcal_100g': 400, proteins_100g: 10, carbohydrates_100g: 60, fat_100g: 12, sodium_100g: 0.2 },
    })!;
    expect(f.brand).toBe('Brand A');
    expect(f.nutrients.sodium).toBeCloseTo(200);
    expect(f.servings[0]).toEqual({ label: '1 serving (1 bar (40 g))', factor: 0.4 });
    expect(parseOffProduct({ product_name: 'x', nutriments: {} })).toBeNull();
  });
});

describe('nutrition math', () => {
  it('scales and sums', () => {
    const a = scaleNutrients({ calories: 100, protein: 10 }, 1.5);
    expect(a).toEqual({ calories: 150, protein: 15 });
    expect(sumNutrients([a, { calories: 50, fat: 2 }])).toEqual({ calories: 200, protein: 15, fat: 2 });
  });
});

describe('notifications', () => {
  const base = () => {
    const d = defaultData();
    d.settings.notifications.enabled = true;
    return d;
  };
  it('plans nothing when disabled', () => {
    expect(planNotifications(defaultData())).toEqual([]);
  });
  it('skips reminders for meals already logged', () => {
    const d = base();
    const morning = new Date();
    morning.setHours(6, 0, 0, 0);
    const before = planNotifications(d, morning).filter((n) => n.id < 100 && n.id !== 99);
    d.logs.push({
      id: 'x', date: todayKey(), meal: 'lunch', foodId: 'f', name: 'Soup', source: 'custom',
      quantity: 1, servingLabel: '1 bowl', nutrients: { calories: 300 }, createdAt: 0,
    });
    const after = planNotifications(d, morning).filter((n) => n.id < 99);
    expect(before.length - after.length).toBe(1);
    expect(after.some((n) => n.title.includes('lunch'))).toBe(false);
  });
  it('writes under/over summary messages', () => {
    const d = base();
    expect(summaryMessage(d, todayKey())?.title).toBe('Nothing logged today');
    d.logs.push({
      id: 'y', date: todayKey(), meal: 'dinner', foodId: 'f', name: 'Pizza', source: 'custom',
      quantity: 1, servingLabel: '1', nutrients: { calories: 3000 }, createdAt: 0,
    });
    expect(summaryMessage(d, todayKey())?.title).toBe('Over your calorie goal');
  });
});

describe('report', () => {
  it('builds CSV with escaping', () => {
    const d = defaultData();
    d.logs.push({
      id: 'z', date: '2026-01-02', meal: 'lunch', foodId: 'f', name: 'Mac, "cheese"', source: 'custom',
      quantity: 1, servingLabel: 'bowl', nutrients: { calories: 500, protein: 20 }, createdAt: 0,
    });
    const csv = buildCsv(d).split('\n');
    expect(csv[1]).toContain('"Mac, ""cheese"""');
  });
});
