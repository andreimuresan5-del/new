import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import './index.css'
// fonturile story-ului cu meniul zilei (desenat pe canvas), incluse în aplicație
import '@fontsource/fraunces/400-italic.css'
import '@fontsource/fraunces/500.css'
import '@fontsource/fraunces/600.css'
import '@fontsource/inter/500.css'
import '@fontsource/inter/600.css'
import '@fontsource/inter/700.css'
import App from './App.tsx'
import { AuthProvider } from './features/auth/AuthContext'

// Versiunea nouă intră singură.
//
// Service worker-ul ține paginile în memoria telefonului, ca să meargă și
// fără net. Partea proastă: după o publicare, telefonul rămâne pe versiunea
// veche până când toate filele se închid. S-a întâmplat de trei ori — eu
// publicam, Andrei dădea refresh de două ori și vedea tot ce era înainte.
//
// Noul service worker preia controlul imediat (skipWaiting + clientsClaim din
// workbox). Când preia, `controllerchange` se declanșează și reîncărcăm pagina
// o singură dată, ca să se vadă fișierele noi. Fără asta, pagina rămâne cu
// codul vechi deja încărcat în memorie, oricâte refresh-uri ar primi.
if ('serviceWorker' in navigator) {
  // Doar dacă exista deja un service worker când s-a deschis pagina. La prima
  // vizită, primul service worker preia tot controlul — acolo n-avem ce
  // reîncărca, fișierele din pagină sunt deja cele noi.
  const aveaUnul = !!navigator.serviceWorker.controller
  let reincarcat = false
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!aveaUnul || reincarcat) return
    reincarcat = true
    window.location.reload()
  })
}

const queryClient = new QueryClient()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <App />
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)
