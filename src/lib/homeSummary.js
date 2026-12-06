const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto',
  'setembro', 'outubro', 'novembro', 'dezembro'];

/**
 * Resumo do mês em uma linha para o topo do Início.
 * Ex.: "Outubro: 9 eventos · R$ 7.400 recebidos · R$ 2.100 a receber · faltam 2 diárias para a meta"
 */
export function buildMonthSummary(stats = {}, profile = {}, today = new Date()) {
  const recebido = Number(stats.faturamento_pago) || 0;
  const aReceber = Number(stats.a_receber) || 0;
  const eventos = Number(stats.eventos_count) || 0;
  const diarias = Number(stats.diarias_count) || 0;
  const metaReceita = Number(profile?.monthly_goal_revenue) || 0;
  const metaDiarias = Number(profile?.monthly_goal_events) || 0;

  let meta = null;
  if (metaReceita > 0 || metaDiarias > 0) {
    const faltaReceita = Math.max(0, metaReceita - recebido);
    const faltaDiarias = Math.max(0, metaDiarias - diarias);
    if ((metaReceita > 0 && faltaReceita === 0) || (metaReceita === 0 && metaDiarias > 0 && faltaDiarias === 0)) {
      meta = { atingida: true };
    } else {
      meta = {
        atingida: false,
        faltaReceita: metaReceita > 0 ? faltaReceita : null,
        faltaDiarias: metaDiarias > 0 ? faltaDiarias : null,
      };
    }
  }

  const mes = MESES[today.getMonth()];
  return {
    mes: mes.charAt(0).toUpperCase() + mes.slice(1),
    eventos,
    diarias,
    recebido,
    aReceber,
    meta,
  };
}
