import { useMemo, useState } from 'react';
import { UserRound, Phone } from 'lucide-react';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { PRODUCER_LABEL, filterProducers, findProducerByName } from '@/lib/producers';

/**
 * Campo opcional "Produtor / quem chamou" do Novo trabalho.
 * Mostra os produtores salvos do cliente (último que chamou primeiro); nome novo é salvo
 * sozinho na ficha do cliente ao gravar o trabalho. WhatsApp opcional para nome novo.
 */
export default function ProducerField({ clientId, producers = [], name, phone, onChange }) {
  const [focused, setFocused] = useState(false);
  const existing = useMemo(() => findProducerByName(producers, name), [producers, name]);
  const suggestions = useMemo(
    () => filterProducers(producers, focused ? name : '').filter((p) => p.id !== existing?.id).slice(0, 5),
    [producers, name, focused, existing?.id]
  );

  if (!clientId) return null;

  const pick = (p) => onChange({ producer_name: p.name, producer_id: p.id, producer_phone: '' });
  const typedNew = Boolean(String(name || '').trim()) && !existing;

  return (
    <div className="space-y-2" data-testid="producer-field">
      <Label htmlFor="ef-producer" className="flex items-center gap-1.5">
        <UserRound className="w-3.5 h-3.5 text-[#a8a8a8]" aria-hidden />
        {PRODUCER_LABEL} <span className="text-[#666666] font-normal">(opcional)</span>
      </Label>
      <Input
        id="ef-producer"
        value={name || ''}
        onChange={(e) => onChange({ producer_name: e.target.value, producer_id: null })}
        onFocus={() => setFocused(true)}
        onBlur={() => setTimeout(() => setFocused(false), 150)}
        placeholder={producers.length ? 'Toque num nome abaixo ou digite um novo' : 'Nome de quem te chamou'}
        autoComplete="off"
      />
      {suggestions.length > 0 && (
        <div className="flex gap-1.5 flex-wrap">
          {suggestions.map((p) => (
            <button
              key={p.id}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(p)}
              className="h-9 px-3 rounded-full border border-[#333333] bg-[#161616] text-white text-[13px] font-bold max-w-[180px] truncate"
            >
              {p.name}
            </button>
          ))}
        </div>
      )}
      {existing?.phone && (
        <p className="text-[11px] text-[#888888] flex items-center gap-1">
          <Phone className="w-3 h-3" aria-hidden /> WhatsApp salvo: {existing.phone}
        </p>
      )}
      {(typedNew || (existing && !existing.phone)) && (
        <div>
          <Label htmlFor="ef-producer-phone" className="text-[12px] text-[#a8a8a8]">
            WhatsApp do produtor (opcional)
          </Label>
          <Input
            id="ef-producer-phone"
            value={phone || ''}
            onChange={(e) => onChange({ producer_phone: e.target.value })}
            placeholder="(19) 99999-9999"
            inputMode="tel"
            autoComplete="off"
          />
          <p className="text-[11px] text-[#888888] mt-1">
            {typedNew ? 'Produtor novo: fica salvo na ficha deste cliente.' : 'Fica salvo na ficha deste cliente.'}
          </p>
        </div>
      )}
    </div>
  );
}
