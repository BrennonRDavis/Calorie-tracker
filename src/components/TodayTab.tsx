import { useState } from 'react';
import { dayStatus } from '../lib/alerts';
import { addDays, prettyDate, todayKey } from '../lib/date';
import { streak } from '../lib/history';
import { fmt, fmtAuto, MACROS, MEALS, sumNutrients } from '../lib/nutrition';
import { setState, useStore } from '../lib/store';
import type { FoodItem, LogEntry, Meal } from '../lib/types';
import { AddFoodSheet, FoodDetailSheet, MacroSplit, NutrientTable, SourceBadge } from './FoodPicker';
import { Banner, NumInput, Progress, Sheet } from './ui';
import { showWeight, toLbs, weightUnit } from '../lib/bmr';
import { InspirationButton } from './Inspiration';

export function TodayTab() {
  const data = useStore((s) => s);
  const [date, setDate] = useState(todayKey());
  const [adding, setAdding] = useState<{ meal: Meal; ask: boolean } | null>(null);
  const [viewing, setViewing] = useState<LogEntry | null>(null);
  const [editing, setEditing] = useState<{ entry: LogEntry; food: FoodItem } | null>(null);
  const [showDetails, setShowDetails] = useState(false);
  const [weightIn, setWeightIn] = useState<number | undefined>();

  const entries = data.logs.filter((l) => l.date === date);
  const totals = sumNutrients(entries.map((e) => e.nutrients));
  const goal = data.goals;
  const eaten = totals.calories ?? 0;
  const left = goal.calories - eaten;
  const status = dayStatus(data, date);
  const isToday = date === todayKey();
  const days = streak(data.logs);

  const foodFor = (e: LogEntry): FoodItem => {
    const known = data.customFoods.find((f) => f.id === e.foodId) ?? data.recentFoods.find((f) => f.id === e.foodId);
    if (known) return known;
    // Food no longer cached — rebuild from the entry so it can still be edited.
    return {
      id: e.foodId,
      name: e.name,
      brand: e.brand,
      source: e.source,
      baseLabel: e.servingLabel,
      nutrients: Object.fromEntries(Object.entries(e.nutrients).map(([k, v]) => [k, (v as number) / e.quantity])),
      servings: [{ label: e.servingLabel, factor: 1 }],
    };
  };

  return (
    <div className="tab">
      <div className="date-nav">
        <button className="icon-btn" onClick={() => setDate(addDays(date, -1))} aria-label="Previous day">
          ‹
        </button>
        <div className="date-label">
          <strong>{isToday ? 'Today' : prettyDate(date)}</strong>
          {!isToday && (
            <button className="link-btn small" onClick={() => setDate(todayKey())}>
              Back to today
            </button>
          )}
        </div>
        <button
          className="icon-btn"
          onClick={() => setDate(addDays(date, 1))}
          disabled={date >= todayKey()}
          aria-label="Next day"
        >
          ›
        </button>
      </div>

      <InspirationButton />

      <section className="card hero">
        <div className="hero-row">
          <div>
            <div className="hero-num">{fmt(eaten)}</div>
            <div className="muted small">eaten</div>
          </div>
          <div className="hero-mid">
            <div className={`hero-left ${left < 0 ? 'over-text' : ''}`}>{fmt(Math.abs(left))}</div>
            <div className="muted small">{left < 0 ? 'kcal over' : 'kcal left'}</div>
          </div>
          <div className="right">
            <div className="hero-num">{fmt(goal.calories)}</div>
            <div className="muted small">goal</div>
          </div>
        </div>
        <Progress value={eaten} max={goal.calories} label="Calories vs goal" />
        <div className="macro-grid">
          {MACROS.map((m) => {
            const target = goal[m.key as 'protein' | 'carbs' | 'fat'];
            const v = totals[m.key] ?? 0;
            return (
              <div key={m.key} className="macro">
                <div className="macro-head">
                  <span>
                    <span className={`dot dot-${m.key}`} aria-hidden /> {m.label}
                  </span>
                </div>
                <div className="macro-val">
                  {fmt(v)}
                  <span className="muted"> / {target} g</span>
                </div>
                <Progress value={v} max={target} color={`var(--${m.key})`} />
              </div>
            );
          })}
        </div>
        {entries.length > 0 && (
          <button className="link-btn small" onClick={() => setShowDetails(true)}>
            See full nutrient breakdown ›
          </button>
        )}
        {days > 1 && <div className="muted small">🔥 {days}-day logging streak</div>}
      </section>

      {status && <Banner kind={status.kind}>{status.text}</Banner>}

      <WeighIn date={date} value={weightIn} onChange={setWeightIn} />

      {MEALS.map((m) => {
        const list = entries.filter((e) => e.meal === m.key);
        const kcal = list.reduce((a, e) => a + (e.nutrients.calories ?? 0), 0);
        return (
          <section key={m.key} className="card meal">
            <div className="meal-head">
              <h3>{m.label}</h3>
              <span className="muted">{list.length ? `${fmt(kcal)} kcal` : ''}</span>
            </div>
            {list.map((e) => (
              <button key={e.id} className="entry" onClick={() => setViewing(e)}>
                <div className="entry-main">
                  <div className="food-name">{e.name}</div>
                  <div className="food-sub">
                    {fmtAuto(e.quantity)} × {e.servingLabel}
                  </div>
                </div>
                <div className="entry-nums">
                  <div>{fmt(e.nutrients.calories)} kcal</div>
                  <div className="food-sub">
                    P {fmt(e.nutrients.protein)} · C {fmt(e.nutrients.carbs)} · F {fmt(e.nutrients.fat)}
                  </div>
                </div>
              </button>
            ))}
            <div className="add-row">
              <button className="add-btn" onClick={() => setAdding({ meal: m.key, ask: false })}>
                + Add food
              </button>
              <button className="add-btn ask-btn" onClick={() => setAdding({ meal: m.key, ask: true })}>
                ✨ Ask
              </button>
            </div>
          </section>
        );
      })}

      {adding && (
        <AddFoodSheet
          date={date}
          meal={adding.meal}
          startTab={adding.ask ? 'ask' : 'search'}
          onClose={() => setAdding(null)}
        />
      )}

      {viewing && (
        <Sheet title={viewing.name} onClose={() => setViewing(null)}>
          <div className="pane">
            <div className="food-sub">
              {viewing.brand && <span>{viewing.brand} · </span>}
              <SourceBadge source={viewing.source} /> · {fmtAuto(viewing.quantity)} × {viewing.servingLabel}
            </div>
            <MacroSplit n={viewing.nutrients} />
            <NutrientTable n={viewing.nutrients} />
            <div className="row gap">
              <button
                className="btn danger"
                onClick={() => {
                  setState((s) => ({ ...s, logs: s.logs.filter((l) => l.id !== viewing.id) }));
                  setViewing(null);
                }}
              >
                Delete
              </button>
              <button
                className="btn"
                onClick={() => {
                  const copy: LogEntry = { ...viewing, id: Math.random().toString(36).slice(2), date: todayKey(), createdAt: Date.now() };
                  setState((s) => ({ ...s, logs: [...s.logs, copy] }));
                  setViewing(null);
                  setDate(todayKey());
                }}
              >
                {isToday ? 'Log again' : 'Copy to today'}
              </button>
              <button
                className="btn primary grow"
                onClick={() => {
                  setEditing({ entry: viewing, food: foodFor(viewing) });
                  setViewing(null);
                }}
              >
                Edit
              </button>
            </div>
          </div>
        </Sheet>
      )}

      {editing && (
        <FoodDetailSheet
          food={editing.food}
          date={editing.entry.date}
          meal={editing.entry.meal}
          editing={editing.entry}
          onBack={() => setEditing(null)}
          onDone={() => setEditing(null)}
        />
      )}

      {showDetails && (
        <Sheet title={`Nutrients · ${isToday ? 'Today' : prettyDate(date)}`} onClose={() => setShowDetails(false)}>
          <div className="pane">
            <MacroSplit n={totals} />
            <NutrientTable n={totals} />
          </div>
        </Sheet>
      )}
    </div>
  );
}

/** Quick weigh-in for the selected day. */
function WeighIn({ date, value, onChange }: { date: string; value: number | undefined; onChange: (v: number | undefined) => void }) {
  const weights = useStore((s) => s.weights);
  const units = useStore((s) => s.profile.units);
  const logged = weights.find((w) => w.date === date);
  const save = () => {
    if (!value || value <= 0) return;
    const lbs = toLbs(value, units);
    setState((s) => ({
      ...s,
      weights: [...s.weights.filter((w) => w.date !== date), { date, lbs }],
      profile: date === todayKey() ? { ...s.profile, weightLbs: lbs } : s.profile,
    }));
    onChange(undefined);
  };
  return (
    <section className="card weigh-in">
      <span className="weigh-label">⚖️ Weight</span>
      {logged && value === undefined ? (
        <>
          <strong>
            {showWeight(logged.lbs, units)} {weightUnit(units)}
          </strong>
          <button className="link-btn small" onClick={() => onChange(showWeight(logged.lbs, units))}>
            Change
          </button>
        </>
      ) : (
        <>
          <NumInput value={value} onChange={onChange} min={0} placeholder={weightUnit(units)} />
          <button className="btn primary small-btn" onClick={save} disabled={!value}>
            Save
          </button>
        </>
      )}
    </section>
  );
}
