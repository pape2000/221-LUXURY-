// Ajout de photographies dans Produits › Sections › Sélection et Communauté, de bout en bout, avec de VRAIES photos
// (taille appareil photo) : sélection du fichier → aperçu immédiat → envoi au stockage (même règle que Supabase :
// 1er dossier = compte propriétaire) → adresse enregistrée → affichage → persistance après actualisation → site public.
// Comprend le cas Safari (pas d'encodage WebP). Usage : node tests/photos.smoke.mjs
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const PORT = 4402, BASE = `http://localhost:${PORT}`, CODE = 'TEST0-CODE1-LOCAL-ONLY9', OWNER = '11111111-1111-1111-1111-111111111111';
const PHOTO1 = '/tmp/realphotos/photo-1.jpg', PHOTO2 = '/tmp/realphotos/photo-2.jpg';
const srv = spawn(process.execPath, ['tests/ui-server.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise(r => srv.stdout.once('data', r));
const results = []; const check = (n, ok, i = '') => { results.push(ok); console.log(`${ok ? 'OK  ' : 'FAIL'} ${n}${i ? ' — ' + i : ''}`); };
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const STORE_URL = /^https:\/\/[^/]+\.supabase\.co\/storage\/v1\/object\/public\/product-images\/(.+)$/;
const setup = async (ctx) => {
  // les photos envoyées au (faux) stockage sont réellement relues depuis celui-ci
  await ctx.route(/supabase\.co\/storage\/v1\/object\/public\//, async r => { const m = STORE_URL.exec(r.request().url()); const res = await fetch(`${BASE}/__storage/${m[1]}`); r.fulfill({ status: res.status, headers: { 'content-type': res.headers.get('content-type') || 'image/jpeg' }, body: Buffer.from(await res.arrayBuffer()) }); });
  await ctx.route(/supabase\.co\/(?!storage)|ipapi|er-api|firebase|gstatic|googletag|fonts\.g|google\.com|emailjs|wa\.me/, r => r.abort());
};
const waitSite = async p => { await p.waitForFunction(() => document.documentElement.dataset.lux221V2 === 'ready', null, { timeout: 60000 }); await p.waitForTimeout(300); };
const publish = async page => { await page.click('[data-db=publish]'); await page.click('.modal [data-a=yes]'); await page.waitForSelector('text=Publié : le site public est à jour.'); await page.waitForTimeout(200); };
const imgInfo = (page, sel) => page.$eval(sel, async i => { if (!i.complete) await new Promise(r => { i.onload = i.onerror = r; }); return { src: i.getAttribute('src'), w: i.naturalWidth, h: i.naturalHeight }; });

try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fr-SN' });
  await setup(ctx);
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(`${BASE}/gestionnaire-v2`); await page.fill('#code', CODE); await page.click('button[type=submit]'); await page.waitForSelector('.sidebar');

  // ---------- Sélection
  await page.goto(`${BASE}/gestionnaire-v2#/products/selection`); await page.waitForSelector('#mgNew');
  await page.click('#mgNew'); await page.waitForSelector('#mgImg input[type=file]', { state: 'attached' });
  check('sélecteur de fichiers : toutes les photos acceptées (JPEG, PNG, HEIC converti…)', await page.getAttribute('#mgImg input[type=file]', 'accept') === 'image/*');
  const t0 = Date.now();
  await page.setInputFiles('#mgImg input[type=file]', PHOTO1);
  const pv = await page.waitForSelector('#mgImg .img-pick-pv img[src^="blob:"]', { state: 'attached', timeout: 3000 }).then(() => Date.now() - t0, () => -1);
  check('photo reconnue immédiatement : aperçu affiché pendant l’envoi', pv >= 0 && pv < 1500, pv + ' ms');
  await page.waitForSelector('#mgImg .img-pick-pv img[src*="/storage/v1/object/public/product-images/"]', { timeout: 20000 });
  const a = await imgInfo(page, '#mgImg .img-pick-pv img');
  check('photo envoyée au stockage dans le dossier autorisé (compte propriétaire) et relue', a.src.includes(`/product-images/${OWNER}/site/selection/`) && a.w > 0, JSON.stringify(a));
  check('photo de 4032×3024 réduite (≤ 1800 px), proportions conservées', Math.max(a.w, a.h) <= 1800 && Math.abs(a.w / a.h - 4032 / 3024) < .01, `${a.w}×${a.h}`);
  await page.fill('#mgf [name=name]', '@photo.reelle'); await page.fill('#mgf [name=comment]', 'Vraie photo (TEST).');
  await page.click('#mgSave'); await page.waitForSelector('.mg-card');
  check('photo présente dans la publication enregistrée', await page.getAttribute('.mg-card .mg-photo img', 'src') === a.src);
  await page.reload(); await page.waitForSelector('.mg-card');
  const after = await imgInfo(page, '.mg-card .mg-photo img');
  check('après actualisation : la publication garde sa photo (adresse enregistrée et lisible)', after.src === a.src && after.w > 0);
  await publish(page);
  const pub = await ctx.newPage(); pub.on('pageerror', e => errors.push('public: ' + e.message));
  await pub.goto(`${BASE}/#/`); await waitSite(pub);
  await pub.locator('#home-vitrine').scrollIntoViewIfNeeded();
  const sp = await imgInfo(pub, '#home-vitrine .lux-sel-photo img');
  check('site public : la photo apparaît dans le carrousel Sélection', sp.src === a.src && sp.w > 0, JSON.stringify(sp));

  // ---------- Communauté
  await page.goto(`${BASE}/gestionnaire-v2#/products/community`); await page.waitForSelector('.mg-tile');
  const before = await page.locator('.mg-tile').count();
  await page.click('#mgNew'); await page.waitForSelector('#mgImg input[type=file]', { state: 'attached' });
  await page.setInputFiles('#mgImg input[type=file]', PHOTO2);
  const pv2 = await page.waitForSelector('#mgImg .img-pick-pv img[src^="blob:"]', { state: 'attached', timeout: 3000 }).then(() => true, () => false);
  await page.waitForSelector('#mgImg .img-pick-pv img[src*="/site/community/"]', { timeout: 20000 });
  const c = await imgInfo(page, '#mgImg .img-pick-pv img');
  check('Communauté : aperçu immédiat puis photo enregistrée dans son propre dossier', pv2 && c.src.includes(`/product-images/${OWNER}/site/community/`) && c.w > 0 && c.h > c.w, JSON.stringify(c));
  await page.fill('#mgf [name=name]', '@nouvelle.photo'); await page.fill('#mgf [name=instagram]', '@nouvelle.photo');
  await page.click('#mgSave'); await page.waitForSelector(`.mg-tile >> nth=${before}`);
  const tiles = await page.$$eval('.mg-tile .mg-photo img', l => l.map(i => i.getAttribute('src')));
  check('Communauté : nouvelle photo ajoutée à la suite, les 9 photos d’origine conservées', tiles.length === before + 1 && tiles.at(-1) === c.src && tiles.slice(0, 9).every((s, k) => s.endsWith(`communaute-0${k + 1}.webp`)), tiles.length + '');
  // remplacer une photo d'origine (3e) par une vraie photo
  await page.setInputFiles('.mg-tile >> nth=2 >> [data-rep]', PHOTO1); await page.waitForSelector('text=Photo remplacée');
  await page.reload(); await page.waitForSelector('.mg-tile');
  const t2 = await page.$$eval('.mg-tile .mg-photo img', l => l.map(i => ({ src: i.getAttribute('src'), w: i.naturalWidth })));
  check('après actualisation : photo ajoutée et photo remplacée conservées, Selection indépendante', t2.length === before + 1 && t2.at(-1).src === c.src && t2[2].src.includes('/site/community/') && t2[0].src.endsWith('communaute-01.webp'), JSON.stringify(t2.map(x => x.src.slice(-26))));
  await publish(page);
  await pub.reload(); await waitSite(pub);
  const g = await pub.$$eval('#communityTrack .community-tile img', l => l.map(i => i.getAttribute('src')));
  await pub.locator('#home-communaute').scrollIntoViewIfNeeded();
  check('site public : la nouvelle photo est dans la galerie « Suivez-nous », avec les photos existantes', g.length === 10 && g.at(-1) === c.src && g[0].endsWith('communaute-01.webp') && g[2].includes('/site/community/'), g.length + '');
  const sel2 = await pub.$$eval('#home-vitrine .lux-sel-photo img', l => l.map(i => i.getAttribute('src')));
  check('les deux rubriques restent indépendantes (Sélection inchangée)', sel2.length === 1 && sel2[0] === a.src);

  // ---------- Safari : pas d'encodage WebP → bascule JPEG, poids maîtrisé
  const sf = await browser.newContext({ viewport: { width: 1280, height: 860 }, locale: 'fr-SN' });
  await setup(sf);
  await sf.addInitScript(() => { const o = HTMLCanvasElement.prototype.toDataURL; HTMLCanvasElement.prototype.toDataURL = function (t, q) { return o.call(this, t === 'image/webp' ? 'image/png' : t, q); }; });
  const sp2 = await sf.newPage(); sp2.on('pageerror', e => errors.push('safari: ' + e.message));
  let bodySize = 0; sp2.on('request', r => { if (r.url().endsWith('/api/admin/site/media')) bodySize = (r.postData() || '').length; });
  await sp2.goto(`${BASE}/gestionnaire-v2`); await sp2.fill('#code', CODE); await sp2.click('button[type=submit]'); await sp2.waitForSelector('.sidebar');
  await sp2.goto(`${BASE}/gestionnaire-v2#/products/selection`); await sp2.waitForSelector('#mgNew');
  await sp2.click('#mgNew'); await sp2.setInputFiles('#mgImg input[type=file]', PHOTO2);
  await sp2.waitForSelector('#mgImg .img-pick-pv img[src*="/site/selection/"]', { timeout: 20000 });
  const s3 = await imgInfo(sp2, '#mgImg .img-pick-pv img');
  check('Safari (sans WebP) : la photo part en JPEG léger et s’affiche', /\.jpg$/.test(s3.src) && s3.w > 0 && bodySize > 0 && bodySize < 3_000_000, `${s3.src.slice(-30)} · ${Math.round(bodySize / 1024)} Ko envoyés`);

  await page.goto(`${BASE}/gestionnaire-v2#/products/selection`); await page.waitForSelector('.mg-card');
  await page.screenshot({ path: '/tmp/photos-selection.png' });
  check('aucune erreur JavaScript', errors.length === 0, errors.join(' | '));
} catch (e) { console.error(e); results.push(false); }
finally {
  await browser.close(); srv.kill();
  const ok = results.filter(Boolean).length; console.log(`\n${ok}/${results.length} vérifications réussies`);
  process.exit(ok === results.length ? 0 : 1);
}
