import { useEffect, useMemo, useRef, useState } from 'react';
import { lookupBarcode, searchAll } from '../lib/foodApi';
import { EXTRA_NUTRIENTS, fmt, fmtAuto, MACROS, MEALS, scaleNutrients } from '../lib/nutrition';
import { getState, rememberFood, setState, useStore } from '../lib/store';
import { uid } from '../lib/date';
import type { FoodItem, LogEntry, Meal } from '../lib/types';
import { Chips, Field, NumInput, Sheet } from './ui';
import { CustomFoodForm } from './CustomFoodForm';
import { afterLogChange } from '../lib/alerts';
import { AskPane } from './AskPane';

const SOURCE_LABEL = { usda: 'USDA', off: 'Open Food Facts', custom: 'My food', ai: 'AI estimate' } as const;

export { SOURCE_LABEL };

export function SourceBadge({ source }: { source: FoodItem['source'] }) {
  return <span className={`badge badge-${source}`}>{SOURCE_LABEL[source]}</span>;
}

type Tab = 'search' | 'ask' | 'mine' | 'recent' | 'barcode';

export function AddFoodSheet({
  date,
  meal,
  onClose,
  startTab = 'search',
}: {
  date: string;
  meal: Meal;
  onClose: () => void;
  startTab?: Tab;
}) {
  const [tab, setTab] = useState<Tab>(startTab);
  const [picked, setPicked] = useState<FoodItem | null>(null);
  const [creating, setCreating] = useState(false);

  if (creating) {
    return (
      <Sheet title="New custom food" onClose={() => setCreating(false)} full>
        <CustomFoodForm
          onSaved={(f) => {
            setCreating(false);
            setPicked(f);
          }}
        />
      </Sheet>
    );
  }
  if (picked) {
    return (
      <FoodDetailSheet
        food={picked}
        date={date}
        meal={meal}
        onBack={() => setPicked(null)}
        onDone={onClose}
      />
    );
  }
  return (
    <Sheet title={`Add to ${MEALS.find((m) => m.key === meal)?.label}`} onClose={onClose} full>
      <Chips<Tab>
        value={tab}
        onChange={setTab}
        options={[
          { value: 'search', label: 'Search' },
          { value: 'ask', label: '✨ Ask AI' },
          { value: 'mine', label: 'My foods' },
          { value: 'recent', label: 'Recent' },
          { value: 'barcode', label: 'Barcode' },
        ]}
      />
      {tab === 'search' && <SearchPane onPick={setPicked} />}
      {tab === 'ask' && <AskPane onPick={setPicked} />}
      {tab === 'mine' && <MyFoodsPane onPick={setPicked} onCreate={() => setCreating(true)} />}
      {tab === 'recent' && <RecentPane onPick={setPicked} />}
      {tab === 'barcode' && <BarcodePane onPick={setPicked} />}
    </Sheet>
  );
}

function FoodRow({ food, onPick }: { food: FoodItem; onPick: (f: FoodItem) => void }) {
  const n = food.nutrients;
  return (
    <button className="food-row" onClick={() => onPick(food)}>
      <div className="food-row-main">
        <div className="food-name">{food.name}</div>
        <div className="food-sub">
          {food.brand && <span>{food.brand} · </span>}
          <SourceBadge source={food.source} />
        </div>
      </div>
      <div className="food-row-nums">
        <div className="food-kcal">{fmt(n.calories)} kcal</div>
        <div className="food-sub">
          per {food.baseLabel} · P {fmtAuto(n.protein)} C {fmtAuto(n.carbs)} F {fmtAuto(n.fat)}
        </div>
      </div>
    </button>
  );
}

function SearchPane({ onPick }: { onPick: (f: FoodItem) => void }) {
  const apiKey = useStore((s) => s.settings.usdaApiKey);
  const [q, setQ] = useState('');
  const [sources, setSources] = useState({ usda: true, off: true });
  const [results, setResults] = useState<FoodItem[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const run = async () => {
    const query = q.trim();
    if (!query) return;
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setLoading(true);
    setErrors([]);
    try {
      const r = await searchAll(query, apiKey, sources, ac.signal);
      if (ac.signal.aborted) return;
      setResults(r.foods);
      setErrors(r.errors);
      setSearched(true);
    } catch (e) {
      setErrors([e instanceof Error ? e.message : 'Search failed']);
    } finally {
      if (!ac.signal.aborted) setLoading(false);
    }
  };

  useEffect(() => () => abortRef.current?.abort(), []);

  return (
    <div className="pane">
      <form
        className="search-bar"
        onSubmit={(e) => {
          e.preventDefault();
          void run();
        }}
      >
        <input
          type="search"
          placeholder="Search foods, e.g. chicken breast"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          autoFocus
          enterKeyHint="search"
        />
        <button className="btn primary" type="submit" disabled={loading}>
          {loading ? '…' : 'Search'}
        </button>
      </form>
      <div className="row gap small muted">
        <label className="check">
          <input type="checkbox" checked={sources.usda} onChange={(e) => setSources({ ...sources, usda: e.target.checked })} /> USDA
        </label>
        <label className="check">
          <input type="checkbox" checked={sources.off} onChange={(e) => setSources({ ...sources, off: e.target.checked })} /> Open Food Facts
        </label>
      </div>
      {errors.map((e) => (
        <p key={e} className="error small">
          {e}
        </p>
      ))}
      {loading && <p className="muted">Searching…</p>}
      {!loading && searched && results.length === 0 && (
        <p className="muted">No results. Try a simpler word, or create your own food under “My foods”.</p>
      )}
      <div className="list">
        {results.map((f) => (
          <FoodRow key={f.id} food={f} onPick={onPick} />
        ))}
      </div>
    </div>
  );
}

function MyFoodsPane({ onPick, onCreate }: { onPick: (f: FoodItem) => void; onCreate: () => void }) {
  const foods = useStore((s) => s.customFoods);
  const [q, setQ] = useState('');
  const list = foods.filter((f) => f.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="pane">
      <button className="btn primary block" onClick={onCreate}>
        + Create a custom food
      </button>
      {foods.length > 3 && (
        <input type="search" placeholder="Filter my foods" value={q} onChange={(e) => setQ(e.target.value)} />
      )}
      {foods.length === 0 && (
        <p className="muted">
          Save foods you make often — like your turkey burger — with your own calories and macros. They're stored only
          on this phone.
        </p>
      )}
      <div className="list">
        {list.map((f) => (
          <FoodRow key={f.id} food={f} onPick={onPick} />
        ))}
      </div>
    </div>
  );
}

function RecentPane({ onPick }: { onPick: (f: FoodItem) => void }) {
  const recent = useStore((s) => s.recentFoods);
  const custom = useStore((s) => s.customFoods);
  const logs = useStore((s) => s.logs);
  // Custom foods recently logged, plus API foods remembered.
  const list = useMemo(() => {
    const seen = new Set<string>();
    const out: FoodItem[] = [];
    const sorted = [...logs].sort((a, b) => b.createdAt - a.createdAt);
    for (const l of sorted) {
      if (seen.has(l.foodId)) continue;
      const f = custom.find((c) => c.id === l.foodId) ?? recent.find((r) => r.id === l.foodId);
      if (f) {
        seen.add(f.id);
        out.push(f);
      }
      if (out.length >= 30) break;
    }
    return out;
  }, [logs, custom, recent]);
  if (!list.length) return <p className="muted pane">Foods you log will show up here for quick re-adding.</p>;
  return (
    <div className="pane list">
      {list.map((f) => (
        <FoodRow key={f.id} food={f} onPick={onPick} />
      ))}
    </div>
  );
}

function BarcodePane({ onPick }: { onPick: (f: FoodItem) => void }) {
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(false);
  return (
    <div className="pane">
      <p className="muted small">Type the number under the barcode on the package (UPC/EAN). Looked up in Open Food Facts.</p>
      <form
        className="search-bar"
        onSubmit={async (e) => {
          e.preventDefault();
          setLoading(true);
          setMsg('');
          try {
            const f = await lookupBarcode(code);
            if (f) onPick(f);
            else setMsg('Product not found. Try searching by name, or create a custom food.');
          } catch (err) {
            setMsg(err instanceof Error ? err.message : 'Lookup failed');
          } finally {
            setLoading(false);
          }
        }}
      >
        <input inputMode="numeric" placeholder="e.g. 049000028911" value={code} onChange={(e) => setCode(e.target.value)} />
        <button className="btn primary" disabled={loading || !code.trim()}>
          {loading ? '…' : 'Look up'}
        </button>
      </form>
      {msg && <p className="error small">{msg}</p>}
    </div>
  );
}

export function NutrientTable({ n }: { n: LogEntry['nutrients'] }) {
  const extras = EXTRA_NUTRIENTS.filter((x) => n[x.key] !== undefined);
  return (
    <table className="nutrient-table">
      <tbody>
        <tr className="strong">
          <td>Calories</td>
          <td>{fmt(n.calories)} kcal</td>
        </tr>
        {MACROS.map((m) => (
          <tr key={m.key} className="strong">
            <td>
              <span className={`dot dot-${m.key}`} aria-hidden /> {m.label}
            </td>
            <td>
              {fmtAuto(n[m.key])} {m.unit}
            </td>
          </tr>
        ))}
        {extras.map((x) => (
          <tr key={x.key}>
            <td>{x.label}</td>
            <td>
              {fmtAuto(n[x.key])} {x.unit}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function FoodDetailSheet({
  food,
  date,
  meal: initialMeal,
  onBack,
  onDone,
  editing,
}: {
  food: FoodItem;
  date: string;
  meal: Meal;
  onBack: () => void;
  onDone: () => void;
  editing?: LogEntry;
}) {
  const [servingIdx, setServingIdx] = useState(() => {
    if (!editing) return 0;
    const i = food.servings.findIndex((s) => s.label === editing.servingLabel);
    return i >= 0 ? i : 0;
  });
  const [qty, setQty] = useState<number | undefined>(editing?.quantity ?? (food.servings[0]?.label === 'gram' ? 100 : 1));
  const [meal, setMeal] = useState<Meal>(editing?.meal ?? initialMeal);
  const serving = food.servings[servingIdx] ?? { label: food.baseLabel, factor: 1 };
  const total = scaleNutrients(food.nutrients, (qty ?? 0) * serving.factor);
  const valid = (qty ?? 0) > 0;

  const save = () => {
    if (!valid) return;
    const before = getState();
    const entry: LogEntry = {
      id: editing?.id ?? uid(),
      date: editing?.date ?? date,
      meal,
      foodId: food.id,
      name: food.name,
      brand: food.brand,
      source: food.source,
      quantity: qty!,
      servingLabel: serving.label,
      nutrients: total,
      createdAt: editing?.createdAt ?? Date.now(),
    };
    rememberFood(food);
    setState((s) => ({
      ...s,
      logs: editing ? s.logs.map((l) => (l.id === editing.id ? entry : l)) : [...s.logs, entry],
    }));
    afterLogChange(before, getState(), entry.date);
    onDone();
  };

  return (
    <Sheet title={editing ? 'Edit entry' : 'Add food'} onClose={onBack} full>
      <div className="pane">
        <div>
          <div className="food-title">{food.name}</div>
          <div className="food-sub">
            {food.brand && <span>{food.brand} · </span>}
            <SourceBadge source={food.source} />
          </div>
        </div>
        <div className="grid2">
          <Field label="Amount">
            <NumInput value={qty} onChange={setQty} min={0} step={0.25} />
          </Field>
          <Field label="Serving">
            <select value={servingIdx} onChange={(e) => setServingIdx(Number(e.target.value))}>
              {food.servings.map((s, i) => (
                <option key={s.label + i} value={i}>
                  {s.label}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Meal">
          <select value={meal} onChange={(e) => setMeal(e.target.value as Meal)}>
            {MEALS.map((m) => (
              <option key={m.key} value={m.key}>
                {m.label}
              </option>
            ))}
          </select>
        </Field>
        <MacroSplit n={total} />
        <NutrientTable n={total} />
        {food.source === 'ai' && (
          <p className="muted small">Nutrition estimated by an AI assistant. Double-check anything that looks off.</p>
        )}
        {(food.source === 'usda' || food.source === 'off') && (
          <p className="muted small">
            Nutrition from {SOURCE_LABEL[food.source]}. Values are estimates and may be incomplete.
          </p>
        )}
        <div className="row gap">
          <button className="btn" onClick={onBack}>
            Back
          </button>
          <button className="btn primary grow" onClick={save} disabled={!valid}>
            {editing ? 'Save changes' : `Add ${fmt(total.calories)} kcal`}
          </button>
        </div>
      </div>
    </Sheet>
  );
}

export function MacroSplit({ n }: { n: LogEntry['nutrients'] }) {
  const p = (n.protein ?? 0) * 4;
  const c = (n.carbs ?? 0) * 4;
  const f = (n.fat ?? 0) * 9;
  const t = p + c + f;
  if (t <= 0) return null;
  return (
    <div>
      <div className="split-bar" aria-label="Calories by macro">
        <span className="seg seg-protein" style={{ flexGrow: p }} />
        <span className="seg seg-carbs" style={{ flexGrow: c }} />
        <span className="seg seg-fat" style={{ flexGrow: f }} />
      </div>
      <div className="split-legend small">
        <span>
          <span className="dot dot-protein" /> Protein {Math.round((p / t) * 100)}%
        </span>
        <span>
          <span className="dot dot-carbs" /> Carbs {Math.round((c / t) * 100)}%
        </span>
        <span>
          <span className="dot dot-fat" /> Fat {Math.round((f / t) * 100)}%
        </span>
      </div>
    </div>
  );
}
