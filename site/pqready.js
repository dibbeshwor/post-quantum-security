// pqready pages: the checker on /pqready (talks to /pqready/api/check, worker/index.ts on
// the site) and copy buttons on every code block.
const CHECKOUT_URL = ''; // set to a Gumroad / Lemon Squeezy / Stripe link to show the upsell

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

// One polite status region per page (rendered empty in the footer); clearing it first
// makes repeated messages announce again.
let statusTimer;
function announce(msg) {
  const el = $('pq-status');
  if (!el) return;
  el.textContent = '';
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => (el.textContent = msg), 60);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = Object.assign(document.createElement('textarea'), { value: text, readOnly: true });
    ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
    document.body.append(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

const ICONS =
  '<svg class="i-copy" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5 15V6.5A2.5 2.5 0 0 1 7.5 4H15"/></svg>' +
  '<svg class="i-done" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

function enhanceCode(root = document) {
  for (const pre of root.querySelectorAll('pre')) {
    if (pre.parentElement.classList.contains('code')) continue;
    const wrap = document.createElement('div');
    wrap.className = 'code';
    pre.replaceWith(wrap);
    wrap.append(pre);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'copy';
    btn.setAttribute('aria-label', 'Copy code');
    btn.innerHTML = ICONS;
    btn.addEventListener('click', async () => {
      const ok = await copyText(pre.innerText.replace(/\n$/, ''));
      announce(ok ? 'Copied to clipboard' : 'Couldn’t copy. Select the code and copy it manually.');
      if (!ok) return;
      btn.dataset.copied = '';
      btn.setAttribute('aria-label', 'Copied');
      clearTimeout(btn.resetTimer);
      btn.resetTimer = setTimeout(() => {
        delete btn.dataset.copied;
        btn.setAttribute('aria-label', 'Copy code');
      }, 1800);
    });
    wrap.append(btn);
  }
}

// ── checker ────────────────────────────────────────────────────────────────
const FIX = {
  A: ['You’re covered on this endpoint.', 'Browsers that support it get hybrid post-quantum key exchange. Next, check the parts this test can’t see: your origin behind the CDN, internal services, SSH and app-level encryption. Run <code>npx pqready scan .</code> on your code.'],
  B: ['Prefer the hybrid group.', 'Your server supports X25519MLKEM768 but picks a classical group first. Put <code>X25519MLKEM768</code> first in your TLS group list. See the <a href="/pqready/guides/tls">TLS guide</a>.'],
  C: ['Turn on hybrid post-quantum key exchange.', 'Upgrade whatever terminates TLS: <a href="/pqready/guides/nginx">nginx</a> on OpenSSL 3.5+, <a href="/pqready/guides/caddy">Caddy</a> 2.10+, <a href="/pqready/guides/go">Go</a> 1.24+, <a href="/pqready/guides/node">Node.js</a> 24+, an <a href="/pqready/guides/aws">AWS load balancer</a> with a PQ policy, or put <a href="/pqready/guides/cloudflare">Cloudflare</a> in front. Then check again.'],
  D: ['Enable TLS 1.3 first.', 'Post-quantum key exchange only exists in TLS 1.3. Enable it, then follow the <a href="/pqready/guides/tls">TLS guide</a>.'],
  F: ['We couldn’t complete a handshake.', 'Make sure the domain is public and serves HTTPS on port 443, then check again.'],
};

const resultUrl = (host) => `${location.origin}/pqready?host=${encodeURIComponent(host)}`;

// Braille spinner, like most CLIs. Static under reduced motion; the text says what is happening either way.
const FRAMES = '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏';
let spinTimer;
function spin(el) {
  clearInterval(spinTimer);
  if (!el || reducedMotion.matches) return;
  let i = 0;
  spinTimer = setInterval(() => (el.isConnected ? (el.textContent = FRAMES[(i = (i + 1) % FRAMES.length)]) : clearInterval(spinTimer)), 80);
}

const loading = (host) =>
  `<p><span class="spin" aria-hidden="true">${reducedMotion.matches ? '…' : FRAMES[0]}</span> checking <span class="res-host" style="font-size:inherit">${esc(host)}</span></p>
   <p class="dim">resolving, then sending a TLS 1.3 ClientHello. Usually 2–5 seconds.</p>`;

function render(d) {
  const yn = (ok, text) => `<dd class="${ok ? 'yes' : 'no'}">${text}</dd>`;
  return `<div class="res-head"><div><p class="res-host">${esc(d.host)}</p><p class="res-sum">${esc(d.summary || d.error)}</p></div>
      <span class="grade g-${esc(d.grade)}" role="img" aria-label="Grade ${esc(d.grade)}">${esc(d.grade)}</span></div>
    <dl class="kv">
      ${d.negotiated ? `<dt>negotiated</dt><dd>${esc(d.negotiated.protocol)}${d.negotiated.group ? ' · ' + esc(d.negotiated.group) : ''}</dd>` : ''}
      <dt>post-quantum</dt>${yn(d.pqKex?.supported, d.pqKex?.supported ? 'yes · ' + esc(d.pqKex.group) : 'no')}
      <dt>tls 1.3</dt>${yn(d.tls13, d.tls13 ? 'yes' : 'no')}
      ${d.via ? `<dt>served by</dt><dd>${esc(d.via)}${d.inferred ? ' (inferred)' : ''}</dd>` : ''}
      ${d.error && d.grade === 'F' ? `<dt>error</dt><dd>${esc(d.error)}</dd>` : ''}
    </dl>
    ${d.inferred ? `<p class="res-note">${esc(d.via)} negotiates X25519MLKEM768 with supporting browsers on every plan, so this grade comes from the provider. The hop from ${esc(d.via)} to your origin is separate: see the <a href="/pqready/guides/cloudflare">Cloudflare guide</a>.</p>` : ''}`;
}

function verdict(d) {
  const [h, p] = FIX[d.grade] || ['', ''];
  const badge = `${location.origin}/pqready/badge/${encodeURIComponent(d.host)}.svg`;
  return `<h2>${h}</h2><p>${p}</p>
    <div class="actions">
      <button type="button" class="btn" data-copy-link="${esc(resultUrl(d.host))}">Copy link to this result</button>
      ${d.grade === 'A' ? `<p class="hint muted">Add this badge to your README or security page:</p><pre><code>${esc(`[![post-quantum ready](${badge})](${resultUrl(d.host)})`)}</code></pre>` : ''}
    </div>`;
}

const errorOut = (host, msg) => `<p class="err-line">✕ couldn’t check ${esc(host)}</p><p class="dim">${esc(msg)}</p>`;

function reveal(el) {
  const r = el.getBoundingClientRect();
  if (r.top < 0 || r.bottom > innerHeight) el.scrollIntoView({ block: 'nearest', behavior: reducedMotion.matches ? 'auto' : 'smooth' });
}

let inflight = null;
async function run(host) {
  const go = $('go');
  const out = $('out');
  const ver = $('verdict');
  inflight?.abort();
  const ctl = new AbortController();
  inflight = ctl;
  // Keep the button focusable while busy, so keyboard focus never drops to <body>.
  go.setAttribute('aria-disabled', 'true');
  go.textContent = 'Checking';
  ver.hidden = true;
  out.innerHTML = loading(host);
  spin(out.querySelector('.spin'));
  announce(`Checking ${host}`);
  try {
    let r, d;
    try {
      r = await fetch('/pqready/api/check?host=' + encodeURIComponent(host), { signal: ctl.signal });
    } catch (e) {
      if (e.name === 'AbortError') throw e;
      throw new Error('Couldn’t reach the checker. Check your connection and try again.');
    }
    try {
      d = await r.json();
    } catch {
      throw new Error('The checker sent back an unexpected reply. Try again in a few seconds.');
    }
    if (!r.ok) throw new Error(d.error || 'The check didn’t finish. Try again in a few seconds.');
    out.innerHTML = render(d);
    ver.innerHTML = verdict(d);
    ver.hidden = false;
    enhanceCode(ver);
    history.replaceState(null, '', '?host=' + encodeURIComponent(d.host));
    announce(`${d.host}: grade ${d.grade}. ${d.summary || d.error || ''}`);
    reveal(ver);
  } catch (e) {
    if (e.name === 'AbortError') return;
    out.innerHTML = errorOut(host, e.message);
    announce(`Couldn’t check ${host}. ${e.message}`);
  } finally {
    if (inflight === ctl) {
      inflight = null;
      clearInterval(spinTimer);
      go.removeAttribute('aria-disabled');
      go.textContent = 'Check';
    }
  }
}

const form = $('checker');
if (form) {
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = $('host').value.trim();
    if (!v) {
      $('host').focus();
      return;
    }
    if (inflight) return;
    run(v);
  });
  document.querySelectorAll('[data-example]').forEach((b) =>
    b.addEventListener('click', () => {
      $('host').value = b.dataset.example;
      run(b.dataset.example);
    }),
  );
  $('verdict').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-copy-link]');
    if (!btn) return;
    const ok = await copyText(btn.dataset.copyLink);
    announce(ok ? 'Link copied' : 'Couldn’t copy. Copy the address from the address bar instead.');
    if (!ok) return;
    btn.textContent = 'Link copied';
    clearTimeout(btn.resetTimer);
    btn.resetTimer = setTimeout(() => (btn.textContent = 'Copy link to this result'), 2000);
  });
  const q = new URLSearchParams(location.search).get('host');
  if (q) {
    $('host').value = q;
    run(q);
  }
  if (CHECKOUT_URL && $('pro')) {
    $('pro').hidden = false;
    $('pro-link').href = CHECKOUT_URL;
  }
}

enhanceCode();
