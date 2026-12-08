import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Com <LazyMotion strict> no App, `motion` sem o `m` derruba a tela em desenvolvimento (e nos testes
// do navegador). O eslint não olha src/components/ui, então a trava fica aqui (08/12/2026).
function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(jsx?|tsx?)$/.test(e.name) && !/\.test\./.test(e.name)) out.push(p);
  }
  return out;
}

describe('imports do framer-motion', () => {
  it('ninguém importa `motion` direto (use `m as motion`)', () => {
    const bad = walk(SRC).filter((f) => {
      const src = fs.readFileSync(f, 'utf8');
      return [...src.matchAll(/import\s*\{([^}]*)\}\s*from\s*['"](framer-motion|motion\/react)['"]/g)]
        .some((m) => m[1].split(',').map((s) => s.trim()).includes('motion'));
    });
    expect(bad.map((f) => path.relative(SRC, f))).toEqual([]);
  });
});
