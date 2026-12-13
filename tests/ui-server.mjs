// Serveur LOCAL de démonstration/test du gestionnaire v2 : fichiers statiques + API réelles,
// branchées sur le faux Supabase en mémoire (données de test uniquement).
// Usage : node tests/ui-server.mjs [port]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createFakeSupabase } from './fake-supabase.mjs';
import * as auth from '../api/_lib/auth.js';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
export const TEST_CODE = 'TEST0-CODE1-LOCAL-ONLY9';
process.env.MANAGER_SESSION_SECRET ||= 'local-test-secret-'.padEnd(48, 'x');
process.env.MANAGER_ACCESS_CODE_HASH = auth.hashAccessCode(TEST_CODE);
process.env.MANAGER_SUPABASE_EMAIL = 'owner@test.local';
process.env.MANAGER_SUPABASE_PASSWORD = 'test';

const fake = createFakeSupabase();
globalThis.fetch = fake.fetch;
if (process.env.SIM_AUTH_FAIL) {
  // Simulation du cas réel : Supabase refuse les identifiants du compte serveur.
  globalThis.fetch = async (url, init) => String(url).includes('/auth/v1/token')
    ? new Response(JSON.stringify({ error_code: 'invalid_credentials' }), { status: 400 })
    : fake.fetch(url, init);
}
const S = fake.db.stores[0].id;
const P = (id, slug, name, price, extra = {}) => ({ id, store_id: S, slug, name, price, published: true, categories: [], created_at: new Date().toISOString(), ...extra });
fake.db.products.push(
  P('aaaaaaaa-0000-0000-0000-000000000001', 'chaine-cubaine', 'Chaîne Cubaine (TEST)', 45000, { category: 'Chaînes', stock: 4 }),
  P('aaaaaaaa-0000-0000-0000-000000000002', 'bague-signature', 'Bague Signature (TEST)', 25000, { category: 'Bagues', old_price: 30000 }),
  P('aaaaaaaa-0000-0000-0000-000000000003', 'lunettes-noires', 'Lunettes Noires (TEST)', 35000, { category: 'Lunettes', published: false, stock: 0 })
);
fake.db.product_variants.push({ id: 'cccccccc-0000-0000-0000-000000000001', product_id: 'aaaaaaaa-0000-0000-0000-000000000001', size: '50 cm', price: 50000, stock: 2, sort_order: 0 });
const day = n => new Date(Date.now() - n * 864e5);
fake.db.mgr_visits_daily = Array.from({ length: 20 }, (_, i) => ({ store_id: S, day: day(i).toISOString().slice(0, 10), visits: 20 + ((i * 7) % 15), unique_visitors: 10 }));
fake.db.mgr_orders = [0, 1, 3].map((n, i) => ({ id: `eeeeeeee-0000-0000-0000-00000000000${i}`, store_id: S, order_number: `221-TEST000${i}`, idempotency_key: 'k' + i, customer_name: ['Awa (TEST)', 'Moussa (TEST)', 'Fatou (TEST)'][i], customer_phone: '+221770000000', delivery_city: 'Dakar', delivery_label: 'Livraison à Dakar', subtotal: 45000, shipping_fee: 2000, discount_amount: 0, total: 47000, status: ['pending', 'completed', 'confirmed'][i], payment_status: i === 1 ? 'paid' : 'unpaid', email_status: 'sent', payment_method: 'Paiement à la livraison', is_test: false, price_check: {}, created_at: day(n).toISOString() }));
fake.db.mgr_order_items = fake.db.mgr_orders.map(o => ({ id: crypto.randomUUID(), order_id: o.id, store_id: S, product_id: 'aaaaaaaa-0000-0000-0000-000000000001', product_name: 'Chaîne Cubaine (TEST)', quantity: 1, unit_price: 45000, line_total: 45000 }));
fake.db.mgr_order_events = fake.db.mgr_orders.map(o => ({ id: crypto.randomUUID(), order_id: o.id, store_id: S, to_status: 'pending', description: 'Commande reçue depuis le site.', created_at: o.created_at }));

const { default: admin } = await import('../api/admin.js');
const { default: shop } = await import('../api/shop.js');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg' };

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  // Le cookie __Host- exige HTTPS : en local (http) on retire « Secure » et le préfixe uniquement pour ce serveur de test.
  const setHeader = res.setHeader.bind(res);
  res.setHeader = (k, v) => setHeader(k, k.toLowerCase() === 'set-cookie' ? String(v).replace('; Secure', '').replace('__Host-', '') : v);
  if (req.headers.cookie) req.headers.cookie = req.headers.cookie.replace('mgr221_session', '__Host-mgr221_session');
  const m = /^\/api\/(admin|shop)\/(.*)$/.exec(u.pathname);
  if (m) { req.url = `/api/${m[1]}?route=${encodeURIComponent(m[2])}&${u.searchParams}`; return (m[1] === 'admin' ? admin : shop)(req, res); }
  // photos envoyées dans le faux stockage (servies pour l'affichage dans les tests)
  if (u.pathname.startsWith('/__storage/')) { const o = fake.objects.get(decodeURIComponent(u.pathname.slice(11))); if (!o) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': o.type }); return res.end(o.body); }
  if (u.pathname === '/site' || u.pathname === '/') {
    // Reproduit api/public.js : page publique + scripts injectés (dont le pont v2).
    const html = fs.readFileSync(path.join(ROOT, 'static-index.html'), 'utf8');
    const prelude = '<script>var handleFirebaseRedirect=window.handleFirebaseRedirect=window.handleFirebaseRedirect||function(){};<\/script>';
    const inject = '<script src="/supabase-config.js"></script><script src="/221-luxury-v2-bridge.js" defer></script>';
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.end(html.replace('<head>', '<head>' + prelude).replace('</head>', inject + '</head>'));
  }
  let file = u.pathname === '/gestionnaire-v2' ? '/admin/index.html' : u.pathname;
  file = path.join(ROOT, path.normalize(file));
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.statusCode = 404; return res.end('404'); }
  res.setHeader('Content-Type', TYPES[path.extname(file)] || 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
});
const port = Number(process.argv[2]) || 4321;
server.listen(port, () => console.log(`Gestionnaire de test : http://localhost:${port}/gestionnaire-v2  (code : ${TEST_CODE})`));
