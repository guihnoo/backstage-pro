import { describe, it, expect } from 'vitest';
import { pdfText, shortVenue } from './pdfText';

describe('texto do PDF', () => {
  it('troca setas e tira emoji (a fonte do PDF não tem)', () => {
    expect(pdfText('Uber rodoviária → museu 🚕')).toBe('Uber rodoviária para museu');
  });
  it('nome curto do local nas linhas', () => {
    expect(shortVenue('Museu Oscar Niemeyer - R. Mal. Hermes, 999 - Centro Cívico, Curitiba - PR')).toBe('Museu Oscar Niemeyer');
    expect(shortVenue('Allianz Parque, Av. Francisco Matarazzo')).toBe('Allianz Parque');
    expect(shortVenue('')).toBe('-');
    expect(shortVenue('Centro de Convenções e Exposições Muito Grande Mesmo')).toHaveLength(28);
  });
});
