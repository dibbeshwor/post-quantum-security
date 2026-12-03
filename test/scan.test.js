import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanText, scanDirectory, summarize } from '../src/scan/index.js';
import { renderMarkdown } from '../src/report/markdown.js';
import { renderCbom } from '../src/report/cbom.js';

const FIXTURE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'app');
const ids = (file, text) => scanText(file, text).map((f) => f.ruleId);

test('flags classical TLS pinning but not hybrid configs', () => {
  assert.deepEqual(ids('nginx.conf', 'ssl_ecdh_curve prime256v1;'), ['nginx-classical-curves']);
  assert.deepEqual(ids('nginx.conf', 'ssl_ecdh_curve X25519MLKEM768:X25519;'), ['pq-in-use']);
  assert.deepEqual(ids('nginx.conf', 'ssl_protocols TLSv1.2 TLSv1.3;'), []);
  assert.deepEqual(ids('a.go', 'CurvePreferences: []tls.CurveID{tls.X25519MLKEM768}'), ['pq-in-use']);
  assert.deepEqual(ids('a.go', 'CurvePreferences: []tls.CurveID{tls.X25519}'), ['go-tls-curvepreferences']);
  assert.deepEqual(ids('a.js', "tls.connect({ ecdhCurve: 'auto' })"), []);
  assert.deepEqual(ids('sshd_config', 'KexAlgorithms mlkem768x25519-sha256,curve25519-sha256'), ['pq-in-use']);
  assert.deepEqual(ids('main.tf', 'ssl_policy = "ELBSecurityPolicy-TLS13-1-2-Res-PQ-2025-09"'), []);
});

test('flags harvest-now-decrypt-later application crypto', () => {
  assert.ok(ids('a.js', 'crypto.publicEncrypt(pub, buf)').includes('rsa-encryption'));
  assert.ok(ids('a.py', 'padding.OAEP(mgf=padding.MGF1(hashes.SHA256()))').includes('rsa-encryption'));
  assert.ok(ids('a.go', 'rsa.EncryptOAEP(sha256.New(), rand.Reader, pub, msg, nil)').includes('rsa-encryption'));
  assert.ok(ids('A.java', 'Cipher.getInstance("RSA/ECB/OAEPWithSHA-256AndMGF1Padding")').includes('rsa-encryption'));
  assert.ok(ids('a.js', "crypto.createECDH('prime256v1')").includes('ecdh-key-agreement'));
  assert.ok(ids('a.ts', "subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveKey'])").includes('ecdh-key-agreement'));
  assert.ok(ids('a.go', 'ecdh.X25519().GenerateKey(rand.Reader)').includes('ecdh-key-agreement'));
  assert.ok(ids('a.py', 'box = SealedBox(pk)').includes('nacl-box'));
});

test('signature findings are not marked harvest-now', () => {
  const [f] = scanText('a.js', "crypto.generateKeyPairSync('ed25519')");
  assert.equal(f.ruleId, 'asymmetric-keygen');
  assert.equal(f.hndl, false);
  assert.deepEqual(ids('a.js', "jwt.sign(p, k, { algorithm: 'ES256' })"), ['jwt-asymmetric-alg']);
  assert.deepEqual(ids('a.js', "jwt.sign(p, k, { algorithm: 'HS256' })"), []);
});

test('runtime version rules', () => {
  assert.deepEqual(ids('go.mod', 'go 1.23.4'), ['runtime-go-pre-pq']);
  assert.deepEqual(ids('go.mod', 'go 1.24'), []);
  assert.deepEqual(ids('Dockerfile', 'FROM node:22-alpine'), ['runtime-node-pre-pq']);
  assert.deepEqual(ids('Dockerfile', 'FROM node:24-slim'), []);
  assert.deepEqual(ids('.nvmrc', 'v20.11.0'), ['runtime-node-pre-pq']);
  assert.deepEqual(ids('Dockerfile', 'FROM debian:trixie-slim'), []);
  assert.deepEqual(ids('Dockerfile', 'FROM ubuntu:24.04'), ['base-image-old-openssl']);
});

test('ignore markers, tests downgrade, secrets', () => {
  assert.deepEqual(ids('a.js', 'crypto.publicEncrypt(k, d) // pqready-ignore'), []);
  assert.deepEqual(scanText('a.js', '// pqready-ignore-next-line\ncrypto.publicEncrypt(k, d)'), []);
  const [t] = scanText('test/a.test.js', 'crypto.publicEncrypt(k, d)');
  assert.equal(t.severity, 'high'); // critical → high in tests
  assert.equal(t.inTest, true);
  assert.deepEqual(ids('deploy/tls.key', '-----BEGIN PRIVATE KEY-----'), ['private-key-in-repo']);
});

test('weak hash is not flagged for sha256', () => {
  assert.deepEqual(ids('a.js', "createHash('sha256')"), []);
  assert.deepEqual(ids('a.py', 'hashlib.sha1(data)'), ['weak-hash']);
});

test('scanDirectory finds the expected rules in the fixture app', async () => {
  const scan = await scanDirectory(FIXTURE);
  const found = new Set(scan.findings.map((f) => f.ruleId));
  for (const id of [
    'rsa-encryption', 'ecdh-key-agreement', 'node-tls-ecdhcurve', 'tls-max-version-12', 'go-tls-curvepreferences',
    'nginx-classical-curves', 'nginx-no-tls13', 'ssh-kex-classical', 'aws-elb-policy-no-pq', 'runtime-go-pre-pq',
    'runtime-node-pre-pq', 'asymmetric-keygen', 'jwt-asymmetric-alg', 'private-key-in-repo', 'weak-hash', 'pq-in-use',
    'python-set-ecdh-curve', 'openssl-cli-classical-key',
  ]) assert.ok(found.has(id), `expected ${id}`);
  // severity-sorted, critical first
  assert.equal(scan.findings[0].severity, 'critical');
  // the pqready-ignore line in server.js is skipped
  assert.equal(scan.findings.filter((f) => f.file === 'src/server.js' && f.ruleId === 'rsa-encryption').length, 1);
  const s = summarize(scan.findings);
  assert.ok(s.hndl > 0 && s.pqInUse > 0);
});

test('markdown and CBOM renderers', async () => {
  const scan = await scanDirectory(FIXTURE);
  const md = renderMarkdown({ scan, endpoints: [{ type: 'tls', host: 'x.com', port: 443, grade: 'C', summary: 's', findings: [{ severity: 'high', title: 't', fix: 'f', guide: 'tls' }] }] });
  assert.match(md, /# Post-quantum migration plan/);
  assert.match(md, /- \[ \] \*\*x\.com:443\*\*/);
  assert.match(md, /### Where to start/);
  const bom = JSON.parse(renderCbom({ scan, endpoints: [] }));
  assert.equal(bom.bomFormat, 'CycloneDX');
  assert.equal(bom.specVersion, '1.6');
  const rsa = bom.components.find((c) => c['bom-ref'] === 'pqready:rsa-encryption');
  assert.equal(rsa.cryptoProperties.algorithmProperties.primitive, 'pke');
  assert.equal(rsa.cryptoProperties.algorithmProperties.nistQuantumSecurityLevel, 0);
  assert.ok(rsa.evidence.occurrences.length >= 2);
  assert.ok(bom.components.some((c) => c.name === 'X25519MLKEM768' && c.cryptoProperties.algorithmProperties.nistQuantumSecurityLevel === 3));
});
