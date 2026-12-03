import { describe, expect, it, vi } from 'vitest';
import {
  downloadOwnFile,
  geminiFetch,
  PublicError,
  safeErrorBody,
  storageRefFromUrl,
} from '../../supabase/functions/_shared/safeIo.ts';

const BASE = 'https://abc.supabase.co';
const USER = '11111111-2222-3333-4444-555555555555';

describe('storageRefFromUrl', () => {
  it('lê link público, assinado e autenticado do próprio projeto', () => {
    expect(storageRefFromUrl(`${BASE}/storage/v1/object/public/backstage/${USER}/recibos/a.jpg`, BASE))
      .toEqual({ bucket: 'backstage', path: `${USER}/recibos/a.jpg` });
    expect(storageRefFromUrl(`${BASE}/storage/v1/object/sign/credenciais/${USER}/e/x.jpg?token=abc`, BASE))
      .toEqual({ bucket: 'credenciais', path: `${USER}/e/x.jpg` });
    expect(storageRefFromUrl(`${BASE}/storage/v1/object/authenticated/backstage/${USER}/nfe/n%20f.pdf`, BASE))
      .toEqual({ bucket: 'backstage', path: `${USER}/nfe/n f.pdf` });
  });

  it('recusa outro site, rede interna, caminho com .. e formato estranho', () => {
    expect(storageRefFromUrl(`https://evil.example/storage/v1/object/public/backstage/${USER}/a.jpg`, BASE)).toBeNull();
    expect(storageRefFromUrl('http://169.254.169.254/latest/meta-data', BASE)).toBeNull();
    // O navegador/Deno já resolve "/../" no link: sobra a pasta de OUTRA pessoa, que o download recusa.
    expect(storageRefFromUrl(`${BASE}/storage/v1/object/public/backstage/${USER}/../outro/a.jpg`, BASE))
      .toEqual({ bucket: 'backstage', path: 'outro/a.jpg' });
    expect(storageRefFromUrl(`${BASE}/storage/v1/object/public/backstage/${USER}/%2E%2E/a.jpg`, BASE))
      .toEqual({ bucket: 'backstage', path: 'a.jpg' });
    expect(storageRefFromUrl(`${BASE}/rest/v1/events`, BASE)).toBeNull();
    expect(storageRefFromUrl('não é link', BASE)).toBeNull();
  });
});

function fakeSupabase(blob, error = null) {
  const download = vi.fn(async () => ({ data: blob, error }));
  return { client: { storage: { from: vi.fn(() => ({ download })) } }, download };
}

const opts = { supabaseUrl: BASE, buckets: ['backstage'], maxBytes: 10, label: 'recibo' };

describe('downloadOwnFile', () => {
  it('baixa só da pasta do próprio usuário', async () => {
    const { client, download } = fakeSupabase(new Blob(['ok'], { type: 'image/jpeg' }));
    const out = await downloadOwnFile(client, USER, `${BASE}/storage/v1/object/public/backstage/${USER}/r.jpg`, opts);
    expect(download).toHaveBeenCalledWith(`${USER}/r.jpg`);
    expect(out.mimeType).toBe('image/jpeg');
  });

  it('recusa arquivo de outra pessoa, outro bucket e arquivo grande', async () => {
    const { client, download } = fakeSupabase(new Blob(['x'.repeat(50)]));
    await expect(downloadOwnFile(client, USER, `${BASE}/storage/v1/object/public/backstage/outro-user/r.jpg`, opts))
      .rejects.toBeInstanceOf(PublicError);
    await expect(downloadOwnFile(client, USER, `${BASE}/storage/v1/object/public/avatars/${USER}/r.jpg`, opts))
      .rejects.toBeInstanceOf(PublicError);
    await expect(downloadOwnFile(client, USER, `${BASE}/storage/v1/object/public/backstage/${USER}/%2E%2E/outro/r.jpg`, opts))
      .rejects.toBeInstanceOf(PublicError);
    expect(download).not.toHaveBeenCalled();
    await expect(downloadOwnFile(client, USER, `${BASE}/storage/v1/object/public/backstage/${USER}/r.jpg`, opts))
      .rejects.toMatchObject({ status: 413 });
  });
});

describe('erros e chave', () => {
  it('erro interno vira mensagem genérica; PublicError mostra a mensagem', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(safeErrorBody(new Error('fetch https://x?key=SEGREDO falhou'), 'Tente de novo.'))
      .toEqual({ status: 500, body: { error: 'Tente de novo.' } });
    expect(safeErrorBody(new PublicError('Arquivo grande', 413))).toEqual({ status: 413, body: { error: 'Arquivo grande' } });
    spy.mockRestore();
  });

  it('chave do Gemini vai no cabeçalho, nunca na URL', async () => {
    const fetchMock = vi.fn(async () => new Response('{}'));
    vi.stubGlobal('fetch', fetchMock);
    await geminiFetch('/v1beta/models/x:generateContent', 'SEGREDO', { method: 'POST', headers: { 'Content-Type': 'application/json' } });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).not.toContain('SEGREDO');
    expect(new Headers(init.headers).get('x-goog-api-key')).toBe('SEGREDO');
    expect(new Headers(init.headers).get('content-type')).toBe('application/json');
    vi.unstubAllGlobals();
  });
});
