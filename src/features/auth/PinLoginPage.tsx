import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from './AuthContext'
import { supabase } from '../../lib/supabaseClient'

const PIN_LENGTH = 6

// Adresa pe care se întoarce linkul din email. Constantă, nu `window.location`:
// altfel, deschis de pe o adresă de previzualizare, linkul duce înapoi acolo.
const ADRESA_APLICATIEI =
  (import.meta.env.VITE_APP_URL as string | undefined) ?? 'https://astur-cp.vercel.app'

function EmailLoginForm({ onBack }: { onBack?: () => void }) {
  const { signInWithEmail } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [trimis, setTrimis] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    const { error } = await signInWithEmail(email, password)
    setSubmitting(false)
    setError(error)
  }

  // Fără asta, o parolă uitată însemna să ceară cineva altcuiva s-o reseteze
  // din baza de date. Linkul duce la /setare-parola și ține 24 de ore.
  async function resetez() {
    if (!email.trim()) { setError('Scrie întâi adresa de email.'); return }
    setSubmitting(true)
    setError(null)
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${ADRESA_APLICATIEI}/setare-parola`,
    })
    setSubmitting(false)
    if (error) setError(error.message)
    else setTrimis(true)
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="w-full max-w-xs space-y-3">
      <input
        type="email"
        required
        autoComplete="email"
        placeholder="Email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        className="w-full rounded-md border border-[var(--linie-tare)] px-3 py-2"
      />
      <input
        type="password"
        required
        autoComplete="current-password"
        placeholder="Parolă"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        className="w-full rounded-md border border-[var(--linie-tare)] px-3 py-2"
      />
      {error && <p className="text-sm font-medium text-[var(--grav-text)]">{error}</p>}
      <button type="submit" disabled={submitting} className="w-full rounded-md bg-[var(--accent)] py-2 font-medium text-white disabled:opacity-50">
        {submitting ? 'Se verifică...' : 'Intră'}
      </button>
      {trimis ? (
        <p className="text-center text-sm text-[var(--text-2)]">
          Ți-am trimis un link pe {email}. Ține 24 de ore. Dacă nu ajunge în câteva
          minute, caută și în Spam.
        </p>
      ) : (
        <button
          type="button"
          disabled={submitting}
          onClick={() => void resetez()}
          className="w-full text-sm text-[var(--text-3)] underline underline-offset-4 disabled:opacity-50"
        >
          Am uitat parola
        </button>
      )}
      {onBack && (
        <button type="button" onClick={onBack} className="w-full text-sm text-[var(--text-3)]">
          Intră cu PIN
        </button>
      )}
    </form>
  )
}

export function PinLoginPage() {
  const { session, signInWithPin } = useAuth()
  // Online (VITE_LOGIN_MODE=email) logarea e doar cu email; local rămâne PIN-ul pentru bucătărie.
  const emailOnly = import.meta.env.VITE_LOGIN_MODE === 'email'
  const [useEmail, setUseEmail] = useState(emailOnly)
  const [pin, setPin] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  if (session) return <Navigate to="/" replace />

  if (useEmail) {
    return (
      <div className="flex min-h-svh flex-col items-center justify-center gap-8 bg-[var(--fundal)] px-4">
        <h1 className="text-2xl font-semibold text-[var(--text)]">Control Producție</h1>
        <EmailLoginForm onBack={emailOnly ? undefined : () => setUseEmail(false)} />
      </div>
    )
  }

  async function submit(nextPin: string) {
    setSubmitting(true)
    setError(null)
    const { error } = await signInWithPin(nextPin)
    setSubmitting(false)
    if (error) {
      setError(error)
      setPin('')
    }
  }

  function press(digit: string) {
    if (submitting || pin.length >= PIN_LENGTH) return
    const next = pin + digit
    setPin(next)
    setError(null)
    if (next.length === PIN_LENGTH) void submit(next)
  }

  function backspace() {
    setPin((p) => p.slice(0, -1))
    setError(null)
  }

  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-8 bg-[var(--fundal)] px-4">
      <div className="text-center">
        <h1 className="text-2xl font-semibold text-[var(--text)]">Control Producție</h1>
        <p className="mt-1 text-[var(--text-3)]">Introdu codul PIN</p>
      </div>

      <div className="flex gap-3" aria-live="polite">
        {Array.from({ length: PIN_LENGTH }).map((_, i) => (
          <div
            key={i}
            className={`h-4 w-4 rounded-full border-2 ${
              i < pin.length ? 'border-[var(--accent)] bg-[var(--accent)]' : 'border-[var(--linie-tare)]'
            }`}
          />
        ))}
      </div>

      {error && <p className="text-sm font-medium text-[var(--grav-text)]">{error}</p>}
      {submitting && <p className="text-sm text-[var(--text-3)]">Se verifică...</p>}

      <div className="grid grid-cols-3 gap-4">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => press(d)}
            disabled={submitting}
            className="h-16 w-16 rounded-full bg-white text-xl font-medium text-[var(--text)] shadow active:bg-black/[0.05] disabled:opacity-50"
          >
            {d}
          </button>
        ))}
        <button
          type="button"
          onClick={backspace}
          disabled={submitting}
          className="h-16 w-16 rounded-full text-sm font-medium text-[var(--text-3)] active:bg-black/[0.05] disabled:opacity-50"
        >
          Șterge
        </button>
        <button
          type="button"
          onClick={() => press('0')}
          disabled={submitting}
          className="h-16 w-16 rounded-full bg-white text-xl font-medium text-[var(--text)] shadow active:bg-black/[0.05] disabled:opacity-50"
        >
          0
        </button>
      </div>

      <button type="button" onClick={() => setUseEmail(true)} className="text-sm text-[var(--text-3)]">
        Intră cu email și parolă
      </button>
    </div>
  )
}
