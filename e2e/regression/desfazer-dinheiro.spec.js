// "Desfazer" nas ações de dinheiro (06/12/2026): depois de gravar, o aviso oferece voltar como estava.
import { test, expect } from '../helpers/test.js';
import { seedAuth } from '../helpers/fakeAuth.js';
import { installFakeDb, richSeed, FAKE_IDS } from '../helpers/fakeDb.js';

test('Pendências: "Já recebi" tem Desfazer, que grava de volta como estava', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await seedAuth(page);
  const seed = richSeed();
  const antes = seed.events.find((e) => e.id === FAKE_IDS.showAReceber);
  await installFakeDb(page, seed);
  const patches = [];
  page.on('request', (r) => {
    if (/\/rest\/v1\/events/.test(r.url()) && r.method() === 'PATCH') patches.push(r.postDataJSON());
  });

  await page.goto('/pendencias?grupo=receber', { waitUntil: 'domcontentloaded' });
  await expect(page.getByTestId('pendencias')).toBeVisible({ timeout: 60_000 });
  const item = page.getByTestId('pendencia-item').first();
  await expect(item).toBeVisible({ timeout: 15_000 });
  await item.getByRole('checkbox').check();
  await page.getByRole('button', { name: /Já recebi \(1\)/ }).click();

  await expect.poll(() => patches.filter((p) => p.payment_status === 'paid').length, { timeout: 15_000 }).toBe(1);
  const desfazer = page.getByRole('button', { name: 'Desfazer' });
  await expect(desfazer).toBeVisible();
  await desfazer.click();

  await expect.poll(() => patches.length, { timeout: 15_000 }).toBe(2);
  expect(patches[1]).toMatchObject({
    payment_status: antes.payment_status,
    paid: antes.paid ?? null,
    paid_amount: antes.paid_amount ?? null,
    paid_date: antes.paid_date ?? null,
    status: antes.status,
  });
  await expect(page.getByText('Desfeito — voltou como estava')).toBeVisible();
});
