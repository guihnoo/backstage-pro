import { defineConfig, devices } from '@playwright/test';

// Testes no fuso dos usuários (o app conta "hoje" em São Paulo), qualquer que seja o fuso da máquina
// — o CI do GitHub roda em UTC e, entre 21h e meia-noite, os dias divergiam (05/12/2026).
process.env.TZ = 'America/Sao_Paulo';

const baseURL = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4173';

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: {
    timeout: 5000,
  },
  fullyParallel: false,
  workers: 1,
  retries: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    // Navegador no fuso dos usuários (e do app), qualquer que seja o fuso da máquina (05/12/2026).
    timezoneId: 'America/Sao_Paulo',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: process.env.PLAYWRIGHT_BASE_URL
    ? undefined
    : {
        command: 'npm run dev -- --host 127.0.0.1 --port 4173',
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 120000,
      },
});
