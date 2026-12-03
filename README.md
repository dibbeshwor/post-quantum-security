<img src="assets/icon.svg" width="64" height="64" alt="">

# pqready

Post-quantum migration for small teams. Find the cryptography in your SaaS that a
quantum computer will break, check what your servers actually negotiate, and get
the exact fix for your stack.

On December 2, 2026, ONCD, NSA and CISA asked industry to "expeditiously upgrade" its
cryptography. EO 14412 sets federal deadlines of 2030 for post-quantum key exchange
and 2031 for signatures, and those requirements reach vendors through procurement.
Big companies have teams for this. pqready is for everyone else.

```bash
npx pqready tls yourapp.com api.yourapp.com   # what users actually get
npx pqready scan .                            # what your code does
npx pqready ssh bastion.yourapp.com           # SSH key exchange (never logs in)
npx pqready guide start                       # the playbook
```

Zero dependencies. Requires Node 24+ (OpenSSL 3.5) to test for ML-KEM.

## What it checks

**Endpoints** (`tls`, `ssh`) are graded A–F:

| Grade | Meaning |
|---|---|
| A | Hybrid post-quantum key exchange (X25519MLKEM768) negotiated by default |
| B | Supported, but the server prefers a classical group |
| C | TLS 1.3, no post-quantum key exchange |
| D | No TLS 1.3 |
| F | Unreachable |

**Code** (`scan`) finds, across JS/TS, Python, Go, Java/Kotlin, Ruby, PHP, C#, Rust, nginx,
Caddy, sshd, Terraform/CloudFormation, Dockerfiles and CI:

- **Fix next (harvest-now-decrypt-later):** RSA-OAEP / key wrapping, ECDH/X25519 key
  agreement, NaCl box, PGP/age to classical recipients, TLS configs that pin classical
  groups or cap at TLS 1.2, SSH `KexAlgorithms` without PQ, AWS ELB policies without
  `PQ`, Node < 24 / Go < 1.24 / base images with OpenSSL < 3.5.
- **Plan (signatures):** RSA/ECDSA/EdDSA key generation, asymmetric JWT algorithms,
  classical keys minted in scripts.
- **Fix today:** private keys committed to the repo.
- **Hygiene:** DES/3DES/RC4, MD5/SHA-1, AES-128 for long-lived data.
- **Already PQ:** ML-KEM, ML-DSA, SLH-DSA and the hybrid groups are reported as good news.

Suppress a line with `// pqready-ignore` or `// pqready-ignore-next-line`, or a path with
`--exclude 'test/**'`.

## Outputs

```bash
pqready scan . --tls yourapp.com --format md --out PQ-PLAN.md   # checklist plan
pqready scan . --format cbom --out cbom.json                    # CycloneDX 1.6 CBOM
pqready scan . --format json                                    # machine-readable
pqready scan . --fail-on high                                   # CI gate (exit 1)
```

## Web checker

`pqready serve` runs the "Is my site post-quantum?" page with `/api/check?host=` and
an embeddable `/badge/<host>.svg`. It only probes public addresses on ports 443/8443,
pins the resolved IP (no DNS rebinding), caches for 10 minutes and rate-limits per IP.
Set `TRUST_PROXY=1` only when it sits behind a proxy you control. Set `CHECKOUT_URL`
in `web/index.html` to show the paid upsell.

```bash
docker build -t pqready . && docker run -p 8080:8080 pqready
```

It must run on a Node host (Fly.io, Render, a VPS, Cloudflare Containers). Plain
Cloudflare Workers can't choose TLS key-exchange groups.

## Development

```bash
npm test            # unit tests + local TLS/SSH servers for every grade
npm run docs        # regenerate docs/PLAYBOOK.md from src/guides.js
```

Rules live in `src/scan/rules.js`, one per pattern, each with a why, a fix and a guide topic.

## Accuracy notes

- Code scanning is pattern-based: it finds what is written down, not what your load
  balancer does. Always pair `scan` with `tls`.
- "Hybrid" matters. The Nov 2026 lattice results don't break ML-KEM at deployed sizes,
  but they are a reason to pair it with X25519 rather than use it alone.
