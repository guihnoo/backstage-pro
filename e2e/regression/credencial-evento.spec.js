// Credencial do evento (03/12/2026): guardar a foto no trabalho, ver "Mostrar credencial",
// abrir em tela cheia por cima da janela do trabalho e fechar com o toque.
import { test, expect } from '../helpers/test.js';
import { seedAuth, E2E_USER_ID } from '../helpers/fakeAuth.js';
import { Buffer } from 'node:buffer';
import { installFakeDb, FAKE_IDS } from '../helpers/fakeDb.js';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVR4nGP8z8Dwn4GBgYGJAQoAAP//AwAVBQH+3S8aOAAAAABJRU5ErkJggg==', 'base64');

test('guarda a credencial no trabalho e mostra em tela cheia', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await seedAuth(page);
  await installFakeDb(page);
  await page.route('**/auth/v1/user', (route) => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ id: E2E_USER_ID, email: 'e2e@test.local', aud: 'authenticated', role: 'authenticated' }),
  }));
  const uploads = [];
  let patch = null;
  await page.route('**/storage/v1/object/privado/**', async (route) => {
    uploads.push(route.request().url());
    const path = decodeURIComponent(route.request().url().split('/object/privado/')[1]);
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ Key: `privado/${path}`, path }) });
  });
  await page.route('**/storage/v1/object/sign/privado/**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ signedURL: '/storage/v1/object/sign/privado/x.jpg?token=t' }) }));
  await page.route('**/storage/v1/object/sign/privado/x.jpg*', (route) =>
    route.fulfill({ status: 200, contentType: 'image/png', body: PNG }));
  page.on('request', (r) => {
    if (/\/rest\/v1\/events/.test(r.url()) && r.method() === 'PATCH') {
      const body = r.postDataJSON();
      if (body && 'credential_url' in body) patch = body;
    }
  });

  await page.goto(`/calendar?event=${FAKE_IDS.showHoje}`, { waitUntil: 'domcontentloaded' });
  const section = page.getByTestId('credential-section');
  await expect(section).toBeVisible({ timeout: 30_000 });
  await section.getByTestId('credential-gallery').setInputFiles({ name: 'cred.png', mimeType: 'image/png', buffer: PNG });

  await expect.poll(() => patch?.credential_url || '', { timeout: 15_000 }).toMatch(/\/storage\/v1\/object\/authenticated\/privado\/.+\/credenciais\//);
  expect(uploads.some((u) => /\/credenciais\//.test(u))).toBe(true);

  // Sem reabrir o trabalho, o botão aparece na hora.
  await section.getByTestId('mostrar-credencial').click();
  const full = page.getByTestId('credential-fullscreen');
  await expect(full).toBeVisible();
  await expect(full.getByText(/aumente o brilho/i)).toBeVisible();
  await full.getByText(/aumente o brilho/i).click();
  await expect(full.getByText(/aumente o brilho/i)).toHaveCount(0);
  await full.getByRole('button', { name: /fechar/i }).click();
  await expect(full).toHaveCount(0);
  // A janela do trabalho continua aberta por baixo.
  await expect(section).toBeVisible();
});
