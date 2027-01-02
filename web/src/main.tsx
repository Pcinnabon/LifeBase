import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './app.css'
import App from './App.tsx'
import { followSignOutElsewhere, persistOptions } from './api/persist'
import { createQueryClient } from './api/queryClient'
import { initI18n } from './i18n'
import { SiteBoundary } from './layout/Broken'
import { hasForeignDesktopView } from './lib/desktopView'
import { reloadPage } from './lib/reload'

const root = document.getElementById('root')
if (!root) {
  throw new Error('Element #root is missing in index.html')
}

if (hasForeignDesktopView()) {
  reloadPage()
} else {
  start(root)
}

function start(container: HTMLElement) {
  const queryClient = createQueryClient()
  followSignOutElsewhere(queryClient)

  // Translations are bundled with the app, so this resolves at once.
  void initI18n().then(() => {
    createRoot(container).render(
      <StrictMode>
        {/* Restores the data saved on the device first (offline reading), then keeps
            saving it as it changes. */}
        <PersistQueryClientProvider
          client={queryClient}
          persistOptions={persistOptions()}
        >
          <SiteBoundary>
            <App />
          </SiteBoundary>
        </PersistQueryClientProvider>
      </StrictMode>,
    )
  })
}
