import { useMemo, useState } from 'react';
import { caloriesChart, currentTheme, macroColumns, macroLines, weightLine } from '../lib/charts';
import { prettyDate, shortDate, todayKey } from '../lib/date';
import { averages, dailyTotals, rangeStart, weeklyBuckets, weightSeries } from '../lib/history';
import { fmt } from '../lib/nutrition';
import { showWeight, toLbs, weightUnit } from '../lib/bmr';
import { setState, useStore } from '../lib/store';
import { ChartBox, Chips, Field, NumInput } from './ui';

type Range = '7' | '30' | '90' | 'all';

export function HistoryTab({ onOpenReport }: { onOpenReport: () => void }) {
  const logs = useStore((s) => s.logs);
  const weights = useStore((s) => s.weights);
  const goals = useStore((s) => s.goals);
  const goalWeight = useStore((s) => s.profile.goalWeightLbs);
  const units = useStore((s) => s.profile.units);
  const [range, setRange] = useState<Range>('7');
  const [macroView, setMacroView] = useState<'line' | 'column'>('line');
  const [showTable, setShowTable] = useState(false);
  const [weightIn, setWeightIn] = useState<number | undefined>();

  const view = useMemo(() => {
    const start = rangeStart(range, logs, weights);
    const days = dailyTotals(logs, start, todayKey());
    const weekly = days.length > 90;
    const t = currentTheme();
    let labels: string[];
    let cal: (number | null)[], p: (number | null)[], c: (number | null)[], f: (number | null)[];
    if (weekly) {
      const b = weeklyBuckets(days).filter((w) => w.days > 0);
      labels = b.map((w) => w.label);
      cal = b.map((w) => Math.round(w.avg.calories ?? 0));
      p = b.map((w) => Math.round(w.avg.protein ?? 0));
      c = b.map((w) => Math.round(w.avg.carbs ?? 0));
      f = b.map((w) => Math.round(w.avg.fat ?? 0));
    } else {
      labels = days.map((d) => shortDate(d.date));
      const v = (k: 'calories' | 'protein' | 'carbs' | 'fat') => days.map((d) => (d.logged ? Math.round(d.n[k] ?? 0) : null));
      cal = v('calories');
      p = v('protein');
      c = v('carbs');
      f = v('fat');
    }
    const wInRange = [...weights].filter((w) => w.date >= start).sort((a, b) => a.date.localeCompare(b.date));
    return {
      days,
      weekly,
      avg: averages(days),
      calCfg: caloriesChart(t, labels, cal, goals.calories),
      macroLineCfg: macroLines(t, labels, p, c, f),
      macroColCfg: macroColumns(t, labels, p, c, f),
      weightCfg: wInRange.length
        ? weightLine(
            t,
            wInRange.map((w) => shortDate(w.date)),
            weightSeries(wInRange, wInRange.map((w) => w.date)).map((v) => (v === null ? null : showWeight(v, units))),
            showWeight(goalWeight, units),
            weightUnit(units),
          )
        : null,
    };
  }, [logs, weights, range, goals.calories, goalWeight, units]);

  const { avg } = view;
  const onGoalDays = view.days.filter((d) => d.logged && Math.abs((d.n.calories ?? 0) - goals.calories) <= goals.calories * 0.1).length;

  const addWeight = () => {
    if (!weightIn || weightIn <= 0) return;
    const date = todayKey();
    const lbs = toLbs(weightIn, units);
    setState((s) => ({
      ...s,
      weights: [...s.weights.filter((w) => w.date !== date), { date, lbs }],
      profile: { ...s.profile, weightLbs: lbs },
    }));
    setWeightIn(undefined);
  };

  return (
    <div className="tab">
      <div className="row between">
        <h1>History</h1>
        <button className="btn small-btn" onClick={onOpenReport}>
          🖨 Full report
        </button>
      </div>
      <Chips<Range>
        value={range}
        onChange={setRange}
        options={[
          { value: '7', label: '7 days' },
          { value: '30', label: '30 days' },
          { value: '90', label: '90 days' },
          { value: 'all', label: 'All time' },
        ]}
      />

      <div className="stats">
        <Stat label="Avg calories" value={fmt(avg.n.calories)} unit="kcal" />
        <Stat label="Avg protein" value={fmt(avg.n.protein)} unit="g" />
        <Stat label="Avg carbs" value={fmt(avg.n.carbs)} unit="g" />
        <Stat label="Avg fat" value={fmt(avg.n.fat)} unit="g" />
        <Stat label="Days logged" value={String(avg.loggedDays)} unit={`of ${view.days.length}`} />
        <Stat label="Within 10% of goal" value={String(onGoalDays)} unit="days" />
      </div>

      {avg.loggedDays === 0 ? (
        <div className="card empty">
          <p className="muted">No meals logged in this range yet. Log food on the Today tab and your charts will appear here.</p>
        </div>
      ) : (
        <>
          <section className="card">
            <h3>Calories{view.weekly ? ' · weekly average' : ''}</h3>
            <ChartBox config={view.calCfg} label="Calories per day compared with goal" />
          </section>
          <section className="card">
            <div className="row between">
              <h3>Protein, carbs &amp; fat{view.weekly ? ' · weekly avg' : ''}</h3>
              <Chips
                value={macroView}
                onChange={setMacroView}
                options={[
                  { value: 'line', label: 'Line' },
                  { value: 'column', label: 'Columns' },
                ]}
              />
            </div>
            <ChartBox
              config={macroView === 'line' ? view.macroLineCfg : view.macroColCfg}
              label="Protein, carbs and fat in grams per day"
            />
          </section>
          <button className="link-btn" onClick={() => setShowTable(!showTable)}>
            {showTable ? 'Hide' : 'Show'} daily table
          </button>
          {showTable && (
            <div className="card table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>kcal</th>
                    <th>P</th>
                    <th>C</th>
                    <th>F</th>
                  </tr>
                </thead>
                <tbody>
                  {[...view.days]
                    .filter((d) => d.logged)
                    .reverse()
                    .map((d) => (
                      <tr key={d.date}>
                        <td>{prettyDate(d.date)}</td>
                        <td className={(d.n.calories ?? 0) > goals.calories ? 'over-text' : ''}>{fmt(d.n.calories)}</td>
                        <td>{fmt(d.n.protein)}</td>
                        <td>{fmt(d.n.carbs)}</td>
                        <td>{fmt(d.n.fat)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      <section className="card">
        <h3>Weight</h3>
        <div className="row gap end">
          <Field label={`Today's weight (${weightUnit(units)})`}>
            <NumInput value={weightIn} onChange={setWeightIn} min={0} placeholder="e.g. 198.4" />
          </Field>
          <button className="btn primary" onClick={addWeight} disabled={!weightIn}>
            Save
          </button>
        </div>
        {view.weightCfg ? (
          <ChartBox config={view.weightCfg} height={200} label="Weight over time" />
        ) : (
          <p className="muted small">Log your weight now and then to see your progress toward your goal.</p>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className="stat-value">
        {value} <span className="muted small">{unit}</span>
      </div>
    </div>
  );
}
