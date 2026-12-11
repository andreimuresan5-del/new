// De unde vine suma trasă din linia ING, scris în clar sub cifră.
//
// Cifra a fost scrisă de mână până pe 10 dec 2026 și îmbătrânea tăcut. Pe 11
// dec a mai căzut o cale: deducerea din sold (limită − XPCD), care dădea o
// sumă trasă prea mare, fiindcă XPCD-ul scade deja plăți programate și
// autorizări de card nedecontate. A rămas o singură sursă, metricul
// agentului — iar când el lipsește, se spune pe față că nu știm.

import type { SumaTrasa } from './api'
import { scurtRon } from '../cfo/Casete'

function zs(zi: string): string {
  return zi.split('-').reverse().join('.')
}

export function SumaTrasaText({ t }: { t: SumaTrasa }) {
  if (t.seIncarca) return null

  if (t.valoare == null) {
    return (
      <>
        Suma trasă din linia ING: <strong>necunoscută</strong>. Agentul n-a trimis încă
        cifra zilei (<code>credit_line_drawn</code>), iar din soldul ING nu se poate
        deduce: el scade deja plăți programate și autorizări de card nedecontate.
      </>
    )
  }

  return (
    <>
      Suma trasă din linia ING:{' '}
      <span className="cifre font-medium text-[var(--text)]">{scurtRon(t.valoare)} lei</span>
      {t.disponibil != null && (
        <>, disponibil <span className="cifre font-medium text-[var(--text)]">{scurtRon(t.disponibil)} lei</span></>
      )}
      , din raportul agentului pentru {t.zi ? zs(t.zi) : '—'}
      {t.zile != null && (t.zile === 0 ? ' · azi' : ` · acum ${t.zile} ${t.zile === 1 ? 'zi' : 'zile'}`)}.
      {t.veche && ' Are mai mult de două zile: dacă linia s-a mai tras între timp, cifra e depășită.'}
    </>
  )
}
