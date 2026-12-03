// Compiles src/guides.js into docs/PLAYBOOK.md.
import { writeFile } from 'node:fs/promises';
import { guides, guideOrder } from '../src/guides.js';

const toc = guideOrder.map((t) => `- [${guides[t].title}](#${t})`).join('\n');
const body = guideOrder.map((t) => `<a id="${t}"></a>\n\n## ${guides[t].title}\n${guides[t].body}`).join('\n');
await writeFile(new URL('../docs/PLAYBOOK.md', import.meta.url), `# Post-quantum migration playbook\n\nGenerated from \`src/guides.js\`. Also available as \`pqready guide <topic>\`.\n\n${toc}\n\n${body}`);
console.log('Wrote docs/PLAYBOOK.md');
