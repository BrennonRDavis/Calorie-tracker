// "Ask AI": hand a plain-English food description to Claude or Gemini, then paste
// the answer back. The app never sends anything itself — you choose the AI app,
// and you see exactly what's shared.
import { Capacitor } from '@capacitor/core';
import { AppLauncher } from '@capacitor/app-launcher';
import { Clipboard } from '@capacitor/clipboard';
import { Share } from '@capacitor/share';
import { uid } from './date';
import type { FoodItem, NutrientKey, Nutrients } from './types';

export type AiTarget = 'claude' | 'gemini';

export function buildPrompt(description: string): string {
  return [
    `I'm logging food in my calorie tracker. Look up the nutrition for: "${description.trim()}".`,
    'Use the restaurant or brand\'s published nutrition info if it exists; otherwise give your best estimate.',
    'Give totals for the whole amount I described (e.g. all 4 tacos, not one).',
    'Reply with ONLY this JSON, no other text:',
    '{"name": "short name", "amount": "what the totals cover, e.g. 4 tacos", "calories": 0, "protein_g": 0, "carbs_g": 0, "fat_g": 0, "fiber_g": 0, "sugar_g": 0, "sat_fat_g": 0, "sodium_mg": 0, "cholesterol_mg": 0, "source": "where the numbers came from"}',
  ].join('\n');
}

const URLS: Record<AiTarget, (q: string) => string> = {
  claude: (q) => `https://claude.ai/new?q=${encodeURIComponent(q)}`,
  gemini: (q) => `https://gemini.google.com/app?q=${encodeURIComponent(q)}`,
};

export async function copyText(text: string): Promise<boolean> {
  try {
    if (Capacitor.isNativePlatform()) await Clipboard.write({ string: text });
    else await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** Copies the prompt (so it can be pasted if prefill doesn't work) and opens the AI. */
export async function openInAi(target: AiTarget, description: string) {
  const prompt = buildPrompt(description);
  await copyText(prompt);
  const url = URLS[target](prompt);
  if (Capacitor.isNativePlatform()) {
    // Android routes the link to the Claude / Gemini app if installed, else the browser.
    await AppLauncher.openUrl({ url });
  } else {
    window.open(url, '_blank', 'noopener');
  }
}

/** Opens Android's share menu so any AI app can receive the prompt. */
export async function shareToAi(description: string) {
  const prompt = buildPrompt(description);
  await copyText(prompt);
  if (Capacitor.isNativePlatform()) await Share.share({ text: prompt, dialogTitle: 'Ask an AI app' });
}

const KEY_MAP: Record<string, NutrientKey> = {
  calories: 'calories',
  kcal: 'calories',
  energy: 'calories',
  protein: 'protein',
  protein_g: 'protein',
  carbs: 'carbs',
  carbs_g: 'carbs',
  carbohydrates: 'carbs',
  carbohydrates_g: 'carbs',
  fat: 'fat',
  fat_g: 'fat',
  total_fat_g: 'fat',
  fiber: 'fiber',
  fiber_g: 'fiber',
  sugar: 'sugar',
  sugar_g: 'sugar',
  sugars_g: 'sugar',
  sat_fat_g: 'satFat',
  saturated_fat_g: 'satFat',
  trans_fat_g: 'transFat',
  sodium: 'sodium',
  sodium_mg: 'sodium',
  cholesterol: 'cholesterol',
  cholesterol_mg: 'cholesterol',
  potassium_mg: 'potassium',
};

export interface AiResult {
  food: FoodItem;
  source?: string;
}

/** Pulls the JSON out of whatever the AI replied (code fences, extra words, etc). */
export function parseAiReply(reply: string, fallbackName: string): AiResult {
  const start = reply.indexOf('{');
  const end = reply.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error("Couldn't find the nutrition numbers. Copy the AI's whole reply and paste it here.");
  let obj: Record<string, unknown>;
  try {
    obj = JSON.parse(
      reply
        .slice(start, end + 1)
        .replace(/[“”]/g, '"')
        .replace(/,\s*}/g, '}'),
    );
  } catch {
    throw new Error("The reply wasn't in the expected format. Ask the AI to \"reply with only the JSON\" and paste again.");
  }
  const n: Nutrients = {};
  for (const [k, v] of Object.entries(obj)) {
    const key = KEY_MAP[k.toLowerCase().replace(/[\s-]/g, '_')];
    const num = typeof v === 'number' ? v : typeof v === 'string' ? parseFloat(v) : NaN;
    if (key && Number.isFinite(num) && num >= 0 && n[key] === undefined) n[key] = num;
  }
  if (n.calories === undefined) throw new Error('The reply had no calories in it.');
  const name = typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : fallbackName.trim();
  const amount = typeof obj.amount === 'string' && obj.amount.trim() ? obj.amount.trim() : fallbackName.trim();
  return {
    food: {
      id: `ai-${uid()}`,
      name,
      source: 'ai',
      baseLabel: amount,
      nutrients: n,
      servings: [{ label: amount, factor: 1 }],
    },
    source: typeof obj.source === 'string' ? obj.source : undefined,
  };
}
