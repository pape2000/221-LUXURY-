// 221 LUXURY — API du gestionnaire v2 (toutes les routes /api/admin/*).
// Toutes les routes, sauf auth/login et auth/status, exigent une session valide.
import crypto from 'node:crypto';
import { HttpError, send, sendError, readJson, parseCookies, clientIp, describeAgent, routeOf, requireSameOrigin } from './_lib/http.js';
import * as auth from './_lib/auth.js';
import * as db from './_lib/db.js';
import { normalizeCounter, realCounts } from './_lib/counter.js';
import { RESOURCES, THEME_KEYS, SETTINGS_SPEC, pick, coerce, slugify, sanitizeCustomHtml, sanitizeCustomCss } from './_lib/schema.js';
import { ORDER_STATUSES, canTransition, commissionStatusAfter } from './_lib/pricing.js';
import { createOrder, deliveryModeList } from './shop.js';
import { validateModes } from './_lib/delivery.js';
import * as site from './_lib/site.js';

export const MANAGER_VERSION = '2.0.0';
const q = db.q;
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------------------------------------------------------------- helpers
async function tryDb(fn, fallback) {
  try { return await fn(); }
  catch (e) {
    if (e instanceof HttpError && ['MIGRATION_PENDING', 'SUPABASE_NOT_CONFIGURED', 'SUPABASE_AUTH_FAILED'].includes(e.code)) return fallback;
    throw e;
  }
}

async function logActivity(action, description, { entity, entityId, meta } = {}) {
  await tryDb(async () => {
    const s = await db.store();
    await db.rest('mgr_activity_log', { method: 'POST', body: { store_id: s.id, action, description, entity: entity || null, entity_id: entityId ? String(entityId) : null, meta: meta || {} } });
  }, null).catch(e => console.warn('[221 LUXURY] journal indisponible', e.code || e));
}

async function getSetting(key, fallback) {
  return tryDb(async () => {
    const s = await db.store();
    const rows = await db.rest(`mgr_settings?select=value&store_id=eq.${s.id}&key=eq.${q(key)}&limit=1`);
    return rows?.[0]?.value ?? fallback;
  }, fallback);
}

async function putSetting(key, value) {
  const s = await db.store();
  await db.rest('mgr_settings?on_conflict=store_id,key', { method: 'POST', prefer: 'resolution=merge-duplicates', body: { store_id: s.id, key, value, updated_at: new Date().toISOString() } });
}

async function storedCodeHash() {
  const fromDb = await getSetting('security.access_code', null);
  return fromDb?.hash || process.env.MANAGER_ACCESS_CODE_HASH || null;
}

// ---------------------------------------------------------------- sessions
async function currentSession(req) {
  const token = parseCookies(req)[auth.COOKIE_NAME];
  const parsed = auth.readSessionToken(token);
  if (!parsed) return null;
  const row = await tryDb(async () => {
    const s = await db.store();
    const rows = await db.rest(`mgr_admin_sessions?select=id,expires_at,revoked_at,last_seen_at&store_id=eq.${s.id}&token_hash=eq.${parsed.tokenHash}&limit=1`);
    return rows?.[0] || false;
  }, undefined);
  if (row === false) return null; // base installée mais session inconnue => refus
  if (row) {
    if (row.revoked_at || new Date(row.expires_at) < new Date()) return null;
    if (Date.now() - new Date(row.last_seen_at).getTime() > 60_000) {
      db.rest(`mgr_admin_sessions?id=eq.${row.id}`, { method: 'PATCH', body: { last_seen_at: new Date().toISOString() } }).catch(() => {});
    }
    return { id: row.id, ...parsed.payload, tracked: true };
  }
  return { id: parsed.payload.sid, ...parsed.payload, tracked: false };
}

async function requireSession(req) {
  const s = await currentSession(req);
  if (!s) throw new HttpError(401, 'UNAUTHENTICATED', 'Session expirée. Saisissez à nouveau votre code d’accès.');
  return s;
}

async function isLocked(ipH) {
  if (auth.memoryIsLocked(ipH)) return true;
  return tryDb(async () => {
    const s = await db.store();
    const since = new Date(Date.now() - auth.WINDOW_MINUTES * 60_000).toISOString();
    const ip = await db.rest(`mgr_login_attempts?select=id&store_id=eq.${s.id}&ip_hash=eq.${ipH}&success=eq.false&created_at=gte.${q(since)}&limit=1`, { count: true });
    if ((ip.count || 0) >= auth.MAX_FAILS_PER_IP) return true;
    const all = await db.rest(`mgr_login_attempts?select=id&store_id=eq.${s.id}&success=eq.false&created_at=gte.${q(since)}&limit=1`, { count: true });
    return (all.count || 0) >= auth.MAX_FAILS_GLOBAL;
  }, false);
}

async function recordAttempt(ipH, success, agent) {
  if (!success) auth.memoryRecordFailure(ipH); else auth.memoryReset(ipH);
  await tryDb(async () => {
    const s = await db.store();
    await db.rest('mgr_login_attempts', { method: 'POST', body: { store_id: s.id, ip_hash: ipH, success, browser: agent.browser, device: agent.device } });
  }, null).catch(() => {});
}

async function login(req, res) {
  requireSameOrigin(req);
  const body = await readJson(req, 10_000);
  const ipH = auth.ipHash(clientIp(req));
  const agent = describeAgent(req.headers['user-agent']);
  if (await isLocked(ipH)) {
    throw new HttpError(429, 'TOO_MANY_ATTEMPTS', `Trop de tentatives. Réessayez dans ${auth.WINDOW_MINUTES} minutes.`);
  }
  const hash = await storedCodeHash();
  if (!hash) throw new HttpError(503, 'AUTH_NOT_CONFIGURED', "Aucun code d'accès n'est configuré sur ce déploiement.");
  const code = String(body.code || '');
  const ok = code.length >= 8 && code.length <= 64 && auth.verifyAccessCode(code, hash);
  if (!ok) {
    console.warn('[221 LUXURY] code refusé', JSON.stringify(auth.loginDiagnostic(code, hash)));
    await recordAttempt(ipH, false, agent);
    await logActivity('security.login_failed', 'Tentative de connexion refusée (code incorrect).', { meta: agent });
    await sleep(400 + Math.floor(Math.random() * 300));
    throw new HttpError(401, 'BAD_CODE', 'Code d’accès incorrect.');
  }
  await recordAttempt(ipH, true, agent);
  const ttl = Number((await getSetting('security', {}))?.session_ttl_hours) || auth.DEFAULT_TTL_HOURS;
  const { token, payload, tokenHash } = auth.createSessionToken(ttl);
  await tryDb(async () => {
    const s = await db.store();
    await db.rest('mgr_admin_sessions', { method: 'POST', body: { id: payload.sid, store_id: s.id, token_hash: tokenHash, browser: agent.browser, device: agent.device, ip_hash: ipH, expires_at: new Date(payload.exp * 1000).toISOString() } });
  }, null);
  await logActivity('security.login', `Connexion au gestionnaire (${agent.browser}, ${agent.device}).`);
  send(res, 200, { ok: true, expiresAt: payload.exp * 1000 }, { 'Set-Cookie': auth.sessionCookie(token, ttl * 3600) });
}

async function logout(req, res) {
  requireSameOrigin(req);
  const s = await currentSession(req);
  if (s?.tracked) await db.rest(`mgr_admin_sessions?id=eq.${s.id}`, { method: 'PATCH', body: { revoked_at: new Date().toISOString() } }).catch(() => {});
  if (s) await logActivity('security.logout', 'Déconnexion du gestionnaire.');
  send(res, 200, { ok: true }, { 'Set-Cookie': auth.clearCookie() });
}

// ---------------------------------------------------------------- generic CRUD (tables mgr_*)
async function listResource(name, query) {
  const r = RESOURCES[name];
  const s = await db.store();
  let filter = `store_id=eq.${s.id}`;
  if (name === 'variant-values' && query.get('type_id')) filter += `&type_id=eq.${q(query.get('type_id'))}`;
  return db.rest(`${r.table}?select=*&${filter}&order=${r.order}&limit=1000`);
}

function prepare(name, data, { creating }) {
  if (name === 'categories' && (creating || data.name) && !data.slug && data.name) data.slug = slugify(data.name);
  if (name === 'promos' && data.code) data.code = data.code.toUpperCase();
  if (name === 'promos' && data.discount_type === 'percent' && data.discount_value > 100) throw new HttpError(400, 'VALIDATION', 'Une réduction en pourcentage ne peut dépasser 100 %.');
  if (name === 'promos' && data.starts_at && data.expires_at && new Date(data.expires_at) <= new Date(data.starts_at)) throw new HttpError(400, 'VALIDATION', "La date d'expiration doit suivre la date de début.");
  if (name === 'sections') {
    if ('custom_html' in data) data.custom_html = sanitizeCustomHtml(data.custom_html);
    if ('custom_css' in data) data.custom_css = sanitizeCustomCss(data.custom_css);
  }
  if (!creating && ['categories', 'labels', 'promos', 'sections'].includes(name)) data.updated_at = new Date().toISOString();
  return data;
}

async function createResource(name, body) {
  const r = RESOURCES[name];
  const s = await db.store();
  const data = prepare(name, pick(body, r.fields), { creating: true });
  const rows = await db.rest(r.table, { method: 'POST', prefer: 'return=representation', body: { ...data, store_id: s.id } });
  const row = rows[0];
  await logActivity(`${name}.create`, `Création ${r.label} « ${row.name || row.code || row.title || row.value} ».`, { entity: name, entityId: row.id });
  return row;
}

async function updateResource(name, id, body) {
  const r = RESOURCES[name];
  const s = await db.store();
  coerce('id', 'uuid', id);
  const data = prepare(name, pick(body, r.fields, { partial: true }), { creating: false });
  if (!Object.keys(data).length) throw new HttpError(400, 'VALIDATION', 'Aucune modification.');
  if (name === 'sections' && Object.keys(data).some(k => ['title', 'settings', 'custom_html', 'custom_css'].includes(k))) {
    // les changements de contenu ne sont visibles qu'après une nouvelle publication
  }
  const rows = await db.rest(`${r.table}?id=eq.${id}&store_id=eq.${s.id}`, { method: 'PATCH', prefer: 'return=representation', body: data });
  if (!rows?.length) throw new HttpError(404, 'NOT_FOUND', 'Élément introuvable.');
  const row = rows[0];
  await logActivity(`${name}.update`, `Modification ${r.label} « ${row.name || row.code || row.title || row.value} ».`, { entity: name, entityId: id, meta: { fields: Object.keys(data) } });
  return row;
}

async function deleteResource(name, id) {
  const r = RESOURCES[name];
  const s = await db.store();
  coerce('id', 'uuid', id);
  if (name === 'categories') {
    const [cat] = await db.rest(`mgr_categories?select=slug,name&id=eq.${id}&store_id=eq.${s.id}`);
    if (!cat) throw new HttpError(404, 'NOT_FOUND', 'Catégorie introuvable.');
    const used = await productsInCategory(s.id, cat);
    if (used.length) throw new HttpError(409, 'CATEGORY_IN_USE', `${used.length} produit(s) utilisent encore cette catégorie. Réaffectez-les avant suppression.`, { products: used.slice(0, 20) });
  }
  if (name === 'promos') {
    const used = await db.rest(`mgr_promo_redemptions?select=id&promo_id=eq.${id}`, { count: true });
    if (used.count) throw new HttpError(409, 'PROMO_IN_USE', `Ce code a été utilisé ${used.count} fois : désactivez-le plutôt que de le supprimer pour conserver l'historique.`);
  }
  const rows = await db.rest(`${r.table}?id=eq.${id}&store_id=eq.${s.id}`, { method: 'DELETE', prefer: 'return=representation' });
  if (!rows?.length) throw new HttpError(404, 'NOT_FOUND', 'Élément introuvable.');
  const row = rows[0];
  await logActivity(`${name}.delete`, `Suppression ${r.label} « ${row.name || row.code || row.title || row.value} ».`, { entity: name, entityId: id });
  return { ok: true };
}

async function productsInCategory(storeId, cat) {
  const rows = await db.rest(`products?select=id,name,category,categories&store_id=eq.${storeId}&limit=2000`);
  const keys = [cat.slug, cat.name].filter(Boolean).map(s => String(s).toLowerCase());
  return rows.filter(p => {
    const list = [].concat(p.categories || [], p.category ? [p.category] : []).map(c => String(c).toLowerCase());
    return list.some(c => keys.includes(c) || keys.includes(slugify(c)));
  }).map(p => ({ id: p.id, name: p.name }));
}

// ---------------------------------------------------------------- products (tables existantes)
const PRODUCT_SELECT = 'id,store_id,slug,name,description,details,price,old_price,stock,stock_threshold,category,categories,badge,is_new,published,created_at,updated_at,product_colors(id,name,hex,sort_order),product_variants(id,color_id,size,price,old_price,stock,sort_order),product_images(id,color_id,variant_id,storage_path,is_cover,sort_order)';
const PRODUCT_FIELDS = {
  name: ['text', { required: true, max: 200 }], slug: ['text', { max: 120, pattern: /^[a-z0-9-]+$/ }],
  description: ['longtext', { max: 20_000 }], details: ['longtext', { max: 20_000 }],
  price: ['num', { min: 0, max: 100_000_000, required: true }], old_price: ['num', { min: 0, max: 100_000_000 }],
  stock: ['int', { min: 0, max: 1_000_000 }], stock_threshold: ['int', { min: 0, max: 100_000 }],
  category: ['text', { max: 120 }], categories: 'text[]', badge: ['text', { max: 60 }], is_new: 'bool', published: 'bool'
};

function decorateProduct(p) {
  const imgs = (p.product_images || []).slice().sort((a, b) => (b.is_cover - a.is_cover) || (a.sort_order || 0) - (b.sort_order || 0));
  return { ...p, images: imgs.map(i => ({ ...i, url: db.publicUrl(i.storage_path) })), cover: imgs[0] ? db.publicUrl(imgs[0].storage_path) : null };
}

async function listProducts() {
  const s = await db.store();
  const rows = await db.rest(`products?select=${PRODUCT_SELECT}&store_id=eq.${s.id}&order=created_at.desc&limit=2000`);
  const links = await tryDb(() => db.rest(`mgr_product_labels?select=product_id,label_id&store_id=eq.${s.id}`), []);
  const seo = await tryDb(() => db.rest(`mgr_settings?select=key,value&store_id=eq.${s.id}&key=like.seo.product.*`), []);
  const seoMap = new Map(seo.map(r => [r.key.slice('seo.product.'.length), r.value]));
  return rows.map(p => ({ ...decorateProduct(p), label_ids: links.filter(l => l.product_id === p.id).map(l => l.label_id), seo: seoMap.get(p.id) || null }));
}

async function saveProduct(id, body, { quiet = false } = {}) {
  const s = await db.store();
  const data = pick(body, PRODUCT_FIELDS, { partial: Boolean(id) });
  if (!id && !data.slug) data.slug = slugify(data.name);
  let row;
  if (id) {
    coerce('id', 'uuid', id);
    const rows = await db.rest(`products?id=eq.${id}&store_id=eq.${s.id}`, { method: 'PATCH', prefer: 'return=representation', body: data });
    if (!rows?.length) throw new HttpError(404, 'NOT_FOUND', 'Produit introuvable.');
    row = rows[0];
  } else {
    if (data.published === undefined) data.published = true; // visible sur le site par défaut (décochable)
    const rows = await db.rest('products', { method: 'POST', prefer: 'return=representation', body: { ...data, store_id: s.id } });
    row = rows[0];
  }
  if (Array.isArray(body.colors)) await replaceColors(row.id, body.colors);
  if (Array.isArray(body.variants)) await replaceVariants(row.id, body.variants);
  if (Array.isArray(body.label_ids)) {
    await tryDb(async () => {
      const ids = coerce('label_ids', 'uuid[]', body.label_ids);
      await db.rest(`mgr_product_labels?product_id=eq.${row.id}&store_id=eq.${s.id}`, { method: 'DELETE' });
      if (ids.length) await db.rest('mgr_product_labels', { method: 'POST', body: ids.map(label_id => ({ product_id: row.id, label_id, store_id: s.id })) });
    }, null);
  }
  if (body.seo && typeof body.seo === 'object') {
    const seo = pick(body.seo, { title: ['text', { max: 70 }], description: ['text', { max: 170 }] }, { partial: true });
    await tryDb(() => putSetting(`seo.product.${row.id}`, seo), null);
  }
  if (!quiet) await logActivity(id ? 'products.update' : 'products.create', `${id ? 'Modification' : 'Création'} du produit « ${row.name} ».`, { entity: 'products', entityId: row.id });
  const [full] = await db.rest(`products?select=${PRODUCT_SELECT}&id=eq.${row.id}`);
  return decorateProduct(full);
}

async function replaceVariants(productId, variants) {
  // Variantes historiques (taille/prix/stock) du site public : remplacement contrôlé, ligne par ligne.
  const existing = await db.rest(`product_variants?select=id&product_id=eq.${productId}`);
  const keep = new Set();
  for (const [i, v] of variants.entries()) {
    const data = pick(v, { size: ['text', { required: true, max: 60 }], price: ['num', { min: 0, max: 100_000_000 }], old_price: ['num', { min: 0, max: 100_000_000 }], stock: ['int', { min: 0, max: 1_000_000 }], color_id: 'uuid' });
    data.sort_order = i;
    if (v.id) {
      coerce('variant id', 'uuid', v.id);
      keep.add(v.id);
      await db.rest(`product_variants?id=eq.${v.id}&product_id=eq.${productId}`, { method: 'PATCH', body: data });
    } else {
      const [row] = await db.rest('product_variants', { method: 'POST', prefer: 'return=representation', body: { ...data, product_id: productId } });
      keep.add(row.id);
    }
  }
  const remove = existing.filter(e => !keep.has(e.id)).map(e => e.id);
  if (remove.length) await db.rest(`product_variants?id=in.(${remove.join(',')})&product_id=eq.${productId}`, { method: 'DELETE' });
}

async function replaceColors(productId, colors) {
  // Couleurs du produit (table existante product_colors) : mise à jour ligne par ligne.
  const existing = await db.rest(`product_colors?select=id&product_id=eq.${productId}`);
  const keep = new Set();
  for (const [i, c] of colors.entries()) {
    const data = pick(c, { name: ['text', { required: true, max: 60 }], hex: ['hex', { required: true }] });
    data.sort_order = i;
    if (c.id) {
      coerce('color id', 'uuid', c.id);
      keep.add(c.id);
      await db.rest(`product_colors?id=eq.${c.id}&product_id=eq.${productId}`, { method: 'PATCH', body: data });
    } else {
      const [row] = await db.rest('product_colors', { method: 'POST', prefer: 'return=representation', body: { ...data, product_id: productId } });
      keep.add(row.id);
    }
  }
  const remove = existing.filter(e => !keep.has(e.id)).map(e => e.id);
  if (remove.length) {
    // Les tailles et photos liées à une couleur retirée sont conservées, simplement détachées de cette couleur.
    const list = remove.join(',');
    await db.rest(`product_variants?product_id=eq.${productId}&color_id=in.(${list})`, { method: 'PATCH', body: { color_id: null } });
    await db.rest(`product_images?product_id=eq.${productId}&color_id=in.(${list})`, { method: 'PATCH', body: { color_id: null } });
    await db.rest(`product_colors?id=in.(${list})&product_id=eq.${productId}`, { method: 'DELETE' });
  }
}

// Importation : n'écrase jamais un produit existant sans accord explicite (updateExisting).
async function importProducts(body) {
  const s = await db.store();
  const items = Array.isArray(body.items) ? body.items : [];
  if (!items.length) throw new HttpError(400, 'VALIDATION', 'Aucun produit à importer.');
  if (items.length > 300) throw new HttpError(400, 'VALIDATION', '300 produits maximum par importation.');
  const existing = await db.rest(`products?select=id,slug,name&store_id=eq.${s.id}&limit=5000`);
  const bySlug = new Map(existing.map(p => [p.slug, p]));
  const byName = new Map(existing.map(p => [String(p.name).trim().toLowerCase(), p]));
  const report = { created: 0, updated: 0, skipped: 0, duplicates: [], errors: [] };
  const seen = new Set();
  for (const [i, raw] of items.entries()) {
    const line = i + 1;
    try {
      const slug = String(raw.slug || '').trim() || slugify(raw.name);
      if (!slug) throw new HttpError(400, 'VALIDATION', 'nom obligatoire');
      if (seen.has(slug)) { report.skipped++; report.duplicates.push({ line, name: raw.name }); continue; }
      seen.add(slug);
      const match = bySlug.get(slug) || byName.get(String(raw.name || '').trim().toLowerCase());
      const payload = { name: raw.name, slug, description: raw.description, price: raw.price, old_price: raw.old_price, stock: raw.stock, category: raw.category, categories: raw.categories, published: raw.published !== false, variants: raw.variants, colors: raw.colors };
      for (const k of Object.keys(payload)) if (payload[k] === undefined || payload[k] === '') delete payload[k];
      if (match) {
        if (!body.updateExisting) { report.skipped++; continue; }
        // Mise à jour prudente : champs simples uniquement ; tailles, couleurs et photos existantes ne sont jamais supprimées.
        delete payload.slug; delete payload.variants; delete payload.colors;
        await saveProduct(match.id, payload, { quiet: true });
        report.updated++;
      } else {
        await saveProduct(null, payload, { quiet: true });
        report.created++;
      }
    } catch (e) {
      report.errors.push({ line, name: raw?.name || '', message: e.message });
    }
  }
  await logActivity('products.import', `Importation de produits : ${report.created} créé(s), ${report.updated} mis à jour, ${report.skipped} ignoré(s), ${report.errors.length} erreur(s).`, { entity: 'products' });
  return report;
}

async function createTestOrder(body) {
  const s = await db.store();
  let slug = body.slug ? String(body.slug) : null;
  if (!slug) {
    const [p] = await db.rest(`products?select=slug&store_id=eq.${s.id}&published=eq.true&price=gt.0&order=created_at.asc&limit=1`);
    if (!p) throw new HttpError(409, 'NO_PRODUCT', 'Aucun produit publié pour créer une commande de test.');
    slug = p.slug;
  }
  // la commande de test choisit elle-même des options valides (première couleur, première taille disponible)
  const [pp] = await db.rest(`products?select=product_colors(hex,name,sort_order),product_variants(size,stock,sort_order)&store_id=eq.${s.id}&slug=eq.${encodeURIComponent(slug)}&limit=1`);
  const col = (pp?.product_colors || []).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))[0];
  const siz = (pp?.product_variants || []).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0)).find(v => v.size && (v.stock == null || v.stock > 0));
  const modes = await deliveryModeList(s.id);
  const mode = modes.find(m => m.active);
  const key = `test-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  const created = await createOrder(s, {
    idempotencyKey: key,
    customer: { name: 'TEST — Commande de vérification', phone: '+221 00 000 00 00', address: 'Adresse de test', city: 'Dakar', note: 'Commande de test créée depuis le gestionnaire (aucun e-mail envoyé).' },
    deliveryMode: mode.key, lines: [{ id: slug, qty: 1, color: col ? col.hex || col.name : null, size: siz ? siz.size : null }]
  }, { isTest: true, emailStatus: 'skipped' });
  await logActivity('orders.test', `Commande de test ${created.order_number} créée (aucun e-mail).`, { entity: 'orders', entityId: created.id });
  return created;
}

async function getDelivery() {
  const s = await db.store();
  const stored = await getSetting('shipping.modes', null);
  return { modes: await deliveryModeList(s.id), saved: Boolean(stored) };
}

async function putDelivery(body) {
  const modes = validateModes(body.modes);
  await putSetting('shipping.modes', { modes, updated_at: new Date().toISOString() });
  await logActivity('delivery.update', `Modes de livraison enregistrés (${modes.filter(m => m.active).length} actif(s) sur ${modes.length}).`, { entity: 'delivery' });
  return { modes };
}

// ---------------------------------------------------------------- documents du site (mise en page, polices, identité)
const DOC_LABEL = { layout: 'la mise en page de l’accueil', typography: 'les polices d’écriture', identity: 'les détails du site web', selection: 'les publications « Sélection »', community: 'les photos « Communauté »' };
function siteDocName(name) {
  if (!site.DOCS.includes(name)) throw new HttpError(404, 'NOT_FOUND', 'Document inconnu.');
  return name;
}
async function getSiteDoc(name) {
  siteDocName(name);
  const s = await db.store();
  const rows = await db.rest(`mgr_settings?select=key,value,updated_at&store_id=eq.${s.id}&key=in.(site.${name},site.${name}.draft,site.${name}.previous)`);
  const by = Object.fromEntries(rows.map(r => [r.key, r]));
  const pub = by[`site.${name}`], draft = by[`site.${name}.draft`], prev = by[`site.${name}.previous`];
  const published = pub ? pub.value : null;
  const current = draft ? draft.value : (published || site.EMPTY[name]());
  const out = {
    published, draft: current,
    hasUnpublished: !!draft && JSON.stringify(draft.value) !== JSON.stringify(published),
    hasPrevious: !!prev, publishedAt: pub?.updated_at || null, savedAt: draft?.updated_at || pub?.updated_at || null
  };
  if (name === 'layout') {
    // Sections personnalisées existantes (bibliothèque) pour les intégrer à l'ordre de la page.
    const secs = await db.rest(`mgr_sections?select=id,title,template,placement,position,is_active,is_published&store_id=eq.${s.id}&order=placement.asc,position.asc`);
    out.catalog = site.NATIVE_BLOCKS;
    out.custom = secs.filter(x => x.placement !== 'shop_top');
    out.defaults = site.DEFAULT_CONTENT;
    out.icons = site.ICONS;
    out.fonts = site.FONTS;
    // Contenu des sections gérées dans Produits › Sections (pour les vignettes et l'état « à compléter »).
    const extra = await db.rest(`mgr_settings?select=key,value&store_id=eq.${s.id}&key=in.(site.selection.draft,site.selection,site.community.draft,site.community)`);
    const ex = Object.fromEntries(extra.map(r => [r.key, r.value]));
    const count = (n) => { const p = ex[`site.${n}`] || site.EMPTY[n](); const d = ex[`site.${n}.draft`] || p; const act = v => (v?.items || []).filter(x => x.active && x.photo); return { draft: act(d).length, published: act(p).length, photos: act(d).slice(0, 4).map(x => x.photo), heading: d?.heading ?? null }; };
    out.managed = { selection: count('selection'), community: count('community') };
  }
  if (name === 'typography') { out.fonts = site.FONTS; out.zones = site.TYPO_ZONES; }
  if (name === 'identity') out.fields = site.IDENTITY_FIELDS;
  return out;
}
async function saveSiteDraft(name, body) {
  siteDocName(name);
  const value = site.VALIDATORS[name](body.value);
  await putSetting(`site.${name}.draft`, value);
  return getSiteDoc(name);
}
async function publishSiteDoc(name) {
  siteDocName(name);
  const d = await getSiteDoc(name);
  const value = site.VALIDATORS[name](d.draft);
  if (d.published) await putSetting(`site.${name}.previous`, d.published);
  await putSetting(`site.${name}`, value);
  await putSetting(`site.${name}.draft`, value);
  await logActivity(`site.${name}.publish`, `Publication : ${DOC_LABEL[name]}.`, { entity: 'site', entityId: name });
  return getSiteDoc(name);
}
async function discardSiteDraft(name) {
  siteDocName(name);
  const d = await getSiteDoc(name);
  await putSetting(`site.${name}.draft`, d.published || site.EMPTY[name]());
  return getSiteDoc(name);
}
async function revertSiteDoc(name) {
  siteDocName(name);
  const prev = await getSetting(`site.${name}.previous`, null);
  if (!prev) throw new HttpError(409, 'NO_PREVIOUS', 'Aucune version précédente à restaurer.');
  await putSetting(`site.${name}.draft`, site.VALIDATORS[name](prev));
  await logActivity(`site.${name}.revert`, `Version précédente restaurée dans le brouillon : ${DOC_LABEL[name]}.`, { entity: 'site', entityId: name });
  return getSiteDoc(name);
}
// Images du site (logo, favicon, artistes, sections) : envoyées dans le stockage existant de la boutique.
async function uploadSiteMedia(body) {
  const s = await db.store();
  const m = /^data:(image\/(png|jpeg|webp|avif|x-icon|vnd\.microsoft\.icon|svg\+xml));base64,(.+)$/.exec(String(body.dataUrl || ''));
  if (!m) throw new HttpError(400, 'VALIDATION', 'Image PNG, JPEG, WebP, AVIF ou ICO attendue.');
  if (m[2] === 'svg+xml') throw new HttpError(400, 'VALIDATION', 'Les images SVG ne sont pas acceptées (sécurité). Utilisez PNG ou WebP.');
  const buf = Buffer.from(m[3], 'base64');
  if (buf.length > 3_500_000) throw new HttpError(413, 'IMAGE_TOO_LARGE', 'Image trop lourde (3,5 Mo maximum après compression).');
  const kind = ['logo', 'favicon', 'artist', 'section', 'selection', 'community'].includes(body.kind) ? body.kind : 'section';
  const ext = { jpeg: 'jpg', 'x-icon': 'ico', 'vnd.microsoft.icon': 'ico' }[m[2]] || m[2];
  // Le stockage n'accepte que les fichiers rangés dans le dossier du compte propriétaire (règle Supabase product-images-upload).
  const path = `${s.owner_id}/site/${kind}/${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
  const url = await db.uploadImage(path, buf, m[1]);
  await logActivity('site.media', `Image ajoutée pour le site (${kind}).`, { entity: 'site', entityId: kind });
  return { url };
}

async function deleteProduct(id) {
  const s = await db.store();
  coerce('id', 'uuid', id);
  const [p] = await db.rest(`products?select=id,name&id=eq.${id}&store_id=eq.${s.id}`);
  if (!p) throw new HttpError(404, 'NOT_FOUND', 'Produit introuvable.');
  for (const t of ['product_images', 'product_variants', 'product_colors']) await db.rest(`${t}?product_id=eq.${id}`, { method: 'DELETE' });
  await db.rest(`products?id=eq.${id}&store_id=eq.${s.id}`, { method: 'DELETE' });
  await logActivity('products.delete', `Suppression du produit « ${p.name} ».`, { entity: 'products', entityId: id });
  return { ok: true };
}

async function duplicateProduct(id) {
  const s = await db.store();
  coerce('id', 'uuid', id);
  const [p] = await db.rest(`products?select=${PRODUCT_SELECT}&id=eq.${id}&store_id=eq.${s.id}`);
  if (!p) throw new HttpError(404, 'NOT_FOUND', 'Produit introuvable.');
  const base = {};
  for (const k of Object.keys(PRODUCT_FIELDS)) if (k in p) base[k] = p[k];
  base.name = `${p.name} (copie)`;
  base.slug = `${p.slug}-copie-${crypto.randomBytes(2).toString('hex')}`;
  base.published = false;
  const [copy] = await db.rest('products', { method: 'POST', prefer: 'return=representation', body: { ...base, store_id: s.id } });
  const colorMap = new Map();
  for (const c of (p.product_colors || [])) {
    const [nc] = await db.rest('product_colors', { method: 'POST', prefer: 'return=representation', body: { product_id: copy.id, name: c.name, hex: c.hex, sort_order: c.sort_order } });
    colorMap.set(c.id, nc.id);
  }
  const variants = (p.product_variants || []).map(v => ({ product_id: copy.id, color_id: v.color_id ? colorMap.get(v.color_id) || null : null, size: v.size, price: v.price, old_price: v.old_price, stock: v.stock, sort_order: v.sort_order }));
  if (variants.length) await db.rest('product_variants', { method: 'POST', body: variants });
  const images = (p.product_images || []).map(i => ({ product_id: copy.id, color_id: i.color_id ? colorMap.get(i.color_id) || null : null, storage_path: i.storage_path, is_cover: i.is_cover, sort_order: i.sort_order }));
  if (images.length) await db.rest('product_images', { method: 'POST', body: images });
  await logActivity('products.duplicate', `Duplication du produit « ${p.name} » (brouillon créé).`, { entity: 'products', entityId: copy.id });
  return { id: copy.id };
}

async function addImage(productId, body) {
  coerce('id', 'uuid', productId);
  const s = await db.store();
  const [p] = await db.rest(`products?select=id,slug&id=eq.${productId}&store_id=eq.${s.id}`);
  if (!p) throw new HttpError(404, 'NOT_FOUND', 'Produit introuvable.');
  const m = /^data:(image\/(png|jpeg|webp|avif));base64,(.+)$/.exec(String(body.dataUrl || ''));
  if (!m) throw new HttpError(400, 'VALIDATION', 'Image PNG, JPEG, WebP ou AVIF attendue.');
  const buf = Buffer.from(m[3], 'base64');
  if (buf.length > 3_500_000) throw new HttpError(413, 'IMAGE_TOO_LARGE', 'Image trop lourde (3,5 Mo maximum après compression).');
  const ext = m[2] === 'jpeg' ? 'jpg' : m[2];
  const path = `${s.owner_id}/${p.slug}/${Date.now()}-${crypto.randomBytes(3).toString('hex')}.${ext}`;
  await db.uploadImage(path, buf, m[1]);
  const existing = await db.rest(`product_images?select=id&product_id=eq.${productId}`);
  const [img] = await db.rest('product_images', { method: 'POST', prefer: 'return=representation', body: { product_id: productId, storage_path: path, is_cover: existing.length === 0, sort_order: existing.length } });
  await logActivity('products.image_add', `Ajout d'une photo au produit « ${p.slug} ».`, { entity: 'products', entityId: productId });
  return { ...img, url: db.publicUrl(path) };
}

async function setCover(productId, imageId) {
  coerce('id', 'uuid', productId); coerce('image', 'uuid', imageId);
  await db.rest(`product_images?product_id=eq.${productId}`, { method: 'PATCH', body: { is_cover: false } });
  const rows = await db.rest(`product_images?id=eq.${imageId}&product_id=eq.${productId}`, { method: 'PATCH', prefer: 'return=representation', body: { is_cover: true } });
  if (!rows.length) throw new HttpError(404, 'NOT_FOUND', 'Photo introuvable.');
  await logActivity('products.cover', 'Changement de la photo principale d’un produit.', { entity: 'products', entityId: productId });
  return { ok: true };
}

async function removeImage(productId, imageId) {
  coerce('id', 'uuid', productId); coerce('image', 'uuid', imageId);
  // La ligne est retirée du produit ; le fichier reste dans le stockage (aucune suppression destructive).
  await db.rest(`product_images?id=eq.${imageId}&product_id=eq.${productId}`, { method: 'DELETE' });
  await logActivity('products.image_remove', 'Retrait d’une photo d’un produit.', { entity: 'products', entityId: productId });
  return { ok: true };
}

// ---------------------------------------------------------------- données existantes du catalogue (lecture seule)
async function catalogSummary() {
  const s = await db.store();
  const products = await db.rest(`products?select=id,name,category,categories,product_colors(name,hex),product_variants(size,price,stock)&store_id=eq.${s.id}&limit=5000`);
  const cats = new Map(), colors = new Map(), sizes = new Map();
  for (const p of products) {
    const list = [...new Set([].concat(p.categories || [], p.category ? [p.category] : []).map(c => String(c).trim()).filter(Boolean))];
    for (const c of list) { const k = slugify(c); const e = cats.get(k) || { name: c, slug: k, products: 0 }; e.products++; cats.set(k, e); }
    for (const c of (p.product_colors || [])) { const k = `${String(c.name || '').toLowerCase()}|${String(c.hex || '').toLowerCase()}`; const e = colors.get(k) || { name: c.name, hex: c.hex, products: 0 }; e.products++; colors.set(k, e); }
    for (const v of (p.product_variants || [])) { const k = String(v.size || '').trim().toLowerCase(); if (!k) continue; const e = sizes.get(k) || { size: v.size, products: 0, minPrice: null, maxPrice: null }; e.products++; const pr = Number(v.price) || 0; e.minPrice = e.minPrice == null ? pr : Math.min(e.minPrice, pr); e.maxPrice = e.maxPrice == null ? pr : Math.max(e.maxPrice, pr); sizes.set(k, e); }
  }
  const configured = await tryDb(() => db.rest(`mgr_categories?select=slug&store_id=eq.${s.id}`), []);
  const done = new Set(configured.map(c => c.slug));
  const by = (a, b) => b.products - a.products || String(a.name || a.size).localeCompare(String(b.name || b.size), 'fr');
  return {
    products: products.length,
    categories: [...cats.values()].map(c => ({ ...c, configured: done.has(c.slug) })).sort(by),
    colors: [...colors.values()].sort(by),
    sizes: [...sizes.values()].sort(by)
  };
}

// ---------------------------------------------------------------- orders
async function listOrders(query) {
  const s = await db.store();
  let f = `store_id=eq.${s.id}`;
  const status = query.get('status');
  if (status && ORDER_STATUSES.includes(status)) f += `&status=eq.${status}`;
  // Période : « from » inclus, « to » exclu. Une date seule (AAAA-MM-JJ) couvre la journée entière (heure de Dakar = UTC).
  const dateOnly = v => /^\d{4}-\d{2}-\d{2}$/.test(v);
  const from = query.get('from'), to = query.get('to');
  if (from) { const d = new Date(dateOnly(from) ? `${from}T00:00:00Z` : from); if (Number.isNaN(d.getTime())) throw new HttpError(400, 'VALIDATION', 'Date de début invalide.'); f += `&created_at=gte.${q(d.toISOString())}`; }
  if (to) { const d = new Date(dateOnly(to) ? `${to}T00:00:00Z` : to); if (Number.isNaN(d.getTime())) throw new HttpError(400, 'VALIDATION', 'Date de fin invalide.'); if (dateOnly(to)) d.setUTCDate(d.getUTCDate() + 1); f += `&created_at=lt.${q(d.toISOString())}`; }
  if (from && to && new Date(from) > new Date(to)) throw new HttpError(400, 'VALIDATION', 'La date de début doit précéder la date de fin.');
  const test = query.get('test');
  if (test === 'only') f += '&is_test=eq.true'; else if (test !== '1') f += '&is_test=eq.false';
  const term = (query.get('q') || '').replace(/[%,()*]/g, ' ').trim();
  if (term) f += `&or=(order_number.ilike.*${q(term)}*,customer_name.ilike.*${q(term)}*,customer_phone.ilike.*${q(term)}*,customer_email.ilike.*${q(term)}*)`;
  return db.rest(`mgr_orders?select=id,order_number,created_at,customer_name,customer_phone,delivery_city,total,status,payment_status,email_status,promo_code,is_test&${f}&order=created_at.desc&limit=500`);
}

async function getOrder(id) {
  const s = await db.store();
  coerce('id', 'uuid', id);
  const [order] = await db.rest(`mgr_orders?select=*,mgr_order_items(*),mgr_order_events(*)&id=eq.${id}&store_id=eq.${s.id}`);
  if (!order) throw new HttpError(404, 'NOT_FOUND', 'Commande introuvable.');
  order.mgr_order_events?.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  const [commission] = await db.rest(`mgr_commissions?select=*&order_id=eq.${id}`);
  return { ...order, commission: commission || null };
}

async function updateOrder(id, body) {
  const order = await getOrder(id);
  const patch = {};
  const events = [];
  if (body.status && body.status !== order.status) {
    const to = coerce('status', 'enum', body.status, { values: ORDER_STATUSES });
    if (!canTransition(order.status, to)) throw new HttpError(409, 'BAD_TRANSITION', `Passage de « ${order.status} » à « ${to} » non autorisé.`);
    patch.status = to;
    events.push({ from_status: order.status, to_status: to, description: body.note ? String(body.note).slice(0, 300) : `Statut modifié : ${order.status} → ${to}` });
  }
  if (body.payment_status && body.payment_status !== order.payment_status) {
    patch.payment_status = coerce('payment_status', 'enum', body.payment_status, { values: ['unpaid', 'paid', 'refunded'] });
    events.push({ description: `Paiement : ${order.payment_status} → ${patch.payment_status}` });
  }
  if (!Object.keys(patch).length) return order;
  patch.updated_at = new Date().toISOString();
  await db.rest(`mgr_orders?id=eq.${id}&store_id=eq.${order.store_id}`, { method: 'PATCH', body: patch });
  for (const e of events) await db.rest('mgr_order_events', { method: 'POST', body: { ...e, order_id: id, store_id: order.store_id } });
  if (order.commission) {
    const next = commissionStatusAfter({ ...order, ...patch }, order.commission.status);
    if (next !== order.commission.status) await db.rest(`mgr_commissions?id=eq.${order.commission.id}`, { method: 'PATCH', body: { status: next, updated_at: new Date().toISOString() } });
  }
  await logActivity('orders.update', `Commande ${order.order_number} : ${events.map(e => e.description).join(' ; ')}.`, { entity: 'orders', entityId: id });
  return getOrder(id);
}

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => `${Math.round(Number(n) || 0).toLocaleString('fr-FR')} FCFA`;

async function invoiceHtml(id) {
  const o = await getOrder(id);
  const shop = await getSetting('store', {});
  const rows = (o.mgr_order_items || []).map(i => `<tr><td>${esc(i.product_name)}${i.variant_label ? `<br><small>${esc(i.variant_label)}</small>` : ''}</td><td>${i.quantity}</td><td>${money(i.unit_price)}</td><td>${money(i.line_total)}</td></tr>`).join('');
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Facture ${esc(o.order_number)}</title>
<style>body{font-family:Georgia,serif;color:#17140f;max-width:760px;margin:40px auto;padding:0 24px}h1{font-weight:400;letter-spacing:.2em;margin:0}table{width:100%;border-collapse:collapse;margin:24px 0}td,th{border-bottom:1px solid #ddd7cb;padding:10px 6px;text-align:left;font-family:Arial,sans-serif;font-size:14px}th{font-size:11px;text-transform:uppercase;letter-spacing:.1em;color:#6b6459}.tot td{border:0;text-align:right}.muted{color:#6b6459;font-family:Arial,sans-serif;font-size:13px}.head{display:flex;justify-content:space-between;border-bottom:2px solid #c9a25f;padding-bottom:18px}@media print{button{display:none}}</style></head>
<body><div class="head"><div><h1>221 LUXURY</h1><div class="muted">${esc(shop.address || 'Dakar, Sénégal')}<br>${esc(shop.phone || '')} ${esc(shop.email || '')}</div></div>
<div class="muted" style="text-align:right">Facture<br><strong style="color:#17140f;font-size:18px">${esc(o.order_number)}</strong><br>${new Date(o.created_at).toLocaleString('fr-FR', { timeZone: 'Africa/Dakar' })}</div></div>
<p class="muted"><strong style="color:#17140f">${esc(o.customer_name)}</strong><br>${esc(o.customer_phone)} ${esc(o.customer_email || '')}<br>${esc(o.delivery_address || '')} ${esc(o.delivery_city || '')}</p>
<table><thead><tr><th>Article</th><th>Qté</th><th>Prix unitaire</th><th>Total</th></tr></thead><tbody>${rows}</tbody></table>
<table class="tot"><tr><td>Sous-total : ${money(o.subtotal)}</td></tr><tr><td>Livraison (${esc(o.delivery_label || '')}) : ${money(o.shipping_fee)}</td></tr>${Number(o.discount_amount) ? `<tr><td>Réduction${o.promo_code ? ` (${esc(o.promo_code)})` : ''} : −${money(o.discount_amount)}</td></tr>` : ''}<tr><td style="font-size:18px"><strong>Total : ${money(o.total)}</strong></td></tr></table>
<p class="muted">Mode de paiement : ${esc(o.payment_method)} · Statut du paiement : ${esc({ unpaid: 'non payé', paid: 'payé', refunded: 'remboursé' }[o.payment_status])}</p>
<button onclick="print()" style="padding:10px 18px;background:#17140f;color:#f4efe4;border:0;cursor:pointer">Imprimer / Enregistrer en PDF</button></body></html>`;
}

async function listCarts() {
  const s = await db.store();
  const cfg = await getSetting('orders', {});
  const minutes = Number(cfg.abandoned_after_minutes) || 60;
  const before = new Date(Date.now() - minutes * 60_000).toISOString();
  return db.rest(`mgr_abandoned_carts?select=*&store_id=eq.${s.id}&last_activity_at=lte.${q(before)}&recovery_status=neq.converted&order=last_activity_at.desc&limit=500`);
}

async function updateCart(id, body) {
  const s = await db.store();
  coerce('id', 'uuid', id);
  const status = coerce('recovery_status', 'enum', body.recovery_status, { values: ['open', 'contacted', 'recovered', 'dismissed'] });
  const rows = await db.rest(`mgr_abandoned_carts?id=eq.${id}&store_id=eq.${s.id}`, { method: 'PATCH', prefer: 'return=representation', body: { recovery_status: status } });
  await logActivity('carts.update', `Panier abandonné marqué « ${status} ».`, { entity: 'carts', entityId: id });
  return rows[0];
}

// ---------------------------------------------------------------- promos usage & commissions
async function promoUsage(id) {
  coerce('id', 'uuid', id);
  const s = await db.store();
  const redemptions = await db.rest(`mgr_promo_redemptions?select=discount_amount,created_at,mgr_orders(id,order_number,customer_name,total,status)&promo_id=eq.${id}&store_id=eq.${s.id}&order=created_at.desc`);
  const commissions = await db.rest(`mgr_commissions?select=*&promo_id=eq.${id}&store_id=eq.${s.id}&order=created_at.desc`);
  return { redemptions, commissions };
}

async function listCommissions() {
  const s = await db.store();
  return db.rest(`mgr_commissions?select=*,mgr_promo_codes(code),mgr_orders(order_number,status,payment_status)&store_id=eq.${s.id}&order=created_at.desc&limit=1000`);
}

async function updateCommission(id, body) {
  coerce('id', 'uuid', id);
  const s = await db.store();
  const status = coerce('status', 'enum', body.status, { values: ['pending', 'validated', 'paid', 'cancelled'] });
  const [c] = await db.rest(`mgr_commissions?select=*,mgr_orders(status,payment_status)&id=eq.${id}&store_id=eq.${s.id}`);
  if (!c) throw new HttpError(404, 'NOT_FOUND', 'Commission introuvable.');
  if (['validated', 'paid'].includes(status) && (c.mgr_orders?.status === 'cancelled' || c.mgr_orders?.payment_status === 'refunded')) {
    throw new HttpError(409, 'ORDER_CANCELLED', 'Commande annulée ou remboursée : la commission ne peut pas être validée.');
  }
  await db.rest(`mgr_commissions?id=eq.${id}`, { method: 'PATCH', body: { status, updated_at: new Date().toISOString() } });
  await logActivity('commissions.update', `Commission ${c.beneficiary_name || ''} → ${status}.`, { entity: 'commissions', entityId: id });
  return { ok: true };
}

// ---------------------------------------------------------------- sections
async function reorderSections(body) {
  const s = await db.store();
  const ids = coerce('ids', 'uuid[]', body.ids || []);
  for (const [i, id] of ids.entries()) await db.rest(`mgr_sections?id=eq.${id}&store_id=eq.${s.id}`, { method: 'PATCH', body: { position: i, updated_at: new Date().toISOString() } });
  await logActivity('sections.reorder', 'Réorganisation des sections du site.');
  return { ok: true };
}

async function publishSection(id, publish) {
  coerce('id', 'uuid', id);
  const s = await db.store();
  const [sec] = await db.rest(`mgr_sections?select=*&id=eq.${id}&store_id=eq.${s.id}`);
  if (!sec) throw new HttpError(404, 'NOT_FOUND', 'Section introuvable.');
  if (!publish) {
    await db.rest(`mgr_sections?id=eq.${id}`, { method: 'PATCH', body: { is_published: false, updated_at: new Date().toISOString() } });
    await logActivity('sections.unpublish', `Section « ${sec.title} » retirée du site.`, { entity: 'sections', entityId: id });
    return { ok: true };
  }
  const versions = await db.rest(`mgr_section_versions?select=version&section_id=eq.${id}&order=version.desc&limit=1`);
  const version = (versions[0]?.version || 0) + 1;
  const snapshot = { template: sec.template, title: sec.title, settings: sec.settings, custom_html: sec.custom_html, custom_css: sec.custom_css };
  await db.rest('mgr_section_versions', { method: 'POST', body: { section_id: id, store_id: s.id, version, snapshot } });
  await db.rest(`mgr_sections?id=eq.${id}`, { method: 'PATCH', body: { is_published: true, version, published_at: new Date().toISOString(), updated_at: new Date().toISOString() } });
  await logActivity('sections.publish', `Publication de la section « ${sec.title} » (version ${version}).`, { entity: 'sections', entityId: id });
  return { ok: true, version };
}

async function sectionVersions(id) {
  coerce('id', 'uuid', id);
  const s = await db.store();
  return db.rest(`mgr_section_versions?select=version,snapshot,created_at&section_id=eq.${id}&store_id=eq.${s.id}&order=version.desc&limit=50`);
}

// ---------------------------------------------------------------- theme & settings
async function getTheme() {
  const s = await db.store();
  const rows = await db.rest(`mgr_theme?select=scope,tokens,updated_at&store_id=eq.${s.id}`);
  return Object.fromEntries(rows.map(r => [r.scope, r.tokens]));
}

async function putTheme(scope, body) {
  if (!THEME_KEYS[scope]) throw new HttpError(404, 'NOT_FOUND', 'Portée inconnue.');
  const tokens = {};
  for (const k of THEME_KEYS[scope]) if (body?.tokens?.[k]) tokens[k] = coerce(k, 'hex', body.tokens[k]);
  const s = await db.store();
  await db.rest('mgr_theme?on_conflict=store_id,scope', { method: 'POST', prefer: 'resolution=merge-duplicates', body: { store_id: s.id, scope, tokens, updated_at: new Date().toISOString() } });
  await logActivity('theme.update', `Modification des couleurs du ${scope === 'public' ? 'site public' : 'gestionnaire'}.`, { entity: 'theme', entityId: scope });
  return { ok: true, tokens };
}

async function getSettings() {
  const s = await db.store();
  const rows = await db.rest(`mgr_settings?select=key,value,updated_at&store_id=eq.${s.id}&key=in.(${[...Object.keys(SETTINGS_SPEC), 'counter'].join(',')})`);
  const out = Object.fromEntries(rows.map(r => [r.key, r.value]));
  return out;
}

async function putSettings(key, body) {
  if (key === 'counter') {
    const value = normalizeCounter(body, await getSetting('counter', {}));
    await putSetting('counter', value);
    await logActivity('settings.update', `Compteur de visites : ${value.enabled ? 'activé' : 'désactivé'} (mode ${value.mode === 'real' ? 'réel' : 'indicatif'}).`, { entity: 'settings', entityId: 'counter' });
    return { ok: true, value };
  }
  const spec = SETTINGS_SPEC[key];
  if (!spec) throw new HttpError(404, 'NOT_FOUND', 'Réglage inconnu.');
  const current = await getSetting(key, {});
  const value = { ...current, ...pick(body, spec, { partial: true }) };
  await putSetting(key, value);
  await logActivity(key === 'security' ? 'security.settings' : 'settings.update', `Modification des réglages « ${key} ».`, { entity: 'settings', entityId: key });
  return { ok: true, value };
}

// ---------------------------------------------------------------- security
async function listSessions(current) {
  const s = await db.store();
  const rows = await db.rest(`mgr_admin_sessions?select=id,browser,device,created_at,last_seen_at,expires_at,revoked_at&store_id=eq.${s.id}&order=created_at.desc&limit=100`);
  const now = new Date();
  return rows.map(r => ({ ...r, active: !r.revoked_at && new Date(r.expires_at) > now, current: r.id === current.id }));
}

async function revokeSessions(current, body) {
  const s = await db.store();
  const now = new Date().toISOString();
  if (body.all) {
    const keep = body.keepCurrent ? `&id=neq.${current.id}` : '';
    await db.rest(`mgr_admin_sessions?store_id=eq.${s.id}&revoked_at=is.null${keep}`, { method: 'PATCH', body: { revoked_at: now } });
    await logActivity('security.revoke_all', body.keepCurrent ? 'Fermeture de toutes les autres sessions.' : 'Fermeture de toutes les sessions.');
  } else {
    const id = coerce('id', 'uuid', body.id);
    await db.rest(`mgr_admin_sessions?id=eq.${id}&store_id=eq.${s.id}`, { method: 'PATCH', body: { revoked_at: now } });
    await logActivity('security.revoke', 'Fermeture d’une session.', { entityId: id });
  }
  return { ok: true };
}

async function listAttempts() {
  const s = await db.store();
  return db.rest(`mgr_login_attempts?select=success,browser,device,created_at&store_id=eq.${s.id}&order=created_at.desc&limit=200`);
}

async function rotateCode(req, current, body) {
  const hash = await storedCodeHash();
  if (!hash || !auth.verifyAccessCode(String(body.currentCode || ''), hash)) {
    await logActivity('security.rotate_failed', 'Renouvellement du code refusé (code actuel incorrect).');
    await sleep(500);
    throw new HttpError(401, 'BAD_CODE', 'Le code actuel est incorrect.');
  }
  // La base doit être installée : le nouveau code y est conservé sous forme d'empreinte uniquement.
  await db.rest('mgr_settings?select=key&limit=1');
  const code = auth.generateAccessCode();
  await putSetting('security.access_code', { hash: auth.hashAccessCode(code), rotated_at: new Date().toISOString() });
  const s = await db.store();
  if (body.revokeOthers !== false) await db.rest(`mgr_admin_sessions?store_id=eq.${s.id}&revoked_at=is.null&id=neq.${current.id}`, { method: 'PATCH', body: { revoked_at: new Date().toISOString() } });
  await logActivity('security.rotate', 'Renouvellement du code d’accès.' + (body.revokeOthers !== false ? ' Autres sessions fermées.' : ''));
  return { ok: true, code }; // affiché une seule fois, jamais stocké en clair
}

// ---------------------------------------------------------------- connexion Supabase (diagnostic)
const supabaseTests = new Map(); // sessionId -> [timestamps]
async function supabaseConnection() {
  const h = await db.health();
  return { database: h.database, migration: h.migration, store: h.store, credentials: db.credentialDiagnostic() };
}
async function supabaseTest(session, body) {
  const now = Date.now();
  const list = (supabaseTests.get(session.id) || []).filter(t => t > now - 15 * 60_000);
  if (list.length >= 5) throw new HttpError(429, 'TOO_MANY_ATTEMPTS', 'Trop d’essais : réessayez dans 15 minutes (protection du compte Supabase).');
  list.push(now); supabaseTests.set(session.id, list);
  const candidate = String(body.password || '');
  if (candidate.length < 6 || candidate.length > 200) throw new HttpError(400, 'VALIDATION', 'Mot de passe invalide.');
  const r = await db.testOwnerPassword(candidate);
  await logActivity('security.supabase_test', r.ok ? 'Test des identifiants Supabase : accepté.' : 'Test des identifiants Supabase : refusé.');
  return { ok: r.ok, reason: r.ok ? null : r.reason };
}

// ---------------------------------------------------------------- overview & details
function periodBuckets(period) {
  const now = new Date();
  const buckets = [];
  if (period === 'month') {
    for (let i = 11; i >= 0; i--) { const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)); buckets.push({ key: d.toISOString().slice(0, 7), label: d.toLocaleDateString('fr-FR', { month: 'short', year: '2-digit', timeZone: 'UTC' }), start: d }); }
  } else if (period === 'week') {
    const monday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - ((now.getUTCDay() + 6) % 7)));
    for (let i = 11; i >= 0; i--) { const d = new Date(monday); d.setUTCDate(d.getUTCDate() - 7 * i); buckets.push({ key: d.toISOString().slice(0, 10), label: 'S. ' + d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', timeZone: 'UTC' }), start: d }); }
  } else {
    for (let i = 29; i >= 0; i--) { const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i)); buckets.push({ key: d.toISOString().slice(0, 10), label: d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', timeZone: 'UTC' }), start: d }); }
  }
  return buckets;
}

function bucketKey(period, date) {
  const d = new Date(date);
  if (period === 'month') return d.toISOString().slice(0, 7);
  if (period === 'week') { const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - ((d.getUTCDay() + 6) % 7))); return m.toISOString().slice(0, 10); }
  return d.toISOString().slice(0, 10);
}

export function buildOverview({ period, visits, orders, items, carts, now = new Date() }) {
  const buckets = periodBuckets(period);
  const idx = new Map(buckets.map((b, i) => [b.key, i]));
  const series = { labels: buckets.map(b => b.label), visits: buckets.map(() => 0), orders: buckets.map(() => 0), revenue: buckets.map(() => 0) };
  for (const v of visits) { const i = idx.get(bucketKey(period, v.day + 'T00:00:00Z')); if (i != null) series.visits[i] += v.visits; }
  const valid = orders.filter(o => o.status !== 'cancelled');
  for (const o of valid) { const i = idx.get(bucketKey(period, o.created_at)); if (i != null) { series.orders[i] += 1; series.revenue[i] += Number(o.total) || 0; } }
  const today = now.toISOString().slice(0, 10);
  const weekStart = bucketKey('week', now);
  const monthKey = now.toISOString().slice(0, 7);
  const sum = f => visits.filter(f).reduce((s, v) => s + v.visits, 0);
  const visitsToday = sum(v => v.day === today);
  const visitsWeek = sum(v => v.day >= weekStart);
  const visitsMonth = sum(v => v.day.startsWith(monthKey));
  const prevMonthDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)).toISOString().slice(0, 7);
  const visitsPrevMonth = sum(v => v.day.startsWith(prevMonthDate));
  const count = st => orders.filter(o => o.status === st).length;
  const revenue = orders.filter(o => o.status === 'completed' || o.payment_status === 'paid').reduce((s, o) => s + (Number(o.total) || 0), 0);
  const periodVisits = series.visits.reduce((a, b) => a + b, 0);
  const periodOrders = series.orders.reduce((a, b) => a + b, 0);
  const validIds = new Set(valid.map(o => o.id));
  const top = new Map();
  for (const it of items) {
    if (!validIds.has(it.order_id)) continue;
    const key = it.product_id || it.product_slug || it.product_name;
    const t = top.get(key) || { product_id: it.product_id, name: it.product_name, image_url: it.image_url, quantity: 0, revenue: 0 };
    t.quantity += it.quantity; t.revenue += Number(it.line_total) || 0;
    top.set(key, t);
  }
  return {
    visits: { today: visitsToday, week: visitsWeek, month: visitsMonth, previousMonth: visitsPrevMonth, trend: visitsPrevMonth ? Math.round((visitsMonth - visitsPrevMonth) / visitsPrevMonth * 100) : null },
    sales: {
      total: orders.length, pending: count('pending'), confirmed: count('confirmed'), shipped: count('shipped'), completed: count('completed'), cancelled: count('cancelled'),
      revenue: Math.round(revenue), pipeline: Math.round(valid.reduce((s, o) => s + (Number(o.total) || 0), 0)),
      abandonedCarts: carts,
      conversionRate: periodVisits > 0 ? Math.round(periodOrders / periodVisits * 1000) / 10 : null
    },
    series,
    topProducts: [...top.values()].sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue).slice(0, 3)
  };
}

async function overview(query) {
  const period = ['day', 'week', 'month'].includes(query.get('period')) ? query.get('period') : 'day';
  const s = await db.store();
  const since = new Date(Date.now() - 400 * 86_400_000).toISOString();
  const [visits, orders, cartsRes, activity] = await Promise.all([
    db.rest(`mgr_visits_daily?select=day,visits,unique_visitors&store_id=eq.${s.id}&day=gte.${since.slice(0, 10)}&order=day.asc`),
    db.rest(`mgr_orders?select=id,created_at,total,status,payment_status&store_id=eq.${s.id}&is_test=eq.false&created_at=gte.${q(since)}&limit=10000`),
    db.rest(`mgr_abandoned_carts?select=id&store_id=eq.${s.id}&recovery_status=in.(open,contacted)`, { count: true }),
    db.rest(`mgr_activity_log?select=action,description,created_at&store_id=eq.${s.id}&order=created_at.desc&limit=12`)
  ]);
  const ids = orders.map(o => o.id);
  let items = [];
  for (let i = 0; i < ids.length; i += 150) {
    items = items.concat(await db.rest(`mgr_order_items?select=order_id,product_id,product_slug,product_name,image_url,quantity,line_total&order_id=in.(${ids.slice(i, i + 150).join(',')})`));
  }
  const data = buildOverview({ period, visits, orders, items, carts: cartsRes.count || 0 });
  const recentOrders = orders.slice().sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 5);
  return { period, ...data, recentOrders, activity };
}

async function details() {
  const h = await db.health();
  const siteUrl = 'https://221-luxury-beige.vercel.app';
  const site = await (async () => {
    const started = Date.now();
    try {
      const r = await fetch(siteUrl + '/', { method: 'GET', signal: AbortSignal.timeout(5000), headers: { 'user-agent': '221luxury-manager-healthcheck' } });
      r.body?.cancel?.();
      return { ok: r.ok, status: r.status, ms: Date.now() - started, checkedAt: new Date().toISOString() };
    } catch (e) { return { ok: false, status: null, error: e.name, checkedAt: new Date().toISOString() }; }
  })();
  const out = { site,
    general: { name: '221 LUXURY', url: siteUrl, managerVersion: MANAGER_VERSION, deployment: process.env.VERCEL_GIT_COMMIT_SHA ? process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 7) : 'local', branch: process.env.VERCEL_GIT_COMMIT_REF || null, environment: process.env.VERCEL_ENV || 'local' },
    services: h, catalog: null, commerce: null, backups: { status: 'unknown', note: "Aucune sauvegarde n'a été vérifiée par le gestionnaire. Les sauvegardes automatiques dépendent de l'offre Supabase et se consultent dans son tableau de bord." }
  };
  if (h.database !== 'ok') return out;
  const s = await db.store();
  const products = await db.rest(`products?select=id,published,stock,stock_threshold,product_variants(stock)&store_id=eq.${s.id}&limit=5000`);
  const stockCfg = await getSetting('stock', {});
  const low = Number(stockCfg.low_stock_threshold) || 0;
  const outOfStock = products.filter(p => { const vs = p.product_variants || []; return vs.length ? vs.every(v => v.stock != null && v.stock <= 0) : (p.stock != null && p.stock <= 0); }).length;
  const lowStock = products.filter(p => p.stock != null && p.stock > 0 && p.stock <= Math.max(low, p.stock_threshold || 0)).length;
  out.catalog = { products: products.length, active: products.filter(p => p.published !== false).length, inactive: products.filter(p => p.published === false).length, outOfStock, lowStock, variants: products.reduce((n, p) => n + (p.product_variants || []).length, 0) };
  if (h.migration !== 'installed') return out;
  const c = async (path) => (await db.rest(path, { count: true })).count || 0;
  const [categories, labels, sections, customVariants, orders, pending, completed, carts, promos, commissions, lastLog] = await Promise.all([
    c(`mgr_categories?select=id&store_id=eq.${s.id}`), c(`mgr_labels?select=id&store_id=eq.${s.id}`), c(`mgr_sections?select=id&store_id=eq.${s.id}`),
    c(`mgr_variant_values?select=id&store_id=eq.${s.id}`),
    db.rest(`mgr_orders?select=total,status&store_id=eq.${s.id}&is_test=eq.false&limit=20000`),
    c(`mgr_orders?select=id&store_id=eq.${s.id}&is_test=eq.false&status=eq.pending`), c(`mgr_orders?select=id&store_id=eq.${s.id}&is_test=eq.false&status=eq.completed`),
    c(`mgr_abandoned_carts?select=id&store_id=eq.${s.id}&recovery_status=in.(open,contacted)`),
    c(`mgr_promo_codes?select=id&store_id=eq.${s.id}&is_active=eq.true`),
    db.rest(`mgr_commissions?select=amount&store_id=eq.${s.id}&status=in.(pending,validated)`),
    db.rest(`mgr_activity_log?select=created_at&store_id=eq.${s.id}&order=created_at.desc&limit=1`)
  ]);
  Object.assign(out.catalog, { categories, labels, sections, customVariants });
  out.commerce = { orders: orders.length, pending, completed, amount: Math.round(orders.filter(o => o.status !== 'cancelled').reduce((n, o) => n + Number(o.total || 0), 0)), abandonedCarts: carts, activePromos: promos, pendingCommissions: commissions.length, pendingCommissionsAmount: Math.round(commissions.reduce((n, x) => n + Number(x.amount || 0), 0)) };
  out.general.lastActivity = lastLog[0]?.created_at || null;
  return out;
}

async function activity(query) {
  const s = await db.store();
  const limit = Math.min(500, Number(query.get('limit')) || 200);
  let f = `store_id=eq.${s.id}`;
  if (query.get('security') === '1') f += '&action=like.security.*';
  return db.rest(`mgr_activity_log?select=action,description,entity,entity_id,created_at&${f}&order=created_at.desc&limit=${limit}`);
}

// ---------------------------------------------------------------- router
export default async function handler(req, res) {
  try {
    const { parts, query } = routeOf(req);
    const [a, b, c] = parts;
    const m = req.method;

    if (a === 'auth' && b === 'login' && m === 'POST') return await login(req, res);
    if (a === 'auth' && b === 'logout' && m === 'POST') return await logout(req, res);
    if (a === 'auth' && b === 'status' && m === 'GET') {
      if (!globalThis.__mgrHashLogged) { globalThis.__mgrHashLogged = true; console.info('[221 LUXURY] empreinte du code', JSON.stringify(auth.loginDiagnostic('', process.env.MANAGER_ACCESS_CODE_HASH))); }
      const s = await currentSession(req).catch(e => { if (e.code === 'AUTH_NOT_CONFIGURED') return null; throw e; });
      return send(res, 200, { ok: true, authenticated: Boolean(s), configured: Boolean(process.env.MANAGER_SESSION_SECRET && (process.env.MANAGER_ACCESS_CODE_HASH)), expiresAt: s ? s.exp * 1000 : null });
    }

    const session = await requireSession(req);
    if (m !== 'GET') requireSameOrigin(req);
    const body = ['POST', 'PATCH', 'PUT', 'DELETE'].includes(m) ? await readJson(req, (a === 'products' && (c === 'images' || b === 'import')) || (a === 'site' && b === 'media') ? 5_000_000 : 1_000_000) : {};
    let out;

    if (a === 'health') out = await db.health();
    else if (a === 'overview') out = await overview(query);
    else if (a === 'details') out = await details();
    else if (a === 'activity') out = await activity(query);
    else if (a === 'catalog-summary') out = await catalogSummary();
    else if (a === 'orders' && b === 'test' && m === 'POST') out = await createTestOrder(body);
    else if (a === 'orders' && !b && m === 'GET') out = await listOrders(query);
    else if (a === 'orders' && b && c === 'invoice' && m === 'GET') {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src * data:");
      return res.end(await invoiceHtml(b));
    }
    else if (a === 'orders' && b && m === 'GET') out = await getOrder(b);
    else if (a === 'orders' && b && m === 'PATCH') out = await updateOrder(b, body);
    else if (a === 'carts' && !b && m === 'GET') out = await listCarts();
    else if (a === 'carts' && b && m === 'PATCH') out = await updateCart(b, body);
    else if (a === 'products' && !b && m === 'GET') out = await listProducts();
    else if (a === 'products' && b === 'import' && m === 'POST') out = await importProducts(body);
    else if (a === 'products' && !b && m === 'POST') out = await saveProduct(null, body);
    else if (a === 'products' && b && !c && m === 'PATCH') out = await saveProduct(b, body);
    else if (a === 'products' && b && !c && m === 'DELETE') out = await deleteProduct(b);
    else if (a === 'products' && b && c === 'duplicate' && m === 'POST') out = await duplicateProduct(b);
    else if (a === 'products' && b && c === 'images' && m === 'POST') out = await addImage(b, body);
    else if (a === 'products' && b && c === 'cover' && m === 'POST') out = await setCover(b, body.imageId);
    else if (a === 'products' && b && c === 'images' && m === 'DELETE') out = await removeImage(b, body.imageId);
    else if (a === 'promos' && b && c === 'usage' && m === 'GET') out = await promoUsage(b);
    else if (a === 'commissions' && !b && m === 'GET') out = await listCommissions();
    else if (a === 'commissions' && b && m === 'PATCH') out = await updateCommission(b, body);
    else if (a === 'sections' && b === 'reorder' && m === 'POST') out = await reorderSections(body);
    else if (a === 'sections' && b && c === 'publish' && m === 'POST') out = await publishSection(b, body.publish !== false);
    else if (a === 'sections' && b && c === 'versions' && m === 'GET') out = await sectionVersions(b);
    else if (a === 'site' && b === 'media' && m === 'POST') out = await uploadSiteMedia(body);
    else if (a === 'site' && b && !c && m === 'GET') out = await getSiteDoc(b);
    else if (a === 'site' && b && !c && m === 'PUT') out = await saveSiteDraft(b, body);
    else if (a === 'site' && b && c === 'publish' && m === 'POST') out = await publishSiteDoc(b);
    else if (a === 'site' && b && c === 'discard' && m === 'POST') out = await discardSiteDraft(b);
    else if (a === 'site' && b && c === 'revert' && m === 'POST') out = await revertSiteDoc(b);
    else if (a === 'delivery' && m === 'GET') out = await getDelivery();
    else if (a === 'delivery' && m === 'PUT') out = await putDelivery(body);
    else if (a === 'theme' && !b && m === 'GET') out = await getTheme();
    else if (a === 'theme' && b && m === 'PUT') out = await putTheme(b, body);
    else if (a === 'settings' && !b && m === 'GET') out = await getSettings();
    else if (a === 'counter' && b === 'real' && m === 'GET') { const s = await db.store(); out = { counts: await realCounts(db.rest, s.id), settings: normalizeCounter({}, await getSetting('counter', {})) }; }
    else if (a === 'settings' && b && m === 'PUT') out = await putSettings(b, body);
    else if (a === 'security' && b === 'sessions' && m === 'GET') out = await listSessions(session);
    else if (a === 'security' && b === 'sessions' && m === 'POST') out = await revokeSessions(session, body);
    else if (a === 'security' && b === 'attempts' && m === 'GET') out = await listAttempts();
    else if (a === 'security' && b === 'rotate' && m === 'POST') out = await rotateCode(req, session, body);
    else if (a === 'security' && b === 'supabase' && m === 'GET') out = await supabaseConnection();
    else if (a === 'security' && b === 'supabase-test' && m === 'POST') out = await supabaseTest(session, body);
    else if (RESOURCES[a]) {
      if (!b && m === 'GET') out = await listResource(a, query);
      else if (!b && m === 'POST') out = await createResource(a, body);
      else if (b && m === 'PATCH') out = await updateResource(a, b, body);
      else if (b && m === 'DELETE') out = await deleteResource(a, b);
    }
    if (out === undefined) throw new HttpError(404, 'NOT_FOUND', 'Route inconnue.');
    send(res, 200, { ok: true, data: out });
  } catch (err) {
    sendError(res, err);
  }
}
