import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import tls from 'node:tls';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { parseKexInit, probeSsh } from '../src/probe/ssh.js';
import { parseTarget, probeTls, localPqSupport } from '../src/probe/tls.js';
import { isPublicIp } from '../src/server.js';

function nameList(arr) {
  const s = Buffer.from(arr.join(','), 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(s.length);
  return Buffer.concat([len, s]);
}
function kexInitPacket(kex) {
  const lists = [kex, ['ssh-ed25519'], ['aes128-ctr'], ['aes128-ctr'], ['hmac-sha2-256'], ['hmac-sha2-256'], ['none'], ['none'], [], []];
  const payload = Buffer.concat([Buffer.from([20]), Buffer.alloc(16), ...lists.map(nameList), Buffer.from([0]), Buffer.alloc(4)]);
  const pad = 8 - ((payload.length + 5) % 8) + 8;
  const header = Buffer.alloc(5);
  header.writeUInt32BE(payload.length + pad + 1);
  header[4] = pad;
  return { payload, packet: Buffer.concat([header, payload, Buffer.alloc(pad)]) };
}

test('parseTarget', () => {
  assert.deepEqual(parseTarget('https://Example.com/path'), { host: 'example.com', port: 443 });
  assert.deepEqual(parseTarget('example.com:8443'), { host: 'example.com', port: 8443 });
  assert.deepEqual(parseTarget('[::1]:22', 443), { host: '::1', port: 22 });
  assert.deepEqual(parseTarget('host', 22), { host: 'host', port: 22 });
  assert.throws(() => parseTarget('x:99999'));
});

test('isPublicIp blocks private ranges', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1', '0.0.0.0'])
    assert.equal(isPublicIp(ip), false, ip);
  for (const ip of ['1.1.1.1', '8.8.8.8', '2606:4700::1111']) assert.equal(isPublicIp(ip), true, ip);
});

test('parseKexInit', () => {
  const { payload } = kexInitPacket(['mlkem768x25519-sha256', 'curve25519-sha256']);
  const r = parseKexInit(payload);
  assert.deepEqual(r.kex, ['mlkem768x25519-sha256', 'curve25519-sha256']);
  assert.deepEqual(r.hostKey, ['ssh-ed25519']);
});

async function fakeSshServer(kex) {
  const server = net.createServer((s) => {
    s.write('SSH-2.0-OpenSSH_fake\r\n');
    s.write(kexInitPacket(kex).packet);
    s.on('error', () => {});
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return server;
}

test('probeSsh grades PQ preferred / offered / absent', async () => {
  const cases = [
    [['mlkem768x25519-sha256', 'curve25519-sha256', 'ext-info-s'], 'A'],
    [['curve25519-sha256', 'sntrup761x25519-sha512@openssh.com'], 'B'],
    [['curve25519-sha256', 'diffie-hellman-group14-sha256'], 'C'],
  ];
  for (const [kex, grade] of cases) {
    const server = await fakeSshServer(kex);
    const r = await probeSsh(`127.0.0.1:${server.address().port}`, { timeout: 3000 });
    server.close();
    assert.equal(r.grade, grade, JSON.stringify(r));
    assert.equal(r.banner, 'SSH-2.0-OpenSSH_fake');
  }
});

// Local TLS servers: needs an openssl CLI to mint a throwaway cert.
let dir, key, cert;
const hasOpenssl = (() => {
  try {
    execFileSync('openssl', ['version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();
before(() => {
  if (!hasOpenssl) return;
  dir = mkdtempSync(path.join(tmpdir(), 'pqready-'));
  execFileSync('openssl', ['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:P-256', '-nodes', '-days', '1', '-subj', '/CN=localhost',
    '-keyout', path.join(dir, 'k.pem'), '-out', path.join(dir, 'c.pem')], { stdio: 'ignore' });
  key = readFileSync(path.join(dir, 'k.pem'));
  cert = readFileSync(path.join(dir, 'c.pem'));
});
after(() => dir && rmSync(dir, { recursive: true, force: true }));

async function tlsServer(opts) {
  const server = tls.createServer({ key, cert, ...opts }, (s) => s.end());
  server.on('tlsClientError', () => {});
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return server;
}

test('probeTls grades local servers', { skip: !hasOpenssl || !localPqSupport().supported }, async () => {
  const cases = [
    [{}, 'A'],
    [{ ecdhCurve: 'X25519/X25519MLKEM768' }, 'B'],
    [{ ecdhCurve: 'X25519:P-256' }, 'C'],
    [{ ecdhCurve: 'P-256', maxVersion: 'TLSv1.2' }, 'D'],
  ];
  for (const [opts, grade] of cases) {
    const server = await tlsServer(opts);
    const r = await probeTls(`127.0.0.1:${server.address().port}`, { timeout: 3000 });
    server.close();
    assert.equal(r.grade, grade, `${JSON.stringify(opts)} → ${JSON.stringify(r)}`);
    assert.equal(r.cert.keyType, 'ec');
  }
});
