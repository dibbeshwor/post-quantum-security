// Detection rules for quantum-vulnerable (and classically weak) cryptography.
//
// Each rule matches a single line. `files` picks which paths the rule runs on,
// `pattern` must match, and `unless` (optional) suppresses the hit when the same
// line already shows a post-quantum option.
//
// category:  key-exchange | encryption | signature | secret | symmetric | hash | platform | pq
// hndl:      true when traffic/data protected by this is exposed to
//            "harvest now, decrypt later": recorded today, decrypted once a
//            cryptographically relevant quantum computer exists. Fix these first.

const JS = /\.(m|c)?[jt]sx?$/i;
const PY = /\.py$/i;
const GO = /\.go$/i;
const JVM = /\.(java|kt|kts|scala|groovy)$/i;
const RB = /\.rb$/i;
const PHP = /\.php$/i;
const CS = /\.cs$/i;
const RS = /\.rs$/i;
const CODE = new RegExp([JS, PY, GO, JVM, RB, PHP, CS, RS].map((r) => r.source).join('|'), 'i');
const NGINX = /(nginx[^/]*\.conf|\.conf|\.conf\.template|sites-(available|enabled)\/[^/]+)$/i;
const CADDY = /(^|\/)Caddyfile[^/]*$/;
const SSHCFG = /(^|\/)sshd?_config([^/]*)$|(^|\/)\.ssh\/config$/;
const DOCKER = /(^|\/)(Dockerfile[^/]*|[^/]+\.dockerfile|Containerfile)$/i;
const SHELLISH = /(\.(sh|bash|zsh|ya?ml|mk)|(^|\/)(Makefile|Justfile|Taskfile[^/]*))$/i;
const INFRA = /\.(tf|tf\.json|ya?ml|json|template|cfn)$/i;
const GOMOD = /(^|\/)go\.mod$/;
const NODEVER = /(^|\/)(\.nvmrc|\.node-version|\.tool-versions)$/;
const CI = /(^|\/)\.(github\/workflows|gitlab-ci|circleci)[^]*\.ya?ml$|\.gitlab-ci\.ya?ml$/i;
const ANY = /./;
const CONFIGISH = new RegExp([CODE, INFRA, SHELLISH, DOCKER, /\.(env|ini|toml|properties|conf|cfg)$/i].map((r) => r.source).join('|'), 'i');

export const rules = [
  // ── Key exchange / transport (harvest-now-decrypt-later) ────────────────────
  {
    id: 'nginx-classical-curves',
    title: 'nginx pins classical-only TLS key exchange groups',
    category: 'key-exchange', severity: 'high', hndl: true,
    files: NGINX, pattern: /^\s*ssl_ecdh_curve\s+/, unless: /mlkem/i,
    why: 'ssl_ecdh_curve overrides OpenSSL 3.5+\'s default, which already prefers the hybrid X25519MLKEM768 group. As written, every visitor gets classical-only key exchange.',
    fix: 'Use `ssl_ecdh_curve X25519MLKEM768:X25519:prime256v1;` (or delete the line) and build nginx against OpenSSL 3.5+.',
    guide: 'nginx',
  },
  {
    id: 'nginx-no-tls13',
    title: 'nginx does not enable TLS 1.3',
    category: 'key-exchange', severity: 'high', hndl: true,
    files: NGINX, pattern: /^\s*ssl_protocols\s+/, unless: /TLSv1\.3/,
    why: 'Post-quantum key exchange only exists in TLS 1.3.',
    fix: 'Set `ssl_protocols TLSv1.2 TLSv1.3;`.',
    guide: 'nginx',
  },
  {
    id: 'caddy-classical-curves',
    title: 'Caddy pins classical-only TLS curves',
    category: 'key-exchange', severity: 'high', hndl: true,
    files: CADDY, pattern: /^\s*curves\s+/, unless: /mlkem/i,
    why: 'Caddy 2.10+ negotiates X25519MLKEM768 by default; a `curves` directive without it turns that off.',
    fix: 'Delete the `curves` line, or add `x25519mlkem768` first.',
    guide: 'caddy',
  },
  {
    id: 'node-tls-ecdhcurve',
    title: 'Node.js TLS pins classical-only key exchange groups',
    category: 'key-exchange', severity: 'high', hndl: true,
    files: JS, pattern: /\becdhCurve\s*[:=]\s*['"`]/, unless: /mlkem|['"]auto['"]/i,
    why: 'Node 24+ with OpenSSL 3.5 negotiates X25519MLKEM768 by default. Setting ecdhCurve to classical groups disables it.',
    fix: "Remove `ecdhCurve`, or use `ecdhCurve: 'X25519MLKEM768:X25519:P-256'`.",
    guide: 'node',
  },
  {
    id: 'go-tls-curvepreferences',
    title: 'Go TLS CurvePreferences omits the hybrid ML-KEM group',
    category: 'key-exchange', severity: 'high', hndl: true,
    files: GO, pattern: /\bCurvePreferences\s*[:=]/, unless: /MLKEM/i,
    why: 'Go 1.24+ enables X25519MLKEM768 only when CurvePreferences is nil. An explicit list without it disables post-quantum key exchange.',
    fix: 'Delete CurvePreferences, or put `tls.X25519MLKEM768` first in the list.',
    guide: 'go',
  },
  {
    id: 'go-godebug-pq-off',
    title: 'GODEBUG turns post-quantum TLS off',
    category: 'key-exchange', severity: 'high', hndl: true,
    files: CONFIGISH, pattern: /\btls(mlkem|kyber)\s*=\s*0\b/,
    why: 'This GODEBUG setting disables Go\'s hybrid post-quantum key exchange.',
    fix: 'Remove the setting. If it was added for a middlebox that rejects large ClientHellos, fix or replace that middlebox.',
    guide: 'go',
  },
  {
    id: 'tls-max-version-12',
    title: 'TLS capped at version 1.2',
    category: 'key-exchange', severity: 'high', hndl: true,
    files: CODE,
    pattern: /maxVersion\s*:\s*['"]TLSv1(\.[0-2])?['"]|MaxVersion\s*:\s*tls\.VersionTLS1[0-2]\b|maximum_version\s*=\s*ssl\.TLSVersion\.TLSv1(_[0-2])?\b/,
    why: 'Post-quantum key exchange requires TLS 1.3.',
    fix: 'Remove the cap so TLS 1.3 can be negotiated.',
    guide: 'tls',
  },
  {
    id: 'python-set-ecdh-curve',
    title: 'Python ssl pins a single classical ECDH curve',
    category: 'key-exchange', severity: 'medium', hndl: true,
    files: PY, pattern: /\.set_ecdh_curve\s*\(/,
    why: 'Pinning one curve blocks the hybrid groups that OpenSSL 3.5+ offers by default.',
    fix: 'Remove the call so the linked OpenSSL\'s defaults apply. Check `python -c "import ssl; print(ssl.OPENSSL_VERSION)"` reports 3.5+.',
    guide: 'python',
  },
  {
    id: 'java-tls-named-groups',
    title: 'Java TLS named groups exclude ML-KEM',
    category: 'key-exchange', severity: 'medium', hndl: true,
    files: CONFIGISH, pattern: /jdk\.tls\.namedGroups/, unless: /mlkem/i,
    why: 'Restricting named groups keeps the JVM from negotiating hybrid post-quantum key exchange when your JDK supports it.',
    fix: 'Add the hybrid group your JDK supports, or terminate TLS at a PQ-capable proxy.',
    guide: 'java',
  },
  {
    id: 'ssh-kex-classical',
    title: 'SSH KexAlgorithms has no post-quantum option',
    category: 'key-exchange', severity: 'high', hndl: true,
    files: SSHCFG, pattern: /^\s*KexAlgorithms\s+/, unless: /mlkem768x25519|sntrup761x25519/,
    why: 'OpenSSH 9.0+ supports hybrid PQ key exchange, but this list leaves it out, so SSH sessions use classical-only key exchange.',
    fix: 'Put `mlkem768x25519-sha256,sntrup761x25519-sha512@openssh.com` first in KexAlgorithms (OpenSSH 9.9+ for mlkem).',
    guide: 'ssh',
  },
  {
    id: 'aws-elb-policy-no-pq',
    title: 'AWS load balancer TLS policy is not post-quantum',
    category: 'key-exchange', severity: 'medium', hndl: true,
    files: CONFIGISH, pattern: /ELBSecurityPolicy-[\w-]+/, unless: /PQ/,
    why: 'ALB/NLB only offer hybrid ML-KEM key exchange with one of the PQ security policies.',
    fix: 'Switch to a policy with `PQ` in its name (list them with `aws elbv2 describe-ssl-policies`).',
    guide: 'aws',
  },
  {
    id: 'ecdh-key-agreement',
    title: 'Classical ECDH / Diffie-Hellman key agreement in code',
    category: 'key-exchange', severity: 'high', hndl: true,
    files: CODE,
    pattern: new RegExp([
      String.raw`\bcreateECDH\s*\(`, String.raw`\bcreateDiffieHellman(Group)?\s*\(`, String.raw`\bcrypto\.diffieHellman\s*\(`,
      String.raw`generateKeyPair(Sync)?\s*\(\s*['"]x(25519|448)['"]`,
      String.raw`name\s*:\s*['"](ECDH|X25519)['"]`,
      String.raw`\bec\.ECDH\s*\(`, String.raw`\bX(25519|448)PrivateKey\b`, String.raw`\bdh\.generate_parameters\s*\(`,
      String.raw`\becdh\.(P256|P384|P521|X25519)\s*\(`, String.raw`\bcurve25519\.X25519\s*\(`,
      String.raw`KeyAgreement\.getInstance\s*\(\s*"(ECDH|DH|X25519|X448|XDH)"`,
    ].join('|')),
    why: 'Data protected by a classical key agreement can be recorded now and decrypted later by a quantum computer.',
    fix: 'Use a hybrid KEM such as X25519 + ML-KEM-768 (for example HPKE with an ML-KEM hybrid suite), or let TLS 1.3 handle the key exchange.',
    guide: 'app-crypto',
  },
  {
    id: 'nacl-box',
    title: 'NaCl/libsodium box (X25519) public-key encryption',
    category: 'encryption', severity: 'high', hndl: true,
    files: CODE, pattern: /\bcrypto_box_(seal|easy)\b|\bSealedBox\s*\(|\bnacl\.box(\.keyPair|\.before)?\s*\(|\bbox\.(Seal|Open)(Anonymous)?\s*\(/,
    why: 'box/sealed-box uses X25519, a classical key agreement, so anything encrypted with it is exposed to harvest-now-decrypt-later.',
    fix: 'For data that must stay secret for years, wrap keys with a hybrid KEM (X25519 + ML-KEM).',
    guide: 'app-crypto',
  },
  {
    id: 'rsa-encryption',
    title: 'RSA public-key encryption / key wrapping',
    category: 'encryption', severity: 'critical', hndl: true,
    files: CODE,
    pattern: /\bpublicEncrypt\s*\(|['"]RSA-OAEP(-256)?['"]|\bRSA_PKCS1_OAEP_PADDING\b|\bPKCS1_OAEP\b|\bpadding\.OAEP\s*\(|\brsa\.encrypt\s*\(|\brsa\.Encrypt(OAEP|PKCS1v15)\s*\(|Cipher\.getInstance\s*\(\s*"RSA/,
    why: 'Anything encrypted to an RSA key today (tokens, data keys, backups) can be recorded now and decrypted once RSA falls.',
    fix: 'Replace RSA key transport with a hybrid KEM (X25519 + ML-KEM-768), or use symmetric envelope encryption via your cloud KMS.',
    guide: 'app-crypto',
  },
  {
    id: 'pgp-age-encryption',
    title: 'PGP / age encryption to classical recipients',
    category: 'encryption', severity: 'medium', hndl: true,
    files: new RegExp(CODE.source + '|' + SHELLISH.source + '|' + DOCKER.source, 'i'),
    pattern: /\bopenpgp\.encrypt\s*\(|\bgpg2?\s+[^\n]*(--encrypt\b|\s-e\b)|\bage\s+(-r|--recipient)\s/,
    why: 'Classical PGP and age X25519 recipients are exposed to harvest-now-decrypt-later for long-lived secrets such as backups.',
    fix: 'Use a post-quantum recipient type (for example age\'s hybrid ML-KEM recipients) for long-term backups and secrets.',
    guide: 'data-at-rest',
  },

  // ── Signatures / authentication (plan; deadline-driven) ─────────────────────
  {
    id: 'asymmetric-keygen',
    title: 'Classical signing key generation (RSA / ECDSA / EdDSA / DSA)',
    category: 'signature', severity: 'medium', hndl: false,
    files: CODE,
    pattern: new RegExp([
      String.raw`generateKeyPair(Sync)?\s*\(\s*['"](rsa|rsa-pss|ec|ed25519|ed448|dsa)['"]`,
      String.raw`name\s*:\s*['"](RSASSA-PKCS1-v1_5|RSA-PSS|ECDSA|Ed25519)['"]`,
      String.raw`\b(rsa|ec|dsa)\.generate_private_key\s*\(`, String.raw`\bEd(25519|448)PrivateKey\.generate\s*\(`,
      String.raw`\b(RSA|ECC|DSA)\.generate\s*\(`,
      String.raw`\b(rsa|ecdsa|ed25519)\.GenerateKey\s*\(`,
      String.raw`KeyPairGenerator\.getInstance\s*\(\s*"(RSA|EC|DSA|Ed25519|Ed448|EdDSA)"`,
      String.raw`Signature\.getInstance\s*\(\s*"\w*with(RSA|ECDSA|DSA)"`,
      String.raw`OpenSSL::PKey::(RSA|EC)\.(new|generate)`, String.raw`RSA\.Create\s*\(`, String.raw`ECDsa\.Create\s*\(`,
    ].join('|'), 'i'),
    why: 'Signatures are only at risk once a quantum computer exists (no harvest-now risk), but long-lived keys take years to rotate. EO 14412 targets PQ signatures in federal systems by end of 2031.',
    fix: 'Keep the algorithm configurable (key IDs, JWKS, versioned formats) so you can switch to ML-DSA. Use ML-DSA or SLH-DSA for new long-lived roots.',
    guide: 'signatures',
  },
  {
    id: 'jwt-asymmetric-alg',
    title: 'JWT / JOSE signed with a classical asymmetric algorithm',
    category: 'signature', severity: 'low', hndl: false,
    files: CONFIGISH, pattern: /['"](RS256|RS384|RS512|PS256|PS384|PS512|ES256K?|ES384|ES512|EdDSA)['"]/,
    why: 'Fine today. Short-lived tokens carry no harvest-now risk, but a quantum attacker could eventually forge them. Agility is what matters.',
    fix: 'Put `kid` on every token, publish keys via JWKS, keep tokens short-lived, and track ML-DSA for JOSE. For service-to-service tokens, HS256 with a 256-bit secret is already quantum-resistant.',
    guide: 'jwt',
  },
  {
    id: 'openssl-cli-classical-key',
    title: 'Scripts generate classical keys or certs with the openssl CLI',
    category: 'signature', severity: 'low', hndl: false,
    files: new RegExp(SHELLISH.source + '|' + DOCKER.source, 'i'),
    pattern: /\bopenssl\s+(genrsa|ecparam\b[^\n]*-genkey|genpkey\s+[^\n]*-algorithm\s+(RSA|EC|ED25519|ED448))|-newkey\s+(rsa|ec)\b/i,
    why: 'These keys or certs will need re-issuing for PQ. That is cheap if it is automated.',
    fix: 'Parameterize the algorithm. OpenSSL 3.5+ can generate `-algorithm ML-DSA-65` keys for internal PKI.',
    guide: 'signatures',
  },
  {
    id: 'ssh-keygen-classical',
    title: 'Classical SSH key generation',
    category: 'signature', severity: 'low', hndl: false,
    files: new RegExp(SHELLISH.source + '|' + DOCKER.source, 'i'),
    pattern: /\bssh-keygen\b[^\n]*-t\s+(rsa|ecdsa|ed25519|dsa)\b/,
    why: 'SSH authentication keys are signatures, so there is no harvest-now risk. Make sure the SSH key exchange is PQ.',
    fix: 'Keep Ed25519 for now and plan rotation. Prioritize PQ key exchange in sshd (OpenSSH 10 defaults to mlkem768x25519-sha256).',
    guide: 'ssh',
  },

  // ── Secrets ─────────────────────────────────────────────────────────────────
  {
    id: 'private-key-in-repo',
    title: 'Private key committed to the repository',
    category: 'secret', severity: 'critical', hndl: false,
    files: ANY, pattern: /-----BEGIN (RSA |EC |DSA |OPENSSH |ENCRYPTED |PGP )?PRIVATE KEY( BLOCK)?-----/,
    why: 'Anyone with read access to the repo has the key, with or without a quantum computer.',
    fix: 'Revoke and rotate the key, purge it from git history, and load keys from a secret manager or KMS.',
    guide: 'secrets',
  },

  // ── Platform / runtime versions ─────────────────────────────────────────────
  {
    id: 'runtime-node-pre-pq',
    title: 'Node.js version without post-quantum TLS by default',
    category: 'platform', severity: 'medium', hndl: true,
    files: new RegExp(DOCKER.source + '|' + NODEVER.source + '|' + CI.source, 'i'),
    pattern: /\bnode:(1\d|2[0-3])(\.\d+)*\b|^\s*v?(1\d|2[0-3])(\.\d+)*\s*$|^\s*nodejs?\s+(1\d|2[0-3])\.|node-version\s*:\s*['"]?(1\d|2[0-3])(\.|['"]|\s|$)/,
    why: 'Node releases before 24 bundle an OpenSSL without ML-KEM, so the TLS they serve or call out with is classical only.',
    fix: 'Move to Node 24 LTS or later. `node -p process.versions.openssl` should print 3.5 or higher.',
    guide: 'node',
  },
  {
    id: 'runtime-go-pre-pq',
    title: 'Go version without post-quantum TLS by default',
    category: 'platform', severity: 'medium', hndl: true,
    files: new RegExp(GOMOD.source + '|' + DOCKER.source + '|' + CI.source, 'i'),
    pattern: /^go\s+1\.(1\d|2[0-3])(\.\d+)?\s*$|\bgolang:1\.(1\d|2[0-3])\b|go-version\s*:\s*['"]?1\.(1\d|2[0-3])\b/,
    why: 'Go 1.24 made X25519MLKEM768 the default TLS key exchange. Older toolchains use classical key exchange only.',
    fix: 'Upgrade to Go 1.24 or later and rebuild.',
    guide: 'go',
  },
  {
    id: 'base-image-old-openssl',
    title: 'Base image ships an OpenSSL without ML-KEM',
    category: 'platform', severity: 'low', hndl: true,
    files: DOCKER,
    pattern: /^\s*FROM\s+(\S+\/)?(debian:(buster|bullseye|bookworm|10|11|12)|ubuntu:(18\.04|20\.04|22\.04|24\.04|bionic|focal|jammy|noble)|alpine:3\.(1\d|2[01])\b)/i,
    why: 'If anything in this image terminates or originates TLS through the system OpenSSL (nginx, curl, Python, Ruby, PHP), it uses classical-only key exchange.',
    fix: 'Move to an image whose OpenSSL is 3.5+ (for example debian:trixie or alpine:3.22+), or terminate TLS at a PQ-capable proxy or CDN.',
    guide: 'tls',
  },

  // ── Classical hygiene (not quantum-specific, but fix while you are in there)
  {
    id: 'weak-cipher',
    title: 'Broken or deprecated symmetric cipher',
    category: 'symmetric', severity: 'medium', hndl: false,
    files: CODE,
    pattern: /['"](des|des-ede3|des-ede3-cbc|des-cbc|rc4|bf-cbc|blowfish)['"]|\bDESede\b|\bARC4\b|\bcrypto\.createCipher\s*\(/i,
    why: 'Weak today, with no quantum computer needed.',
    fix: 'Use AES-256-GCM or ChaCha20-Poly1305 with a random nonce.',
    guide: 'data-at-rest',
  },
  {
    id: 'aes-128',
    title: 'AES-128 for data that may need long-term secrecy',
    category: 'symmetric', severity: 'info', hndl: false,
    files: CODE, pattern: /['"]aes-128-(gcm|cbc|ctr)['"]|\bAES128\b|\bAES_128\b/i,
    why: 'AES-128 is still considered acceptable, but AES-256 leaves a comfortable margin against quantum search (Grover).',
    fix: 'Prefer AES-256-GCM for data that must stay confidential for 10+ years.',
    guide: 'data-at-rest',
  },
  {
    id: 'weak-hash',
    title: 'MD5 / SHA-1 hashing',
    category: 'hash', severity: 'low', hndl: false,
    files: CODE,
    pattern: /createHash\s*\(\s*['"](md5|sha1)['"]|\bhashlib\.(md5|sha1)\s*\(|\b(md5|sha1)\.(New|Sum)\s*\(|MessageDigest\.getInstance\s*\(\s*"(MD5|SHA-?1)"|Digest::(MD5|SHA1)\b/i,
    why: 'Collision attacks make these unsafe for signatures, integrity, and passwords. ETags and cache keys are fine.',
    fix: 'Use SHA-256 or better (SHA-384/SHA3 for long-term integrity). Use Argon2id or scrypt for passwords.',
    guide: 'data-at-rest',
  },

  // ── Already post-quantum (good news) ────────────────────────────────────────
  {
    id: 'pq-in-use',
    title: 'Post-quantum algorithm already in use',
    category: 'pq', severity: 'info', hndl: false,
    files: ANY,
    pattern: /X25519MLKEM768|SecP(256|384)r1MLKEM(768|1024)|mlkem768x25519|sntrup761x25519|\bML[-_]?KEM(-?(512|768|1024))?\b|\bML[-_]?DSA(-?(44|65|87))?\b|\bSLH[-_]?DSA\b|\bcrypto\/mlkem\b/i,
    why: 'Good.',
    fix: 'Nothing to do. Make sure classical-only fallbacks are intentional.',
    guide: 'tls',
  },
];

export const SEVERITY_ORDER = ['critical', 'high', 'medium', 'low', 'info'];

export function severityRank(s) {
  const i = SEVERITY_ORDER.indexOf(s);
  return i === -1 ? SEVERITY_ORDER.length : i;
}
