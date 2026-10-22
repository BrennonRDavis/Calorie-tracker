import {
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  Filler,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
  type ChartConfiguration,
} from 'chart.js';

Chart.register(
  BarController,
  BarElement,
  CategoryScale,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
  Legend,
  Filler,
);

export interface Theme {
  surface: string;
  ink: string;
  muted: string;
  grid: string;
  axis: string;
  calories: string;
  protein: string;
  carbs: string;
  fat: string;
  weight: string;
  goal: string;
}

const LIGHT: Theme = {
  surface: '#fcfcfb',
  ink: '#0b0b0b',
  muted: '#52514e',
  grid: '#e1e0d9',
  axis: '#c3c2b7',
  calories: '#6250d6',
  protein: '#2a78d6',
  carbs: '#eb6834',
  fat: '#1baf7a',
  weight: '#2a78d6',
  goal: '#52514e',
};

const DARK: Theme = {
  surface: '#1a1a19',
  ink: '#f0efec',
  muted: '#c3c2b7',
  grid: '#2c2c2a',
  axis: '#383835',
  calories: '#9085e9',
  protein: '#3987e5',
  carbs: '#d95926',
  fat: '#199e70',
  weight: '#3987e5',
  goal: '#c3c2b7',
};

export function currentTheme(): Theme {
  const dark = typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches;
  return dark ? DARK : LIGHT;
}

export const PRINT_THEME = LIGHT;

function baseOptions(t: Theme, yTitle: string, stacked = false) {
  return {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index' as const, intersect: false },
    plugins: {
      legend: {
        position: 'top' as const,
        align: 'start' as const,
        labels: {
          color: t.muted,
          boxWidth: 12,
          boxHeight: 12,
          usePointStyle: true,
          pointStyle: 'rectRounded',
          sort: (a: { datasetIndex?: number }, b: { datasetIndex?: number }) => (a.datasetIndex ?? 0) - (b.datasetIndex ?? 0),
        },
      },
      tooltip: {
        backgroundColor: t.surface,
        titleColor: t.ink,
        bodyColor: t.ink,
        borderColor: t.axis,
        borderWidth: 1,
        padding: 10,
      },
    },
    scales: {
      x: {
        stacked,
        grid: { display: false },
        border: { color: t.axis },
        ticks: { color: t.muted, maxRotation: 0, autoSkip: true, autoSkipPadding: 12 },
      },
      y: {
        stacked,
        beginAtZero: true,
        grid: { color: t.grid },
        border: { display: false },
        ticks: { color: t.muted },
        title: { display: true, text: yTitle, color: t.muted },
      },
    },
  };
}

const bar = { borderRadius: 4, borderSkipped: 'start' as const, maxBarThickness: 28 };

/** Column chart of calories with a dashed goal reference line. */
export function caloriesChart(
  t: Theme,
  labels: string[],
  calories: (number | null)[],
  goal: number | null,
): ChartConfiguration {
  const datasets: ChartConfiguration['data']['datasets'] = [
    { type: 'bar', label: 'Calories', data: calories, backgroundColor: t.calories, ...bar, order: 2 },
  ];
  if (goal) {
    datasets.push({
      type: 'line',
      label: `Goal (${goal})`,
      data: labels.map(() => goal),
      borderColor: t.goal,
      borderDash: [6, 4],
      borderWidth: 2,
      pointRadius: 0,
      pointHitRadius: 0,
      order: 1,
    });
  }
  return { type: 'bar', data: { labels, datasets }, options: baseOptions(t, 'kcal') as never };
}

/** Grouped columns: protein, carbs, fat (grams). */
export function macroColumns(
  t: Theme,
  labels: string[],
  p: (number | null)[],
  c: (number | null)[],
  f: (number | null)[],
): ChartConfiguration {
  return {
    type: 'bar',
    data: {
      labels,
      datasets: [
        { label: 'Protein', data: p, backgroundColor: t.protein, ...bar, maxBarThickness: 14 },
        { label: 'Carbs', data: c, backgroundColor: t.carbs, ...bar, maxBarThickness: 14 },
        { label: 'Fat', data: f, backgroundColor: t.fat, ...bar, maxBarThickness: 14 },
      ],
    },
    options: baseOptions(t, 'grams') as never,
  };
}

/** Line graph of macros over time (grams). */
export function macroLines(
  t: Theme,
  labels: string[],
  p: (number | null)[],
  c: (number | null)[],
  f: (number | null)[],
): ChartConfiguration {
  const line = (label: string, data: (number | null)[], color: string) => ({
    label,
    data,
    borderColor: color,
    backgroundColor: color,
    borderWidth: 2,
    pointRadius: labels.length > 45 ? 0 : 3,
    pointHoverRadius: 5,
    tension: 0.25,
    spanGaps: true,
  });
  return {
    type: 'line',
    data: {
      labels,
      datasets: [line('Protein', p, t.protein), line('Carbs', c, t.carbs), line('Fat', f, t.fat)],
    },
    options: baseOptions(t, 'grams') as never,
  };
}

/** Line graph of calories trend. */
export function caloriesLine(
  t: Theme,
  labels: string[],
  calories: (number | null)[],
  goal: number | null,
): ChartConfiguration {
  const datasets: ChartConfiguration['data']['datasets'] = [
    {
      type: 'line',
      label: 'Calories',
      data: calories,
      borderColor: t.calories,
      backgroundColor: t.calories,
      borderWidth: 2,
      pointRadius: labels.length > 45 ? 0 : 3,
      pointHoverRadius: 5,
      tension: 0.25,
      spanGaps: true,
    },
  ];
  if (goal) {
    datasets.push({
      type: 'line',
      label: `Goal (${goal})`,
      data: labels.map(() => goal),
      borderColor: t.goal,
      borderDash: [6, 4],
      borderWidth: 2,
      pointRadius: 0,
      pointHitRadius: 0,
    });
  }
  return { type: 'line', data: { labels, datasets }, options: baseOptions(t, 'kcal') as never };
}

export function weightLine(
  t: Theme,
  labels: string[],
  lbs: (number | null)[],
  goal: number | null,
  unit = 'lbs',
): ChartConfiguration {
  const cfg = caloriesLine(t, labels, lbs, null);
  const ds = cfg.data.datasets[0] as unknown as Record<string, unknown>;
  ds.label = 'Weight';
  ds.borderColor = t.weight;
  ds.backgroundColor = t.weight;
  ds.pointRadius = 3;
  if (goal) {
    cfg.data.datasets.push({
      type: 'line',
      label: `Goal (${goal} ${unit})`,
      data: labels.map(() => goal),
      borderColor: t.goal,
      borderDash: [6, 4],
      borderWidth: 2,
      pointRadius: 0,
      pointHitRadius: 0,
    });
  }
  const opts = baseOptions(t, unit) as ReturnType<typeof baseOptions>;
  (opts.scales.y as { beginAtZero: boolean }).beginAtZero = false;
  cfg.options = opts as never;
  return cfg;
}

/** Renders a chart off-screen to a JPEG data URL (for the PDF report). */
export async function renderToImage(cfg: ChartConfiguration, width = 1100, height = 480): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.style.position = 'fixed';
  canvas.style.left = '-10000px';
  document.body.appendChild(canvas);
  const options = {
    ...(cfg.options ?? {}),
    responsive: false,
    animation: false,
    devicePixelRatio: 2,
  };
  const chart = new Chart(canvas, {
    ...cfg,
    options,
    plugins: [
      {
        id: 'whiteBg',
        beforeDraw: (c) => {
          const ctx = c.ctx;
          ctx.save();
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, c.width, c.height);
          ctx.restore();
        },
      },
    ],
  } as ChartConfiguration);
  const url = chart.toBase64Image('image/jpeg', 0.9);
  chart.destroy();
  canvas.remove();
  return url;
}
