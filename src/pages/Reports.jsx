import {
  useState,
  useMemo,
  useCallback,
  useEffect,
  lazy,
  Suspense,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { m as motion } from 'framer-motion';

import { buildWorkByEvent } from '@/lib/financeMetrics';

import { useEvents } from '@/lib/useEvents';
import { useClients } from '@/lib/useClients';
import { useDailyWork } from '@/lib/useDailyWork';
import { useExpenses } from '@/lib/useExpenses';

import { AlertCircle } from 'lucide-react';
import { useFinancialVisibility } from '@/components/context/FinancialVisibilityContext';
import appToast from '@/lib/appToast';
import { todayLocalISO } from '@/components/utils/dateUtils';
import { buildFinanceDashboard } from '@/lib/financeDashboard';
import { openFinanceReport } from '@/lib/financeDashboardExport';

// Component imports — charts/map/modais em lazy para reduzir chunk inicial
import AllAccessDinheiro from '@/components/reports/AllAccessDinheiro';
import { Skeleton } from '@/components/ui/skeleton';
import EmptyState from '@/components/layout/EmptyState';
import ConfirmDialog from '@/components/layout/ConfirmDialog';
// NeonPageShell removido na Entrega 4 All Access

import { usePullToRefresh } from '@/lib/usePullToRefresh';
import PullToRefreshIndicator from '@/components/layout/PullToRefreshIndicator';
import { enrichEventsWithClients } from '@/lib/eventDisplay';

import { useConnectivity } from '@/lib/offline/useConnectivity';
import { withChunkReload } from '@/lib/chunkReload';

const EventDetailModal = lazy(withChunkReload(() => import('@/components/calendar/EventDetailModal')));
const PaymentConfirmModal = lazy(withChunkReload(() => import('@/components/reports/PaymentConfirmModal')));
const EventForm = lazy(withChunkReload(() => import('@/components/calendar/EventForm')));
const NfTracker = lazy(withChunkReload(() => import('@/components/reports/NfTracker')));
const HoursReviewList = lazy(withChunkReload(() => import('@/components/reports/HoursReviewList')));
const IRSummary = lazy(withChunkReload(() => import('@/components/reports/IRSummary')));

function ChartBlockSkeleton({ className = 'h-64' }) {
  return <Skeleton className={`w-full rounded-lg ${className}`} />;
}

const ReportsSkeleton = () => (
  <div className="p-4 md:p-6 space-y-6">
    <div className="flex justify-between items-center">
      <Skeleton className="h-10 w-64" />
      <div className="flex gap-2">
        <Skeleton className="h-10 w-32" />
        <Skeleton className="h-10 w-40" />
      </div>
    </div>
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
      <Skeleton className="h-32 rounded-lg" />
      <Skeleton className="h-32 rounded-lg" />
      <Skeleton className="h-32 rounded-lg" />
      <Skeleton className="h-32 rounded-lg" />
    </div>
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <Skeleton className="h-64 rounded-lg" />
      <Skeleton className="h-64 rounded-lg" />
    </div>
    <Skeleton className="h-96 rounded-lg" />
  </div>
);


export default function ReportsPage() {
  const { events, loading: eventsLoading, error: eventsError, refetch: refetchEvents, delete: deleteEvent } = useEvents();
  const { clients, loading: clientsLoading, error: clientsError, refetch: refetchClients } = useClients();
  const { dailyWork, loading: dailyWorkLoading, error: dailyWorkError, refetch: refetchDailyWork } = useDailyWork();
  const { expenses, loading: expensesLoading, error: expensesError, refetch: refetchExpenses } = useExpenses();
  const { formatCurrency, isVisible } = useFinancialVisibility();
  const { offline } = useConnectivity();

  const data = useMemo(() => {
    const clientList = clients || [];
    return {
      events: enrichEventsWithClients(events || [], clientList),
      clients: clientList,
      dailyWork: dailyWork || [],
      expenses: expenses || [],
    };
  }, [events, clients, dailyWork, expenses]);

  const loading = useMemo(
    () => ({
      events: eventsLoading,
      clients: clientsLoading,
      dailyWork: dailyWorkLoading,
      expenses: expensesLoading,
    }),
    [eventsLoading, clientsLoading, dailyWorkLoading, expensesLoading]
  );

  const error = useMemo(
    () => ({
      events: eventsError,
      clients: clientsError,
      dailyWork: dailyWorkError,
      expenses: expensesError,
    }),
    [eventsError, clientsError, dailyWorkError, expensesError]
  );

  const refreshData = useCallback(async ({ silent = false } = {}) => {
    const opts = { silent };
    await Promise.all([
      refetchEvents(opts),
      refetchClients(opts),
      refetchDailyWork(opts),
      refetchExpenses(opts),
    ]);
  }, [refetchEvents, refetchClients, refetchDailyWork, refetchExpenses]);

  const pullRefreshReports = useCallback(async () => {
    await refreshData({ silent: true });
    appToast.success('Relatórios atualizados');
  }, [refreshData]);

  const { pullDistance, isRefreshing, threshold } = usePullToRefresh(pullRefreshReports);


  // O mapa ganhou tela propria (/mapa, "Mais > Mapa"); link antigo /reports#mapa vai para la.
  const routerLocation = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    if (routerLocation.hash === '#mapa') navigate('/mapa', { replace: true });
  }, [routerLocation.hash, navigate]);

  const workByEvent = useMemo(() => buildWorkByEvent(data.dailyWork), [data.dailyWork]);

  // State para o EventDetailModal e formulários de edição
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [payingEvent, setPayingEvent] = useState(null); // "Recebi" direto da lista A receber
  const [editingEvent, setEditingEvent] = useState(null);
  const [confirmDeleteEvent, setConfirmDeleteEvent] = useState(null);

  const eventsReady = !loading.events;
  const hasError = error.events || error.clients || error.dailyWork || error.expenses;
  const hasCachedData = (events?.length ?? 0) > 0 || (clients?.length ?? 0) > 0;
  const showBlockingError = hasError && !hasCachedData;


  // Handlers para KPIs clicáveis

  // Eventos do período filtrados por cliente (se houver filtro ativo)

  // Memo para filtrar a lista de eventos com base no clique do gráfico

  // Handlers para o EventDetailModal
  const handleEventEdit = () => {
    setEditingEvent(selectedEvent);
    setSelectedEvent(null);
  };

  const handleEventDuplicate = (event) => {
    setSelectedEvent(null);
    setEditingEvent({
      ...event,
      id: undefined,
      title: `Cópia — ${event.title}`,
      start_date: '',
      end_date: '',
      payment_status: 'unpaid',
      auto_hours_applied: false,
    });
    appToast.info('Preencha as novas datas para o evento duplicado');
  };

  const handleEventDelete = (eventId) => {
    setConfirmDeleteEvent(eventId);
  };

  const handleConfirmEventDelete = async () => {
    try {
      await deleteEvent(confirmDeleteEvent);
      appToast.success('Evento excluído com sucesso!');
      setSelectedEvent(null);
      refreshData();
    } catch (_e) {
      appToast.error('Erro ao excluir evento');
    } finally {
      setConfirmDeleteEvent(null);
    }
  };

  if (!eventsReady) {
    return <ReportsSkeleton />;
  }

  if (showBlockingError) {
    return (
      <div className="h-[60vh] flex items-center justify-center p-4">
        <EmptyState
          icon={AlertCircle}
          title="Não deu para carregar o Dinheiro"
          description={offline ? 'Você está sem internet e este aparelho ainda não guardou esses dados. Eles aparecem quando a conexão voltar.' : 'Confira a internet. Seus dados não foram perdidos.'}
          action={() => refreshData()}
          actionLabel="Tentar de novo"
        />
      </div>
    );
  }

  return (
    <div className="relative min-h-full overflow-x-clip bg-[#0a0a0a] text-white pb-24">
      <PullToRefreshIndicator
        pullDistance={pullDistance}
        isRefreshing={isRefreshing}
        threshold={threshold}
        primaryHex="#ffd400"
      />
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: 'easeOut' }}
        className="p-4 md:p-6 space-y-8 max-w-2xl xl:max-w-6xl mx-auto w-full min-w-0"
      >
        <AllAccessDinheiro
          events={data.events || []}
          clients={data.clients || []}
          expenses={data.expenses || []}
          formatCurrency={formatCurrency}
          isVisible={isVisible}
          onExportPdf={(monthKey) => {
            if (!isVisible) {
              appToast.info('Mostre os valores para exportar o relatório.');
              return;
            }
            try {
              openFinanceReport(buildFinanceDashboard({
                events: data.events,
                clients: data.clients,
                expenses: data.expenses,
                workByEvent,
                monthKey,
                today: todayLocalISO(),
              }));
            } catch (error) {
              appToast.error('Não foi possível abrir o relatório.', { description: error.message });
            }
          }}
          onOpenEvent={(ev) => setSelectedEvent(ev)}
          onMarkPaid={(ev) => setPayingEvent(ev)}
          workByEvent={workByEvent}
          initialTab={new URLSearchParams(routerLocation.search).get('aba')}
          // Funcoes que sumiram na troca de visual (20/10) e voltaram em 21/10.
          fiscalExtra={
            <Suspense fallback={<ChartBlockSkeleton className="h-64" />}>
              <NfTracker events={data.events} clients={data.clients} onOpenEvent={(ev) => setSelectedEvent(ev)} />
              <IRSummary events={data.events} expenses={data.expenses} work={data.dailyWork} />
            </Suspense>
          }
          analiseExtra={
            <Suspense fallback={<ChartBlockSkeleton className="h-64" />}>
              <HoursReviewList
                events={data.events}
                dailyWork={data.dailyWork}
                clients={data.clients}
                onOpenEvent={(ev) => setSelectedEvent(ev)}
              />
            </Suspense>
          }
        />
      </motion.div>

      {/* "Recebi": mesma janela de pagamento do app (com a regra das horas preenchidas) */}
      {payingEvent && (
        <Suspense fallback={null}>
          <PaymentConfirmModal
            event={payingEvent}
            client={data.clients.find((c) => c.id === payingEvent.client_id)}
            dailyWork={(data.dailyWork || []).filter((work) => work.event_id === payingEvent.id)}
            isOpen={!!payingEvent}
            onClose={() => setPayingEvent(null)}
            onSuccess={() => { setPayingEvent(null); refreshData({ silent: true }); }}
          />
        </Suspense>
      )}

      {/* Modal de detalhes do evento */}
      {selectedEvent && (
        <Suspense fallback={null}>
          <EventDetailModal
            event={selectedEvent}
            client={data.clients.find(c => c.id === selectedEvent.client_id)}
            onClose={() => setSelectedEvent(null)}
            onEdit={handleEventEdit}
            onDelete={handleEventDelete}
            onDuplicate={handleEventDuplicate}
            // So atualiza a tela: quem grava o pagamento e a janela do valor real.
            onMarkPaid={() => refreshData({ silent: true })}
          />
        </Suspense>
      )}

      {/* Form de edição de evento */}
      {editingEvent && (
        <Suspense fallback={null}>
          <EventForm
            isOpen={!!editingEvent}
            onClose={() => setEditingEvent(null)}
            event={editingEvent}
            clients={data.clients}
            onSuccess={() => { setEditingEvent(null); refreshData({ silent: true }); }}
          />
        </Suspense>
      )}

      <ConfirmDialog
        open={!!confirmDeleteEvent}
        onOpenChange={(open) => !open && setConfirmDeleteEvent(null)}
        title="Excluir evento?"
        description="Esta ação não pode ser desfeita."
        confirmLabel="Excluir"
        destructive
        onConfirm={handleConfirmEventDelete}
      />

    </div>
  );
}

