import './App.css';
import { RouterProvider } from 'react-router-dom';
import { LazyMotion, MotionConfig } from 'framer-motion';
import { router } from '@/routes';
import { Toaster as SonnerToaster } from 'sonner';
import { isSupabaseConfigured } from '@/lib/supabase';
import PwaLiveUpdater from '@/components/pwa/PwaLiveUpdater';
import { getAppTopBarOffset } from '@/lib/appTopBarOffset';

function ConfigMissingScreen() {
  return (
    <div className="min-h-screen bg-[#030712] text-white flex items-center justify-center p-6">
      <div className="max-w-md text-center space-y-4">
        <h1 className="text-xl font-bold text-[#ffd400]">Backstage Pro</h1>
        <p className="text-[#a8a8a8] text-sm">
          Configure <span className="text-[#ffd400]">VITE_SUPABASE_URL</span> e{' '}
          <span className="text-[#ffd400]">VITE_SUPABASE_ANON_KEY</span> na Vercel (Settings →
          Environment Variables) e faça redeploy.
        </p>
        <p className="text-[#888888] text-xs">Local: copie .env.example para .env.local</p>
      </div>
    </div>
  );
}

// Animações: o app abre só com o núcleo do framer-motion; os recursos (molas, arrastar, layoutId)
// chegam logo depois, em outro arquivo. `strict` acusa se alguém usar `motion` em vez de `m`.
const loadMotionFeatures = () => import('@/lib/motionFeatures').then((mod) => mod.default);

function App() {
  if (!isSupabaseConfigured) {
    return <ConfigMissingScreen />;
  }

  return (
    // "Menos movimento" do celular vale em todas as telas, inclusive login e link de fechamento.
    <LazyMotion features={loadMotionFeatures} strict>
    <MotionConfig reducedMotion="user">
      <RouterProvider router={router} useTransitions={false} />
      <PwaLiveUpdater />
      <SonnerToaster
        position="top-center"
        closeButton
        style={{ top: getAppTopBarOffset() }}
        offset={8}
        toastOptions={{
          unstyled: true,
          classNames: {
            toast: 'bg-transparent border-0 shadow-none p-0 w-full flex justify-center',
          },
        }}
      />
    </MotionConfig>
    </LazyMotion>
  );
}

export default App;
