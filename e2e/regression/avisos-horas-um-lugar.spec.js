// "Faltam horas" em um lugar só (06/12/2026): a regra é a das Pendências; o Início mostra só a
// faixa de Pendências e a Agenda um cartão único que leva às Pendências (antes: até 7 avisos,
// cada um com sua janela de dias).
import { test, expect } from '../helpers/test.js';
import { seedAuth } from '../helpers/fakeAuth.js';
import { installFakeDb, richSeed, FAKE_IDS } from '../helpers/fakeDb.js';

const localISO = (o) => { const d = new Date(); d.setDate(d.getDate() + o); return d.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }); };

function seed({ dois = false } = {}) {
  const s = richSeed();
  const base = s.events.find((e) => e.id === FAKE_IDS.showAReceber);
  const semHoras = (id, title, dia) => ({
    ...base, id, title, start_date: localISO(dia), end_date: localISO(dia), event_date: localISO(dia),
    status: 'confirmed', payment_status: 'pending',
  });
  s.events.push(semHoras('00000000-0000-4000-8000-000000000297', 'Show sem horas', -2));
  if (dois) s.events.push(semHoras('00000000-0000-4000-8000-000000000296', 'Feira sem horas', -3));
  return s;
}

const AVISOS_ANTIGOS = /Horas não lançadas|sem registro de horas|eventos sem horas|Horas não registradas|com horas pendentes/i;

test('faltam horas: Início só com a faixa de Pendências; vários trabalhos → um cartão que leva às Pendências', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await seedAuth(page);
  await installFakeDb(page, seed({ dois: true }));

  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const banner = page.getByTestId('pendencias-banner');
  await expect(banner).toBeVisible({ timeout: 60_000 });
  await expect(banner).toContainText(/sem horas/);
  await expect(page.getByText(AVISOS_ANTIGOS)).toHaveCount(0);

  await page.goto('/calendar', { waitUntil: 'domcontentloaded' });
  await expect(page.getByText(/^2 trabalhos sem horas$/)).toHaveCount(1, { timeout: 60_000 });
  await expect(page.getByText(AVISOS_ANTIGOS)).toHaveCount(0);
  const verPendencias = page.getByRole('button', { name: 'Ver pendências' });
  await expect(verPendencias).toHaveCount(1);
  await verPendencias.click();
  await expect(page).toHaveURL(/\/pendencias\?grupo=semHoras/);
  await expect(page.getByTestId('pendencias')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('pendencia-item').filter({ hasText: /Show sem horas|Feira sem horas/ })).toHaveCount(2);
});

test('faltam horas em um trabalho só: o cartão da Agenda abre o próprio trabalho', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await seedAuth(page);
  await installFakeDb(page, seed());

  await page.goto('/calendar', { waitUntil: 'domcontentloaded' });
  await expect(page.getByText('Faltam horas: Show sem horas')).toHaveCount(1, { timeout: 60_000 });
  await expect(page.getByRole('button', { name: 'Ver pendências' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Registrar horas' }).click();
  await expect(page.getByRole('dialog').filter({ hasText: 'Show sem horas' }).first()).toBeVisible({ timeout: 15_000 });
});
