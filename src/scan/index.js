import { readdir, stat, open } from 'node:fs/promises';
import path from 'node:path';
import { rules as defaultRules, severityRank, SEVERITY_ORDER } from './rules.js';

const SKIP_DIRS = new Set([
  'node_modules', '.git', '.hg', '.svn', 'vendor', 'dist', 'build', 'out', '.next', '.nuxt',
  '.svelte-kit', 'coverage', 'target', '__pycache__', '.venv', 'venv', 'env', '.tox', '.terraform',
  'Pods', 'bower_components', '.gradle', '.idea', '.cache', '.turbo', '.vercel', '.output',
]);

const SKIP_FILES = /(^|\/)(package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|go\.sum|Cargo\.lock|poetry\.lock|Pipfile\.lock|composer\.lock|Gemfile\.lock)$|\.min\.(js|css)$|\.map$|\.(md|mdx|txt|rst|adoc|html?|svg|png|jpe?g|gif|webp|ico|pdf|zip|gz|tgz|woff2?|ttf|eot|mp4|mov|lock)$/i;

const TEST_PATH = /(^|\/)(test|tests|__tests__|spec|specs|fixtures?|testdata|e2e|examples?)\/|[._-](test|spec)\.[a-z]+$/i;

const MAX_BYTES = 1024 * 1024;
const IGNORE_MARK = /pqready-ignore/;

async function* walk(dir, root, exclude) {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    const abs = path.join(dir, e.name);
    const rel = path.relative(root, abs).split(path.sep).join('/');
    if (exclude.some((x) => x.test(rel))) continue;
    if (e.isDirectory()) {
      if (SKIP_DIRS.has(e.name)) continue;
      yield* walk(abs, root, exclude);
    } else if (e.isFile()) {
      yield { abs, rel };
    }
  }
}

async function readText(abs) {
  const st = await stat(abs);
  if (st.size > MAX_BYTES || st.size === 0) return null;
  const fh = await open(abs, 'r');
  try {
    const buf = await fh.readFile();
    if (buf.subarray(0, 8000).includes(0)) return null; // binary
    return buf.toString('utf8');
  } finally {
    await fh.close();
  }
}

function globToRegExp(glob) {
  const re = glob
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*\/?/g, '\u0000')
    .replace(/\*/g, '[^/]*')
    .replace(/\?/g, '[^/]')
    .replace(/\u0000/g, '.*');
  return new RegExp(`(^|/)${re}($|/)`);
}

function downgrade(sev) {
  const i = severityRank(sev);
  return SEVERITY_ORDER[Math.min(i + 1, SEVERITY_ORDER.length - 1)];
}

/** Scan a single file's text. Exported for tests. */
export function scanText(rel, text, rules = defaultRules) {
  const applicable = rules.filter((r) => r.files.test(rel));
  if (!applicable.length) return [];
  const isTest = TEST_PATH.test(rel);
  const findings = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.length > 2000) continue; // minified / generated
    if (IGNORE_MARK.test(line) || (i > 0 && /pqready-ignore-next-line/.test(lines[i - 1]))) continue;
    for (const r of applicable) {
      const m = r.pattern.exec(line);
      if (!m) continue;
      if (r.unless && r.unless.test(line)) continue;
      findings.push({
        ruleId: r.id,
        title: r.title,
        category: r.category,
        severity: isTest && r.category !== 'secret' ? downgrade(r.severity) : r.severity,
        hndl: r.hndl,
        file: rel,
        line: i + 1,
        column: m.index + 1,
        match: m[0].slice(0, 120),
        snippet: line.trim().slice(0, 200),
        inTest: isTest,
        why: r.why,
        fix: r.fix,
        guide: r.guide,
      });
    }
  }
  return findings;
}

/**
 * Scan a directory tree.
 * @param {string} root
 * @param {{exclude?: string[]}} [opts]
 */
export async function scanDirectory(root, opts = {}) {
  const absRoot = path.resolve(root);
  const exclude = (opts.exclude || []).map(globToRegExp);
  const findings = [];
  let filesScanned = 0;
  for await (const { abs, rel } of walk(absRoot, absRoot, exclude)) {
    if (SKIP_FILES.test(rel)) continue;
    if (!defaultRules.some((r) => r.files.test(rel))) continue;
    let text;
    try {
      text = await readText(abs);
    } catch {
      continue;
    }
    if (text == null) continue;
    filesScanned++;
    findings.push(...scanText(rel, text));
  }
  findings.sort(
    (a, b) =>
      severityRank(a.severity) - severityRank(b.severity) ||
      Number(b.hndl) - Number(a.hndl) ||
      a.file.localeCompare(b.file) ||
      a.line - b.line,
  );
  return { root: absRoot, filesScanned, findings, scannedAt: new Date().toISOString() };
}

export function summarize(findings) {
  const bySeverity = Object.fromEntries(SEVERITY_ORDER.map((s) => [s, 0]));
  const byCategory = {};
  let hndl = 0;
  for (const f of findings) {
    if (f.category === 'pq') continue;
    bySeverity[f.severity]++;
    byCategory[f.category] = (byCategory[f.category] || 0) + 1;
    if (f.hndl) hndl++;
  }
  const pqInUse = findings.filter((f) => f.category === 'pq').length;
  return { bySeverity, byCategory, hndl, pqInUse, total: findings.length - pqInUse };
}
