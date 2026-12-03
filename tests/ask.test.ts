import { describe, expect, it } from 'vitest';
import { buildPrompt, parseAiReply } from '../src/lib/ask';
import { planNotifications } from '../src/lib/notifications';
import { defaultData, normalize } from '../src/lib/store';
import { todayKey } from '../src/lib/date';

describe('Ask AI', () => {
  it('builds a prompt with the description', () => {
    expect(buildPrompt('4 chicken tacos del taco')).toContain('"4 chicken tacos del taco"');
  });
  it('reads JSON wrapped in a code fence with extra words', () => {
    const reply = 'Sure! Here you go:\n```json\n{"name": "Del Taco Chicken Taco", "amount": "4 tacos", "calories": 560, "protein_g": 32, "carbs_g": 52, "fat_g": 24, "sodium_mg": "1240", "source": "Del Taco nutrition guide",}\n```';
    const r = parseAiReply(reply, '4 chicken tacos');
    expect(r.food.name).toBe('Del Taco Chicken Taco');
    expect(r.food.baseLabel).toBe('4 tacos');
    expect(r.food.source).toBe('ai');
    expect(r.food.nutrients).toMatchObject({ calories: 560, protein: 32, carbs: 52, fat: 24, sodium: 1240 });
    expect(r.source).toBe('Del Taco nutrition guide');
  });
  it('rejects replies without numbers', () => {
    expect(() => parseAiReply('I cannot help with that', 'x')).toThrow();
    expect(() => parseAiReply('{"name":"x"}', 'x')).toThrow(/calories/);
  });
});

describe('daily reminders', () => {
  it('new installs get 7am weight and 8pm check-in', () => {
    const r = defaultData().settings.notifications.mealReminders;
    expect(r.find((x) => x.meal === 'weight')?.time).toBe('07:00');
    expect(r.find((x) => x.meal === 'always')?.time).toBe('20:00');
  });
  it('existing installs get them added once', () => {
    const old = defaultData();
    old.settings.notifications.mealReminders = old.settings.notifications.mealReminders.slice(0, 1);
    delete old.settings.notifications.remindersVersion;
    const n = normalize(JSON.parse(JSON.stringify(old)));
    expect(n.settings.notifications.mealReminders.map((m) => m.id)).toEqual(['r-breakfast', 'r-weight', 'r-evening']);
    expect(normalize(n).settings.notifications.mealReminders).toHaveLength(3);
  });
  it('skips the weigh-in once weight is logged, never skips the evening one', () => {
    const d = defaultData();
    d.settings.notifications.enabled = true;
    const early = new Date();
    early.setHours(5, 0, 0, 0);
    const todayIds = () => planNotifications(d, early).filter((p) => p.id < 99).map((p) => p.title);
    expect(todayIds()).toContain('Time to log your weight');
    d.weights.push({ date: todayKey(), lbs: 190 });
    d.logs.push({ id: 'a', date: todayKey(), meal: 'snack', foodId: 'f', name: 'x', source: 'custom', quantity: 1, servingLabel: '1', nutrients: { calories: 100 }, createdAt: 0 });
    expect(todayIds()).not.toContain('Time to log your weight');
    expect(todayIds()).toContain("Log today's food and exercise");
  });
});
