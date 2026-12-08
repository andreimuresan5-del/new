import { Navigate, Route, Routes, useSearchParams } from 'react-router-dom'
import { Layout, MaiMultPage } from './components/Layout'
import { useAuth } from './features/auth/AuthContext'
import { PinLoginPage } from './features/auth/PinLoginPage'
import { SetPasswordPage } from './features/auth/SetPasswordPage'
import { ProtectedRoute } from './features/auth/ProtectedRoute'
import { BanciNivel1, BanciNivel2Conturi, BanciNivel2Registre, BanciNivel3 } from './features/banci/BanciPage'
import { DeciziiPage } from './features/cfo/DeciziiPage'
import { RaportPage } from './features/cfo/RaportPage'
import { RapoartePage } from './features/cfo/RapoartePage'
import { ReguliPage } from './features/cfo/ReguliPage'
import { MarketingPage } from './features/marketing/MarketingPage'
import { AcasaPage } from './features/dashboard/AcasaPage'
import { TintePage } from './features/metrici/TintePage'
import { IndicatorPage } from './features/metrici/IndicatorPage'
import { RegistruPage } from './features/trezorerie/RegistruPage'
import { VanzariPage } from './features/vanzari/VanzariPage'
import { MeniulZileiPage } from './features/meniulzilei/MeniulZileiPage'
import { StocuriPage } from './features/stocuri/StocuriPage'
import { FurnizoriPage } from './features/furnizori/FurnizoriPage'

function Home() {
  const { profile, recuperare } = useAuth()
  const [params] = useSearchParams()

  // Venit pe un link de resetare: întâi parola, apoi tabloul.
  if (recuperare) return <Navigate to="/setare-parola" replace />

  // Întoarcerea de la bancă aterizează pe rădăcină, pentru că aia e adresa
  // înregistrată la Enable Banking. O trimitem mai departe la pagina de bănci,
  // care știe ce să facă cu ea.
  //
  // Se trimite ORICE întoarcere, nu doar cea reușită. Până pe 8 dec 2026 se
  // cerea `code` ȘI `state`: dacă banca întorcea o eroare, sau se întorcea
  // fără cod, condiția cădea și omul ateriza pe Acasă ca și cum n-ar fi făcut
  // nimic. Așa a arătat BRD — „nu merge", fără niciun mesaj, nicăieri.
  if (params.get('state') || params.get('error')) {
    return <Navigate to={`/banca/conturi?${params.toString()}`} replace />
  }

  if (profile?.role === 'owner') return <AcasaPage />
  // Orice alt rol rămas în sistem vede doar ce-i al lui. Producția se operează în
  // Symbai, nu mai există aici.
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

          {/* Marketingul e al Biancăi. Administratorii nu-l au în tablou:
              tabloul lor e pentru decizii, nu pentru lucrul altcuiva. */}
          <Route element={<ProtectedRoute allowedRoles={['marketing']} />}>
            <Route path="/marketing" element={<MarketingPage />} />
          </Route>

          {/* Banii și cifrele: numai administratorii. */}
          <Route element={<ProtectedRoute allowedRoles={['owner']} />}>
            <Route path="/vanzari" element={<VanzariPage />} />
            <Route path="/meniul-zilei" element={<MeniulZileiPage />} />
            <Route path="/stocuri" element={<StocuriPage />} />
            <Route path="/furnizori" element={<FurnizoriPage />} />
            <Route path="/banca" element={<BanciNivel1 />} />
            <Route path="/banca/conturi" element={<BanciNivel2Conturi />} />
            <Route path="/banca/conturi/:banca" element={<BanciNivel3 />} />
            <Route path="/banca/cash" element={<BanciNivel2Registre registru="casa" />} />
            <Route path="/banca/avansuri" element={<BanciNivel2Registre registru="avansuri" />} />
            <Route path="/registru/:registru" element={<RegistruPage />} />
            <Route path="/decizii" element={<DeciziiPage />} />
            <Route path="/rapoarte" element={<RapoartePage />} />
            <Route path="/rapoarte/:id" element={<RaportPage />} />
            <Route path="/indicator/:metric" element={<IndicatorPage />} />
            <Route path="/tinte" element={<TintePage />} />
            <Route path="/reguli" element={<ReguliPage />} />
            <Route path="/mai-mult" element={<MaiMultPage />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default App
