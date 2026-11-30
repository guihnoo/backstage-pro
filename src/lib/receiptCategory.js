/** Leitura do recibo: quando perguntar a categoria ao usuário. */

/**
 * IA insegura da categoria → pergunta ao usuário. Padrão: transporte (o gasto mais comum
 * de quem trabalha em evento), seguido das sugestões da IA.
 */
export function categoryQuestionFrom(extracted) {
  if (!extracted) return null;
  const valid = ['transporte', 'alimentacao', 'equipamento', 'hospedagem', 'combustivel', 'manutencao', 'outros'];
  const sure = extracted.category_confidence === 'alta' && valid.includes(extracted.category) && extracted.category !== 'outros';
  if (sure) return null;
  // Recibo lido por versão antiga da função (sem confiança): só pergunta se veio "outros".
  if (!extracted.category_confidence && extracted.category && extracted.category !== 'outros') return null;
  const sugestoes = [extracted.category, ...(extracted.category_options || [])].filter((c) => valid.includes(c) && c !== 'outros');
  const options = [...new Set(['transporte', ...sugestoes, 'alimentacao', 'combustivel', 'outros'])].slice(0, 5);
  return { options, preselect: 'transporte' };
}
