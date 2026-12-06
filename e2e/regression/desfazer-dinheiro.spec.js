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

test('dois avisos seguidos: desfazer um não some com o "Desfazer" do outro', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await seedAuth(page);
  const seed = richSeed();
  const base = seed.events.find((e) => e.id === FAKE_IDS.showAReceber);
  const ontem = new Date(Date.now() - 2 * 86400000).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
  seed.events.push({ ...base, id: '00000000-0000-4000-8000-000000000295', title: 'Segundo show', start_date: ontem, end_date: ontem, event_date: ontem });
  await installFakeDb(page, seed);
  const patches = [];
  page.on('request', (r) => {
    if (/\/rest\/v1\/events/.test(r.url()) && r.method() === 'PATCH') patches.push(r.postDataJSON());
  });

  await page.goto('/pendencias?grupo=receber', { waitUntil: 'domcontentloaded' });
  const itens = page.getByTestId('pendencia-item');
  await expect(itens).toHaveCount(2, { timeout: 60_000 });

  for (let i = 0; i < 2; i += 1) {
    await page.getByTestId('pendencia-item').first().getByRole('checkbox').check();
    await page.getByRole('button', { name: /Já recebi \(1\)/ }).click();
    await expect.poll(() => patches.length, { timeout: 15_000 }).toBe(i + 1);
    await expect(page.getByTestId('pendencia-item')).toHaveCount(1 - i, { timeout: 15_000 });
  }
  const desfazer = page.getByRole('button', { name: 'Desfazer' });
  await expect(desfazer).toHaveCount(2);
  await desfazer.last().click();
  await expect.poll(() => patches.length, { timeout: 15_000 }).toBe(3);
  await expect(page.getByRole('button', { name: 'Desfazer' })).toHaveCount(1);
});
