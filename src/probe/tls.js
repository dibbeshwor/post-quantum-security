import tls from 'node:tls';
import { X509Certificate } from 'node:crypto';

export const HYBRID_GROUPS = ['X25519MLKEM768', 'SecP256r1MLKEM768', 'SecP384r1MLKEM1024'];
const CLASSICAL_GROUPS = 'X25519:P-256:P-384';

export function parseTarget(input, defaultPort = 443) {
  let s = String(input).trim();
  s = s.replace(/^[a-z]+:\/\//i, '').replace(/[/?#].*$/, '');
  let host = s;
  let port = defaultPort;
  const v6 = s.match(/^\[([^\]]+)\](?::(\d+))?$/);
  if (v6) {
    host = v6[1];
    if (v6[2]) port = Number(v6[2]);
  } else if (/^[^:]+:\d+$/.test(s)) {
    const [h, p] = s.split(':');
    host = h;
    port = Number(p);
  }
  if (!host || !Number.isInteger(port) || port < 1 || port > 65535) throw new Error(`Invalid target: ${input}`);
  return { host: host.toLowerCase(), port };
}

/** Whether this Node's OpenSSL can offer hybrid ML-KEM groups at all. */
export function localPqSupport() {
  const ver = process.versions.openssl || '0';
  const [maj, min] = ver.split('.').map(Number);
  return { openssl: ver, supported: maj > 3 || (maj === 3 && min >= 5) };
}

function handshake({ host, port, connectHost, groups, minVersion, maxVersion, timeout = 8000 }) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (v) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { sock.destroy(); } catch {}
      resolve(v);
    };
    const opts = {
      host: connectHost || host,
      port,
      servername: /^[\d.:]+$/.test(host) ? undefined : host,
      rejectUnauthorized: false,
      ALPNProtocols: ['h2', 'http/1.1'],
    };
    if (groups) opts.ecdhCurve = groups;
    if (minVersion) opts.minVersion = minVersion;
    if (maxVersion) opts.maxVersion = maxVersion;
    let sock;
    const timer = setTimeout(() => done({ ok: false, error: 'timeout' }), timeout);
    try {
      sock = tls.connect(opts, () => {
        const eph = sock.getEphemeralKeyInfo() || {};
        const peer = sock.getPeerCertificate(true);
        let cert = null;
        if (peer && peer.raw) {
          try {
            const x = new X509Certificate(peer.raw);
            const k = x.publicKey;
            cert = {
              subject: x.subject.replace(/\n/g, ', '),
              issuer: x.issuer.replace(/\n/g, ', '),
              validTo: new Date(x.validTo).toISOString(),
              keyType: k.asymmetricKeyType,
              keyDetail: k.asymmetricKeyDetails?.namedCurve || (k.asymmetricKeyDetails?.modulusLength ? `${k.asymmetricKeyDetails.modulusLength}-bit` : undefined),
            };
          } catch {}
        }
        done({
          ok: true,
          protocol: sock.getProtocol(),
          group: eph.name || null,
          cipher: sock.getCipher()?.name,
          authorized: sock.authorized,
          authError: sock.authorizationError ? String(sock.authorizationError) : null,
          cert,
        });
      });
      sock.on('error', (e) => done({ ok: false, error: e.code || e.message, detail: e.message }));
    } catch (e) {
      done({ ok: false, error: e.code || e.message, detail: e.message });
    }
  });
}

const GRADE_TEXT = {
  A: 'Post-quantum key exchange negotiated by default',
  B: 'Post-quantum key exchange supported, but a classical group is preferred',
  C: 'TLS 1.3, but no post-quantum key exchange',
  D: 'No TLS 1.3, so post-quantum key exchange is impossible',
  F: 'Could not complete a TLS handshake',
};

/**
 * Probe a TLS endpoint for post-quantum readiness.
 * @param {string} target  host, host:port, or URL
 * @param {{timeout?: number, connectHost?: string}} [opts]
 */
export async function probeTls(target, opts = {}) {
  const { host, port } = typeof target === 'string' ? parseTarget(target) : target;
  const base = { host, port, connectHost: opts.connectHost, timeout: opts.timeout };
  const local = localPqSupport();
  const result = { type: 'tls', host, port, checkedAt: new Date().toISOString(), client: local };

  if (!local.supported) {
    result.error = `This Node.js links OpenSSL ${local.openssl}; ML-KEM needs 3.5+. Use Node 24 or newer.`;
    result.grade = '?';
    result.findings = [];
    return result;
  }

  // 1. What a modern browser-like client (hybrid first, classical fallback) gets.
  const browserLike = await handshake({ ...base, groups: `${HYBRID_GROUPS[0]}:${CLASSICAL_GROUPS}` });
  // 2. Hybrid-only: does the server support any hybrid group at all?
  let hybridOnly = await handshake({ ...base, groups: HYBRID_GROUPS.join(':'), minVersion: 'TLSv1.3' });
  if (!hybridOnly.ok && /curve|group|setting/i.test(hybridOnly.detail || '')) {
    // Older OpenSSL builds may not know the NIST-curve hybrids; retry with X25519MLKEM768 alone.
    hybridOnly = await handshake({ ...base, groups: HYBRID_GROUPS[0], minVersion: 'TLSv1.3' });
  }
  // 3. Without hybrid: TLS 1.3 support + certificate details.
  const classical = browserLike.ok ? browserLike : await handshake({ ...base, groups: CLASSICAL_GROUPS });

  result.reachable = browserLike.ok || hybridOnly.ok || classical.ok;
  result.negotiated = browserLike.ok ? { protocol: browserLike.protocol, group: browserLike.group, cipher: browserLike.cipher } : null;
  const hybridOk = hybridOnly.ok && HYBRID_GROUPS.includes(hybridOnly.group);
  result.pqKex = {
    supported: hybridOk,
    group: hybridOk ? hybridOnly.group : null,
    preferredByDefault: browserLike.ok && HYBRID_GROUPS.includes(browserLike.group),
  };
  const anyOk = browserLike.ok ? browserLike : hybridOnly.ok ? hybridOnly : classical;
  result.tls13 = [browserLike, hybridOnly, classical].some((h) => h.ok && h.protocol === 'TLSv1.3');
  result.cert = anyOk.ok ? anyOk.cert : null;
  result.certTrusted = anyOk.ok ? anyOk.authorized : null;
  result.certError = anyOk.ok ? anyOk.authError : null;
  if (!result.reachable) result.error = browserLike.detail || browserLike.error;

  // Grade
  let grade;
  if (!result.reachable) grade = 'F';
  else if (result.pqKex.preferredByDefault) grade = 'A';
  else if (result.pqKex.supported) grade = 'B';
  else if (result.tls13) grade = 'C';
  else grade = 'D';
  result.grade = grade;
  result.summary = GRADE_TEXT[grade];

  // Findings
  const f = [];
  if (grade === 'C' || grade === 'D') {
    f.push({
      severity: 'high', hndl: true, category: 'key-exchange',
      title: grade === 'D' ? 'TLS 1.3 not supported' : 'No hybrid post-quantum key exchange',
      why: 'Traffic to this endpoint can be recorded today and decrypted later once a quantum computer exists ("harvest now, decrypt later").',
      fix: 'Terminate TLS on OpenSSL 3.5+, Go 1.24+, Caddy 2.10+, or a CDN/load balancer with PQ enabled (Cloudflare, CloudFront, or an AWS ALB PQ policy).',
      guide: 'tls',
    });
  }
  if (grade === 'B') {
    f.push({
      severity: 'medium', hndl: true, category: 'key-exchange',
      title: 'Server prefers a classical group over the offered hybrid group',
      why: 'Clients that offer both may still end up with classical-only key exchange.',
      fix: 'Put X25519MLKEM768 first in the server\'s group preference list.',
      guide: 'tls',
    });
  }
  if (result.cert && ['rsa', 'rsa-pss', 'ec', 'ed25519', 'ed448', 'dsa'].includes(result.cert.keyType)) {
    f.push({
      severity: 'info', hndl: false, category: 'signature',
      title: `Certificate uses classical ${result.cert.keyType.toUpperCase()}${result.cert.keyDetail ? ` (${result.cert.keyDetail})` : ''}`,
      why: 'Normal today. Public CAs do not issue post-quantum certificates yet. Authentication is only attackable once a quantum computer exists.',
      fix: 'Automate certificate issuance (ACME) so you can switch algorithms quickly when PQ certificates arrive.',
      guide: 'signatures',
    });
  }
  result.findings = f;
  return result;
}
