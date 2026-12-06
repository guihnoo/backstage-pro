import { describe, it, expect } from 'vitest';
import { buildMonthSummary } from './homeSummary';

describe('buildMonthSummary', () => {
  const stats = { faturamento_pago: 7400, a_receber: 2100, eventos_count: 9, diarias_count: 10 };

  it('monta o resumo do mês', () => {
    const s = buildMonthSummary(stats, { monthly_goal_revenue: 8800, monthly_goal_events: 12 }, new Date(2026, 9, 16));
    expect(s.mes).toBe('Outubro');
    expect(s).toMatchObject({ eventos: 9, recebido: 7400, aReceber: 2100 });
    expect(s.meta).toEqual({ atingida: false, faltaReceita: 1400, faltaDiarias: 2 });
  });

  it('meta de faturamento atingida', () => {
    const s = buildMonthSummary(stats, { monthly_goal_revenue: 7000 }, new Date(2026, 9, 1));
    expect(s.meta).toEqual({ atingida: true });
  });

  it('sem meta definida não mostra meta', () => {
    expect(buildMonthSummary(stats, {}, new Date()).meta).toBeNull();
  });

  it('valores vazios viram zero', () => {
    const s = buildMonthSummary({}, null, new Date(2026, 0, 5));
    expect(s).toMatchObject({ mes: 'Janeiro', eventos: 0, recebido: 0, aReceber: 0 });
  });
});
