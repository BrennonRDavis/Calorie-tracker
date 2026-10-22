import { useMemo, useState } from 'react';
import { caloriesChart, caloriesLine, currentTheme, macroColumns, macroLines } from '../lib/charts';
import { prettyDate } from '../lib/date';
import { averages, dailyTotals } from '../lib/history';
import { fmt } from '../lib/nutrition';
import { buildReportSeries, exportPdf } from '../lib/report';
import { getState, useStore } from '../lib/store';
import { Banner, ChartBox, Sheet } from './ui';

/** "Total print": every recorded day in column charts, line graphs and a table. */
export function ReportView({ onClose }: { onClose: () => void }) {
  const data = useStore((s) => s);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const view = useMemo(() => {
    const series = buildReportSeries(data);
    if (!series) return null;
    const t = currentTheme();
    const days = dailyTotals(data.logs, series.start, series.end);
    return {
      series,
      days,
      avg: averages(days),
      calCol: caloriesChart(t, series.labels, series.calories, data.goals.calories),
      calLine: caloriesLine(t, series.labels, series.calories, data.goals.calories),
      macCol: macroColumns(t, series.labels, series.protein, series.carbs, series.fat),
      macLine: macroLines(t, series.labels, series.protein, series.carbs, series.fat),
    };
  }, [data]);

  const sfx = view?.series.weekly ? ' · weekly averages' : '';

  return (
    <Sheet title="Full report" onClose={onClose} full>
      <div className="pane">
        {!view ? (
          <p className="muted">Nothing recorded yet. Log some meals first.</p>
        ) : (
          <>
            <div className="row gap">
              <button
                className="btn primary grow"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setErr('');
                  try {
                    await exportPdf(getState());
                  } catch (e) {
                    setErr(e instanceof Error ? e.message : 'Could not create the PDF');
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {busy ? 'Building PDF…' : '🖨 Save / print PDF'}
              </button>
            </div>
            <p className="muted small">
              The PDF opens your phone's share menu — pick a PDF viewer or Drive to print, or save it to Files.
            </p>
            {err && <Banner kind="bad">{err}</Banner>}
            <div className="muted small">
              {prettyDate(view.series.start)} – {prettyDate(view.series.end)} · {view.avg.loggedDays} days logged
            </div>
            <div className="stats">
              <div className="stat">
                <div className="stat-label">Avg calories</div>
                <div className="stat-value">{fmt(view.avg.n.calories)}</div>
              </div>
              <div className="stat">
                <div className="stat-label">Avg protein</div>
                <div className="stat-value">{fmt(view.avg.n.protein)} g</div>
              </div>
              <div className="stat">
                <div className="stat-label">Avg carbs</div>
                <div className="stat-value">{fmt(view.avg.n.carbs)} g</div>
              </div>
              <div className="stat">
                <div className="stat-label">Avg fat</div>
                <div className="stat-value">{fmt(view.avg.n.fat)} g</div>
              </div>
            </div>
            <h3>Calories — columns{sfx}</h3>
            <ChartBox config={view.calCol} label="All-time calories column chart" />
            <h3>Calories — trend{sfx}</h3>
            <ChartBox config={view.calLine} label="All-time calories line graph" />
            <h3>Protein, carbs &amp; fat — columns{sfx}</h3>
            <ChartBox config={view.macCol} label="All-time macros column chart" />
            <h3>Protein, carbs &amp; fat — trend{sfx}</h3>
            <ChartBox config={view.macLine} label="All-time macros line graph" />
            <h3>Every day</h3>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>kcal</th>
                    <th>Protein</th>
                    <th>Carbs</th>
                    <th>Fat</th>
                  </tr>
                </thead>
                <tbody>
                  {[...view.days]
                    .filter((d) => d.logged)
                    .reverse()
                    .map((d) => (
                      <tr key={d.date}>
                        <td>{prettyDate(d.date, { month: 'short', day: 'numeric', year: '2-digit' })}</td>
                        <td>{fmt(d.n.calories)}</td>
                        <td>{fmt(d.n.protein)}</td>
                        <td>{fmt(d.n.carbs)}</td>
                        <td>{fmt(d.n.fat)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </Sheet>
  );
}
