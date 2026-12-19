// Probe pe ce scrie sub o întrebare după ce se apasă Da sau Nu.
//
// Rulare:  npx tsx scripts/verifica_raspunsuri.ts

import { mesajEroare, textRaspuns } from '../src/features/cfo/raspunsuri'

let cazuri = 0
let cazute = 0

function e(ce: string, primit: unknown, asteptat: unknown) {
  cazuri++
  const a = JSON.stringify(primit)
  const b = JSON.stringify(asteptat)
  if (a !== b) {
    cazute++
    console.error(`  ✗ ${ce}\n      primit:   ${a}\n      așteptat: ${b}`)
  }
}

console.log('eticheta răspunsului')
// Ora e la București: un răspuns dat la 16:32 ora României nu trebuie să scrie
// 14:32 fiindcă în bază stă UTC.
e('da, cu cine și când',
  textRaspuns({ decision: 'approved', decided_by: 'andrei', created_at: '2026-12-19T14:32:00Z' }),
  'Da · andrei · 19.12, 16:32')
e('nu',
  textRaspuns({ decision: 'rejected', decided_by: 'alex', created_at: '2026-12-19T06:05:00Z' }),
  'Nu · alex · 19.12, 08:05')
// O dată stricată nu are voie să arunce: mai bine fără oră decât fără răspuns.
e('dată stricată → fără oră',
  textRaspuns({ decision: 'approved', decided_by: 'andrei', created_at: 'aiurea' }),
  'Da · andrei')

console.log('mesajul de eroare')
e('42P10 — indexul care lipsea',
  mesajEroare({ code: '42P10', message: 'there is no unique or exclusion constraint matching the ON CONFLICT specification' }),
  'Nu s-a putut salva: baza refuză suprascrierea răspunsului (42P10, lipsește indexul unic). Spune-i lui Andrei.')
e('42501 — fără drept',
  mesajEroare({ code: '42501', message: 'new row violates row-level security policy' }).includes('Doar Andrei și Alex'),
  true)
e('sesiune expirată',
  mesajEroare({ code: 'PGRST301', message: 'JWT expired' }).includes('PIN'), true)
e('fără rețea',
  mesajEroare({ message: 'TypeError: fetch failed' }).includes('legătură cu serverul'), true)
e('necunoscută — tot se vede, cu cod',
  mesajEroare({ code: '23502', message: 'null value in column "decided_by"' }),
  'Nu s-a putut salva: null value in column "decided_by" (23502)')
e('fără eroare, fără text', mesajEroare(null), '')

console.log(`\n${cazuri - cazute}/${cazuri} au trecut`)
if (cazute) process.exit(1)
