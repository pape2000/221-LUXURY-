// Options obligatoires de la fiche produit (couleurs, tailles), avec de VRAIS clics :
// une seule option → retenue d'office ; plusieurs → choix obligatoire ; option choisie en rouge ;
// ajout au panier bloqué et message clair tant qu'il manque un choix ; taille épuisée non sélectionnable ;
// contournement impossible (appel direct, panier incomplet au moment de commander). Usage : node tests/options.smoke.mjs
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const PORT = 4401, BASE = `http://localhost:${PORT}`;
const srv = spawn(process.execPath, ['tests/ui-server.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise(r => srv.stdout.once('data', r));
const results = []; const check = (n, ok, i = '') => { results.push(ok); console.log(`${ok ? 'OK  ' : 'FAIL'} ${n}${i ? ' — ' + i : ''}`); };
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const RED = 'rgb(200, 16, 46)';
try {
  for (const mobile of [false, true]) {
    const tag = mobile ? '[téléphone] ' : '';
    const ctx = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'fr-SN' } : { viewport: { width: 1366, height: 900 }, locale: 'fr-SN' });
    let orderCalls = 0, emails = 0;
    await ctx.route(/\/api\/shop\/order$/, r => { orderCalls++; r.continue(); });
    await ctx.route(/@emailjs\/browser/, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'window.emailjs={init:function(){},send:function(){window.__EM=(window.__EM||0)+1;return Promise.resolve({status:200})}};' }));
    await ctx.route(/supabase\.co|ipapi|er-api|firebase|gstatic|googletag|fonts\.g|google\.com|wa\.me/, r => r.abort());
    const page = await ctx.newPage();
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto(`${BASE}/#/shop`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForFunction(() => typeof PRODUCTS !== 'undefined' && PRODUCTS.length && document.documentElement.dataset.lux221V2 === 'ready', null, { timeout: 60000 });
    const open = async id => { await page.evaluate(x => { location.hash = '#/product?id=' + x; }, id); await page.waitForFunction(x => document.querySelector('#pdAddBtn') && document.querySelector('.pd-title')?.textContent === getProductById(x).name, id); await page.waitForTimeout(150); };
    const state = () => page.evaluate(() => ({
      colorActive: [...document.querySelectorAll('#colorSwatches .color-swatch')].map(b => b.classList.contains('is-active')),
      sizeActive: [...document.querySelectorAll('#sizeSwatches .swatch')].map(b => b.classList.contains('is-active')),
      add: document.getElementById('pdAddBtn').disabled, buy: document.getElementById('pdBuyBtn').disabled,
      msg: document.getElementById('pdChoiceMsg').textContent, msgShown: getComputedStyle(document.getElementById('pdChoiceMsg')).display !== 'none',
      colorLabel: document.getElementById('colorLabel')?.textContent, sizeLabel: document.getElementById('sizeLabel')?.textContent
    }));
    const cartLen = () => page.evaluate(() => readCart().reduce((n, l) => n + l.qty, 0));
    await page.evaluate(() => writeCart([]));

    // A. 1 couleur + 3 tailles
    await open('new-tennis-chain-moissanite-vvs');
    let st = await state();
    check(tag + '1 couleur : retenue d’office (affichée comme choisie, avec son nom)', st.colorActive.length === 1 && st.colorActive[0] && !/Choisissez/.test(st.colorLabel), JSON.stringify(st));
    check(tag + '3 tailles : aucune choisie d’office, ajout et achat désactivés, message « Choisissez une taille »', st.sizeActive.every(x => !x) && st.add && st.buy && st.msgShown && /taille/.test(st.msg) && !/couleur/.test(st.msg), JSON.stringify(st));
    await page.locator('#pdAddBtn').click({ force: true }).catch(() => {});
    await page.evaluate(() => pdAddToCart());
    check(tag + 'contournement impossible (clic forcé et appel direct) : panier inchangé', await cartLen() === 0);
    await page.locator('#sizeSwatches .swatch >> nth=1').click();
    st = await state();
    const bg = await page.evaluate(() => [...document.querySelectorAll('#sizeSwatches .swatch')].map(b => getComputedStyle(b).backgroundColor));
    check(tag + 'taille choisie : clairement rouge, les autres inchangées', bg[1] === RED && bg[0] !== RED && bg[2] !== RED, bg.join(' | '));
    check(tag + 'toutes les options choisies : boutons actifs, message retiré', !st.add && !st.buy && !st.msgShown, JSON.stringify(st));
    const colorRing = await page.evaluate(() => getComputedStyle(document.querySelector('#colorSwatches .color-swatch.is-active')).boxShadow);
    check(tag + 'couleur choisie entourée de rouge', colorRing.includes('200, 16, 46'), colorRing);
    await page.click('#pdAddBtn');
    const line = await page.evaluate(() => ({ ...readCart()[0], expected: getProductById('new-tennis-chain-moissanite-vvs').sizes[1] }));
    check(tag + 'ajout au panier avec la couleur et la taille choisies', line && line.color && line.size === line.expected, JSON.stringify(line));

    // B. 2 couleurs + 3 tailles : chaque caractéristique indépendante
    await page.evaluate(() => writeCart([]));
    await open('chain-necklace');
    st = await state();
    check(tag + 'plusieurs couleurs et tailles : rien d’imposé, message « couleur et taille »', st.colorActive.every(x => !x) && st.sizeActive.every(x => !x) && st.add && /couleur et une taille/.test(st.msg), JSON.stringify(st));
    await page.locator('#colorSwatches .color-swatch >> nth=1').click();
    st = await state();
    check(tag + 'couleur choisie seule : toujours bloqué, message « taille »', st.add && /taille/.test(st.msg) && !/couleur/.test(st.msg) && st.colorActive[1] && !st.colorActive[0], JSON.stringify(st));
    await page.locator('#sizeSwatches .swatch >> nth=2').click();
    st = await state();
    check(tag + 'couleur + taille choisies : ajout possible', !st.add && !st.msgShown);

    // C. 1 couleur, sans taille : prêt tout de suite
    await open('pearl-necklace');
    st = await state();
    check(tag + 'produit à une seule couleur et sans taille : ajout possible immédiatement', st.colorActive[0] && !st.add && !st.msgShown, JSON.stringify(st));

    // D. taille épuisée
    await page.evaluate(() => { const p = getProductById('figaro-necklace'); p.sizeVariants[1].stock = 0; });
    await open('figaro-necklace');
    const out = await page.evaluate(() => { const b = document.querySelectorAll('#sizeSwatches .swatch')[1]; b.click(); return { disabled: b.disabled, cls: b.className, chosen: pd.size }; });
    check(tag + 'taille épuisée : barrée, non sélectionnable', out.disabled && /is-out/.test(out.cls) && out.chosen === null, JSON.stringify(out));

    // E. panier incomplet (ancien panier) au moment de commander : refusé avant tout envoi
    await page.evaluate(() => { writeCart([{ id: 'chain-necklace', qty: 1, color: null, size: null, unitPrice: 1 }]); location.hash = '#/cart'; });
    await page.waitForSelector('#checkoutToggle, #checkoutForm', { state: 'attached' });
    await page.evaluate(() => { const t = document.getElementById('checkoutToggle'); if (t) t.click(); });
    await page.waitForSelector('#custName', { state: 'visible' });
    await page.fill('#custName', 'Client options (TEST)'); await page.fill('#custPhone', '+221 77 000 00 00');
    await page.fill('#custAddress', 'Rue de test'); await page.fill('#custCity', 'Dakar');
    await page.click('#deliveryOptions .delivery-card[data-mode=pickup]');
    await page.locator('#submitOrderBtn').scrollIntoViewIfNeeded(); await page.click('#submitOrderBtn');
    await page.waitForTimeout(1500);
    const err = await page.evaluate(() => (document.getElementById('orderError') || document.querySelector('.order-error') || {}).textContent || document.body.innerText.match(/Pour « [^»]+ »[^.]*\./)?.[0] || '');
    check(tag + 'commande avec option manquante : refusée, message clair, rien envoyé (ni commande ni e-mail)', /couleur ou la taille/.test(err) && orderCalls === 0 && !(await page.evaluate(() => window.__EM)), err.slice(0, 140));
    check(tag + 'aucune erreur JavaScript', errors.length === 0, errors.join(' | '));
    if (!mobile) await page.screenshot({ path: '/tmp/opt-desktop.png' });
    await ctx.close();
  }
} catch (e) { console.error(e); results.push(false); }
finally {
  await browser.close(); srv.kill();
  const ok = results.filter(Boolean).length; console.log(`\n${ok}/${results.length} vérifications réussies`);
  process.exit(ok === results.length ? 0 : 1);
}
