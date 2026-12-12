// Site public premium + gestion depuis le gestionnaire, de bout en bout avec de VRAIS clics :
// Sections (page d'accueil, artistes, livraison), Polices d'écriture, Détails du site web, aperçu, publication,
// persistance après actualisation, affichage ordinateur et téléphone. Usage : node tests/site.smoke.mjs
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const PORT = 4394, BASE = `http://localhost:${PORT}`, CODE = 'TEST0-CODE1-LOCAL-ONLY9';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
const srv = spawn(process.execPath, ['tests/ui-server.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise(r => srv.stdout.once('data', r));
const results = []; const check = (n, ok, i = '') => { results.push(ok); console.log(`${ok ? 'OK  ' : 'FAIL'} ${n}${i ? ' — ' + i : ''}`); };
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const BLOCK = [/supabase\.co|ipapi|er-api|firebase|gstatic|googletag|fonts\.g|google\.com|emailjs|wa\.me/, r => r.abort()];

async function waitSite(page) {
  await page.waitForFunction(() => document.documentElement.dataset.lux221V2 === 'ready', null, { timeout: 60000 });
  await page.waitForTimeout(300);
}
const order = page => page.$$eval('#view-home > [data-lux-block]', els => els.filter(e => !e.classList.contains('lux-off') && getComputedStyle(e).display !== 'none').map(e => e.dataset.luxBlock));
const confirmYes = page => page.click('.modal [data-a=yes]');

try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route(...BLOCK);
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message));

  // ---------- site public, état d'origine
  await page.goto(`${BASE}/#/`); await waitSite(page);
  let o = await order(page);
  check('accueil : ordre d’origine, « Pourquoi nous choisir ? » masquée sans artiste, livraison en dernier', o[0] === 'hero' && !o.includes('pourquoi') && o.at(-1) === 'livraison' && !o.includes('selection'), o.join(' '));
  check('accueil : sections noires et blanches alternées', await page.evaluate(() => getComputedStyle(document.querySelector('#home-nouveautes')).backgroundColor === 'rgb(11, 11, 11)' && getComputedStyle(document.querySelector('#home-collections')).backgroundColor === 'rgb(255, 255, 255)'));
  check('livraison : 4 icônes, titres et descriptions, fond clair, aucun tableau', await page.locator('#luxAssureList .lux-assure-item svg').count() === 4 && await page.evaluate(() => getComputedStyle(document.querySelector('#home-livraison')).backgroundColor === 'rgb(245, 245, 243)' && !document.querySelector('#home-livraison table')));

  // ---------- gestionnaire : connexion
  await page.goto(`${BASE}/gestionnaire-v2`); await page.waitForSelector('#code');
  await page.fill('#code', CODE); await page.click('button[type=submit]'); await page.waitForSelector('.sidebar');

  // ---------- Sections › Page d'accueil
  await page.click('.nav a[data-page=sections]'); await page.waitForSelector('.sec-card');
  check('Sections : page d’accueil listée (13 sections, dont les nouvelles)', await page.locator('.sec-card').count() === 13 && (await page.textContent('#sb')).includes('Pourquoi nous choisir ?') && (await page.textContent('#sb')).includes('Livraison, assistance'));
  check('Sections : « Pourquoi nous choisir ? » signalée à compléter', (await page.textContent('.sec-card[data-id=pourquoi]')).includes('Aucun artiste actif'));
  // désactiver les artistes (communauté)
  await page.click('.sec-card[data-id=communaute] [data-act=toggle]'); await page.waitForSelector('text=désactivée (brouillon)');
  check('désactivation : section déplacée dans « Désactivées », brouillon modifié', (await page.textContent('.sec-card[data-id=communaute]')).includes('Désactivée') && await page.locator('.draftbar.dirty').count() === 1);
  // monter « Nouveautés » au-dessus de « Collections »
  await page.click('.sec-card[data-id=nouveautes] [data-mv="-1"]'); await page.waitForSelector('text=Ordre enregistré');
  const rows = await page.$$eval('#secOn .sec-card', els => els.map(e => e.dataset.id));
  check('ordre modifié', rows.indexOf('nouveautes') < rows.indexOf('collections'), rows.join(' '));
  // artiste
  await page.click('.sec-card[data-id=pourquoi] [data-act=edit]'); await page.waitForSelector('#bxArtists [data-add]');
  await page.click('#bxArtists [data-add]');
  const card = page.locator('.artist-card').first();
  await card.locator('[data-k=name]').fill('Artiste Démo (TEST)');
  await card.locator('[data-k=role]').fill('Rappeur');
  await card.locator('[data-k=description]').fill('Description fournie par la boutique.');
  await card.locator('[data-k=style]').fill('Élégance urbaine.');
  await card.locator('.img-pick input[type=file]').first().setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG });
  await page.waitForSelector('.artist-card .img-pick-pv img');
  await card.locator('[data-k=link_pick]').selectOption({ index: 1 });
  await card.locator('[data-k=link_text]').fill('Voir la collection');
  await card.locator('[data-k=active]').check();
  await page.click('#bsave'); await page.waitForSelector('text=Ajoutez|validées par vous', { timeout: 3000 }).catch(() => {});
  check('artiste non validé refusé (photos et informations à valider par la boutique)', /validées par vous/.test(await page.textContent('body')));
  await card.locator('[data-k=validated]').check();
  await page.click('#bsave');
  const ready = await page.waitForFunction(() => { const r = document.querySelector('.sec-card[data-id=pourquoi]'); return r && !document.querySelector('#drawer') && !r.textContent.includes('Aucun artiste actif'); }, null, { timeout: 8000 }).then(() => true, () => false);
  check('artiste enregistré : section prête', ready);
  // livraison
  await page.click('.sec-card[data-id=livraison] [data-act=edit]'); await page.waitForSelector('#bf [name=heading]');
  await page.fill('#bf [name=heading]', 'Livraison soignée (TEST)');
  await page.click('#bxItems [data-add]');
  await page.locator('#bxItems .item-row').last().locator('[data-k=title]').fill('Zones (TEST)');
  await page.locator('#bxItems .item-row').last().locator('[data-k=text]').fill('Dakar et banlieue.');
  await page.click('#bsave'); await page.waitForSelector('.sec-card');
  // le brouillon n'est pas visible sur le site public
  const pub = await ctx.newPage(); await pub.goto(`${BASE}/#/`); await waitSite(pub);
  o = await order(pub);
  check('brouillon invisible sur le site public', o.includes('communaute') && !o.includes('pourquoi'));
  // aperçu sur le site (même session)
  await pub.goto(`${BASE}/?apercu=1#/`); await waitSite(pub);
  o = await order(pub);
  check('aperçu : brouillon visible avec bandeau « Aperçu »', !o.includes('communaute') && o.includes('pourquoi') && await pub.locator('#luxPreviewBar').count() === 1, o.join(' '));
  await pub.close();
  // publication
  await page.click('[data-db=publish]'); await confirmYes(page); await page.waitForSelector('text=Publié : le site public est à jour.');

  // ---------- Polices d'écriture
  await page.click('.nav a[data-page=theme]'); await page.click('text=Polices d’écriture'); await page.waitForSelector('.font-row');
  check('Polices : 3 sous-pages au même niveau', (await page.$$eval('.tabs button', b => b.map(x => x.textContent))).join('|') === 'Site public|Gestionnaire|Polices d’écriture');
  check('Polices : police principale + 9 zones', await page.locator('.font-row').count() === 10);
  await page.click('.font-row[data-z=headings] [data-pick]'); await page.fill('#fq', 'playfair');
  check('Polices : recherche', await page.locator('.font-item').count() === 1);
  await page.click('.font-item'); await page.waitForSelector('text=appliquée à « Grands titres »');
  check('Polices : aperçu immédiat (titres seulement)', /Playfair Display/.test(await page.getAttribute('.fp-title', 'style')) && !/Playfair/.test(await page.getAttribute('.fp-par', 'style')));
  await page.click('.font-row[data-z=prices] [data-pick]'); await page.click('.chip[data-c=condensed]');
  check('Polices : filtre par famille', await page.locator('.font-item').count() === 4);
  await page.click('.font-item >> text=Oswald'); await page.waitForSelector('text=appliquée à « Prix »');
  await page.click('.font-row[data-z=prices] [data-reset]'); await page.waitForSelector('text=Zone réinitialisée');
  check('Polices : réinitialisation d’une zone', /Jost|Arial/.test(await page.getAttribute('.fp-price', 'style')));
  await page.click('[data-db=publish]'); await confirmYes(page); await page.waitForSelector('text=Publié : le site public est à jour.');
  check('gestionnaire inchangé par les polices du site', await page.evaluate(() => getComputedStyle(document.body).fontFamily.includes('Jost')));

  // ---------- Détails du site web
  await page.click('.nav a[data-page=details]'); await page.click('text=Détails du site web'); await page.waitForSelector('#idf');
  await page.fill('#idf [name=site_name]', 'Maison Test');
  await page.fill('#idf [name=slogan]', 'Le détail');
  await page.fill('#idf [name=slogan_accent]', 'fait la différence');
  await page.fill('#idf [name=footer_description]', 'Description de test du pied de page.');
  await page.locator('#idImgs .img-pick').first().locator('input[type=file]').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: PNG });
  await page.waitForSelector('#idImgs .img-pick-pv img');
  await page.click('#idAnn [data-add]'); await page.locator('#idAnn .item-row input').fill('Annonce de test');
  await page.click('#idSave'); await page.waitForSelector('text=Enregistré dans le brouillon');
  await page.click('[data-db=publish]'); await confirmYes(page); await page.waitForSelector('text=Publié : le site public est à jour.');
  // persistance après actualisation
  await page.reload(); await page.waitForSelector('#idf');
  check('Détails du site web : réglages retrouvés après actualisation', await page.inputValue('#idf [name=site_name]') === 'Maison Test' && await page.locator('.draftbar.live').count() === 1);
  await page.goto(`${BASE}/gestionnaire-v2#/theme/fonts`); await page.waitForSelector('.font-row');
  check('Polices : réglage retrouvé après actualisation', (await page.textContent('.font-row[data-z=headings]')).includes('Playfair Display'));

  // ---------- site public après publication
  await page.goto(`${BASE}/#/`); await waitSite(page);
  o = await order(page);
  check('site : artistes (communauté) désactivés, nouveautés remontées', !o.includes('communaute') && o.indexOf('nouveautes') < o.indexOf('collections'), o.join(' '));
  check('site : « Pourquoi nous choisir ? » affichée avec l’artiste', o.indexOf('pourquoi') > o.indexOf('maison') && (await page.textContent('#luxWhyList')).includes('Artiste Démo (TEST)') && (await page.textContent('#luxWhyList')).includes('Élégance urbaine.'));
  check('site : lien de l’artiste vers une collection', /^#\/shop\?cat=/.test(await page.getAttribute('#luxWhyList a.btn', 'href') || ''));
  check('site : livraison modifiée', (await page.textContent('#home-livraison')).includes('Livraison soignée (TEST)') && (await page.textContent('#home-livraison')).includes('Zones (TEST)'));
  const typo = await page.evaluate(() => ({ v: getComputedStyle(document.documentElement).getPropertyValue('--lux-font-headings'), link: document.getElementById('lux221-fonts-css')?.href || '', h2: getComputedStyle(document.querySelector('#home-collections h2')).fontFamily, p: getComputedStyle(document.querySelector('#home-collections p.lede')).fontFamily }));
  check('site : police des titres appliquée, paragraphes inchangés, polices de secours', /Playfair Display/.test(typo.v) && /Playfair Display/.test(typo.h2) && /serif/.test(typo.h2) && !/Playfair/.test(typo.p) && /fonts\.googleapis\.com/.test(typo.link), JSON.stringify(typo));
  const ident = await page.evaluate(() => ({ title: document.title, logo: document.querySelector('.site-header .brand-logo-img')?.getAttribute('src'), alt: document.querySelector('.site-header .brand-logo-img')?.alt, h1: document.querySelector('[data-lux-block=hero] .display-1').textContent, foot: document.querySelector('.footer-brand p')?.textContent, copy: document.querySelector('.footer-bottom > span')?.textContent, ann: document.querySelector('.announce-track')?.textContent }));
  check('site : nom, logo, slogan, pied de page et annonce appliqués', ident.title.includes('Maison Test') && /\/site\/logo\//.test(ident.logo || '') && ident.alt === 'Maison Test' && ident.h1.includes('Le détail') && ident.h1.includes('fait la différence') && ident.foot === 'Description de test du pied de page.' && ident.ann.includes('Annonce de test'), JSON.stringify(ident).slice(0, 300));
  check('site : liens et produits intacts', await page.locator('#homeGrid .product-card').count() > 0 && await page.locator('a[href="#/cart"]').count() > 0);
  check('aucune erreur JavaScript', errors.length === 0, errors.slice(0, 3).join(' | '));

  // ---------- réactivation : la section revient avec ses informations
  await page.goto(`${BASE}/gestionnaire-v2#/sections/library`); await page.waitForSelector('[data-react=communaute]');
  await page.click('[data-react=communaute]'); await page.waitForSelector('.sec-card');
  await page.click('[data-db=publish]'); await confirmYes(page); await page.waitForSelector('text=Publié : le site public est à jour.');
  await page.goto(`${BASE}/#/`); await waitSite(page);
  check('réactivation : la section des artistes réapparaît', (await order(page)).includes('communaute'));
  // version précédente
  await page.goto(`${BASE}/gestionnaire-v2#/sections`); await page.waitForSelector('[data-db=revert]');
  await page.click('[data-db=revert]'); await confirmYes(page); await page.waitForSelector('text=Version précédente restaurée');
  check('version précédente remise dans le brouillon', (await page.textContent('.sec-card[data-id=communaute]')).includes('Désactivée'));
  await page.click('[data-db=discard]'); await confirmYes(page); await page.waitForSelector('text=Modifications annulées');
  await ctx.close();

  // ---------- téléphone : site public et gestionnaire
  const m = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await m.route(...BLOCK);
  const mp = await m.newPage();
  await mp.goto(`${BASE}/#/`); await waitSite(mp);
  const ov = await mp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check('[téléphone] site : aucun débordement horizontal', ov <= 1, `${ov}px`);
  check('[téléphone] artiste sur une colonne', await mp.evaluate(() => getComputedStyle(document.querySelector('.lux-artist')).gridTemplateColumns.split(' ').length === 1));
  await mp.evaluate(() => { document.querySelectorAll('.reveal').forEach(e => e.classList.add('is-visible')); document.querySelector('#home-pourquoi').scrollIntoView(); });
  await mp.waitForTimeout(300); await mp.screenshot({ path: '/tmp/site-mobile-why.png' });
  await mp.evaluate(() => document.querySelector('#home-livraison').scrollIntoView()); await mp.waitForTimeout(200); await mp.screenshot({ path: '/tmp/site-mobile-delivery.png' });
  await mp.goto(`${BASE}/gestionnaire-v2`); await mp.waitForSelector('#code'); await mp.fill('#code', CODE); await mp.click('button[type=submit]'); await mp.waitForSelector('.sidebar');
  for (const h of ['sections', 'sections/library', 'theme/fonts', 'details/site']) {
    await mp.goto(`${BASE}/gestionnaire-v2#/${h}`);
    await mp.waitForSelector({ sections: '.sec-card', 'sections/library': '.lib', 'theme/fonts': '.font-row', 'details/site': '#idf' }[h]); await mp.waitForTimeout(400);
    const o2 = await mp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(`[téléphone] gestionnaire #/${h} : aucun débordement`, o2 <= 1, `${o2}px`);
    await mp.screenshot({ path: `/tmp/mgr-mobile-${h.replace('/', '-')}.png`, fullPage: true });
  }
  await m.close();
} finally { await browser.close(); srv.kill(); }
const failed = results.filter(x => !x).length; console.log(`\n${results.length - failed}/${results.length} vérifications réussies`); process.exit(failed ? 1 : 0);
