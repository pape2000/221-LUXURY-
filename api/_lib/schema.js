// 221 LUXURY — validation des données envoyées par le gestionnaire (liste blanche stricte).
import { HttpError } from './http.js';

const HEX = /^#[0-9a-fA-F]{6}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function bad(field, msg) { throw new HttpError(400, 'VALIDATION', `${field} : ${msg}`, { field }); }

export function coerce(field, type, value, opts = {}) {
  if (value === undefined) return undefined;
  if (value === null || value === '') {
    if (opts.required) bad(field, 'obligatoire');
    return type === 'bool' ? false : (type.endsWith('[]') ? [] : (type === 'json' ? {} : null));
  }
  switch (type) {
    case 'text': {
      const s = String(value).trim();
      if (opts.max && s.length > opts.max) bad(field, `${opts.max} caractères maximum`);
      if (opts.pattern && !opts.pattern.test(s)) bad(field, 'format invalide');
      return s;
    }
    case 'longtext': {
      const s = String(value);
      if (s.length > (opts.max || 100_000)) bad(field, 'texte trop long');
      return s;
    }
    case 'int': {
      const n = Number(value);
      if (!Number.isInteger(n)) bad(field, 'nombre entier attendu');
      if (opts.min != null && n < opts.min) bad(field, `minimum ${opts.min}`);
      if (opts.max != null && n > opts.max) bad(field, `maximum ${opts.max}`);
      return n;
    }
    case 'num': {
      const n = Number(value);
      if (!Number.isFinite(n)) bad(field, 'nombre attendu');
      if (opts.min != null && n < opts.min) bad(field, `minimum ${opts.min}`);
      if (opts.max != null && n > opts.max) bad(field, `maximum ${opts.max}`);
      return Math.round(n * 100) / 100;
    }
    case 'bool': return value === true || value === 'true' || value === 1;
    case 'hex': { const s = String(value).trim(); if (!HEX.test(s)) bad(field, 'couleur #RRGGBB attendue'); return s.toLowerCase(); }
    case 'uuid': { const s = String(value); if (!UUID.test(s)) bad(field, 'identifiant invalide'); return s; }
    case 'uuid[]': {
      if (!Array.isArray(value)) bad(field, 'liste attendue');
      return value.map(v => { if (!UUID.test(String(v))) bad(field, 'identifiant invalide'); return String(v); });
    }
    case 'text[]': {
      if (!Array.isArray(value)) bad(field, 'liste attendue');
      return value.map(v => String(v).trim()).filter(Boolean).slice(0, 200);
    }
    case 'ts': { const d = new Date(value); if (Number.isNaN(d.getTime())) bad(field, 'date invalide'); return d.toISOString(); }
    case 'json': {
      if (typeof value !== 'object') bad(field, 'objet attendu');
      if (JSON.stringify(value).length > 200_000) bad(field, 'contenu trop volumineux');
      return value;
    }
    case 'enum': { const s = String(value); if (!opts.values.includes(s)) bad(field, 'valeur non autorisée'); return s; }
    default: bad(field, 'type inconnu');
  }
}

export function pick(body, spec, { partial = false } = {}) {
  const out = {};
  for (const [field, def] of Object.entries(spec)) {
    const [type, opts = {}] = Array.isArray(def) ? def : [def];
    if (!(field in (body || {}))) {
      if (!partial && opts.required) bad(field, 'obligatoire');
      continue;
    }
    const v = coerce(field, type, body[field], opts);
    if (v !== undefined) out[field] = v;
  }
  return out;
}

export const slugify = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);

// Supprime tout ce qui peut exécuter du code dans un bloc HTML personnalisé.
// Le rendu public se fait EN PLUS dans une iframe sandbox sans scripts (double protection).
export function sanitizeCustomHtml(html) {
  const BAD = 'script|iframe|object|embed|link|meta|base|form|frame|frameset|applet|noscript|template';
  let out = String(html || '');
  let prev;
  do {
    prev = out;
    out = out
      .replace(new RegExp(`<\\s*(${BAD})\\b[^>]*>[\\s\\S]*?<\\s*\\/\\s*\\1\\s*>`, 'gi'), '')   // élément complet
      .replace(new RegExp(`<\\s*\\/?\\s*(${BAD})\\b[^>]*>`, 'gi'), '')                         // balises orphelines
      .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/(href|src|xlink:href|action|formaction|srcdoc)\s*=\s*("|')\s*(javascript|vbscript|data:text\/html)[^"']*\2/gi, '$1="#"')
      .replace(/\ssrcdoc\s*=\s*("[^"]*"|'[^']*')/gi, '');
  } while (out !== prev);
  return out;
}
export function sanitizeCustomCss(css) {
  return String(css || '')
    .replace(/<\/?style[^>]*>/gi, '')
    .replace(/@import[^;]*;?/gi, '')
    .replace(/expression\s*\(/gi, '(')
    .replace(/url\(\s*(['"]?)\s*javascript:[^)]*\)/gi, 'none');
}

// ---------- Définitions des ressources du gestionnaire (tables mgr_*) ----------
export const RESOURCES = {
  categories: {
    table: 'mgr_categories', label: 'catégorie', order: 'sort_order.asc,name.asc',
    fields: {
      slug: ['text', { max: 80, pattern: /^[a-z0-9-]+$/ }], name: ['text', { required: true, max: 120 }],
      description: ['longtext', { max: 4000 }], image_url: ['text', { max: 1000 }],
      sort_order: ['int', { min: 0, max: 100000 }], is_active: 'bool'
    }
  },
  labels: {
    table: 'mgr_labels', label: 'étiquette', order: 'sort_order.asc,name.asc',
    fields: {
      name: ['text', { required: true, max: 60 }], text: ['text', { required: true, max: 40 }],
      bg_color: 'hex', fg_color: 'hex', style: ['enum', { values: ['solid', 'outline', 'gold', 'minimal'] }],
      sort_order: ['int', { min: 0, max: 100000 }], is_active: 'bool'
    }
  },
  'variant-types': {
    table: 'mgr_variant_types', label: 'type de variante', order: 'sort_order.asc,name.asc',
    fields: {
      name: ['text', { required: true, max: 60 }],
      kind: ['enum', { values: ['color', 'size', 'dimension', 'material', 'model', 'custom'] }],
      sort_order: ['int', { min: 0, max: 100000 }], is_active: 'bool'
    }
  },
  'variant-values': {
    table: 'mgr_variant_values', label: 'variante', order: 'sort_order.asc,value.asc',
    fields: {
      type_id: ['uuid', { required: true }], value: ['text', { required: true, max: 80 }], hex: 'hex',
      price_delta: ['num', { min: -10_000_000, max: 10_000_000 }], stock: ['int', { min: 0, max: 1_000_000 }],
      sku: ['text', { max: 64 }], image_url: ['text', { max: 1000 }],
      sort_order: ['int', { min: 0, max: 100000 }], is_active: 'bool'
    }
  },
  promos: {
    table: 'mgr_promo_codes', label: 'code promo', order: 'created_at.desc',
    fields: {
      code: ['text', { required: true, max: 32, pattern: /^[A-Z0-9_-]{3,32}$/ }], description: ['text', { max: 300 }],
      discount_type: ['enum', { values: ['percent', 'fixed'], required: true }],
      discount_value: ['num', { min: 0.01, max: 100_000_000, required: true }],
      starts_at: 'ts', expires_at: 'ts',
      max_uses: ['int', { min: 1, max: 10_000_000 }], max_uses_per_customer: ['int', { min: 1, max: 10_000 }],
      min_order_amount: ['num', { min: 0, max: 100_000_000 }],
      product_ids: 'uuid[]', category_slugs: 'text[]', is_active: 'bool',
      beneficiary_name: ['text', { max: 120 }], beneficiary_contact: ['text', { max: 160 }],
      commission_type: ['enum', { values: ['percent', 'fixed'] }], commission_value: ['num', { min: 0, max: 100_000_000 }]
    }
  },
  sections: {
    table: 'mgr_sections', label: 'section', order: 'placement.asc,position.asc',
    fields: {
      template: ['text', { required: true, max: 40, pattern: /^[a-z0-9-]+$/ }], title: ['text', { required: true, max: 160 }],
      settings: 'json', custom_html: ['longtext', { max: 60_000 }], custom_css: ['longtext', { max: 30_000 }],
      position: ['int', { min: 0, max: 10000 }],
      placement: ['enum', { values: ['home_top', 'home_after_hero', 'home_bottom', 'shop_top'] }], is_active: 'bool'
    }
  }
};

export const THEME_KEYS = {
  public: ['primary', 'secondary', 'button_bg', 'button_text', 'text', 'text_muted', 'background', 'background_alt', 'card', 'border', 'highlight'],
  manager: ['primary', 'secondary', 'background', 'surface', 'nav', 'nav_text', 'button_bg', 'button_text', 'card', 'active', 'text', 'text_muted']
};

export const SETTINGS_SPEC = {
  store: { name: ['text', { max: 120 }], phone: ['text', { max: 40 }], whatsapp: ['text', { max: 40 }], email: ['text', { max: 160 }], address: ['text', { max: 300 }], legal: ['text', { max: 300 }] },
  shipping: { dakar_label: ['text', { max: 80 }], dakar_price: ['num', { min: 0, max: 1_000_000 }], banlieue_label: ['text', { max: 80 }], banlieue_price: ['num', { min: 0, max: 1_000_000 }], pickup_label: ['text', { max: 80 }], pickup_price: ['num', { min: 0, max: 1_000_000 }] },
  orders: { abandoned_after_minutes: ['int', { min: 15, max: 10080 }] },
  stock: { low_stock_threshold: ['int', { min: 0, max: 100000 }] },
  seo: { site_title: ['text', { max: 70 }], meta_description: ['text', { max: 170 }] },
  general: { items_per_page: ['int', { min: 10, max: 200 }] },
  security: { session_ttl_hours: ['int', { min: 1, max: 168 }] }
};
