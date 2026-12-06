// `test` dos E2E com a trava do banco: toda gravação (POST/PATCH) que o app manda ao
// Supabase é conferida contra as colunas reais (helpers/dbSchema.js). Se o banco de
// verdade recusaria, o teste falha — mesmo que o banco falso tenha respondido 200.
import { test as base, expect } from '@playwright/test';
import { checkRestWrite } from './dbSchema.js';

export const test = base.extend({
  page: async ({ page }, runTest, testInfo) => {
    const problems = new Set();
    page.on('request', (request) => {
      if (!request.url().includes('/rest/v1/')) return;
      for (const p of checkRestWrite(request)) problems.add(p);
    });
    page.dbWrites = () => [...problems];

    // Rede de segurança: nenhum teste fala com o Supabase de verdade (05/12/2026 — os testes do CI
    // apareciam como milhares de 401 nos logs de produção). Registrada primeiro, fica por baixo de
    // todas as simulações; o que nenhuma simulação atende recebe a mesma resposta que o servidor real
    // dá a uma chave falsa. Simulações devem usar route.fallback() (cai aqui), não route.continue() (iria à internet).
    const leaked = [];
    page.realSupabaseCalls = () => [...leaked];
    await page.route(/^https:\/\/[a-z0-9-]+\.supabase\.co\//, (route) => {
      leaked.push(`${route.request().method()} ${new URL(route.request().url()).pathname}`);
      return route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Invalid API key' }),
      });
    });
    await page.routeWebSocket(/\.supabase\.co\/realtime\//, (ws) => ws.close({ code: 1008, reason: 'e2e' }));

    await runTest(page);

    // Pedidos que nenhuma simulação atendeu ficam anotados no relatório do teste (não falham o teste).
    if (leaked.length) {
      testInfo.annotations.push({ type: 'supabase-sem-simulacao', description: [...new Set(leaked)].join(', ') });
    }

    if (problems.size) {
      throw new Error(`O banco real recusaria ${problems.size} gravação(ões):\n- ${[...problems].join('\n- ')}`);
    }
  },
});

export { expect };
