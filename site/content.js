// Copy and structured data for the dibbeshwor.com.np/pqready pages.
// Every claim here is dated and sourced; keep it that way when editing.

export const SITE = {
  origin: 'https://dibbeshwor.com.np',
  base: '/pqready',
  updated: '2026-12-03',
  updatedHuman: 'December 3, 2026',
  published: '2026-12-03',
  author: {
    name: 'Dibbeshwor Acharya',
    url: 'https://dibbeshwor.com.np',
    jobTitle: 'AI Engineering Lead',
    sameAs: ['https://www.linkedin.com/in/dbeee/', 'https://github.com/dibbeshwor'],
  },
};

export const SOURCES = [
  { id: 'joint', title: 'ONCD, NSA & CISA joint statement on recent advances in cryptographic and cybersecurity capabilities (Dec 2, 2026)', url: 'https://www.cisa.gov/news-events/news/joint-statement-recent-advances-cryptographic-and-cybersecurity-capabilities' },
  { id: 'eo', title: 'Executive Order 14412, Securing the Nation Against Advanced Cryptographic Attacks (Jun 22, 2026)', url: 'https://www.govinfo.gov/content/pkg/DCPD-202600417/html/DCPD-202600417.htm' },
  { id: 'fips203', title: 'NIST FIPS 203: ML-KEM', url: 'https://csrc.nist.gov/pubs/fips/203/final' },
  { id: 'fips204', title: 'NIST FIPS 204: ML-DSA', url: 'https://csrc.nist.gov/pubs/fips/204/final' },
  { id: 'fips205', title: 'NIST FIPS 205: SLH-DSA', url: 'https://csrc.nist.gov/pubs/fips/205/final' },
  { id: 'ir8547', title: 'NIST IR 8547: Transition to Post-Quantum Cryptography Standards', url: 'https://csrc.nist.gov/pubs/ir/8547/ipd' },
  { id: 'hybrid', title: 'IETF draft: ECDHE-MLKEM hybrid key agreement for TLS 1.3 (X25519MLKEM768)', url: 'https://datatracker.ietf.org/doc/draft-ietf-tls-ecdhe-mlkem/' },
];

export const TIMELINE = [
  { date: 'Aug 13, 2024', title: 'NIST publishes the first post-quantum standards', body: 'FIPS 203 (ML-KEM) for key exchange, FIPS 204 (ML-DSA) and FIPS 205 (SLH-DSA) for signatures.' },
  { date: 'Jun 22, 2026', title: 'Executive Order 14412', body: 'Sets US federal deadlines for post-quantum cryptography, and directs a FAR rule that carries them to contractors.' },
  { date: 'Nov 30, 2026', title: 'AI-assisted lattice research is published', body: 'Four papers on lattice cryptography, including a quantum algorithm for some structured-lattice problems. It is far slower than existing attacks at the key sizes ML-KEM and ML-DSA use, but it lowers long-term confidence in relying on one assumption alone.' },
  { date: 'Dec 2, 2026', title: 'ONCD, NSA and CISA joint statement', body: 'Recent AI advances "do not present an immediate and widespread threat" to cryptography in use, but industry should "expeditiously upgrade".' },
  { date: '~Dec 19, 2026', title: 'FAR proposed rule due', body: 'Proposed rule requiring covered federal contractors to comply with FIPS standards, including post-quantum, by Dec 31, 2030.' },
  { date: '~Mar 19, 2027', title: 'CISA CBOM guidance due', body: 'Minimum elements for a cryptographic bill of materials (CBOM).' },
  { date: 'Dec 31, 2030', title: 'Post-quantum key exchange deadline', body: 'Federal high-value and high-impact systems, and the contractor compliance date. NIST IR 8547 deprecates 112-bit RSA and ECC after 2030.' },
  { date: 'Dec 31, 2031', title: 'Post-quantum signatures deadline', body: 'Federal high-value and high-impact systems move to post-quantum digital signatures.' },
  { date: '2035', title: 'RSA and ECC disallowed', body: 'NIST IR 8547 disallows quantum-vulnerable public-key algorithms in federal systems.' },
];

export const GRADES = [
  ['A', 'Hybrid post-quantum key exchange (X25519MLKEM768) is negotiated by default. Recorded traffic stays private even against a future quantum computer.'],
  ['B', 'The server supports post-quantum key exchange but prefers a classical group, so some clients still get classical-only encryption.'],
  ['C', 'TLS 1.3 without post-quantum key exchange. Traffic is exposed to "harvest now, decrypt later".'],
  ['D', 'No TLS 1.3. Post-quantum key exchange is impossible until TLS 1.3 is enabled.'],
  ['F', 'No TLS handshake was possible on port 443.'],
];

// Answer-first, self-contained answers: each one should make sense quoted alone.
export const FAQ = [
  {
    q: 'What does the December 2, 2026 CISA, NSA and ONCD joint statement mean for my company?',
    a: 'It means "start your post-quantum upgrade now", not "you have been breached". The statement says recent AI-driven advances in mathematics affect some cryptography currently in use, that they do "not present an immediate and widespread threat", and that industry should "expeditiously upgrade". For most SaaS teams the practical first step is turning on hybrid post-quantum key exchange (X25519MLKEM768) for TLS, which is often a version upgrade.',
  },
  {
    q: 'Did AI break RSA?',
    a: 'No. As of December 3, 2026, no published result breaks RSA or elliptic-curve cryptography, and officials have said there is no immediate, widespread threat. Rumors that RSA-2048 was broken are unsubstantiated. RSA and ECC are still expected to fall to a large quantum computer, which is why NIST deprecates them after 2030.',
  },
  {
    q: 'Is ML-KEM (Kyber) broken?',
    a: 'No. The lattice papers published on November 30, 2026 describe a quantum algorithm that beats previous methods only asymptotically, at key sizes far larger than ML-KEM-768 or ML-KEM-1024 use. At real-world sizes it is much slower than existing attacks. The sensible response is hybrid key exchange (X25519 plus ML-KEM), which stays secure if either half holds.',
  },
  {
    q: 'How do I check if my website uses post-quantum encryption?',
    a: 'Enter your domain in the checker at the top of this page. It sends the same hybrid key share a current browser sends and reports whether your server picks X25519MLKEM768. You can also open your site in Chrome, go to DevTools → Security, and look for X25519MLKEM768 under "Connection", or run `npx pqready tls yourdomain.com`.',
  },
  {
    q: 'What is "harvest now, decrypt later"?',
    a: 'An attacker records encrypted traffic today and stores it until a quantum computer can break the key exchange that protected it. Anything that must stay secret for years (credentials, health or financial data, trade secrets) is already at risk. Post-quantum key exchange closes the gap for new traffic only, which is why it is the first thing to fix.',
  },
  {
    q: 'What is X25519MLKEM768?',
    a: 'It is the hybrid TLS 1.3 key exchange that combines classical X25519 with ML-KEM-768 (NIST FIPS 203). Chrome, Edge, Firefox and Safari use it by default, as do OpenSSL 3.5+, Go 1.24+ and Cloudflare. A connection that negotiates it is protected against harvest-now-decrypt-later attacks.',
  },
  {
    q: 'How do I make my website quantum-safe?',
    a: 'Upgrade whatever terminates TLS for your site to a version that supports X25519MLKEM768: nginx built on OpenSSL 3.5+, Caddy 2.10+, Go 1.24+, Node.js 24+, an AWS load balancer with a PQ security policy, or put Cloudflare in front. Make sure TLS 1.3 is on and nothing pins classical-only groups. Then re-check until you get grade A.',
  },
  {
    q: 'Do I need to re-encrypt my database or backups?',
    a: 'Usually not. AES-256 and SHA-256 are considered safe against quantum computers. What matters is how the data key is protected. If backups or data keys are wrapped with RSA, or encrypted to PGP or X25519 recipients, re-wrap them with a symmetric KMS key or a post-quantum recipient.',
  },
  {
    q: 'What is EO 14412 and does it apply to my SaaS?',
    a: 'Executive Order 14412 (June 22, 2026) requires US federal agencies to move high-value and high-impact systems to post-quantum key exchange by December 31, 2030 and post-quantum signatures by December 31, 2031. It binds agencies directly. Vendors are reached through a FAR rule for covered contractors, with compliance due by December 31, 2030. If you sell to the government, or to companies that do, plan as if the 2030 date is yours.',
  },
  {
    q: 'When will RSA and elliptic-curve cryptography be deprecated?',
    a: 'NIST IR 8547 deprecates quantum-vulnerable algorithms at the 112-bit security level (such as RSA-2048 and P-256 ECDSA/ECDH) after 2030, and disallows RSA, ECDSA, EdDSA and (EC)DH entirely after 2035.',
  },
  {
    q: 'Are JWTs signed with RS256 or ES256 quantum-safe?',
    a: 'Not in the long run, but they are not urgent. A forged signature needs a quantum computer at the time of the attack, so short-lived tokens have no harvest-now risk. Add a key ID to every token, publish keys through JWKS, keep tokens short-lived, and plan to move to ML-DSA. HS256 with a 256-bit random secret is already quantum-resistant.',
  },
  {
    q: 'What is a CBOM (cryptographic bill of materials)?',
    a: 'A CBOM is a machine-readable inventory of the cryptographic algorithms, keys, protocols and certificates a system uses. EO 14412 directs CISA to publish its minimum elements. CycloneDX 1.6 is the most widely supported format today, and `pqready scan . --format cbom` produces one from your codebase.',
  },
  {
    q: 'What should I tell customers who ask about our post-quantum plan?',
    a: 'Give four specifics: that you keep a cryptographic inventory (CBOM), which endpoints already negotiate hybrid post-quantum key exchange (X25519MLKEM768, FIPS 203), how you will move signatures to ML-DSA (FIPS 204) ahead of the 2030–2031 timelines, and how you re-check on every deploy. Never claim "quantum-proof"; name the algorithms and where they apply.',
  },
  {
    q: 'Is pqready free?',
    a: 'Yes. The web checker and the open-source CLI are free and need no signup. Checked domains are cached for 10 minutes and not stored beyond that.',
  },
];

// SEO for each playbook topic: title (≤60 chars), meta description, H1, a quotable
// short answer and one or two topic FAQs.
export const GUIDE_SEO = {
  start: {
    title: 'Post-Quantum Migration Checklist for SaaS (2026)',
    h1: 'Post-quantum migration checklist for small SaaS teams',
    description: 'Where to start with post-quantum cryptography after the Dec 2026 CISA/NSA statement: fix key exchange first, make signatures swappable, leave AES-256 alone.',
    answer: 'Fix key exchange first, because recorded traffic can be decrypted later. Turn on hybrid X25519MLKEM768 for every TLS endpoint, SSH server and app-level encryption. Then make signatures swappable (key IDs, JWKS, automated certificates) ahead of the 2030–2031 deadlines. AES-256 and SHA-256 data can stay as it is.',
    faq: [
      { q: 'What should I migrate to post-quantum first?', a: 'Key exchange: TLS on public and internal endpoints, SSH, and any code that encrypts to a public key (RSA-OAEP, ECDH, NaCl box). These are exposed to harvest-now-decrypt-later today. Signatures can follow.' },
    ],
  },
  tls: {
    title: 'How to Enable Post-Quantum TLS (X25519MLKEM768)',
    h1: 'How to enable post-quantum TLS on any stack',
    description: 'Turn on hybrid ML-KEM key exchange (X25519MLKEM768) for TLS 1.3: what each CDN, load balancer, web server and runtime needs, and how to verify it.',
    answer: 'Post-quantum TLS needs TLS 1.3 and a TLS library that supports X25519MLKEM768. OpenSSL 3.5+, Go 1.24+, Caddy 2.10+, Node.js 24+ and Cloudflare enable it by default, so for most teams it is an upgrade of whatever terminates TLS, followed by removing any setting that pins classical-only groups.',
    faq: [
      { q: 'Does post-quantum TLS break old clients?', a: 'No. Hybrid key exchange is negotiated: clients that do not offer X25519MLKEM768 fall back to classical groups. Keep classical groups enabled; just prefer the hybrid one.' },
    ],
  },
  nginx: {
    title: 'nginx Post-Quantum TLS: Enable X25519MLKEM768',
    h1: 'Enable post-quantum TLS (ML-KEM) in nginx',
    description: 'Configure nginx for hybrid post-quantum key exchange: OpenSSL 3.5+, TLS 1.3 and ssl_ecdh_curve X25519MLKEM768. Copy-paste config and a free checker.',
    answer: 'Run nginx on OpenSSL 3.5 or newer, enable TLS 1.3 with `ssl_protocols TLSv1.2 TLSv1.3;`, and either remove `ssl_ecdh_curve` or set it to `X25519MLKEM768:X25519:prime256v1`. Reload, then check your domain for grade A.',
    faq: [
      { q: 'Which nginx versions support post-quantum TLS?', a: 'Support comes from the OpenSSL nginx is linked against, not nginx itself. Any recent nginx built on OpenSSL 3.5+ (for example on Debian 13 or Alpine 3.22+) can negotiate X25519MLKEM768. Check with `nginx -V`.' },
    ],
  },
  caddy: {
    title: 'Caddy Post-Quantum TLS (X25519MLKEM768)',
    h1: 'Post-quantum TLS in Caddy',
    description: 'Caddy 2.10+ negotiates hybrid ML-KEM (X25519MLKEM768) by default. How to check your version, remove curve overrides, and verify.',
    answer: 'Caddy 2.10 and newer, built with Go 1.24+, negotiate X25519MLKEM768 by default. Upgrade, remove any `curves` override in your tls block, and verify.',
    faq: [],
  },
  node: {
    title: 'Node.js Post-Quantum TLS & ML-KEM (Node 24+)',
    h1: 'Post-quantum TLS and ML-KEM in Node.js',
    description: 'Node.js 24+ with OpenSSL 3.5 negotiates X25519MLKEM768 automatically and exposes ML-KEM and ML-DSA keys in node:crypto. What to upgrade and what to remove.',
    answer: 'Use Node.js 24 or newer and confirm `node -p process.versions.openssl` prints 3.5 or higher. HTTPS servers and outgoing requests then negotiate X25519MLKEM768 automatically, unless an `ecdhCurve` option pins classical groups.',
    faq: [
      { q: 'Does Node.js support ML-KEM?', a: 'Yes. Recent Node.js 24 releases built on OpenSSL 3.5 support `crypto.generateKeyPairSync(\'ml-kem-768\')` with `crypto.encapsulate`/`decapsulate`, and ML-DSA and SLH-DSA key types for signatures.' },
    ],
  },
  go: {
    title: 'Go Post-Quantum TLS: X25519MLKEM768 (Go 1.24+)',
    h1: 'Post-quantum TLS in Go',
    description: 'Go 1.24+ enables hybrid ML-KEM (X25519MLKEM768) in crypto/tls by default and ships crypto/mlkem. Upgrade steps and the CurvePreferences pitfall.',
    answer: 'Go 1.24 and newer enable X25519MLKEM768 in crypto/tls by default for clients and servers. Upgrade the toolchain, rebuild, and make sure `tls.Config.CurvePreferences` is either unset or lists `tls.X25519MLKEM768` first.',
    faq: [
      { q: 'Why is my Go server not negotiating post-quantum key exchange?', a: 'Usually because `CurvePreferences` is set explicitly without `tls.X25519MLKEM768`, the binary was built with Go older than 1.24, or `GODEBUG=tlsmlkem=0` is set.' },
    ],
  },
  python: {
    title: 'Python Post-Quantum TLS: OpenSSL 3.5 & ML-KEM',
    h1: 'Post-quantum TLS in Python',
    description: "Python's ssl module gets hybrid ML-KEM key exchange from OpenSSL 3.5+. How to check your OpenSSL version, fix Docker images and remove set_ecdh_curve.",
    answer: "Python's ssl module negotiates X25519MLKEM768 when it is linked against OpenSSL 3.5 or newer. Check `ssl.OPENSSL_VERSION`, use a base image that ships OpenSSL 3.5+, and remove `set_ecdh_curve` calls that pin a single classical curve.",
    faq: [],
  },
  java: {
    title: 'Java Post-Quantum Cryptography: ML-KEM & ML-DSA',
    h1: 'Post-quantum cryptography in Java',
    description: 'JDK 24 added ML-KEM (JEP 496) and ML-DSA (JEP 497). How to get post-quantum TLS for JVM services today and avoid blocking hybrid groups.',
    answer: 'JDK 24 added ML-KEM (JEP 496) and ML-DSA (JEP 497). Until your JDK negotiates hybrid TLS groups itself, terminate TLS at a post-quantum-capable proxy or load balancer in front of the JVM.',
    faq: [],
  },
  aws: {
    title: 'AWS Post-Quantum TLS: ALB, NLB, CloudFront, KMS',
    h1: 'Post-quantum TLS on AWS',
    description: 'Enable hybrid ML-KEM on AWS: choose a PQ TLS security policy on ALB/NLB, verify CloudFront and API Gateway, and use KMS ML-DSA keys for signing.',
    answer: 'On ALB and NLB, choose a TLS security policy with "PQ" in its name. Check CloudFront, API Gateway and other managed endpoints with the checker, and remember the origin leg behind them also needs a post-quantum-capable TLS stack.',
    faq: [],
  },
  cloudflare: {
    title: 'Cloudflare Post-Quantum: Edge and Origin',
    h1: 'Post-quantum encryption with Cloudflare',
    description: 'Cloudflare negotiates X25519MLKEM768 with browsers on every plan. The origin connection is separate: how to make Cloudflare-to-origin post-quantum too.',
    answer: 'Visitor-to-Cloudflare connections already use hybrid post-quantum key exchange on every plan. The Cloudflare-to-origin connection is only post-quantum if your origin supports X25519MLKEM768, or if you use Cloudflare Tunnel.',
    faq: [],
  },
  ssh: {
    title: 'OpenSSH Post-Quantum: mlkem768x25519-sha256',
    h1: 'Post-quantum key exchange for SSH',
    description: 'OpenSSH 10 uses mlkem768x25519-sha256 by default; 9.0+ supports sntrup761x25519. Check your servers and fix KexAlgorithms in sshd_config.',
    answer: 'OpenSSH 10.0+ uses `mlkem768x25519-sha256` by default, and 9.0+ supports `sntrup761x25519-sha512`. Upgrade older servers and make sure any `KexAlgorithms` line in sshd_config lists a post-quantum method first.',
    faq: [
      { q: 'How do I check if my SSH server supports post-quantum key exchange?', a: 'Run `npx pqready ssh yourhost`. It reads the key-exchange methods the server offers before authentication and never logs in. Or run `ssh -Q kex` locally and `ssh -vv host` to see what was negotiated.' },
    ],
  },
  'app-crypto': {
    title: 'Replace RSA-OAEP & ECDH with Hybrid ML-KEM',
    h1: 'Replace RSA-OAEP and ECDH with post-quantum hybrid encryption',
    description: 'Application code that encrypts with RSA-OAEP, ECDH or NaCl box is exposed to harvest-now-decrypt-later. Replacement patterns using hybrid ML-KEM and KMS.',
    answer: 'Anything your code encrypts to an RSA or elliptic-curve public key today can be decrypted later. Replace RSA-OAEP key wrapping with symmetric KMS envelope encryption, and replace ECDH or NaCl box with a hybrid KEM (X25519 plus ML-KEM-768) through HPKE or a vetted library.',
    faq: [],
  },
  'data-at-rest': {
    title: 'Is AES-256 Quantum-Safe? Data at Rest & Backups',
    h1: 'Is AES-256 quantum-safe? Data at rest and backups',
    description: 'AES-256 and SHA-256 are quantum-safe in practice. What actually needs fixing for stored data: RSA-wrapped keys and PGP/age backups.',
    answer: "Yes. AES-256 is considered safe against quantum computers, because Grover's algorithm at most halves its effective strength. You don't need to re-encrypt stored data. Fix how data keys are protected: RSA-wrapped keys and PGP/X25519-encrypted backups are the real exposure.",
    faq: [],
  },
  signatures: {
    title: 'Post-Quantum Signatures: ML-DSA, SLH-DSA, Certs',
    h1: 'Post-quantum signatures, certificates and code signing',
    description: 'When to move to ML-DSA (FIPS 204) and SLH-DSA (FIPS 205): TLS certificates, internal PKI, long-lived roots and code signing, with 2031 and 2035 deadlines.',
    answer: "Signatures can't be broken retroactively, so this is about readiness rather than urgency. Automate certificate issuance, keep signing code algorithm-agnostic, pilot ML-DSA on internal PKI, and move long-lived roots and update-signing keys first. US federal systems must use post-quantum signatures by December 31, 2031.",
    faq: [],
  },
  jwt: {
    title: 'Are JWTs Quantum-Safe? RS256, ES256 & ML-DSA',
    h1: 'Are JWTs quantum-safe?',
    description: 'RS256, ES256 and EdDSA JWTs are not quantum-safe long term but carry no harvest-now risk. How to make JWT signing post-quantum-ready with kid, JWKS and ML-DSA.',
    answer: 'Short-lived JWTs signed with RS256, ES256 or EdDSA carry no harvest-now risk, because a forgery needs a quantum computer while the token is still valid. Make them swappable now with key IDs, JWKS and short lifetimes, and track ML-DSA for JOSE. Encrypted JWTs (JWE with RSA-OAEP or ECDH-ES) are urgent.',
    faq: [],
  },
  secrets: {
    title: 'Private Key Committed to Git: What to Do',
    h1: 'A private key is committed to your repository',
    description: 'A private key in git is compromised today, no quantum computer needed. Rotate, purge history, and move keys to a secret manager.',
    answer: 'Treat it as compromised: revoke and rotate the key, purge it from git history, and load keys from a secret manager or KMS at runtime.',
    faq: [],
  },
  vendors: {
    title: "Answering 'What Is Your Post-Quantum Plan?'",
    h1: 'How to answer "What is your post-quantum plan?" in a security questionnaire',
    description: 'Security questionnaires now ask about post-quantum cryptography after EO 14412. A credible answer in four parts: inventory, PQ TLS, signatures, monitoring.',
    answer: 'Answer with four specifics: a cryptographic inventory (CBOM), endpoints that already negotiate X25519MLKEM768 (FIPS 203), a roadmap to ML-DSA (FIPS 204) signatures before 2030–2031, and continuous re-checks on deploy. Name algorithms; never claim "quantum-proof".',
    faq: [],
  },
};

export const GUIDE_GROUPS = [
  ['Start here', ['start', 'tls', 'vendors']],
  ['Web servers & platforms', ['nginx', 'caddy', 'cloudflare', 'aws']],
  ['Languages & runtimes', ['node', 'go', 'python', 'java']],
  ['Beyond TLS', ['ssh', 'app-crypto', 'data-at-rest', 'signatures', 'jwt', 'secrets']],
];
