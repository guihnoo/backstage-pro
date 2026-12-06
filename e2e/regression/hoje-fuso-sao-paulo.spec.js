// "Hoje" é o mesmo dia em todo o app: o do fuso de São Paulo (APP_TIME_ZONE), qualquer que seja
// o fuso do celular. 05/12/2026: a Agenda usava o relógio do aparelho e o Início, São Paulo —
// em Manaus às 23h30 de sábado, a Agenda marcava sábado e o Início já contava domingo.
import { test, expect } from '../helpers/test.js';
import { seedAuthWithData } from '../helpers/dataMocks.js';

test.use({ timezoneId: 'America/Manaus' });

test('Agenda marca como hoje o dia de São Paulo, não o do relógio do celular', async ({ page }) => {
  // 06/12/2026 00:30 em São Paulo = 05/12/2026 23:30 em Manaus.
  await page.clock.setFixedTime(new Date('2026-12-06T03:30:00Z'));
  await seedAuthWithData(page);
  await page.goto('/calendar', { waitUntil: 'domcontentloaded' });
  await expect(page.getByText('Carregando...')).toBeHidden({ timeout: 20_000 });

  const hoje = page.locator('[aria-current="date"]');
  await expect(hoje).toHaveCount(1, { timeout: 15_000 });
  await expect(hoje).toHaveAttribute('aria-label', /^Dia 6\b/);
  // Dia selecionado ao abrir = o mesmo "hoje" (rótulo do painel do dia).
  await expect(page.getByText(/HOJE · 6 de dezembro/i)).toBeVisible();
});
