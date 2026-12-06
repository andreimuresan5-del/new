// Supabase Edge Function: sincronizarea zilnică a conturilor bancare ale firmei.
//
// Preluată din `supabase/functions/sync-balances/index.ts` al aplicației personale
// `net worth` (funcțiile syncEnableBanking, importEbTransactions, applyCategoryRules).
// Restul fișierului de acolo — IBKR, cursuri valutare, snapshot de avere netă — nu
// are ce căuta aici și nu a fost preluat.
//
// Comentariile cu date de incident sunt lecții plătite în producție. Nu le scoate.
//
// Pornire:
//   - din cron (pg_cron), cu antetul x-cron-secret = SYNC_CRON_SECRET
//   - manual, din aplicație, de către un administrator
//
// Deploy: supabase functions deploy sync-banca
// Secrets: EB_APP_ID, EB_PRIVATE_KEY_B64, SYNC_CRON_SECRET

import { createClient } from "npm:@supabase/supabase-js@2";
import { ebFetch, pickBalance } from "../_shared/enablebanking.ts";

const admin = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function isOwner(req: Request): Promise<boolean> {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return false;
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return false;
  const { data: profile } = await admin
    .from("staff_profiles").select("role").eq("id", data.user.id).maybeSingle();
  return profile?.role === "owner";
}

// ---------------------------------------------------------------- solduri

async function syncSolduri(): Promise<{ detached: string[]; emptied: string[] }> {
  const { data: institutions } = await admin
    .from("bank_institutions")
    .select("id, name, eb_session_id, consent_expires_at")
    .eq("status", "active")
    .not("eb_session_id", "is", null);

  const detached: string[] = [];
  const emptied: string[] = [];

  for (const inst of institutions ?? []) {
    // Backfill: băncile conectate înainte de coloana consent_expires_at n-au data
    // expirării — o citim o singură dată din sesiunea Enable Banking.
    if (!inst.consent_expires_at) {
      const sessRes = await ebFetch(`/sessions/${inst.eb_session_id}`);
      if (sessRes.ok) {
        const sess = await sessRes.json();
        const validUntil = sess.access?.valid_until ?? null;
        if (validUntil) {
          await admin.from("bank_institutions")
            .update({ consent_expires_at: validUntil }).eq("id", inst.id);
        }
      }
    }

    const { data: accounts } = await admin
      .from("bank_accounts")
      .select("id, eb_account_uid")
      .eq("institution_id", inst.id)
      .not("eb_account_uid", "is", null);

    let hadError = false;
    for (const acc of accounts ?? []) {
      const res = await ebFetch(`/accounts/${acc.eb_account_uid}/balances`);

      if (res.status === 401 || res.status === 403) {
        // Consimțământ expirat — omul trebuie să reconecteze banca, pe site-ul ei.
        await admin.from("bank_institutions")
          .update({ status: "consent_expired" }).eq("id", inst.id);
        hadError = true;
        break;
      }

      if (res.status === 400 || res.status === 404) {
        // Cont închis sau scos din consimțământ: îl dezlegăm ca să nu mai fie
        // interogat. Nu e o eroare de sincronizare — restul băncii e sănătos,
        // altfel un singur cont mort ar bloca la nesfârșit `last_synced_at`.
        // Pe 20 oct 2026 toate conturile Revolut au primit 400/404 și au fost
        // dezlegate ÎN TĂCERE: banca a rămas „active", fără niciun cont de
        // interogat, iar soldurile au înghețat două zile fără nicio eroare
        // raportată. Dezlegarea rămâne, dar acum se RAPORTEAZĂ.
        console.log(`Cont inaccesibil (${res.status}) — dezleg ${acc.id}`);
        await admin.from("bank_accounts")
          .update({ eb_account_uid: null }).eq("id", acc.id);
        detached.push(`${inst.name}: cont dezlegat (HTTP ${res.status})`);
        continue;
      }

      const body = await res.json();
      if (!res.ok) {
        console.error(`Solduri eșuate pentru ${inst.name}: ${JSON.stringify(body).slice(0, 300)}`);
        hadError = true;
        continue;
      }

      const toate = body.balances ?? [];
      const balance = pickBalance(toate);
      if (balance === null) continue;

      // Păstrăm ȘI tipul soldului ales, ȘI toate variantele primite. La ING,
      // contul are linie de credit, iar „disponibil" include linia netrasă:
      // fără tip, nu se poate spune dacă cifra afișată sunt bani proprii sau
      // credit neatins.
      const ales = toate.find(
        (b: { balance_type?: string; balance_amount?: { amount?: string } }) =>
          Number(b?.balance_amount?.amount) === balance,
      );

      await admin.from("bank_accounts")
        .update({
          current_balance: balance,
          balance_type: ales?.balance_type ?? null,
          balances_raw: toate,
          updated_at: new Date().toISOString(),
        })
        .eq("id", acc.id);
      await admin.from("bank_balances_history")
        .insert({ account_id: acc.id, balance });
    }

    // Bancă fără niciun cont legat = nu mai poate fi sincronizată. Trebuie
    // reconectată, deci o marcăm ca atare în loc să raportăm succes.
    const { count } = await admin
      .from("bank_accounts")
      .select("id", { count: "exact", head: true })
      .eq("institution_id", inst.id)
      .not("eb_account_uid", "is", null);

    if ((count ?? 0) === 0) {
      emptied.push(inst.name);
      await admin.from("bank_institutions")
        .update({ status: "consent_expired" }).eq("id", inst.id);
      continue;
    }

    if (!hadError) {
      await admin.from("bank_institutions")
        .update({ last_synced_at: new Date().toISOString() }).eq("id", inst.id);
    }
  }

  return { detached, emptied };
}

// ---------------------------------------------------------------- tranzacții

// ING nu trimite cealaltă parte în câmpuri. Verificat pe 393 de tranzacții din
// 5 dec 2026: `creditor`/`debtor` sunt goale la toate, iar `creditor_account` și
// `debtor_account` conțin IBAN-ul NOSTRU, nu al celuilalt. Tot ce se știe despre
// cine a primit sau a trimis banii e în textul plății:
//
//   ieșire:  "Beneficiary, Curelet G Cristi Ex Rest Lemn, To account, RO43UGBI…"
//   intrare: "Ordering party, WOLT LICENSE SERVICES OY, From account, RO14CITI…"
//   card:    "Card number, **** 8786, Transaction at, UBER *TRIP NL, Authorization…"
//   intern:  "To account, 999919527325"  (linia de credit, fără IBAN)
//
// Deci se citește din text. E o extragere, nu un câmp primit — de-aceea
// răspunsul brut rămâne salvat, iar `counterparty_source` spune de unde vine.
const IBAN = /\b[A-Z]{2}\d{2}[A-Z0-9]{10,28}\b/;

function dinText(text: string | null): { nume: string | null; iban: string | null } {
  if (!text) return { nume: null, iban: null };

  const beneficiar = /(?:Beneficiary|Ordering party)\s*,\s*([^,]+?)\s*,\s*(?:To|From) account/i.exec(text);
  if (beneficiar) {
    return { nume: beneficiar[1].trim(), iban: IBAN.exec(text)?.[0] ?? null };
  }

  const comerciant = /Transaction at\s*,\s*(.+?)\s*,\s*Authorization/i.exec(text);
  if (comerciant) {
    return { nume: comerciant[1].replace(/\s{2,}/g, " ").trim(), iban: null };
  }

  return { nume: null, iban: IBAN.exec(text)?.[0] ?? null };
}

// Hash scurt determinist pentru dedup când banca nu dă entry_reference/transaction_id
function txHash(input: string): string {
  let h = 5381;
  for (let i = 0; i < input.length; i++) h = ((h << 5) + h + input.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

async function importaTranzactii(): Promise<number> {
  const { data: accounts } = await admin
    .from("bank_accounts")
    .select("id, eb_account_uid, iban")
    .not("eb_account_uid", "is", null);

  // Toate IBAN-urile firmei. ING pune contul propriu în câmpurile de creditor și
  // debitor; fără lista asta, fiecare plată ar arăta ca un transfer către noi înșine.
  const ibanurileNoastre = new Set(
    (accounts ?? []).map((a) => (a.iban ?? "").replace(/\s/g, "")).filter(Boolean),
  );

  let imported = 0;

  for (const acc of accounts ?? []) {
    // Incremental: de la ultima tranzacție cunoscută minus 3 zile (băncile mai
    // corectează înregistrări în urmă); primul import ia 90 de zile.
    const { data: last } = await admin
      .from("bank_transactions")
      .select("booking_date")
      .eq("account_id", acc.id)
      .order("booking_date", { ascending: false })
      .limit(1)
      .maybeSingle();

    const fromMs = last
      ? new Date(last.booking_date).getTime() - 3 * 864e5
      : Date.now() - 90 * 864e5;
    const dateFrom = new Date(fromMs).toISOString().slice(0, 10);

    let continuationKey: string | null = null;
    let pages = 0;
    do {
      const params = new URLSearchParams({ date_from: dateFrom });
      if (continuationKey) params.set("continuation_key", continuationKey);
      const res = await ebFetch(`/accounts/${acc.eb_account_uid}/transactions?${params}`);
      const body = await res.json();
      if (!res.ok) {
        console.error(`Tranzacții eșuate pentru contul ${acc.id}: ${JSON.stringify(body).slice(0, 300)}`);
        break;
      }

      const rows = (body.transactions ?? []).map((t: Record<string, any>) => {
        const direction = t.credit_debit_indicator === "CRDT" ? "in" : "out";
        const description = (t.remittance_information ?? []).join(" ").trim()
          || t.bank_transaction_code?.description || null;
        // Întâi câmpurile structurate, dacă banca le trimite (ING nu le trimite).
        const numeDinCamp = direction === "out"
          ? (t.creditor?.name ?? null)
          : (t.debtor?.name ?? null);
        const ibanDinCamp = direction === "out"
          ? (t.creditor_account?.iban ?? null)
          : (t.debtor_account?.iban ?? null);
        // IBAN-ul nostru nu e contraparte. ING pune contul propriu în amândouă
        // câmpurile, iar fără verificarea asta fiecare plată ar arăta ca și cum
        // firma și-ar fi trimis bani singură.
        const ibanCurat = ibanDinCamp ? String(ibanDinCamp).replace(/\s/g, "") : null;
        const ibanValid = ibanCurat && !ibanurileNoastre.has(ibanCurat) ? ibanCurat : null;

        const extras = dinText(description);
        // Și IBAN-ul scos din text trebuie trecut prin aceeași verificare: textul
        // unei mișcări între conturile firmei conține tot IBAN-ul nostru
        // ("From account, RO68INGB…"), iar fără filtru am scrie că firma și-a
        // trimis bani singură — exact genul de rând pe care agentul l-ar ridica
        // drept transfer neobișnuit.
        const ibanTextCurat = extras.iban ? extras.iban.replace(/\s/g, "") : null;
        const ibanDinText = ibanTextCurat && !ibanurileNoastre.has(ibanTextCurat)
          ? extras.iban
          : null;
        // Bani mutați între conturile firmei. Se vede acum, cât timp IBAN-ul e
        // încă în mână: mai jos îl scoatem din contraparte, și semnul s-ar pierde.
        const intern = Boolean(
          (ibanTextCurat && ibanurileNoastre.has(ibanTextCurat)) ||
          (ibanCurat && ibanurileNoastre.has(ibanCurat) && ibanCurat !== (acc.iban ?? "").replace(/\s/g, "")),
        );
        const counterparty = numeDinCamp ?? extras.nume;
        const counterpartyIban = ibanValid ?? ibanDinText;
        const sursaContraparte = numeDinCamp || ibanValid
          ? "bank"
          : (extras.nume || ibanDinText ? "parsed" : null);
        const ref = t.transaction_id ?? t.entry_reference
          ?? txHash(`${t.booking_date}|${t.transaction_amount?.amount}|${direction}|${description ?? ""}`);
        // PDNG = încă neînregistrată. O păstrăm, marcată ca atare: dacă n-ar fi
        // importată, agentul n-ar avea de unde să o ceară când are nevoie de ea.
        const status = String(t.status ?? "BOOK").toUpperCase().startsWith("PDNG")
          ? "pending" : "booked";
        const bankCode = t.bank_transaction_code?.code
          ?? t.bank_transaction_code?.sub_family_code
          ?? t.bank_transaction_code?.description
          ?? null;
        return {
          account_id: acc.id,
          // Cheia de deduplicare folosește id-ul NOSTRU de cont, nu eb_account_uid:
          // uid-ul se schimbă la fiecare reautorizare, iar pe 7 oct 2026 asta a
          // reimportat 25 de tranzacții deja existente, ca rânduri noi.
          external_id: `${acc.id}|${ref}`,
          amount: Math.abs(Number(t.transaction_amount?.amount ?? 0)),
          currency: t.transaction_amount?.currency ?? "RON",
          direction,
          description,
          counterparty,
          counterparty_iban: counterpartyIban,
          counterparty_source: sursaContraparte,
          is_internal: intern,
          reference: t.entry_reference ?? t.transaction_id ?? null,
          bank_code: bankCode,
          status,
          booking_date: t.booking_date ?? t.value_date ?? new Date().toISOString().slice(0, 10),
          value_date: t.value_date ?? null,
          // Numai dacă banca dă un MOMENT. ING trimite o dată ("2026-12-03"), iar
          // scrisă într-un câmp de timp ar deveni "2026-12-03 00:00:00" — o oră
          // pe care n-a spus-o nimeni. Data ei se păstrează în `raw` și pleacă
          // spre agent ca `transaction_date`.
          booked_at: typeof t.transaction_date === "string" && t.transaction_date.includes("T")
            ? t.transaction_date
            : null,
          // Răspunsul băncii, ca atare: reclasificarea se face la citire, fără re-import.
          raw: t,
        };
      }).filter((r: { amount: number }) => r.amount > 0);

      if (rows.length > 0) {
        // `.select()` după upsert întoarce DOAR rândurile chiar inserate. Fără el
        // am număra tot ce am trimis, inclusiv ce exista deja, și aplicația ar
        // raporta „120 mișcări citite" la o rulare în care n-a intrat nimic nou.
        const { data: inserate, error } = await admin
          .from("bank_transactions")
          .upsert(rows, { onConflict: "external_id", ignoreDuplicates: true })
          .select("external_id");
        if (error) console.error(`Upsert tranzacții eșuat: ${error.message}`);
        else imported += (inserate ?? []).length;
      }

      continuationKey = body.continuation_key ?? null;
      pages++;
    } while (continuationKey && pages < 20);
  }

  return imported;
}

// Aplică regulile pe tranzacțiile necategorisite, în ordinea priorității
async function aplicaReguli() {
  const { data: rules } = await admin
    .from("bank_category_rules")
    .select("pattern, category_id, amount, direction")
    .order("priority", { ascending: true });

  for (const rule of rules ?? []) {
    // Între ghilimele: virgulele din pattern ar fi altfel separatori de condiții în .or()
    const pattern = `"%${rule.pattern.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}%"`;
    let query = admin
      .from("bank_transactions")
      .update({ category_id: rule.category_id })
      .is("category_id", null)
      .or(`description.ilike.${pattern},counterparty.ilike.${pattern}`);
    if (rule.amount != null) query = query.eq("amount", rule.amount);
    // Fără asta, o regulă de cheltuială prinde și încasarea de la aceeași contrapartidă
    if (rule.direction != null) query = query.eq("direction", rule.direction);
    const { error } = await query;
    if (error) console.error(`Regula "${rule.pattern}" nu s-a aplicat: ${error.message}`);
  }
}

// Transferurile între conturile firmei se marchează la import, după conturile
// pe care le avem ATUNCI. Când se leagă o bancă nouă, tranzacțiile deja
// importate rămân marcate greșit — o mutare BT → ING din noiembrie a fost
// văzută ca încasare, fiindcă pe atunci BT nu era contul nostru. Se re-citesc
// după fiecare sincronizare, deci legarea unei bănci repară și trecutul.
async function remarcheazaTransferurile() {
  const { data, error } = await admin.rpc("marcheaza_transferuri_interne");
  if (error) console.error(`Re-marcarea transferurilor a picat: ${error.message}`);
  else if (data) console.log(`Transferuri interne re-marcate: ${data}`);
}

// ---------------------------------------------------------------- intrare

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const cronSecret = Deno.env.get("SYNC_CRON_SECRET");
  const fromCron = !!cronSecret && req.headers.get("x-cron-secret") === cronSecret;
  if (!fromCron && !(await isOwner(req))) {
    return json({ error: "Neautorizat" }, 403);
  }

  if (!Deno.env.get("EB_APP_ID")) {
    return json({ error: "Enable Banking neconfigurat (lipsește EB_APP_ID)" }, 500);
  }

  try {
    const { detached, emptied } = await syncSolduri();
    const imported = await importaTranzactii();
    await aplicaReguli();
    await remarcheazaTransferurile();

    // Băncile rămase fără conturi legate nu mai pot fi sincronizate: se raportează
    // ca problemă, nu ca succes, altfel soldurile îngheață fără să spună nimeni.
    const probleme = [
      ...emptied.map((n) => `Fără conturi legate, reconectează: ${n}`),
      ...detached,
    ];

    return json({
      ok: probleme.length === 0,
      tranzactii_importate: imported,
      probleme,
    }, probleme.length === 0 ? 200 : 207);
  } catch (err) {
    console.error("sync-banca error:", err);
    return json({ error: String(err) }, 500);
  }
});
