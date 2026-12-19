// Răspunsurile la întrebările din raport: cum se scrie ce s-a decis, și cum se
// scrie ce n-a mers.
//
// Modul pur, ca să poată fi probat. De ce există: pe 19 dec 2026, butoanele
// Da/Nu nu salvau nimic de când fuseseră puse. Mutația arunca eroarea (42P10,
// de la un index unic parțial, pe care `on conflict` nu-l poate deduce), dar
// niciun ecran n-o arăta — butonul rămânea exact ca înainte. Trei săptămâni în
// care agentul a tot repus aceleași întrebări fiindcă nu primea răspuns, și
// nimeni n-avea de unde ști de ce.
//
// Morala, scrisă aici ca să nu se piardă: o scriere care poate cădea trebuie să
// aibă un loc pe ecran unde să scrie că a căzut. Altfel tăcerea se citește ca
// reușită.

export interface RaspunsDat {
  decision: 'approved' | 'rejected'
  decided_by: string
  created_at: string
}

const data = new Intl.DateTimeFormat('ro-RO', {
  timeZone: 'Europe/Bucharest', day: '2-digit', month: '2-digit',
  hour: '2-digit', minute: '2-digit',
})

/** „Da · andrei · 19.12, 14:32" — ce s-a ales, cine a ales, când. */
export function textRaspuns(d: RaspunsDat): string {
  const cand = Number.isNaN(Date.parse(d.created_at))
    ? null
    : data.format(new Date(d.created_at)).replace(', ', ', ')
  return [
    d.decision === 'approved' ? 'Da' : 'Nu',
    d.decided_by,
    cand,
  ].filter(Boolean).join(' · ')
}

interface EroareBaza {
  code?: string
  message?: string
  details?: string
}

// Mesajul scurt de pe ecran. Codul brut rămâne în el, la coadă: pentru om
// „nu s-a putut salva" e destul, dar fără cod nimeni nu poate repara nimic.
export function mesajEroare(e: unknown): string {
  if (!e) return ''
  const err = e as EroareBaza

  // Fără rețea, `fetch` cade înainte să existe vreun cod.
  const text = err.message ?? String(e)
  if (/fetch failed|NetworkError|Failed to fetch/i.test(text)) {
    return 'Nu s-a putut salva: nu există legătură cu serverul. Încearcă din nou.'
  }

  switch (err.code) {
    case '42P10':
      // Exact bug-ul reparat în migrarea 20261219000001. Dacă reapare, a
      // dispărut indexul — nu e ceva ce poate rezolva cel care apasă butonul.
      return 'Nu s-a putut salva: baza refuză suprascrierea răspunsului (42P10, lipsește indexul unic). Spune-i lui Andrei.'
    case '42501':
      return 'Nu s-a putut salva: contul tău n-are dreptul să răspundă la întrebările din raport (42501). Doar Andrei și Alex pot.'
    case '23505':
      return 'Nu s-a putut salva: există deja un răspuns la întrebarea asta (23505). Reîncarcă pagina.'
    case '23503':
      return 'Nu s-a putut salva: raportul la care e legată întrebarea nu mai există (23503). Reîncarcă pagina.'
    case 'PGRST301':
    case '401':
      return 'Sesiunea a expirat. Intră din nou cu PIN-ul și încearcă iar.'
    default:
      return `Nu s-a putut salva: ${text}${err.code ? ` (${err.code})` : ''}`
  }
}
