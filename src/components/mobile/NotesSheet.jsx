import { useState, useEffect } from 'react';
import { m as motion, AnimatePresence } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import { X, FileText, Save } from 'lucide-react';
import { useAppScrollLock } from '@/lib/useAppScrollLock';
import { useCategoryTheme } from '@/lib/useCategoryTheme';
import { useSeedOnOpen } from '@/lib/formSeed';

export default function NotesSheet({ 
  event,
  client,
  isOpen, 
  onClose,
  onSave
}) {
  const [notes, setNotes] = useState('');
  const { primaryHex } = useCategoryTheme();
  useAppScrollLock(isOpen);

  // Só ao abrir: recarregar o trabalho não apaga a anotação que está sendo escrita.
  useSeedOnOpen(isOpen && event ? event.id || 'sem-id' : null, () => {
    setNotes(event.observacoes_md || '');
  });

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const handleSave = () => {
    onSave({ observacoes_md: notes });
  };

  const overlayVariants = {
    hidden: { opacity: 0 },
    visible: { opacity: 1 },
    exit: { opacity: 0 }
  };

  const sheetVariants = {
    hidden: { 
      opacity: 0, 
      y: '100%',
      scale: 0.95
    },
    visible: { 
      opacity: 1, 
      y: 0,
      scale: 1,
      transition: {
        type: "spring",
        damping: 25,
        stiffness: 500
      }
    },
    exit: { 
      opacity: 0, 
      y: '100%',
      scale: 0.95,
      transition: {
        duration: 0.2
      }
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[95] flex items-end sm:items-center sm:justify-center p-0 sm:p-4">
          {/* Overlay */}
          <motion.div
            variants={overlayVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={onClose}
          />

          {/* Bottom Sheet */}
          <motion.div
            variants={sheetVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="relative w-full sm:w-auto sm:min-w-[420px] sm:max-w-[500px] bg-[#161616] rounded-t-3xl sm:rounded-2xl border-t sm:border border-[#2a2a2a] shadow-2xl max-h-[90dvh] flex flex-col overflow-hidden bp-focus-scope"
          >
            {/* Handle (mobile) */}
            <div className="flex justify-center pt-3 pb-2 sm:hidden flex-shrink-0">
              <div className="w-12 h-1.5 bg-[#333333] rounded-full" />
            </div>

            {/* Header - Fixed */}
            <div className="flex items-center justify-between px-4 py-3 sm:p-6 border-b border-[#2a2a2a] flex-shrink-0 bg-[#161616]">
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <FileText className="w-5 h-5 bp-text-primary flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <h3 className="text-lg font-bold text-white truncate">
                    Observações
                  </h3>
                  <p className="text-sm text-[#a8a8a8] truncate">{event?.title}</p>
                </div>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={onClose}
                className="text-[#a8a8a8] hover:text-white flex-shrink-0 h-9 w-9"
                aria-label="Fechar"
              >
                <X className="w-5 h-5" />
              </Button>
            </div>

            {/* Scrollable Content */}
            <ScrollArea fill>
              <div className="p-4 sm:p-6 space-y-5 pb-safe">
                {/* Informações do Evento */}
                <div className="p-4 bg-[#1f1f1f] rounded-lg border border-[#2a2a2a]">
                  <h4 className="font-medium text-white mb-1 truncate text-sm">{event?.title}</h4>
                  <p className="text-xs text-[#a8a8a8] truncate">{client?.name}</p>
                </div>

                {/* Campo de Observações */}
                <div className="space-y-2">
                  <Label htmlFor="notes-content">
                    Anotações do Evento (Suporta Markdown)
                  </Label>
                  <Textarea
                    id="notes-content"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Digite suas observações sobre o evento aqui...&#10;&#10;Você pode usar Markdown:&#10;- **negrito**&#10;- *itálico*&#10;- # Títulos&#10;- Links, listas, etc."
                    className="min-h-[280px] resize-none"
                  />
                  <p className="text-xs text-[#888888]">
                    {notes.length} caracteres
                  </p>
                </div>

                {/* Dica de Markdown */}
                <div className="p-3 bg-[#ffd400]/20 border border-[#ffd400]/50 rounded-lg">
                  <p className="text-xs text-[#ffd400]">
                    💡 <strong>Dica:</strong> Use Markdown para formatar suas anotações. Isso será renderizado quando você visualizar os detalhes do evento.
                  </p>
                </div>
              </div>
            </ScrollArea>

            {/* Footer - Fixed */}
            <div className="flex gap-3 p-4 sm:p-6 border-t border-[#2a2a2a] flex-shrink-0 bg-[#161616] pb-safe">
              <Button
                variant="outline"
                onClick={onClose}
                className="flex-1 bg-[#1f1f1f] border-[#2a2a2a] h-12 text-base"
              >
                Cancelar
              </Button>
              <Button
                onClick={handleSave}
                className="flex-1 h-12 text-base font-semibold text-white hover:opacity-90"
                style={{ backgroundColor: primaryHex }}
              >
                <Save className="w-4 h-4 mr-2" />
                Salvar
              </Button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}