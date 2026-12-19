// Ce casete și ce metrici AȘTEAPTĂ aplicația, într-un singur loc.
//
// Până acum, fiecare pagină își ținea lista ei de id-uri. Două urmări, amândouă
// văzute pe viu: o casetă trimisă de agent și neașezată de nicio pagină se
// pierdea în tăcere (`furnizori-termene-convenite`, `furnizori-vechime`, până
// pe 16 dec 2026), iar agentul n-avea de unde ști ce i se cere — lista exista
// doar împrăștiată prin `.tsx`-uri, pe care el nu le citește.
//
// Acum lista e aici, paginile o importă de aici, iar `/api/agent/status` o
// întoarce agentului. Ce nu e în niciuna din cele două nu există: nu mai poate
// fi „cerut de aplicație" fără să apară și în endpoint.
//
// Fără niciun import: fișierul ăsta se încarcă și dintr-o funcție din `api/`,
// unde `cfo/api.ts` n-are ce căuta (trage după el clientul Supabase și React).
// De aceea tipul taburilor stă AICI, iar `cfo/api.ts` îl re-exportă de aici —
// nu invers. Un `import type` ar fi părut destul (se șterge la compilare), dar
// compilatorul tot deschide fișierul, iar `tsc -p tsconfig.api.json` cădea pe
// `--jsx is not set`.

/** Taburile în care poate ajunge o casetă. */
export type TabCaseta = 'vanzari' | 'meniul-zilei' | 'stocuri' | 'banci' | 'furnizori' | 'raport'

// ---------- Vânzări ----------

export interface SectiuneVanzari {
  titlu: string
  casete: { id: string; seAduna?: boolean }[]
  // Casetele `delivery-<locație>` din raportul zilnic: întârzieri și timpi de
  // pregătire, nu lei. Nu se adună și n-au ce căuta sub Săptămâna sau Luna.
  problemeLivrare?: boolean
}

// Până pe 14 dec 2026, prânz vs seară, top/flop și bar/bucătărie erau marcate
// „doar săptămânal": lipsa lor la „Ieri" scria „vine în raportul de luni",
// fiindcă se calculau pe o săptămână. Acum agentul le trimite zilnic, și
// flash-ul la fel. Marcajul a dispărut: dacă lipsesc, lipsesc — „fără date
// încă", ca oricare alta.
export const SECTIUNI_VANZARI: SectiuneVanzari[] = [
  {
    titlu: 'De ce',
    casete: [
      { id: 'vz-canale' },
      { id: 'vz-volum-bon' },
      { id: 'vz-pranz-seara' },
    ],
  },
  {
    titlu: 'Ce vindem',
    casete: [
      { id: 'vz-top-flop' },
      { id: 'vz-bar-bucatarie' },
    ],
  },
  {
    titlu: 'Scurgeri',
    casete: [
      { id: 'vz-protocol' },
      // În lei, deci grupul se poate compune din locații când agentul n-a
      // trimis rândul pe grup.
      { id: 'vz-delivery-net', seAduna: true },
    ],
    problemeLivrare: true,
  },
]

// Cifrele mari ale tabului Vânzări, una pe locație.
export const CIFRE_VANZARI = ['grup', 'astur', 'dr']

// Problemele de livrare se iau după tipar, nu după listă: agentul poate numi
// `delivery-astur`, `delivery-dr` sau doar `delivery`. Tiparul e scris aici ca
// endpointul să raporteze aceleași id-uri pe care le caută pagina.
export const CASETE_LIVRARE = ['delivery', 'delivery-astur', 'delivery-dr']

// ---------- Meniul zilei ----------

export const CIFRA_MENIUL_ZILEI = 'mz-total'

export const CASETE_MENIUL_ZILEI: { titlu: string; id: string }[] = [
  { titlu: 'Bani', id: 'mz-profit' },
  { titlu: 'Zile', id: 'mz-zile' },
  { titlu: 'Feluri', id: 'mz-feluri' },
  { titlu: 'Din partea casei', id: 'mz-din-partea-casei' },
]

// ---------- Stocuri ----------

export const CIFRA_STOCURI = 'stocuri-gestiuni'

export const CASETE_STOCURI: { titlu: string; id: string }[] = [
  { titlu: 'Intrări vs vânzări', id: 'intrari-vs-vanzari' },
  { titlu: 'Food cost', id: 'food-cost' },
]

// ---------- Bănci ----------

export const CASETE_BANCI = [
  'banci-fonduri', 'banci-linie', 'banci-flux',
  'banci-taxe', 'banci-card', 'banci-de-clarificat',
]

// ---------- Furnizori ----------

// Ordinea e cea din pagină. `furnizori-termene` e vechiul nume al lui
// `furnizori-termene-convenite`: se acceptă amândouă, pagina îl preferă pe cel
// nou. Ce nu e în lista asta apare oricum, la coadă, prin `caseteNecunoscute`.
export const CASETE_FURNIZORI = [
  'furnizori', 'furnizori-stoc', 'furnizori-vechime', 'furnizori-harta',
  'furnizori-termene-convenite', 'furnizori-termene',
  'furnizori-cumparari', 'furnizori-cumparari-astur', 'furnizori-cumparari-dr',
  'furnizori-top', 'furnizori-scadente', 'furnizori-plan',
]

// Un id și variantele lui pe locație. Casetele se scriu ori cu `location_id`,
// ori cu sufix în id (`food-cost-astur`), iar lista de „ce așază pagina"
// trebuie să le cuprindă pe amândouă — altfel varianta pe locație apare la
// coadă, ca necunoscută, lângă cea pe care pagina tocmai a desenat-o.
export function cuSufixe(ids: string[]): string[] {
  return ids.flatMap((id) => [id, `${id}-astur`, `${id}-dr`])
}

// ---------- totul la un loc, pentru endpoint ----------

export interface CasetaAsteptata {
  tab: TabCaseta
  id: string
  /** Unde se vede, scris pentru om. */
  unde: string
  /** Caseta nu e cerută în fiecare raport — lipsa ei nu e o problemă. */
  optionala?: boolean
}

export const CASETE_ASTEPTATE: CasetaAsteptata[] = [
  ...CIFRE_VANZARI.map((id) => ({ tab: 'vanzari' as const, id, unde: 'Vânzări, cifra mare' })),
  ...SECTIUNI_VANZARI.flatMap((s) => s.casete.map((c) => ({
    tab: 'vanzari' as const, id: c.id, unde: `Vânzări, ${s.titlu}`,
  }))),
  ...CASETE_LIVRARE.map((id) => ({
    tab: 'vanzari' as const, id, unde: 'Vânzări, Scurgeri (doar la „Ieri")', optionala: true,
  })),
  { tab: 'meniul-zilei', id: CIFRA_MENIUL_ZILEI, unde: 'Meniul zilei, cifra mare' },
  ...CASETE_MENIUL_ZILEI.map((c) => ({
    tab: 'meniul-zilei' as const, id: c.id, unde: `Meniul zilei, ${c.titlu}`,
  })),
  { tab: 'stocuri', id: CIFRA_STOCURI, unde: 'Stocuri, cifra mare' },
  ...CASETE_STOCURI.map((c) => ({
    tab: 'stocuri' as const, id: c.id, unde: `Stocuri, ${c.titlu}`,
  })),
  ...CASETE_BANCI.map((id) => ({ tab: 'banci' as const, id, unde: 'Bănci, raportul agentului' })),
  ...CASETE_FURNIZORI.map((id) => ({
    tab: 'furnizori' as const, id,
    unde: id === 'furnizori-termene'
      // Numele vechi: pagina îl acceptă, dar îl preferă pe cel nou. Scris aici
      // ca agentul să nu creadă că are de retrimis ceva când îl vede învechit.
      ? 'Furnizori — nume vechi, înlocuit de furnizori-termene-convenite'
      : 'Furnizori',
    optionala: id === 'furnizori-termene',
  })),
]

// ---------- metricii ----------

// Seriile pe care le citesc paginile cu grafice și indicatori (Acasă, Bănci,
// pagina unui indicator). Era `METRICI_FOLOSITE` în `taburi/config.ts`; s-a
// mutat aici ca endpointul să întoarcă exact ce cere aplicația, nu o copie a
// listei care se poate depărta de ea.
export const METRICI_TABLOU = [
  'revenue_net', 'cash_balance', 'cash_on_hand', 'advances_balance',
  // `runway_days` a ieșit pe 19 dec 2026: nicio casetă nu-l citea. Rămâne în
  // dicționarul de chei din instrucțiuni (se poate trimite ca `kpi`), dar nu
  // se mai cere ca serie.
  'overdue_payables', 'food_cost_real', 'orders', 'avg_check',
  'delivery_share', 'house_comps', 'purchases_to_sales',
  'revenue_week', 'orders_week',
  // indicatorii de pe Acasă
  'cash_runway_weeks', 'cash_runway_days',
  'ebitda_mtd', 'ebitda_mtd_pct',
  'prime_cost_pct', 'prime_cost_basis',
  'revenue_yoy_pct', 'guests_yoy_pct', 'revenue_4w_trend_pct',
  'overdue_30plus', 'debt_due_30d',
  'revenue_per_labour_hour',
  // fondurile proprii și linia, raportate de agent
  'own_funds', 'credit_line_drawn', 'cash_runway_line_weeks',
]

// Bara de break-even de pe Acasă.
export const METRICI_BE = [
  'be_result_mtd', 'be_result_day', 'be_revenue_day', 'be_revenue_month', 'be_fixed_month',
]

/** Tot ce cere pagina Acasă, în ordinea în care se încarcă. */
export const METRICI_ACASA = [...METRICI_TABLOU, ...METRICI_BE]

// Metrici pe care aplicația îi citește, dar se descurcă fără ei: lipsa lor nu e
// o problemă de raportat.
//
// `cash_runway_days` e același lucru ca `cash_runway_weeks`, în altă unitate.
// Caseta de pe Acasă le acceptă pe amândouă și împarte zilele la 7, tocmai ca
// să nu rămână goală din cauza unității. Cât timp vine săptămâna, zilele n-au
// ce adăuga — dar citirea rămâne, ca o casetă să nu dispară dacă agentul
// schimbă vreodată unitatea.
export const METRICI_OPTIONALI = ['cash_runway_days']

// Ritmul fiecărui metric, pentru pragul de învechire.
//
// Ce NU e aici se socotește săptămânal, fiindcă așa scrie în instrucțiuni
// despre indicatorii de pe Acasă: „sunt săptămânali, pune-i pe duminică".
// Pragul mai larg e intenționat: mai bine tace o zi în plus decât să strige
// „învechit" la o cifră care vine o dată pe săptămână oricum.
//
// Lista de mai jos nu e ghicită: e tiparul real de scriere din `cfo_metrics`
// pe ultimele 30 de zile, verificat pe 19 dec 2026. Dacă agentul schimbă
// ritmul unui metric, aici se schimbă, altfel tabloul minte într-o direcție
// sau alta.
export const CADENTA_METRIC: Record<string, 'zilnic' | 'saptamanal' | 'lunar'> = {
  revenue_net: 'zilnic',
  cash_balance: 'zilnic',
  cash_on_hand: 'zilnic',
  advances_balance: 'zilnic',
  credit_line_drawn: 'zilnic',
  overdue_payables: 'zilnic',
  orders: 'zilnic',
  avg_check: 'zilnic',
  house_comps: 'zilnic',
  delivery_share: 'zilnic',
  stock_days_kitchen: 'zilnic',
  stock_days_bar: 'zilnic',
  stock_days_tobacco: 'zilnic',
  stock_value: 'zilnic',
  stock_over_target: 'zilnic',
  be_result_mtd: 'zilnic',
  be_result_day: 'zilnic',
  be_revenue_day: 'zilnic',
  // Costurile fixe și pragul lunar se scriu o dată pe lună, pe 1.
  be_revenue_month: 'lunar',
  be_fixed_month: 'lunar',
}
