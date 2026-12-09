// 221 LUXURY — accès au gestionnaire par code unique.
// Le code n'est JAMAIS stocké en clair : seule une empreinte scrypt est conservée
// (variable d'environnement Vercel MANAGER_ACCESS_CODE_HASH, puis mgr_settings après renouvellement).
import crypto from 'node:crypto';
import { HttpError } from './http.js';

export const COOKIE_NAME = '__Host-mgr221_session';
export const DEFAULT_TTL_HOURS = 12;
export const MAX_FAILS_PER_IP = 5;
export const MAX_FAILS_GLOBAL = 40;
export const WINDOW_MINUTES = 15;

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sans 0/O/1/I pour éviter les confusions

export function generateAccessCode() {
  // 4 groupes de 5 caractères parmi 32 symboles = 100 bits d'entropie.
  const bytes = crypto.randomBytes(20);
  let out = '';
  for (let i = 0; i < 20; i++) {
    out += ALPHABET[bytes[i] & 31];
    if (i % 5 === 4 && i < 19) out += '-';
  }
  return out;
}

export function normalizeCode(code) {
  return String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function hashAccessCode(code, saltB64) {
  const salt = saltB64 ? Buffer.from(saltB64, 'base64') : crypto.randomBytes(16);
  const N = 16384, r = 8, p = 1;
  const hash = crypto.scryptSync(normalizeCode(code), salt, 32, { N, r, p, maxmem: 64 * 1024 * 1024 });
  return `scrypt$${N}$${r}$${p}$${salt.toString('base64')}$${hash.toString('base64')}`;
}

// Diagnostic sans secret : forme de l'empreinte configurée et du code reçu (jamais leurs valeurs).
export function loginDiagnostic(code, stored) {
  const parts = String(stored || '').split('$');
  const norm = normalizeCode(code);
  return {
    hashParts: parts.length, hashAlgo: parts[0] || null, hashN: parts[1] || null,
    hashSaltLen: parts[4] ? Buffer.from(parts[4], 'base64').length : 0,
    hashLen: parts[5] ? Buffer.from(parts[5], 'base64').length : 0,
    hashHasOuterSpaces: /^\s|\s$/.test(String(stored || '')),
    codeRawLen: String(code || '').length, codeNormLen: norm.length,
    codeAlphabetOk: /^[A-HJ-NP-Z2-9]*$/.test(norm)
  };
}

export function verifyAccessCode(code, stored) {
  if (!stored || typeof stored !== 'string') return false;
  const parts = stored.trim().split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [, N, r, p, saltB64, hashB64] = parts;
  const expected = Buffer.from(hashB64, 'base64');
  const actual = crypto.scryptSync(normalizeCode(code), Buffer.from(saltB64, 'base64'), expected.length,
    { N: Number(N), r: Number(r), p: Number(p), maxmem: 64 * 1024 * 1024 });
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

function secret() {
  const s = process.env.MANAGER_SESSION_SECRET || '';
  if (s.length < 32) throw new HttpError(503, 'AUTH_NOT_CONFIGURED', "L'accès au gestionnaire n'est pas encore configuré sur ce déploiement.");
  return s;
}

export function hmac(value) {
  return crypto.createHmac('sha256', secret()).update(value).digest('base64url');
}

export function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

export function ipHash(ip) {
  return hmac('ip:' + ip).slice(0, 24); // pseudonymisé, non réversible
}

export function createSessionToken(ttlHours) {
  const sid = crypto.randomUUID();
  const nonce = crypto.randomBytes(24).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const payload = { sid, n: nonce, iat: now, exp: now + Math.round(ttlHours * 3600) };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const token = `${body}.${hmac(body)}`;
  return { token, payload, tokenHash: sha256(token) };
}

export function readSessionToken(token) {
  if (!token || typeof token !== 'string' || token.length > 600) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const expected = hmac(body);
  const a = Buffer.from(sig), b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  let payload;
  try { payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')); } catch { return null; }
  if (!payload || typeof payload.exp !== 'number' || payload.exp * 1000 < Date.now()) return null;
  return { payload, tokenHash: sha256(token) };
}

export function sessionCookie(token, maxAgeSeconds) {
  return `${COOKIE_NAME}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`;
}

export function clearCookie() {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;
}

// ----- Limitation des tentatives (mémoire de l'instance ; complétée par mgr_login_attempts quand installée) -----
const memoryAttempts = new Map(); // ipHash -> [timestamps]
let globalFails = [];

function prune(list, now) {
  const limit = now - WINDOW_MINUTES * 60_000;
  return list.filter(t => t > limit);
}

export function memoryRecordFailure(ipH) {
  const now = Date.now();
  memoryAttempts.set(ipH, [...prune(memoryAttempts.get(ipH) || [], now), now]);
  globalFails = [...prune(globalFails, now), now];
}

export function memoryReset(ipH) {
  memoryAttempts.delete(ipH);
}

export function memoryIsLocked(ipH) {
  const now = Date.now();
  const ip = prune(memoryAttempts.get(ipH) || [], now);
  globalFails = prune(globalFails, now);
  return ip.length >= MAX_FAILS_PER_IP || globalFails.length >= MAX_FAILS_GLOBAL;
}

export function _resetMemoryForTests() {
  memoryAttempts.clear();
  globalFails = [];
}
