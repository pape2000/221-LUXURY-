// 221 LUXURY — utilitaires HTTP partagés (fonctions serverless Vercel, Node 24)

export class HttpError extends Error {
  constructor(status, code, message, extra) {
    super(message || code);
    this.status = status;
    this.code = code;
    this.extra = extra || null;
  }
}

export function send(res, status, body, headers) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (headers) for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  res.end(JSON.stringify(body));
}

export function sendError(res, err) {
  if (err instanceof HttpError) {
    return send(res, err.status, { ok: false, code: err.code, message: err.message, ...(err.extra || {}) });
  }
  console.error('[221 LUXURY] unexpected error', err);
  return send(res, 500, { ok: false, code: 'INTERNAL', message: 'Erreur interne. Réessayez dans un instant.' });
}

export async function readJson(req, maxBytes = 1_000_000) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
  if (typeof req.body === 'string') {
    if (req.body.length > maxBytes) throw new HttpError(413, 'PAYLOAD_TOO_LARGE', 'Requête trop volumineuse.');
    try { return JSON.parse(req.body || '{}'); } catch { throw new HttpError(400, 'BAD_JSON', 'JSON invalide.'); }
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) throw new HttpError(413, 'PAYLOAD_TOO_LARGE', 'Requête trop volumineuse.');
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return {};
  try { return JSON.parse(raw); } catch { throw new HttpError(400, 'BAD_JSON', 'JSON invalide.'); }
}

export function parseCookies(req) {
  const out = {};
  const header = req.headers?.cookie || '';
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    if (k) out[k] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

export function clientIp(req) {
  const fwd = String(req.headers?.['x-forwarded-for'] || '').split(',')[0].trim();
  return fwd || req.headers?.['x-real-ip'] || req.socket?.remoteAddress || 'unknown';
}

export function describeAgent(ua) {
  ua = String(ua || '');
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome'
    : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Autre';
  const device = /iPad|Tablet/i.test(ua) ? 'Tablette' : /Mobi|iPhone|Android/i.test(ua) ? 'Téléphone' : 'Ordinateur';
  const os = /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) && !/iPhone|iPad/.test(ua) ? 'macOS'
    : /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Linux/.test(ua) ? 'Linux' : '';
  return { browser, device: os ? `${device} · ${os}` : device };
}

export function routeOf(req) {
  const url = new URL(req.url, 'http://local');
  const route = (url.searchParams.get('route') || '').replace(/^\/+|\/+$/g, '');
  return { parts: route ? route.split('/') : [], query: url.searchParams };
}

export function requireSameOrigin(req) {
  // Protection CSRF : toute requête modifiant des données doit venir du même site.
  const origin = req.headers?.origin;
  const host = req.headers?.['x-forwarded-host'] || req.headers?.host;
  if (!origin) return; // requêtes same-origin sans Origin (GET) ou outils serveur
  try {
    if (new URL(origin).host !== host) throw new Error('cross');
  } catch {
    throw new HttpError(403, 'BAD_ORIGIN', 'Origine refusée.');
  }
}
