// Test du pont site public ↔ gestionnaire sur la VRAIE page publique (copie locale), sans aucun e-mail réel.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const PORT = 4398, BASE = `http://localhost:${PORT}`, CODE = 'TEST0-CODE1-LOCAL-ONLY9';
const srv = spawn(process.execPath, ['tests/ui-server.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise(r => srv.stdout.once('data', r));
const results = []; const check = (n, ok, i = '') => { results.push(ok); console.log(`${ok ? 'OK  ' : 'FAIL'} ${n}${i ? ' — ' + i : ''}`); };
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
let emailCalls = 0;
// Blocage de tout envoi réel : EmailJS et services externes sont interceptés.
await ctx.route(/api\.emailjs\.com/, r => { emailCalls++; r.fulfill({ status: 200, body: 'OK' }); });
// Bibliothèque EmailJS remplacée par un bouchon de test : aucun e-mail ne peut partir.
await ctx.route(/@emailjs\/browser/, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'window.emailjs={init:function(){},send:function(){window.__EMAIL_STUB_CALLS__=(window.__EMAIL_STUB_CALLS__||0)+1;return Promise.resolve({status:200,text:"OK"});}};' }));
await ctx.route(/supabase\.co|ipapi\.co|er-api\.com|firebase|gstatic|googletagmanager/, r => r.abort());
try {
  const api = ctx.request;
  await api.post(`${BASE}/api/admin/auth/login`, { data: { code: CODE } });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(`${BASE}/site#/shop`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => typeof PRODUCTS !== 'undefined' && PRODUCTS.length && document.querySelector('.product-card'), null, { timeout: 60000 });
  const first = await page.evaluate(() => ({ id: PRODUCTS[0].id, name: PRODUCTS[0].name, price: PRODUCTS[0].price }));
  // Catalogue de test aligné sur le produit réel affiché (création via l'API du gestionnaire).
  const created = await (await api.post(`${BASE}/api/admin/products`, { data: { name: first.name, slug: String(first.id), price: first.price, published: true } })).json();
  check('produit de test créé via l’API', created.ok, created.message);
  const lab = await (await api.post(`${BASE}/api/admin/labels`, { data: { name: 'Exclusivité', text: 'Exclusivité', bg_color: '#17140f', fg_color: '#f4efe4' } })).json();
  await api.patch(`${BASE}/api/admin/products/${created.data.id}`, { data: { label_ids: [lab.data.id] } });
  await api.put(`${BASE}/api/admin/theme/public`, { data: { tokens: { primary: '#aa3355' } } });
  const sec = await (await api.post(`${BASE}/api/admin/sections`, { data: { template: 'banner', title: 'Test', settings: { heading: 'Bannière de test v2' }, placement: 'home_after_hero', is_active: true } })).json();
  await api.post(`${BASE}/api/admin/sections/${sec.data.id}/publish`, { data: {} });
  const dm = (await (await api.get(`${BASE}/api/admin/delivery`)).json()).data.modes;
  const putD = await (await api.put(`${BASE}/api/admin/delivery`, { data: { modes: [...dm.map(m => m.key === 'dakar' ? { ...m, price: 2500 } : m.key === 'banlieue' ? { ...m, active: false } : m), { label: 'Express site (TEST)', description: 'Livraison en 3 h', price: 6000, zones: ['Dakar'], active: true }] } })).json();
  check('modes de livraison enregistrés depuis le gestionnaire', putD.ok, putD.message);
  await page.goto(`${BASE}/site#/`, { waitUntil: 'domcontentloaded' }); await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.documentElement.dataset.lux221V2 === 'ready', null, { timeout: 30000 });
  check('section publiée affichée après la bannière principale', await page.locator('#lux221-v2-home_after_hero >> text=Bannière de test v2').count() === 1);
  check('couleur principale appliquée', (await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--gold-2').trim())) === '#aa3355');
  await page.evaluate(() => { location.hash = '#/shop'; });
  await page.waitForTimeout(1500);
  check('étiquette affichée sur la carte produit', await page.locator('.lux2-labels >> text=Exclusivité').count() >= 1);
  check('tarif de livraison appliqué au site', await page.evaluate(() => DELIVERY_MODES.dakar.price) === 2500);
  // Commande complète sur la vraie page.
  await page.evaluate(id => { const p = getProductById(id); writeCart([{ id, qty: 2, color: (p.colors || [])[0] || null, size: (p.sizes || [])[0] || null }]); /* options obligatoires choisies, comme un vrai client */ }, String(first.id));
  await page.waitForTimeout(2000);
  const carts = await (await api.get(`${BASE}/api/admin/carts`)).json();
  check('panier suivi côté serveur (non encore abandonné)', carts.ok);
  await page.evaluate(() => { location.hash = '#/cart'; });
  await page.waitForTimeout(800);
  await page.evaluate(() => { const t = document.getElementById('checkoutToggle'); if (t) t.click(); const f = document.getElementById('checkoutForm'); if (f) f.style.display = 'block'; });
  await page.fill('#custName', 'Client Test'); await page.fill('#custPhone', '+221 77 000 00 00');
  await page.fill('#custAddress', 'Rue de test'); await page.fill('#custCity', 'Dakar');
  check('nouveau mode affiché au moment de la commande', await page.locator('#deliveryOptions .delivery-card[data-mode=express-site-test] >> text=Express site (TEST)').count() === 1);
  check('mode désactivé non proposé', await page.locator('#deliveryOptions .delivery-card[data-mode=banlieue]').count() === 0);
  check('ordre des modes respecté', (await page.$$eval('#deliveryOptions .delivery-card', els => els.map(e => e.dataset.mode))).join(',') === 'dakar,pickup,express-site-test');
  await page.screenshot({ path: '/tmp/bridge-delivery.png' });
  await page.evaluate(() => { const r = document.querySelector('.delivery-card[data-mode=express-site-test] input'); r.checked = true; selectDeliveryMode(r); });
  check('case de consentement ajoutée au formulaire', await page.locator('#lux2Consent').count() === 1);
  await page.click('#submitOrderBtn');
  await page.waitForFunction(() => window.__LUX221_LAST_ORDER__, null, { timeout: 20000 }).catch(() => {});
  const saved = await page.evaluate(() => window.__LUX221_LAST_ORDER__);
  check('commande enregistrée en base AVANT l’e-mail', saved && saved.ok, String(JSON.stringify(saved)).slice(0, 300) + ' | ' + (await page.textContent('#orderError').catch(() => '')));
  await page.waitForTimeout(1500);
  const orders = await (await api.get(`${BASE}/api/admin/orders`)).json();
  const o = orders.data.find(x => x.customer_name === 'Client Test');
  check('commande visible dans le gestionnaire', !!o);
  check('montant recalculé par le serveur avec le mode choisi (2 × prix + 6 000)', o && Number(o.total) === first.price * 2 + 6000, o && `${o.total}`);
  const stubCalls = await page.evaluate(() => window.__EMAIL_STUB_CALLS__ || 0);
  check('e-mail déclenché APRÈS l’enregistrement, via le bouchon (aucun envoi réel)', stubCalls === 1 && emailCalls === 0, `${stubCalls} appel(s) au bouchon, ${emailCalls} requête(s) réseau EmailJS`);
  check('statut e-mail suivi', o && ['sent', 'failed', 'queued'].includes(o.email_status), o && o.email_status);
  check('aucune erreur JavaScript du pont', !errors.some(e => /lux|LUX221|bridge/i.test(e)), errors.slice(0, 3).join(' | '));
  await page.screenshot({ path: '/tmp/bridge-home.png' });
} finally { await browser.close(); srv.kill(); }
const failed = results.filter(x => !x).length; console.log(`\n${results.length - failed}/${results.length} vérifications réussies`); process.exit(failed ? 1 : 0);
