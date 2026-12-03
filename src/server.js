// Public "Is my site post-quantum?" checker. Zero dependencies.
//
// Security: this endpoint makes outbound connections to user-supplied hosts, so it
// resolves DNS once, rejects private/loopback/link-local/metadata addresses, and
// then connects to the vetted IP (pinned, so DNS rebinding can't swap it).
import http from 'node:http';
import dns from 'node:dns/promises';
import net from 'node:net';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { probeTls, parseTarget } from './probe/tls.js';

const WEB_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'web');
const ALLOWED_PORTS = new Set([443, 8443]);
const CACHE_MS = 10 * 60 * 1000;
const RATE = { windowMs: 60_000, max: 12 };

export function isPublicIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    if (a === 10 || a === 127 || a === 0 || a >= 224) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a === 100 && b >= 64 && b <= 127) return false; // CGNAT
    if (a === 192 && b === 0) return false;
    if (a === 198 && (b === 18 || b === 19)) return false;
    return true;
  }
  if (net.isIPv6(ip)) {
    const v = ip.toLowerCase();
    if (v === '::' || v === '::1') return false;
    if (v.startsWith('::ffff:')) return isPublicIp(v.slice(7));
    if (/^f[cd]/.test(v) || /^fe[89ab]/.test(v) || v.startsWith('ff')) return false;
    return true;
  }
  return false;
}

const HOSTNAME = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;

async function resolvePublic(host) {
  if (!HOSTNAME.test(host)) throw Object.assign(new Error('Enter a public domain name, like example.com'), { status: 400 });
  let addrs;
  try {
    addrs = await dns.lookup(host, { all: true, verbatim: true });
  } catch {
    throw Object.assign(new Error(`Could not resolve ${host}`), { status: 400 });
  }
  const ok = addrs.find((a) => isPublicIp(a.address));
  if (!ok || addrs.some((a) => !isPublicIp(a.address))) throw Object.assign(new Error('That host resolves to a private address'), { status: 400 });
  return ok.address;
}

const cache = new Map();
const hits = new Map();

function rateLimited(ip) {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter((t) => now - t < RATE.windowMs);
  arr.push(now);
  hits.set(ip, arr);
  if (hits.size > 10_000) hits.clear();
  return arr.length > RATE.max;
}

async function check(target) {
  const { host, port } = parseTarget(target);
  if (!ALLOWED_PORTS.has(port)) throw Object.assign(new Error('Only ports 443 and 8443 can be checked'), { status: 400 });
  const key = `${host}:${port}`;
  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.result;
  const ip = await resolvePublic(host);
  const result = await probeTls({ host, port }, { connectHost: ip, timeout: 6000 });
  delete result.client;
  cache.set(key, { at: Date.now(), result });
  if (cache.size > 5000) cache.delete(cache.keys().next().value);
  return result;
}

const BADGE_COLORS = { A: '#2e7d32', B: '#9e7c00', C: '#c25e00', D: '#c62828', F: '#c62828', '?': '#666' };
function badge(grade, label = 'post-quantum') {
  const text = { A: 'ready', B: 'partial', C: 'not ready', D: 'not ready', F: 'unreachable', '?': 'unknown' }[grade] || 'unknown';
  const lw = label.length * 6.5 + 12;
  const rw = text.length * 6.5 + 12;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${lw + rw}" height="20" role="img" aria-label="${label}: ${text}">
<rect width="${lw}" height="20" fill="#444"/><rect x="${lw}" width="${rw}" height="20" fill="${BADGE_COLORS[grade] || '#666'}"/>
<g fill="#fff" font-family="Verdana,DejaVu Sans,sans-serif" font-size="11" text-anchor="middle">
<text x="${lw / 2}" y="14">${label}</text><text x="${lw + rw / 2}" y="14">${text}</text></g></svg>`;
}

function send(res, status, body, type = 'application/json; charset=utf-8', extra = {}) {
  res.writeHead(status, {
    'content-type': type,
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    ...extra,
  });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

export function createServer() {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    // Only trust X-Forwarded-For when deployed behind a proxy you control (set TRUST_PROXY=1).
    const fwd = process.env.TRUST_PROXY ? req.headers['x-forwarded-for']?.toString().split(',')[0] : null;
    const ip = (fwd || req.socket.remoteAddress || '').trim();
    try {
      if (req.method !== 'GET') return send(res, 405, { error: 'method not allowed' });
      if (url.pathname === '/' || url.pathname === '/index.html') {
        const html = await readFile(path.join(WEB_DIR, 'index.html'));
        return send(res, 200, html, 'text/html; charset=utf-8', {
          'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; img-src 'self' data:",
        });
      }
      if (url.pathname === '/api/check') {
        if (rateLimited(ip)) return send(res, 429, { error: 'Too many checks, try again in a minute' });
        const result = await check(url.searchParams.get('host') || '');
        return send(res, 200, result, undefined, { 'cache-control': 'public, max-age=300' });
      }
      const m = url.pathname.match(/^\/badge\/([^/]+)\.svg$/);
      if (m) {
        let grade = '?';
        try {
          grade = (await check(decodeURIComponent(m[1]))).grade;
        } catch {}
        return send(res, 200, badge(grade), 'image/svg+xml', { 'cache-control': 'public, max-age=3600' });
      }
      if (url.pathname === '/healthz') return send(res, 200, { ok: true });
      return send(res, 404, { error: 'not found' });
    } catch (e) {
      return send(res, e.status || 500, { error: e.status ? e.message : 'Check failed' });
    }
  });
}

export function serve(port = Number(process.env.PORT) || 8080) {
  const server = createServer();
  server.listen(port, () => console.log(`pqready web checker on http://localhost:${port}`));
  return server;
}
