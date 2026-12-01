import { describe, it, expect } from 'vitest';
import { cleanProducerName, filterProducers, findProducerByName, producerStats, producerWhatsAppUrl, sortProducers } from './producers';

const lista = [
  { id: 'a', name: 'João Silva', last_used_at: '2026-11-01T10:00:00Z' },
  { id: 'b', name: 'Ana Produção', last_used_at: '2026-11-20T10:00:00Z' },
  { id: 'c', name: 'Marcos', last_used_at: null },
];

describe('produtor / quem chamou', () => {
  it('quem chamou por último vem primeiro', () => {
    expect(sortProducers(lista).map((p) => p.id)).toEqual(['b', 'a', 'c']);
  });
  it('acha o mesmo produtor sem diferença de acento e espaço', () => {
    expect(findProducerByName(lista, '  joao   silva ')?.id).toBe('a');
    expect(findProducerByName(lista, 'Pedro')).toBeNull();
    expect(cleanProducerName('  Ana   Produção ')).toBe('Ana Produção');
  });
  it('sugestões: começa com o texto primeiro', () => {
    expect(filterProducers(lista, 'ma').map((p) => p.id)).toEqual(['c']);
    expect(filterProducers(lista, 'o').map((p) => p.id)).toEqual(['b', 'a', 'c']);
  });
  it('WhatsApp completa 55 e recusa número curto', () => {
    expect(producerWhatsAppUrl('(19) 99562-2753')).toBe('https://wa.me/5519995622753');
    expect(producerWhatsAppUrl('+55 19 99562-2753', 'Oi')).toBe('https://wa.me/5519995622753?text=Oi');
    expect(producerWhatsAppUrl('1234')).toBeNull();
  });
  it('conta trabalhos do produtor sem os cancelados', () => {
    const ev = [
      { producer_id: 'a', start_date: '2026-10-01' },
      { producer_id: 'a', start_date: '2026-11-15' },
      { producer_id: 'a', start_date: '2026-12-01', status: 'cancelled' },
      { producer_id: 'b', start_date: '2026-11-20' },
    ];
    expect(producerStats(ev, 'a')).toEqual({ count: 2, lastDate: '2026-11-15' });
  });
});
