# Modulul Marketing din aplicația CP — notă pentru sesiunile Claude care lucrează pe aplicație

Scrisă pe 05.12.2026, din sesiunea Claude Code care a construit modulul (ramura
`claude/wizardly-mendel-0anktt`). Citește-o înainte să atingi aplicația, baza de date sau
publicarea pe Vercel: **modulul Marketing rulează în aceeași aplicație și pe aceeași bază ca CP.**

## 1. Pe scurt

- În aplicația CP există un modul **Marketing** (`/marketing`), folosit zilnic de **Bianca**
  (biancacristina.muresan@gmail.com, rol `marketing`). Andrei îl vede ca `owner`.
- Bianca se loghează pe **https://astur-cp.vercel.app** cu email și parolă și vede **doar**
  Marketing (navigația ascunde producția, rețetele și stocul pentru rolul ei).
- În modul lucrează un **agent de marketing** (Claude, prin Edge Function-ul `marketing-agent`):
  plan săptămânal, chat cu Bianca (cu poze și acțiuni în aplicație), story cu meniul zilei,
  pachete și mesaje pentru evenimente, răspunsuri la recenzii, raport lunar.
- Agentul din aplicație și sesiunile Claude Code sunt separate: agentul nu vede conversațiile
  noastre, ci doar ce e în aplicație (profilul brandului, regulile de lucru, meniul zilei,
  planul, evenimentele).

## 2. Unde e codul — atenție la ramuri

| Ramura | Ce are |
|---|---|
| `claude/wizardly-mendel-0anktt` | Modulul Marketing **complet**. De aici e publicat ce rulează acum pe Vercel și pe Supabase. |
| `claude/roluri-locatii` | Reforma (roluri pe locații, conturi, manual de operare). S-a desprins din ramura de marketing pe 19.10.2026 (commit `e55f747`), deci **nu are ultimele 9 commit-uri de marketing** (lista mai jos). |

Commit-urile de marketing care lipsesc din `claude/roluri-locatii`:

- `8a3e56c` ciornele din formulare rămân în telefon (localStorage) la schimbarea tabului
- `2fe696c` „Reguli de lucru”: coloana `marketing_brands.working_rules`, unealta de chat `save_rule`
- `e6123a8` `index.html` în română + `notranslate` (Chrome traducea zilele)
- `a92276e` planul săptămânal se face **sâmbăta**, pentru săptămâna următoare
- `d6a42a5` prețul scris doar ca număr apare cu „lei” pe story
- `e69c3cd` planul vede și ciornele recente; chatul nu mai pretinde fișiere create
- `c1e8efb` meniul zilei se salvează singur; bara de taburi lipită sus
- `f0425b8` preț pe fiecare fel principal; meniul se preia de la o săptămână la alta
- `f6f8809` chatul își vede acțiunile din istoric

**Actualizare 08.12.2026:** ramura `claude/dashboard-firma` (panoul firmei, publicată pe
06.12) pornește din ultima versiune de marketing, deci le are pe toate. Pe 08.12, ramura de
marketing a fost adusă la zi cu `claude/dashboard-firma` (fast-forward) și are în plus
reparația casetei de scris din Chat (`ChatTab.tsx`): pe telefon, caseta stă deasupra barei de
navigare fixe de jos din `Layout.tsx`. Bara are `md:hidden` și cam 60px; dacă îi schimbi
înălțimea, schimbă și `bottom-[calc(3.75rem+…)]` din `ChatTab.tsx`.

**Înainte de orice publicare din altă ramură, adu în ea `claude/wizardly-mendel-0anktt`
(merge).** Altfel, publicarea șterge funcții pe care Bianca le folosește zilnic: salvarea
automată a meniului, prețurile pe fiecare fel principal, regulile de lucru, ciornele.

## 3. Ce e live acum (verificat 05.12.2026)

**Vercel:** proiectul `astur-cp` (echipa `andrei24`), URL https://astur-cp.vercel.app.
**Se publică doar cu `scripts/publica.py`** (urcă `dist/` + funcțiile din `api/` + `vercel.json`),
după `npm run build` cu `VITE_LOGIN_MODE=email`. Un upload doar cu `dist/` șterge funcțiile
`api/agent/*` ale panoului firmei. Nu e legat de un build automat din GitHub.
Pe același cont Vercel mai e proiectul **net-worth**: nu se atinge.

**Supabase** (proiectul `yofkshosferlwknngdnm`): migrările de marketing aplicate pe live sunt
`20261011000000` … `20261014000000` și `20261026000000_brand_working_rules`.
**Migrările reformei (`20261024000000` … `20261025000000`) nu sunt aplicate pe live.** Au
versiuni mai mici decât `20261026000000`, deci la aplicare trebuie rulate în afara ordinii
(ex. `supabase db push --include-all`) sau direct în SQL, cu înregistrare în
`supabase_migrations.schema_migrations`.

`20261024000005_restrange_marketing.sql` e compatibilă cu modulul: ecranele de Marketing nu
citesc producția, HACCP-ul sau stocurile, iar agentul folosește cheia de serviciu.

**Tabele de marketing:** `marketing_brands` (profilul Astur, inclusiv `menu_text`, `event_info`,
`working_rules`), `marketing_items` (postări, oferte, răspunsuri la recenzii, rapoarte; statusuri
și rezultate), `marketing_runs`, `marketing_chat_messages`, `daily_menus`, `event_packages`,
`event_leads`, plus `competitors` / `competitor_*` (Iscoada). Bucket-uri: `brand-assets`
(public), `marketing-uploads` (privat, poze din chat). Rolul `marketing` e în enum-ul
`staff_role` și are politici RLS proprii.

**Edge Functions:** `marketing-agent` (activ) și `competitor-scan` (Iscoada, **oprită** la
cererea lui Andrei; job-ul cron `competitor-scan` e inactiv și rămâne așa).
Secrete folosite: `ANTHROPIC_API_KEY`, `COMPETITOR_SCAN_CRON_SECRET`.

**Cron (pg_cron):** `marketing-weekly` sâmbăta 06:00 UTC (copiază întâi meniul zilei pe
săptămâna următoare, apoi face planul), `marketing-monthly` pe 1 ale lunii.

**Autentificare online:** doar email + parolă; înscrierea e oprită; funcția
`get_login_email_by_pin` e revocată pe live pentru `anon` și `authenticated`
(`supabase/cron/online_hardening.sql`). Autentificarea cu PIN rămâne pentru build-ul fără
`VITE_LOGIN_MODE=email`.

## 4. Fișierele modulului

- `src/features/marketing/` — `MarketingPage.tsx` (taburi: Meniul zilei, Plan, Evenimente,
  Chat, Recenzii, Meniu, Rezultate, Profil), `StoryTab.tsx` + `storyRenderer.ts` (story 1080×1920,
  logo „astur.” + GASTRO BAR, schema de culori Salvie, accesibilă pentru daltonism),
  `ChatTab.tsx`, `EventsTab.tsx`, `ResultsTab.tsx`, `ItemCard.tsx`, `api.ts`, `useDraft.ts`.
- `supabase/functions/marketing-agent/` — `agent.ts` (prompturi și unelte), `index.ts` (sarcini,
  autentificare, context).
- `src/App.tsx` și `src/components/Layout.tsx` — ruta `/marketing` și navigația pe rolul
  `marketing`. **Ramura reformei a modificat ambele fișiere**: la merge, păstrează ambele părți.
- `public/brand/` — logo-ul și pozele de profil.

## 5. Reguli de lucru pentru modul

- **Profilul brandului și „Reguli de lucru” sunt ale Biancăi.** Agentul adaugă reguli din chat
  când ea stabilește ceva „de acum înainte”. Nu le rescrie fără să întrebi.
- **Agentul nu publică nimic singur**: tot ce face intră ca ciornă, iar Bianca aprobă.
- **Meniul zilei la Astur:** luni–vineri 12–16; o ciorbă, o supă cremă și 3 feluri principale,
  **fiecare cu prețul lui**; ciorba sau supa cremă sunt incluse. Se repetă de la o săptămână la
  alta, iar Bianca schimbă doar ce diferă.
- **Evenimente în interior:** 25–50 de persoane (64 de locuri, e nevoie de spațiu); avans 10%;
  31.12.2026 e rezervat.
- **Promoțiile** se propun doar când Bianca anunță că sunt active; altfel se promovează produse
  selectate, fără reduceri inventate.

## 6. Ce ar folosi agentul de marketing din munca reformei

Analiza din 24.10 (în `CLAUDE.md` pe `claude/roluri-locatii`) spune că la Astur meniul zilei
face ~20% din vânzările de luni–vineri, prânzul ~60%, după ora 20 sub 7%, evenimentele și
platourile ~9%, livrările ~11%, bonul mediu ~125 lei, iar **pizza doar ~3,4%**. Cu acordul lui
Andrei (05.12.2026), cifrele sunt în profilul de marketing (`marketing_brands.extra_notes`,
„CUM VINDE ASTUR”), iar agentul alege produsele promovate după ele. Când analiza se
actualizează, actualizează și paragraful acela.
