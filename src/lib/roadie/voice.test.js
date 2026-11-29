import { describe, it, expect } from 'vitest';
import { textoParaFala } from './voice';

describe('Roadie: texto para falar', () => {
  it('lê o texto do botão, não o endereço', () => {
    expect(textoParaFala('Falta receber da Fox.\n\n[Dar baixa: Fox](/acao/baixa?event=abc)'))
      .toBe('Falta receber da Fox. Dar baixa: Fox');
  });
  it('tira negrito, títulos e emoji', () => {
    expect(textoParaFala('## **Hoje** 🎛️ show às 18h')).toBe('Hoje show às 18h');
  });
});
