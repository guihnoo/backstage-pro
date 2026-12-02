import { describe, expect, it, vi } from 'vitest';
import {
  clearSignedUrlCache,
  isPrivateFileUrl,
  parseStorageUrl,
  privateFileUrl,
  resolveFileUrl,
} from './storageFiles';

const BASE = 'https://abc.supabase.co';
const U = '11111111-2222-3333-4444-555555555555';

function fakeClient(signed = 'https://abc.supabase.co/storage/v1/object/sign/privado/x?token=t') {
  const createSignedUrl = vi.fn(async () => ({ data: { signedUrl: signed }, error: null }));
  return { client: { storage: { from: vi.fn(() => ({ createSignedUrl })) } }, createSignedUrl };
}

describe('storageFiles', () => {
  it('monta e reconhece o endereço privado (com espaço e acento no nome)', () => {
    const url = privateFileUrl(`${U}/receipts/nota fiscal ção.jpg`, BASE);
    expect(url).toBe(`${BASE}/storage/v1/object/authenticated/privado/${U}/receipts/nota%20fiscal%20%C3%A7%C3%A3o.jpg`);
    expect(isPrivateFileUrl(url)).toBe(true);
    expect(parseStorageUrl(url)).toEqual({ kind: 'authenticated', bucket: 'privado', path: `${U}/receipts/nota fiscal ção.jpg` });
  });

  it('link público antigo, data: e externo não são privados', () => {
    expect(isPrivateFileUrl(`${BASE}/storage/v1/object/public/backstage/${U}/receipts/a.jpg`)).toBe(false);
    expect(isPrivateFileUrl('data:image/png;base64,AAA')).toBe(false);
    expect(isPrivateFileUrl('https://logo.clearbit.com/x.com')).toBe(false);
    expect(parseStorageUrl(null)).toBeNull();
  });

  it('público antigo volta igual, sem chamar o servidor', async () => {
    const { client, createSignedUrl } = fakeClient();
    const url = `${BASE}/storage/v1/object/public/backstage/${U}/logos/a.png`;
    await expect(resolveFileUrl(url, { client })).resolves.toBe(url);
    expect(createSignedUrl).not.toHaveBeenCalled();
  });

  it('privado vira link assinado e é reaproveitado enquanto vale', async () => {
    clearSignedUrlCache();
    const { client, createSignedUrl } = fakeClient();
    const url = privateFileUrl(`${U}/nfe/n.pdf`, BASE);
    let now = 1_000_000;
    const a = await resolveFileUrl(url, { client, now: () => now });
    now += 30 * 60 * 1000;
    const b = await resolveFileUrl(url, { client, now: () => now });
    expect(a).toContain('/object/sign/');
    expect(b).toBe(a);
    expect(createSignedUrl).toHaveBeenCalledTimes(1);
    expect(createSignedUrl).toHaveBeenCalledWith(`${U}/nfe/n.pdf`, 3600);
    now += 26 * 60 * 1000; // perto de vencer: renova
    await resolveFileUrl(url, { client, now: () => now });
    expect(createSignedUrl).toHaveBeenCalledTimes(2);
  });

  it('link do fechamento usa a validade pedida e não entra no cache', async () => {
    clearSignedUrlCache();
    const { client, createSignedUrl } = fakeClient();
    await resolveFileUrl(privateFileUrl(`${U}/nfe/n.pdf`, BASE), { client, expiresIn: 30 * 86400 });
    await resolveFileUrl(privateFileUrl(`${U}/nfe/n.pdf`, BASE), { client, expiresIn: 30 * 86400 });
    expect(createSignedUrl).toHaveBeenCalledTimes(2);
    expect(createSignedUrl).toHaveBeenLastCalledWith(`${U}/nfe/n.pdf`, 2592000);
  });

  it('sem permissão ou sem internet devolve vazio (não quebra a tela)', async () => {
    clearSignedUrlCache();
    const client = { storage: { from: () => ({ createSignedUrl: async () => ({ data: null, error: new Error('403') }) }) } };
    await expect(resolveFileUrl(privateFileUrl(`${U}/receipts/r.jpg`, BASE), { client })).resolves.toBe('');
    const broken = { storage: { from: () => ({ createSignedUrl: async () => { throw new Error('offline'); } }) } };
    await expect(resolveFileUrl(privateFileUrl(`${U}/receipts/r2.jpg`, BASE), { client: broken })).resolves.toBe('');
  });
});
