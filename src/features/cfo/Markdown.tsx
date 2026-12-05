// Afișarea rapoartelor agentului.
//
// Nu folosim o bibliotecă de markdown și nu punem HTML brut în pagină:
// textul vine de la un agent, iar `dangerouslySetInnerHTML` ar transforma orice
// greșeală a lui într-o problemă de securitate. Acoperim doar ce scrie el
// efectiv — titluri, liste, tabele, îngroșat — și restul rămâne text simplu.

import type { ReactNode } from 'react'

function inline(text: string, key: number): ReactNode {
  // **îngroșat** — singura formatare din text pe care o interpretăm
  const parts = text.split(/(\*\*[^*]+\*\*)/g)
  return (
    <span key={key}>
      {parts.map((p, i) =>
        p.startsWith('**') && p.endsWith('**')
          ? <strong key={i} className="font-semibold text-gray-900">{p.slice(2, -2)}</strong>
          : <span key={i}>{p}</span>,
      )}
    </span>
  )
}

function Tabel({ randuri }: { randuri: string[] }) {
  const celule = (r: string) => r.replace(/^\||\|$/g, '').split('|').map((c) => c.trim())
  const [cap, ...rest] = randuri
  // rândul de separare (|---|---|) nu se afișează
  const corp = rest.filter((r) => !/^\|?[\s:|-]+\|?$/.test(r))

  return (
    <div className="my-3 overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr>
            {celule(cap).map((c, i) => (
              <th key={i} className="border-b border-gray-200 px-2 py-1.5 text-left font-medium text-gray-500">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {corp.map((r, ri) => (
            <tr key={ri}>
              {celule(r).map((c, ci) => (
                <td key={ci} className="border-b border-gray-100 px-2 py-1.5 align-top text-gray-700">
                  {inline(c, ci)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function Markdown({ text }: { text: string }) {
  const linii = text.replace(/\r\n/g, '\n').split('\n')
  const out: ReactNode[] = []

  let listaBullet: string[] = []
  let listaNum: string[] = []
  let tabel: string[] = []

  const inchideListe = () => {
    if (listaBullet.length) {
      out.push(
        <ul key={`ul${out.length}`} className="my-2 list-disc space-y-1 pl-5 text-sm text-gray-700">
          {listaBullet.map((l, i) => <li key={i}>{inline(l, i)}</li>)}
        </ul>,
      )
      listaBullet = []
    }
    if (listaNum.length) {
      out.push(
        <ol key={`ol${out.length}`} className="my-2 list-decimal space-y-1 pl-5 text-sm text-gray-700">
          {listaNum.map((l, i) => <li key={i}>{inline(l, i)}</li>)}
        </ol>,
      )
      listaNum = []
    }
    if (tabel.length) {
      out.push(<Tabel key={`t${out.length}`} randuri={tabel} />)
      tabel = []
    }
  }

  for (const linie of linii) {
    const l = linie.trimEnd()

    if (l.startsWith('|') && l.includes('|', 1)) { tabel.push(l); continue }
    if (tabel.length) inchideListe()

    const h = /^(#{1,4})\s+(.*)$/.exec(l)
    if (h) {
      inchideListe()
      const nivel = h[1].length
      const cls = nivel <= 2
        ? 'mt-5 mb-2 text-base font-semibold text-gray-900'
        : 'mt-4 mb-1 text-sm font-semibold text-gray-900'
      out.push(<p key={out.length} className={cls}>{inline(h[2], 0)}</p>)
      continue
    }

    const b = /^[-*]\s+(.*)$/.exec(l)
    if (b) { if (listaNum.length) inchideListe(); listaBullet.push(b[1]); continue }

    const n = /^\d+[.)]\s+(.*)$/.exec(l)
    if (n) { if (listaBullet.length) inchideListe(); listaNum.push(n[1]); continue }

    if (l.trim() === '') { inchideListe(); continue }

    inchideListe()
    out.push(<p key={out.length} className="my-2 text-sm leading-relaxed text-gray-700">{inline(l, 0)}</p>)
  }

  inchideListe()
  return <div>{out}</div>
}
