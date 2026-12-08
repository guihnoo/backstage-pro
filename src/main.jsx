import { loadMotionFeatures } from '@/lib/loadMotionFeatures'
import ReactDOM from 'react-dom/client'
import App from '@/App.jsx'
import ErrorBoundary from '@/components/ErrorBoundary'
import { patchHistoryNotifications } from '@/lib/patchHistory'
// Fontes servidas pelo próprio app (conselho, 02/12/2026): abrem sem internet e não dependem do Google.
import '@fontsource/anton/latin-400.css'
import '@fontsource/space-mono/latin-400.css'
import '@fontsource/space-mono/latin-700.css'
import '@fontsource/archivo/latin-400.css'
import '@fontsource/archivo/latin-600.css'
import '@fontsource/archivo/latin-700.css'
import '@fontsource/archivo/latin-800.css'
import '@/index.css'

// Primeiro pedido do app: os recursos de animação chegam antes das telas (ver o arquivo).
loadMotionFeatures()
patchHistoryNotifications()

ReactDOM.createRoot(document.getElementById('root')).render(
    <ErrorBoundary>
        <App />
    </ErrorBoundary>
) 