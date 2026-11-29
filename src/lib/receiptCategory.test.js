import { describe, it, expect } from 'vitest';
import { categoryQuestionFrom } from './receiptCategory';

describe('IA pergunta a categoria quando não tem certeza', () => {
  it('certeza alta: não pergunta', () => {
    expect(categoryQuestionFrom({ category: 'alimentacao', category_confidence: 'alta' })).toBeNull();
  });
  it('insegura: pergunta com transporte primeiro e as sugestões da IA', () => {
    const q = categoryQuestionFrom({ category: 'equipamento', category_confidence: 'baixa', category_options: ['equipamento', 'manutencao'] });
    expect(q.preselect).toBe('transporte');
    expect(q.options.slice(0, 3)).toEqual(['transporte', 'equipamento', 'manutencao']);
  });
  it('"outros" sempre pergunta, mesmo com versão antiga da leitura', () => {
    expect(categoryQuestionFrom({ category: 'outros' })).not.toBeNull();
    expect(categoryQuestionFrom({ category: 'combustivel' })).toBeNull();
  });
  it('no máximo 5 opções, sem repetir', () => {
    const q = categoryQuestionFrom({ category: 'outros', category_confidence: 'baixa', category_options: ['transporte', 'alimentacao', 'hospedagem'] });
    expect(new Set(q.options).size).toBe(q.options.length);
    expect(q.options.length).toBeLessThanOrEqual(5);
  });
});
