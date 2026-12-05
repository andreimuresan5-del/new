import { Navigate, Route, Routes, useSearchParams } from 'react-router-dom'
import { Layout } from './components/Layout'
import { useAuth } from './features/auth/AuthContext'
import { PinLoginPage } from './features/auth/PinLoginPage'
import { SetPasswordPage } from './features/auth/SetPasswordPage'
import { ProtectedRoute } from './features/auth/ProtectedRoute'
import { BancaPage } from './features/banca/BancaPage'
import { AlertePage } from './features/cfo/AlertePage'
import { RapoartePage } from './features/cfo/RapoartePage'
import { RecomandariPage } from './features/cfo/RecomandariPage'
import { ReguliPage } from './features/cfo/ReguliPage'
import { CompetitorFeedPage } from './features/competitors/CompetitorFeedPage'
import { CompetitorSettingsPage } from './features/competitors/CompetitorSettingsPage'
import { MarketingPage } from './features/marketing/MarketingPage'
import { OwnerDashboardPage } from './features/dashboard/OwnerDashboardPage'

function Home() {
  const { profile } = useAuth()
  const [params] = useSearchParams()

  // Întoarcerea de la bancă aterizează pe rădăcină, pentru că aia e adresa
  // înregistrată la Enable Banking. O trimitem mai departe la pagina de bănci,
  // care știe ce să facă cu ea.
  if (params.get('code') && params.get('state')) {
    return <Navigate to={`/banca?${params.toString()}`} replace />
  }

  if (profile?.role === 'owner') return <OwnerDashboardPage />
  // Orice alt rol rămas în sistem vede doar ce-i al lui. Producția se operează în
  // Symbai, nu mai există aici.
  if (profile?.role === 'marketing') return <Navigate to="/marketing" replace />
  return <Navigate to="/marketing" replace />
}

function App() {
  return (
    <Routes>
      <Route path="/login" element={<PinLoginPage />} />
      <Route path="/setare-parola" element={<SetPasswordPage />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<Layout />}>
          <Route path="/" element={<Home />} />

          {/* Rolul `marketing` vede DOAR pagina Marketing. */}
          <Route element={<ProtectedRoute allowedRoles={['owner', 'marketing']} />}>
            <Route path="/marketing" element={<MarketingPage />} />
          </Route>

          {/* Banii și concurența: numai administratorii. */}
          <Route element={<ProtectedRoute allowedRoles={['owner']} />}>
            <Route path="/banca" element={<BancaPage />} />
            <Route path="/alerte" element={<AlertePage />} />
            <Route path="/recomandari" element={<RecomandariPage />} />
            <Route path="/rapoarte" element={<RapoartePage />} />
            <Route path="/reguli" element={<ReguliPage />} />
            <Route path="/concurenta" element={<CompetitorFeedPage />} />
            <Route path="/concurenta/setari" element={<CompetitorSettingsPage />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default App
