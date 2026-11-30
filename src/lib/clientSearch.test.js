import { describe, it, expect } from 'vitest';
import { clientMatchesSearch } from './clientSearch';

const client = {
  name: 'Sincronia',
  contact_person: 'João',
  phone: '(19) 99562-2753',
  city: 'São Paulo',
  company: { legal_name: 'Sincronia Produções Ltda.', aliases: ['SYNC'], cnpj: '12.345.678/0001-90' },
};

describe('busca de clientes', () => {
  it('texto não acha cliente só porque ele tem telefone', () => {
    expect(clientMatchesSearch(client, 'abc')).toBe(false);
  });
  it('ignora acento e acha por razão social, apelido e contato', () => {
    expect(clientMatchesSearch(client, 'producoes')).toBe(true);
    expect(clientMatchesSearch(client, 'sync')).toBe(true);
    expect(clientMatchesSearch(client, 'joao')).toBe(true);
    expect(clientMatchesSearch(client, 'sao paulo')).toBe(true);
  });
  it('número acha por telefone ou CNPJ', () => {
    expect(clientMatchesSearch(client, '99562')).toBe(true);
    expect(clientMatchesSearch(client, '12.345.678')).toBe(true);
    expect(clientMatchesSearch(client, '11')).toBe(false);
  });
});
