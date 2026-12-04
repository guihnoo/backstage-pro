import { describe, it, expect, vi } from 'vitest';

vi.mock('./supabase', () => ({ supabase: {} }));
vi.mock('./uploadFile', () => ({ uploadUserFile: vi.fn() }));

const { hasCredential, credentialIsForToday, saveEventCredential } = await import('./eventCredential');
const { uploadUserFile } = await import('./uploadFile');

describe('credencial do evento', () => {
  it('sabe quando o trabalho tem credencial', () => {
    expect(hasCredential({ credential_url: 'https://x/storage/v1/object/authenticated/privado/u/credenciais/a.jpg' })).toBe(true);
    expect(hasCredential({})).toBe(false);
    expect(hasCredential(null)).toBe(false);
  });

  it('destaca no dia do show e enquanto ele dura (vários dias)', () => {
    const ev = { credential_url: 'x', start_date: '2026-12-05', end_date: '2026-12-07' };
    expect(credentialIsForToday(ev, '2026-12-04')).toBe(false);
    expect(credentialIsForToday(ev, '2026-12-05')).toBe(true);
    expect(credentialIsForToday(ev, '2026-12-07')).toBe(true);
    expect(credentialIsForToday(ev, '2026-12-08')).toBe(false);
    expect(credentialIsForToday({ ...ev, credential_url: null }, '2026-12-05')).toBe(false);
    expect(credentialIsForToday({ credential_url: 'x', start_date: '2026-12-05' }, '2026-12-05')).toBe(true);
  });

  it('guarda na pasta credenciais e grava o endereço no trabalho', async () => {
    uploadUserFile.mockResolvedValueOnce({ file_url: 'https://h/storage/v1/object/authenticated/privado/u/credenciais/n.jpg' });
    const update = vi.fn(async () => {});
    const url = await saveEventCredential({ id: 'ev1' }, new Blob(['x'], { type: 'image/png' }), update);
    expect(uploadUserFile).toHaveBeenCalledWith(expect.anything(), { folder: 'credenciais' });
    expect(update).toHaveBeenCalledWith('ev1', expect.objectContaining({ credential_url: url }));
  });

  it('não guarda sem o trabalho salvo', async () => {
    await expect(saveEventCredential({}, new Blob(['x']), vi.fn())).rejects.toThrow(/salve o trabalho/i);
  });
});
