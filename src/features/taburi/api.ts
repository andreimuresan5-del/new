// Casetele agentului, grupate pe taburi.
//
// Un tab arată cea mai recentă casetă cu fiecare id. Rapoartele vechi rămân
// întregi în /rapoarte; aici interesează starea de acum, nu istoria scrisului.

import { useMemo } from 'react'
import { useReports, type Caseta, type Report, type TabCaseta } from '../cfo/api'
import { tabulCasetei } from './config'

export interface CasetaDeTab {
  caseta: Caseta
  tab: TabCaseta
  raport: Report
}

export function useCaseteDupaTab() {
  const { data, isLoading } = useReports()

  const peTab = useMemo(() => {
    const ultimaPeId = new Map<string, CasetaDeTab>()
    // Rapoartele vin ordonate descrescător după perioadă; prima casetă cu un id
    // e deci cea mai recentă.
    for (const r of data ?? []) {
      for (const c of r.cards ?? []) {
        if (ultimaPeId.has(c.id)) continue
        ultimaPeId.set(c.id, { caseta: c, tab: tabulCasetei(c), raport: r })
      }
    }
    const grupat = new Map<TabCaseta, CasetaDeTab[]>()
    for (const x of ultimaPeId.values()) {
      const lista = grupat.get(x.tab) ?? []
      lista.push(x)
      grupat.set(x.tab, lista)
    }
    return grupat
  }, [data])

  return { peTab, isLoading }
}
