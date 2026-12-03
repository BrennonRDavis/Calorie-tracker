import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Clipboard } from '@capacitor/clipboard';
import { openInAi, parseAiReply, shareToAi, type AiResult } from '../lib/ask';
import { uid } from '../lib/date';
import { fmt, fmtAuto } from '../lib/nutrition';
import { setState } from '../lib/store';
import type { FoodItem } from '../lib/types';
import { Banner } from './ui';

const DRAFT_KEY = 'calorie-tracker:ask-draft';

function loadDraft(): { q: string; reply: string } {
  try {
    return { q: '', reply: '', ...JSON.parse(localStorage.getItem(DRAFT_KEY) ?? '{}') };
  } catch {
    return { q: '', reply: '' };
  }
}

/** Describe food in plain words, let Claude or Gemini look it up, paste the answer back. */
export function AskPane({ onPick }: { onPick: (f: FoodItem) => void }) {
  const [q, setQ] = useState(() => loadDraft().q);
  const [reply, setReply] = useState(() => loadDraft().reply);
  const [result, setResult] = useState<AiResult | null>(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [saveMine, setSaveMine] = useState(false);

  // Keep the draft in case Android closes the app while you're in Claude/Gemini.
  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ q, reply }));
    } catch {
      // ignore
    }
  }, [q, reply]);

  const ask = async (target: 'claude' | 'gemini' | 'share') => {
    if (!q.trim()) return;
    setError('');
    try {
      if (target === 'share') await shareToAi(q);
      else await openInAi(target, q);
      setNote('Question copied too — if it isn\'t filled in, just paste it. Then copy the reply and come back here.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not open the app');
    }
  };

  const parse = (text: string) => {
    setError('');
    setResult(null);
    try {
      setResult(parseAiReply(text, q || 'Food'));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not read that reply');
    }
  };

  const pasteFromClipboard = async () => {
    try {
      const text = Capacitor.isNativePlatform() ? (await Clipboard.read()).value : await navigator.clipboard.readText();
      setReply(text);
      parse(text);
    } catch {
      setError('Could not read the clipboard. Long-press the box below and choose Paste.');
    }
  };

  const useIt = () => {
    if (!result) return;
    let food = result.food;
    if (saveMine) {
      food = { ...food, id: `custom-${uid()}`, source: 'custom', notes: result.source ? `From AI: ${result.source}` : 'From AI' };
      const saved = food;
      setState((s) => ({ ...s, customFoods: [saved, ...s.customFoods] }));
    }
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch {
      // ignore
    }
    onPick(food);
  };

  const n = result?.food.nutrients;

  return (
    <div className="pane">
      <p className="muted small">
        Describe what you ate in your own words. Claude or Gemini looks it up and sends back the numbers.
      </p>
      <textarea
        rows={2}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="e.g. 4 chicken tacos from Del Taco"
        enterKeyHint="done"
      />
      <div className="ask-buttons">
        <button className="btn primary" disabled={!q.trim()} onClick={() => void ask('claude')}>
          Ask Claude
        </button>
        <button className="btn primary" disabled={!q.trim()} onClick={() => void ask('gemini')}>
          Ask Gemini
        </button>
        {Capacitor.isNativePlatform() && (
          <button className="btn" disabled={!q.trim()} onClick={() => void ask('share')}>
            Other app…
          </button>
        )}
      </div>
      {note && <p className="muted small">{note}</p>}

      <h4>Paste the AI's reply</h4>
      <button className="btn block" onClick={() => void pasteFromClipboard()}>
        📋 Paste reply from clipboard
      </button>
      <textarea
        rows={3}
        value={reply}
        onChange={(e) => setReply(e.target.value)}
        onBlur={() => reply.trim() && !result && parse(reply)}
        placeholder="…or paste it here"
      />
      {reply.trim() && !result && (
        <button className="btn" onClick={() => parse(reply)}>
          Read reply
        </button>
      )}
      {error && <Banner kind="warn">{error}</Banner>}

      {result && n && (
        <div className="card">
          <div className="food-title">{result.food.name}</div>
          <div className="food-sub">{result.food.baseLabel}</div>
          <div className="ai-totals">
            <strong>{fmt(n.calories)} kcal</strong>
            <span>
              P {fmtAuto(n.protein)} g · C {fmtAuto(n.carbs)} g · F {fmtAuto(n.fat)} g
            </span>
          </div>
          {result.source && <p className="muted small">Source: {result.source}</p>}
          <label className="check small">
            <input type="checkbox" checked={saveMine} onChange={(e) => setSaveMine(e.target.checked)} /> Also save to My
            foods for next time
          </label>
          <button className="btn primary block" onClick={useIt}>
            Review &amp; log ›
          </button>
        </div>
      )}
    </div>
  );
}
