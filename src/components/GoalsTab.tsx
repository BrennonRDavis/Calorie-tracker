import { useState } from 'react';
import {
  ACTIVITY_LEVELS,
  bmr,
  calorieFloor,
  cmToFtIn,
  ftInToCm,
  MACRO_PRESETS,
  macroGrams,
  MAX_WEEKLY_LOSS_LBS,
  planFor,
  rateOptions,
  showWeight,
  tdee,
  toLbs,
  weightUnit,
} from '../lib/bmr';
import { fmt } from '../lib/nutrition';
import { setState, useStore } from '../lib/store';
import type { Profile } from '../lib/types';
import { Banner, Chips, Field, NumInput } from './ui';

export function GoalsTab() {
  const profile = useStore((s) => s.profile);
  const goals = useStore((s) => s.goals);
  const [saved, setSaved] = useState('');
  const [customCal, setCustomCal] = useState<number | undefined>();
  const u = profile.units;
  const wu = weightUnit(u);

  const setP = (patch: Partial<Profile>) => setState((s) => ({ ...s, profile: { ...s.profile, ...patch } }));

  const valid = profile.age > 0 && profile.heightCm > 0 && profile.weightLbs > 0 && profile.goalWeightLbs > 0;
  const b = valid ? bmr(profile.sex, profile.weightLbs, profile.heightCm, profile.age) : 0;
  const t = tdee(b, profile.activity);
  const rates = rateOptions(profile.weightLbs, profile.goalWeightLbs);
  const rows = rates.map((r) => planFor(t, profile.sex, profile.weightLbs, profile.goalWeightLbs, r));
  const diff = profile.goalWeightLbs - profile.weightLbs;
  const floor = calorieFloor(profile.sex);

  const applyCalories = (calories: number, weeklyRateLbs: number) => {
    const pct = MACRO_PRESETS[goals.macroPreset] ?? MACRO_PRESETS.balanced;
    setState((s) => ({ ...s, goals: { ...s.goals, calories, weeklyRateLbs, ...macroGrams(calories, pct) } }));
    setSaved(`Daily goal set to ${fmt(calories)} kcal.`);
    setTimeout(() => setSaved(''), 3000);
  };

  const setPreset = (key: string) => {
    const pct = MACRO_PRESETS[key];
    setState((s) => ({ ...s, goals: { ...s.goals, macroPreset: key, ...macroGrams(s.goals.calories, pct) } }));
  };

  const { ft, inch } = cmToFtIn(profile.heightCm);

  return (
    <div className="tab">
      <h1>Goals</h1>

      <section className="card">
        <div className="row between">
          <h3>About you</h3>
          <Chips
            value={u}
            onChange={(units) => setP({ units })}
            options={[
              { value: 'imperial', label: 'lb / ft' },
              { value: 'metric', label: 'kg / cm' },
            ]}
          />
        </div>
        <div className="grid2">
          <Field label="Sex (for BMR formula)">
            <select value={profile.sex} onChange={(e) => setP({ sex: e.target.value as Profile['sex'] })}>
              <option value="male">Male</option>
              <option value="female">Female</option>
            </select>
          </Field>
          <Field label="Age">
            <NumInput value={profile.age} onChange={(v) => setP({ age: v ?? 0 })} min={10} />
          </Field>
          {u === 'imperial' ? (
            <Field label="Height">
              <div className="row gap-s">
                <NumInput value={ft} onChange={(v) => setP({ heightCm: ftInToCm(v ?? 0, inch) })} min={0} placeholder="ft" />
                <span className="muted">ft</span>
                <NumInput value={inch} onChange={(v) => setP({ heightCm: ftInToCm(ft, v ?? 0) })} min={0} placeholder="in" />
                <span className="muted">in</span>
              </div>
            </Field>
          ) : (
            <Field label="Height (cm)">
              <NumInput value={Math.round(profile.heightCm)} onChange={(v) => setP({ heightCm: v ?? 0 })} min={0} />
            </Field>
          )}
          <Field label="Activity">
            <select value={profile.activity} onChange={(e) => setP({ activity: Number(e.target.value) })}>
              {ACTIVITY_LEVELS.map((a) => (
                <option key={a.value} value={a.value}>
                  {a.label} — {a.hint}
                </option>
              ))}
            </select>
          </Field>
          <Field label={`I weigh (${wu})`}>
            <NumInput value={showWeight(profile.weightLbs, u)} onChange={(v) => setP({ weightLbs: toLbs(v ?? 0, u) })} min={0} />
          </Field>
          <Field label={`I want to weigh (${wu})`}>
            <NumInput
              value={showWeight(profile.goalWeightLbs, u)}
              onChange={(v) => setP({ goalWeightLbs: toLbs(v ?? 0, u) })}
              min={0}
            />
          </Field>
        </div>
      </section>

      {valid && (
        <>
          <section className="card">
            <div className="stats two">
              <div className="stat">
                <div className="stat-label">BMR (at rest)</div>
                <div className="stat-value">
                  {fmt(b)} <span className="muted small">kcal/day</span>
                </div>
              </div>
              <div className="stat">
                <div className="stat-label">Maintenance (TDEE)</div>
                <div className="stat-value">
                  {fmt(t)} <span className="muted small">kcal/day</span>
                </div>
              </div>
            </div>
            <p className="muted small">
              BMR uses the Mifflin-St Jeor equation. Maintenance = BMR × activity level. These are estimates — adjust
              after a few weeks based on your real progress.
            </p>
          </section>

          <section className="card">
            <h3>
              {diff < 0
                ? `To lose ${fmt(showWeight(-diff, u), 1)} ${wu}`
                : diff > 0
                  ? `To gain ${fmt(showWeight(diff, u), 1)} ${wu}`
                  : 'To maintain your weight'}
            </h3>
            <div className="table-wrap">
              <table className="data-table goal-table">
                <thead>
                  <tr>
                    <th>Pace / week</th>
                    <th>Eat daily</th>
                    <th>Reach goal</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const active = Math.round(goals.calories) === r.calories && goals.weeklyRateLbs === r.weeklyRateLbs;
                    return (
                      <tr key={r.weeklyRateLbs} className={active ? 'active-row' : ''}>
                        <td>
                          {r.weeklyRateLbs === 0
                            ? 'Maintain'
                            : `${r.weeklyRateLbs < 0 ? '−' : '+'}${fmt(showWeight(Math.abs(r.weeklyRateLbs), u), 2)} ${wu}`}
                          {r.weeklyRateLbs === -MAX_WEEKLY_LOSS_LBS && <div className="muted tiny">max</div>}
                        </td>
                        <td>
                          <strong>{fmt(r.calories)}</strong> kcal
                          {r.belowFloor && <div className="warn tiny">⚠ raised to safe min</div>}
                        </td>
                        <td>
                          {r.weeks === null
                            ? '—'
                            : r.weeks === 0
                              ? 'Now'
                              : `${fmt(r.weeks, 0)} wks · ${r.targetDate?.toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}`}
                        </td>
                        <td>
                          <button
                            className={`btn small-btn ${active ? 'primary' : ''}`}
                            onClick={() => applyCalories(r.calories, r.weeklyRateLbs)}
                          >
                            {active ? '✓ Set' : 'Use'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {rows.some((r) => r.belowFloor) && (
              <Banner kind="warn">
                Some paces would put you under {floor} kcal/day, the usual minimum without medical supervision, so
                they're capped at {floor}. At that intake you'll lose more slowly than the pace shown.
              </Banner>
            )}
            <p className="muted small">
              Weight loss is capped at {MAX_WEEKLY_LOSS_LBS} lbs per week (about 1,000 kcal/day below maintenance) — faster
              loss isn't recommended. Talk to a doctor before big diet changes.
            </p>
            <div className="row gap end">
              <Field label="Or set your own daily goal (kcal)">
                <NumInput value={customCal} onChange={setCustomCal} min={0} placeholder={String(goals.calories)} />
              </Field>
              <button
                className="btn"
                disabled={!customCal}
                onClick={() => {
                  if (!customCal) return;
                  applyCalories(Math.round(customCal), ((customCal - t) * 7) / 3500);
                  setCustomCal(undefined);
                }}
              >
                Set
              </button>
            </div>
            {customCal !== undefined && customCal > 0 && customCal < t - 1000 && (
              <Banner kind="bad">
                That's more than 1,000 kcal under maintenance — faster than {MAX_WEEKLY_LOSS_LBS} lbs/week. Consider{' '}
                {fmt(Math.max(t - 1000, floor))} kcal or more.
              </Banner>
            )}
            {customCal !== undefined && customCal > 0 && customCal < floor && (
              <Banner kind="warn">That's below {floor} kcal/day, the usual safe minimum.</Banner>
            )}
            {saved && <Banner kind="good">{saved}</Banner>}
          </section>
        </>
      )}

      <section className="card">
        <h3>Daily targets</h3>
        <Field label="Macro split (carbs / protein / fat)">
          <select value={goals.macroPreset} onChange={(e) => setPreset(e.target.value)}>
            {Object.entries(MACRO_PRESETS).map(([k, p]) => (
              <option key={k} value={k}>
                {p.label}
              </option>
            ))}
            {!MACRO_PRESETS[goals.macroPreset] && <option value={goals.macroPreset}>Custom</option>}
          </select>
        </Field>
        <div className="grid2">
          <Field label="Calories (kcal)">
            <NumInput
              value={goals.calories}
              onChange={(v) => setState((s) => ({ ...s, goals: { ...s.goals, calories: v ?? 0 } }))}
              min={0}
            />
          </Field>
          <Field label="Protein (g)">
            <NumInput
              value={goals.protein}
              onChange={(v) => setState((s) => ({ ...s, goals: { ...s.goals, protein: v ?? 0, macroPreset: 'custom' } }))}
              min={0}
            />
          </Field>
          <Field label="Carbs (g)">
            <NumInput
              value={goals.carbs}
              onChange={(v) => setState((s) => ({ ...s, goals: { ...s.goals, carbs: v ?? 0, macroPreset: 'custom' } }))}
              min={0}
            />
          </Field>
          <Field label="Fat (g)">
            <NumInput
              value={goals.fat}
              onChange={(v) => setState((s) => ({ ...s, goals: { ...s.goals, fat: v ?? 0, macroPreset: 'custom' } }))}
              min={0}
            />
          </Field>
        </div>
      </section>
    </div>
  );
}
