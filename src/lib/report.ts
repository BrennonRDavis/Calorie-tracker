// Builds the "total print" PDF of everything recorded, then saves or shares it.
import { jsPDF } from 'jspdf';
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import {
  caloriesChart,
  caloriesLine,
  macroColumns,
  macroLines,
  PRINT_THEME,
  renderToImage,
  weightLine,
} from './charts';
import { averages, dailyTotals, firstLogDate, weeklyBuckets, weightSeries } from './history';
import { prettyDate, shortDate, todayKey } from './date';
import { fmt } from './nutrition';
import type { AppData } from './types';
import { showWeight, weightUnit } from './bmr';

export interface ReportSeries {
  start: string;
  end: string;
  labels: string[];
  calories: (number | null)[];
  protein: (number | null)[];
  carbs: (number | null)[];
  fat: (number | null)[];
  weekly: boolean;
}

/** All-time series. Over 90 days, charts switch to weekly averages to stay readable. */
export function buildReportSeries(data: AppData): ReportSeries | null {
  const start = firstLogDate(data.logs, data.weights);
  if (!start) return null;
  const end = todayKey();
  const days = dailyTotals(data.logs, start, end);
  if (days.length > 90) {
    const weeks = weeklyBuckets(days).filter((w) => w.days > 0);
    return {
      start,
      end,
      weekly: true,
      labels: weeks.map((w) => w.label),
      calories: weeks.map((w) => Math.round(w.avg.calories ?? 0)),
      protein: weeks.map((w) => Math.round(w.avg.protein ?? 0)),
      carbs: weeks.map((w) => Math.round(w.avg.carbs ?? 0)),
      fat: weeks.map((w) => Math.round(w.avg.fat ?? 0)),
    };
  }
  const v = (d: (typeof days)[number], k: 'calories' | 'protein' | 'carbs' | 'fat') =>
    d.logged ? Math.round(d.n[k] ?? 0) : null;
  return {
    start,
    end,
    weekly: false,
    labels: days.map((d) => shortDate(d.date)),
    calories: days.map((d) => v(d, 'calories')),
    protein: days.map((d) => v(d, 'protein')),
    carbs: days.map((d) => v(d, 'carbs')),
    fat: days.map((d) => v(d, 'fat')),
  };
}

export function buildCsv(data: AppData): string {
  const head = ['date', 'meal', 'food', 'brand', 'quantity', 'serving', 'calories', 'protein_g', 'carbs_g', 'fat_g', 'fiber_g', 'sugar_g', 'sodium_mg'];
  const esc = (s: unknown) => {
    const str = s === undefined || s === null ? '' : String(s);
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const rows = [...data.logs]
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
    .map((l) =>
      [
        l.date,
        l.meal,
        l.name,
        l.brand,
        l.quantity,
        l.servingLabel,
        r1(l.nutrients.calories),
        r1(l.nutrients.protein),
        r1(l.nutrients.carbs),
        r1(l.nutrients.fat),
        r1(l.nutrients.fiber),
        r1(l.nutrients.sugar),
        r1(l.nutrients.sodium),
      ]
        .map(esc)
        .join(','),
    );
  return [head.join(','), ...rows].join('\n');
}

function r1(v: number | undefined) {
  return v === undefined ? '' : Math.round(v * 10) / 10;
}

export async function buildPdf(data: AppData): Promise<jsPDF> {
  const doc = new jsPDF({ unit: 'pt', format: 'letter' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 40;
  let y = M;

  const series = buildReportSeries(data);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text('Calorie Tracker — Full Report', M, y + 10);
  y += 30;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(90);
  doc.text(`Generated ${new Date().toLocaleString()}`, M, y);
  y += 14;
  if (!series) {
    doc.setTextColor(0);
    doc.text('No data recorded yet.', M, y + 20);
    return doc;
  }
  doc.text(`Data from ${prettyDate(series.start)} to ${prettyDate(series.end)}`, M, y);
  y += 22;

  const days = dailyTotals(data.logs, series.start, series.end);
  const avg = averages(days);
  doc.setTextColor(0);
  doc.setFontSize(11);
  const stats = [
    ['Days logged', String(avg.loggedDays)],
    ['Avg calories', `${fmt(avg.n.calories)} kcal`],
    ['Avg protein', `${fmt(avg.n.protein)} g`],
    ['Avg carbs', `${fmt(avg.n.carbs)} g`],
    ['Avg fat', `${fmt(avg.n.fat)} g`],
    ['Calorie goal', `${data.goals.calories} kcal`],
  ];
  const colW = (W - 2 * M) / 3;
  stats.forEach(([k, v], i) => {
    const x = M + (i % 3) * colW;
    const yy = y + Math.floor(i / 3) * 34;
    doc.setFontSize(9);
    doc.setTextColor(100);
    doc.text(k.toUpperCase(), x, yy);
    doc.setFontSize(14);
    doc.setTextColor(0);
    doc.text(v, x, yy + 16);
  });
  y += 76;

  const suffix = series.weekly ? ' (weekly averages)' : ' (daily)';
  const charts: [string, Parameters<typeof renderToImage>[0]][] = [
    ['Calories — column chart' + suffix, caloriesChart(PRINT_THEME, series.labels, series.calories, data.goals.calories)],
    ['Calories — trend line' + suffix, caloriesLine(PRINT_THEME, series.labels, series.calories, data.goals.calories)],
    ['Protein, carbs & fat — column chart' + suffix, macroColumns(PRINT_THEME, series.labels, series.protein, series.carbs, series.fat)],
    ['Protein, carbs & fat — trend line' + suffix, macroLines(PRINT_THEME, series.labels, series.protein, series.carbs, series.fat)],
  ];
  if (data.weights.length) {
    const wd = [...data.weights].sort((a, b) => a.date.localeCompare(b.date));
    charts.push([
      'Weight',
      weightLine(
        PRINT_THEME,
        wd.map((w) => shortDate(w.date)),
        weightSeries(wd, wd.map((w) => w.date)).map((v) => (v === null ? null : showWeight(v, data.profile.units))),
        showWeight(data.profile.goalWeightLbs, data.profile.units),
        weightUnit(data.profile.units),
      ),
    ]);
  }

  const imgW = W - 2 * M;
  const imgH = imgW * (480 / 1100);
  for (const [title, cfg] of charts) {
    if (y + imgH + 30 > H - M) {
      doc.addPage();
      y = M;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(title, M, y + 10);
    y += 18;
    const img = await renderToImage(cfg);
    doc.addImage(img, 'JPEG', M, y, imgW, imgH);
    y += imgH + 18;
  }

  // Daily totals table
  doc.addPage();
  y = M;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('Daily totals', M, y + 10);
  y += 28;
  const cols = ['Date', 'Calories', 'Protein (g)', 'Carbs (g)', 'Fat (g)', 'Fiber (g)', 'Sodium (mg)', 'vs goal'];
  const cw = (W - 2 * M) / cols.length;
  const header = () => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    cols.forEach((c, i) => doc.text(c, M + i * cw, y));
    y += 6;
    doc.setDrawColor(180);
    doc.line(M, y, W - M, y);
    y += 12;
    doc.setFont('helvetica', 'normal');
  };
  header();
  for (const d of days.filter((x) => x.logged).reverse()) {
    if (y > H - M) {
      doc.addPage();
      y = M;
      header();
    }
    const diff = Math.round((d.n.calories ?? 0) - data.goals.calories);
    const cells = [
      shortDate(d.date) + ' ' + d.date.slice(0, 4),
      fmt(d.n.calories),
      fmt(d.n.protein),
      fmt(d.n.carbs),
      fmt(d.n.fat),
      fmt(d.n.fiber),
      fmt(d.n.sodium),
      (diff > 0 ? '+' : '') + diff,
    ];
    cells.forEach((c, i) => doc.text(c, M + i * cw, y));
    y += 14;
  }

  // Full food log
  doc.addPage();
  y = M;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('Every logged food', M, y + 10);
  y += 28;
  doc.setFontSize(9);
  const logs = [...data.logs].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  let lastDate = '';
  for (const l of logs) {
    if (y > H - M) {
      doc.addPage();
      y = M;
    }
    if (l.date !== lastDate) {
      doc.setFont('helvetica', 'bold');
      doc.text(prettyDate(l.date, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }), M, y);
      y += 13;
      lastDate = l.date;
      doc.setFont('helvetica', 'normal');
    }
    const name = `${l.meal[0].toUpperCase()}${l.meal.slice(1)} · ${l.name}${l.brand ? ` (${l.brand})` : ''} — ${l.quantity} × ${l.servingLabel}`;
    const clipped = doc.splitTextToSize(name, W - 2 * M - 180)[0] as string;
    doc.text(clipped, M + 8, y);
    doc.text(
      `${fmt(l.nutrients.calories)} kcal  P ${fmt(l.nutrients.protein)}  C ${fmt(l.nutrients.carbs)}  F ${fmt(l.nutrients.fat)}`,
      W - M,
      y,
      { align: 'right' },
    );
    y += 12;
  }
  return doc;
}

export async function saveOrShare(filename: string, base64: string, mime: string, title: string) {
  if (Capacitor.isNativePlatform()) {
    const res = await Filesystem.writeFile({ path: filename, data: base64, directory: Directory.Cache });
    await Share.share({ title, url: res.uri, dialogTitle: title });
    return;
  }
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const blob = new Blob([bytes], { type: mime });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

export function textToBase64(text: string): string {
  return btoa(unescape(encodeURIComponent(text)));
}

export async function exportPdf(data: AppData) {
  const doc = await buildPdf(data);
  const b64 = doc.output('datauristring').split(',')[1];
  await saveOrShare(`calorie-report-${todayKey()}.pdf`, b64, 'application/pdf', 'Calorie report');
}
