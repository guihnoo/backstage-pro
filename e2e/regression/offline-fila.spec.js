// Sem sinal no local do evento: o CHEGUEI guarda a entrada no celular e sobe quando o sinal volta.
// 05/12: os testes passaram a simular a checagem de conexão como "online" (helpers/fakeAuth.js);
// este teste cobre o outro lado — aviso "Sem internet", fila offline e envio na volta do sinal.
import { test, expect } from '../helpers/test.js';
import { seedAuthWithData, fakeEvent, E2E_EVENT_ID } from '../helpers/dataMocks.js';
import { E2E_USER_ID } from '../helpers/fakeAuth.js';

const hojeLocal = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }); // AAAA-MM-DD no fuso do app (São Paulo)

test.describe('sem internet', () => {
  test.setTimeout(120_000);

  test('CHEGUEI sem sinal fica guardado e sobe quando o sinal volta', async ({ page }) => {
    const erros = [];
    page.on('pageerror', (e) => erros.push(e.message));
    await seedAuthWithData(page);

    const hoje = hojeLocal();
    const show = { ...fakeEvent(), start_date: hoje, end_date: hoje, event_date: hoje };
    let semSinal = true;
    const enviados = [];
    const tentativasSemSinal = []; // o app não deve nem tentar gravar enquanto está sem sinal

    // Registradas depois do seed: têm prioridade sobre as simulações gerais.
    await page.route((url) => /^\/rest\/v1\/?$/.test(url.pathname), (route) =>
      semSinal ? route.abort('internetdisconnected') : route.fulfill({ status: 401, body: '' })
    );
    await page.route('**/rest/v1/events*', (route) =>
      route.request().method() === 'GET'
        ? route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([show]) })
        : route.fallback()
    );
    await page.route('**/rest/v1/daily_work*', async (route) => {
      const req = route.request();
      if (semSinal) {
        // Gravar começa pela consulta "já tem registro hoje?" (select=id + date) e depois POST/PATCH.
        const u = new URL(req.url());
        const consultaDoGravar = u.searchParams.get('select') === 'id' && u.searchParams.has('date');
        if (req.method() !== 'GET' || consultaDoGravar) tentativasSemSinal.push(req.method());
        return route.abort('internetdisconnected');
      }
      if (req.method() === 'POST') {
        const body = req.postDataJSON();
        enviados.push(body);
        const row = { id: '00000000-0000-4000-8000-0000000000bb', ...(Array.isArray(body) ? body[0] : body) };
        return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify(row) });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText(/sem internet/i).first()).toBeVisible({ timeout: 60_000 });

    const cheguei = page.getByRole('button', { name: /registrar entrada \(cheguei\)/i });
    await expect(cheguei).toBeVisible({ timeout: 60_000 });
    await cheguei.click();
    await expect(page.getByText(/entrada às \d{2}:\d{2} guardada/i)).toBeVisible({ timeout: 10_000 });
    expect(enviados).toEqual([]);
    expect(tentativasSemSinal).toEqual([]); // foi direto para a fila, sem tentar a internet

    // O sinal volta: o app confere a conexão ao ganhar foco e envia a fila.
    semSinal = false;
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect.poll(() => enviados.length, { timeout: 20_000 }).toBeGreaterThan(0);
    const row = Array.isArray(enviados[0]) ? enviados[0][0] : enviados[0];
    expect(row).toMatchObject({ user_id: E2E_USER_ID, event_id: E2E_EVENT_ID, work_date: hoje, status: 'pending' });
    expect(row.entry_time).toMatch(/^\d{2}:\d{2}$/);
    await expect(page.getByText(/sem internet/i)).toHaveCount(0, { timeout: 10_000 });

    expect(erros).toEqual([]);
  });

  // 07/12: antes, sem sinal, a cópia guardada no celular ficava só com os campos da saída
  // (perdia data e trabalho) e a Início voltava a mostrar CHEGUEI.
  test('BATER SAÍDA sem sinal mostra turno encerrado e sobe certo quando o sinal volta', async ({ page }) => {
    const erros = [];
    page.on('pageerror', (e) => erros.push(e.message));
    await seedAuthWithData(page);

    const hoje = hojeLocal();
    const show = { ...fakeEvent(), start_date: hoje, end_date: hoje, event_date: hoje };
    let semSinal = true;
    const enviados = [];
    let registro = null;

    await page.route((url) => /^\/rest\/v1\/?$/.test(url.pathname), (route) =>
      semSinal ? route.abort('internetdisconnected') : route.fulfill({ status: 401, body: '' })
    );
    await page.route('**/rest/v1/events*', (route) =>
      route.request().method() === 'GET'
        ? route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([show]) })
        : route.fallback()
    );
    await page.route('**/rest/v1/daily_work*', async (route) => {
      const req = route.request();
      if (semSinal) return route.abort('internetdisconnected');
      if (req.method() === 'POST') {
        const body = req.postDataJSON();
        registro = { id: '00000000-0000-4000-8000-0000000000cc', ...(Array.isArray(body) ? body[0] : body) };
        enviados.push({ metodo: 'POST', body: registro });
        return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify(registro) });
      }
      if (req.method() === 'PATCH') {
        const body = req.postDataJSON();
        enviados.push({ metodo: 'PATCH', body });
        registro = { ...registro, ...body };
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(registro) });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(registro ? [registro] : []) });
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText(/sem internet/i).first()).toBeVisible({ timeout: 60_000 });

    await page.getByRole('button', { name: /registrar entrada \(cheguei\)/i }).click({ timeout: 60_000 });
    const saida = page.getByRole('button', { name: /registrar saída \(bater saída\)/i });
    await expect(saida).toBeVisible({ timeout: 10_000 });
    await saida.click();

    // Continua sem sinal: a Início mostra o turno encerrado, não um CHEGUEI novo.
    await expect(page.getByText(/turno encerrado/i)).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole('button', { name: /registrar entrada \(cheguei\)/i })).toHaveCount(0);
    expect(enviados).toEqual([]);

    semSinal = false;
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect.poll(() => enviados.map((e) => e.metodo).join(','), { timeout: 20_000 }).toMatch(/^POST(,PATCH)?$/);
    const final = enviados.reduce((acc, e) => ({ ...acc, ...e.body }), {});
    expect(final).toMatchObject({ event_id: E2E_EVENT_ID, work_date: hoje, status: 'completed' });
    expect(final.exit_time).toMatch(/^\d{2}:\d{2}$/);
    await expect(page.getByText(/turno encerrado/i)).toBeVisible({ timeout: 10_000 });

    expect(erros).toEqual([]);
  });
  test('BATER SAÍDA sem sinal + Desfazer: volta a contar e o banco fica com o turno aberto', async ({ page }) => {
    const erros = [];
    page.on('pageerror', (e) => erros.push(e.message));
    await seedAuthWithData(page);

    const hoje = hojeLocal();
    const show = { ...fakeEvent(), start_date: hoje, end_date: hoje, event_date: hoje };
    let semSinal = true;
    const enviados = [];
    let registro = null;

    await page.route((url) => /^\/rest\/v1\/?$/.test(url.pathname), (route) =>
      semSinal ? route.abort('internetdisconnected') : route.fulfill({ status: 401, body: '' })
    );
    await page.route('**/rest/v1/events*', (route) =>
      route.request().method() === 'GET'
        ? route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([show]) })
        : route.fallback()
    );
    await page.route('**/rest/v1/daily_work*', async (route) => {
      const req = route.request();
      if (semSinal) return route.abort('internetdisconnected');
      if (req.method() === 'POST') {
        const body = req.postDataJSON();
        registro = { id: '00000000-0000-4000-8000-0000000000cc', ...(Array.isArray(body) ? body[0] : body) };
        enviados.push({ metodo: 'POST', body: registro });
        return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify(registro) });
      }
      if (req.method() === 'PATCH') {
        const body = req.postDataJSON();
        enviados.push({ metodo: 'PATCH', body });
        registro = { ...registro, ...body };
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(registro) });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(registro ? [registro] : []) });
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText(/sem internet/i).first()).toBeVisible({ timeout: 60_000 });

    await page.getByRole('button', { name: /registrar entrada \(cheguei\)/i }).click({ timeout: 60_000 });
    const saida = page.getByRole('button', { name: /registrar saída \(bater saída\)/i });
    await expect(saida).toBeVisible({ timeout: 10_000 });
    await saida.click();

    await page.getByRole('button', { name: 'Desfazer' }).click();
    await expect(page.getByRole('button', { name: /registrar saída \(bater saída\)/i })).toBeVisible({ timeout: 10_000 });
    expect(enviados).toEqual([]);

    semSinal = false;
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect.poll(() => enviados.length, { timeout: 20_000 }).toBeGreaterThanOrEqual(2);
    await expect.poll(() => registro?.status, { timeout: 20_000 }).toBe('pending');
    expect(registro.exit_time ?? null).toBeNull();
    // Nenhum envio pode mandar vazio em coluna obrigatória (travaria a fila).
    for (const e of enviados.filter((x) => x.metodo === 'PATCH')) {
      expect(e.body).not.toHaveProperty('origem', null);
      expect(e.body).not.toHaveProperty('meal_allowance', null);
    }
    await expect(page.getByRole('button', { name: /registrar saída \(bater saída\)/i })).toBeVisible({ timeout: 10_000 });

    expect(erros).toEqual([]);
  });
});
