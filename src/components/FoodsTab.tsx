import { useState } from 'react';
import { fmt, fmtAuto } from '../lib/nutrition';
import { setState, useStore } from '../lib/store';
import type { FoodItem } from '../lib/types';
import { CustomFoodForm } from './CustomFoodForm';
import { Sheet } from './ui';

export function FoodsTab() {
  const foods = useStore((s) => s.customFoods);
  const [editing, setEditing] = useState<FoodItem | 'new' | null>(null);
  const [q, setQ] = useState('');
  const list = foods.filter((f) => f.name.toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="tab">
      <h1>My foods</h1>
      <p className="muted small">
        Your own saved foods and recipes. They're private — stored only on this phone and never shared.
      </p>
      <button className="btn primary block" onClick={() => setEditing('new')}>
        + Create custom food
      </button>
      {foods.length > 4 && <input type="search" placeholder="Filter" value={q} onChange={(e) => setQ(e.target.value)} />}
      {foods.length === 0 && (
        <div className="card empty">
          <p>
            <strong>No custom foods yet.</strong>
          </p>
          <p className="muted small">
            Example: “Turkey burger — 1 burger — 320 kcal, 28 g protein, 2 g carbs, 22 g fat”. Save it once and add it
            in two taps from then on.
          </p>
        </div>
      )}
      <div className="list">
        {list.map((f) => (
          <button key={f.id} className="food-row card" onClick={() => setEditing(f)}>
            <div className="food-row-main">
              <div className="food-name">{f.name}</div>
              <div className="food-sub">per {f.baseLabel}</div>
            </div>
            <div className="food-row-nums">
              <div className="food-kcal">{fmt(f.nutrients.calories)} kcal</div>
              <div className="food-sub">
                P {fmtAuto(f.nutrients.protein)} · C {fmtAuto(f.nutrients.carbs)} · F {fmtAuto(f.nutrients.fat)}
              </div>
            </div>
          </button>
        ))}
      </div>
      {editing && (
        <Sheet title={editing === 'new' ? 'New custom food' : 'Edit food'} onClose={() => setEditing(null)} full>
          <CustomFoodForm
            food={editing === 'new' ? undefined : editing}
            onSaved={() => setEditing(null)}
            onDelete={
              editing === 'new'
                ? undefined
                : () => {
                    if (!confirm(`Delete “${editing.name}”? Past log entries stay.`)) return;
                    setState((s) => ({ ...s, customFoods: s.customFoods.filter((f) => f.id !== editing.id) }));
                    setEditing(null);
                  }
            }
          />
        </Sheet>
      )}
    </div>
  );
}
