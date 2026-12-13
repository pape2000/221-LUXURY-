// Tests automatiques du gestionnaire v2 : node --test tests/
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { createFakeSupabase } from './fake-supabase.mjs';
import * as auth from '../api/_lib/auth.js';
import * as db from '../api/_lib/db.js';
import { evaluatePromo, priceLines, computeCommission, canTransition, commissionStatusAfter } from '../api/_lib/pricing.js';
import { sanitizeCustomHtml } from '../api/_lib/schema.js';
import adminHandler, { buildOverview } from '../api/admin.js';
import shopHandler from '../api/shop.js';

const TEST_CODE = 'TEST0-CODE1-LOCAL-ONLY9';
process.env.MANAGER_SESSION_SECRET = 'x'.repeat(48);
process.env.MANAGER_ACCESS_CODE_HASH = auth.hashAccessCode(TEST_CODE);
const realFetch = globalThis.fetch;
let fake;

function setup({ migrated = true, configured = true } = {}) {
  fake = createFakeSupabase({ migrated });
  globalThis.fetch = fake.fetch;
  if (configured) { process.env.MANAGER_SUPABASE_EMAIL = 'owner@test.local'; process.env.MANAGER_SUPABASE_PASSWORD = 'test'; }
  else { delete process.env.MANAGER_SUPABASE_EMAIL; delete process.env.MANAGER_SUPABASE_PASSWORD; }
  db._resetForTests(); auth._resetMemoryForTests();
  return fake;
}

async function call(handler, method, route, { body, cookie, ip = '10.0.0.1', origin, query } = {}) {
  const req = Readable.from(body !== undefined ? [Buffer.from(JSON.stringify(body))] : []);
  req.method = method;
  req.url = `/api/x?route=${encodeURIComponent(route)}` + (query ? '&' + new URLSearchParams(query) : '');
  req.headers = { host: 'preview.test', 'x-forwarded-for': ip, 'user-agent': 'Mozilla/5.0 (iPhone) Safari/605', ...(cookie ? { cookie } : {}), ...(origin ? { origin } : {}) };
  const res = { statusCode: 200, headers: {}, body: '', setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, write(c) { this.body += c; }, end(c) { if (c) this.body += c; this.done = true; }, headersSent: false };
  await handler(req, res);
  let json = null; try { json = JSON.parse(res.body); } catch {}
  return { status: res.statusCode, headers: res.headers, json, text: res.body };
}
const admin = (...a) => call(adminHandler, ...a);
const shop = (...a) => call(shopHandler, ...a);
async function login() {
  const r = await admin('POST', 'auth/login', { body: { code: TEST_CODE } });
  assert.equal(r.status, 200, r.text);
  return r.headers['set-cookie'].split(';')[0];
}

beforeEach(() => setup());
process.on('exit', () => { globalThis.fetch = realFetch; });

// ------------------------------------------------------------------ accès par code
test('code : bon code accepté, cookie HttpOnly/Secure/SameSite', async () => {
  const r = await admin('POST', 'auth/login', { body: { code: TEST_CODE.toLowerCase() } });
  assert.equal(r.status, 200);
  const c = r.headers['set-cookie'];
  assert.match(c, /HttpOnly/); assert.match(c, /Secure/); assert.match(c, /SameSite=Strict/); assert.match(c, /Max-Age=43200/);
  assert.ok(!c.includes(TEST_CODE));
  assert.equal(fake.db.mgr_admin_sessions.length, 1, 'session enregistrée');
});

test('code : mauvais code refusé puis verrouillage après 5 essais', async () => {
  for (let i = 0; i < 5; i++) assert.equal((await admin('POST', 'auth/login', { body: { code: 'WRONG-CODE-123' } })).status, 401);
  const locked = await admin('POST', 'auth/login', { body: { code: TEST_CODE } });
  assert.equal(locked.status, 429, 'bloqué même avec le bon code pendant la fenêtre');
  const other = await admin('POST', 'auth/login', { body: { code: TEST_CODE }, ip: '10.9.9.9' });
  assert.equal(other.status, 200, 'une autre adresse IP n’est pas bloquée');
  assert.ok(fake.db.mgr_login_attempts.filter(a => !a.success).length >= 5);
});

test('routes protégées sans session, session falsifiée refusée', async () => {
  assert.equal((await admin('GET', 'overview')).status, 401);
  const cookie = await login();
  const forged = cookie.replace(/.$/, c => (c === 'A' ? 'B' : 'A'));
  assert.equal((await admin('GET', 'details', { cookie: forged })).status, 401);
  assert.equal((await admin('GET', 'details', { cookie })).status, 200);
});

test('session expirée refusée', async () => {
  const { token } = auth.createSessionToken(-1);
  assert.equal(auth.readSessionToken(token), null);
  assert.equal((await admin('GET', 'details', { cookie: `${auth.COOKIE_NAME}=${token}` })).status, 401);
});

test('déconnexion : la session est révoquée côté serveur', async () => {
  const cookie = await login();
  assert.equal((await admin('POST', 'auth/logout', { cookie })).status, 200);
  assert.equal((await admin('GET', 'details', { cookie })).status, 401);
});

test('déconnecter toutes les sessions', async () => {
  const a = await login(); const b = await login();
  await admin('POST', 'security/sessions', { cookie: a, body: { all: true, keepCurrent: true } });
  assert.equal((await admin('GET', 'details', { cookie: a })).status, 200);
  assert.equal((await admin('GET', 'details', { cookie: b })).status, 401);
});

test('renouvellement du code : ancien code invalide, nouveau valide', async () => {
  const cookie = await login();
  assert.equal((await admin('POST', 'security/rotate', { cookie, body: { currentCode: 'FAUX-CODE-000' } })).status, 401);
  const r = await admin('POST', 'security/rotate', { cookie, body: { currentCode: TEST_CODE } });
  assert.equal(r.status, 200);
  const newCode = r.json.data.code;
  assert.match(newCode, /^[A-Z2-9]{5}(-[A-Z2-9]{5}){3}$/);
  assert.ok(!JSON.stringify(fake.db.mgr_settings).includes(newCode), 'jamais stocké en clair');
  assert.equal((await admin('POST', 'auth/login', { body: { code: TEST_CODE }, ip: '10.2.2.2' })).status, 401);
  assert.equal((await admin('POST', 'auth/login', { body: { code: newCode }, ip: '10.2.2.3' })).status, 200);
});

test('requête d’une autre origine refusée (CSRF)', async () => {
  const cookie = await login();
  const r = await admin('POST', 'labels', { cookie, origin: 'https://evil.example', body: { name: 'x', text: 'x' } });
  assert.equal(r.status, 403);
});

test('sans base installée : connexion possible, sections signalées « BLOQUÉ » sans données fictives', async () => {
  setup({ migrated: false, configured: false });
  const cookie = await login();
  const r = await admin('GET', 'overview', { cookie });
  assert.equal(r.status, 503); assert.equal(r.json.code, 'SUPABASE_NOT_CONFIGURED');
  setup({ migrated: false, configured: true });
  const c2 = await login();
  const r2 = await admin('GET', 'orders', { cookie: c2 });
  assert.equal(r2.json.code, 'MIGRATION_PENDING');
});

// ------------------------------------------------------------------ calculs
const PRODUCTS = [
  { id: 'p1', slug: 'chaine', name: 'Chaîne', price: 45000, categories: ['chaines'], published: true, product_variants: [{ size: '50 cm', price: 50000 }, { size: '45 cm', price: 45000 }] },
  { id: 'p2', slug: 'bague', name: 'Bague', price: 20000, category: 'bagues', published: true, personalization: { enabled: true, tiers: [{ letters: 3, price: 25000 }] } }
];
test('prix recalculés côté serveur (variante, personnalisation, prix client ignoré)', () => {
  const r = priceLines(PRODUCTS, [{ id: 'chaine', qty: 2, size: '50 cm', clientUnitPrice: 1 }, { id: 'bague', qty: 1, personalization: 'ABC' }, { id: 'inconnu', qty: 1 }]);
  assert.equal(r.subtotal, 125000);
  assert.ok(r.issues.some(i => i.reason === 'CLIENT_PRICE_MISMATCH'));
  assert.ok(r.issues.some(i => i.reason === 'PRODUCT_NOT_FOUND'));
});
test('codes promo : expiration, limites, minimum, ciblage, plafond', () => {
  const priced = priceLines(PRODUCTS, [{ id: 'chaine', qty: 1 }, { id: 'bague', qty: 1 }]);
  const base = { is_active: true, discount_type: 'percent', discount_value: 10, product_ids: [], category_slugs: [] };
  assert.equal(evaluatePromo(base, priced).discount, 6500);
  assert.equal(evaluatePromo({ ...base, expires_at: '2020-01-01' }, priced).reason, 'EXPIRED');
  assert.equal(evaluatePromo({ ...base, starts_at: '2999-01-01' }, priced).reason, 'NOT_STARTED');
  assert.equal(evaluatePromo({ ...base, max_uses: 3 }, priced, { total: 3, byCustomer: 0 }).reason, 'MAX_USES');
  assert.equal(evaluatePromo({ ...base, max_uses_per_customer: 1 }, priced, { total: 0, byCustomer: 1 }).reason, 'MAX_PER_CUSTOMER');
  assert.equal(evaluatePromo({ ...base, min_order_amount: 100000 }, priced).reason, 'MIN_AMOUNT');
  assert.equal(evaluatePromo({ ...base, category_slugs: ['bagues'] }, priced).discount, 2000);
  assert.equal(evaluatePromo({ ...base, discount_type: 'fixed', discount_value: 999999 }, priced).discount, 65000, 'jamais plus que le panier');
  assert.equal(evaluatePromo({ ...base, is_active: false }, priced).reason, 'INACTIVE');
});
test('commissions : calcul, annulation, pas de validation après remboursement', () => {
  assert.deepEqual(computeCommission({ commission_type: 'percent', commission_value: 5 }, 65000, 6500).amount, 2925);
  assert.equal(computeCommission({ commission_type: 'fixed', commission_value: 3000 }, 65000, 0).amount, 3000);
  assert.equal(computeCommission({}, 65000, 0), null);
  assert.equal(commissionStatusAfter({ status: 'cancelled' }, 'pending'), 'cancelled');
  assert.equal(commissionStatusAfter({ status: 'completed', payment_status: 'refunded' }, 'validated'), 'cancelled');
  assert.equal(commissionStatusAfter({ status: 'completed' }, 'pending'), 'validated');
  assert.equal(commissionStatusAfter({ status: 'cancelled' }, 'paid'), 'paid');
});
test('transitions de statut de commande', () => {
  assert.ok(canTransition('pending', 'confirmed')); assert.ok(!canTransition('completed', 'pending')); assert.ok(!canTransition('cancelled', 'confirmed'));
});
test('HTML personnalisé nettoyé', () => {
  const out = sanitizeCustomHtml('<p onclick="x()">ok</p><script>alert(1)</script><a href="javascript:alert(1)">l</a><iframe src="//x"></iframe>');
  assert.ok(!/script|onclick|javascript:|iframe/i.test(out)); assert.match(out, /<p>ok<\/p>/);
});
test('statistiques : agrégation réelle, aucune donnée inventée', () => {
  const now = new Date('2026-12-09T12:00:00Z');
  const o = buildOverview({ period: 'day', now, carts: 0, visits: [], orders: [], items: [] });
  assert.equal(o.visits.today, 0); assert.equal(o.sales.conversionRate, null); assert.equal(o.topProducts.length, 0);
  const data = buildOverview({ period: 'day', now, carts: 2,
    visits: [{ day: '2026-12-09', visits: 40 }, { day: '2026-12-08', visits: 60 }, { day: '2026-11-15', visits: 50 }],
    orders: [{ id: 'a', created_at: '2026-12-09T10:00:00Z', total: 10000, status: 'completed' }, { id: 'b', created_at: '2026-12-08T10:00:00Z', total: 5000, status: 'pending' }, { id: 'c', created_at: '2026-12-08T11:00:00Z', total: 9999, status: 'cancelled' }],
    items: [{ order_id: 'a', product_id: 'p1', product_name: 'A', quantity: 3, line_total: 9000 }, { order_id: 'b', product_id: 'p2', product_name: 'B', quantity: 1, line_total: 5000 }, { order_id: 'c', product_id: 'p3', product_name: 'C', quantity: 9, line_total: 9999 }] });
  assert.equal(data.visits.today, 40); assert.equal(data.visits.week, 100); assert.equal(data.visits.month, 100); assert.equal(data.visits.trend, 100);
  assert.equal(data.sales.total, 3); assert.equal(data.sales.revenue, 10000); assert.equal(data.sales.pipeline, 15000);
  assert.deepEqual(data.topProducts.map(t => t.name), ['A', 'B'], 'commande annulée exclue du classement');
  assert.equal(data.series.orders.reduce((a, b) => a + b, 0), 2);
});

// ------------------------------------------------------------------ commandes de bout en bout (faux Supabase)
function seedCatalog() {
  const s = fake.db.stores[0].id;
  fake.db.products.push({ id: 'aaaaaaaa-0000-0000-0000-000000000001', store_id: s, slug: 'chaine', name: 'Chaîne', price: 45000, published: true, categories: ['chaines'] });
  fake.db.product_variants.push({ id: 'v1', product_id: 'aaaaaaaa-0000-0000-0000-000000000001', size: '50 cm', price: 50000, sort_order: 1 }, { id: 'v0', product_id: 'aaaaaaaa-0000-0000-0000-000000000001', size: '45 cm', price: 45000, sort_order: 0 });
}
const ORDER = (extra = {}) => ({ idempotencyKey: 'o12345678abcd', orderNumber: '221-12345678', customer: { name: 'Awa Test', phone: '+221 77 000 00 00', address: 'Rue 1', city: 'Dakar' }, deliveryMode: 'dakar', lines: [{ id: 'chaine', qty: 2, size: '50 cm', unitPrice: 1 }], clientTotal: 3, test: true, ...extra });

test('commande : enregistrée en base avec montants serveur, doublon ignoré', async () => {
  seedCatalog();
  const r = await shop('POST', 'order', { body: ORDER() });
  assert.equal(r.status, 200, r.text);
  assert.equal(r.json.data.total, 102000); // 2 × 50 000 + 2 000 livraison
  assert.equal(fake.db.mgr_orders.length, 1);
  assert.equal(fake.db.mgr_orders[0].price_check.issues[0].reason, 'CLIENT_PRICE_MISMATCH');
  assert.equal(fake.db.mgr_order_items[0].unit_price, 50000);
  const again = await shop('POST', 'order', { body: ORDER() });
  assert.equal(again.json.data.duplicate, true);
  assert.equal(fake.db.mgr_orders.length, 1, 'pas de commande dupliquée');
});

test('commande avec code ambassadeur : réduction + commission unique, annulation => commission annulée', async () => {
  seedCatalog();
  const s = fake.db.stores[0].id;
  fake.db.mgr_promo_codes = [{ id: 'bbbbbbbb-0000-0000-0000-000000000001', store_id: s, code: 'AWA10', is_active: true, discount_type: 'percent', discount_value: 10, product_ids: [], category_slugs: [], min_order_amount: 0, commission_type: 'percent', commission_value: 5, beneficiary_name: 'Awa' }];
  const r = await shop('POST', 'order', { body: ORDER({ promoCode: 'awa10' }) });
  assert.equal(r.json.data.discount, 10000); assert.equal(r.json.data.total, 92000);
  assert.equal(fake.db.mgr_commissions.length, 1); assert.equal(fake.db.mgr_commissions[0].amount, 4500);
  const cookie = await login();
  const id = fake.db.mgr_orders[0].id;
  const up = await admin('PATCH', 'orders/' + id, { cookie, body: { status: 'cancelled' } });
  assert.equal(up.status, 200, up.text);
  assert.equal(fake.db.mgr_commissions[0].status, 'cancelled');
  assert.ok(fake.db.mgr_order_events.some(e => e.to_status === 'cancelled'), 'historique enregistré');
  const bad = await admin('PATCH', 'orders/' + id, { cookie, body: { status: 'confirmed' } });
  assert.equal(bad.status, 409, 'une commande annulée ne peut pas être reconfirmée');
});

test('code promo expiré refusé côté serveur', async () => {
  seedCatalog();
  fake.db.mgr_promo_codes = [{ id: 'bbbbbbbb-0000-0000-0000-000000000002', store_id: fake.db.stores[0].id, code: 'OLD', is_active: true, discount_type: 'fixed', discount_value: 5000, expires_at: '2025-01-01T00:00:00Z', product_ids: [], category_slugs: [] }];
  const v = await shop('POST', 'promo', { body: { code: 'OLD', lines: [{ id: 'chaine', qty: 1 }] } });
  assert.equal(v.json.data.ok, false); assert.equal(v.json.data.reason, 'EXPIRED');
  const r = await shop('POST', 'order', { body: ORDER({ promoCode: 'OLD' }) });
  assert.equal(r.json.data.discount, 0);
});

test('statut d’envoi de l’e-mail suivi sans toucher au reste', async () => {
  seedCatalog();
  await shop('POST', 'order', { body: ORDER() });
  await shop('POST', 'order-email', { body: { idempotencyKey: 'o12345678abcd', status: 'failed' } });
  assert.equal(fake.db.mgr_orders[0].email_status, 'failed');
  await shop('POST', 'order-email', { body: { idempotencyKey: 'o12345678abcd', status: 'sent' } });
  assert.equal(fake.db.mgr_orders[0].email_status, 'failed', 'statut final non réécrit');
});

test('panier abandonné : sans consentement aucune coordonnée enregistrée', async () => {
  seedCatalog();
  await shop('POST', 'cart', { body: { cartKey: 'cabcdef1234567', lines: [{ id: 'chaine', qty: 1 }], consent: false, contact: { phone: '770000000' } } });
  assert.equal(fake.db.mgr_abandoned_carts[0].customer_phone, null);
  assert.equal(fake.db.mgr_abandoned_carts[0].estimated_total, 45000);
  await shop('POST', 'cart', { body: { cartKey: 'cabcdef1234567', lines: [{ id: 'chaine', qty: 1 }], consent: true, contact: { phone: '770000000' } } });
  assert.equal(fake.db.mgr_abandoned_carts.length, 1);
  assert.equal(fake.db.mgr_abandoned_carts[0].customer_phone, '770000000');
});

test('sections : publication versionnée, seules les sections publiées et actives sont exposées', async () => {
  const cookie = await login();
  const c = await admin('POST', 'sections', { cookie, body: { template: 'custom', title: 'Bloc', custom_html: '<p>Hi</p><script>x</script>', settings: {}, placement: 'home_bottom', is_active: true } });
  assert.equal(c.status, 200, c.text);
  assert.ok(!c.json.data.custom_html.includes('script'));
  let cfg = await shop('GET', 'config');
  assert.equal(cfg.json.data.sections.length, 0, 'brouillon non publié invisible');
  const p = await admin('POST', `sections/${c.json.data.id}/publish`, { cookie, body: {} });
  assert.equal(p.json.data.version, 1);
  cfg = await shop('GET', 'config');
  assert.equal(cfg.json.data.sections.length, 1);
  await admin('PATCH', 'sections/' + c.json.data.id, { cookie, body: { is_active: false } });
  cfg = await shop('GET', 'config');
  assert.equal(cfg.json.data.sections.length, 0, 'section masquée retirée');
});

test('personnalisation : couleurs site et gestionnaire indépendantes et persistantes', async () => {
  const cookie = await login();
  await admin('PUT', 'theme/public', { cookie, body: { tokens: { primary: '#123456' } } });
  await admin('PUT', 'theme/manager', { cookie, body: { tokens: { primary: '#abcdef' } } });
  const t = await admin('GET', 'theme', { cookie });
  assert.equal(t.json.data.public.primary, '#123456'); assert.equal(t.json.data.manager.primary, '#abcdef');
  assert.equal((await admin('PUT', 'theme/public', { cookie, body: { tokens: { primary: 'red;}' } } })).status, 400);
  const cfg = await shop('GET', 'config');
  assert.equal(cfg.json.data.theme.primary, '#123456');
});

test('catégorie utilisée par un produit : suppression bloquée', async () => {
  seedCatalog();
  const cookie = await login();
  const c = await admin('POST', 'categories', { cookie, body: { name: 'Chaînes' } });
  assert.equal(c.json.data.slug, 'chaines');
  const d = await admin('DELETE', 'categories/' + c.json.data.id, { cookie });
  assert.equal(d.status, 409); assert.equal(d.json.code, 'CATEGORY_IN_USE');
});

test('journal d’activité alimenté', async () => {
  const cookie = await login();
  await admin('POST', 'labels', { cookie, body: { name: 'Nouveau', text: 'Nouveau' } });
  const log = await admin('GET', 'activity', { cookie });
  assert.ok(log.json.data.some(l => l.action === 'labels.create'));
  assert.ok(log.json.data.some(l => l.action === 'security.login'));
});

test('données existantes : catégories, couleurs et tailles lues depuis les produits, sans duplication', async () => {
  const s = fake.db.stores[0].id;
  fake.db.products.push({ id: 'aaaaaaaa-0000-0000-0000-0000000000a1', store_id: s, slug: 'a', name: 'A', price: 1, category: 'Chaînes', categories: ['Chaînes', 'Nouveau'] },
    { id: 'aaaaaaaa-0000-0000-0000-0000000000a2', store_id: s, slug: 'b', name: 'B', price: 1, categories: ['Chaînes'] });
  fake.db.product_colors.push({ product_id: 'aaaaaaaa-0000-0000-0000-0000000000a1', name: 'Or', hex: '#D4AF37' }, { product_id: 'aaaaaaaa-0000-0000-0000-0000000000a2', name: 'Or', hex: '#d4af37' });
  fake.db.product_variants.push({ product_id: 'aaaaaaaa-0000-0000-0000-0000000000a1', size: '50 cm', price: 10 }, { product_id: 'aaaaaaaa-0000-0000-0000-0000000000a2', size: '50 CM', price: 20 });
  const cookie = await login();
  const before = fake.db.products.length;
  const r = await admin('GET', 'catalog-summary', { cookie });
  assert.equal(r.status, 200, r.text);
  const d = r.json.data;
  assert.deepEqual(d.categories.map(c => [c.slug, c.products]), [['chaines', 2], ['nouveau', 1]]);
  assert.equal(d.colors.length, 1); assert.equal(d.colors[0].products, 2);
  assert.equal(d.sizes.length, 1); assert.equal(d.sizes[0].minPrice, 10); assert.equal(d.sizes[0].maxPrice, 20);
  assert.equal(fake.db.products.length, before, 'aucune écriture');
});

test('identifiants Supabase refusés : le gestionnaire reste accessible, diagnostic masqué, pas de boucle', async () => {
  setup();
  let tokenCalls = 0;
  const inner = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (String(url).includes('/auth/v1/token')) { tokenCalls++; return new Response(JSON.stringify({ error_code: 'invalid_credentials' }), { status: 400 }); }
    return inner(url, init);
  };
  process.env.MANAGER_SUPABASE_EMAIL = ' Owner@Test.local\n';
  process.env.MANAGER_SUPABASE_PASSWORD = 'secret-value\n';
  const r = await admin('POST', 'auth/login', { body: { code: TEST_CODE } });
  assert.equal(r.status, 200, 'connexion au gestionnaire possible malgré le refus Supabase');
  const cookie = r.headers['set-cookie'].split(';')[0];
  const h = await admin('GET', 'health', { cookie });
  assert.equal(h.json.data.database, 'SUPABASE_AUTH_FAILED');
  assert.equal(h.json.data.credentials.email, 'o***@test.local');
  assert.equal(h.json.data.credentials.emailHadSpacesOrCaps, true);
  assert.equal(h.json.data.credentials.passwordHadTrailingNewline, true);
  assert.ok(!JSON.stringify(h.json).includes('secret-value'), 'mot de passe jamais exposé');
  const before = tokenCalls;
  await admin('GET', 'orders', { cookie }); await admin('GET', 'orders', { cookie });
  assert.equal(tokenCalls, before, 'pas de nouvelle tentative pendant 60 s');
  globalThis.fetch = inner;
});

test('test du mot de passe Supabase : jamais stocké ni renvoyé, limité à 5 essais', async () => {
  setup();
  const cookie = await login();
  const inner = globalThis.fetch;
  let lastBody = null;
  globalThis.fetch = async (url, init) => {
    if (String(url).includes('/auth/v1/token')) { lastBody = init.body; const good = JSON.parse(init.body).password === 'bon-mot-de-passe'; return new Response(JSON.stringify(good ? { access_token: 't', expires_in: 3600, user: { id: 'u' } } : { error_code: 'invalid_credentials' }), { status: good ? 200 : 400 }); }
    if (String(url).includes('/auth/v1/logout')) return new Response('{}');
    return inner(url, init);
  };
  const bad = await admin('POST', 'security/supabase-test', { cookie, body: { password: 'mauvais-mdp' } });
  assert.equal(bad.json.data.ok, false); assert.equal(bad.json.data.reason, 'invalid_credentials');
  const good = await admin('POST', 'security/supabase-test', { cookie, body: { password: 'bon-mot-de-passe' } });
  assert.equal(good.json.data.ok, true);
  assert.ok(!JSON.stringify(good.json).includes('bon-mot-de-passe'));
  assert.ok(!JSON.stringify(fake.db).includes('bon-mot-de-passe'), 'rien en base');
  for (let i = 0; i < 3; i++) await admin('POST', 'security/supabase-test', { cookie, body: { password: 'xxxxxxx' } });
  assert.equal((await admin('POST', 'security/supabase-test', { cookie, body: { password: 'xxxxxxx' } })).status, 429);
  assert.equal((await admin('POST', 'security/supabase-test', { body: { password: 'xxxxxxx' } })).status, 401, 'session obligatoire');
  globalThis.fetch = inner;
  assert.ok(lastBody);
});

// ------------------------------------------------------------------ nouvelle mission
test('commande de test : créée isolée, confirmée, statut persistant et historique', async () => {
  seedCatalog();
  const cookie = await login();
  const t = await admin('POST', 'orders/test', { cookie, body: {} });
  assert.equal(t.status, 200, t.text);
  const o = fake.db.mgr_orders[0];
  assert.equal(o.is_test, true); assert.equal(o.email_status, 'skipped');
  assert.equal(o.total, 45000 + 2000, 'prix serveur (taille disponible choisie : 45 cm) + premier mode actif');
  const real = await admin('GET', 'orders', { cookie });
  assert.equal(real.json.data.length, 0, 'masquée de la liste des vraies commandes');
  const only = await admin('GET', 'orders', { cookie, query: { test: 'only' } });
  assert.equal(only.json.data.length, 1, 'visible dans le filtre « Commandes de test »');
  const up = await admin('PATCH', 'orders/' + o.id, { cookie, body: { status: 'confirmed' } });
  assert.equal(up.status, 200, up.text); assert.equal(up.json.data.status, 'confirmed');
  const again = await admin('GET', 'orders/' + o.id, { cookie });
  assert.equal(again.json.data.status, 'confirmed', 'le statut relu depuis la base est confirmé (persistant)');
  assert.ok(fake.db.mgr_order_events.some(e => e.order_id === o.id && e.to_status === 'confirmed'), 'historique');
});

test('commandes : filtre par période sur les vraies dates (début inclus, fin exclue)', async () => {
  const cookie = await login();
  const s = fake.db.stores[0].id;
  const mk = (n, d) => ({ id: 'o' + n, store_id: s, order_number: 'N' + n, created_at: d, customer_name: 'C', total: 1, status: 'pending', is_test: false });
  fake.db.mgr_orders = [mk(1, '2026-12-08T23:59:59.000Z'), mk(2, '2026-12-09T00:00:00.000Z'), mk(3, '2026-12-09T18:00:00.000Z'), mk(4, '2026-12-10T00:00:00.000Z')];
  const r = await admin('GET', 'orders', { cookie, query: { from: '2026-12-09T00:00:00.000Z', to: '2026-12-10T00:00:00.000Z' } });
  assert.deepEqual(r.json.data.map(o => o.id).sort(), ['o2', 'o3']);
  const day = await admin('GET', 'orders', { cookie, query: { from: '2026-12-09', to: '2026-12-09' } });
  assert.deepEqual(day.json.data.map(o => o.id).sort(), ['o2', 'o3'], 'date seule = journée entière');
  const bad = await admin('GET', 'orders', { cookie, query: { from: '2026-12-10', to: '2026-12-01' } });
  assert.equal(bad.status, 400);
  const all = await admin('GET', 'orders', { cookie });
  assert.equal(all.json.data.length, 4, 'sans période : toutes les commandes');
});

test('produit ajouté : visible par défaut, couleurs et tailles enregistrées', async () => {
  seedCatalog();
  const cookie = await login();
  const r = await admin('POST', 'products', { cookie, body: { name: 'Bague test', price: 12000, variants: [{ size: '52', price: 12000, stock: 2 }], colors: [{ name: 'Argent', hex: '#c0c0c0' }] } });
  assert.equal(r.status, 200, r.text);
  const p = fake.db.products.find(x => x.name === 'Bague test');
  assert.equal(p.published, true);
  assert.equal(fake.db.product_variants.filter(v => v.product_id === p.id).length, 1);
  assert.equal(fake.db.product_colors.filter(c => c.product_id === p.id)[0].name, 'Argent');
});

test('import : pas de doublon, existants ignorés sans accord, mis à jour avec accord', async () => {
  seedCatalog();
  const cookie = await login();
  const items = [{ name: 'Chaîne', slug: 'chaine', price: 1 }, { name: 'Nouveau bracelet', price: 9000, variants: [{ size: 'M', price: 9000, stock: 1 }] }, { name: 'Nouveau bracelet', price: 9000 }, { name: '', price: 5 }];
  const r = await admin('POST', 'products/import', { cookie, body: { items } });
  assert.equal(r.status, 200, r.text);
  assert.equal(r.json.data.created, 1); assert.equal(r.json.data.skipped, 2); assert.equal(r.json.data.duplicates.length, 1); assert.equal(r.json.data.errors.length, 1);
  assert.equal(fake.db.products.find(p => p.slug === 'chaine').price, 45000, 'produit existant non écrasé');
  assert.equal(fake.db.products.filter(p => p.name === 'Nouveau bracelet').length, 1, 'aucun doublon');
  const u = await admin('POST', 'products/import', { cookie, body: { items: [{ name: 'Chaîne', slug: 'chaine', price: 46000 }], updateExisting: true } });
  assert.equal(u.json.data.updated, 1);
  assert.equal(fake.db.products.find(p => p.slug === 'chaine').price, 46000);
  assert.equal(fake.db.product_variants.filter(v => v.product_id === 'aaaaaaaa-0000-0000-0000-000000000001').length, 2, 'tailles existantes conservées');
});

test('livraison : modes du site par défaut, ajout/modification/désactivation, synchronisés et utilisés par la commande', async () => {
  seedCatalog();
  const cookie = await login();
  const g = await admin('GET', 'delivery', { cookie });
  assert.equal(g.json.data.saved, false); assert.equal(g.json.data.modes.length, 3);
  const bad = await admin('PUT', 'delivery', { cookie, body: { modes: [{ label: 'X', price: -1 }] } });
  assert.equal(bad.status, 400);
  const modes = [...g.json.data.modes.map(m => m.key === 'banlieue' ? { ...m, active: false } : m), { label: 'Express test', description: 'Sous 3 h', price: 5000, zones: ['Dakar'], active: true }];
  const p = await admin('PUT', 'delivery', { cookie, body: { modes } });
  assert.equal(p.status, 200, p.text);
  const cfg = await shop('GET', 'config');
  const keys = cfg.json.data.deliveryModes.map(m => m.key);
  assert.ok(keys.includes('express-test')); assert.ok(!keys.includes('banlieue'), 'mode désactivé non proposé');
  const o = await shop('POST', 'order', { body: ORDER({ deliveryMode: 'express-test' }) });
  assert.equal(o.json.data.total, 100000 + 5000, 'tarif recalculé côté serveur');
  const d = await admin('PUT', 'delivery', { cookie, body: { modes: modes.filter(m => m.label !== 'Express test') } });
  assert.equal(d.status, 200);
  assert.ok(!(await shop('GET', 'config')).json.data.deliveryModes.some(m => m.key === 'express-test'), 'mode supprimé retiré du site');
});

// ------------------------------------------------------------------ documents du site (accueil, polices, identité)
test('mise en page : défaut du site, brouillon, publication, version précédente, annulation', async () => {
  const cookie = await login();
  const g = await admin('GET', 'site/layout', { cookie });
  assert.equal(g.status, 200, g.text);
  const ids = g.json.data.draft.blocks.map(b => b.id);
  assert.deepEqual(ids.slice(0, 3), ['hero', 'strip', 'collections']);
  assert.equal(ids.indexOf('pourquoi'), ids.indexOf('communaute') + 1, '« Pourquoi nous choisir ? » après les artistes');
  assert.equal(ids.at(-1), 'livraison', 'livraison juste avant le pied de page');
  assert.equal(g.json.data.draft.blocks.find(b => b.id === 'selection').visible, false, 'doublon désactivé par défaut');
  // brouillon : désactivation d'une section sans perte de contenu + ordre modifié
  const blocks = g.json.data.draft.blocks.map(b => b.id === 'communaute' ? { ...b, visible: false } : b.id === 'collections' ? { ...b, content: { heading: 'Nos univers' } } : b);
  [blocks[2], blocks[3]] = [blocks[3], blocks[2]];
  const p = await admin('PUT', 'site/layout', { cookie, body: { value: { blocks } } });
  assert.equal(p.status, 200, p.text);
  assert.equal(p.json.data.hasUnpublished, true);
  // le site public ne voit pas le brouillon
  let cfg = (await shop('GET', 'config')).json.data.site;
  assert.equal(cfg.layout.blocks.find(b => b.id === 'communaute').visible, true, 'brouillon invisible sur le site');
  // publication
  const pub = await admin('POST', 'site/layout/publish', { cookie, body: {} });
  assert.equal(pub.json.data.hasUnpublished, false);
  cfg = (await shop('GET', 'config')).json.data.site;
  assert.equal(cfg.layout.blocks.find(b => b.id === 'communaute').visible, false, 'section désactivée après publication');
  assert.equal(cfg.layout.blocks[2].id, 'nouveautes');
  assert.equal(cfg.layout.blocks.find(b => b.id === 'collections').content.heading, 'Nos univers');
  // réactivation : la section revient avec ses informations
  const re = cfg.layout.blocks.map(b => b.id === 'communaute' ? { ...b, visible: true } : b);
  await admin('PUT', 'site/layout', { cookie, body: { value: { blocks: re } } });
  await admin('POST', 'site/layout/publish', { cookie, body: {} });
  cfg = (await shop('GET', 'config')).json.data.site;
  assert.equal(cfg.layout.blocks.find(b => b.id === 'communaute').visible, true);
  assert.equal(cfg.layout.blocks.find(b => b.id === 'collections').content.heading, 'Nos univers', 'contenu conservé');
  // version précédente puis annulation
  const rv = await admin('POST', 'site/layout/revert', { cookie, body: {} });
  assert.equal(rv.json.data.draft.blocks.find(b => b.id === 'communaute').visible, false, 'version précédente dans le brouillon');
  const ds = await admin('POST', 'site/layout/discard', { cookie, body: {} });
  assert.equal(ds.json.data.draft.blocks.find(b => b.id === 'communaute').visible, true, 'brouillon annulé');
  assert.ok(fake.db.mgr_activity_log.some(l => l.action === 'site.layout.publish'));
});

test('mise en page : validation (section inconnue, lien dangereux, artiste non validé, sections jamais perdues)', async () => {
  const cookie = await login();
  assert.equal((await admin('PUT', 'site/layout', { cookie, body: { value: { blocks: [{ id: 'inconnue' }] } } })).status, 400);
  assert.equal((await admin('PUT', 'site/layout', { cookie, body: { value: { blocks: [{ id: 'hero', content: { button_link: 'javascript:alert(1)' } }] } } })).status, 400);
  const art = { id: 'pourquoi', visible: true, content: { artists: [{ name: 'Artiste test', photo: 'https://x.test/a.jpg', active: true, validated: false }] } };
  const r = await admin('PUT', 'site/layout', { cookie, body: { value: { blocks: [art] } } });
  assert.equal(r.status, 400); assert.match(r.json.message, /validées par vous/);
  art.content.artists[0].validated = true;
  const ok = await admin('PUT', 'site/layout', { cookie, body: { value: { blocks: [art] } } });
  assert.equal(ok.status, 200, ok.text);
  const b = ok.json.data.draft.blocks;
  assert.equal(b.length, 13, 'toutes les sections intégrées sont conservées');
  assert.equal(b.find(x => x.id === 'collections').visible, true, 'section absente => remise à sa place, visibilité par défaut');
  assert.deepEqual(b.map(x => x.id).slice(-3), ['pourquoi', 'newsletter', 'livraison']);
  assert.equal(b.find(x => x.id === 'pourquoi').content.artists[0].name, 'Artiste test');
});

test('polices : catalogue fermé, zones indépendantes, variables et polices de secours', async () => {
  const cookie = await login();
  const g = await admin('GET', 'site/typography', { cookie });
  assert.ok(g.json.data.fonts.length >= 30); assert.equal(g.json.data.zones.length, 9);
  assert.equal((await admin('PUT', 'site/typography', { cookie, body: { value: { global: 'comic-sans' } } })).status, 400);
  const v = { global: 'inter', zones: { headings: 'playfair-display', prices: 'space-grotesk' } };
  await admin('PUT', 'site/typography', { cookie, body: { value: v } });
  assert.equal((await shop('GET', 'config')).json.data.site.typography, null, 'brouillon non publié');
  await admin('POST', 'site/typography/publish', { cookie, body: {} });
  const t = (await shop('GET', 'config')).json.data.site.typography;
  assert.match(t.vars['--lux-font-global'], /^'Inter', .*sans-serif$/);
  assert.match(t.vars['--lux-font-headings'], /^'Playfair Display', .*serif$/);
  assert.ok(!('--lux-font-paragraphs' in t.vars), 'zone non réglée : hérite');
  assert.match(t.css, /^https:\/\/fonts\.googleapis\.com\/css2\?family=Inter.*display=swap$/);
  const again = await admin('GET', 'site/typography', { cookie });
  assert.equal(again.json.data.draft.zones.headings, 'playfair-display', 'réglage retrouvé après actualisation');
});

test('identité : validation, publication, image envoyée au stockage, SVG refusé', async () => {
  const cookie = await login();
  assert.equal((await admin('PUT', 'site/identity', { cookie, body: { value: { logo_url: 'http://insecure.test/l.png' } } })).status, 400);
  const png = 'data:image/png;base64,' + Buffer.from('fakepng').toString('base64');
  const up = await admin('POST', 'site/media', { cookie, body: { dataUrl: png, kind: 'logo' } });
  assert.equal(up.status, 200, up.text); assert.match(up.json.data.url, /^https:\/\/.+\/storage\/v1\/object\/public\/.+\/site\/logo\/.+\.png$/);
  assert.equal((await admin('POST', 'site/media', { cookie, body: { dataUrl: 'data:image/svg+xml;base64,PHN2Zz4=', kind: 'logo' } })).status, 400);
  await admin('PUT', 'site/identity', { cookie, body: { value: { site_name: 'Maison 221', logo_url: up.json.data.url, slogan: 'Le luxe', announcements: ['Annonce A', ' '] } } });
  await admin('POST', 'site/identity/publish', { cookie, body: {} });
  const id = (await shop('GET', 'config')).json.data.site.identity;
  assert.equal(id.site_name, 'Maison 221'); assert.equal(id.logo_url, up.json.data.url); assert.deepEqual(id.announcements, ['Annonce A']);
  assert.equal((await admin('GET', 'site/inconnu', { cookie })).status, 404);
});

test('aperçu des brouillons : réservé à une session valide, jamais mis en cache', async () => {
  const cookie = await login();
  await admin('PUT', 'site/identity', { cookie, body: { value: { site_name: 'Brouillon secret' } } });
  const anon = await shop('GET', 'config', { query: { preview: '1' } });
  assert.equal(anon.json.data.site.preview, false); assert.equal(anon.json.data.site.identity, null, 'visiteur : version publiée');
  assert.match(anon.headers['cache-control'], /no-store/);
  const me = await shop('GET', 'config', { cookie, query: { preview: '1' } });
  assert.equal(me.json.data.site.preview, true); assert.equal(me.json.data.site.identity.site_name, 'Brouillon secret');
  await admin('POST', 'auth/logout', { cookie, body: {} });
  const after = await shop('GET', 'config', { cookie, query: { preview: '1' } });
  assert.equal(after.json.data.site.preview, false, 'session révoquée : plus d’aperçu');
  const pub = await shop('GET', 'config');
  assert.match(pub.headers['cache-control'], /s-maxage=10/);
});

// ------------------------------------------------------------------ options obligatoires (dernière mission)
test('options : une seule couleur ou taille retenue d’office ; plusieurs → choix obligatoire ; taille épuisée refusée', async () => {
  const { checkOptions } = await import('../api/_lib/pricing.js');
  const one = { product_colors: [{ name: 'Or', hex: '#d4af37' }], product_variants: [{ size: 'Unique', stock: 3 }] };
  assert.deepEqual(checkOptions(one, {}), { color: '#d4af37', size: 'Unique', problems: [] });
  const many = { product_colors: [{ name: 'Or', hex: '#d4af37' }, { name: 'Argent', hex: '#c0c0c0' }, { name: 'Noir', hex: '#000000' }], product_variants: [{ size: 'S', stock: 2 }, { size: 'M', stock: 0 }] };
  assert.deepEqual(checkOptions(many, {}).problems.map(p => p.option), ['color', 'size']);
  assert.deepEqual(checkOptions(many, { color: 'Argent', size: 's' }).problems, []);
  assert.equal(checkOptions(many, { color: '#c0c0c0', size: 'M' }).problems[0].reason, 'SOLD_OUT');
  assert.equal(checkOptions(many, { color: '#123456', size: 'S' }).problems[0].reason, 'UNKNOWN');
});
test('commande refusée (rien enregistré) si une option obligatoire manque ; acceptée une fois choisie', async () => {
  seedCatalog();
  const s = fake.db.stores[0].id;
  fake.db.product_colors.push({ id: 'c1', product_id: 'aaaaaaaa-0000-0000-0000-000000000001', name: 'Or', hex: '#d4af37' }, { id: 'c2', product_id: 'aaaaaaaa-0000-0000-0000-000000000001', name: 'Argent', hex: '#c0c0c0' });
  const before = (fake.db.mgr_orders || []).length;
  const r = await shop('POST', 'order', { ip: '10.9.9.9', body: ORDER({ lines: [{ id: 'chaine', qty: 1, size: '50 cm' }] }) });
  assert.equal(r.status, 400); assert.equal(r.json.code, 'OPTION_REQUIRED'); assert.match(r.json.message, /couleur/);
  assert.equal((fake.db.mgr_orders || []).length, before, 'aucune commande enregistrée');
  const r2 = await shop('POST', 'order', { ip: '10.9.9.9', body: ORDER({ idempotencyKey: 'o99999999abcd', lines: [{ id: 'chaine', qty: 1, color: '#c0c0c0' }] }) });
  assert.equal(r2.status, 400); assert.match(r2.json.message, /taille/);
  const ok = await shop('POST', 'order', { ip: '10.9.9.9', body: ORDER({ idempotencyKey: 'o88888888abcd', lines: [{ id: 'chaine', qty: 1, color: '#c0c0c0', size: '50 cm' }] }) });
  assert.equal(ok.status, 200, ok.text);
  const item = fake.db.mgr_order_items.find(i => i.order_id === fake.db.mgr_orders.at(-1).id);
  assert.equal(item.variant_label, 'Argent · 50 cm'); assert.equal(item.unit_price, 50000);
  void s;
});
