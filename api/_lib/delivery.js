// 221 LUXURY — modes de livraison (rubrique « Livraison » du gestionnaire).
// Stockés dans mgr_settings (clé « shipping.modes »). Tant que rien n'est enregistré, on reprend
// exactement les modes actuels du site public (et un éventuel réglage « shipping » plus ancien).
import { HttpError } from './http.js';
import { slugify } from './schema.js';

export const SITE_DEFAULT_MODES = [
  { key: 'dakar', label: 'Livraison à Dakar', description: 'Plateau, Médina, Mermoz et quartiers du centre de Dakar.', price: 2000, zones: ['Dakar'], active: true },
  { key: 'banlieue', label: 'Livraison hors Dakar', description: 'Keur Massar, Malika et quartiers périphériques.', price: 3000, zones: ['Keur Massar', 'Malika'], active: true },
  { key: 'pickup', label: 'Retrait en boutique', description: 'Dakar, Cité Mixta.', price: 0, zones: ['Dakar'], active: true }
];

// legacy = ancien réglage { dakar_label, dakar_price, ... } s'il existe.
export function resolveModes(stored, legacy) {
  if (stored && Array.isArray(stored.modes) && stored.modes.length) {
    return stored.modes.map((m, i) => ({ ...m, sort: i }));
  }
  return SITE_DEFAULT_MODES.map((m, i) => ({
    ...m,
    label: legacy?.[`${m.key}_label`] || m.label,
    price: legacy?.[`${m.key}_price`] != null ? Number(legacy[`${m.key}_price`]) : m.price,
    sort: i
  }));
}

export function activeModeMap(modes) {
  const out = {};
  for (const m of modes) if (m.active) out[m.key] = { label: m.label, price: Number(m.price) || 0, description: m.description || '' };
  return out;
}

const bad = msg => { throw new HttpError(400, 'VALIDATION', msg); };

export function validateModes(list) {
  if (!Array.isArray(list)) bad('Liste de modes de livraison attendue.');
  if (list.length > 30) bad('30 modes de livraison maximum.');
  const keys = new Set();
  const out = list.map((m, i) => {
    const label = String(m?.label || '').trim();
    if (label.length < 2 || label.length > 80) bad(`Mode ${i + 1} : nom affiché obligatoire (80 caractères maximum).`);
    const price = Number(m.price);
    if (!Number.isFinite(price) || price < 0 || price > 10_000_000) bad(`« ${label} » : tarif invalide.`);
    let key = String(m.key || '').trim() || slugify(label);
    if (!/^[a-z0-9-]{2,40}$/.test(key)) key = slugify(label).slice(0, 40) || `mode-${i + 1}`;
    if (keys.has(key)) bad(`« ${label} » : un autre mode utilise déjà l'identifiant « ${key} ».`);
    keys.add(key);
    const zones = (Array.isArray(m.zones) ? m.zones : String(m.zones || '').split(','))
      .map(z => String(z).trim()).filter(Boolean).slice(0, 50).map(z => z.slice(0, 60));
    return { key, label, description: String(m.description || '').trim().slice(0, 300), price: Math.round(price), zones, active: m.active !== false };
  });
  if (out.length && !out.some(m => m.active)) bad('Au moins un mode de livraison doit rester actif.');
  return out;
}
