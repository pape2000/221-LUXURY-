// Test navigateur du gestionnaire v2 (serveur local + faux Supabase). Usage : node tests/ui.smoke.mjs
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const PORT = 4399, BASE = `http://localhost:${PORT}`, CODE = 'TEST0-CODE1-LOCAL-ONLY9';
const srv = spawn(process.execPath, ['tests/ui-server.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise(r => srv.stdout.once('data', r));
const results = [];
const check = (name, ok, info = '') => { results.push({ name, ok }); console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${info ? ' — ' + info : ''}`); };
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
try {
  for (const vp of [{ name: 'ordinateur', width: 1440, height: 900 }, { name: 'téléphone', width: 390, height: 844 }]) {
    const page = await browser.newPage({ viewport: vp });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !/fonts\.g|cdn\.jsdelivr|ERR_|Failed to load resource/.test(m.text())) errors.push(m.text()); });
    await page.goto(`${BASE}/gestionnaire-v2`);
    await page.waitForSelector('#code');
    check(`[${vp.name}] écran de connexion : un seul champ`, await page.locator('input').count() === 1 && await page.locator('text=Accéder au gestionnaire').count() === 1);
    await page.fill('#code', 'MAUVAIS-CODE-000'); await page.click('button[type=submit]');
    await page.waitForFunction(() => document.querySelector('#loginErr')?.textContent.length > 0);
    check(`[${vp.name}] mauvais code refusé`, (await page.textContent('#loginErr')).includes('incorrect'));
    await page.fill('#code', CODE.toLowerCase()); await page.click('button[type=submit]');
    await page.waitForSelector('.sidebar');
    const nav = await page.$$eval('.nav a span:nth-child(2)', els => els.map(e => e.textContent));
    check(`[${vp.name}] navigation latérale dans l’ordre demandé`, nav.join('|') === 'Vue d’ensemble|Commandes|Produits|Variantes|Catégories|Codes promo|Étiquettes|Sections|Couleurs et personnalisation|Paramètres|Détails', nav.join(', '));
    await page.waitForSelector('.kpi');
    check(`[${vp.name}] vue d’ensemble : chiffres réels du jeu de test`, (await page.textContent('#page')).includes('Chaîne Cubaine (TEST)'));
    if (vp.name === 'ordinateur') {
      await page.waitForSelector('#cVisits', { timeout: 8000 }).catch(() => {});
      check('graphiques dessinés', await page.locator('canvas').count() === 2);
      await page.screenshot({ path: '/tmp/ui-overview.png', fullPage: true });
    }
    for (const [hash, text] of [['orders', '221-TEST0001'], ['products', 'Bague Signature'], ['variants', 'déjà utilisées'], ['categories', 'catégories utilisées par vos'], ['promos', 'code'], ['labels', 'Aperçu|étiquette'], ['sections', 'bibliothèque'], ['theme', 'Palette'], ['settings', 'Sessions actives'], ['details', 'Version du gestionnaire']]) {
      if (vp.name === 'téléphone') { await page.click('#menu'); await page.click(`.nav a[data-page=${hash}]`); } else await page.click(`.nav a[data-page=${hash}]`);
      await page.waitForSelector(`#page > [data-page=${hash}][data-ready]`, { timeout: 10000 }).catch(() => {});
      await page.waitForFunction(t => t.split('|').some(x => document.querySelector('#page')?.textContent.toLowerCase().includes(x.toLowerCase())) && !document.querySelector('#page .skeleton'), text, { timeout: 8000 }).catch(() => {});
      const pageText = (await page.textContent('#page')).toLowerCase();
      const ok = text.split('|').some(x => pageText.includes(x.toLowerCase())) && !(await page.locator('#page .blocked').count());
      check(`[${vp.name}] page ${hash}`, ok && await page.locator(`.nav a[data-page=${hash}].active`).count() === 1, ok ? '' : pageText.slice(0, 300));
      if (vp.name === 'ordinateur' && ['orders', 'sections', 'details'].includes(hash)) await page.screenshot({ path: `/tmp/ui-${hash}.png`, fullPage: true });
    }
    if (vp.name === 'ordinateur') {
      // Parcours réels : étiquette, commande, section, couleurs.
      await page.click('.nav a[data-page=labels]'); await page.click('#newItem');
      await page.fill('#cf [name=name]', 'Best-seller'); await page.fill('#cf [name=text]', 'Best-seller'); await page.click('#saveC');
      await page.waitForSelector('text=Enregistré.'); check('création d’une étiquette', (await page.textContent('#page')).includes('Best-seller'));
      await page.click('.nav a[data-page=orders]'); await page.click('tr[data-id] >> text=221-TEST0000');
      await page.waitForSelector('[data-st=confirmed]'); await page.click('[data-st=confirmed]');
      await page.waitForSelector('text=Statut mis à jour.'); check('confirmation d’une commande', await page.locator('#drawer .badge.b-confirmed').count() > 0);
      await page.keyboard.press('Escape');
      await page.click('.nav a[data-page=sections]'); await page.click('text=Bibliothèque');
      await page.waitForSelector('[data-add=banner]'); await page.click('[data-add=banner]');
      await page.waitForSelector('#pubS', { timeout: 8000 });
      await page.fill('[data-s=heading]', 'Soldes de Noël');
      await page.waitForTimeout(500);
      const pv = await page.$eval('#spv', f => f.srcdoc);
      check('prévisualisation de section', pv.includes('Soldes de Noël'));
      await page.click('#pubS'); await page.click('.modal [data-a=yes]');
      await page.waitForSelector('text=Section publiée'); check('publication de section', (await page.textContent('#page')).includes('En ligne'));
      const cfg = await (await page.request.get(`${BASE}/api/shop/config`)).json();
      check('section visible côté site public (API)', cfg.data.sections.some(s => s.settings.heading === 'Soldes de Noël'));
      await page.click('.nav a[data-page=theme]'); await page.waitForSelector('#tform');
      await page.$eval('[data-hex=primary]', el => { el.value = '#aa3355'; el.dispatchEvent(new Event('input', { bubbles: true })); });
      await page.click('#saveT'); await page.waitForSelector('text=Couleurs du site enregistrées');
      await page.reload(); await page.waitForSelector('#tform');
      check('couleurs persistantes après actualisation', await page.$eval('[data-hex=primary]', el => el.value) === '#aa3355');
      await page.click('.nav a[data-page=settings]'); await page.waitForSelector('#revAll');
      check('paramètres : sessions listées', await page.locator('text=Cette session').count() === 1);
      await page.click('#logout'); await page.click('.modal [data-a=yes]'); await page.waitForSelector('#code');
      check('déconnexion', true);
      await page.goto(`${BASE}/gestionnaire-v2#/orders`); await page.waitForSelector('#code');
      check('route protégée après déconnexion', await page.locator('.sidebar').count() === 0);
    } else {
      await page.screenshot({ path: '/tmp/ui-mobile.png' });
    }
    check(`[${vp.name}] aucune erreur JavaScript`, errors.length === 0, errors.slice(0, 3).join(' | '));
    await page.close();
  }
} finally {
  await browser.close(); srv.kill();
}
const failed = results.filter(r => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} vérifications réussies`);
process.exit(failed ? 1 : 0);
