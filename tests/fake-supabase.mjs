// Faux Supabase EN MÉMOIRE pour les tests (sous-ensemble de PostgREST + GoTrue + Storage).
// Aucune connexion réseau, aucune donnée réelle.
import crypto from 'node:crypto';

const UNIQUE = {
  mgr_orders: [['store_id', 'idempotency_key'], ['store_id', 'order_number']],
  mgr_commissions: [['order_id']], mgr_promo_redemptions: [['order_id']],
  mgr_settings: [['store_id', 'key']], mgr_theme: [['store_id', 'scope']], mgr_visits_daily: [['store_id', 'day']],
  mgr_abandoned_carts: [['store_id', 'cart_key']], mgr_promo_codes: [['store_id', 'code']], mgr_labels: [['store_id', 'name']],
  mgr_categories: [['store_id', 'slug']], mgr_admin_sessions: [['token_hash']]
};
const MISSING_WHEN_NO_MIGRATION = t => t.startsWith('mgr_');

export function createFakeSupabase({ migrated = true, ownerId = '11111111-1111-1111-1111-111111111111' } = {}) {
  const db = {
    stores: [{ id: 'd818f4a0-6d7c-4873-9032-6c2d68aa3386', owner_id: ownerId, slug: '221-luxury', name: '221 LUXURY', is_active: true }],
    products: [], product_variants: [], product_colors: [], product_images: []
  };
  const calls = [];
  const objects = new Map();
  const table = n => (db[n] ||= []);

  function parseVal(v) {
    if (v === 'null') return null; if (v === 'true') return true; if (v === 'false') return false;
    return decodeURIComponent(v);
  }
  function match(row, key, op) {
    const i = op.indexOf('.'); const kind = op.slice(0, i); const raw = op.slice(i + 1);
    const val = row[key];
    switch (kind) {
      case 'eq': { const v = parseVal(raw); return String(val) === String(v); }
      case 'neq': return String(val) !== String(parseVal(raw));
      case 'gte': return String(val) >= decodeURIComponent(raw);
      case 'lte': return String(val) <= decodeURIComponent(raw);
      case 'lt': return String(val) < decodeURIComponent(raw);
      case 'gt': return String(val) > decodeURIComponent(raw);
      case 'is': return raw === 'null' ? val == null : val === parseVal(raw);
      case 'like': { const re = new RegExp('^' + decodeURIComponent(raw).replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$'); return re.test(String(val ?? '')); }
      case 'in': { const list = decodeURIComponent(raw).replace(/^\(|\)$/g, '').split(',').map(s => s.replace(/^"|"$/g, '')); return list.includes(String(val)); }
      default: return true;
    }
  }
  function query(name, params) {
    let rows = table(name).slice();
    for (const [k, v] of params) {
      if (['select', 'order', 'limit', 'on_conflict', 'or'].includes(k)) continue;
      rows = rows.filter(r => match(r, k, v));
    }
    const order = params.find(([k]) => k === 'order');
    if (order) {
      const [col, dir] = order[1].split(',')[0].split('.');
      rows.sort((a, b) => (a[col] > b[col] ? 1 : a[col] < b[col] ? -1 : 0) * (dir === 'desc' ? -1 : 1));
    }
    return rows;
  }
  function embed(name, rows, select) {
    if (!select) return rows;
    const children = [...select.matchAll(/(\w+)\(/g)].map(m => m[1]);
    return rows.map(r => {
      const out = { ...r };
      for (const c of children) {
        if (['product_variants', 'product_images', 'product_colors'].includes(c)) out[c] = table(c).filter(x => x.product_id === r.id);
        else if (c === 'mgr_order_items' || c === 'mgr_order_events') out[c] = table(c).filter(x => x.order_id === r.id);
        else if (c === 'products') out[c] = table('products').find(p => p.id === r.product_id) || null;
        else if (c === 'mgr_orders') out[c] = table('mgr_orders').find(o => o.id === r.order_id) || null;
        else if (c === 'mgr_promo_codes') out[c] = table('mgr_promo_codes').find(o => o.id === r.promo_id) || null;
      }
      return out;
    });
  }
  function err(status, code, message) { return new Response(JSON.stringify({ code, message }), { status, headers: { 'content-type': 'application/json' } }); }
  function json(body, status = 200, headers = {}) { return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } }); }

  async function fetchImpl(url, init = {}) {
    const u = new URL(url);
    const method = init.method || 'GET';
    calls.push({ method, path: u.pathname + u.search });
    if (u.hostname === '221-luxury-beige.vercel.app') return new Response('<html></html>', { status: 200 });
    if (u.pathname === '/auth/v1/token') {
      return json({ access_token: 'tok-' + crypto.randomUUID(), refresh_token: 'r', expires_in: 3600, user: { id: ownerId } });
    }
    if (u.pathname.startsWith('/storage/v1/object/') && method === 'POST') {
      // Même règle que Supabase (politique product-images-upload) : 1er dossier = identifiant du compte.
      const path = decodeURIComponent(u.pathname.replace(/^\/storage\/v1\/object\/product-images\//, ''));
      if (path.split('/')[0] !== ownerId) return new Response(JSON.stringify({ statusCode: '403', error: 'Unauthorized', message: 'new row violates row-level security policy' }), { status: 400, headers: { 'content-type': 'application/json' } });
      objects.set(path, { type: init.headers?.['Content-Type'] || 'application/octet-stream', body: Buffer.from(init.body) });
      return json({ Key: 'product-images/' + path });
    }
    const name = u.pathname.replace('/rest/v1/', '');
    if (!migrated && MISSING_WHEN_NO_MIGRATION(name)) return err(404, 'PGRST205', `Could not find the table 'public.${name}'`);
    const params = [...u.searchParams.entries()].map(([k, v]) => [k, encodeURIComponent(v)]);
    const prefer = (init.headers?.Prefer || '');
    const body = init.body ? JSON.parse(init.body) : undefined;
    if (method === 'GET') {
      let rows = embed(name, query(name, params), u.searchParams.get('select'));
      const total = rows.length;
      const limit = Number(u.searchParams.get('limit')) || null;
      if (limit) rows = rows.slice(0, limit);
      return json(rows, 200, { 'content-range': `0-${Math.max(0, rows.length - 1)}/${total}` });
    }
    if (method === 'POST') {
      const list = Array.isArray(body) ? body : [body];
      const out = [];
      const merge = prefer.includes('merge-duplicates');
      const conflictCols = (u.searchParams.get('on_conflict') || '').split(',').filter(Boolean);
      for (const item of list) {
        const row = { id: item.id || crypto.randomUUID(), created_at: new Date().toISOString(), updated_at: new Date().toISOString(), ...item };
        if (name === 'mgr_admin_sessions') row.last_seen_at ||= new Date().toISOString();
        if (name === 'mgr_orders') { row.status ||= 'pending'; row.payment_status ||= 'unpaid'; row.email_status ||= 'queued'; row.payment_method ||= 'Paiement à la livraison'; }
        if (name === 'mgr_commissions') row.status ||= 'pending';
        if (['mgr_labels', 'mgr_categories', 'mgr_variant_types', 'mgr_variant_values', 'mgr_promo_codes'].includes(name)) row.is_active ??= true;
        if (name === 'mgr_labels') { row.bg_color ??= '#17140f'; row.fg_color ??= '#f4efe4'; row.style ??= 'solid'; row.sort_order ??= 0; }
        if (name === 'mgr_sections') { row.version ??= 1; row.is_published ??= false; row.position ??= 0; }
        if (merge && conflictCols.length) {
          const existing = table(name).find(r => conflictCols.every(c => String(r[c]) === String(row[c])));
          if (existing) { Object.assign(existing, item); out.push(existing); continue; }
        }
        for (const cols of UNIQUE[name] || []) {
          if (table(name).some(r => cols.every(c => r[c] != null && String(r[c]) === String(row[c])))) return err(409, '23505', 'duplicate key');
        }
        table(name).push(row); out.push(row);
      }
      return json(prefer.includes('return=representation') ? out : null, 201);
    }
    if (method === 'PATCH') {
      const rows = query(name, params);
      rows.forEach(r => Object.assign(r, body));
      return json(prefer.includes('return=representation') ? rows : null);
    }
    if (method === 'DELETE') {
      const rows = query(name, params);
      db[name] = table(name).filter(r => !rows.includes(r));
      return json(prefer.includes('return=representation') ? rows : null);
    }
    return err(405, 'X', 'method');
  }
  return { db, calls, objects, fetch: fetchImpl };
}
