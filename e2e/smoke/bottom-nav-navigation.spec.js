import { test, expect } from '../helpers/test.js';
import { seedAuthWithData } from '../helpers/dataMocks.js';
import { seedAuth } from '../helpers/fakeAuth.js';

async function clickNavAndWait(page, label, urlPattern) {
  await page.getByRole('link', { name: label }).click();
  await expect(page).toHaveURL(urlPattern, { timeout: 15_000 });
  await expect(page.getByText('Carregando...')).toBeHidden({ timeout: 20_000 });
}

async function openMaisAndNavigate(page, label, urlPattern) {
  await page.getByRole('button', { name: /mais opções/i }).click();
  await page.getByRole('button', { name: label }).first().click();
  await expect(page).toHaveURL(urlPattern, { timeout: 15_000 });
  await expect(page.getByText('Carregando...')).toBeHidden({ timeout: 20_000 });
}

async function expectPageShell(page, shell) {
  await expect(shell(page).first()).toBeVisible({ timeout: 15_000 });
}

test('bottom nav troca pagina sem precisar de refresh', async ({ page }) => {
  await seedAuth(page);
  await page.goto('/', { waitUntil: 'load' });
  await expect(page).not.toHaveURL(/\/onboarding/, { timeout: 15_000 });
  await expect(page.getByText('Carregando...')).toBeHidden({ timeout: 20_000 });
  await expect(page.getByRole('navigation').getByRole('link', { name: /^início$/i })).toBeVisible({
    timeout: 20_000,
  });
  await expectPageShell(page, (p) => p.getByRole('heading', { name: /(bom dia|boa tarde|boa noite)/i }));

  await clickNavAndWait(page, /^agenda$/i, /\/calendar/);
  await expectPageShell(page, (p) =>
    p.getByRole('heading', { name: /^agenda$/i }).or(p.getByText(/erro ao carregar agenda|não deu para carregar a agenda/i)),
  );

  await openMaisAndNavigate(page, /^metas$/i, /\/goals/);
  await expectPageShell(page, (p) =>
    p.getByRole('heading', { name: /metas & conquistas/i }).or(p.getByText(/progresso do mês/i)),
  );

  await openMaisAndNavigate(page, /^clientes$/i, /\/clients/);
  await expectPageShell(page, (p) =>
    p.getByRole('heading', { name: /clientes|erro ao carregar clientes|não deu para carregar os clientes/i }).or(
      p.getByRole('link', { name: /clientes/i }),
    ),
  );

  await clickNavAndWait(page, /^início$/i, /\/$/);
  await expectPageShell(page, (p) => p.getByRole('heading', { name: /(bom dia|boa tarde|boa noite)/i }));
});

test('apos FAB novo evento, nav continua funcionando sem refresh', async ({ page }) => {
  // Com dados falsos: sem eles a Agenda pedia ao Supabase de verdade (token falso -> 401)
  // e as vezes mostrava "Erro ao carregar agenda" no lugar da janela (teste oscilava).
  await seedAuthWithData(page);
  await page.goto('/', { waitUntil: 'load' });
  await expect(page).not.toHaveURL(/\/onboarding/, { timeout: 15_000 });
  await expect(page.getByText('Carregando...')).toBeHidden({ timeout: 20_000 });
  // O + da barra abre o Novo trabalho na Agenda
  await page.getByRole('button', { name: /novo trabalho/i }).click();
  await expect(page).toHaveURL(/\/calendar/, { timeout: 15_000 });
  await expect(page.getByRole('dialog').first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('heading', { name: /novo trabalho/i })).toBeVisible({ timeout: 15_000 });
  // Esc logo no instante em que a janela termina de abrir pode chegar antes de ela ouvir o teclado
  // (05/12: com o app "online" nos testes, oscilava 1 em 3). Uma pessoa aperta de novo; o teste também.
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 1_500 });
  }).toPass({ timeout: 10_000 });

  await openMaisAndNavigate(page, /^clientes$/i, /\/clients/);
  await expectPageShell(page, (p) =>
    p.getByRole('heading', { name: /clientes|erro ao carregar clientes|não deu para carregar os clientes/i }).or(
      p.getByRole('link', { name: /clientes/i }),
    ),
  );
});
