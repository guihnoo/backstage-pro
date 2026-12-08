// Orçamento de peso do app (conselho: desempenho e acessibilidade, 30/11/2026).
// Roda depois do `npm run build`: soma o JS que o navegador baixa para ABRIR o app
// (index.html → scripts + modulepreload + imports estáticos) e o CSS inicial, com gzip.
// Falha (exit 1) se passar do orçamento. Sem dependências: só Node.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const DIST = process.argv[2] || 'dist';
const BUDGET = {
  jsInicialKB: Number(process.env.BP_BUDGET_JS_KB || 200), // 08/12: 188 KB gz com LazyMotion (antes 222, motion inteiro na abertura).
  cssInicialKB: Number(process.env.BP_BUDGET_CSS_KB || 30),
};

const html = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
const refs = [...html.matchAll(/(?:src|href)="\/?(assets\/[^"]+\.(?:js|css))"/g)].map((m) => m[1]);
const gz = (f) => zlib.gzipSync(fs.readFileSync(path.join(DIST, f)), { level: 9 }).length;

function staticImports(file) {
  const src = fs.readFileSync(path.join(DIST, file), 'utf8');
  const out = new Set();
  for (const m of src.matchAll(/(?:^|[;}\n])\s*import\s*(?:[\w*{}\s,$]+from\s*)?["']\.\/([^"']+\.js)["']/g)) out.add(`assets/${m[1]}`);
  for (const m of src.matchAll(/\bfrom\s*["']\.\/([^"']+\.js)["']/g)) out.add(`assets/${m[1]}`);
  return [...out];
}

const seen = new Set();
const queue = refs.filter((f) => f.endsWith('.js'));
while (queue.length) {
  const f = queue.shift();
  if (seen.has(f) || !fs.existsSync(path.join(DIST, f))) continue;
  seen.add(f);
  for (const d of staticImports(f)) if (!seen.has(d)) queue.push(d);
}

const jsKB = [...seen].reduce((s, f) => s + gz(f), 0) / 1024;
const cssKB = refs.filter((f) => f.endsWith('.css')).reduce((s, f) => s + gz(f), 0) / 1024;
const rows = [...seen].map((f) => [f, gz(f) / 1024]).sort((a, b) => b[1] - a[1]);

console.log('JS para abrir o app (gzip):');
for (const [f, kb] of rows) console.log(`  ${f.padEnd(52)} ${kb.toFixed(1).padStart(7)} KB`);
console.log(`TOTAL JS inicial: ${jsKB.toFixed(1)} KB (orçamento ${BUDGET.jsInicialKB} KB)`);
console.log(`CSS inicial:      ${cssKB.toFixed(1)} KB (orçamento ${BUDGET.cssInicialKB} KB)`);

const fails = [];
if (jsKB > BUDGET.jsInicialKB) fails.push(`JS inicial ${jsKB.toFixed(1)} KB > ${BUDGET.jsInicialKB} KB`);
if (cssKB > BUDGET.cssInicialKB) fails.push(`CSS inicial ${cssKB.toFixed(1)} KB > ${BUDGET.cssInicialKB} KB`);
if (fails.length) {
  console.error(`\nOrçamento estourado: ${fails.join('; ')}.\nO app ficou mais pesado para abrir no celular. Carregue o que for novo só quando precisar (lazy).`);
  process.exit(1);
}
console.log('\nDentro do orçamento.');
