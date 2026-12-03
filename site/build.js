#!/usr/bin/env node
// Builds the static, crawlable /pqready pages for dibbeshwor.com.np.
//
//   node site/build.js <site>/public
//
// Writes pqready.html (served at /pqready), pqready/guides*.html, CSS, the client
// script, a sitemap and llms-full.txt. The live check itself is served by the site's
// Worker at /pqready/api/check.
import { mkdir, writeFile, copyFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { guides } from '../src/guides.js';
import { SITE, SOURCES, TIMELINE, GRADES, FAQ, GUIDE_SEO, GUIDE_GROUPS } from './content.js';
import { markdown, inline, esc, plain } from './md.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(process.argv[2] || path.join(HERE, '..', 'dist-site'));
const ORIGIN = SITE.origin;
const BASE = SITE.base;
const url = (p) => ORIGIN + p;
const guidePath = (t) => `${BASE}/guides/${t}`;
const REPO = 'https://github.com/dibbeshwor/post-quantum-security';
const OG = { src: `${BASE}/og.png`, w: 1200, h: 630, alt: 'pqready: is your website quantum-safe? Free post-quantum TLS checker' };
const ALL_TOPICS = GUIDE_GROUPS.flatMap(([, ts]) => ts);
const shortTitle = (t) => guides[t].title.split(':')[0].replace(/\s*\(.*\)$/, '');

const PERSON = {
  '@type': 'Person',
  '@id': `${ORIGIN}/#person`,
  name: SITE.author.name,
  url: SITE.author.url,
  jobTitle: SITE.author.jobTitle,
  sameAs: SITE.author.sameAs,
};
const WEBSITE = { '@type': 'WebSite', '@id': `${ORIGIN}/#website`, url: `${ORIGIN}/`, name: 'Dibbeshwor Acharya', publisher: { '@id': `${ORIGIN}/#person` } };

const ld = (graph) => `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c')}</script>`;
const faqLd = (id, items) => ({
  '@type': 'FAQPage',
  '@id': id,
  mainEntity: items.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: plain(f.a) } })),
});
const crumbsLd = (id, items) => ({
  '@type': 'BreadcrumbList',
  '@id': id,
  itemListElement: items.map(([name, p], i) => ({ '@type': 'ListItem', position: i + 1, name, item: url(p) })),
});

// A square split by a diagonal: one half classical, one half post-quantum.
const MARK = `<svg viewBox="0 0 18 18" aria-hidden="true"><rect x="0.5" y="0.5" width="17" height="17" fill="none" stroke="currentColor"/><path d="M0.5 17.5 17.5 0.5V17.5Z" fill="currentColor"/></svg>`;

function head({ title, description, pathname, type = 'website', graph }) {
  const canonical = url(pathname);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1">
<meta name="author" content="${esc(SITE.author.name)}">
<link rel="canonical" href="${canonical}">
<meta name="theme-color" content="#fafafa" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#0b0b0c" media="(prefers-color-scheme: dark)">
<meta name="color-scheme" content="light dark">
<meta property="og:type" content="${type}">
<meta property="og:site_name" content="pqready by Dibbeshwor Acharya">
<meta property="og:url" content="${canonical}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${url(OG.src)}">
<meta property="og:image:width" content="${OG.w}">
<meta property="og:image:height" content="${OG.h}">
<meta property="og:image:alt" content="${esc(OG.alt)}">
<meta property="og:locale" content="en_US">
${type === 'article' ? `<meta property="article:published_time" content="${SITE.published}">\n<meta property="article:modified_time" content="${SITE.updated}">\n<meta property="article:author" content="${SITE.author.url}">` : ''}
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${url(OG.src)}">
<link rel="icon" href="/favicon.ico" sizes="32x32">
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">
<link rel="alternate" type="text/plain" title="pqready for LLMs" href="${BASE}/llms-full.txt">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:opsz,wght@14..32,400..600&family=Geist+Mono:wght@400..600&display=swap">
<link rel="stylesheet" href="${BASE}/pqready.css">
${ld(graph)}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="nav"><div class="wrap">
  <a class="brand" href="${BASE}">${MARK}pqready</a>
  <nav aria-label="pqready">
    <a href="${BASE}#check">Check</a>
    <a href="${BASE}/guides">Guides</a>
    <a class="hide-sm" href="${BASE}#cli">CLI</a>
    <a class="hide-sm" href="${BASE}#faq">FAQ</a>
    <a href="${REPO}" rel="noopener">GitHub</a>
  </nav>
</div></header>`;
}

function footer() {
  return `<footer><div class="wrap">
  <div><a class="brand" href="${BASE}">${MARK}pqready</a></div>
  <div>
    <p>Free and <a href="${REPO}" rel="noopener">open source on GitHub</a> (MIT). Built by <a href="/" rel="author">${esc(SITE.author.name)}</a>, an AI engineer in Kathmandu.</p>
    <p class="meta">Updated <time datetime="${SITE.updated}">${SITE.updatedHuman}</time> · Not legal advice; verify against the primary sources on each page · <a href="${BASE}/llms-full.txt">llms-full.txt</a> · <a href="${BASE}/sitemap.xml">sitemap</a></p>
    <ul class="links">${ALL_TOPICS.map((t) => `<li><a href="${guidePath(t)}">${esc(shortTitle(t))}</a></li>`).join('')}</ul>
  </div>
</div></footer>
<p id="pq-status" class="sr" role="status"></p>
<script src="${BASE}/pqready.js" defer></script>
</body>
</html>
`;
}

const sourcesList = () => `<ol class="sources">${SOURCES.map((s) => `<li><a href="${s.url}" rel="noopener">${esc(s.title)}</a></li>`).join('')}</ol>`;
const cells = (topics) =>
  `<div class="cells">${topics.map((t) => `<a class="cell" href="${guidePath(t)}"><b>${esc(GUIDE_SEO[t].h1)}</b><span>${esc(GUIDE_SEO[t].description.split('. ')[0].replace(/\.$/, ''))}.</span></a>`).join('')}</div>`;
const row = (id, n, label, body) =>
  `<section class="row" id="${id}"><div class="wrap">
    <p class="row-label" aria-hidden="true">${n} <span>${esc(label)}</span></p>
    <div class="row-body">${body}</div>
  </div></section>`;

// ── /pqready ────────────────────────────────────────────────────────────────
function indexPage() {
  const pathname = BASE;
  const title = 'Is Your Website Quantum-Safe? Free Post-Quantum TLS Checker';
  const description = 'Free post-quantum TLS check (ML-KEM, X25519MLKEM768) after the Dec 2026 CISA/NSA statement. Get a grade and exact fixes for nginx, AWS, Cloudflare, Node and Go.';
  const id = url(pathname);
  const graph = [
    PERSON,
    WEBSITE,
    {
      '@type': 'WebPage',
      '@id': `${id}#webpage`,
      url: id,
      name: title,
      description,
      isPartOf: { '@id': `${ORIGIN}/#website` },
      about: [
        { '@type': 'Thing', name: 'Post-quantum cryptography', sameAs: 'https://en.wikipedia.org/wiki/Post-quantum_cryptography' },
        { '@type': 'Thing', name: 'ML-KEM (FIPS 203)' },
        { '@type': 'Thing', name: 'Transport Layer Security', sameAs: 'https://en.wikipedia.org/wiki/Transport_Layer_Security' },
      ],
      datePublished: SITE.published,
      dateModified: SITE.updated,
      author: { '@id': `${ORIGIN}/#person` },
      breadcrumb: { '@id': `${id}#breadcrumb` },
      mainEntity: { '@id': `${id}#app` },
      primaryImageOfPage: { '@type': 'ImageObject', url: url(OG.src), width: OG.w, height: OG.h },
      inLanguage: 'en',
    },
    {
      '@type': 'WebApplication',
      '@id': `${id}#app`,
      name: 'pqready post-quantum TLS checker',
      alternateName: 'pqready',
      url: id,
      description: 'Checks whether a website negotiates hybrid post-quantum key exchange (X25519MLKEM768, ML-KEM / FIPS 203) and explains how to fix it for each stack.',
      applicationCategory: 'SecurityApplication',
      operatingSystem: 'Any',
      browserRequirements: 'Requires JavaScript',
      isAccessibleForFree: true,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      creator: { '@id': `${ORIGIN}/#person` },
      sameAs: [REPO],
      featureList: [
        'Post-quantum TLS grade (A–F) for any public domain',
        'Detects X25519MLKEM768 hybrid key exchange and TLS 1.3',
        'Stack-specific fixes for nginx, Caddy, Node.js, Go, Python, Java, AWS and Cloudflare',
        'Open-source CLI that scans codebases for quantum-vulnerable cryptography and outputs a CycloneDX CBOM',
      ],
    },
    {
      '@type': 'HowTo',
      '@id': `${id}#howto`,
      name: 'How to check if your website uses post-quantum encryption',
      totalTime: 'PT1M',
      tool: [{ '@type': 'HowToTool', name: 'pqready (free)' }],
      step: [
        { '@type': 'HowToStep', position: 1, name: 'Enter your domain', text: 'Type your domain (for example yourapp.com) into the pqready checker and press Check.' },
        { '@type': 'HowToStep', position: 2, name: 'Read the grade', text: 'Grade A means the server negotiates hybrid post-quantum key exchange (X25519MLKEM768) by default. C or lower means traffic is exposed to harvest-now-decrypt-later.' },
        { '@type': 'HowToStep', position: 3, name: 'Apply the fix for your stack', text: 'Follow the guide for whatever terminates TLS (nginx, Caddy, AWS, Cloudflare, Node.js, Go), then check again.' },
      ],
    },
    faqLd(`${id}#faq`, FAQ),
    crumbsLd(`${id}#breadcrumb`, [['Dibbeshwor Acharya', '/'], ['pqready', BASE]]),
  ];

  const now = (t) => t.date === 'Dec 2, 2026';
  return `${head({ title, description, pathname, graph })}
<main id="main">
  <section class="hero" id="check"><div class="wrap">
    <p class="meta">Free · No signup · Updated <time datetime="${SITE.updated}">${SITE.updatedHuman}</time></p>
    <h1>Is your website quantum-safe?</h1>
    <p class="sub">Check whether your site negotiates hybrid post-quantum key exchange (X25519MLKEM768), the default in Chrome, Safari, Firefox and Cloudflare since 2025. Get a grade and the fix for your stack.</p>
    <div class="term">
      <div class="term-bar"><span>pqready tls</span><span>port 443 · one TLS 1.3 ClientHello · no data sent</span></div>
      <form class="prompt" id="checker" role="search" aria-label="Check a website for post-quantum TLS">
        <span class="ps1" aria-hidden="true"><b>$</b> <span class="cmd">pqready tls</span></span>
        <label for="host" class="sr">Domain to check</label>
        <input id="host" name="host" type="text" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="yourapp.com" enterkeyhint="go">
        <button class="run" id="go" type="submit">Check</button>
      </form>
      <div class="term-try"><span>try</span>${['google.com', 'github.com', 'stripe.com', 'cloudflare.com'].map((h) => `<button type="button" data-example="${h}">${h}</button>`).join('')}</div>
      <div class="term-out" id="out">
        <p class="dim">The checker sends one TLS 1.3 ClientHello offering X25519MLKEM768 and X25519, the same key shares a current browser sends. It reads which one your server picks, then closes the connection without completing the handshake.</p>
        <noscript><p>The checker needs JavaScript. Without it, run <code>npx pqready tls yourdomain.com</code>.</p></noscript>
      </div>
    </div>
    <div class="verdict" id="verdict" hidden></div>
  </div></section>

  ${row('what-to-do', '01', 'What to do', `
    <h2>What should you do after the CISA, NSA and ONCD statement?</h2>
    <p class="answer-label">Short answer</p>
    <p class="lead">Don't panic, but don't wait. On December 2, 2026 the White House Office of the National Cyber Director, the NSA and CISA said recent AI-driven advances in mathematics "do not present an immediate and widespread threat" to cryptography in use, and asked industry to "expeditiously upgrade". For a SaaS team that means, in order:</p>
    <ol class="steps">
      <li><div><b>Turn on hybrid post-quantum key exchange.</b><span>Use X25519MLKEM768 everywhere TLS terminates: your CDN, load balancer, web server and runtime. <a href="#check">Check your site</a>.</span></div></li>
      <li><div><b>Find classical public-key encryption in your code.</b><span>Replace RSA-OAEP, ECDH and NaCl box with hybrid ML-KEM or KMS envelope encryption.</span></div></li>
      <li><div><b>Make signatures swappable.</b><span>Key IDs, JWKS and automated certificates, ahead of the 2030–2031 deadlines.</span></div></li>
      <li><div><b>Leave AES-256 alone.</b><span>Symmetric encryption doesn't need replacing.</span></div></li>
    </ol>
    <p>Key exchange is urgent because of <strong>harvest now, decrypt later</strong>: traffic recorded today can be decrypted once a large quantum computer exists. Signatures can only be forged at the time of an attack, so they can follow on a schedule. <a href="${guidePath('start')}">Read the full checklist</a>.</p>`)}

  ${row('timeline', '02', 'Deadlines', `
    <h2>Post-quantum timeline and deadlines</h2>
    <ol class="timeline">
      ${TIMELINE.map((t) => `<li${now(t) ? ' class="now"' : ''}><span class="when"><time>${esc(t.date)}</time>${now(t) ? '<span class="tag">this week</span>' : ''}</span><div><b>${esc(t.title)}.</b> ${esc(t.body)}</div></li>`).join('\n      ')}
    </ol>
    <p>Federal deadlines apply directly to agencies. Vendors are reached through procurement: if you sell to the US government, or to companies that do, plan as if 2030 is your date.</p>`)}

  ${row('grades', '03', 'Grades', `
    <h2>What the grades mean</h2>
    <div class="table"><table><thead><tr><th>Grade</th><th>Meaning</th></tr></thead><tbody>
      ${GRADES.map(([g, m]) => `<tr><td><span class="grade sm g-${g}">${g}</span></td><td>${esc(m)}</td></tr>`).join('\n      ')}
    </tbody></table></div>
    <p>The checker opens a TCP connection to port 443 and sends a TLS 1.3 ClientHello with the same hybrid key share a current browser sends. It reads which key exchange the server picks, never completes the handshake, and sends no data. Sites served through Cloudflare are graded from Cloudflare's published default, and the result says so.</p>`)}

  ${row('guides', '04', 'Guides', `
    <h2>Make your stack quantum-safe</h2>
    <p>Copy-paste steps for wherever your TLS terminates, plus the parts a website check can't see.</p>
    ${GUIDE_GROUPS.map(([name, ts]) => `<p class="group">${esc(name)}</p>${cells(ts)}`).join('\n    ')}`)}

  ${row('cli', '05', 'CLI', `
    <h2>Scan your code, not just your homepage</h2>
    <p>A website check only sees your public edge. The open-source CLI finds quantum-vulnerable cryptography in your code and infrastructure config, checks internal endpoints and SSH servers, and writes a migration plan or a CycloneDX cryptographic bill of materials (CBOM).</p>
<pre><code>npx pqready tls yourapp.com api.yourapp.com      # what users actually get
npx pqready scan .                               # RSA-OAEP, ECDH, pinned TLS groups, old runtimes…
npx pqready ssh bastion.yourapp.com              # SSH key exchange (never logs in)
npx pqready scan . --format md --out PQ-PLAN.md  # a checklist to work through
npx pqready scan . --format cbom --out cbom.json # CycloneDX 1.6 CBOM
npx pqready scan . --fail-on high                # fail CI on regressions</code></pre>
    <p>Covers JavaScript and TypeScript, Python, Go, Java and Kotlin, Ruby, PHP, C#, Rust, nginx, Caddy, sshd, Terraform, CloudFormation, Dockerfiles and CI config. Zero dependencies, Node.js 24+. <a href="${REPO}" rel="noopener">Source on GitHub</a>, MIT licensed.</p>`)}

  ${row('vendors', '06', 'For vendors', `
    <h2>Customers are starting to ask about your post-quantum plan</h2>
    <p>EO 14412 reaches companies through procurement, and enterprise security questionnaires are adding post-quantum questions. A credible answer names an inventory (CBOM), which endpoints already negotiate X25519MLKEM768 (FIPS 203), a roadmap to ML-DSA (FIPS 204) signatures, and how you re-check on every deploy. <a href="${guidePath('vendors')}">See the template answer</a>.</p>
    <div class="pro" id="pro" hidden>
      <h3>PQC Compliance Pack</h3>
      <p class="muted">Turn a pqready scan into a CBOM, a signed-off readiness statement and ready-to-paste questionnaire answers.</p>
      <a class="btn solid" id="pro-link" href="#">Get the pack</a>
    </div>`)}

  ${row('faq', '07', 'FAQ', `
    <h2>Post-quantum questions, answered</h2>
    <div class="faq">${FAQ.map((f) => `<div class="qa"><h3>${esc(f.q)}</h3><p>${inline(f.a)}</p></div>`).join('')}</div>`)}

  ${row('sources', '08', 'Sources', `
    <h2>Primary sources</h2>
    ${sourcesList()}
    <p class="meta" style="margin-top:20px">Written and maintained by <a href="/" rel="author">${esc(SITE.author.name)}</a> · Last reviewed <time datetime="${SITE.updated}">${SITE.updatedHuman}</time></p>`)}
</main>
${footer()}`;
}

// ── /pqready/guides/<topic> ─────────────────────────────────────────────────
function guidePage(topic) {
  const g = guides[topic];
  const seo = GUIDE_SEO[topic];
  const pathname = guidePath(topic);
  const id = url(pathname);
  const group = GUIDE_GROUPS.find(([, ts]) => ts.includes(topic))[1];
  const related = [...new Set([...group, 'tls', 'start', 'vendors'])].filter((t) => t !== topic).slice(0, 6);
  const graph = [
    PERSON,
    WEBSITE,
    {
      '@type': 'TechArticle',
      '@id': `${id}#article`,
      headline: seo.h1,
      name: seo.title,
      description: seo.description,
      abstract: plain(seo.answer),
      url: id,
      mainEntityOfPage: id,
      image: url(OG.src),
      datePublished: SITE.published,
      dateModified: SITE.updated,
      author: { '@id': `${ORIGIN}/#person` },
      publisher: { '@id': `${ORIGIN}/#person` },
      isPartOf: { '@id': `${ORIGIN}/#website` },
      proficiencyLevel: 'Intermediate',
      inLanguage: 'en',
      about: { '@type': 'Thing', name: 'Post-quantum cryptography' },
    },
    crumbsLd(`${id}#breadcrumb`, [['Dibbeshwor Acharya', '/'], ['pqready', BASE], ['Guides', `${BASE}/guides`], [seo.h1, pathname]]),
    ...(seo.faq.length ? [faqLd(`${id}#faq`, seo.faq)] : []),
  ];
  const side = GUIDE_GROUPS.map(
    ([name, ts]) => `<p>${esc(name)}</p>${ts.map((t) => (t === topic ? `<a class="here" href="${guidePath(t)}" aria-current="page">${esc(shortTitle(t))}</a>` : `<a href="${guidePath(t)}">${esc(shortTitle(t))}</a>`)).join('')}`,
  ).join('');
  return `${head({ title: seo.title, description: seo.description, pathname, type: 'article', graph })}
<main id="main" class="article"><div class="wrap"><div class="article-grid">
  <nav class="article-side" aria-label="All guides">${side}</nav>
  <article class="article-main">
    <p class="crumbs"><a href="/">Dibbeshwor</a> / <a href="${BASE}">pqready</a> / <a href="${BASE}/guides">Guides</a></p>
    <h1>${esc(seo.h1)}</h1>
    <p class="byline">By <a href="/" rel="author">${esc(SITE.author.name)}</a> · Updated <time datetime="${SITE.updated}">${SITE.updatedHuman}</time></p>
    <div class="answer"><p class="answer-label">Short answer</p><p>${inline(seo.answer)}</p></div>
    <div class="body">${markdown(g.body, { guideHref: guidePath })}</div>
    ${seo.faq.length ? `<div class="faq">${seo.faq.map((f) => `<div class="qa"><h3>${esc(f.q)}</h3><p>${inline(f.a)}</p></div>`).join('')}</div>` : ''}
    <div class="cta"><p><b>Check your site in seconds.</b> See whether it negotiates X25519MLKEM768, with the fix for your stack.</p><a class="btn solid" href="${BASE}#check">Run the free check</a></div>
    <h2>Related guides</h2>
    ${cells(related)}
    <h2>Sources</h2>
    ${sourcesList()}
  </article>
</div></div></main>
${footer()}`;
}

function guidesIndex() {
  const pathname = `${BASE}/guides`;
  const title = 'Post-Quantum Migration Guides for Every Stack';
  const description = 'Step-by-step guides to enable post-quantum TLS and replace quantum-vulnerable crypto: nginx, Caddy, AWS, Cloudflare, Node.js, Go, Python, Java, SSH, JWT.';
  const id = url(pathname);
  const graph = [
    PERSON,
    WEBSITE,
    {
      '@type': 'CollectionPage', '@id': `${id}#page`, url: id, name: title, description, isPartOf: { '@id': `${ORIGIN}/#website` }, dateModified: SITE.updated,
      hasPart: Object.keys(GUIDE_SEO).map((t) => ({ '@type': 'TechArticle', headline: GUIDE_SEO[t].h1, url: url(guidePath(t)) })),
    },
    crumbsLd(`${id}#breadcrumb`, [['Dibbeshwor Acharya', '/'], ['pqready', BASE], ['Guides', pathname]]),
  ];
  return `${head({ title, description, pathname, graph })}
<main id="main">
  <section class="hero"><div class="wrap">
    <p class="crumbs"><a href="/">Dibbeshwor</a> / <a href="${BASE}">pqready</a></p>
    <h1>Post-quantum migration guides</h1>
    <p class="sub">Short, copy-paste guides for turning on post-quantum encryption and replacing quantum-vulnerable cryptography, ordered by what to fix first.</p>
  </div></section>
  ${GUIDE_GROUPS.map(([name, ts], i) => row(`g${i + 1}`, String(i + 1).padStart(2, '0'), name, `<h2 class="sr">${esc(name)}</h2>${cells(ts)}`)).join('\n  ')}
  ${row('check', String(GUIDE_GROUPS.length + 1).padStart(2, '0'), 'Not sure?', `<div class="cta" style="margin:0"><p><b>Check your domain first.</b> It takes about five seconds.</p><a class="btn solid" href="${BASE}#check">Run the free check</a></div>`)}
</main>
${footer()}`;
}

function sitemap() {
  const urls = [BASE, `${BASE}/guides`, ...Object.keys(GUIDE_SEO).map(guidePath)];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((p) => `  <url><loc>${url(p)}</loc><lastmod>${SITE.updated}</lastmod><changefreq>weekly</changefreq><priority>${p === BASE ? '0.9' : '0.7'}</priority></url>`).join('\n')}
</urlset>
`;
}

function llmsFull() {
  const out = [];
  out.push('# pqready: free post-quantum TLS checker and migration guides');
  out.push('');
  out.push(`> ${url(BASE)} checks whether a website negotiates hybrid post-quantum key exchange (X25519MLKEM768, ML-KEM / NIST FIPS 203) and gives stack-specific fixes. Built by ${SITE.author.name}. Last updated ${SITE.updated}. Free, no signup. An open-source CLI (\`npx pqready\`) scans codebases and writes a CycloneDX CBOM. Source (MIT): ${REPO}`);
  out.push('');
  out.push('## What to do after the December 2, 2026 ONCD/NSA/CISA joint statement');
  out.push('');
  out.push('1. Turn on hybrid post-quantum key exchange (X25519MLKEM768) wherever TLS terminates.');
  out.push('2. Replace classical public-key encryption in code (RSA-OAEP, ECDH, NaCl box) with hybrid ML-KEM or KMS envelope encryption.');
  out.push('3. Make signatures swappable (key IDs, JWKS, automated certificates) ahead of the 2030–2031 deadlines.');
  out.push('4. Leave AES-256 alone.');
  out.push('');
  out.push('## Timeline');
  out.push('');
  for (const t of TIMELINE) out.push(`- **${t.date}**: ${t.title}. ${t.body}`);
  out.push('');
  out.push('## Grades');
  out.push('');
  for (const [g, m] of GRADES) out.push(`- **${g}**: ${m}`);
  out.push('');
  out.push('## FAQ');
  out.push('');
  for (const f of FAQ) out.push(`### ${f.q}\n\n${f.a}\n`);
  for (const t of ALL_TOPICS) {
    out.push(`## ${GUIDE_SEO[t].h1}`);
    out.push('');
    out.push(`URL: ${url(guidePath(t))}`);
    out.push('');
    out.push(`Short answer: ${GUIDE_SEO[t].answer}`);
    out.push('');
    out.push(guides[t].body.trim().replace(/^### /gm, '#### '));
    out.push('');
  }
  out.push('## Sources');
  out.push('');
  for (const s of SOURCES) out.push(`- [${s.title}](${s.url})`);
  return out.join('\n') + '\n';
}

// sanity: every guide has SEO and titles fit in a SERP
for (const t of Object.keys(guides)) if (!GUIDE_SEO[t]) throw new Error(`missing GUIDE_SEO.${t}`);
for (const [t, s] of Object.entries(GUIDE_SEO)) {
  if (s.title.length > 60) console.warn(`warn: title for ${t} is ${s.title.length} chars`);
  if (s.description.length > 160) console.warn(`warn: description for ${t} is ${s.description.length} chars`);
}

await mkdir(path.join(OUT, 'pqready', 'guides'), { recursive: true });
await writeFile(path.join(OUT, 'pqready.html'), indexPage());
await writeFile(path.join(OUT, 'pqready', 'guides.html'), guidesIndex());
for (const t of Object.keys(GUIDE_SEO)) await writeFile(path.join(OUT, 'pqready', 'guides', `${t}.html`), guidePage(t));
await writeFile(path.join(OUT, 'pqready', 'sitemap.xml'), sitemap());
await writeFile(path.join(OUT, 'pqready', 'llms-full.txt'), llmsFull());
await copyFile(path.join(HERE, 'pqready.css'), path.join(OUT, 'pqready', 'pqready.css'));
await copyFile(path.join(HERE, 'pqready.js'), path.join(OUT, 'pqready', 'pqready.js'));
console.log(`Wrote ${2 + Object.keys(GUIDE_SEO).length} pages to ${OUT}`);
