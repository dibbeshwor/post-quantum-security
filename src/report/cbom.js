import { randomUUID } from 'node:crypto';
import path from 'node:path';

// Emits a CycloneDX 1.6 Cryptographic Bill of Materials (CBOM).
// One component per distinct algorithm/protocol finding, with every file
// location recorded as evidence. EO 14412 asks CISA to define minimum CBOM
// elements; CycloneDX 1.6 is the most widely supported format today.

const RULE_ALGO = {
  'rsa-encryption': { name: 'RSA-OAEP', primitive: 'pke', family: 'RSA' }, // pqready-ignore
  'ecdh-key-agreement': { name: 'ECDH', primitive: 'key-agree', family: 'ECDH' }, // pqready-ignore
  'nacl-box': { name: 'X25519-XSalsa20-Poly1305', primitive: 'key-agree', family: 'X25519' },
  'pgp-age-encryption': { name: 'OpenPGP/age (classical recipients)', primitive: 'pke', family: 'other' },
  'asymmetric-keygen': { name: 'RSA/ECDSA/EdDSA signing keys', primitive: 'signature', family: 'other' },
  'jwt-asymmetric-alg': { name: 'JWS asymmetric signature', primitive: 'signature', family: 'other' },
  'openssl-cli-classical-key': { name: 'Classical keys via openssl CLI', primitive: 'signature', family: 'other' },
  'ssh-keygen-classical': { name: 'Classical SSH keys', primitive: 'signature', family: 'other' },
  'weak-cipher': { name: 'Deprecated block/stream cipher', primitive: 'block-cipher', family: 'other' },
  'aes-128': { name: 'AES-128', primitive: 'ae', family: 'AES', classicalSecurityLevel: 128 },
  'weak-hash': { name: 'MD5/SHA-1', primitive: 'hash', family: 'other' },
};

function pqAlgo(match) {
  const name = match.toUpperCase().replace(/_/g, '-');
  const sig = /DSA/.test(name);
  return { name, primitive: sig ? 'signature' : /X25519|SECP|SNTRUP/.test(name) ? 'key-agree' : 'kem', pq: true };
}

function algorithmComponent(ruleId, findings) {
  const f = findings[0];
  const a = ruleId === 'pq-in-use' ? pqAlgo(f.match) : RULE_ALGO[ruleId];
  if (!a) {
    // config/protocol/platform findings are recorded as protocol assets
    return {
      type: 'cryptographic-asset',
      'bom-ref': `pqready:${ruleId}`,
      name: f.title,
      cryptoProperties: { assetType: 'protocol', protocolProperties: { type: ruleId.startsWith('ssh') ? 'ssh' : 'tls' } },
      evidence: { occurrences: findings.map((x) => ({ location: x.file, line: x.line })) },
      properties: props(f),
    };
  }
  return {
    type: 'cryptographic-asset',
    'bom-ref': `pqready:${ruleId}${a.pq ? `:${a.name}` : ''}`,
    name: a.name,
    cryptoProperties: {
      assetType: 'algorithm',
      algorithmProperties: {
        primitive: a.primitive,
        ...(a.classicalSecurityLevel ? { classicalSecurityLevel: a.classicalSecurityLevel } : {}),
        nistQuantumSecurityLevel: a.pq ? 3 : (['ae', 'hash'].includes(a.primitive) && !/MD5|SHA-1/.test(a.name) ? 1 : 0),
      },
    },
    evidence: { occurrences: findings.map((x) => ({ location: x.file, line: x.line })) },
    properties: props(f),
  };
}

function props(f) {
  return [
    { name: 'pqready:rule', value: f.ruleId },
    { name: 'pqready:severity', value: f.severity },
    { name: 'pqready:harvestNowDecryptLater', value: String(f.hndl) },
    { name: 'pqready:remediation', value: f.fix },
  ];
}

function endpointComponent(r) {
  const comp = {
    type: 'cryptographic-asset',
    'bom-ref': `pqready:${r.type}:${r.host}:${r.port}`,
    name: `${r.type.toUpperCase()} ${r.host}:${r.port}`,
    cryptoProperties: {
      assetType: 'protocol',
      protocolProperties: {
        type: r.type,
        ...(r.type === 'tls' && r.negotiated ? { version: r.negotiated.protocol.replace('TLSv', ''), cipherSuites: [{ name: r.negotiated.cipher }] } : {}),
      },
    },
    properties: [
      { name: 'pqready:grade', value: r.grade },
      { name: 'pqready:summary', value: r.summary || r.error || '' },
    ],
  };
  if (r.type === 'tls' && r.pqKex) comp.properties.push({ name: 'pqready:pqKeyExchange', value: r.pqKex.group || 'none' });
  if (r.type === 'ssh' && r.kex) comp.properties.push({ name: 'pqready:kexOffered', value: r.kex.join(',') });
  return comp;
}

export function renderCbom({ scan, endpoints = [] }) {
  const components = [];
  if (scan) {
    const byRule = new Map();
    for (const f of scan.findings) {
      const key = f.ruleId === 'pq-in-use' ? `${f.ruleId}\0${pqAlgo(f.match).name}` : f.ruleId;
      if (!byRule.has(key)) byRule.set(key, []);
      byRule.get(key).push(f);
    }
    for (const fs of byRule.values()) components.push(algorithmComponent(fs[0].ruleId, fs));
  }
  for (const r of endpoints) components.push(endpointComponent(r));
  const bom = {
    bomFormat: 'CycloneDX',
    specVersion: '1.6',
    serialNumber: `urn:uuid:${randomUUID()}`,
    version: 1,
    metadata: {
      timestamp: new Date().toISOString(),
      tools: { components: [{ type: 'application', name: 'pqready', version: '0.1.0' }] },
      ...(scan ? { component: { type: 'application', name: path.basename(scan.root), 'bom-ref': 'root' } } : {}),
    },
    components,
  };
  return JSON.stringify(bom, null, 2);
}
