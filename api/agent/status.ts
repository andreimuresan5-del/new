// GET /api/agent/status
//
// Oglinda tabloului, pentru agent: ce a trimis, ce a ajuns unde, și ce lipsește.
//
// Rostul ei. Agentul scrie rapoarte „în orb": trimite 40 de casete și primește
// `saved.cards: 40`, dar nu știe dacă aplicația le AȘAZĂ pe toate, în ce tab
// ajung, sau dacă vreuna cade pe lângă ecran fiindcă id-ul nu e în nicio listă.
// Așa s-au pierdut `furnizori-termene-convenite` și `furnizori-vechime`: erau
// în bază de zile, nimeni nu le vedea, și nimic n-o spunea. Tot așa, metrica
// `food_cost_real` pentru 13.12 a ajuns două zile după caseta ei, iar graficul
// a stat gol fără ca cineva să afle.
//
// Ce întoarce:
//   1. rapoartele primite, pe feluri, cu perioada, ora și câte casete au;
//   2. fiecare casetă pe care o caută aplicația: dacă există, din ce raport
//      vine, din ce zi, și dacă e învechită;
//   3. fiecare metric citit de Acasă: ultima zi cu valoare, pe `location_id`;
//   4. ce așteaptă aplicația și n-a primit NICIODATĂ — casete și metrici;
//   5. pe deasupra celor cerute: casetele primite pe care nicio pagină nu le
//      așază (`unplaced`). E reversul punctului 4 și a fost bug-ul real.
//
// Numai citire. Aceleași praguri de învechire ca în interfață, din
// `src/features/cfo/invechire.ts` — același fișier, nu o copie: dacă pragul se
// schimbă în tablou, se schimbă și aici. Logica stă în `../_lib/stare.ts`, ca
// să poată fi probată fără bază de date (`scripts/verifica_stare.ts`).

import { db, guard, type Req, type Res } from '../_lib/agent'
import { METRICI_ACASA } from '../../src/features/cfo/catalog'
import { ziDeAzi, zileVechime } from '../../src/features/cfo/invechire'
import {
  compuneStarea, sumar, ZILE,
  type MetricDinBaza, type RaportDinBaza,
} from '../_lib/stare'

const PAGINA = 1000

export default async function handler(req: Req, res: Res) {
  if (!guard(req, res, 'GET')) return

  const azi = ziDeAzi()
  const de_la = new Date(Date.now() - ZILE * 86_400_000).toISOString().slice(0, 10)

  // ---------- rapoartele ----------

  const rapoarte: RaportDinBaza[] = []
  for (let pagina = 0; ; pagina++) {
    const { data, error } = await db
      .from('cfo_reports')
      .select('id, kind, period_start, period_end, headline, created_at, cards')
      .gte('period_end', de_la)
      // Ordine totală: fără `id` la coadă, două rapoarte cu aceeași pereche de
      // chei pot sări sau se pot repeta între pagini.
      .order('period_end', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(pagina * PAGINA, pagina * PAGINA + PAGINA - 1)
    if (error) {
      res.status(500).json({ error: 'reports_read_failed', detail: error.message })
      return
    }
    rapoarte.push(...(data ?? []) as RaportDinBaza[])
    if ((data?.length ?? 0) < PAGINA) break
  }

  // ---------- metricii ----------

  const metrici: MetricDinBaza[] = []
  for (let pagina = 0; ; pagina++) {
    const { data, error } = await db
      .from('cfo_metrics')
      .select('metric, location_id, day, value')
      .in('metric', METRICI_ACASA)
      .gte('day', de_la)
      .order('day', { ascending: false })
      .order('metric', { ascending: true })
      .order('location_id', { ascending: true, nullsFirst: true })
      .range(pagina * PAGINA, pagina * PAGINA + PAGINA - 1)
    if (error) {
      res.status(500).json({ error: 'metrics_read_failed', detail: error.message })
      return
    }
    metrici.push(...(data ?? []) as MetricDinBaza[])
    if ((data?.length ?? 0) < PAGINA) break
  }

  const stare = compuneStarea({ rapoarte, metrici, ceruti: METRICI_ACASA, azi })

  // ---------- ce n-a venit niciodată ----------

  // Pentru metricii fără niciun rând în fereastră, o a doua căutare fără
  // margine de timp: altfel un metric scris o dată, acum cinci luni, ar fi
  // raportat ca „niciodată", ceea ce e altceva și cere altă reparație.
  const vechi = new Map<string, string>()
  const deCautat = [...stare.fara, ...stare.faraOptionali]
  if (deCautat.length) {
    const { data } = await db
      .from('cfo_metrics')
      .select('metric, day')
      .in('metric', deCautat)
      .order('day', { ascending: false })
      .limit(5000)
    for (const m of (data ?? []) as { metric: string; day: string }[]) {
      if (!vechi.has(m.metric)) vechi.set(m.metric, m.day)
    }
  }

  const never_received = {
    cards: stare.cards.filter((c) => !c.found)
      .map((c) => ({ tab: c.tab, id: c.id, where: c.where, optional: c.optional })),
    metrics: stare.fara.filter((m) => !vechi.has(m)),
    // Ceruți de cod, dar aplicația se descurcă și fără ei: nu sunt de reparat.
    metrics_optional: stare.faraOptionali.filter((m) => !vechi.has(m)),
    // Scriși cândva, dar nu în ultimele 120 de zile. Nu e același lucru.
    metrics_abandoned: [...vechi.entries()].map(([metric, day]) => ({
      metric, last_day: day, age_days: zileVechime(day, azi),
    })),
  }

  res.status(200).json({
    today: azi,
    window_days: ZILE,
    // Pragurile cu care se decide „stale", aceleași ca în interfață.
    thresholds_days: { zilnic: 2, saptamanal: 9, lunar: 35, 'lunar-in-curs': 2 },
    reports: stare.reports,
    cards: stare.cards,
    unplaced: stare.unplaced,
    metrics: stare.metrics,
    never_received,
    summary: sumar(stare, rapoarte.length, METRICI_ACASA.length, never_received.metrics.length),
  })
}
