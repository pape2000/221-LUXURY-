// Bouton « Confirmer la commande » du site public, de bout en bout, avec de VRAIS clics.
// Reproduit la situation réelle : photos des produits hébergées sur un autre domaine (Supabase Storage).
// Aucun e-mail réel : la bibliothèque EmailJS est remplacée par un bouchon.
// Usage : node tests/checkout.smoke.mjs
import { spawn } from 'node:child_process';
import http from 'node:http';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const PORT = 4397, IMG_PORT = 4396, BASE = `http://localhost:${PORT}`, CODE = 'TEST0-CODE1-LOCAL-ONLY9';
// Petit PNG 1×1 servi depuis une AUTRE origine (127.0.0.1 ≠ localhost).
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
const imgSrv = http.createServer((req, res) => {
  if (req.url.startsWith('/hang')) return; // image qui ne répond jamais
  const cors = req.url.startsWith('/cors');
  res.writeHead(200, { 'Content-Type': 'image/png', ...(cors ? { 'Access-Control-Allow-Origin': '*' } : {}) });
  res.end(PNG);
}).listen(IMG_PORT);

const srv = spawn(process.execPath, ['tests/ui-server.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise(r => srv.stdout.once('data', r));
const results = []; const check = (n, ok, i = '') => { results.push(ok); console.log(`${ok ? 'OK  ' : 'FAIL'} ${n}${i ? ' — ' + i : ''}`); };
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });

async function scenario(name, imgPath, { mobile = false, emailFails = false } = {}) {
  const ctx = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 900 }, isMobile: mobile, hasTouch: mobile });
  let emailNet = 0;
  await ctx.route(/api\.emailjs\.com/, r => { emailNet++; r.fulfill({ status: 200, body: 'OK' }); });
  await ctx.route(/@emailjs\/browser/, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: `window.emailjs={init:function(){},send:function(){window.__EMAIL_STUB_CALLS__=(window.__EMAIL_STUB_CALLS__||0)+1;return new Promise(function(ok,ko){setTimeout(function(){${emailFails ? "ko({status:412,text:'quota de test'})" : "ok({status:200,text:'OK'})"}},700)})}};` }));
  await ctx.route(/supabase\.co|ipapi\.co|er-api\.com|firebase|gstatic|googletagmanager|fonts\./, r => r.abort());
  const api = ctx.request;
  const login = await api.post(`${BASE}/api/admin/auth/login`, { data: { code: CODE } });
  const before = (await (await api.get(`${BASE}/api/admin/orders`)).json()).data.length;
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(`${BASE}/site#/shop`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => typeof PRODUCTS !== 'undefined' && PRODUCTS.length && document.documentElement.dataset.lux221V2 === 'ready', null, { timeout: 60000 });
  // Situation réelle : la photo du produit est sur un autre domaine.
  const prod = await page.evaluate(src => { PRODUCTS[0].img = src; PRODUCTS[0].images = [src]; PRODUCTS[0].colors = []; PRODUCTS[0].sizes = []; PRODUCTS[0].sizeVariants = []; /* produit sans option obligatoire : ce test porte sur l'envoi */ return { id: String(PRODUCTS[0].id), name: PRODUCTS[0].name, price: PRODUCTS[0].price }; }, `http://127.0.0.1:${IMG_PORT}${imgPath}`);
  await api.post(`${BASE}/api/admin/products`, { data: { name: prod.name, slug: prod.id, price: prod.price, published: true } });
  await page.evaluate(id => { writeCart([{ id, qty: 1, color: null, size: null }]); location.hash = '#/cart'; }, prod.id);
  await page.waitForSelector('#checkoutToggle, #checkoutForm', { state: 'attached' });
  await page.evaluate(() => { const t = document.getElementById('checkoutToggle'); if (t) t.click(); });
  await page.waitForSelector('#custName', { state: 'visible' });
  await page.fill('#custName', `Client ${name}`); await page.fill('#custPhone', '+221 77 000 00 00');
  await page.fill('#custAddress', 'Rue de test'); await page.fill('#custCity', 'Dakar');
  await page.click('#deliveryOptions .delivery-card[data-mode=pickup]');
  // Double clic réel sur le bouton.
  const btn = page.locator('#submitOrderBtn');
  // Comme une vraie personne : le bouton est à l'écran et la page ne défile plus.
  await btn.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => new Promise(r => { const y = scrollY; setTimeout(() => r(scrollY === y), 250); }), null, { timeout: 10000 });
  if (mobile) { await btn.tap(); await page.waitForTimeout(60); await btn.tap({ force: true }).catch(() => {}); }
  else await btn.click({ clickCount: 2, delay: 40 });
  await page.waitForTimeout(150);
  const fb = await page.evaluate(() => { const b = document.getElementById('submitOrderBtn'); return b ? { disabled: b.disabled, text: b.textContent.trim() } : { gone: true }; });
  check(`[${name}] retour immédiat après le clic (bouton bloqué, « Envoi en cours… »)`, fb.gone || (fb.disabled && /envoi en cours/i.test(fb.text)), JSON.stringify(fb));
  await btn.click({ force: true }).catch(() => {}); // clic supplémentaire pendant l'envoi
  if (emailFails) {
    await page.waitForFunction(() => { const b = document.getElementById('orderErrorBox'); return b && b.style.display !== 'none' && b.textContent.length > 10; }, null, { timeout: 20000 }).catch(() => {});
    const msg = await page.textContent('#orderErrorBox').catch(() => '');
    check(`[${name}] erreur claire affichée`, /échec|erreur/i.test(msg), msg.slice(0, 120));
    const b = await page.evaluate(() => ({ disabled: document.getElementById('submitOrderBtn').disabled, text: document.getElementById('submitOrderBtn').textContent.trim() }));
    check(`[${name}] bouton réutilisable après l’erreur`, !b.disabled && /confirm/i.test(b.text), JSON.stringify(b));
  } else {
    await page.waitForFunction(() => /Merci pour votre commande/i.test(document.getElementById('checkoutForm')?.textContent || ''), null, { timeout: 20000 }).catch(() => {});
    check(`[${name}] confirmation affichée au client`, /Merci pour votre commande/i.test(await page.textContent('#checkoutForm')));
  }
  const stub = await page.evaluate(() => window.__EMAIL_STUB_CALLS__ || 0);
  check(`[${name}] un seul envoi d’e-mail malgré le double clic (bouchon, aucun envoi réel)`, stub === 1 && emailNet === 0, `${stub} appel(s)`);
  const orders = (await (await api.get(`${BASE}/api/admin/orders`)).json()).data;
  const mine = orders.filter(o => o.customer_name === `Client ${name}`);
  check(`[${name}] commande enregistrée une seule fois en base`, mine.length === 1 && orders.length === before + 1, `${mine.length} commande(s)`);
  if (mine[0]) {
    check(`[${name}] statut e-mail suivi`, (await (await api.get(`${BASE}/api/admin/orders/${mine[0].id}`)).json()).data.email_status === (emailFails ? 'failed' : 'sent'));
    // Confirmation dans le gestionnaire, puis relecture (persistance).
    const up = await (await api.patch(`${BASE}/api/admin/orders/${mine[0].id}`, { data: { status: 'confirmed' } })).json();
    const again = await (await api.get(`${BASE}/api/admin/orders/${mine[0].id}`)).json();
    check(`[${name}] commande confirmée dans le gestionnaire et statut relu en base`, up.ok && again.data.status === 'confirmed' && again.data.mgr_order_events.some(e => e.to_status === 'confirmed'));
  }
  check(`[${name}] aucune erreur JavaScript`, errors.length === 0, errors.slice(0, 2).join(' | '));
  await ctx.close();
  return login.ok();
}

try {
  await scenario('photo Supabase (CORS)', '/cors/p.png');
  await scenario('photo sans CORS', '/nocors/p.png');
  await scenario('photo qui ne répond pas', '/hang/p.png');
  await scenario('téléphone', '/cors/p.png', { mobile: true });
  await scenario('échec e-mail', '/cors/p.png', { emailFails: true });
} finally { await browser.close(); srv.kill(); imgSrv.close(); }
const failed = results.filter(x => !x).length; console.log(`\n${results.length - failed}/${results.length} vérifications réussies`); process.exit(failed ? 1 : 0);
