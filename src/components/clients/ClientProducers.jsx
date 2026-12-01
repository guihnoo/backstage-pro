import { useState } from 'react';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { MessageCircle, Pencil, Plus, Trash2, Check, X, UserRound } from 'lucide-react';
import { Input } from '@/components/ui/input';
import ConfirmDialog from '@/components/layout/ConfirmDialog';
import appToast from '@/lib/appToast';
import { PRODUCER_LABEL, producerStats, producerWhatsAppUrl, useClientProducers } from '@/lib/producers';

/** Ficha do cliente → "Produtores / quem chamou": quem te chama nessa empresa (nome + WhatsApp). */
export default function ClientProducers({ clientId, events = [] }) {
  const { producers, loading, error, create, update, remove } = useClientProducers(clientId);
  const [editing, setEditing] = useState(null); // { id|null, name, phone }
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);

  const startNew = () => setEditing({ id: null, name: '', phone: '' });
  const startEdit = (p) => setEditing({ id: p.id, name: p.name, phone: p.phone || '' });

  const save = async () => {
    if (!editing?.name?.trim()) {
      appToast.error('Digite o nome do produtor.');
      return;
    }
    setSaving(true);
    try {
      if (editing.id) await update(editing.id, { name: editing.name, phone: editing.phone || null });
      else await create({ name: editing.name, phone: editing.phone || null });
      appToast.success(editing.id ? 'Produtor atualizado' : 'Produtor salvo');
      setEditing(null);
    } catch (err) {
      const dup = /duplicate|unique/i.test(err?.message || '');
      appToast.error(dup ? 'Já existe um produtor com esse nome neste cliente.' : 'Não deu para salvar o produtor.', {
        description: dup ? undefined : err?.message,
      });
    }
    setSaving(false);
  };

  const doDelete = async () => {
    const p = confirmDelete;
    setConfirmDelete(null);
    try {
      await remove(p.id);
      appToast.success('Produtor apagado', { description: 'Os trabalhos continuam com o nome dele.' });
    } catch (err) {
      appToast.error('Não deu para apagar.', { description: err?.message });
    }
  };

  const editor = editing && (
    <div className="rounded-[12px] bg-[#0a0a0a] border border-[#333333] p-3 space-y-2">
      <Input
        aria-label="Nome do produtor"
        value={editing.name}
        onChange={(e) => setEditing((s) => ({ ...s, name: e.target.value }))}
        placeholder="Nome"
        autoFocus
      />
      <Input
        aria-label="WhatsApp do produtor"
        value={editing.phone}
        onChange={(e) => setEditing((s) => ({ ...s, phone: e.target.value }))}
        placeholder="WhatsApp (opcional)"
        inputMode="tel"
      />
      <div className="flex gap-2">
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className="flex-1 h-10 rounded-full bg-[#ffd400] text-[#0a0a0a] font-extrabold text-sm flex items-center justify-center gap-1.5 disabled:opacity-60"
        >
          <Check className="w-4 h-4" /> Salvar
        </button>
        <button
          type="button"
          onClick={() => setEditing(null)}
          className="h-10 px-4 rounded-full border border-[#333333] text-white text-sm font-bold flex items-center gap-1.5"
        >
          <X className="w-4 h-4" /> Cancelar
        </button>
      </div>
    </div>
  );

  return (
    <div className="rounded-2xl bg-[#161616] border border-[#222222] p-4 sm:p-5" data-testid="client-producers">
      <div className="flex items-center justify-between mb-3 gap-2">
        <div className="font-tag text-[11px] tracking-widest uppercase text-[#a8a8a8]">
          {PRODUCER_LABEL} ({producers.length})
        </div>
        {!editing && (
          <button
            type="button"
            onClick={startNew}
            className="h-8 px-3 rounded-full border border-[#333333] text-white text-xs font-bold flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Adicionar
          </button>
        )}
      </div>

      {editing && !editing.id && <div className="mb-3">{editor}</div>}

      {error ? (
        <p className="text-sm text-[#ff2e88]">Não deu para carregar os produtores.</p>
      ) : loading && producers.length === 0 ? (
        <p className="text-sm text-[#888888]">Carregando…</p>
      ) : producers.length === 0 ? (
        <p className="text-sm text-[#a8a8a8]">
          Ninguém ainda. Ao marcar um trabalho, preencha “{PRODUCER_LABEL}” e o nome fica salvo aqui.
        </p>
      ) : (
        <div className="divide-y divide-[#222222]">
          {producers.map((p) => {
            if (editing?.id === p.id) return <div key={p.id} className="py-2">{editor}</div>;
            const stats = producerStats(events, p.id);
            const wa = producerWhatsAppUrl(p.phone);
            return (
              <div key={p.id} className="py-3 flex items-center gap-3">
                <UserRound className="w-4 h-4 text-[#a8a8a8] shrink-0" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-extrabold text-white truncate">{p.name}</p>
                  <p className="text-[11px] text-[#888888] truncate">
                    {stats.count} trabalho{stats.count === 1 ? '' : 's'}
                    {stats.lastDate ? ` · último ${format(parseISO(stats.lastDate), "dd MMM yy", { locale: ptBR })}` : ''}
                    {p.phone ? ` · ${p.phone}` : ''}
                  </p>
                </div>
                {wa && (
                  <a
                    href={wa}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`WhatsApp de ${p.name}`}
                    className="w-9 h-9 rounded-full bg-[#1f1f1f] border border-[#333333] flex items-center justify-center text-[#ffd400]"
                  >
                    <MessageCircle className="w-4 h-4" />
                  </a>
                )}
                <button type="button" aria-label={`Editar ${p.name}`} onClick={() => startEdit(p)} className="w-9 h-9 rounded-full flex items-center justify-center text-[#a8a8a8]">
                  <Pencil className="w-4 h-4" />
                </button>
                <button type="button" aria-label={`Apagar ${p.name}`} onClick={() => setConfirmDelete(p)} className="w-9 h-9 rounded-full flex items-center justify-center text-[#a8a8a8]">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        onOpenChange={(o) => !o && setConfirmDelete(null)}
        title={`Apagar ${confirmDelete?.name || 'produtor'}?`}
        description="Ele sai da lista deste cliente. Os trabalhos que ele passou continuam mostrando o nome."
        confirmLabel="Apagar"
        onConfirm={doDelete}
        destructive
      />
    </div>
  );
}
