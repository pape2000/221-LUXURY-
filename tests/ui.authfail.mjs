// Gestionnaire avec identifiants Supabase refusés : accès par code possible, chaque section l'indique clairement.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const PORT = 4397, BASE = `http://localhost:${PORT}`;
const srv = spawn(process.execPath, ['tests/ui-server.mjs', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, SIM_AUTH_FAIL: '1' } });
await new Promise(r => srv.stdout.once('data', r));
const res = []; const check = (n, ok, i = '') => { res.push(ok); console.log(`${ok ? 'OK  ' : 'FAIL'} ${n}${i ? ' — ' + i : ''}`); };
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
try {
  for (const vp of [{ n: 'ordinateur', w: 1440, h: 900 }, { n: 'téléphone', w: 390, h: 844 }]) {
    const p = await b.newPage({ viewport: { width: vp.w, height: vp.h } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(`${BASE}/gestionnaire-v2`); await p.fill('#code', 'TEST0-CODE1-LOCAL-ONLY9'); await p.click('button[type=submit]');
    await p.waitForSelector('.sidebar', { timeout: 10000 }).catch(() => {});
    check(`[${vp.n}] accès au gestionnaire avec le code malgré le refus Supabase`, await p.locator('.sidebar').count() === 1);
    for (const h of ['overview', 'orders', 'products', 'variants', 'categories', 'promos', 'labels', 'sections', 'theme', 'details']) {
      if (vp.n === 'téléphone') await p.click('#menu');
      await p.click(`.nav a[data-page=${h}]`);
      await p.waitForSelector(`#page > [data-page=${h}][data-ready]`, { timeout: 10000 }).catch(() => {}); await p.waitForFunction(() => !document.querySelector('#page .skeleton'), null, { timeout: 8000 }).catch(() => {});
      const t = await p.textContent('#page');
      const okMsg = h === 'details' ? /Identifiants refusés|SUPABASE_AUTH_FAILED|Indisponible/.test(t) : t.includes('Connexion à la base refusée');
      check(`[${vp.n}] ${h} : état « base refusée » affiché, aucune donnée inventée`, okMsg, okMsg ? '' : t.slice(0, 160));
    }
    if (vp.n === 'téléphone') await p.click('#menu');
    await p.click('.nav a[data-page=settings]');
    await p.waitForSelector('#sbt', { timeout: 8000 }).catch(() => {});
    check(`[${vp.n}] paramètres : carte de connexion Supabase et test du mot de passe`, await p.locator('text=Identifiants refusés').count() > 0 && await p.locator('#sbt').count() === 1);
    if (vp.n === 'ordinateur') {
      await p.fill('#sbt [name=password]', 'mauvais-mot-de-passe'); await p.click('#sbt button');
      await p.waitForSelector('text=Mot de passe refusé', { timeout: 8000 }).catch(() => {});
      check('test d’un mot de passe : refus affiché, champ vidé', await p.locator('text=Mot de passe refusé').count() === 1 && await p.inputValue('#sbt [name=password]') === '');
      await p.screenshot({ path: '/tmp/ui-authfail-settings.png', fullPage: true });
    }
    check(`[${vp.n}] aucune erreur JavaScript`, errs.length === 0, errs.join(' | '));
    await p.close();
  }
} finally { await b.close(); srv.kill(); }
const f = res.filter(x => !x).length; console.log(`\n${res.length - f}/${res.length} vérifications réussies`); process.exit(f ? 1 : 0);
