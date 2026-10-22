import { useState } from 'react';
import { uid } from '../lib/date';
import { EXTRA_NUTRIENTS } from '../lib/nutrition';
import { setState } from '../lib/store';
import type { FoodItem, NutrientKey, Nutrients } from '../lib/types';
import { Field, NumInput } from './ui';

/** Create or edit a private custom food (e.g. "My turkey burger"). */
export function CustomFoodForm({ food, onSaved, onDelete }: { food?: FoodItem; onSaved: (f: FoodItem) => void; onDelete?: () => void }) {
  const [name, setName] = useState(food?.name ?? '');
  const [serving, setServing] = useState(food?.baseLabel ?? '1 serving');
  const [grams, setGrams] = useState<number | undefined>(() => {
    const g = food?.servings.find((s) => s.label.startsWith('gram'));
    return g ? Math.round(1 / g.factor) : undefined;
  });
  const [n, setN] = useState<Nutrients>(food?.nutrients ?? {});
  const [notes, setNotes] = useState(food?.notes ?? '');
  const [showMore, setShowMore] = useState(() => EXTRA_NUTRIENTS.some((x) => food?.nutrients[x.key] !== undefined));

  const set = (k: NutrientKey) => (v: number | undefined) => {
    const next = { ...n };
    if (v === undefined) delete next[k];
    else next[k] = v;
    setN(next);
  };

  const macroKcal = (n.protein ?? 0) * 4 + (n.carbs ?? 0) * 4 + (n.fat ?? 0) * 9;
  const mismatch = n.calories !== undefined && macroKcal > 0 && Math.abs(macroKcal - n.calories) > Math.max(40, n.calories * 0.2);
  const valid = name.trim().length > 0 && (n.calories ?? -1) >= 0 && n.calories !== undefined;

  const save = () => {
    if (!valid) return;
    const label = serving.trim() || '1 serving';
    const servings = [{ label, factor: 1 }];
    if (grams && grams > 0) {
      servings.push({ label: 'gram', factor: 1 / grams });
      servings.push({ label: 'ounce (28 g)', factor: 28.35 / grams });
    }
    const item: FoodItem = {
      id: food?.id ?? `custom-${uid()}`,
      name: name.trim(),
      source: 'custom',
      baseLabel: label,
      nutrients: n,
      servings,
      notes: notes.trim() || undefined,
    };
    setState((s) => ({
      ...s,
      customFoods: food ? s.customFoods.map((f) => (f.id === food.id ? item : f)) : [item, ...s.customFoods],
    }));
    onSaved(item);
  };

  return (
    <div className="pane">
      <Field label="Name">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. My turkey burger" />
      </Field>
      <div className="grid2">
        <Field label="Serving name">
          <input value={serving} onChange={(e) => setServing(e.target.value)} placeholder="1 burger" />
        </Field>
        <Field label="Serving weight (g)" hint="Optional — lets you log by grams">
          <NumInput value={grams} onChange={setGrams} min={0} />
        </Field>
      </div>
      <p className="muted small">Nutrition for one serving:</p>
      <div className="grid2">
        <Field label="Calories (kcal)">
          <NumInput value={n.calories} onChange={set('calories')} min={0} />
        </Field>
        <Field label="Protein (g)">
          <NumInput value={n.protein} onChange={set('protein')} min={0} />
        </Field>
        <Field label="Carbs (g)">
          <NumInput value={n.carbs} onChange={set('carbs')} min={0} />
        </Field>
        <Field label="Fat (g)">
          <NumInput value={n.fat} onChange={set('fat')} min={0} />
        </Field>
      </div>
      {mismatch && (
        <p className="warn small">
          Heads up: your macros add up to about {Math.round(macroKcal)} kcal, which doesn't match the calories entered.
        </p>
      )}
      <button className="link-btn" onClick={() => setShowMore(!showMore)}>
        {showMore ? '− Hide' : '+ Add'} fiber, sugar, sodium & more
      </button>
      {showMore && (
        <div className="grid2">
          {EXTRA_NUTRIENTS.map((x) => (
            <Field key={x.key} label={`${x.label} (${x.unit})`}>
              <NumInput value={n[x.key]} onChange={set(x.key)} min={0} />
            </Field>
          ))}
        </div>
      )}
      <Field label="Notes">
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="Recipe, ingredients…" />
      </Field>
      <button className="btn primary block" onClick={save} disabled={!valid}>
        {food ? 'Save changes' : 'Save food'}
      </button>
      {onDelete && (
        <button className="btn danger block" onClick={onDelete}>
          Delete this food
        </button>
      )}
      <p className="muted small">Custom foods are private and saved only on this phone.</p>
    </div>
  );
}
