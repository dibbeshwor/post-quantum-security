import net from 'node:net';
import { parseTarget } from './tls.js';

export const PQ_SSH_KEX = ['mlkem768x25519-sha256', 'sntrup761x25519-sha512', 'sntrup761x25519-sha512@openssh.com'];

/** Parse an SSH_MSG_KEXINIT payload (starting at the message byte). Exported for tests. */
export function parseKexInit(payload) {
  if (payload[0] !== 20) throw new Error(`Expected SSH_MSG_KEXINIT (20), got ${payload[0]}`);
  let off = 1 + 16; // msg byte + cookie
  const lists = [];
  for (let i = 0; i < 10; i++) {
    const len = payload.readUInt32BE(off);
    off += 4;
    lists.push(payload.subarray(off, off + len).toString('ascii').split(',').filter(Boolean));
    off += len;
  }
  return { kex: lists[0], hostKey: lists[1], ciphers: lists[3], macs: lists[5] };
}

/**
 * Read the server's identification string and KEXINIT. Both are sent in the clear
 * before any authentication, so this never logs in or sends credentials.
 */
export function probeSsh(target, opts = {}) {
  const { host, port } = typeof target === 'string' ? parseTarget(target, 22) : target;
  const timeout = opts.timeout ?? 8000;
  return new Promise((resolve) => {
    const result = { type: 'ssh', host, port, checkedAt: new Date().toISOString() };
    let buf = Buffer.alloc(0);
    let banner = null;
    let settled = false;
    const sock = net.connect({ host: opts.connectHost || host, port });
    const finish = (extra) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      sock.destroy();
      resolve(grade({ ...result, ...extra }));
    };
    const timer = setTimeout(() => finish({ error: 'timeout' }), timeout);
    sock.on('error', (e) => finish({ error: e.code || e.message }));
    sock.on('connect', () => sock.write('SSH-2.0-pqready_0.1\r\n'));
    sock.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      if (buf.length > 256 * 1024) return finish({ error: 'response too large' });
      if (!banner) {
        // Servers may send other lines before the identification string (RFC 4253 §4.2).
        let nl;
        while ((nl = buf.indexOf('\n')) !== -1) {
          const line = buf.subarray(0, nl).toString('utf8').replace(/\r$/, '');
          buf = buf.subarray(nl + 1);
          if (line.startsWith('SSH-')) {
            banner = line;
            break;
          }
        }
        if (!banner) return;
      }
      if (buf.length < 5) return;
      const packetLen = buf.readUInt32BE(0);
      if (packetLen > 64 * 1024) return finish({ banner, error: 'invalid packet length' });
      if (buf.length < 4 + packetLen) return;
      const padLen = buf[4];
      const payload = buf.subarray(5, 4 + packetLen - padLen);
      try {
        const kexinit = parseKexInit(payload);
        finish({ banner, ...kexinit });
      } catch (e) {
        finish({ banner, error: e.message });
      }
    });
  });
}

function grade(r) {
  r.reachable = !!r.kex;
  r.findings = [];
  if (!r.kex) {
    r.grade = 'F';
    r.summary = 'Could not read SSH key exchange offer';
    return r;
  }
  r.pqKex = r.kex.filter((k) => PQ_SSH_KEX.includes(k));
  const first = r.kex.find((k) => !k.startsWith('ext-info') && !k.startsWith('kex-strict'));
  if (r.pqKex.length && PQ_SSH_KEX.includes(first)) {
    r.grade = 'A';
    r.summary = `Post-quantum key exchange preferred (${first})`;
  } else if (r.pqKex.length) {
    r.grade = 'B';
    r.summary = `Post-quantum key exchange offered (${r.pqKex.join(', ')}) but not preferred`;
    r.findings.push({
      severity: 'medium', hndl: true, category: 'key-exchange',
      title: 'SSH server prefers classical key exchange',
      why: 'Clients that follow server order may negotiate classical-only key exchange.',
      fix: 'Put mlkem768x25519-sha256 first in KexAlgorithms.',
      guide: 'ssh',
    });
  } else {
    r.grade = 'C';
    r.summary = 'No post-quantum SSH key exchange';
    r.findings.push({
      severity: 'high', hndl: true, category: 'key-exchange',
      title: 'SSH server offers no post-quantum key exchange',
      why: 'Recorded SSH sessions (including any secrets typed or copied through them) could be decrypted later.',
      fix: 'Upgrade to OpenSSH 9.9+ (10.0+ uses mlkem768x25519-sha256 by default) and remove any KexAlgorithms override that drops it.',
      guide: 'ssh',
    });
  }
  return r;
}
