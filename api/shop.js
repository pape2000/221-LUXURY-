// 221 LUXURY — API publique du site (/api/shop/*) : configuration, visites, codes promo, commandes, paniers.
// Les montants sont recalculés ici à partir du catalogue enregistré : le navigateur n'est jamais cru sur parole.
import crypto from 'node:crypto';
import { HttpError, send, sendError, readJson, clientIp, routeOf, requireSameOrigin, parseCookies } from './_lib/http.js';
import * as db from './_lib/db.js';
import * as auth from './_lib/auth.js';
import { publicCounter } from './_lib/counter.js';
import { resolveTypography, defaultLayout, ICONS, layoutFonts, googleCssUrl, fontStack, EMPTY, SELECTION_DEFAULTS } from './_lib/site.js';
import { priceLines, evaluatePromo, computeCommission, orderTotals, round } from './_lib/pricing.js';
import { resolveModes, activeModeMap } from './_lib/delivery.js';

const q = db.q;
const sha = v => crypto.createHash('sha256').update(String(v)).digest('hex');
const hits = new Map();

function throttle(req, bucket, max, windowMs) {
  const key = bucket + ':' + clientIp(req);
  const now = Date.now();
  const list = (hits.get(key) || []).filter(t => t > now - windowMs);
  if (list.length >= max) throw new HttpError(429, 'RATE_LIMITED', 'Trop de requêtes, réessayez dans un instant.');
  list.push(now);
  hits.set(key, list);
  if (hits.size > 5000) hits.clear();
}

const cleanText = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
const normPhone = p => String(p || '').replace(/[^\d+]/g, '');

async function settings(storeId, key, fallback) {
  try {
    const rows = await db.rest(`mgr_settings?select=value&store_id=eq.${storeId}&key=eq.${q(key)}&limit=1`);
    return rows?.[0]?.value ?? fallback;
  } catch (e) { if (e.code === 'MIGRATION_PENDING') return fallback; throw e; }
}

export async function deliveryModeList(storeId) {
  const [stored, legacy] = await Promise.all([settings(storeId, 'shipping.modes', null), settings(storeId, 'shipping', null)]);
  return resolveModes(stored, legacy);
}
async function deliveryModes(storeId) {
  return activeModeMap(await deliveryModeList(storeId));
}

function sanitizeLines(lines) {
  if (!Array.isArray(lines) || !lines.length) throw new HttpError(400, 'EMPTY_CART', 'Votre panier est vide.');
  if (lines.length > 50) throw new HttpError(400, 'CART_TOO_LARGE', 'Panier trop volumineux.');
  return lines.map(l => ({
    id: cleanText(l.id, 160), qty: l.qty, size: l.size ? cleanText(l.size, 60) : null, color: l.color ? cleanText(l.color, 60) : null,
    personalization: l.personalization ? cleanText(l.personalization, 80) : null,
    clientUnitPrice: l.unitPrice != null ? Number(l.unitPrice) : null, image: l.image && /^https:\/\//.test(l.image) ? String(l.image).slice(0, 600) : null
  }));
}

async function loadProducts(storeId, lines) {
  const slugs = [...new Set(lines.map(l => l.id))].filter(Boolean);
  if (!slugs.length) return [];
  const list = slugs.map(s => `"${s.replace(/"/g, '')}"`).join(',');
  return db.rest(`products?select=id,slug,name,price,old_price,stock,category,categories,published,personalization,product_variants(size,price,stock),product_colors(name,hex),product_images(storage_path,is_cover,sort_order)&store_id=eq.${storeId}&slug=in.(${q(list)})`);
}

async function findPromo(storeId, code) {
  const c = String(code || '').trim().toUpperCase();
  if (!/^[A-Z0-9_-]{3,32}$/.test(c)) return null;
  const rows = await db.rest(`mgr_promo_codes?select=*&store_id=eq.${storeId}&code=eq.${q(c)}&limit=1`);
  return rows?.[0] || null;
}

async function promoUsage(promo, customerKey) {
  const total = (await db.rest(`mgr_promo_redemptions?select=id&promo_id=eq.${promo.id}&limit=1`, { count: true })).count || 0;
  const byCustomer = customerKey ? (await db.rest(`mgr_promo_redemptions?select=id&promo_id=eq.${promo.id}&customer_key=eq.${customerKey}&limit=1`, { count: true })).count || 0 : 0;
  return { total, byCustomer };
}

// ------------------------------------------------------------ GET /api/shop/config
// Aperçu des brouillons : réservé à une session valide du gestionnaire (même navigateur, même domaine).
async function previewAllowed(req) {
  try {
    const parsed = auth.readSessionToken(parseCookies(req)[auth.COOKIE_NAME]);
    if (!parsed) return false;
    const s = await db.store();
    const rows = await db.rest(`mgr_admin_sessions?select=expires_at,revoked_at&store_id=eq.${s.id}&token_hash=eq.${parsed.tokenHash}&limit=1`);
    const row = rows?.[0];
    return !!row && !row.revoked_at && new Date(row.expires_at) > new Date();
  } catch { return false; }
}

async function siteDocs(storeId, preview) {
  const names = ['layout', 'typography', 'identity', 'selection', 'community'];
  const keys = names.flatMap(n => preview ? [`site.${n}`, `site.${n}.draft`] : [`site.${n}`]);
  let rows = [];
  try { rows = await db.rest(`mgr_settings?select=key,value&store_id=eq.${storeId}&key=in.(${keys.join(',')})`); }
  catch (e) { if (e.code !== 'MIGRATION_PENDING') throw e; }
  const by = Object.fromEntries(rows.map(r => [r.key, r.value]));
  const pick = n => (preview && by[`site.${n}.draft`]) || by[`site.${n}`] || null;
  const layout = pick('layout') || defaultLayout();
  // Polices propres à certaines sections + piles de secours.
  const blockFonts = layoutFonts(layout);
  const fonts = { css: googleCssUrl(blockFonts), stacks: Object.fromEntries(blockFonts.map(id => [id, fontStack(id)])) };
  // Icônes réellement utilisées.
  const icons = {};
  for (const b of layout.blocks || []) for (const it of b.content?.items || []) if (it?.icon && ICONS[it.icon]) icons[it.icon] = ICONS[it.icon][1];
  // Sans document enregistré : réglages par défaut de Sélection et galerie existante « Suivez-nous » telle qu'elle est.
  const selection = await resolveSelection(storeId, pick('selection') || EMPTY.selection());
  const community = { items: (pick('community') || EMPTY.community()).items.filter(x => x.active && x.photo) };
  return { layout, typography: resolveTypography(pick('typography')), identity: pick('identity'), selection, community, fonts, icons, preview: !!preview };
}
// Produits associés aux publications : nom, prix, image et informations ACTUELS du catalogue.
async function resolveSelection(storeId, doc) {
  const items = (doc?.items || []).filter(x => x.active && x.photo);
  const ids = [...new Set(items.map(x => x.product_id).filter(Boolean))];
  let byId = new Map();
  if (ids.length) {
    try {
      const rows = await db.rest(`products?select=id,slug,name,price,old_price,description,category,published,product_images(storage_path,is_cover,sort_order)&store_id=eq.${storeId}&id=in.(${ids.join(',')})`);
      byId = new Map(rows.filter(p => p.published !== false).map(p => {
        const img = (p.product_images || []).sort((a, b) => (b.is_cover - a.is_cover) || a.sort_order - b.sort_order)[0];
        const info = String(p.description || '').replace(/\s+/g, ' ').trim();
        return [p.id, { slug: p.slug, name: p.name, price: Number(p.price) || 0, old_price: p.old_price == null ? null : Number(p.old_price), image: img ? db.publicUrl(img.storage_path) : null, info: info.length > 90 ? info.slice(0, 88).trimEnd() + '…' : (info || p.category || '') }];
      }));
    } catch (e) { if (e.code !== 'MIGRATION_PENDING') throw e; }
  }
  const d = SELECTION_DEFAULTS;
  return {
    eyebrow: doc?.eyebrow ?? d.eyebrow, heading: doc?.heading ?? d.heading, text: doc?.text ?? d.text,
    per_view: { ...d.per_view, ...(doc?.per_view || {}) },
    items: items.map(x => ({ ...x, product: x.product_id ? byId.get(x.product_id) || null : null }))
  };
}

async function config(preview = false) {
  const s = await db.store();
  const modeList = await deliveryModeList(s.id);
  const out = { theme: null, sections: [], labels: {}, categories: [], delivery: activeModeMap(modeList), deliveryModes: modeList.filter(m => m.active).map(({ key, label, description, price, zones }) => ({ key, label, description, price, zones: zones || [] })), seo: null };
  out.site = await siteDocs(s.id, preview);
  try { out.counter = await publicCounter(db.rest, s.id, await settings(s.id, 'counter', null)); } catch { out.counter = null; } // jamais bloquant
  try {
    const [theme, sections, labels, links, cats, seo] = await Promise.all([
      db.rest(`mgr_theme?select=tokens&store_id=eq.${s.id}&scope=eq.public&limit=1`),
      preview
        ? db.rest(`mgr_sections?select=id,template,placement,position,version,title,settings,custom_html,custom_css&store_id=eq.${s.id}&is_active=eq.true&order=placement.asc,position.asc`)
        : db.rest(`mgr_sections?select=id,template,placement,position,version&store_id=eq.${s.id}&is_active=eq.true&is_published=eq.true&order=placement.asc,position.asc`),
      db.rest(`mgr_labels?select=id,text,bg_color,fg_color,style,sort_order&store_id=eq.${s.id}&is_active=eq.true&order=sort_order.asc`),
      db.rest(`mgr_product_labels?select=label_id,products(slug)&store_id=eq.${s.id}`),
      db.rest(`mgr_categories?select=slug,name,description,image_url,sort_order&store_id=eq.${s.id}&is_active=eq.true&order=sort_order.asc`),
      settings(s.id, 'seo', null)
    ]);
    out.theme = theme[0]?.tokens || null;
    out.seo = seo;
    out.categories = cats;
    const labelById = new Map(labels.map(l => [l.id, l]));
    for (const link of links) {
      const l = labelById.get(link.label_id); const slug = link.products?.slug;
      if (l && slug) (out.labels[slug] ||= []).push({ text: l.text, bg: l.bg_color, fg: l.fg_color, style: l.style, order: l.sort_order });
    }
    if (sections.length && preview) {
      out.sections = sections.map(x => ({ id: x.id, placement: x.placement, position: x.position, template: x.template, title: x.title, settings: x.settings, custom_html: x.custom_html, custom_css: x.custom_css }));
    }
    if (sections.length) {
      const versions = await db.rest(`mgr_section_versions?select=section_id,version,snapshot&section_id=in.(${sections.map(x => x.id).join(',')})`);
      const snap = new Map(versions.map(v => [`${v.section_id}:${v.version}`, v.snapshot]));
      if (!preview) out.sections = sections.map(x => ({ id: x.id, placement: x.placement, position: x.position, ...(snap.get(`${x.id}:${x.version}`) || {}) })).filter(x => x.template);
      const productSlugs = new Set();
      for (const x of out.sections) for (const id of (x.settings?.product_slugs || [])) productSlugs.add(id);
      if (productSlugs.size) {
        const prods = await loadProducts(s.id, [...productSlugs].map(id => ({ id })));
        out.products = Object.fromEntries(prods.filter(p => p.published !== false).map(p => {
          const img = (p.product_images || []).sort((a, b) => (b.is_cover - a.is_cover) || a.sort_order - b.sort_order)[0];
          return [p.slug, { slug: p.slug, name: p.name, price: p.price, old_price: p.old_price, image: img ? db.publicUrl(img.storage_path) : null }];
        }));
      }
    }
  } catch (e) { if (e.code !== 'MIGRATION_PENDING') throw e; out.pending = true; }
  return out;
}

// ------------------------------------------------------------ POST /api/shop/visit
async function visit(req, body) {
  throttle(req, 'visit', 30, 60_000);
  const s = await db.store();
  const day = new Date().toISOString().slice(0, 10);
  const rows = await db.rest(`mgr_visits_daily?select=visits,unique_visitors&store_id=eq.${s.id}&day=eq.${day}`);
  const cur = rows[0] || { visits: 0, unique_visitors: 0 };
  await db.rest('mgr_visits_daily?on_conflict=store_id,day', { method: 'POST', prefer: 'resolution=merge-duplicates', body: { store_id: s.id, day, visits: cur.visits + 1, unique_visitors: cur.unique_visitors + (body.firstToday ? 1 : 0) } });
  return { ok: true };
}

// ------------------------------------------------------------ POST /api/shop/promo
async function promo(req, body) {
  throttle(req, 'promo', 20, 60_000);
  const s = await db.store();
  const p = await findPromo(s.id, body.code);
  const lines = sanitizeLines(body.lines);
  const products = await loadProducts(s.id, lines);
  const priced = priceLines(products, lines);
  const customerKey = body.phone ? sha(normPhone(body.phone)) : null;
  const usage = p ? await promoUsage(p, customerKey) : undefined;
  const result = evaluatePromo(p, priced, usage);
  return { ...result, code: p?.code || null, subtotal: priced.subtotal };
}

// ------------------------------------------------------------ POST /api/shop/order
async function order(req, body) {
  throttle(req, 'order', 8, 60_000);
  const s = await db.store();
  return createOrder(s, body, { isTest: body.test === true && process.env.VERCEL_ENV !== 'production' });
}

// Création d'une commande : prix, livraison et réduction toujours recalculés ici.
export async function createOrder(s, body, { isTest = false, emailStatus } = {}) {
  const key = cleanText(body.idempotencyKey, 80);
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(key)) throw new HttpError(400, 'VALIDATION', 'Identifiant de commande invalide.');
  const existing = await db.rest(`mgr_orders?select=id,order_number,total&store_id=eq.${s.id}&idempotency_key=eq.${q(key)}&limit=1`);
  if (existing.length) return { duplicate: true, ...existing[0] }; // double envoi : rien n'est recréé

  const c = body.customer || {};
  const customer = { name: cleanText(c.name, 120), phone: cleanText(c.phone, 40), email: cleanText(c.email, 160) || null, address: cleanText(c.address, 300), city: cleanText(c.city, 120), note: cleanText(c.note, 1000) || null };
  if (customer.name.length < 2 || normPhone(customer.phone).length < 7) throw new HttpError(400, 'VALIDATION', 'Nom et téléphone obligatoires.');
  const modes = await deliveryModes(s.id);
  const mode = modes[body.deliveryMode];
  if (!mode) throw new HttpError(400, 'VALIDATION', 'Mode de livraison invalide.');

  const lines = sanitizeLines(body.lines);
  const products = await loadProducts(s.id, lines);
  const priced = priceLines(products, lines);
  if (!priced.priced.length) throw new HttpError(400, 'NO_VALID_ITEM', 'Aucun article valide dans la commande.');
  // Aucune commande enregistrée avec une option obligatoire manquante ou épuisée.
  const optIssues = priced.issues.filter(i => i.reason === 'OPTION_REQUIRED');
  if (optIssues.length) {
    const what = { color: 'la couleur', size: 'la taille' };
    const msg = optIssues.map(i => i.problems.map(p => p.reason === 'SOLD_OUT' ? `${what[p.option]} choisie de « ${i.name} » n’est plus disponible` : p.reason === 'UNKNOWN' ? `${what[p.option]} de « ${i.name} » n’existe plus` : `choisissez ${what[p.option]} de « ${i.name} »`).join(', ')).join(' ; ');
    throw new HttpError(400, 'OPTION_REQUIRED', `Commande non enregistrée : ${msg}. Retirez l’article du panier puis ajoutez-le à nouveau depuis sa fiche.`, { issues: optIssues });
  }

  const customerKey = sha(normPhone(customer.phone));
  let promoRow = null, discount = 0, promoNote = null;
  if (body.promoCode) {
    promoRow = await findPromo(s.id, body.promoCode);
    const ev = evaluatePromo(promoRow, priced, promoRow ? await promoUsage(promoRow, customerKey) : undefined);
    if (ev.ok) discount = ev.discount; else { promoNote = ev.reason; promoRow = null; }
  }
  const totals = orderTotals({ subtotal: priced.subtotal, shipping: mode.price, discount });
  const clientNumber = cleanText(body.orderNumber, 40);
  const orderNumber = /^221-\d{6,12}$/.test(clientNumber) ? clientNumber : `221-${Date.now().toString().slice(-8)}`;

  let created;
  try {
    [created] = await db.rest('mgr_orders', {
      method: 'POST', prefer: 'return=representation', body: {
        store_id: s.id, order_number: orderNumber, idempotency_key: key, customer_name: customer.name, customer_phone: customer.phone,
        customer_email: customer.email, delivery_address: customer.address, delivery_city: customer.city, delivery_mode: body.deliveryMode,
        delivery_label: mode.label, note: customer.note, subtotal: totals.subtotal, shipping_fee: totals.shipping, discount_amount: totals.discount,
        total: totals.total, promo_code: promoRow?.code || null, is_test: isTest, ...(emailStatus ? { email_status: emailStatus } : {}),
        price_check: { issues: priced.issues, promoRejected: promoNote, clientTotal: body.clientTotal != null ? round(body.clientTotal) : null }
      }
    });
  } catch (e) {
    if (e.code === 'DUPLICATE') {
      const again = await db.rest(`mgr_orders?select=id,order_number,total&store_id=eq.${s.id}&idempotency_key=eq.${q(key)}&limit=1`);
      if (again.length) return { duplicate: true, ...again[0] };
    }
    throw e;
  }
  await db.rest('mgr_order_items', {
    method: 'POST', body: priced.priced.map(l => {
      const img = (l.product.product_images || []).sort((a, b) => (b.is_cover - a.is_cover) || a.sort_order - b.sort_order)[0];
      return {
        order_id: created.id, store_id: s.id, product_id: l.productId, product_slug: l.slug, product_name: l.name,
        image_url: img ? db.publicUrl(img.storage_path) : null, variant_label: [l.colorName || l.color, l.size, l.personalization && `Perso : ${l.personalization}`].filter(Boolean).join(' · ') || null,
        color: l.color, size: l.size, personalization: l.personalization, quantity: l.qty, unit_price: l.unit, line_total: l.total
      };
    })
  });
  await db.rest('mgr_order_events', { method: 'POST', body: { order_id: created.id, store_id: s.id, to_status: 'pending', description: 'Commande reçue depuis le site.' } });
  if (promoRow && discount > 0) {
    await db.rest('mgr_promo_redemptions', { method: 'POST', body: { store_id: s.id, promo_id: promoRow.id, order_id: created.id, customer_key: customerKey, discount_amount: discount } });
    const com = computeCommission(promoRow, totals.subtotal, discount);
    if (com) await db.rest('mgr_commissions', { method: 'POST', body: { store_id: s.id, promo_id: promoRow.id, order_id: created.id, beneficiary_name: promoRow.beneficiary_name, ...com } });
  }
  if (body.cartKey) {
    db.rest(`mgr_abandoned_carts?store_id=eq.${s.id}&cart_key=eq.${q(cleanText(body.cartKey, 80))}`, { method: 'PATCH', body: { recovery_status: 'converted', converted_order_id: created.id } }).catch(() => {});
  }
  db.rest('mgr_activity_log', { method: 'POST', body: { store_id: s.id, actor: 'site', action: 'orders.create', entity: 'orders', entity_id: created.id, description: `Nouvelle commande ${orderNumber} (${totals.total.toLocaleString('fr-FR')} FCFA).` } }).catch(() => {});
  return { id: created.id, order_number: orderNumber, ...totals, priceIssues: priced.issues.length };
}

// ------------------------------------------------------------ POST /api/shop/order-email
async function orderEmail(req, body) {
  throttle(req, 'order-email', 10, 60_000);
  const s = await db.store();
  const status = ['sent', 'failed'].includes(body.status) ? body.status : null;
  const key = cleanText(body.idempotencyKey, 80);
  if (!status || !key) throw new HttpError(400, 'VALIDATION', 'Paramètres invalides.');
  // Seul le statut d'envoi peut être modifié, uniquement depuis « queued ».
  await db.rest(`mgr_orders?store_id=eq.${s.id}&idempotency_key=eq.${q(key)}&email_status=eq.queued`, { method: 'PATCH', body: { email_status: status } });
  return { ok: true };
}

// ------------------------------------------------------------ POST /api/shop/cart
async function cart(req, body) {
  throttle(req, 'cart', 20, 60_000);
  const s = await db.store();
  const key = cleanText(body.cartKey, 80);
  if (!/^[A-Za-z0-9_-]{12,80}$/.test(key)) throw new HttpError(400, 'VALIDATION', 'Panier invalide.');
  const lines = Array.isArray(body.lines) ? sanitizeLines(body.lines) : [];
  let estimated = 0, items = [];
  if (lines.length) {
    const priced = priceLines(await loadProducts(s.id, lines), lines);
    estimated = priced.subtotal;
    items = priced.priced.map(l => ({ slug: l.slug, name: l.name, qty: l.qty, unit: l.unit, color: l.color, size: l.size }));
  }
  const consent = body.consent === true;
  const c = consent ? (body.contact || {}) : {};
  const row = {
    store_id: s.id, cart_key: key, items, estimated_total: estimated, last_activity_at: new Date().toISOString(), contact_consent: consent,
    customer_name: consent ? cleanText(c.name, 120) || null : null, customer_phone: consent ? cleanText(c.phone, 40) || null : null, customer_email: consent ? cleanText(c.email, 160) || null : null
  };
  if (!items.length) {
    await db.rest(`mgr_abandoned_carts?store_id=eq.${s.id}&cart_key=eq.${q(key)}&recovery_status=eq.open`, { method: 'DELETE' });
    return { ok: true, cleared: true };
  }
  await db.rest('mgr_abandoned_carts?on_conflict=store_id,cart_key', { method: 'POST', prefer: 'resolution=merge-duplicates', body: row });
  return { ok: true };
}

export default async function handler(req, res) {
  try {
    const { parts } = routeOf(req);
    const [a] = parts;
    // compteur de visites : rafraîchissement léger (mis en cache 30 s par Vercel)
    if (a === 'counter' && req.method === 'GET') {
      const s = await db.store();
      const c = await publicCounter(db.rest, s.id, await settings(s.id, 'counter', null));
      return send(res, 200, { ok: true, data: c }, { 'Cache-Control': 'public, max-age=0, s-maxage=30, stale-while-revalidate=60' });
    }
    if (a === 'config' && req.method === 'GET') {
      const wantsPreview = new URL(req.url, 'http://x').searchParams.get('preview') === '1';
      if (wantsPreview) {
        const data = await config(await previewAllowed(req));
        return send(res, 200, { ok: true, data }, { 'Cache-Control': 'private, no-store' });
      }
      const data = await config();
      // Cache court : une modification publiée dans le gestionnaire apparaît sur le site en quelques secondes.
      return send(res, 200, { ok: true, data }, { 'Cache-Control': 'public, max-age=0, s-maxage=10, stale-while-revalidate=20' });
    }
    if (req.method !== 'POST') throw new HttpError(405, 'METHOD', 'Méthode non autorisée.');
    requireSameOrigin(req);
    const body = await readJson(req, 200_000);
    let out;
    if (a === 'visit') out = await visit(req, body);
    else if (a === 'promo') out = await promo(req, body);
    else if (a === 'order') out = await order(req, body);
    else if (a === 'order-email') out = await orderEmail(req, body);
    else if (a === 'cart') out = await cart(req, body);
    else throw new HttpError(404, 'NOT_FOUND', 'Route inconnue.');
    send(res, 200, { ok: true, data: out });
  } catch (err) {
    sendError(res, err);
  }
}
