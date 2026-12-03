import { summarize } from '../scan/index.js';

const useColor = process.stdout.isTTY && !process.env.NO_COLOR;
const c = (code) => (s) => (useColor ? `\x1b[${code}m${s}\x1b[0m` : String(s));
const bold = c('1'), dim = c('2'), red = c('31'), yellow = c('33'), green = c('32'), cyan = c('36'), magenta = c('35');

const SEV = {
  critical: (s) => bold(red(s)),
  high: red,
  medium: yellow,
  low: cyan,
  info: dim,
};
const GRADE = { A: green, B: yellow, C: yellow, D: red, F: red, '?': dim };

export function renderEndpoint(r) {
  const out = [];
  const label = `${r.type.toUpperCase()} ${r.host}:${r.port}`;
  out.push(`${bold(GRADE[r.grade]?.(`[${r.grade}]`) ?? `[${r.grade}]`)} ${bold(label)}  ${r.summary || r.error || ''}`);
  if (r.type === 'tls' && r.reachable) {
    if (r.negotiated) out.push(dim(`    negotiated: ${r.negotiated.protocol}, group ${r.negotiated.group}, ${r.negotiated.cipher}`));
    if (r.cert) out.push(dim(`    certificate: ${r.cert.keyType}${r.cert.keyDetail ? ` ${r.cert.keyDetail}` : ''}, issuer ${r.cert.issuer}${r.certTrusted === false ? `, NOT TRUSTED (${r.certError})` : ''}`));
  }
  if (r.type === 'ssh' && r.reachable) {
    out.push(dim(`    server: ${r.banner}`));
    out.push(dim(`    kex offered: ${r.kex.filter((k) => !k.startsWith('ext-info') && !k.startsWith('kex-strict')).join(', ')}`));
  }
  if (r.error) out.push(dim(`    ${r.reachable ? 'note' : 'error'}: ${r.error}`));
  for (const f of r.findings || []) {
    if (f.severity === 'info') continue;
    out.push(`    ${SEV[f.severity](f.severity.toUpperCase())} ${f.title}`);
    out.push(`      ${dim('fix:')} ${f.fix}`);
  }
  return out.join('\n');
}

export function renderScan(scan, { verbose = false } = {}) {
  const out = [];
  const s = summarize(scan.findings);
  out.push(bold(`Scanned ${scan.filesScanned} files in ${scan.root}`));
  if (!s.total) {
    out.push(green('No quantum-vulnerable cryptography patterns found.') + (s.pqInUse ? green(` ${s.pqInUse} post-quantum usages detected.`) : ''));
    out.push(dim('Code scanning only sees what is written down. Also run `pqready tls <your-domain>` to check what your infrastructure actually negotiates.'));
    return out.join('\n');
  }

  const groups = [
    ['Fix today: leaked secrets', (f) => f.category === 'secret'],
    ['Fix next: harvest-now-decrypt-later exposure', (f) => f.hndl && f.category !== 'pq'],
    ['Plan: signatures & authentication', (f) => !f.hndl && f.category === 'signature'],
    ['Hygiene', (f) => !f.hndl && ['symmetric', 'hash'].includes(f.category)],
  ];
  for (const [title, pred] of groups) {
    const items = scan.findings.filter(pred).filter((f) => verbose || f.severity !== 'info');
    if (!items.length) continue;
    out.push('');
    out.push(bold(magenta(`▸ ${title} (${items.length})`)));
    // group by rule to keep output short
    const byRule = new Map();
    for (const f of items) {
      if (!byRule.has(f.ruleId)) byRule.set(f.ruleId, []);
      byRule.get(f.ruleId).push(f);
    }
    for (const fs of byRule.values()) {
      const f = fs[0];
      out.push(`  ${SEV[f.severity](f.severity.toUpperCase().padEnd(8))} ${bold(f.title)} ${dim(`(${fs.length})`)}`);
      const shown = verbose ? fs : fs.slice(0, 5);
      for (const x of shown) out.push(`           ${dim(`${x.file}:${x.line}`)}  ${x.snippet.slice(0, 90)}${x.inTest ? dim(' [test]') : ''}`);
      if (fs.length > shown.length) out.push(dim(`           … ${fs.length - shown.length} more (use --verbose)`));
      out.push(`           ${dim('why:')} ${f.why}`);
      out.push(`           ${dim('fix:')} ${f.fix}  ${dim(`→ pqready guide ${f.guide}`)}`);
    }
  }
  const pq = scan.findings.filter((f) => f.category === 'pq');
  if (pq.length) {
    out.push('');
    out.push(green(`✓ Post-quantum algorithms already referenced in ${new Set(pq.map((f) => f.file)).size} file(s).`));
  }
  out.push('');
  const sev = Object.entries(s.bySeverity).filter(([, n]) => n).map(([k, n]) => SEV[k](`${n} ${k}`)).join(', ');
  out.push(`${bold('Summary:')} ${s.total} findings (${sev}); ${s.hndl} with harvest-now-decrypt-later exposure.`);
  out.push(dim('Next: `pqready scan . --format md --out PQ-PLAN.md` for a checklist, `pqready guide start` for the playbook.'));
  return out.join('\n');
}
