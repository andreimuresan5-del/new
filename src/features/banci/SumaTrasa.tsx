// De unde vine suma trasă din linia ING, scris în clar sub cifră.
//
// Cifra asta a fost scrisă de mână până pe 10 dec 2026 și îmbătrânea tăcut.
// Acum vine automat, pe două căi diferite — iar care din ele a fost folosită
// schimbă cât de mult te poți baza pe ea, deci se spune de fiecare dată.

import type { SumaTrasa } from './api'
import { scurtRon } from '../cfo/Casete'

function zs(zi: string): string {
  return zi.split('-').reverse().join('.')
}

export function SumaTrasaText({ t }: { t: SumaTrasa }) {
  if (t.seIncarca) return null

  if (t.valoare == null) {
    return <>Suma trasă din linia ING: fără date încă.</>
  }

  const cifra = `${scurtRon(t.valoare)} lei`

  if (t.sursa === 'sold') {
    return (
      <>
        Suma trasă din linia ING: <span className="cifre font-medium text-[var(--text)]">{cifra}</span>,
        calculată din sold ({t.limita != null ? `limita ${scurtRon(t.limita)}` : 'limita'} −{' '}
        {t.sold != null ? `soldul ING ${scurtRon(t.sold)}` : 'soldul ING'}). Cifra agentului
        lipsește sau e mai veche decât ultima sincronizare a băncii.
      </>
    )
  }

  return (
    <>
      Suma trasă din linia ING: <span className="cifre font-medium text-[var(--text)]">{cifra}</span>,
      din raportul agentului pentru {t.zi ? zs(t.zi) : '—'}
      {t.zile != null && (t.zile === 0 ? ' · azi' : ` · acum ${t.zile} ${t.zile === 1 ? 'zi' : 'zile'}`)}.
      {t.veche && ' Are mai mult de două zile: dacă linia s-a mai tras între timp, fondurile proprii sunt greșite cu exact atât.'}
    </>
  )
}
