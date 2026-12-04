import { describe, it, expect } from 'vitest';
import { noticesByEvent, clientNoticeLabel } from './useClientPaidNotices';

describe('avisos "Já paguei" do cliente', () => {
  it('fica com o aviso mais recente de cada trabalho e ignora linhas sem aviso', () => {
    const map = noticesByEvent([
      { event_id: 'a', client_notice_at: '2026-12-01T10:00:00Z' },
      { event_id: 'a', client_notice_at: '2026-12-03T10:00:00Z' },
      { event_id: 'b', client_notice_at: null },
      { event_id: null, client_notice_at: '2026-12-02T10:00:00Z' },
    ]);
    expect(map).toEqual({ a: '2026-12-03T10:00:00Z' });
  });

  it('escreve a data em dd/mm e não quebra com data ruim', () => {
    expect(clientNoticeLabel('2026-12-03T15:00:00Z')).toMatch(/^Cliente avisou que pagou em \d{2}\/12$/);
    expect(clientNoticeLabel('xx')).toBe('Cliente avisou que pagou');
    expect(clientNoticeLabel(null)).toBe('');
  });
});
