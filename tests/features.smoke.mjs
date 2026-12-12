// Nouvelles fonctionnalités, de bout en bout avec de VRAIS clics :
// Produits › Sections (Sélection avec produit associé, Communauté avec lien Instagram), bandeau d'icônes de fin de page,
// Sections (vignettes, glisser-déposer, Personnaliser avec aperçu réel et annulation, Supprimer/Remettre),
// persistance après actualisation, ordinateur et téléphone. Usage : node tests/features.smoke.mjs
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const PORT = 4396, BASE = `http://localhost:${PORT}`, CODE = 'TEST0-CODE1-LOCAL-ONLY9';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
const srv = spawn(process.execPath, ['tests/ui-server.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise(r => srv.stdout.once('data', r));
const results = []; const check = (n, ok, i = '') => { results.push(ok); console.log(`${ok ? 'OK  ' : 'FAIL'} ${n}${i ? ' — ' + i : ''}`); };
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const BLOCK = [/supabase\.co|ipapi|er-api|firebase|gstatic|googletag|fonts\.g|google\.com|emailjs|wa\.me/, r => r.abort()];
const waitSite = async page => { await page.waitForFunction(() => document.documentElement.dataset.lux221V2 === 'ready', null, { timeout: 60000 }); await page.waitForTimeout(300); };
const order = page => page.$$eval('#view-home > [data-lux-block]', els => els.filter(e => !e.classList.contains('lux-off') && getComputedStyle(e).display !== 'none').map(e => e.dataset.luxBlock));
const publish = async page => { await page.click('[data-db=publish]'); await page.click('.modal [data-a=yes]'); await page.waitForSelector('text=Publié : le site public est à jour.'); await page.waitForTimeout(200); };
const apiCall = (page, path, method = 'GET', body) => page.evaluate(async ([p, m, b]) => { const r = await fetch('/api/admin/' + p, { method: m, credentials: 'same-origin', headers: b ? { 'Content-Type': 'application/json' } : {}, body: b ? JSON.stringify(b) : undefined }); return (await r.json()).data; }, [path, method, body]);

try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fr-SN', timezoneId: 'Africa/Dakar' });
  await ctx.route(...BLOCK);
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  const pub = await ctx.newPage(); pub.on('pageerror', e => errors.push('public: ' + e.message));

  // ---------- état d'origine : aucune publication => aucune section, aucun vide
  await pub.goto(`${BASE}/#/`); await waitSite(pub);
  let o = await order(pub);
  check('origine : Sélection absente (aucun titre, aucun vide), ancienne galerie en double supprimée', !o.includes('vitrine') && !o.includes('reseau') && await pub.evaluate(() => document.querySelector('#home-vitrine').classList.contains('lux-off') && document.querySelector('#home-vitrine').offsetHeight === 0 && !document.querySelector('#home-reseau')), o.join(' '));
  const g0 = await pub.evaluate(async () => { const t = [...document.querySelectorAll('#communityTrack .community-tile')]; await Promise.race([Promise.all(t.map(a => { const i = a.querySelector('img'); i.loading = 'eager'; return i.decode().catch(() => {}); })), new Promise(r => setTimeout(r, 8000))]); return { n: t.length, first: t[0]?.getAttribute('href') || '', loaded: t.filter(a => a.querySelector('img').naturalWidth === 600).length, src: t[0]?.querySelector('img').getAttribute('src'), title: document.querySelector('#home-communaute h2').textContent.replace(/\s+/g, ' ').trim(), more: document.querySelector('#home-communaute a[href="https://www.instagram.com/221__luxury"]')?.textContent.trim() }; });
  check('galerie « Suivez-nous @221__luxury » : les 9 vraies photos d’origine, liens d’origine, bouton « Voir plus » conservé', g0.n === 9 && g0.loaded === 9 && g0.first.startsWith('https://www.instagram.com/ngaakablinde_official') && /Suivez-nous @221__luxury/i.test(g0.title) && /Voir plus sur Instagram/i.test(g0.more || ''), JSON.stringify(g0));
  check('origine : bandeau d’icônes en dernière section, juste avant le pied de page', o.at(-1) === 'livraison' && await pub.evaluate(() => document.querySelector('#view-home').lastElementChild.id === 'home-livraison'));
  check('bandeau : 4 icônes alignées sur une ligne (ordinateur)', await pub.evaluate(() => { const t = [...document.querySelectorAll('#luxAssureList .lux-assure-item')].map(e => Math.round(e.getBoundingClientRect().top)); return t.length === 4 && new Set(t).size === 1; }));

  // ---------- gestionnaire
  await page.goto(`${BASE}/gestionnaire-v2`); await page.waitForSelector('#code');
  await page.fill('#code', CODE); await page.click('button[type=submit]'); await page.waitForSelector('.sidebar');
  // un vrai produit du catalogue (créé par l'API du gestionnaire, avec photo)
  const prod = await apiCall(page, 'products', 'POST', { name: 'Collier Test Sélection', price: 25000, description: 'Collier en acier doré, fermoir réglable.', category: 'Colliers', published: true });
  await apiCall(page, `products/${prod.id}/images`, 'POST', { dataUrl: 'data:image/png;base64,' + PNG.toString('base64') });
  check('produit réel créé pour l’association', Boolean(prod?.id && prod.slug));

  // ---------- Produits › Sections › Sélection
  await page.click('.nav a[data-page=products]'); await page.waitForSelector('.tabs');
  check('Produits : onglets Catalogue / Sélection / Communauté', (await page.textContent('.tabs')).includes('Sections › Sélection') && (await page.textContent('.tabs')).includes('Sections › Communauté'));
  await page.click('.tabs button:has-text("Sélection")'); await page.waitForSelector('#mgNew');
  check('Sélection : vide au départ, message clair', (await page.textContent('#mgList')).includes('Aucune publication'));
  await page.click('#mgNew'); await page.waitForSelector('#mgf');
  await page.locator('#mgImg input[type=file]').setInputFiles({ name: 'p.png', mimeType: 'image/png', buffer: PNG });
  await page.waitForSelector('#mgImg img');
  await page.fill('#mgf [name=name]', '@awa.test');
  await page.fill('#mgf [name=date]', '2026-12-01');
  await page.selectOption('#mgf [name=rating]', '4.5');
  await page.fill('#mgf [name=reviews]', '12');
  await page.fill('#mgf [name=comment]', 'Je le porte tous les jours (TEST).');
  await page.click('#mgProd [data-pick]'); await page.waitForSelector('.pp-item');
  await page.fill('#ppq', 'collier test'); await page.click('.pp-item');
  check('Sélectionner un produit : fiche reprise du catalogue (nom, prix, info)', /Collier Test Sélection/.test(await page.textContent('#mgProd')) && /25\s?000/.test(await page.textContent('#mgProd')) && (await page.textContent('#mgProd')).includes('acier doré'));
  // aperçu réel avant enregistrement
  await page.click('#mgPvB'); const fr = page.frameLocator('#mgPv iframe');
  await fr.locator('#home-vitrine .lux-sel-card').waitFor({ timeout: 60000 });
  check('aperçu réel (avant enregistrement) : publication et produit rendus par la vraie page', (await fr.locator('#home-vitrine').textContent()).includes('Collier Test Sélection') && await fr.locator('[data-lux-block=hero]').evaluate(e => e.offsetHeight === 0));
  await page.click('#mgSave'); await page.waitForSelector('.mg-card');
  check('publication enregistrée en brouillon, non publiée', await page.locator('.draftbar.dirty').count() === 1 && (await page.textContent('.mg-card')).includes('@awa.test'));
  await pub.reload(); await waitSite(pub);
  check('brouillon : rien ne change sur le site public', !(await order(pub)).includes('vitrine'));
  await publish(page);
  await pub.reload(); await waitSite(pub); o = await order(pub);
  check('publié : Sélection après la vidéo « maison » et avant les artistes', o.includes('vitrine') && o.indexOf('vitrine') === o.indexOf('maison') + 1 && o.indexOf('vitrine') < o.indexOf('communaute'), o.join(' '));
  const sel = await pub.evaluate(() => { const c = document.querySelector('#home-vitrine .lux-sel-card'); const a = c.querySelector('.lux-sel-product'); const img = c.querySelector('.lux-sel-photo img'); return { name: c.textContent, href: a?.getAttribute('href'), prodImg: a?.querySelector('img')?.getAttribute('src') || '', fit: getComputedStyle(img).objectFit, stars: c.querySelector('.lux-stars')?.getAttribute('aria-label') || '', heading: document.querySelector('#home-vitrine h2').textContent }; });
  check('site : photo, nom, date, étoiles, avis réels, commentaire', sel.name.includes('@awa.test') && sel.name.includes('Je le porte') && /4[,.]5/.test(sel.stars) && sel.name.includes('12') && sel.heading.includes('Portés par vous'), JSON.stringify(sel));
  check('site : produit associé (nom, prix, image du catalogue, lien vers la fiche), photo non déformée', sel.name.includes('Collier Test Sélection') && /25\s?000/.test(sel.name) && sel.href === `#/product?id=${prod.slug}` && sel.prodImg.length > 0, JSON.stringify(sel));
  check('photo cadrée sans déformation (object-fit: cover)', sel.fit === 'cover');
  // le catalogue change => la fiche suit
  await apiCall(page, `products/${prod.id}`, 'PATCH', { name: 'Collier Test Renommé', price: 27500 });
  await pub.reload(); await waitSite(pub);
  const sel2 = await pub.textContent('#home-vitrine .lux-sel-product');
  check('produit toujours à jour : nouveau nom et nouveau prix sans toucher à la publication', sel2.includes('Collier Test Renommé') && /27\s?500/.test(sel2), sel2);
  // ---------- carrousel : 4 publications, titre / texte / nombre visible réglés dans Produits › Sections › Sélection
  const sd = await apiCall(page, 'site/selection');
  const extra = [1, 2, 3].map(k => ({ ...sd.draft.items[0], id: 'extra-' + k, name: '@extra.' + k, comment: 'Publication ' + (k + 1) + ' (TEST).' }));
  await apiCall(page, 'site/selection', 'PUT', { value: { ...sd.draft, items: [...sd.draft.items, ...extra] } });
  await page.reload(); await page.waitForSelector('#selMeta');
  await page.fill('#selMeta [name=heading]', 'Ils portent 221 (TEST)');
  await page.fill('#selMeta [name=text]', 'Texte de section modifié (TEST).');
  await page.selectOption('#selMeta [name=desktop]', '2');
  await page.click('#selMetaSave'); await page.waitForSelector('text=Réglages de la section enregistrés');
  await page.click('#mgPvAll'); const pa = page.frameLocator('#pvAll iframe');
  await pa.locator('#home-vitrine .lux-sel-card >> nth=3').waitFor({ state: 'attached', timeout: 60000 });
  check('aperçu du carrousel complet (brouillon) avec titre modifié', (await pa.locator('#home-vitrine h2').textContent()).includes('Ils portent 221') && await pa.locator('#home-vitrine .lux-sel-card').count() === 4);
  await page.click('#drawer [data-x]');
  await publish(page); await pub.reload(); await waitSite(pub);
  await pub.locator('#home-vitrine').scrollIntoViewIfNeeded(); await pub.waitForTimeout(400);
  const c0 = await pub.evaluate(() => { const v = document.querySelector('#home-vitrine .lc-viewport'), cards = [...v.querySelectorAll('.lux-sel-card')]; return { h: document.querySelector('#home-vitrine h2').textContent, t: document.querySelector('#home-vitrine p.lede').textContent, n: cards.length, ratio: v.clientWidth / cards[0].getBoundingClientRect().width, dots: document.querySelectorAll('#home-vitrine .lc-dots button').length, overflow: document.documentElement.scrollWidth - innerWidth }; });
  check('site : titre et petit texte de la section personnalisés', c0.h.includes('Ils portent 221') && c0.t.includes('Texte de section modifié'), JSON.stringify(c0));
  check('carrousel : 2 publications visibles sur ordinateur (réglage), 3 indicateurs, aucun débordement de page', c0.ratio > 1.9 && c0.ratio < 2.2 && c0.dots === 3 && c0.overflow <= 1, JSON.stringify(c0));
  const pos = () => pub.evaluate(() => ({ x: Math.round(document.querySelector('#home-vitrine .lc-viewport').scrollLeft), on: [...document.querySelectorAll('#home-vitrine .lc-dots button')].findIndex(b => b.classList.contains('on')) }));
  await pub.click('#home-vitrine .lc-next'); await pub.waitForTimeout(900);
  const p1 = await pos();
  check('carrousel : flèche suivante → publication suivante, indicateur mis à jour', p1.x > 100 && p1.on === 1, JSON.stringify(p1));
  await pub.click('#home-vitrine .lc-prev'); await pub.waitForTimeout(900);
  check('carrousel : flèche précédente', (await pos()).x === 0);
  await pub.click('#home-vitrine .lc-prev'); await pub.waitForTimeout(900);
  check('carrousel : boucle (précédent depuis le début → dernière position)', (await pos()).on === 2);
  await pub.click('#home-vitrine .lc-dots button >> nth=0'); await pub.waitForTimeout(900);
  check('carrousel : clic sur un indicateur', (await pos()).on === 0);
  // glisser à la souris
  await pub.evaluate(() => document.querySelector('#home-vitrine .lc-viewport').scrollIntoView({ block: 'start', behavior: 'instant' })); await pub.waitForTimeout(300);
  const vb = await pub.locator('#home-vitrine .lc-viewport').boundingBox();
  await pub.mouse.move(vb.x + vb.width * .7, vb.y + 150); await pub.mouse.down();
  for (let k = 1; k <= 10; k++) { await pub.mouse.move(vb.x + vb.width * .7 - k * 40, vb.y + 150); await pub.waitForTimeout(16); }
  await pub.mouse.up(); await pub.waitForTimeout(900);
  const pd = await pos(); const url0 = pub.url();
  check('carrousel : glisser à la souris fait défiler, sans ouvrir de lien', pd.on === 1 && pub.url() === url0, JSON.stringify(pd));
  await pub.focus('#home-vitrine .lc-viewport'); await pub.keyboard.press('ArrowRight'); await pub.waitForTimeout(900);
  check('carrousel : flèches du clavier', (await pos()).on === 2);
  check('carrousel : photos non déformées (cadrage 4:5)', await pub.locator('#home-vitrine .lux-sel-photo >> nth=0').evaluate(f => { const r = f.getBoundingClientRect(); return Math.abs(r.width / r.height - .8) < .02 && getComputedStyle(f.querySelector('img')).objectFit === 'cover'; }));
  // tablette
  await pub.setViewportSize({ width: 820, height: 1100 }); await pub.waitForTimeout(500);
  check('carrousel tablette : 2 visibles, sans débordement', await pub.evaluate(() => { const v = document.querySelector('#home-vitrine .lc-viewport'); const r = v.clientWidth / v.querySelector('.lux-sel-card').getBoundingClientRect().width; return r > 1.9 && r < 2.2 && document.documentElement.scrollWidth - innerWidth <= 1; }));
  await pub.setViewportSize({ width: 1440, height: 900 }); await pub.waitForTimeout(300);
  // modifier puis désactiver
  await page.click('.mg-card >> nth=0 >> [data-ed]'); await page.waitForSelector('#mgf');
  await page.fill('#mgf [name=comment]', 'Commentaire modifié (TEST).'); await page.click('#mgSave'); await page.waitForSelector('text=Enregistré dans le brouillon');
  await publish(page); await pub.reload(); await waitSite(pub);
  check('modification d’une publication visible après publication', (await pub.textContent('#home-vitrine')).includes('Commentaire modifié'));
  // réordonner : la 4e monte d'un cran
  await page.click('.mg-card >> nth=3 >> [data-mv="-1"]'); await page.waitForSelector('text=Ordre enregistré');
  await page.click('.mg-card >> nth=1 >> [data-tg]'); await page.waitForSelector('text=Désactivée (brouillon)');
  await publish(page); await pub.reload(); await waitSite(pub);
  const names = await pub.$$eval('#home-vitrine .lux-sel-name', e => e.map(x => x.textContent.trim().toLowerCase()));
  check('ordre modifié et publication désactivée retirée du carrousel', names.length === 3 && names.join(' ') === '@awa.test @extra.3 @extra.2', names.join(' '));
  for (let k = 0; k < 4; k++) { const b = page.locator('.mg-card >> nth=' + k + ' >> [data-tg]'); if ((await b.textContent()).includes('Désactiver')) { await b.click(); await page.waitForSelector('text=Désactivée (brouillon)'); await page.waitForTimeout(200); } }
  await publish(page); await pub.reload(); await waitSite(pub);
  check('plus aucune publication active : la section Sélection disparaît entièrement', !(await order(pub)).includes('vitrine') && await pub.evaluate(() => document.querySelector('#home-vitrine').offsetHeight === 0));
  for (let k = 0; k < 4; k++) { await page.click('.mg-card >> nth=' + k + ' >> [data-tg]'); await page.waitForSelector('text=Activée (brouillon)'); await page.waitForTimeout(200); }
  await publish(page);

  // ---------- Produits › Sections › Communauté : la galerie existante
  await page.click('.tabs button:has-text("Communauté")'); await page.waitForSelector('.mg-tile');
  check('Communauté : les 9 photos déjà présentes sur le site sont là, en vignettes, dans le même ordre', await page.locator('.mg-tile').count() === 9 && (await page.textContent('.mg-tile >> nth=0')).includes('@ngaakablinde_official') && await page.locator('.mg-tile img').evaluateAll(async a => { await Promise.race([Promise.all(a.map(i => i.decode().catch(() => {}))), new Promise(r => setTimeout(r, 8000))]); return a.every(i => i.naturalWidth === 600); }));
  await page.click('.mg-tile >> nth=0 >> [data-view]'); await page.waitForSelector('.lightbox img');
  check('visualiser une photo en grand', await page.locator('.lightbox img').evaluate(i => i.getAttribute('src').endsWith('communaute-01.webp'))); await page.click('.lightbox [data-close]');
  await page.click('#mgNew'); await page.waitForSelector('#mgf');
  await page.locator('#mgImg input[type=file]').setInputFiles({ name: 'c.png', mimeType: 'image/png', buffer: PNG }); await page.waitForSelector('#mgImg img');
  await page.fill('#mgf [name=name]', '@fatou.test');
  await page.fill('#mgf [name=instagram]', 'https://exemple.com/pas-instagram');
  check('lien Instagram invalide signalé', (await page.textContent('#igTest')).includes('pas un lien Instagram'));
  await page.click('#mgSave'); await page.waitForTimeout(500);
  check('lien Instagram invalide refusé à l’enregistrement', await page.locator('#mgf').count() === 1);
  await page.fill('#mgf [name=instagram]', '@fatou.test');
  check('identifiant @ transformé en lien valide', (await page.textContent('#igTest')).includes('https://www.instagram.com/fatou.test/'));
  await page.click('#mgSave'); await page.waitForSelector('.mg-tile >> nth=9');
  // désactiver la 2e, supprimer la 9e, changer le lien de la 1re, remplacer la photo de la 3e
  await page.click('.mg-tile >> nth=1 >> [data-tg]'); await page.waitForSelector('text=Désactivée (brouillon)');
  await page.click('.mg-tile >> nth=8 >> [data-rm]'); await page.click('.modal [data-a=yes]'); await page.waitForSelector('text=Supprimée du brouillon');
  await page.click('.mg-tile >> nth=0 >> [data-ed]'); await page.waitForSelector('#mgf'); await page.fill('#mgf [name=instagram]', '@nouveau.compte'); await page.click('#mgSave'); await page.waitForSelector('text=Enregistré dans le brouillon');
  await page.locator('.mg-tile >> nth=2 >> [data-rep]').setInputFiles({ name: 'r.png', mimeType: 'image/png', buffer: PNG }); await page.waitForSelector('text=Photo remplacée');
  check('brouillon : 9 photos (8 d’origine + la nouvelle à la suite), la 2e désactivée', await page.locator('.mg-tile').count() === 9 && (await page.textContent('.mg-tile >> nth=8')).includes('@fatou.test') && (await page.getAttribute('.mg-tile >> nth=1', 'class')).includes('off'));
  await pub.reload(); await waitSite(pub);
  check('avant publication : la galerie publique est inchangée', await pub.locator('#communityTrack .community-tile').count() === 9);
  await publish(page);
  await pub.reload(); await waitSite(pub);
  const g1 = await pub.evaluate(() => [...document.querySelectorAll('#communityTrack .community-tile')].map(a => ({ href: a.getAttribute('href'), target: a.target, rel: a.rel, src: a.querySelector('img').getAttribute('src') })));
  check('publié : nouvelle photo dans la MÊME galerie, à la suite, nouvel onglet', g1.length === 8 && g1.at(-1).href === 'https://www.instagram.com/fatou.test/' && g1.at(-1).target === '_blank' && g1.at(-1).rel.includes('noopener'), JSON.stringify(g1.map(x => x.href)));
  check('publié : photo désactivée et photo supprimée retirées, lien modifié, photo remplacée', !g1.some(x => /dudufaitdesvideos|akatsuki/.test(x.href)) && g1[0].href === 'https://www.instagram.com/nouveau.compte/' && !g1[1].src.includes('communaute-03') && g1[1].src.includes('/site/community/'), JSON.stringify(g1.map(x => x.src.slice(-30))));
  check('galerie : une seule galerie communauté sur la page (aucun doublon)', await pub.locator('#view-home .community-carousel').count() === 1 && await pub.locator('#home-reseau').count() === 0);
  // carrousel de la galerie : flèche suivante et indicateurs
  await pub.locator('#home-communaute').scrollIntoViewIfNeeded();
  const dots = await pub.locator('#home-communaute .lc-dots button').count();
  await pub.click('#home-communaute .carousel-next'); await pub.waitForTimeout(900);
  check('galerie : flèche suivante, défilement fluide, indicateurs de position', dots === 8 - 4 + 1 && await pub.evaluate(() => document.querySelector('#home-communaute .lc-viewport').scrollLeft > 50) && await pub.locator('#home-communaute .lc-dots button.on').evaluate(b => [...b.parentNode.children].indexOf(b) === 1), String(dots));

  // ---------- Sections : vignettes, aperçu, personnaliser, glisser-déposer, supprimer
  await page.click('.nav a[data-page=sections]'); await page.waitForSelector('.sec-card');
  check('Sections : chaque section a sa vignette, son nom, son état, sa position et 5 actions', await page.locator('.sec-card .th').count() === 13 && await page.locator('#secOn .sec-card .sec-pos').count() === await page.locator('#secOn .sec-card').count() && await page.locator('.sec-card[data-id=nouveautes] [data-act]').count() >= 5);
  check('vignettes des nouvelles sections : vraies photos et vraies icônes', await page.locator('.sec-card[data-id=vitrine] .th i[style]').count() >= 1 && await page.locator('.sec-card[data-id=livraison] .th-icons svg').count() === 4 && await page.locator('.sec-card[data-id=communaute] .th i[style]').count() === 4);
  // glisser-déposer : Promo au-dessus de Collections
  await page.setViewportSize({ width: 1440, height: 2400 }); await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(600);
  const src = await page.locator('#secOn .sec-card[data-id=promo] .sec-top strong').boundingBox();
  const dst = await page.locator('#secOn .sec-card[data-id=collections]').boundingBox();
  await page.mouse.move(src.x + 10, src.y + src.height / 2); await page.mouse.down();
  for (let k = 1; k <= 12; k++) { await page.mouse.move(src.x + 10, src.y + (dst.y + 8 - src.y) * k / 12); await page.waitForTimeout(30); }
  await page.mouse.up();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForSelector('text=Ordre enregistré');
  let ids = await page.$$eval('#secOn .sec-card', els => els.map(e => e.dataset.id));
  check('glisser-déposer : ordre modifié et enregistré', ids.indexOf('promo') === ids.indexOf('collections') - 1, ids.join(' '));
  // Aperçu isolé
  await page.click('.sec-card[data-id=livraison] [data-act=preview]');
  const pf = page.frameLocator('#pvx iframe'); await pf.locator('#home-livraison').waitFor({ timeout: 60000 });
  check('Aperçu : seule la section demandée est rendue par la vraie page', await pf.locator('#home-livraison').evaluate(e => e.offsetHeight > 50) && await pf.locator('[data-lux-block=hero]').evaluate(e => e.offsetHeight === 0));
  await page.click('#drawer [data-x]');
  // Personnaliser « Nouveautés » : police et taille du titre, couleur de description, alignement
  await page.click('.sec-card[data-id=nouveautes] [data-act=custom] >> nth=0'); await page.waitForSelector('#czf');
  const cf = page.frameLocator('#czpv iframe'); await cf.locator('#home-nouveautes').waitFor({ timeout: 60000 });
  await page.waitForFunction(() => document.querySelector('#czpv [data-st]').textContent.includes('Rendu réel'));
  const before = await cf.locator('#home-nouveautes h2').evaluate(e => parseFloat(getComputedStyle(e).fontSize));
  await page.selectOption('#czf [data-k=title_font]', 'montserrat');
  await page.locator('#czf [data-k=title_scale]').fill('1.4');
  await page.locator('#czf [data-k=title_scale]').dispatchEvent('input');
  await page.click('#czf [data-seg=align] [data-v=left]');
  await page.waitForTimeout(700);
  const live = await cf.locator('#home-nouveautes h2').evaluate(e => ({ size: parseFloat(getComputedStyle(e).fontSize), font: getComputedStyle(e).fontFamily, align: getComputedStyle(e).textAlign }));
  check('Personnaliser : aperçu réel mis à jour en direct, sans enregistrer', live.size > before * 1.25 && /Montserrat/.test(live.font) && live.align === 'left', JSON.stringify({ before, ...live }));
  await page.click('#czReset'); await page.waitForSelector('#czf'); await page.waitForTimeout(300);
  check('Annuler les changements : réglages revenus à l’état enregistré', await page.inputValue('#czf [data-k=title_font]') === '' && await page.inputValue('#czf [data-k=title_scale]') === '1');
  await page.selectOption('#czf [data-k=title_font]', 'montserrat');
  await page.locator('#czf [data-k=title_scale]').fill('1.4'); await page.locator('#czf [data-k=title_scale]').dispatchEvent('input');
  await page.selectOption('#czf [data-k=text_font]', 'inter');
  await page.click('#czSave'); await page.waitForSelector('text=Apparence enregistrée');
  // bandeau d'icônes : changer une icône et un titre
  await page.click('.sec-card[data-id=livraison] [data-act=edit]'); await page.waitForSelector('#bxItems .ic-pick');
  check('éditeur du bandeau : 4 éléments, icône choisie dans une liste', await page.locator('#bxItems .item-row').count() === 4 && await page.locator('#bf [name=text]').count() === 0);
  await page.selectOption('#bxItems .item-row >> nth=0 >> [data-k=icon]', 'diamant');
  await page.fill('#bxItems .item-row >> nth=0 >> [data-k=title]', 'Livraison express (TEST)');
  await page.click('#bsave'); await page.waitForSelector('.sec-card');
  // Supprimer (retirer de la page) le bandeau défilant puis le remettre
  await page.click('.sec-card[data-id=strip] [data-act=delete]'); await page.fill('#tcIn', await page.$eval('.modal strong', e => e.textContent)); await page.click('.modal [data-a=yes]');
  await page.waitForSelector('text=retirée de la page');
  check('Supprimer : section retirée de la page, restaurable', (await page.textContent('.sec-card[data-id=strip]')).includes('Retirée de la page') && await page.locator('.sec-card[data-id=strip] [data-act=toggle]').textContent().then(t => t.includes('Remettre')));
  await publish(page);
  await pub.reload(); await waitSite(pub); o = await order(pub);
  const st = await pub.evaluate(() => { const h = document.querySelector('#home-nouveautes h2'), p = document.querySelector('#home-livraison .lux-assure-item strong'); return { font: getComputedStyle(h).fontFamily, other: getComputedStyle(document.querySelector('#home-collections h2')).fontFamily, first: p.textContent, icon: document.querySelector('#home-livraison .lux-assure-icon svg').innerHTML.length }; });
  check('site : police du titre propre à la section, les autres sections inchangées', /Montserrat/.test(st.font) && !/Montserrat/.test(st.other), JSON.stringify(st));
  check('site : icône et titre du bandeau modifiés', /Livraison express/i.test(st.first));
  check('site : ordre glissé-déposé appliqué, bandeau retiré sans espace vide', o.indexOf('promo') < o.indexOf('collections') && !o.includes('strip') && await pub.evaluate(() => document.querySelector('[data-lux-block=strip]').offsetHeight === 0), o.join(' '));
  // remettre le bandeau
  await page.click('.sec-card[data-id=strip] [data-act=toggle]'); await page.waitForSelector('text=remise sur la page');
  check('Remettre sur la page : section de nouveau active', !(await page.textContent('.sec-card[data-id=strip]')).includes('Retirée'));

  // ---------- persistance après actualisation
  await page.reload(); await page.waitForSelector('.sec-card');
  ids = await page.$$eval('#secOn .sec-card', els => els.map(e => e.dataset.id));
  check('persistance : ordre et sections conservés après actualisation', ids.indexOf('promo') < ids.indexOf('collections') && ids.includes('strip'));
  await page.goto(`${BASE}/gestionnaire-v2#/products/selection`); await page.waitForSelector('.mg-card');
  check('persistance : publication et produit associé conservés', (await page.textContent('.mg-card >> nth=0')).includes('Collier Test Renommé') && (await page.textContent('.mg-card >> nth=0')).includes('Commentaire modifié'));

  // ---------- téléphone
  const m = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'fr-SN', timezoneId: 'Africa/Dakar' });
  await m.route(...BLOCK);
  const mp = await m.newPage(); mp.on('pageerror', e => errors.push('mobile: ' + e.message));
  await mp.goto(`${BASE}/#/`); await waitSite(mp);
  const mob = await mp.evaluate(() => {
    const items = [...document.querySelectorAll('#luxAssureList .lux-assure-item')].map(e => e.getBoundingClientRect());
    const overlap = items.some((a, i) => items.some((b, j) => i < j && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1));
    const card = document.querySelector('#home-vitrine .lux-sel-card').getBoundingClientRect();
    return { overflow: document.documentElement.scrollWidth - innerWidth, overlap, cols: new Set(items.map(r => Math.round(r.left))).size, card: card.width };
  });
  check('téléphone : pas de débordement, icônes sans chevauchement (2 colonnes), cartes Sélection lisibles', mob.overflow <= 1 && !mob.overlap && mob.cols === 2 && mob.card > 280, JSON.stringify(mob));
  // glissement tactile (geste réel du doigt) sur le carrousel Sélection
  await mp.evaluate(() => document.querySelector('#home-vitrine .lc-viewport').scrollIntoView({ block: 'center', behavior: 'instant' })); await mp.waitForTimeout(400);
  const mb = await mp.locator('#home-vitrine .lc-viewport').boundingBox();
  const cdp = await m.newCDPSession(mp);
  { const y = Math.round(Math.max(mb.y, 0) + 160), x0 = Math.round(mb.x + mb.width * .8);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y }] });
    for (let k = 1; k <= 12; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 - k * 20, y }] }); await mp.waitForTimeout(16); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
  await mp.waitForTimeout(1200);
  const sw = await mp.evaluate(() => { const v = document.querySelector('#home-vitrine .lc-viewport'), c = v.querySelector('.lux-sel-card'); return { x: v.scrollLeft, step: c.nextElementSibling.offsetLeft - c.offsetLeft, on: [...document.querySelectorAll('#home-vitrine .lc-dots button')].findIndex(b => b.classList.contains('on')), vis: v.clientWidth / c.getBoundingClientRect().width }; });
  check('téléphone : glissement au doigt → publication suivante (accrochage net), 1 publication visible + aperçu de la suivante', Math.abs(sw.x - sw.step) < 3 && sw.on === 1 && sw.vis > 1 && sw.vis < 1.4, JSON.stringify(sw));
  const mm = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'fr-SN', timezoneId: 'Africa/Dakar' });
  await mm.route(...BLOCK);
  const ma = await mm.newPage(); ma.on('pageerror', e => errors.push('mobile admin: ' + e.message));
  await ma.goto(`${BASE}/gestionnaire-v2`); await ma.waitForSelector('#code'); await ma.fill('#code', CODE); await ma.click('button[type=submit]'); await ma.waitForSelector('.topbar');
  for (const h of ['#/sections', '#/products/selection', '#/products/community']) {
    await ma.evaluate(x => { location.hash = x; }, h); await ma.waitForSelector(h === '#/sections' ? '.sec-card' : '.mg-head'); await ma.waitForTimeout(300);
    const ov = await ma.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check(`gestionnaire téléphone ${h} : aucun débordement`, ov <= 1, String(ov));
  }
  await page.screenshot({ path: '/tmp/feat-sections.png' });
  await pub.screenshot({ path: '/tmp/feat-public.png', fullPage: false });
  check('aucune erreur JavaScript', errors.length === 0, errors.join(' | '));
} catch (e) {
  console.error(e); results.push(false);
} finally {
  await browser.close(); srv.kill();
  const ok = results.filter(Boolean).length; console.log(`\n${ok}/${results.length} vérifications réussies`);
  process.exit(ok === results.length ? 0 : 1);
}
