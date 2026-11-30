import { describe, it, expect } from 'vitest';
import { manualSnippets, palavras } from './manual';

describe('Roadie: trechos do manual', () => {
  it('acha o trecho pela pergunta, sem acento e com plural', () => {
    const r = manualSnippets('como lanço uma despesa com foto do recibo?');
    expect(r.length).toBeGreaterThan(0);
    expect(r[0].secao).toBe('Despesas');
  });

  it('pergunta sem palavra útil não traz nada', () => {
    expect(manualSnippets('oi')).toEqual([]);
    expect(palavras('Como é que eu faço?')).toEqual([]);
  });

  it('limita a quantidade de trechos', () => {
    expect(manualSnippets('agenda evento cliente despesa meta perfil', { limit: 2 })).toHaveLength(2);
  });
});
