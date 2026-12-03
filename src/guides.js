// Migration playbook, one topic per stack. Rendered by `pqready guide <topic>`
// and compiled into docs/PLAYBOOK.md by scripts/build-playbook.js.
//
// Keep advice conservative and verifiable: every claim here should be something
// a reader can confirm with `pqready tls` / `pqready ssh` or vendor docs.

export const guides = {
  start: {
    title: 'Where to start (read this first)',
    body: `
**The 30-second version.** Quantum computers that can break RSA and elliptic-curve
crypto don't exist yet. Attackers can still record your encrypted traffic today and
decrypt it later. So the order of work is:

1. **Key exchange first (urgent).** This covers TLS on every public endpoint, internal
   service-to-service TLS, SSH, and any code that encrypts to a public key (RSA-OAEP,
   ECDH, NaCl box). Switch these to *hybrid* post-quantum key exchange
   (X25519MLKEM768). For most SaaS this is just a version upgrade.
2. **Make signatures swappable (plan).** JWT signing keys, code signing, internal PKI
   and SSH auth keys can't be attacked retroactively. Make sure you *can* swap them:
   key IDs, JWKS, automated cert issuance. US federal systems must use PQ signatures
   by end of 2031 (EO 14412).
3. **Symmetric crypto is mostly fine.** AES-256 and SHA-256+ are fine. Don't re-encrypt
   your database over quantum fears. Use AES-256 for anything new.

**Why hybrid and not pure ML-KEM?** In Nov 2026, AI-assisted research published new
*asymptotic* attacks on the structured-lattice problems behind ML-KEM and ML-DSA. They
don't threaten the deployed parameter sizes, but they're a reason not to rely on one
mathematical assumption. Hybrid X25519MLKEM768 stays secure as long as *either*
X25519 *or* ML-KEM holds, and it's already the default in browsers, OpenSSL 3.5,
Go 1.24+, Cloudflare and OpenSSH 10.

**Steps, in order:**
\`\`\`
pqready tls yourapp.com api.yourapp.com      # what users actually get today
pqready scan .                                # what your code pins or does by hand
pqready ssh bastion.yourapp.com               # your SSH entry points
pqready scan . --format md --out PQ-PLAN.md   # a checklist to work through
\`\`\`
`,
  },

  tls: {
    title: 'TLS: get hybrid post-quantum key exchange everywhere',
    body: `
Post-quantum TLS needs **TLS 1.3** and a TLS library that supports the
**X25519MLKEM768** group. Recent stacks turn it on by default: OpenSSL 3.5+, Go 1.24+,
Caddy 2.10+, Node 24+, Chrome/Edge/Firefox/Safari, Cloudflare.

**Where your TLS actually terminates** is what matters. For most small SaaS:

| You use | What to do |
|---|---|
| Cloudflare in front | Visitor connections already get PQ. Check the origin leg too (\`pqready guide cloudflare\`). |
| AWS ALB/NLB | Switch to a \`PQ\` security policy (\`pqready guide aws\`). |
| Vercel / Netlify / Fly / Render / Heroku | Run \`pqready tls yourdomain\`. If it isn't grade A, ask the provider and put a PQ CDN in front. |
| Your own nginx / Caddy / HAProxy | Upgrade to a build on OpenSSL 3.5+ / Go 1.24+ (\`pqready guide nginx\`). |
| App terminates TLS directly | Upgrade the runtime (\`pqready guide node\` / \`go\` / \`python\` / \`java\`). |

**Don't forget the other legs:**
- CDN → origin
- app → database (Postgres/MySQL TLS uses the linked OpenSSL)
- app → third-party APIs (your HTTP client's TLS library)
- service-to-service mTLS

**Downgrades:** keep classical groups enabled for old clients for now. A server that
*prefers* the hybrid group gives every modern client PQ protection.

**Middleboxes:** a hybrid key share makes the ClientHello bigger (about 1.2 KB extra).
Some old firewalls and proxies choke on that. If enabling PQ breaks something, fix that
box. Don't turn PQ off.
`,
  },

  nginx: {
    title: 'nginx',
    body: `
1. Check what OpenSSL your nginx uses: \`nginx -V 2>&1 | grep -o 'OpenSSL [0-9.]*'\`.
   You need **3.5+**. Distros: Debian 13 (trixie), Alpine 3.22+, or the
   official nginx images built on those. Ubuntu 24.04 and Debian 12 ship OpenSSL 3.0
   (no ML-KEM).
2. Make sure TLS 1.3 is on and nothing pins classical groups:
\`\`\`nginx
ssl_protocols TLSv1.2 TLSv1.3;
# Either remove ssl_ecdh_curve entirely (OpenSSL 3.5 defaults prefer the hybrid), or:
ssl_ecdh_curve X25519MLKEM768:X25519:prime256v1:secp384r1;
\`\`\`
3. Reload and verify: \`pqready tls yourdomain.com\` should say grade **A**.
`,
  },

  caddy: {
    title: 'Caddy',
    body: `
Caddy 2.10+ (built with Go 1.24+) negotiates X25519MLKEM768 by default.

1. \`caddy version\`: upgrade if older than 2.10.
2. Remove any \`curves\` sub-directive in your \`tls { }\` blocks, or list
   \`x25519mlkem768\` first.
3. Verify: \`pqready tls yourdomain.com\`.
`,
  },

  node: {
    title: 'Node.js',
    body: `
- Use **Node 24 LTS or newer** and check \`node -p process.versions.openssl\` prints
  **3.5+**. With that, both \`https.createServer\` and outgoing \`fetch\`/\`https\` calls
  negotiate X25519MLKEM768 automatically.
- Remove \`ecdhCurve\` overrides, or include the hybrid:
\`\`\`js
tls.createServer({ ecdhCurve: 'X25519MLKEM768:X25519:P-256', minVersion: 'TLSv1.2', ... })
\`\`\`
- Update Docker base images (\`node:24-*\`), \`.nvmrc\`, and CI \`node-version\`.
- For application-level crypto (\`publicEncrypt\`, \`createECDH\`), see \`pqready guide app-crypto\`.
`,
  },

  go: {
    title: 'Go',
    body: `
- **Go 1.24+** enables X25519MLKEM768 in \`crypto/tls\` by default (client and server),
  and ships \`crypto/mlkem\` for application use.
- Bump \`go\` in go.mod and your builder images (\`golang:1.24+\`), then rebuild and redeploy.
  The binary carries its own TLS stack.
- If you set \`tls.Config.CurvePreferences\`, put the hybrid first or remove it:
\`\`\`go
cfg := &tls.Config{
    MinVersion:       tls.VersionTLS12,
    CurvePreferences: []tls.CurveID{tls.X25519MLKEM768, tls.X25519, tls.CurveP256},
}
\`\`\`
- Remove \`GODEBUG=tlsmlkem=0\` if anyone added it.
`,
  },

  python: {
    title: 'Python',
    body: `
- Python's \`ssl\` module uses the OpenSSL it was linked against. Check with
  \`python -c "import ssl; print(ssl.OPENSSL_VERSION)"\`. With **3.5+**, the default
  context offers hybrid PQ key exchange to servers that support it.
- Official \`python:*\` images inherit the Debian base. Pick a tag built on trixie, or
  check the version above inside your image.
- Remove \`set_ecdh_curve(...)\` calls that pin a single classical curve.
- Most Python web apps sit behind nginx/Caddy/a load balancer. Fix TLS there first.
- For application crypto (\`cryptography\`, \`PyNaCl\`, \`pycryptodome\` RSA/ECDH), see
  \`pqready guide app-crypto\`.
`,
  },

  java: {
    title: 'Java / JVM',
    body: `
- JDK 24 added ML-KEM (JEP 496) and ML-DSA (JEP 497) as JCA providers. Hybrid PQ in
  the JDK's own TLS stack is newer, so check your JDK release notes.
- Until your JDK negotiates a hybrid group, **terminate TLS at a PQ-capable proxy**
  (nginx/Caddy/Envoy on OpenSSL 3.5+, or your load balancer) and keep the JVM behind it.
- Remove \`jdk.tls.namedGroups\` restrictions that would block hybrid groups later.
- Bouncy Castle offers ML-KEM/ML-DSA/SLH-DSA for application-level use on older JDKs.
`,
  },

  aws: {
    title: 'AWS',
    body: `
- **ALB / NLB:** choose a TLS security policy with \`PQ\` in its name. List them with
  \`aws elbv2 describe-ssl-policies --query 'SslPolicies[].Name' | grep PQ\`, and update
  Terraform/CloudFormation \`ssl_policy\` to match.
- **CloudFront, API Gateway, other managed endpoints:** run \`pqready tls\` against each
  hostname. Grade A means you're covered on that leg.
- **KMS:** symmetric KMS keys (envelope encryption) are already fine. For signing, KMS
  offers ML-DSA keys, so use them for new long-lived signing keys where your verifiers
  can handle ML-DSA.
- **Origin leg:** CloudFront/ALB → your instances/containers also uses TLS. Upgrade the
  runtime there too.
`,
  },

  cloudflare: {
    title: 'Cloudflare',
    body: `
- Visitor ↔ Cloudflare connections already use hybrid PQ for browsers that support it,
  on every plan. Nothing to switch on.
- **Cloudflare ↔ origin** is separate. It's PQ only if your origin server supports
  X25519MLKEM768. Upgrade the origin's TLS stack (nginx/Caddy/runtime guides), or use
  Cloudflare Tunnel so the origin leg runs inside Cloudflare's PQ-protected tunnel.
- Verify the edge with \`pqready tls yourdomain.com\` and the origin directly with
  \`pqready tls origin.internal.example:443\` from inside your network.
`,
  },

  ssh: {
    title: 'SSH',
    body: `
- **OpenSSH 10.0+** uses \`mlkem768x25519-sha256\` by default. 9.0–9.8 default to
  \`sntrup761x25519-sha512\`, which is also post-quantum hybrid. Older versions have neither.
- Check every bastion / server: \`pqready ssh host\` (only reads the public key
  exchange offer, never logs in).
- If you pin \`KexAlgorithms\` in \`sshd_config\` (common in hardening guides), put
  the PQ ones first:
\`\`\`
KexAlgorithms mlkem768x25519-sha256,sntrup761x25519-sha512@openssh.com,curve25519-sha256
\`\`\`
- Ed25519 user/host *keys* (signatures) are fine for now.
`,
  },

  'app-crypto': {
    title: 'Application-level encryption (RSA-OAEP, ECDH, NaCl box)',
    body: `
This is the highest-risk category: data you encrypt to a classical public key **today**
can be stored and decrypted later.

Common patterns and replacements:

| Today | Replace with |
|---|---|
| Encrypt a data key with RSA-OAEP | Envelope encryption with a **symmetric** KMS key, or a hybrid KEM (X25519 + ML-KEM-768) |
| ECDH / X25519 to derive a shared key | Hybrid KEM: run X25519 **and** ML-KEM-768, feed both secrets into a KDF |
| NaCl/libsodium \`crypto_box\` / sealed box | Same, using a hybrid KEM + AEAD (HPKE with a hybrid ML-KEM suite where your library supports it) |
| PGP/age for backups | Post-quantum recipients (age supports hybrid ML-KEM recipients) |

Library pointers: Go \`crypto/mlkem\` (stdlib), recent Node 24 releases
(\`crypto.generateKeyPairSync('ml-kem-768')\` + \`crypto.encapsulate\`), OpenSSL 3.5+, Java JDK 24+ ML-KEM,
Bouncy Castle, liboqs (C, with Python/Go/Rust bindings), RustCrypto \`ml-kem\`.

**Use ML-KEM-768 or ML-KEM-1024, and always hybrid** for anything you design yourself.
Don't write a custom combiner: use HPKE or a vetted library construction.
`,
  },

  'data-at-rest': {
    title: 'Data at rest, backups, symmetric crypto',
    body: `
- AES-256-GCM, ChaCha20-Poly1305 and SHA-256/384 are quantum-safe in practice.
  **You don't need to re-encrypt stored data** just because of quantum computers.
- The risk is in *how the data key is protected*. If a backup's key is wrapped with RSA
  or encrypted to a PGP/age X25519 recipient, that's harvest-now-decrypt-later exposure.
  Re-wrap with a symmetric KMS key or a PQ recipient.
- Use AES-256 rather than AES-128 for new long-term data.
- Retire DES/3DES/RC4/MD5/SHA-1 anyway. They're weak with or without quantum.
`,
  },

  signatures: {
    title: 'Signatures, certificates, code signing',
    body: `
Signatures can't be broken retroactively. A forged signature needs a quantum computer
*at the time of the attack*. So this is about **readiness, not panic**:

- **Public TLS certificates:** ECDSA P-256/RSA is all public CAs issue today. Make sure
  issuance is **automated** (ACME/managed certs) so switching algorithms is a config change.
- **Internal PKI / mTLS:** OpenSSL 3.5 can issue ML-DSA certificates. Pilot them on
  one internal service. Keep CA tooling algorithm-agnostic.
- **Long-lived roots (firmware, update signing, offline root CAs):** these are the ones
  to move first. Consider SLH-DSA (hash-based, conservative assumptions) or ML-DSA-87,
  possibly dual-signed with your current algorithm.
- **Code signing / releases:** track your signing tool (Sigstore, GPG, platform stores)
  for PQ support. Make verification code accept multiple algorithms.
- **Deadline context:** EO 14412 requires US federal high-value systems to use PQ
  signatures by **Dec 31, 2031**, and NIST IR 8547 deprecates RSA/ECC after 2030 and
  disallows them after 2035.
`,
  },

  jwt: {
    title: 'JWT / sessions / API tokens',
    body: `
- Short-lived JWTs signed with RS256/ES256/EdDSA carry **no** harvest-now risk.
  An attacker would need a quantum computer while the token is still valid.
- What to do now:
  1. Put a \`kid\` header on every token and publish keys via JWKS.
  2. Make your verifiers pick the algorithm from an allow-list keyed by \`kid\`,
     **never** from the token's \`alg\` alone.
  3. Keep access tokens short-lived (minutes to an hour).
  4. Track ML-DSA for JOSE/COSE (IETF drafts) and your JWT library's support.
- Internal service-to-service tokens: HS256/HS512 with a ≥256-bit random secret are
  already quantum-resistant.
- If your JWTs are **encrypted** (JWE with RSA-OAEP or ECDH-ES), that's key exchange.
  Treat it as urgent (\`pqready guide app-crypto\`).
`,
  },

  secrets: {
    title: 'Private keys in the repo',
    body: `
A committed private key is compromised now, with no quantum computer needed.

1. Revoke/rotate the key (new cert, new JWT signing key, new SSH key).
2. Purge it from history (\`git filter-repo\`) and force-push. Assume it was copied anyway.
3. Load keys from a secret manager or KMS at runtime.
4. Add a pre-commit secret scanner.

Test fixtures with throwaway keys are fine. Add \`pqready-ignore\` on the line, or
exclude the path with \`--exclude\`.
`,
  },

  vendors: {
    title: 'Answering customers: "What is your post-quantum plan?"',
    body: `
After EO 14412 (June 2026), the FAR Council's proposed rule on contractor PQC
compliance (due around Dec 2026, compliance by Dec 31, 2030), and the Dec 2, 2026 joint
statement from ONCD/NSA/CISA, enterprise and public-sector buyers are adding PQC to
security questionnaires. If you sell to anyone who sells to the government, expect it.

A credible short answer has four parts:

1. **Inventory:** "We maintain a cryptographic inventory (CBOM) of our services."
   (\`pqready scan . --format cbom --out cbom.json\`)
2. **Data in transit:** "Customer-facing endpoints negotiate hybrid post-quantum key
   exchange (X25519MLKEM768, FIPS 203 ML-KEM) by default." Back this up with
   \`pqready tls\` output.
3. **Signatures:** "Our signing keys are rotatable via key IDs; we will adopt
   ML-DSA (FIPS 204) as our platforms support it, ahead of the 2030–2031 timelines."
4. **Agility & monitoring:** "We re-check endpoints on every deploy" (\`pqready\` in CI).

Be accurate. Don't claim "quantum-proof"; claim the specific algorithms and where
they apply.
`,
  },
};

export const guideOrder = [
  'start', 'tls', 'nginx', 'caddy', 'node', 'go', 'python', 'java', 'aws', 'cloudflare',
  'ssh', 'app-crypto', 'data-at-rest', 'signatures', 'jwt', 'secrets', 'vendors',
];
