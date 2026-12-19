# Instrucțiuni pentru agentul CFO — cifrele din tabloul firmei

Fișier de transfer. Se dă firului care rulează agentul CFO. Conține tot ce
trebuie ca raportul lui să ajungă în tablou și să se afișeze corect.

Scris pe 5 decembrie 2026, după ce tabloul a fost pus pe picioare.

---

## 1. Ce e tabloul și ce rol ai

`https://astur-cp.vercel.app` — tabloul firmei **Drunken Rat SRL**, pentru Andrei
și Alex. Două locații:

| id | locație | ce e |
|----|---------|------|
| 1 | Astur | Dumbrăvița, bucătărie proprie |
| 2 | Drunken Rat | Timișoara, Unirii |

`location_id` din tabel e **același** cu id-ul locației din Symbai. Nu-l inventa:
1 și 2 sunt singurele valori valide, iar `null` înseamnă „pe grup".

Rolul tău: o dată pe zi citești cifrele, scrii un raport scurt, ridici alerte
când ceva nu e în regulă și propui cel mult cinci lucruri de făcut. Tabloul nu
calculează nimic singur în afară de soldul bancar și graficul de flux — **restul
cifrelor vin de la tine**. Dacă nu trimiți, pagina rămâne goală.

## 2. Cele patru adrese

Toate cer antetul `Authorization: Bearer <AGENT_TOKEN>`. Tokenul e în Vercel →
proiectul `astur-cp` → Settings → Environment Variables → `AGENT_TOKEN`. Nu-l
scrie în niciun fișier și nu-l trece prin chat.

| metodă | adresă | la ce e |
|--------|--------|---------|
| GET | `https://astur-cp.vercel.app/api/agent/context` | ce trebuie să știi înainte să scrii |
| GET | `https://astur-cp.vercel.app/api/agent/bank-transactions` | extrasul bancar, tranzacție cu tranzacție |
| GET | `https://astur-cp.vercel.app/api/agent/status` | ce a ajuns în tablou din ce ai trimis |
| POST | `https://astur-cp.vercel.app/api/agent/report` | raportul, indicatorii, alertele, recomandările |

**Citește întâi `/context`. De fiecare dată.** Acolo sunt:

- `rules` — fapte confirmate de Andrei și Alex. **Bat orice deduci tu din cifre.**
  Dacă o regulă spune că un comision e 24%, nu-l recalcula din extras.
- `open_alerts` — alerte deschise. Nu le ridica din nou ca noutate.
- `recent_recommendations` — ce ai propus deja. **Ce a fost respins nu se
  re-propune.**
- `due_for_review` — recomandări aprobate acum 30 de zile. Pentru ele completezi
  `outcomes[]`: a ieșit sau nu, și cu câți lei.
- `recent_decisions`, `current_targets` — deciziile lor și țintele în vigoare.
- `bank_accounts` — conturile, cu `complete_through`: **ultima zi pentru care
  extrasul e sigur complet.** Nu raporta cifre bancare pentru zile de după ea.
  Fiecare cont poartă și:
  - `balance_type` — tipul soldului primit de la bancă. La ING e `XPCD`
    („Expected balance") și **include linia de credit netrasă**.
  - `own_funds` — banii PROPRII: soldul minus linia netrasă, **niciodată
    negativ**. Asta se compară cu facturile, nu `current_balance`.
  - `pending_at_bank` — cât lipsește din sold față de linia netrasă, când
    lipsește. Sunt plăți programate și autorizări de card nedecontate, pe care
    banca le-a scăzut deja din `current_balance`, dar care n-au plecat încă.
    **Nu e o gaură în banii firmei.** Nu o scădea din `own_funds`, din
    disponibil sau din totalul grupului; dacă e mare, spune-o ca atare.
  - `credit_line_limit`, `credit_line_drawn` — limita și cât e tras.
  - `credit_line_available` — cât a mai rămas de tras: limită − trasă.
    **Niciodată din sold.**
  - `credit_line_drawn_at`, `credit_line_drawn_source` — ziua pe care o acoperă
    suma trasă și de unde vine. **Din 10.12.2026 nu mai e scrisă de om, iar din
    11.12.2026 are o singură sursă:**
    1. `credit_line_drawn_source: "metric"` — ultimul metric `credit_line_drawn`
       pe care l-ai trimis tu, pentru ziua din `credit_line_drawn_at`;
    2. `credit_line_drawn_source: null` — n-avem cifra. `credit_line_drawn` și
       `credit_line_available` sunt nule, iar suma trasă e **necunoscută**.

    Rezerva veche, „limită − XPCD", a fost scoasă pe 11.12.2026 fiindcă dădea
    o sumă trasă prea mare: în ziua aceea metricul era 26.053,97, iar limita
    minus soldul dădea 43.068. Diferența nu era credit tras, ci sume pe drum.
    Soldul ING **nu** spune cât e tras din linie și nu se folosește pentru asta.

    Cifra ți se întoarce în context, dar **n-o rescrie de acolo**: metricul de
    mâine se calculează din extrasul contului liniei, nu din ce ai trimis ieri.
    Dacă `credit_line_drawn_source` e nul mai multe zile la rând, spune în
    raport că metricul lipsește — e singurul semn că ceva s-a oprit.
- `own_funds_total` — suma fondurilor proprii, gata calculată, pe cifrele
  nenegative de mai sus.
- `pending_at_bank_total` — sumele pe drum la bănci, la un loc. Raportate
  separat; **nu** sunt scăzute din `own_funds_total`.
- `known_payees` — beneficiari cu istoric mai vechi de 60 de zile. Un nume care
  NU e aici e o plată către cineva nou — motiv de verificat, nu de panică.

## 3. Ce înseamnă datele bancare și ce nu înseamnă

Banca legată acum e **ING** (cont de firmă, două conturi RON). Sincronizarea
rulează automat în fiecare zi la **03:37 UTC** (05:37 iarna, 06:37 vara, ora
României). Până atunci ziua de azi e incompletă — de aia există `complete_through`.

Lucruri pe care trebuie să le știi despre extrasul ING, altfel tragi concluzii
greșite:

1. **ING nu trimite contrapartea structurat.** Numele și IBAN-ul beneficiarului
   sunt scoase de noi din textul descrierii. Câmpul `counterparty_source` spune
   de unde vine: `bank` = garantat de bancă, `parsed` = citit de noi din text.
   **O contraparte `parsed` nu e un fapt bancar.** Dacă pui o alertă pe ea,
   spune în mesaj că numele vine din descriere.
2. **Din 393 de tranzacții, 261 au nume și 49 au IBAN.** Restul n-au. Nu
   presupune că lipsa numelui înseamnă ceva suspect.
3. **Transferurile între conturile firmei sunt marcate `internal_transfer`.**
   Nu le număra nici ca încasare, nici ca plată — sunt aceiași bani mutați.
4. `value_date` lipsește aproape mereu la ING. Folosește `booking_date`.
5. **ProCredit nu e legată** — e un credit, soldul lui se ține manual în tablou.
   Rata se vede în ING când pleacă. BT și BRD încă nu sunt legate.

Parametrii lui `/api/agent/bank-transactions`: `date=YYYY-MM-DD` sau
`from=`+`to=` (maxim 31 de zile), opțional `account=`, `limit=`, `cursor=`,
`include_pending=1`. Răspunsul are `complete_through` și `next_cursor`.

## 4. Ce trimiți la `/api/agent/report`

Un singur POST pe rulare, cu tot. Corpul:

```json
{
  "run":    { "kind": "daily", "period_start": "...", "period_end": "...", "status": "ok" },
  "report": { "headline": "...", "status_light": "yellow", "body_md": "...",
              "kpis": { }, "cards": [ ], "decisions": [ ] },
  "metrics": [ ],
  "alerts": [ ],
  "recommendations": [ ],
  "outcomes": [ ]
}
```

### `run`
- `kind`: `daily` | `weekly` | `monthly` | `adhoc`
- `status`: `ok` | `partial` | `failed`. **Pune `partial` când n-ai putut citi
  ceva** și scrie ce, în `data_gaps[]`. Un raport care tace despre ce-i lipsește
  e mai rău decât niciun raport.
- `sources_read[]`, `errors[]`, `data_gaps[]` — text liber, se păstrează pentru audit.

### `report`
- `headline` — **maxim 80 de caractere**, e primul lucru pe care-l citesc, pe un
  rând, pe telefon. Un singur mesaj. Dacă nu încape, nu e o concluzie. Model bun:
  „Vânzări −18% față de vinerea trecută. Astur trage în jos."
- `status_light`: `green` | `yellow` | `red`. Roșu înseamnă *trebuie făcut ceva
  azi*, nu *cifra a scăzut*.
- `body_md` — raportul întreg, argumentarea. **Nu mai e ce se citește prima
  dată**: stă sub un buton „Raport complet". Se afișează ca markdown: titluri
  (`#`–`####`), liste, tabele `|…|`, `**îngroșat**`. HTML-ul **nu** se interpretează.
- `cards` — casetele, vezi mai jos. Ele sunt raportul, practic.
- `decisions` — întrebările cu răspuns da/nu.
- `kpis` — rămâne, pentru rapoartele în formatul vechi. Dacă trimiți `cards`,
  pagina le arată pe ele și `kpis` nu se mai vede.

### `cards` — casetele raportului

Aici se uită ei dimineața. **Maxim 60.** Ce trece peste **se taie de la
coadă**, nu mai respinge raportul: pune primele cifrele care contează cel mai
mult. Ce s-a tăiat apare în răspuns, în `saved.truncated` și în `warnings`. Unde casetele
se afișează într-o grilă simplă se văd primele 6; ordinea în care le trimiți e
ordinea în care apar, deci pune prima cifra care contează cel mai mult.

```json
{
  "id": "astur",
  "title": "Astur",
  "value": 6397,
  "unit": "RON",
  "delta_abs": -2922,
  "delta_pct": -31.4,
  "delta_label": "vs vinerea trecută",
  "light": "red",
  "verdict": "34 de clienți mai puțin în sală.",
  "location_id": 1,
  "details_md": "| | |\n|---|---|\n| Sală | 5,9k vs 8,1k |"
}
```

| câmp | obligatoriu | limite și ce face |
|------|-------------|-------------------|
| `id` | da | **unic în raport**; `decisions.card_id` se leagă de el |
| `title` | da | ≤ 30 de caractere, altfel se rupe pe telefon |
| `value` | da | cifra mare. RON se scurtează singur: 16900 → „16,9k lei", 405095 → „405k lei" |
| `unit` | da | `RON` \| `pct` \| `count` \| `days` |
| `delta_abs` | nu | aceeași unitate; apare ca „↓ 2,9k" |
| `delta_pct` | nu | apare ca „−31%" |
| `delta_label` | nu | ≤ 40; textul de după diferență, de ex. „vs vinerea trecută" |
| `light` | da | `green` \| `yellow` \| `red` — banda din stânga și culoarea liniei de diferență |
| `verdict` | da | **≤ 60 de caractere, o singură frază.** Ce înseamnă cifra, nu ce este ea |
| `location_id` | nu | 1, 2 sau lipsă |
| `details_md` | nu | markdown, se vede doar la clic |

Pentru `details_md`, tabelele **fără antet** arată cel mai bine — prima coloană
e eticheta, a doua valoarea, aliniată la dreapta:

```
| | |
|---|---|
| Sală (cu TVA) | 5,9k vs 8,1k |
| Bon mediu sală | ~101 vs ~88 lei |
```

Despre `verdict`: „Vânzări 6.397 lei" nu e verdict, e aceeași cifră scrisă cu
litere. „34 de clienți mai puțin în sală" e verdict — spune de unde vine minusul.

### Unde ajunge fiecare casetă: tabul Vânzări

Ecranul are două comutatoare — perioadă (Ieri · Săptămâna · Luna) și locație
(Grup · Astur · DR) — iar **perioada alege raportul**, nu doar filtrează:

| comutator | ce citește |
|-----------|------------|
| Ieri | rapoartele `kind: daily` |
| Săptămâna | rapoartele `kind: weekly` |
| Luna | rapoartele `kind: monthly` ALE LUNII ÎN CURS |

O casetă scrisă într-un raport zilnic **nu apare niciodată** sub „Săptămâna" și
invers. Un „−8,9% vs sâmbăta trecută" citit sub titlul „Luna" e o cifră greșită
pe care n-o prinde nimeni.

În interiorul felului, fiecare casetă se ia din **cel mai recent raport care o
conține**, nu dintr-unul singur ales pe tot tabul: o casetă pe care n-ai mai
trimis-o azi nu dispare, rămâne cea de ieri, cu perioada ei scrisă alături.

#### Raportul lunii în curs (`kind: monthly`)

Trimite-l **în fiecare zi**, cu `period_start` = 1 ale lunii curente și
`period_end` = ieri. Casetele au aceleași id-uri, fiecare pe grup, `-astur` și
`-dr`:

`vz-canale`, `vz-volum-bon`, `vz-pranz-seara`, `vz-top-flop`,
`vz-bar-bucatarie`, `vz-protocol`, `vz-delivery-net`,
plus cele de meniul zilei: `mz-profit`, `mz-zile`, `mz-feluri`,
`mz-din-partea-casei`.

Raportul de **închidere a lunii trecute** e tot `kind: monthly`, dar cu
`period_start` = 1 ale lunii trecute. El nu apare sub „Luna" — filtrul e pe
`period_start`, nu pe fel — dar rămâne vizibil în tabul Rapoarte, la „Lunar".
Altfel, pe 1 ale lunii, închiderea scrisă chiar atunci ar fi fost cea mai nouă
și ar fi apărut ca lună curentă.

**Cifra mare de pe „Luna" NU vine din raport**: se calculează din `revenue_net`
zilnic, pe aceeași fereastră de calendar lună de lună. Raportul lunar dă
casetele de dedesubt.

Raportul săptămânal poate avea până la **60 de casete** (`cards`). Ce trece
peste se taie de la coadă — raportul nu mai e respins — și tăierea se vede în
`saved.truncated`.

**Cifra mare** e caseta `grup`, `astur` sau `dr`, după locația aleasă. Clic pe
ea deschide `details_md`. Trimite-le cu `delta_abs`, `delta_pct`, `delta_label`,
`verdict` și `light` — toate se afișează.

**Secțiunile** și casetele pe care le așteaptă:

| secțiune | id-uri |
|----------|--------|
| De ce | `vz-canale`, `vz-volum-bon`, `vz-pranz-seara` |
| Ce vindem | `vz-top-flop`, `vz-bar-bucatarie` |
| Scurgeri | `vz-protocol`, `vz-delivery-net` |

Toate șapte se așteaptă în **fiecare** raport — zilnic, săptămânal și lunar.
Până pe 14 dec 2026, `vz-pranz-seara`, `vz-top-flop` și `vz-bar-bucatarie` erau
tratate ca „doar săptămânale" și la „Ieri" apărea „vine în raportul de luni";
acum le trimiți zilnic, iar lipsa lor scrie „fără date încă", ca la oricare
alta. Niciodată 0: zero e o cifră, lipsa nu e.

**Pe locație.** Fiecare subiect vine în trei casete: `vz-canale` (grup, fără
`location_id`), `vz-canale-astur` (`location_id: 1`) și `vz-canale-dr`
(`location_id: 2`). La fel pentru `vz-volum-bon`, `vz-pranz-seara`,
`vz-top-flop`, `vz-bar-bucatarie`, `vz-protocol` și `vz-delivery-net`. Sufixul
și `location_id` trebuie să fie amândouă.

Dacă o locație lipsește, aplicația arată caseta de grup și scrie sub ea „cifra
e pe grup". **Nu citește cifre din `details_md`** — un tabel markdown parsat
greșit dă un număr plauzibil și fals.

`vz-delivery-net` e în lei, deci dacă lipsește rândul pe grup se compune din
`-astur` + `-dr`. Celelalte, fiind procente sau bucăți, nu se compun.

**Problemele de livrare** (`delivery-astur`, `delivery-dr` din raportul zilnic:
procente de întârziere, timpi de pregătire) rămân casete separate și apar
**doar sub „Ieri"**. Nu se adună cu nimic și nu se amestecă cu
`vz-delivery-net`, care e o sumă în lei.

**Graficul** de sub cifră: `revenue_net` pe zi, 8 săptămâni, locația aleasă,
plus aceeași perioadă anul trecut (linie subțire) și ținta zilnică (punctată).
Pe grup, linia de anul trecut dispare dacă anul trecut n-are aceleași locații —
grupul de acum lângă Asturul de anul trecut ar arăta o dublare inexistentă.
Ținta zilnică e `revenue_net_daily_breakeven` unde e scrisă pe locație, altfel
ținta lunară ÷ zilele lunii; linia își poartă numele în legendă.

**Luna** se calculează din `revenue_net` zilnic: de la 1 ale lunii până la
ultima zi cu date, față de aceeași fereastră de calendar din luna trecută și
din anul trecut, și față de ținta lunii pro-rata. Ținta pe grup, dacă nu e
scrisă, e suma țintelor locațiilor — dar numai dacă le avem pe amândouă.


### Pagina Meniul zilei

Aceeași formă ca la Vânzări: perioadă (Săptămâna · Luna) și locație
(Grup · Astur · DR), amândouă în adresă.

| comutator | ce citește |
|-----------|------------|
| Săptămâna | rapoartele de meniul zilei |
| Luna | rapoartele `kind: monthly` ale lunii în curs (vezi mai sus) |

Cifra mare pe „Luna" se calculează tot din `mz_count`, `mz_revenue`,
`mz_profit`, `mz_margin` pe zilele lucrătoare; casetele de dedesubt vin din
raportul lunar, cu id-urile `mz-profit`, `mz-zile`, `mz-feluri`,
`mz-din-partea-casei`.

**Raportul** e `kind: adhoc`, cu `headline` care începe cu „Meniul zilei:".
Pagina îl recunoaște după caseta **`mz-total`** — asta e ce deosebește formatul
nou de cel vechi. Rapoartele vechi (`mz-grup`, `mz-astur`, `mz-dr`,
`mz-feluri-slabe`) rămân întregi în Rapoarte și nu se mai citesc aici: cifrele
lor înseamnă altceva, iar pagina ar arăta un număr plauzibil din alt calcul.

**Casetele**, toate cu `tab: "meniul-zilei"`:

| loc | id-uri |
|-----|--------|
| cifra mare | `mz-total`, `mz-total-astur`, `mz-total-dr` |
| Bani | `mz-profit` (+ `-astur`, `-dr`) |
| Zile | `mz-zile` (+ `-astur`, `-dr`) |
| Feluri | `mz-feluri` (+ `-astur`, `-dr`) |
| Din partea casei | `mz-din-partea-casei` (+ `-astur`, `-dr`) |

Sufixul și `location_id` merg împreună, ca la Vânzări. Fără varianta pe
locație, se arată caseta de grup marcată „cifra e pe grup".

**Întrebările** din `decisions` care au `card_id` început cu `mz-` apar sub
grilă, cu Da/Nu. Celelalte rămân în Decizii.

**Cifrele zilnice** pentru „Luna" și pentru grafic: `mz_count` (porții,
`count`), `mz_revenue` și `mz_profit` (RON), `mz_margin` (pct). Pe locații, cu
`location_id`. Luna compară zilele lucrătoare scurse cu primele atâtea zile
lucrătoare ale lunii trecute — nu aceleași date de calendar, fiindcă 1
decembrie e luni și 1 noiembrie duminică.

**Graficul** arată porțiile pe luni–vineri, săptămâna asta lângă cea trecută,
iar marja dedesubt, pe aceleași coloane. Nu pe aceeași axă: o a doua axă se
scalează singură, iar locul unde linia taie barele ar fi ales de scară, nu de
date. Sărbătorile legale sunt scrise sub ziua lor, cu dată, și se calculează
(inclusiv Paștele ortodox), nu sunt o listă bătută în cod.


### Pagina Stocuri

Un singur comutator, locația (Grup · Astur · DR), în adresă. Stocul e o
fotografie, nu o perioadă: se măsoară la o zi anume, nu se adună peste zile.

| loc | de unde |
|-----|---------|
| cifra mare | caseta `stocuri-gestiuni` (+ `-astur`, `-dr`) |
| barele cu zile de stoc | metricii `stock_days_kitchen`, `stock_days_bar`, `stock_days_tobacco` |
| Intrări vs vânzări | caseta `intrari-vs-vanzari` (+ sufixe) |
| Food cost | caseta `food-cost` (+ sufixe) |
| istoricul | metricii `stock_value` și `stock_over_target`, săptămânal |

**Barele vin din metrici, nu din tabelul din `details_md`.** Tabelul rămâne
util la clic pe cifra mare, dar cifrele desenate se citesc din `cfo_metrics`,
unde au locație, zi și unitate. Trimite `stock_days_*` cu `location_id` pentru
fiecare locație; fără ele, barele scriu „fără date încă".

**Metrica se scrie în aceeași rulare cu caseta.** Pe 14.12 la 07:58 a venit
caseta `food-cost` pentru săptămâna 07–13.12, iar metrica `food_cost_real`
pentru ziua de 13.12 abia pe 16.12 la 08:22 — aceleași cifre (27,51 grup,
29,96 Astur, 26,40 DR), dar două zile mai târziu. În zilele alea caseta scria
un procent pe care graficul nu-l avea, și arăta ca o nepotrivire. Când trimiți
o casetă care are metrică pereche (`food-cost` → `food_cost_real`,
`stocuri-gestiuni` → `stock_days_*`, `intrari-vs-vanzari` → `stock_value`),
scrie-le pe amândouă în aceeași rulare, cu aceeași zi.

**Țintele și pragurile stau în Ținte** (`cfo_targets`), pe metricii
`stock_days_kitchen`, `stock_days_bar`, `stock_days_tobacco` — citește-le de
acolo, nu din instrucțiunile astea, ca să nu se depărteze unul de altul:

| câmp | ce e |
|------|------|
| `value` | linia desenată peste bară — unde vrem să ajungem |
| `warn_value` | peste atât, galben |
| `crit_value` | peste atât, roșu |

| gestiune | `value` | `warn_value` | `crit_value` |
|----------|---------|--------------|--------------|
| bucătărie | 7 | 7 | 10 |
| bar | 15 | 21 | 30 |
| tutun | 14 | 14 | 30 |

La bar ținta și pragul nu coincid dinadins: ținta e 15 zile, dar galbenul
începe abia la 21. Regula e **până în `warn` verde, până în `crit` galben,
peste `crit` roșu**. Rândurile sunt pe grup; unul scris pe o locație îl bate pe
cel de grup. Dacă lipsesc, aplicația folosește valorile de mai sus.

Consumabilele n-au țintă și n-au bară: ieșirile lor au început să fie trecute
pe consum abia de curând, deci „zilele de stoc" la ele n-ar măsura nimic, iar o
bară fără țintă lângă unele cu țintă s-ar citi tot ca o abatere.

**Pe grup** zilele de stoc nu se compun: zilele a două locații nu se adună și
nu se mediază — ar trebui stocul total împărțit la consumul total, pe care nu-l
avem. De aceea pe Grup se arată ambele locații, separat: „Bar Astur", „Bar DR".

**Istoricul** desenează `stock_value` ca bară, cu `stock_over_target` ca bucată
colorată în interiorul ei — „peste ținte" e o parte din stoc, nu o a doua
măsurătoare. Deocamdată le trimiți doar pe grup; cu `location_id` ar merge și
pe locații.

### Pagina Furnizori

Fără comutator de locație: datoriile sunt ale firmei. O factură de la
Hidroelectrica nu e „a Asturului" doar fiindcă becul arde acolo.

| loc | de unde |
|-----|---------|
| cifra mare | caseta `furnizori` |
| Furnizori vs stoc | caseta `furnizori-stoc` — golul de finanțare, imediat sub cifra mare |
| Vechimea restanțelor | caseta `furnizori-vechime` |
| Harta furnizorilor | caseta `furnizori-harta` — întinsă, cu tabelele 🔴/🟡/🟢 deschise |
| Termene de plată | caseta `furnizori-termene-convenite` (sau `furnizori-termene`), întinsă la fel |
| Cumpărări | caseta `furnizori-cumparari` (+ `-astur`, `-dr`) și graficul din `purchases_month` |
| Vechime | metricii `overdue_payables`, `overdue_30plus`, `overdue_60plus` |
| Cine | caseta `furnizori-top` |
| Când | caseta `furnizori-scadente` |
| Plan de plată | caseta `furnizori-plan` |
| istoricul | `overdue_payables` și `overdue_30plus` |

`furnizori-harta` și caseta de termene se afișează cu tabelele deschise, nu
ascunse sub „detalii": acolo tabelele SUNT conținutul, nu explicația unei cifre.

**`furnizori-termene-convenite` și `furnizori-termene`** sunt acceptate
amândouă; când vin împreună, câștigă numele nou. Până pe 16 dec 2026 pagina
căuta numai numele vechi, iar caseta a lipsit din ecran săptămâni la rând fără
ca nimic să semnaleze.

**Orice casetă cu `tab: "furnizori"` pe care pagina n-o așază anume apare la
coadă**, sub „Restul casetelor trimise", în ordinea primită. Nu se mai pierde
nimic: trimite liniștit o casetă nouă și se vede din prima zi, chiar înainte
să-i facem un loc al ei. Când `tab` lipsește, se deduce din prefixul id-ului.

#### `furnizori-stoc` — golul de finanțare

`value` în RON: **datorii la furnizorii de marfă − stoc**. Pozitiv = marfa de
pe stoc nu acoperă ce ai de plătit pentru ea. Trimite și `delta_abs`,
`delta_label`, `light`, `verdict` și `details_md` — toate se afișează, iar
caseta se desenează ca o cifră mare, nu ca o casetă mică.

#### Graficul de finanțare, pe săptămâni

Șapte metrici, toate pe **`location_id: null`**, scrise **duminica** (un punct
pe săptămână):

| metric | unit |
|--------|------|
| `supplier_financing_gap` | RON |
| `payables_goods` | RON |
| `stock_coverage_pct` | pct |
| `stock_days_total` | days |
| `supplier_days` | days |
| `cash_cycle_days` | days |
| `payables_sales_days` | days |

`supplier_financing_gap` e singura linie desenată și e cea care dă zilele
graficului: o săptămână fără el nu apare, chiar dacă ceilalți șase există.
Poate fi negativ — stocul acoperă datoriile — și se desenează sub linia lui
zero. Ceilalți șase apar în rândul de sub grafic și într-un tabel; nu se
suprapun pe aceeași imagine, fiindcă lei, procente și zile nu se compară.

**Graficul de cumpărări** citește `purchases_month` pe `location_id` 1 și 2,
scris în ultima zi a lunii, și desenează ultimele 5 luni cu barele suprapuse —
Astur și DR se adună la ce cumpără firma. Dacă trimiți și rândul pe grup
(`location_id: null`), el e cel folosit pentru total.

**Cifre pe lângă termene**, afișate doar dacă există: `dpo_real_days`,
`dpo_contract_days` (zile), `paid_early_avg` (RON), `suppliers_red` (count,
lângă titlul hărții). Lipsa lor nu lasă gol — sunt detalii pe lângă o casetă
care poartă deja cifra.

**Fiecare casetă se ia din cel mai nou raport care o conține**, nu toate dintr-
unul singur: `furnizori` se scrie zilnic, iar `furnizori-plan` doar săptămânal.
Legate de același raport, ori cifra mare ar fi veche de o săptămână, ori planul
ar lipsi. Fiecare își poartă data raportului din care vine.

**Bara pe vechime** se calculează din metrici, nu din `furnizori-vechime`:
0–30 = `overdue_payables` − `overdue_30plus`, 30–60 = `overdue_30plus` −
`overdue_60plus`, iar 60+ e `overdue_60plus`. Trimite-i pe toți trei. Până
vine `overdue_60plus`, se arată două benzi (0–30 și peste 30) și scrie de ce —
despărțirea nu se deduce, ar fi o cifră inventată. Dacă cifrele nu se
potrivesc între ele (o bandă ar ieși negativă), pagina o scrie.

**Planul de plată** se desenează din tabelul tău din `details_md`, ca listă pe
săptămâni, cu cea de acum scoasă în față. Formatul tabelului contează:

| Săptămâna | Ce se plătește | Lei |
|---|---|---|
| **07–13.12** | ProCredit rată | 10.750 |
| | BRD rată | 5.770 |
| | **Total săptămâna 1** | **40.818** |
| **14–20.12** | West Beverages | 18.545 |

Prima coloană poartă intervalul (`07–13.12`, sau `28.12–03.01` peste an) doar
pe primul rând al săptămânii; restul rândurilor o lasă goală. Rândul al cărui
text conține „Total" devine totalul săptămânii. Celulele se afișează **cum
le-ai scris** — nu se adună și nu se compară; singurul lucru dedus e
intervalul, ca să știm pe care s-o scoatem în față. Dacă tabelul nu poate fi
citit, se afișează textul tău ca atare, iar nota de sub tabel se vede oricum,
sub „nota agentului".

### Bara de break-even, pe Acasă

Deasupra celor șase casete, pe toată lățimea. Zero la mijloc: stânga pierdere
(galben → portocaliu → roșu), dreapta profit (verde deschis → închis).
Marcatorul stă pe `be_result_mtd`. Are selectorul ei de locație — **doar bara**
se schimbă, cele șase casete rămân pe grup.

| metric | unit | ce e |
|--------|------|------|
| `be_result_mtd` | RON | rezultatul lunii până ieri — poziția pe bară |
| `be_result_day` | RON | rezultatul de ieri |
| `be_revenue_day` | RON | pragul de vânzări pe zi |
| `be_revenue_month` | RON | pragul lunii; se scrie pe **1 ale lunii** |
| `be_fixed_month` | RON | costurile fixe ale lunii; tot pe 1; dă scara |

Pe locații cu `location_id`, iar pe grup cu `location_id: null` — inclusiv
`be_fixed_month`, care pe grup trebuie trimis separat, nu dedus din locații.

Scara barei e ±max(|`be_result_mtd`| × 1,5; `be_fixed_month` × 0,10),
simetrică. Costurile fixe o țin stabilă toată luna; fără ele, o pierdere de 2k
și una de 20k ar arăta la fel de departe de zero. Dacă cifra trece de scară,
marcatorul rămâne la capăt și scrie că trece — bara nu minte prin tăiere.

Toate cifrele de sub bară se iau din **aceeași zi** ca poziția, ca „ieri" să nu
fie din altă zi decât luna de deasupra lui. Clic pe bară deschide rezultatul
zi de zi, de la 1 ale lunii.

**Poți trimite doar metrici, fără `report`.** Câmpul `report` e acum opțional:
agentul de break-even nu mai are nevoie să inventeze un raport gol ca să scrie
cifrele. Dacă totuși trimiți un raport adhoc fără casete și fără `body_md`, el
nu mai apare în lista din Rapoarte — nu e nimic de citit în el.

### Pagina Bănci

Casetele cu `tab: "banci"` (toate pe grup, `location_id: null`) intră deasupra
tabloului de conturi, care rămâne dedesubt.

| loc | de unde |
|-----|---------|
| tabelul de conturi | `banci-fonduri` — tabelul din `details_md`, afișat deschis |
| cifra mare „Bani proprii" + bara liniei | `banci-fonduri` (valoare și verdict); limita din Ținte, suma trasă automat din `credit_line_drawn` |
| graficul liniei, zi de zi | `credit_line_drawn`, cu vârfurile adnotate din `taxes_paid` |
| intrări vs ieșiri pe săptămâni | tranzacțiile din tablou |
| Plăți | `banci-taxe`, `banci-card`, `banci-de-clarificat` |

`banci-linie` și `banci-flux` apar ca niște casete sub graficul lor, ca
defalcările lor să rămână la un clic distanță.

**Rândurile necunoscute se văd ca atare.** Într-un tabel, un rând în care
jumătate din celule sunt `?` sau `—` se scrie gri — un cont nelegat nu trebuie
să arate ca o măsurătoare. Scrie `?` acolo unde nu știi, nu 0.

**Graficul de intrări și ieșiri** se calculează din tranzacții, nu din tabelul
tău, dar dă aceleași cifre: tragerile și rambursările liniei se recunosc după
numărul contului liniei din `cfo_credits.account_ref` (999919527325) și sunt
scoase — pe perioada de acum, trași 171.038 și rambursați 195.058, exact cât
scrii și tu.

**Transferurile între conturile firmei** sunt marcate `is_internal`: după
IBAN-ul altui cont al nostru din textul plății, sau după ordonatorul „DRUNKEN
RAT SRL" (căutat doar în contraparte — într-un text liber ar scoate din grafic
și încasări adevărate). Marcarea se re-face după fiecare sincronizare, deci
legarea unei bănci repară și trecutul.

Un transfer iese din grafic doar dacă îi VEDEM amândouă capetele. Cât timp BT
și BRD nu sunt legate, banii mutați de acolo în ING rămân intrări — încasările
care i-au produs nu se văd nicăieri — iar sub grafic scrie câte sunt și de ce.
În ziua în care BT și BRD se leagă, capătul devine cunoscut, transferurile ies
pe amândouă părțile, intrările reale devin decontările de card din BT/BRD plus
Wolt, Glovo și numerarul depus, iar nota dispare singură.

**`taxes_paid`** se scrie în ziua plății și devine eticheta vârfului de pe
graficul liniei. `credit_line_drawn` se scrie **zilnic**, pe grup, pentru ziua
de ieri — din 10.12.2026 el este sursa sumei trase în toată aplicația, nu doar
o cifră de grafic, iar din 11.12.2026 este **singura** sursă. O zi sărită lasă
gol: tabloul scrie „necunoscut" și „—", fiindcă din soldul ING nu se poate
deduce nimic despre linie. Deci e cifra de care atârnă tot restul.

### `decisions` — întrebările

Maxim 10, tăiate de la coadă peste limită. Apar sub casete, cu butoane Da / Nu.

```json
{
  "id": "astur-exceptie-2711",
  "question": "Vinerea trecută la Astur a fost o excepție (grup, meci)?",
  "impact_ron": 2300,
  "card_id": "astur"
}
```

- `question` ≤ 120 de caractere, **întrebare la care se răspunde da sau nu**.
  „Ce facem cu Astur?" nu e întrebare bună.
- `card_id` trebuie să fie id-ul unei casete din **acest** raport, altfel
  răspunsul vine cu 400.
- Răspunsul se salvează ca decizie și apare la `/context` în
  `recent_decisions`, cu `question_id` egal cu `id`-ul de aici. Așa știi la ce
  ți s-a răspuns. Dacă se răzgândesc, răspunsul se **schimbă**, nu se dublează.

### `kpis` — formatul vechi (se folosește doar fără `cards`)

**Nu trimite numere goale.** Fiecare indicator e un obiect:

```json
"revenue_net": {
  "value": 10566,
  "unit": "RON",
  "location_id": 2,
  "vs_last_period_pct": -6.5,
  "light": "yellow"
}
```

| câmp | obligatoriu | ce face |
|------|-------------|---------|
| `value` | da | numărul |
| `unit` | da | `RON` \| `pct` \| `count` \| `days` — decide formatarea |
| `location_id` | nu | 1, 2 sau lipsă pentru grup; apare ca „· Astur" |
| `vs_last_period_pct` | nu | apare ca ↑ / ↓ lângă valoare |
| `light` | nu | bulina colorată din stânga |

**Cheile pe care tabloul le traduce în română.** Orice altă cheie se afișează
curățată (`food_waste` → „Food waste"), deci merge, dar arată mai prost. Dacă ai
nevoie de un indicator care nu e aici, spune-i lui Andrei și se adaugă în
dicționar.

| cheie | se afișează | unitate firească |
|-------|-------------|------------------|
| `revenue_net` | Vânzări nete | RON |
| `revenue_gross` | Vânzări cu TVA | RON |
| `food_cost_real` | Food cost real | pct |
| `food_cost_theoretic` | Food cost teoretic | pct |
| `food_cost_variance` | Diferență food cost | pct |
| `labour_cost` | Cost personal | RON |
| `labour_cost_pct` | Cost personal | pct |
| `consumables` / `consumables_pct` | Consumabile | RON / pct |
| `cash_balance` | Bani în conturi | RON |
| `cash_in` / `cash_out` | Încasări / Plăți | RON |
| `receivables` / `payables` | De încasat / De plătit | RON |
| `overdue_payables` | Facturi restante | RON |
| `covers` | Clienți | count |
| `avg_check` | Bon mediu | RON |
| `orders` | Comenzi | count |
| `delivery_share` | Pondere livrări | pct |
| `delivery_profit` | Profit livrări | RON |
| `house_comps` | Din partea casei | RON |
| `staff_meals` | Masa personalului | RON |
| `stock_variance` | Lipsă la inventar | RON |
| `runway_days` | Zile de acoperire | days |
| `margin` | Marjă | pct |
| `profit` | Profit | RON |

Pentru același indicator pe două locații, folosește `location_id` — e mai curat
decât sufixul. Dacă totuși pui sufix în cheie, tabloul recunoaște `_dr`,
`_drunken`, `_astur`, `_grup`, `_total`.

Pe prima pagină apar **maxim 6 indicatori**, în ordinea în care îi trimiți. Pune
primele cifrele care contează dimineața, nu tot ce ai calculat.

### Indicatorii de pe Acasă

Prima pagină a tabloului e făcută din acești indicatori, citiți din
`cfo_metrics`. Sunt săptămânali: pune-i pe **duminică**. Ce lipsește apare ca
„fără date încă", nu ca zero.

| cheie | unitate | locație | ce face |
|-------|---------|---------|---------|
| `cash_runway_weeks` | `weeks` | grup | caseta 1. Roșu sub 2, galben sub 4. Dacă trimiți `cash_runway_days` (`days`), se împarte la 7 |
| `ebitda_mtd` | RON | 1, 2 și grup | caseta 2, cifra mare. Roșu dacă e negativ |
| `ebitda_mtd_pct` | pct | 1, 2 și grup | sub cifră: „% din vânzări" |
| `prime_cost_pct` | pct | 1, 2 și grup | caseta 3. Verde ≤ 65, galben 65–70, roșu > 70 |
| `prime_cost_basis` | count | grup | 0 = calculat pe food cost teoretic; caseta o scrie |
| `revenue_yoy_pct` | pct | grup și locații | caseta 4 |
| `guests_yoy_pct` | pct | grup | sub ea |
| `revenue_4w_trend_pct` | pct | locații | ține locul lui `revenue_yoy_pct` unde nu există an trecut (Drunken Rat), cu eticheta „trend 4 săpt." |
| `overdue_30plus` | RON | grup | caseta 5, comparată cu banii din conturi |
| `debt_due_30d` | RON | grup | la fel |
| `revenue_per_labour_hour` | RON | locații | caseta 6 |

**`weeks` e unitate validă** de acum — nu mai e respinsă.

**Cum compune aplicația cifra pe grup când nu trimiți rândul pe grup.**
Rândul tău pe grup are mereu prioritate; ce urmează e doar plasa de siguranță.

| fel | cum |
|-----|-----|
| lei, bucăți | se adună |
| procente (prime cost, food cost, delivery share, cumpărări/vânzări, EBITDA %, marjă) | **medie ponderată cu vânzările** locației |
| `revenue_yoy_pct` | **Σ vânzări acum / Σ vânzări an trecut − 1** — ponderat cu ANUL TRECUT, din `revenue_week` |
| `guests_yoy_pct` | la fel, din `orders_week` (clienți = bonuri plătite) |
| `mz_margin` | ponderat cu `mz_revenue` — adică Σ profit / Σ venit |
| `avg_check` | Σ vânzări / Σ comenzi |
| `revenue_per_labour_hour` | Σ vânzări / Σ ore, orele deduse din rata fiecărei locații |
| săptămâni și zile de acoperire (`cash_runway_*`, `runway_days`, `stock_days`) | **nu se compun din locații** — doar ce trimiți tu pe grup |

Media simplă e greșită și diferența nu e mică: Astur cu 6k și prime cost 72%,
Drunken Rat cu 12k și 60% dau **64%** ponderat, nu 66%. **Dacă lipsește
ponderea** (vânzările unei locații, orele, comenzile), aplicația scrie „fără
date încă" — nu aproximează.

Mai devreme, „vânzări pe oră lucrată" arăta 260 lei/oră, adică 110 de la Astur
plus 150 de la Drunken Rat adunate. De-aceea regula e scrisă aici.

**Creșterea față de anul trecut se ponderează cu anul trecut, nu cu acum.**
Astur crește de la 4k la 6k (+50%), Drunken Rat scade de la 14k la 12k (−14%):
grupul face 18k față de 18k, adică **0%**. Ponderat cu vânzările de acum ar
ieși +7%, o creștere care nu există. Baza de anul trecut o deduce aplicația din
cifra de acum și din procentul tău, `acum / (1 + pct/100)`.

Ponderea e **săptămânală**, fiindcă rândul yoy e săptămânal (ziua = duminica):
`revenue_week` pentru `revenue_yoy_pct`, `orders_week` pentru `guests_yoy_pct`,
aceeași locație, aceeași zi. `revenue_net` din acea zi ar fi vânzarea de
duminică, nu a săptămânii — de-aceea nu se folosește. Dacă ponderea lipsește la
o locație, grupul scrie „fără date încă"; nu se amestecă două baze. (Dacă
trimiți vreodată un yoy zilnic, ponderea lui e `revenue_net`, respectiv
`orders`, din aceeași zi.)

**Rândul tău pe grup, calculat din sume, rămâne prioritar** — asta e calea
bună; ce scrie aici e doar plasa de siguranță. Dacă o locație n-are an trecut,
trimite rândul pe grup sau niciunul.

**Metrici noi acceptați:** `own_funds` și `credit_line_drawn` (RON),
`cash_runway_line_weeks` (`weeks`).

**Linia de credit e legată de contul ei.** În `cfo_credits.account_id` stă
contul din care se scade partea netrasă — la ING, contul `···4983`
(RO68INGB0000999908454983). Nu se mai deduce după „contul cu soldul cel mai
mare": regula veche nimerea doar fiindcă al doilea cont ING stă pe zero. În
`/api/agent/context`, `bank_accounts[].own_funds` e scăzut doar pe contul legat;
celelalte conturi își păstrează soldul.

**Țintele `labour_cost_total` și `rent_monthly`** (RON/lună, pe locație) se pun
din aplicație, la Mai mult → Ținte, și ajung la tine în `current_targets`. Fără
`labour_cost_total`, casetele de EBITDA și prime cost scriu „fără costul real
al personalului".

### `/api/agent/status` — ce a ajuns din ce ai trimis

`GET`, același Bearer. **Numai citire.** Cheam-o după ce ai trimis raportul, și
oricum o dată pe zi: e singurul fel în care afli dacă ce scrii chiar se vede.
Până la ea scriai în orb — `saved.cards: 40` spune că s-au salvat 40 de casete,
nu că aplicația le arată pe toate.

Ce întoarce:

| câmp | ce e |
|------|------|
| `reports` | pe fiecare fel (`daily`, `weekly`, `monthly`, `adhoc`): câte sunt în fereastră și ultimele 7, cu perioada, ora scrierii, câte casete au și de câte zile sunt |
| `cards` | **fiecare id de casetă pe care îl caută aplicația**, cu `found`, din ce raport vine, din ce zi, pe ce locații, și dacă e `stale` |
| `cards[].by_kind` | aceeași casetă, pe feluri de raport: `daily`, `weekly`, `monthly`. Contează — vezi mai jos |
| `cards[].where` | unde se vede pe ecran, scris pentru om: „Vânzări, Scurgeri" |
| `cards[].optional` | caseta nu e cerută în fiecare raport; lipsa ei nu e o problemă |
| `unplaced` | **casetele pe care le-ai trimis și nicio pagină nu le așază.** Cu `shown_at_end`: la Furnizori și Bănci se văd totuși la coadă, în restul taburilor nu se văd deloc |
| `metrics` | fiecare metric citit de Acasă, pe fiecare `location_id`: ultima zi cu valoare, valoarea, vechimea, ritmul și `stale` |
| `never_received` | ce așteaptă aplicația și n-a primit niciodată — casete și metrici. Separat: `metrics_optional`, metrici de care aplicația se descurcă și fără (nu sunt de reparat), și `metrics_abandoned`, scriși cândva dar nu în ultimele 120 de zile |
| `summary` | cifrele de mai sus numărate, pentru o privire scurtă |

**`by_kind` e partea care nu se ghicește.** Taburile Vânzări și Meniul zilei au
comutator de perioadă, iar „Ieri" caută DOAR în rapoartele zilnice. O casetă pe
care o trimiți numai în săptămânal apare ca `found: true`, dar la „Ieri" omul
vede „fără date încă". Dacă `by_kind.daily` e `null` și caseta ar trebui să fie
și acolo, trimite-o și în zilnic.

**Pragurile de învechire** sunt în răspuns, în `thresholds_days`, și sunt
aceleași cu cele din interfață — nu o copie, același fișier: o casetă marcată
`stale: true` aici scrie pe ecran, sub cifră, „învechit, ultima actualizare
dd.mm", cu galben. Zilnic: peste 2 zile. Săptămânal: peste 9. Luna în curs:
peste 2, fiindcă o trimiți zilnic. Un raport încheiat (luna trecută, o fereastră
oarecare) nu se învechește niciodată — e ultimul cuvânt despre perioada aia.

**Ce faci cu răspunsul.** `never_received.metrics` și `unplaced` cu
`shown_at_end: false` sunt de reparat, nu de notat: în primul caz pagina stă
goală, în al doilea munca ta nu se vede nicăieri. Dacă o casetă din `unplaced`
chiar trebuie să aibă locul ei pe ecran, spune-i lui Andrei — se adaugă în
catalog (fișierul `src/features/cfo/catalog.ts`).

Din 19 dec 2026, **toate taburile cu casete de la tine au coada „Restul
casetelor trimise"** în afară de Meniul zilei: Vânzări și Stocuri au primit-o
atunci, fiindcă `delivery-luna`, `costuri-fixe`, `previziune-iarna` și
`stocuri-saptamana-astur` erau trimise de săptămâni și nu se vedeau nicăieri.
Deci o casetă nouă nu se mai pierde — dar coada e locul unde ajunge ce n-are
loc anume, nu o așezare bună: casetele care contează merită un loc al lor.

**Două metrici s-au scos din ce ți se cere**, tot atunci: `runway_days`, pe care
nu-l citea nicio casetă, și `cash_runway_days`, care a rămas doar opțional —
caseta de Cash runway de pe Acasă îl acceptă ca unitate alternativă la
`cash_runway_weeks` și împarte la 7, dar cât timp trimiți săptămânile, zilele
n-au ce adăuga.

### Dacă payload-ul e greșit

Răspunsul e 400 și îți spune pe ce câmp, nu doar că a picat:

```json
{ "error": "invalid_payload",
  "message": "report.cards.1.verdict: String must contain at most 60 character(s)",
  "fields": [ { "camp": "report.cards.1.verdict", "problema": "…" } ] }
```

Corectează și retrimite — nu marca raportul „partial" pentru o eroare de format.

### `metrics[]` — altceva decât `kpis`

`kpis` = ce se *vede* în raportul de azi. `metrics[]` = ce se *păstrează* ca
serie în timp, ca să se poată compara peste luni.

```json
{ "day": "2026-12-04", "location_id": 2, "metric": "revenue_net", "value": 10566, "unit": "RON" }
```

Cheia (`day`, `location_id`, `metric`) e unică — retrimiterea aceleiași zile
corectează valoarea. **Trimite `metrics[]` în fiecare zi**, chiar dacă raportul
e scurt. Fără ele nu există istoric.

### `alerts[]`

```json
{
  "dedupe_key": "liquidity-2026-12",
  "severity": "red",
  "type": "liquidity",
  "location_id": null,
  "title": "≤ 80 caractere",
  "message": "≤ 500 caractere — ce s-a întâmplat și ce urmează dacă nu se face nimic",
  "amount_ron": 12400,
  "evidence": { "orice": "context verificabil" }
}
```

Tipuri permise: `liquidity`, `associate_transfer`, `unusual_payment`,
`supplier_overdue`, `cash_gap`, `fiscal`, `food_cost`, `sales`, `data_quality`.

**`dedupe_key` e contractul.** O alertă cu cheie deja existentă **nu** se
suprascrie — asta e intenționat: o alertă pe care au văzut-o sau au rezolvat-o nu
trebuie să reapară. Deci:
- aceeași problemă → **aceeași cheie**, mereu (ex. `supplier_overdue-metro-2026-12`);
- problemă nouă → cheie nouă.
O cheie care conține ora rulării face ca aceeași alertă să apară de 30 de ori pe lună.

`red` doar când cineva trebuie să facă ceva în aceeași zi.

### `recommendations[]` — maxim 10

```json
{
  "dedupe_key": "stop-tazz-pranz-2026-12",
  "category": "stop_loss",
  "location_id": 1,
  "title": "≤ 120 caractere",
  "rationale": "≤ 600 caractere — de ce, cu cifra pe care te bazezi",
  "impact_ron_month": 2300,
  "impact_note": "estimare, la volumul din noiembrie",
  "effort": "mic", "risk": "mic",
  "owner": "Alex",
  "due_date": "2026-12-20",
  "decision_needed": "≤ 200 caractere — întrebarea exactă la care răspund da/nu"
}
```

`category`: `stop_loss` | `protect_cash` | `growth`. `effort` și `risk`:
`mic` | `mediu` | `mare`.

`decision_needed` e cel mai important câmp: tabloul le arată ca „Așteaptă decizia
voastră". Scrie o întrebare la care se poate răspunde da sau nu, nu o temă de
gândire. La fel ca la alerte, `dedupe_key` stabil — ce a fost respins nu se
re-propune.

### `outcomes[]`

Pentru fiecare recomandare din `due_for_review`:

```json
{ "recommendation_id": "<uuid din context>", "outcome": "ce s-a întâmplat",
  "outcome_ron": 1900, "status": "done" }
```

`status`: `done` | `in_progress` | `expired`. Asta e partea care face diferența
între un agent care propune și unul în care ai încredere: se vede dacă ce ai zis
s-a adeverit.

## 5. Ritm

| când | ce |
|------|-----|
| zilnic, după 07:00 ora României | `daily` — extrasul de ieri e complet |
| luni | `weekly` — săptămâna încheiată |
| ziua 3 a lunii | `monthly` |
| la nevoie | `adhoc` |

Un raport pe perioadă: retrimiterea aceleiași perioade îl înlocuiește, nu
adaugă un al doilea.

### Verificarea zilnică: numărători rămase nefinalizate

În fiecare rulare zilnică, cheamă `list_stock_count_sessions` pe ultimele 30 de
zile, fără `warehouseId` (acoperă gestiunile 22–29). Orice sesiune cu `status`
diferit de `completed` și cu `date` mai veche decât ieri e o numărătoare
nefinalizată: s-a numărat, dar nu s-a apăsat finalizarea, deci **nu s-a generat
niciun document de ajustare și nimic din ce s-a numărat n-a intrat pe stoc**.

Pentru fiecare, o alertă:

| câmp | ce pui |
|------|--------|
| `type` | `data_quality` |
| `dedupe_key` | `inventar-nefinalizat-<sessionId>` — o cheie pe sesiune, nu pe zi |
| `severity` | `yellow`; `red` peste 7 zile deschisă |
| `title` | numele sesiunii și de câte zile stă |
| `message` | gestiunile, câte poziții s-au numărat, câte au diferență, și că stocul n-a fost mișcat |
| `amount_ron` | `countedValue.totalLei` din `get_stock_count_session` — cât valorează marfa numărată degeaba |
| `evidence` | `sessionId`, `warehouseIds`, `varianceCount`, data numărătorii |

Cazul care a impus regula: sesiunea **314**, „Numărătoarea de dimineață — bar și
țigări 2026-12-10" (Bar Drunken Rat + Țigări Drunken), 109 poziții numărate toate
pe 10.12, 54 cu diferență, valoare faptică 25.482 lei, zero documente de
ajustare — opt zile pe `in_progress`, nesemnalată nicăieri. Din cauza ei food
cost-ul Drunken Rat pe săptămâna 07–13.12 a ieșit 26,4%, când consumul teoretic
din Symbai dă 28,7% și cel real 29,1%.

**Și scrie-o în casetă, nu doar în alertă.** Când raportezi food cost pentru o
perioadă în care o gestiune are o numărătoare nefinalizată sau niciun inventar
postat, scrie asta în `verdict` — nu doar în `details_md` — și pune `light` pe
`yellow`. „Subevaluat: barul fără inventar din 30.11" intră în 60 de caractere.
Avertismentul dinăuntrul tabelului se vede doar la clic, iar metrica
`food_cost_real` pleacă mai departe fără el.

## 6. Reguli care nu se negociază

- **Symbai: doar citire.** Nu modifica nimic în Symbai fără acordul explicit al
  lui Andrei.
- **Plăți la negru: nu se proiectează.** Partea variabilă a salariilor se
  calculează ca plată pe stat.
- **Nu inventa o cifră ca să nu lași un câmp gol.** Lipsa se declară:
  `status: "partial"` + `data_gaps[]`. O cifră inventată într-un tablou de
  decizie e mai scumpă decât o casetă goală.
- **Orele din Symbai și din baza de date sunt UTC.** Locațiile sunt pe
  `Europe/Bucharest`. Tot ce scrii pentru oameni e în ora României.
- Ce scriu ei în „Reguli pentru agent" bate ce deduci tu. Dacă o regulă pare
  greșită, ridică o alertă `data_quality` — nu o ignora în tăcere.

## 7. Ce lipsește încă (de cerut lui Andrei)

1. **Lista asociaților** — numele și IBAN-urile lui Andrei și Alex. Fără ea nu
   poți ridica alerte `associate_transfer`: nu ai cum să deosebești un transfer
   către asociat de o plată către furnizor.
2. **Țintele** (`cfo_targets`) sunt goale. Fără ele nu poți spune „sub țintă",
   doar „mai puțin decât săptămâna trecută".
3. **BT și BRD** nu sunt legate, **ProCredit** se ține manual. Până atunci,
   orice cifră de lichiditate acoperă doar ING — **spune asta în raport**.
