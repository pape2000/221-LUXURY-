// 221 LUXURY — compteur de visites affiché sur le site public (Paramètres › Compteur de visites).
// Deux modes bien distincts :
//  - « real » : chiffre calculé à partir des visites réellement enregistrées (mgr_visits_daily, une ligne par jour) ;
//  - « indicative » : valeur qui varie entre un minimum et un maximum choisis. Elle est TOUJOURS accompagnée de la
//    mention « Indicatif » sur le site (non modifiable) : elle n'est jamais présentée comme une mesure réelle.
import { HttpError } from './http.js';

export const COUNTER_DEFAULTS = {
  enabled: false, mode: 'real', metric: 'visitors', period: 'today',
  label: 'Aujourd’hui', text: 'visiteurs sur la boutique',
  min: 10, max: 12, frequency: 20
};
const MODES = ['real', 'indicative'], METRICS = ['visitors', 'visits'], PERIODS = ['today', '7d', '30d', 'total'];
const text = (v, max) => String(v ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, max);
const int = (v, lo, hi, name) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < lo || n > hi) throw new HttpError(400, 'VALIDATION', `${name} : nombre entier entre ${lo} et ${hi} attendu.`);
  return n;
};

export function normalizeCounter(input, current = {}) {
  const v = { ...COUNTER_DEFAULTS, ...current, ...(input || {}) };
  const out = {
    enabled: v.enabled === true || v.enabled === 'true' || v.enabled === 'on',
    mode: MODES.includes(v.mode) ? v.mode : 'real',
    metric: METRICS.includes(v.metric) ? v.metric : 'visitors',
    period: PERIODS.includes(v.period) ? v.period : 'today',
    label: text(v.label, 40),
    text: text(v.text, 80),
    min: int(v.min, 0, 10_000_000, 'Valeur minimale'),
    max: int(v.max, 0, 10_000_000, 'Valeur maximale'),
    frequency: int(v.frequency, 3, 3600, 'Fréquence de variation (secondes)')
  };
  if (out.min > out.max) throw new HttpError(400, 'VALIDATION', 'La valeur minimale doit être inférieure ou égale à la valeur maximale.');
  if (!out.text) throw new HttpError(400, 'VALIDATION', 'Le texte accompagnant le chiffre est obligatoire.');
  return out;
}

const dayStr = d => d.toISOString().slice(0, 10);
export async function realCounts(rest, storeId, now = new Date()) {
  const today = dayStr(now);
  const from30 = dayStr(new Date(now.getTime() - 29 * 864e5)), from7 = dayStr(new Date(now.getTime() - 6 * 864e5));
  const rows = await rest(`mgr_visits_daily?select=day,visits,unique_visitors&store_id=eq.${storeId}&order=day.desc&limit=20000`);
  const sum = (f, k) => rows.filter(f).reduce((n, r) => n + (Number(r[k]) || 0), 0);
  const out = {};
  for (const [p, f] of [['today', r => r.day === today], ['7d', r => r.day >= from7], ['30d', r => r.day >= from30], ['total', () => true]]) {
    out[p] = { visits: sum(f, 'visits'), visitors: sum(f, 'unique_visitors') };
  }
  return out;
}

// Ce que reçoit le site public : rien si désactivé ; en mode réel, le chiffre mesuré ; en mode indicatif, les bornes.
export async function publicCounter(rest, storeId, stored) {
  if (!stored || stored.enabled !== true) return null;
  let c; try { c = normalizeCounter(stored); } catch { return null; }
  const base = { mode: c.mode, label: c.label, text: c.text };
  if (c.mode === 'indicative') return { ...base, min: c.min, max: c.max, frequency: c.frequency };
  const counts = await realCounts(rest, storeId);
  return { ...base, value: counts[c.period][c.metric], period: c.period, metric: c.metric };
}
