import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// HashRouter, nu BrowserRouter: pagina publicată e găzduită static, nu are
// server care să rescrie /recipes, /production etc. către index.html.
import { HashRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import '../src/index.css'
import App from '../src/App.tsx'
import { AuthProvider } from '../src/features/auth/AuthContext'

const queryClient = new QueryClient()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <HashRouter>
        <AuthProvider>
          <App />
        </AuthProvider>
      </HashRouter>
    </QueryClientProvider>
  </StrictMode>,
)
