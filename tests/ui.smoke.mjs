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
    check(`[${vp.name}] navigation latérale dans l’ordre demandé`, nav.join('|') === 'Vue d’ensemble|Commandes|Produits|Livraison|Variantes|Catégories|Codes promo|Étiquettes|Sections|Couleurs et personnalisation|Paramètres|Détails', nav.join(', '));
    check(`[${vp.name}] navigation sans numéros`, await page.locator('.nav .num').count() === 0 && !/\b0\d\b/.test(await page.textContent('.nav')));
    await page.waitForSelector('.kpi');
    check(`[${vp.name}] vue d’ensemble : chiffres réels du jeu de test`, (await page.textContent('#page')).includes('Chaîne Cubaine (TEST)'));
    if (vp.name === 'ordinateur') {
      await page.waitForSelector('#cVisits', { timeout: 8000 }).catch(() => {});
      check('graphiques dessinés', await page.locator('canvas').count() === 2);
      await page.screenshot({ path: '/tmp/ui-overview.png', fullPage: true });
    }
    for (const [hash, text] of [['orders', '221-TEST0001'], ['products', 'Bague Signature'], ['delivery', 'Livraison à Dakar'], ['variants', 'déjà utilisées'], ['categories', 'catégories utilisées par vos'], ['promos', 'code'], ['labels', 'Aperçu|étiquette'], ['sections', 'bibliothèque'], ['theme', 'Palette'], ['settings', 'Sessions actives'], ['details', 'Version du gestionnaire']]) {
      if (vp.name === 'téléphone') { await page.click('#menu'); await page.click(`.nav a[data-page=${hash}]`); } else await page.click(`.nav a[data-page=${hash}]`);
      await page.waitForSelector(`#page > [data-page=${hash}][data-ready]`, { timeout: 10000 }).catch(() => {});
      await page.waitForFunction(t => t.split('|').some(x => document.querySelector('#page')?.textContent.toLowerCase().includes(x.toLowerCase())) && !document.querySelector('#page .skeleton'), text, { timeout: 8000 }).catch(() => {});
      const pageText = (await page.textContent('#page')).toLowerCase();
      const ok = text.split('|').some(x => pageText.includes(x.toLowerCase())) && !(await page.locator('#page .blocked').count());
      if (vp.name === 'téléphone') { const ov = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); check(`[téléphone] ${hash} : aucun débordement horizontal`, ov <= 1, `${ov}px`); if (['categories', 'products', 'orders', 'delivery'].includes(hash)) await page.waitForTimeout(350), await page.screenshot({ path: `/tmp/ui-mobile-${hash}.png`, fullPage: true }); }
      check(`[${vp.name}] page ${hash}`, ok && await page.locator(`.nav a[data-page=${hash}].active`).count() === 1, ok ? '' : pageText.slice(0, 300));
      if (vp.name === 'ordinateur' && ['orders', 'sections', 'details'].includes(hash)) await page.screenshot({ path: `/tmp/ui-${hash}.png`, fullPage: true });
    }
    if (vp.name === 'ordinateur') {
      // Parcours réels : étiquette, commande, section, couleurs.
      await page.click('.nav a[data-page=labels]'); await page.click('#newItem');
      await page.fill('#cf [name=name]', 'Best-seller'); await page.fill('#cf [name=text]', 'Best-seller'); await page.click('#saveC');
      await page.waitForSelector('text=Enregistré.'); check('création d’une étiquette', (await page.textContent('#page')).includes('Best-seller'));
      await page.click('.nav a[data-page=orders]'); await page.click('tr[data-id] >> text=221-TEST0000');
      await page.waitForSelector('[data-st=confirmed]');
      check('bouton « Confirmer la commande »', (await page.textContent('[data-st=confirmed]')).trim() === 'Confirmer la commande');
      await page.click('[data-st=confirmed]');
      await page.waitForSelector('text=Commande confirmée et enregistrée.'); check('confirmation d’une commande', await page.locator('#drawer .badge.b-confirmed').count() > 0);
      await page.keyboard.press('Escape');
      await page.reload(); await page.waitForSelector('#page > [data-page=orders][data-ready]');
      await page.waitForSelector('tr[data-id]');
      check('statut confirmé conservé après actualisation', await page.locator('tr:has-text("221-TEST0000") .badge.b-confirmed').count() === 1);
      // Filtre par période
      await page.selectOption('#of [name=period]', 'today'); await page.waitForTimeout(400);
      check('filtre « Aujourd’hui »', await page.locator('#ol tr[data-id]').count() === 1 && await page.locator('#ol >> text=221-TEST0000').count() === 1);
      await page.selectOption('#of [name=period]', 'yesterday'); await page.waitForTimeout(400);
      check('filtre « Hier »', await page.locator('#ol tr[data-id]').count() === 1 && await page.locator('#ol >> text=221-TEST0001').count() === 1);
      check('dates masquées hors période personnalisée', !(await page.isVisible('#ofFrom')));
      await page.selectOption('#of [name=period]', 'custom');
      check('période personnalisée : deux dates visibles', await page.isVisible('#ofFrom') && await page.isVisible('#ofTo'));
      const iso = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
      await page.fill('#ofFrom', iso(4)); await page.fill('#ofTo', iso(1)); await page.click('#of button.btn-primary'); await page.waitForTimeout(400);
      check('période personnalisée filtrée', await page.locator('#ol tr[data-id]').count() === 2, String(await page.locator('#ol tr[data-id]').count()));
      await page.click('#ofReset'); await page.waitForSelector('#page > [data-page=orders][data-ready]'); await page.waitForSelector('#ol tr[data-id]');
      check('retour à toutes les commandes', await page.locator('#ol tr[data-id]').count() === 3);
      // Commande de test
      await page.click('#testOrder'); await page.click('.modal [data-a=yes]');
      await page.waitForSelector('#drawer [data-st=confirmed]', { timeout: 8000 });
      await page.click('#drawer [data-st=confirmed]'); await page.waitForSelector('text=Commande confirmée et enregistrée.');
      await page.keyboard.press('Escape'); await page.waitForTimeout(300);
      check('commande de test créée, confirmée, isolée', await page.locator('#ol .badge >> text=TEST').count() === 1 && await page.locator('#ol .badge.b-confirmed').count() === 1);
      // Produits : ajout visible par défaut, export, import
      await page.click('.nav a[data-page=products]'); await page.waitForSelector('#page > [data-page=products][data-ready]');
      await page.click('#newP');
      check('formulaire produit : visible par défaut, sans SEO', await page.isChecked('#pf [name=published]') && !(/SEO|référencement/i.test(await page.textContent('#drawer'))));
      await page.fill('#pf [name=name]', 'Bracelet UI (TEST)'); await page.fill('#pf [name=price]', '15000');
      await page.click('#addC'); await page.fill('#crows [data-k=name]', 'Or');
      await page.click('#saveP'); await page.waitForSelector('text=Produit ajouté et visible sur le site.');
      check('produit ajouté visible', (await page.textContent('#page')).includes('Bracelet UI (TEST)'));
      await page.click('#expP'); await page.selectOption('#ef [name=format]', 'json');
      const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#doExp')]);
      const exported = JSON.parse((await (await import('node:fs')).promises.readFile(await dl.path(), 'utf8')).replace(/^\ufeff/, ''));
      check('export JSON complet', exported.length >= 3 && exported.some(p => p.name === 'Bracelet UI (TEST)' && p.colors[0].name === 'Or'));
      await page.click('#expP');
      const [dl2] = await Promise.all([page.waitForEvent('download'), page.click('#doExp')]);
      check('export CSV', (await (await import('node:fs')).promises.readFile(await dl2.path(), 'utf8')).includes('slug,name,price'));
      await page.click('#impP');
      const csv = 'slug,name,price,category,variants\nimport-ui-test,Collier importé (TEST),22000,Colliers,45 cm:22000:3\n,Bracelet UI (TEST),15000,,\n,,abc,,';
      await page.setInputFiles('#impFile', { name: 'import.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
      await page.waitForSelector('#impPrev table');
      const prev = await page.textContent('#impPrev');
      check('aperçu d’import : nouveau, existant, erreur', /1 nouveau/.test(prev) && /1 déjà existant/.test(prev) && /1 en erreur/.test(prev), prev.slice(0, 120));
      await page.click('#doImp'); await page.waitForSelector('text=Importation terminée'); await page.waitForSelector('#page >> text=Collier importé (TEST)', { timeout: 10000 }).catch(() => {});
      const txt = await page.textContent('#page');
      check('import sans doublon', txt.includes('Collier importé (TEST)') && (txt.match(/Bracelet UI \(TEST\)/g) || []).length === 1);
      // Livraison : ajout, modification, suppression, synchronisation site
      await page.click('.nav a[data-page=delivery]'); await page.waitForSelector('#newMode');
      await page.click('#newMode'); await page.fill('#mf [name=label]', 'Express UI (TEST)'); await page.fill('#mf [name=price]', '4500'); await page.fill('#mf [name=zones]', 'Dakar, Pikine');
      await page.click('#sm'); await page.waitForSelector('text=Livraison ajoutée.');
      let sc = await (await page.request.get(`${BASE}/api/shop/config`)).json();
      check('mode de livraison ajouté et publié sur le site', sc.data.deliveryModes.some(m => m.label === 'Express UI (TEST)' && m.price === 4500));
      const idx = await page.$$eval('.delivery-row strong', els => els.findIndex(e => e.textContent === 'Express UI (TEST)'));
      await page.click(`[data-ed="${idx}"]`); await page.fill('#mf [name=price]', '5000'); await page.click('#sm'); await page.waitForSelector('text=Livraison modifiée.');
      await page.click(`[data-tg="${idx}"]`); await page.waitForSelector('text=Livraison désactivée.');
      sc = await (await page.request.get(`${BASE}/api/shop/config`)).json();
      check('mode désactivé retiré du site', !sc.data.deliveryModes.some(m => m.label === 'Express UI (TEST)'));
      await page.click(`[data-rm="${idx}"]`); await page.click('.modal [data-a=yes]'); await page.waitForSelector('text=Livraison supprimée.');
      check('mode de livraison supprimé', !(await page.textContent('#page')).includes('Express UI (TEST)'));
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
