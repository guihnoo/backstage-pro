import { companyNames, searchNormalize } from './companyEnrichment';

/**
 * Busca de Clientes (auditoria fase 2, 29/11/2026): sem acento e sem pontuação, por qualquer
 * nome do cliente ou da empresa do catálogo (razão social, fantasia, apelido), contato,
 * e-mail, cidade, CNPJ ou telefone. Telefone/CNPJ só entram quando a busca tem número
 * (antes "abc" achava todo cliente com telefone).
 */
export function clientMatchesSearch(client, query) {
  const q = searchNormalize(query);
  if (!q) return true;
  const company = client?.company && typeof client.company === 'object' ? client.company : null;
  const text = searchNormalize([
    client?.name,
    client?.contact_person,
    client?.razao_social,
    client?.email,
    client?.city,
    typeof client?.company === 'string' ? client.company : '',
    ...companyNames(company),
  ].filter(Boolean).join(' '));
  if (q.split(' ').every((word) => text.includes(word))) return true;

  const digits = String(query || '').replace(/\D/g, '');
  if (digits.length < 3) return false;
  return [client?.phone, client?.cnpj, client?.document, company?.cnpj]
    .some((v) => String(v || '').replace(/\D/g, '').includes(digits));
}
