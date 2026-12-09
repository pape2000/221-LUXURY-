// 221 LUXURY — accès serveur à Supabase EN RESPECTANT RLS.
// Le serveur ouvre une session Supabase au nom du compte propriétaire de la boutique
// (MANAGER_SUPABASE_EMAIL / MANAGER_SUPABASE_PASSWORD, variables secrètes Vercel).
// Aucune clé service_role n'est utilisée : les politiques RLS existantes s'appliquent intégralement.
import { HttpError } from './http.js';

const PUBLIC_URL = 'https://shvgcroqovnhltpzceid.supabase.co';
const PUBLIC_KEY = 'sb_publishable_t3OcJB8q9BXNcMX2Wt0ngw_xvoms06r';
const STORE_SLUG = '221-luxury';
export const BUCKET = 'product-images';

// Les e-mails ne contiennent jamais d'espace : on retire les espaces/retours à la ligne collés par erreur.
// Pour le mot de passe, seul un retour à la ligne final (copier-coller) est retiré.
const cleanEmail = v => String(v || '').trim().toLowerCase();
const cleanPassword = v => String(v || '').replace(/[\r\n]+$/, '');
const cfg = () => ({
  url: process.env.SUPABASE_URL || PUBLIC_URL,
  key: process.env.SUPABASE_PUBLISHABLE_KEY || PUBLIC_KEY,
  email: cleanEmail(process.env.MANAGER_SUPABASE_EMAIL),
  password: cleanPassword(process.env.MANAGER_SUPABASE_PASSWORD)
});

// Teste un mot de passe candidat pour le compte configuré, sans rien enregistrer ni journaliser.
export async function testOwnerPassword(candidate) {
  const c = cfg();
  if (!c.email) return { ok: false, reason: 'EMAIL_MISSING' };
  const r = await fetch(`${c.url}/auth/v1/token?grant_type=password`, {
    method: 'POST', headers: { apikey: c.key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: c.email, password: cleanPassword(candidate) })
  });
  const data = await r.json().catch(() => ({}));
  if (r.ok) {
    // Session de test immédiatement fermée côté Supabase.
    fetch(`${c.url}/auth/v1/logout`, { method: 'POST', headers: { apikey: c.key, Authorization: `Bearer ${data.access_token}` } }).catch(() => {});
    return { ok: true };
  }
  return { ok: false, reason: data.error_code || String(r.status) };
}

// Diagnostic SANS valeur sensible : adresse masquée et indicateurs de forme uniquement.
export function credentialDiagnostic() {
  const rawE = String(process.env.MANAGER_SUPABASE_EMAIL || '');
  const rawP = String(process.env.MANAGER_SUPABASE_PASSWORD || '');
  const e = cleanEmail(rawE);
  const [user = '', domain = ''] = e.split('@');
  return {
    email: e ? `${user.slice(0, 1)}***@${domain}` : '(absent)',
    emailHadSpacesOrCaps: rawE !== e,
    passwordPresent: rawP.length > 0,
    passwordHadTrailingNewline: /[\r\n]$/.test(rawP),
    passwordHasOuterSpaces: /^\s|\s$/.test(rawP.replace(/[\r\n]+$/, '')),
    passwordLooksQuoted: /^(["']).*\1$/.test(rawP)
  };
}

let cached = null; // { accessToken, refreshToken, expiresAt, userId }
let failedUntil = 0; // évite de solliciter Supabase en boucle après un refus (limitation anti-force brute)
let storeCache = null; // { id, name, slug, at }

export function isConfigured() {
  const c = cfg();
  return Boolean(c.email && c.password);
}

async function authRequest(body, grant) {
  const c = cfg();
  const r = await fetch(`${c.url}/auth/v1/token?grant_type=${grant}`, {
    method: 'POST',
    headers: { apikey: c.key, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (grant === 'password') {
      failedUntil = Date.now() + 60_000;
      console.warn('[221 LUXURY] connexion Supabase refusée', JSON.stringify({ status: r.status, code: data.error_code || data.code, ...credentialDiagnostic() }));
    }
    throw new HttpError(503, 'SUPABASE_AUTH_FAILED', 'Connexion serveur à la base de données refusée : vérifiez MANAGER_SUPABASE_EMAIL et MANAGER_SUPABASE_PASSWORD.', { detail: data.error_code || data.error_description || data.msg || r.status });
  }
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: Date.now() + (Number(data.expires_in) || 3600) * 1000,
    userId: data.user?.id
  };
}

async function token() {
  if (!isConfigured()) throw new HttpError(503, 'SUPABASE_NOT_CONFIGURED', "La connexion serveur à Supabase n'est pas encore autorisée/configurée.");
  if (cached && cached.expiresAt - 60_000 > Date.now()) return cached;
  if (cached?.refreshToken) {
    try { cached = await authRequest({ refresh_token: cached.refreshToken }, 'refresh_token'); return cached; } catch { cached = null; }
  }
  if (Date.now() < failedUntil) throw new HttpError(503, 'SUPABASE_AUTH_FAILED', 'Connexion serveur à la base de données refusée : vérifiez MANAGER_SUPABASE_EMAIL et MANAGER_SUPABASE_PASSWORD.');
  const c = cfg();
  cached = await authRequest({ email: c.email, password: c.password }, 'password');
  return cached;
}

function mapError(status, data) {
  const code = data?.code || '';
  if (code === 'PGRST205' || code === '42P01' || /does not exist|Could not find the table/i.test(data?.message || '')) {
    return new HttpError(503, 'MIGRATION_PENDING', "Cette fonctionnalité nécessite l'installation complémentaire de la base (migration non appliquée).");
  }
  if (code === '23505') return new HttpError(409, 'DUPLICATE', 'Cet élément existe déjà.', { detail: data.details });
  if (code === '23503') return new HttpError(409, 'IN_USE', 'Élément lié à d’autres données.', { detail: data.details });
  if (code === '23514' || code === '22P02') return new HttpError(400, 'INVALID_VALUE', 'Valeur invalide.', { detail: data.message });
  if (code === '42501' || status === 401 || status === 403) return new HttpError(403, 'RLS_DENIED', 'Opération refusée par les règles de sécurité de la base.');
  return new HttpError(502, 'DB_ERROR', 'Erreur de base de données.', { detail: data?.message || status });
}

export async function rest(path, { method = 'GET', body, prefer, count } = {}) {
  const c = cfg();
  const t = await token();
  const headers = { apikey: c.key, Authorization: `Bearer ${t.accessToken}`, Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const preferParts = [];
  if (prefer) preferParts.push(prefer);
  if (count) preferParts.push('count=exact');
  if (preferParts.length) headers.Prefer = preferParts.join(',');
  const r = await fetch(`${c.url}/rest/v1/${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text();
  const data = text ? (() => { try { return JSON.parse(text); } catch { return text; } })() : null;
  if (!r.ok) throw mapError(r.status, data);
  if (count) {
    const range = r.headers.get('content-range') || '';
    const total = Number(range.split('/')[1]);
    return { data, count: Number.isFinite(total) ? total : null };
  }
  return data;
}

export const q = encodeURIComponent;

export async function store() {
  if (storeCache && Date.now() - storeCache.at < 300_000) return storeCache;
  const t = await token();
  const rows = await rest(`stores?select=id,name,slug,owner_id&slug=eq.${STORE_SLUG}&owner_id=eq.${t.userId}&limit=1`);
  if (!rows?.length) throw new HttpError(503, 'STORE_NOT_FOUND', 'Boutique 221 LUXURY introuvable pour le compte serveur.');
  storeCache = { ...rows[0], at: Date.now() };
  return storeCache;
}

export async function uploadImage(path, buffer, contentType) {
  const c = cfg();
  const t = await token();
  const r = await fetch(`${c.url}/storage/v1/object/${BUCKET}/${path}`, {
    method: 'POST',
    headers: { apikey: c.key, Authorization: `Bearer ${t.accessToken}`, 'Content-Type': contentType, 'x-upsert': 'false' },
    body: buffer
  });
  if (!r.ok) throw new HttpError(502, 'UPLOAD_FAILED', "Échec de l'envoi de l'image.", { detail: await r.text() });
  return publicUrl(path);
}

export function publicUrl(path) {
  return `${cfg().url}/storage/v1/object/public/${BUCKET}/${String(path).split('/').map(encodeURIComponent).join('/')}`;
}

// Teste la disponibilité des services sans rien écrire.
export async function health() {
  const out = { supabaseConfigured: isConfigured(), database: 'unknown', migration: 'unknown', store: null };
  if (!out.supabaseConfigured) { out.database = 'not_configured'; return out; }
  try {
    const s = await store();
    out.database = 'ok';
    out.store = { id: s.id, name: s.name, slug: s.slug };
  } catch (e) { out.database = e.code || 'error'; if (e.code === 'SUPABASE_AUTH_FAILED') out.credentials = credentialDiagnostic(); return out; }
  try { await rest(`mgr_settings?select=key&limit=1`); out.migration = 'installed'; }
  catch (e) { out.migration = e.code === 'MIGRATION_PENDING' ? 'pending' : (e.code || 'error'); }
  return out;
}

export function _resetForTests() { cached = null; storeCache = null; failedUntil = 0; }
