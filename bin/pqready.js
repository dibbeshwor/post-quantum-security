#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { writeFile } from 'node:fs/promises';
import { scanDirectory } from '../src/scan/index.js';
import { severityRank, SEVERITY_ORDER } from '../src/scan/rules.js';
import { probeTls } from '../src/probe/tls.js';
import { probeSsh } from '../src/probe/ssh.js';
import { renderScan, renderEndpoint } from '../src/report/text.js';
import { renderMarkdown } from '../src/report/markdown.js';
import { renderCbom } from '../src/report/cbom.js';
import { guides, guideOrder } from '../src/guides.js';

const VERSION = '0.1.0';
const HELP = `pqready ${VERSION}: post-quantum migration helper for small teams

Usage:
  pqready scan [dir]            Find quantum-vulnerable crypto in a codebase
  pqready tls <host>...         Check endpoints for post-quantum TLS (X25519MLKEM768)
  pqready ssh <host>...         Check SSH servers for post-quantum key exchange
  pqready guide [topic]         Step-by-step migration playbook (try: start)
  pqready serve [--port 8080]   Run the "Is my site post-quantum?" web checker

Options:
  --format <text|md|json|cbom>  Output format (default: text). cbom = CycloneDX 1.6
  --out <file>                  Write the report to a file
  --tls <host>                  (scan) also check this TLS endpoint; repeatable
  --ssh <host>                  (scan) also check this SSH endpoint; repeatable
  --exclude <glob>              (scan) skip paths; repeatable
  --fail-on <severity>          Exit 1 if any finding is at least this severe
                                (critical|high|medium|low), for CI
  --verbose                     Show every location
  --timeout <ms>                Network timeout per handshake (default 8000)

Examples:
  npx pqready tls yourapp.com api.yourapp.com
  npx pqready scan . --tls yourapp.com --format md --out PQ-PLAN.md
  npx pqready scan . --format cbom --out cbom.json
  npx pqready scan . --fail-on high       # in CI
`;

async function main(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      format: { type: 'string', default: 'text' },
      out: { type: 'string' },
      tls: { type: 'string', multiple: true, default: [] },
      ssh: { type: 'string', multiple: true, default: [] },
      exclude: { type: 'string', multiple: true, default: [] },
      'fail-on': { type: 'string' },
      verbose: { type: 'boolean', default: false },
      timeout: { type: 'string' },
      port: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean', short: 'v' },
    },
  });
  const [cmd, ...args] = positionals;
  if (values.version) return console.log(VERSION);
  if (values.help || !cmd || cmd === 'help') return console.log(HELP);
  const timeout = values.timeout ? Number(values.timeout) : undefined;
  if (!['text', 'md', 'markdown', 'json', 'cbom'].includes(values.format)) throw new Error(`Unknown --format ${values.format}`);
  if (values['fail-on'] && !SEVERITY_ORDER.includes(values['fail-on'])) throw new Error(`Unknown --fail-on ${values['fail-on']}`);

  if (cmd === 'guide') {
    const topic = args[0];
    if (!topic) {
      console.log('Topics:\n' + guideOrder.map((t) => `  ${t.padEnd(14)} ${guides[t].title}`).join('\n'));
      console.log('\nRun: pqready guide <topic>');
      return;
    }
    const g = guides[topic];
    if (!g) throw new Error(`No guide "${topic}". Topics: ${guideOrder.join(', ')}`);
    console.log(`# ${g.title}\n${g.body}`);
    return;
  }

  if (cmd === 'serve') {
    const { serve } = await import('../src/server.js');
    serve(values.port ? Number(values.port) : undefined);
    return 'keepalive';
  }

  let scan = null;
  const tlsTargets = cmd === 'tls' ? args : cmd === 'scan' ? values.tls : [];
  const sshTargets = cmd === 'ssh' ? args : cmd === 'scan' ? values.ssh : [];
  if (cmd === 'scan') {
    scan = await scanDirectory(args[0] || '.', { exclude: values.exclude });
  } else if (!['tls', 'ssh'].includes(cmd)) {
    throw new Error(`Unknown command "${cmd}". Run pqready --help`);
  }
  if ((cmd === 'tls' || cmd === 'ssh') && !args.length) throw new Error(`Usage: pqready ${cmd} <host>[:port] ...`);

  const endpoints = await Promise.all([
    ...tlsTargets.map((t) => probeTls(t, { timeout }).catch((e) => ({ type: 'tls', host: t, port: 443, grade: 'F', error: e.message, findings: [] }))),
    ...sshTargets.map((t) => probeSsh(t, { timeout }).catch((e) => ({ type: 'ssh', host: t, port: 22, grade: 'F', error: e.message, findings: [] }))),
  ]);

  let output;
  switch (values.format) {
    case 'json':
      output = JSON.stringify({ tool: 'pqready', version: VERSION, scan, endpoints }, null, 2);
      break;
    case 'md':
    case 'markdown':
      output = renderMarkdown({ scan, endpoints });
      break;
    case 'cbom':
      output = renderCbom({ scan, endpoints });
      break;
    default: {
      const parts = endpoints.map(renderEndpoint);
      if (scan) parts.push(renderScan(scan, { verbose: values.verbose }));
      output = parts.join('\n\n');
    }
  }
  if (values.out) {
    await writeFile(values.out, output + '\n');
    console.error(`Wrote ${values.out}`);
  } else {
    console.log(output);
  }

  if (values['fail-on']) {
    const limit = severityRank(values['fail-on']);
    const all = [...(scan?.findings || []), ...endpoints.flatMap((e) => e.findings || [])];
    const failing = all.filter((f) => f.category !== 'pq' && severityRank(f.severity) <= limit);
    if (failing.length || endpoints.some((e) => e.grade === 'F')) {
      console.error(`pqready: ${failing.length} finding(s) at or above "${values['fail-on']}"`);
      process.exitCode = 1;
    }
  }
}

main(process.argv.slice(2)).catch((e) => {
  console.error(`pqready: ${e.message}`);
  process.exitCode = 2;
});
