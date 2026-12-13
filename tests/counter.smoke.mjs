// Compteur de visites (Paramètres › Compteur de visites), avec de VRAIS clics :
// activation/désactivation, textes, min/max, respect de l'intervalle, variation automatique, mode réel calculé
// à partir des visites enregistrées, mention « Indicatif » obligatoire, persistance, ordinateur et téléphone.
// Usage : node tests/counter.smoke.mjs
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const PORT = 4403, BASE = `http://localhost:${PORT}`, CODE = 'TEST0-CODE1-LOCAL-ONLY9';
const srv = spawn(process.execPath, ['tests/ui-server.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise(r => srv.stdout.once('data', r));
const results = []; const check = (n, ok, i = '') => { results.push(ok); console.log(`${ok ? 'OK  ' : 'FAIL'} ${n}${i ? ' — ' + i : ''}`); };
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const BLOCK = [/supabase\.co|ipapi|er-api|firebase|gstatic|googletag|fonts\.g|google\.com|emailjs|wa\.me/, r => r.abort()];
const waitSite = async p => { await p.waitForFunction(() => document.documentElement.dataset.lux221V2 === 'ready', null, { timeout: 60000 }); await p.waitForTimeout(400); };
const num = t => Number(String(t || '').replace(/\D/g, ''));
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fr-SN' });
  await ctx.route(...BLOCK);
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
  const pub = await ctx.newPage(); pub.on('pageerror', e => errors.push('public: ' + e.message));
  await pub.goto(`${BASE}/#/`); await waitSite(pub);
  check('par défaut : aucun compteur sur le site', await pub.locator('#lux221Counter').count() === 0);

  await page.goto(`${BASE}/gestionnaire-v2`); await page.fill('#code', CODE); await page.click('button[type=submit]'); await page.waitForSelector('.sidebar');
  await page.goto(`${BASE}/gestionnaire-v2#/settings/counter`); await page.waitForSelector('#cntf');
  const tabs = await page.$$eval('.subnav button', b => b.map(x => x.textContent.trim()));
  check('Paramètres : « Compteur de visites » juste après « Préférences générales »', tabs.indexOf('Compteur de visites') === tabs.indexOf('Préférences générales') + 1, tabs.join(' | '));
  // indicatif 10–12
  await page.check('#cntf [name=enabled]'); await page.check('#cntf [name=mode][value=indicative]');
  await page.fill('#cntf [name=min]', '12'); await page.fill('#cntf [name=max]', '10');
  check('minimum > maximum : erreur claire, enregistrement refusé', (await page.textContent('#cntErr')).includes('inférieure ou égale'));
  const bad = await page.evaluate(() => fetch('/api/admin/settings/counter', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled: true, mode: 'indicative', min: 12, max: 10, frequency: 5, text: 'x' }) }).then(r => r.status));
  check('le serveur refuse aussi min > max', bad === 400, String(bad));
  await page.fill('#cntf [name=min]', '10'); await page.fill('#cntf [name=max]', '12'); await page.fill('#cntf [name=frequency]', '3');
  await page.fill('#cntf [name=label]', 'En ce moment'); await page.fill('#cntf [name=text]', 'personnes sur la boutique (TEST)');
  await page.click('#cntPv'); const fr = page.frameLocator('#cntPvBox iframe');
  await fr.locator('#lux221Counter').waitFor({ timeout: 60000 });
  check('prévisualisation (vraie page, avant enregistrement) : texte, chiffre et mention « Indicatif »', /personnes sur la boutique/.test(await fr.locator('#lux221Counter').textContent()) && await fr.locator('#lux221Counter .lc-ind').count() === 1 && [10, 11, 12].includes(num(await fr.locator('#lux221Counter .lc-num').textContent())));
  await page.click('#cntSave'); await page.waitForSelector('text=le compteur est affiché sur le site');
  await page.reload(); await page.waitForSelector('#cntf');
  const kept = await page.evaluate(() => ({ en: document.querySelector('#cntf [name=enabled]').checked, mode: document.querySelector('#cntf [name=mode]:checked').value, min: document.querySelector('#cntf [name=min]').value, max: document.querySelector('#cntf [name=max]').value, f: document.querySelector('#cntf [name=frequency]').value, l: document.querySelector('#cntf [name=label]').value, t: document.querySelector('#cntf [name=text]').value }));
  check('réglages conservés après actualisation', kept.en && kept.mode === 'indicative' && kept.min === '10' && kept.max === '12' && kept.f === '3' && kept.l === 'En ce moment' && /TEST/.test(kept.t), JSON.stringify(kept));
  await pub.reload(); await waitSite(pub);
  const seen = new Set();
  for (let k = 0; k < 14; k++) { seen.add(num(await pub.textContent('#lux221Counter .lc-num'))); await pub.waitForTimeout(1000); }
  const box = await pub.evaluate(() => { const c = document.getElementById('lux221Counter'); return { txt: c.textContent, ind: !!c.querySelector('.lc-ind'), bg: getComputedStyle(c).backgroundColor, pos: getComputedStyle(c).position, r: c.getBoundingClientRect().toJSON() }; });
  check('site : bannière affichée, noir et blanc, discrète (bas à gauche), mention « Indicatif »', box.ind && /En ce moment/.test(box.txt) && /personnes sur la boutique/.test(box.txt) && box.pos === 'fixed' && box.r.left < 40 && box.r.height < 60 && /rgba?\(11, 11, 11/.test(box.bg), JSON.stringify(box));
  check('valeurs observées pendant 14 s toujours dans [10 ; 12]', [...seen].every(v => v >= 10 && v <= 12) && seen.size >= 1, [...seen].join(','));
  // variation automatique (large intervalle pour l'observer sans hasard)
  await page.fill('#cntf [name=min]', '100'); await page.fill('#cntf [name=max]', '100000'); await page.click('#cntSave'); await page.waitForSelector('text=le compteur est affiché sur le site');
  await pub.reload(); await waitSite(pub);
  const v1 = num(await pub.textContent('#lux221Counter .lc-num'));
  const changed = await pub.waitForFunction(v => Number(String(document.querySelector('#lux221Counter .lc-num').textContent).replace(/\D/g, '')) !== v, v1, { timeout: 9000 }).then(() => true, () => false);
  const v2 = num(await pub.textContent('#lux221Counter .lc-num'));
  check('le chiffre évolue automatiquement à la fréquence choisie, dans les limites', changed && v1 >= 100 && v2 >= 100 && v1 <= 100000 && v2 <= 100000, `${v1} → ${v2}`);
  // mode réel
  await page.check('#cntf [name=mode][value=real]'); await page.selectOption('#cntf [name=metric]', 'visits'); await page.selectOption('#cntf [name=period]', 'today');
  const measured = num((await page.textContent('#cntNow')).split(':')[1]);
  await page.fill('#cntf [name=label]', 'Aujourd’hui'); await page.fill('#cntf [name=text]', 'visites sur la boutique');
  await page.click('#cntSave'); await page.waitForSelector('text=le compteur est affiché sur le site');
  const fresh = await browser.newContext({ viewport: { width: 1280, height: 860 }, locale: 'fr-SN' }); await fresh.route(...BLOCK);
  const p2 = await fresh.newPage(); await p2.goto(`${BASE}/#/`); await waitSite(p2); await p2.waitForTimeout(800); // cette visite est enregistrée
  await pub.reload(); await waitSite(pub);
  const real = await pub.evaluate(() => ({ n: document.querySelector('#lux221Counter .lc-num').textContent, ind: !!document.querySelector('#lux221Counter .lc-ind'), cls: document.getElementById('lux221Counter').className }));
  check('mode réel : chiffre calculé à partir des visites enregistrées (+ les nouvelles visites), sans mention « Indicatif »', num(real.n) >= measured + 1 && !real.ind && /is-real/.test(real.cls), `${measured} mesurées avant → ${real.n}`);
  // téléphone
  const m = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'fr-SN' }); await m.route(...BLOCK);
  const mp = await m.newPage(); mp.on('pageerror', e => errors.push('mobile: ' + e.message));
  await mp.goto(`${BASE}/#/`); await waitSite(mp); await mp.waitForTimeout(1500);
  const mob = await mp.evaluate(() => { const c = document.getElementById('lux221Counter').getBoundingClientRect(); const w = document.querySelector('.wa-float, [class*=whatsapp]')?.getBoundingClientRect(); return { c: c.toJSON(), overlap: w ? !(c.right <= w.left || c.left >= w.right || c.bottom <= w.top || c.top >= w.bottom) : false, over: document.documentElement.scrollWidth - innerWidth, label: getComputedStyle(document.querySelector('#lux221Counter .lc-label')).display }; });
  check('téléphone : compact, dans l’écran, ne chevauche pas le bouton WhatsApp, sans débordement', mob.c.right <= 390 && mob.c.height < 50 && !mob.overlap && mob.over <= 1 && mob.label !== 'none', JSON.stringify(mob));
  await mp.screenshot({ path: '/tmp/counter-mobile.png' });
  await mp.click('#lux221Counter .lc-close');
  await mp.reload(); await waitSite(mp);
  check('le visiteur peut masquer la bannière pour sa visite', await mp.locator('#lux221Counter').count() === 0);
  // désactivation
  await page.uncheck('#cntf [name=enabled]'); await page.click('#cntSave'); await page.waitForSelector('text=le compteur est désactivé');
  await pub.reload(); await waitSite(pub);
  check('désactivé : plus aucune bannière sur le site', await pub.locator('#lux221Counter').count() === 0);
  await page.screenshot({ path: '/tmp/counter-admin.png', fullPage: false });
  check('aucune erreur JavaScript', errors.length === 0, errors.join(' | '));
} catch (e) { console.error(e); results.push(false); }
finally {
  await browser.close(); srv.kill();
  const ok = results.filter(Boolean).length; console.log(`\n${ok}/${results.length} vérifications réussies`);
  process.exit(ok === results.length ? 0 : 1);
}
