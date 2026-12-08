// Supabase Edge Function: conturile bancare ale firmei, prin Enable Banking (AIS).
//
// Adaptată din `supabase/functions/enablebanking/index.ts` al aplicației personale
// `net worth`. Diferențele față de original sunt marcate cu „FIRMĂ:" și vin din
// `INSTRUCTIUNI-BANCI-FIRMA.md`. Comentariile cu date de incident sunt lecții
// plătite acolo — nu le scoate.
//
// Acțiuni (POST, cu JWT-ul utilizatorului în Authorization):
//   { action: "aspsps", country: "RO" }
//        → lista băncilor, cu tipurile de client pe care le acceptă fiecare
//   { action: "auth", aspsp: {name, country}, psu_type?, max_validity?, redirect_url }
//        → URL-ul de autorizare la bancă
//   { action: "callback", code, state }
//        → creează sesiunea, salvează conturile și soldurile
//
// Deploy: supabase functions deploy banca
// Secrets: EB_APP_ID, EB_PRIVATE_KEY_B64

import { createClient } from "npm:@supabase/supabase-js@2";
import { ebFetch, pickBalance } from "../_shared/enablebanking.ts";

const admin = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// FIRMĂ: originalul plafona consimțământul la 90 de zile, în cod. Lista reală a
// băncilor din România (citită pe 5 dec 2026) arată că cele mai multe dau 180 de
// zile — BT și ING printre ele — iar BRD 89. Fiecare bancă își spune maximul în
// `maximum_consent_validity`; îl folosim pe al ei, nu o limită inventată de noi.
// Jumătate din reconectări înseamnă jumătate din momentele în care tabloul orbește
// pentru că n-a apăsat nimeni pe un buton.
const MAX_CONSENT_DAYS = 180 * 24 * 3600;

// FIRMĂ: originalul nu verifica în cod cine îl apelează — se bazau pe verificarea
// JWT făcută de platformă, și aplicația avea un singur om. Aici sunt mai multe
// roluri, iar legarea unui cont bancar e treaba administratorilor.
async function requireOwner(req: Request): Promise<string> {
  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.replace(/^Bearer\s+/i, "");
  if (!token) throw new Error("Neautentificat");

  const { data: userData, error } = await admin.auth.getUser(token);
  if (error || !userData.user) throw new Error("Neautentificat");

  const { data: profile } = await admin
    .from("staff_profiles")
    .select("id, role")
    .eq("id", userData.user.id)
    .maybeSingle();

  if (!profile || profile.role !== "owner") {
    throw new Error("Doar administratorii pot lega conturi bancare");
  }
  return profile.id as string;
}

// FIRMĂ: întoarcem și `psu_types`, ca să se vadă care bănci acceptă conturi de
// firmă. Fără asta nu se poate ști dinainte dacă `psu_type: "business"` merge.
async function listAspsps(country: string) {
  const res = await ebFetch(`/aspsps?country=${encodeURIComponent(country)}`);
  const body = await res.json();
  if (!res.ok) throw new Error(`EB aspsps failed: ${JSON.stringify(body)}`);
  return (body.aspsps ?? []).map((a: Record<string, unknown>) => ({
    name: a.name,
    country: a.country,
    logo: a.logo,
    beta: a.beta ?? false,
    psu_types: a.psu_types ?? null,
    maximum_consent_validity: a.maximum_consent_validity,
  }));
}

async function startAuth(
  startedBy: string,
  aspsp: { name: string; country: string },
  psuType: string,
  maxValidity: number,
  redirectUrl: string,
  ibans: string[] = [],
) {
  // Cerem cât dă banca, nu mai mult. Data reală a expirării vine oricum înapoi
  // din sesiune, în access.valid_until, și pe aia o ținem.
  const validSeconds = Math.min(Number(maxValidity) || MAX_CONSENT_DAYS, MAX_CONSENT_DAYS);
  const state = crypto.randomUUID();

  // Conturile cerute anume, când le știm.
  //
  // Pe 8 dec 2026, Banca Transilvania a întors o sesiune AUTHORIZED, deschisă,
  // valabilă șase luni — și goală, deși la bancă fuseseră bifate două conturi.
  // Îi ceruserăm doar o dată de expirare, fără niciun cont: `access.accounts`
  // lipsea din cerere, iar consimțământul a ieșit pe nimic. ING nu are nevoie
  // de lista asta; alte bănci, da. Când lipsește, cerem ca până acum.
  const curate = ibans.map((x) => x.replace(/\s/g, "").toUpperCase()).filter(Boolean);
  const res = await ebFetch("/auth", {
    method: "POST",
    body: JSON.stringify({
      access: {
        valid_until: new Date(Date.now() + validSeconds * 1000).toISOString(),
        ...(curate.length ? { accounts: curate.map((iban) => ({ iban })) } : {}),
      },
      aspsp,
      state,
      redirect_url: redirectUrl,
      // FIRMĂ: originalul avea "personal" fix în cod. Conturile firmei cer "business".
      psu_type: psuType,
    }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(`EB auth failed: ${JSON.stringify(body)}`);

  // FIRMĂ: originalul ținea state-ul într-o singură cheie globală
  // (app_settings.eb_auth_state), deci două conectări pornite în paralel se
  // călcau. Aici fiecare pornire are rândul ei, cu cine a pornit-o și cu termen.
  const { error } = await admin.from("bank_auth_states").insert({
    state,
    started_by: startedBy,
    aspsp_name: aspsp.name,
    redirect_url: redirectUrl,
  });
  if (error) throw error;

  return { url: body.url };
}

// Conturile unei sesiuni, scrise la noi.
//
// Era în `handleCallback`. A ieșit de acolo pe 8 dec 2026, când Banca
// Transilvania s-a conectat cu o sesiune bună dar fără niciun cont în răspuns:
// instituția s-a creat, bucla a rulat pe o listă goală în 20 de milisecunde, iar
// banca a rămas „nelegată" fără nicio eroare. Sincronizarea nopții nu repară
// asta — ea doar actualizează conturi care există deja. Acum aceeași scriere se
// poate chema și din acțiunea `reciteste_conturile`, pe o sesiune existentă.
async function salveazaConturi(institutionId: string, accounts: Account[]) {
  // Un rând al nostru poate fi revendicat o SINGURĂ dată pe rulare: la reconectarea
  // Revolut din 22 oct 2026, mai multe buzunare au dat același nume derivat și s-au
  // suprapus pe rândul contului RON, scriindu-și soldurile unul peste altul, în timp
  // ce rândurile EUR/USD au rămas nelegate. Dacă potrivirea e deja luată, inserăm
  // rând nou.
  const claimed = new Set<string>();
  let sarite = 0;
  for (const acc of accounts ?? []) {
    // Fără IBAN și fără nume de produs, rândul n-ar avea nicio identitate: la
    // următoarea citire n-ar mai putea fi recunoscut și s-ar insera din nou.
    // Pe 8 dec 2026 recitirea a creat exact așa două rânduri goale, „Cont".
    const areIdentitate = Boolean(acc.account_id?.iban || (acc.details ?? acc.product ?? "").trim());
    if (!areIdentitate) {
      console.error(`Cont fără IBAN și fără nume (uid ${acc.uid ?? "—"}) — sărit`);
      sarite += 1;
      continue;
    }
    const balRes = await ebFetch(`/accounts/${acc.uid}/balances`);
    const balBody = await balRes.json();
    const balance = balRes.ok ? pickBalance(balBody.balances ?? []) : null;

    // Nume descriptiv: produsul + finalul IBAN-ului („name" e numele titularului)
    const iban: string | null = acc.account_id?.iban ?? null;
    const suffix = iban ? ` ···${iban.slice(-4)}` : "";
    const product = (acc.details ?? acc.product ?? "").trim();
    const displayName = product
      ? `${product}${suffix}`
      : `Cont ${acc.currency ?? ""}${suffix}`.trim();

    // Contul se caută după identitatea STABILĂ, nu după uid: Enable Banking dă un uid
    // nou la fiecare autorizare, iar un upsert pe uid inserează un cont nou la fiecare
    // reînnoire de consimțământ (s-a întâmplat pe 7 oct 2026 — 5 duplicate, solduri
    // dublate). Ordinea: uid (aceeași sesiune) → IBAN → nume+valută în aceeași bancă.
    const findExisting = async () => {
      const byUid = await admin.from("bank_accounts").select("id")
        .eq("eb_account_uid", acc.uid).maybeSingle();
      if (byUid.data && !claimed.has(byUid.data.id)) return byUid.data.id;
      if (iban) {
        const byIban = await admin.from("bank_accounts").select("id")
          .eq("institution_id", institutionId).eq("iban", iban)
          .eq("currency", acc.currency ?? "RON").maybeSingle();
        if (byIban.data && !claimed.has(byIban.data.id)) return byIban.data.id;
      }
      const byName = await admin.from("bank_accounts").select("id")
        .eq("institution_id", institutionId)
        .eq("name", displayName)
        .eq("currency", acc.currency ?? "RON")
        .limit(5);
      for (const row of byName.data ?? []) if (!claimed.has(row.id)) return row.id;
      return null;
    };

    const existingId = await findExisting();
    if (existingId) claimed.add(existingId);

    let accountId: string;
    if (existingId) {
      // Doar ce vine de la bancă: numele și tipul rămân cum le-a lăsat omul
      // `iban` și soldul se scriu doar când chiar au venit. Altfel o citire
      // care nu le aduce le-ar șterge pe cele bune: pe 8 dec 2026 conturile
      // ING au rămas fără IBAN exact așa, iar cu ele s-a pierdut și regula
      // care recunoaște transferurile între conturile firmei.
      const { error } = await admin.from("bank_accounts").update({
        institution_id: institutionId,
        eb_account_uid: acc.uid,
        ...(iban ? { iban } : {}),
        ...(balance !== null ? { current_balance: balance } : {}),
        updated_at: new Date().toISOString(),
      }).eq("id", existingId);
      if (error) throw error;
      accountId = existingId;
    } else {
      const { data: created, error } = await admin.from("bank_accounts").insert({
        institution_id: institutionId,
        eb_account_uid: acc.uid,
        iban,
        name: displayName,
        currency: acc.currency ?? "RON",
        account_type: "checking",
        current_balance: balance,
        updated_at: new Date().toISOString(),
      }).select("id").single();
      if (error) throw error;
      accountId = created.id;
      claimed.add(accountId);
    }

    if (balance !== null) {
      await admin.from("bank_balances_history").insert({
        account_id: accountId,
        balance,
      });
    }
  }

  return { scrise: (accounts ?? []).length - sarite, sarite };
}

type Account = {
  uid: string;
  currency?: string;
  details?: string;
  product?: string;
  account_id?: { iban?: string };
};

// Conturile unei sesiuni Enable Banking, de unde le pune banca.
//
// ING le trimite întregi în `accounts`. Banca Transilvania trimite `accounts`
// GOL și pune aceleași conturi în `accounts_data` — de-aceea pe 8 dec 2026 s-a
// conectat cu sesiune validă și zero conturi, fără nicio eroare. Unele bănci
// trimit în `accounts` doar identificatori, caz în care detaliile se cer
// separat. Le acoperim pe toate trei, în ordinea asta.
async function conturiDinSesiune(sess: {
  accounts?: unknown[];
  accounts_data?: Account[];
}): Promise<Account[]> {
  if (sess.accounts_data?.length) return sess.accounts_data;

  const brute = sess.accounts ?? [];
  const iesite: Account[] = [];
  for (const x of brute) {
    if (x && typeof x === "object") {
      iesite.push(x as Account);
      continue;
    }
    // Doar identificatorul: detaliile se cer separat.
    const uid = String(x);
    const res = await ebFetch(`/accounts/${uid}/details`);
    if (!res.ok) {
      console.error(`Detaliile contului ${uid} n-au venit: HTTP ${res.status}`);
      continue;
    }
    const det = await res.json();
    // Dacă nici detaliile nu aduc IBAN sau nume, nu avem ce scrie: un rând
    // fără identitate nu poate fi recunoscut la următoarea citire.
    if (!det?.account_id?.iban && !(det?.details ?? det?.product ?? "").trim()) {
      console.error(`Detaliile contului ${uid} n-au adus nici IBAN, nici nume`);
      continue;
    }
    iesite.push({ ...det, uid });
  }
  return iesite;
}

async function handleCallback(code: string, state: string | null) {
  if (!state) throw new Error("Lipsește state — reia conectarea din aplicație");

  const { data: pending } = await admin
    .from("bank_auth_states")
    .select("state, started_by, aspsp_name, expires_at")
    .eq("state", state)
    .maybeSingle();

  if (!pending) throw new Error("State invalid — reia conectarea din aplicație");
  if (new Date(pending.expires_at).getTime() < Date.now()) {
    await admin.from("bank_auth_states").delete().eq("state", state);
    throw new Error("Autorizarea a expirat — reia conectarea din aplicație");
  }
  await admin.from("bank_auth_states").delete().eq("state", state);

  const res = await ebFetch("/sessions", {
    method: "POST",
    body: JSON.stringify({ code }),
  });
  const session = await res.json();
  if (!res.ok) throw new Error(`EB session failed: ${JSON.stringify(session)}`);

  const bankName: string = session.aspsp?.name ?? pending.aspsp_name ?? "Bancă";
  const consentExpiresAt: string | null = session.access?.valid_until ?? null;

  // Instituția: refolosește rândul existent la reconectare (după expirarea
  // consimțământului), ca să nu se piardă istoricul legat de el.
  const { data: existing } = await admin
    .from("bank_institutions")
    .select("id")
    .eq("name", bankName)
    .not("eb_session_id", "is", null)
    .maybeSingle();

  let institutionId: string;
  if (existing) {
    institutionId = existing.id;
    await admin
      .from("bank_institutions")
      .update({
        eb_session_id: session.session_id,
        status: "active",
        consent_expires_at: consentExpiresAt,
      })
      .eq("id", institutionId);
  } else {
    const { data: created, error } = await admin
      .from("bank_institutions")
      .insert({
        name: bankName,
        eb_session_id: session.session_id,
        status: "active",
        consent_expires_at: consentExpiresAt,
        connected_by: pending.started_by,
      })
      .select("id")
      .single();
    if (error) throw error;
    institutionId = created.id;
  }

  const conturiSesiune = await conturiDinSesiune(session);
  const scrieri = await salveazaConturi(institutionId, conturiSesiune);

  await admin
    .from("bank_institutions")
    .update({ last_synced_at: new Date().toISOString() })
    .eq("id", institutionId);

  return { ok: true, bank: bankName, accounts: scrieri.scrise };
}

// Recitește conturile unei bănci deja conectate, din sesiunea ei Enable
// Banking. Pentru cazul în care conectarea a reușit dar n-a adus conturile:
// altfel singura cale ar fi o reconectare, care ar reface exact același drum.
async function recitesteConturile(banca: string | null) {
  let q = admin
    .from("bank_institutions")
    .select("id, name, eb_session_id")
    .eq("status", "active")
    .not("eb_session_id", "is", null);
  if (banca) q = q.ilike("name", `%${banca}%`);
  const { data: institutii } = await q;

  const rezultat: { banca: string; conturi: number; chei: string[] }[] = [];
  for (const inst of institutii ?? []) {
    const res = await ebFetch(`/sessions/${inst.eb_session_id}`);
    const sess = await res.json();
    if (!res.ok) {
      rezultat.push({ banca: inst.name, conturi: -1, chei: [String(sess?.message ?? res.status)] });
      continue;
    }
    const conturi = await conturiDinSesiune(sess);
    const scrieri = await salveazaConturi(inst.id, conturi);
    await admin
      .from("bank_institutions")
      .update({ last_synced_at: new Date().toISOString() })
      .eq("id", inst.id);
    // Starea sesiunii, când lista de conturi vine goală: spune dacă
    // autorizarea s-a terminat, dacă sesiunea e închisă și pe ce conturi s-a
    // dat consimțământul. Doar câmpuri de stare — niciun jeton, niciun hash
    // de persoană.
    const acces = (sess.access ?? {}) as { valid_until?: string; accounts?: unknown[] };
    rezultat.push({
      banca: inst.name,
      conturi: scrieri.scrise,
      chei: [
        ...(scrieri.sarite ? [`sărite fără identitate=${scrieri.sarite}`] : []),
        `status=${sess.status ?? "—"}`,
        `autorizat=${sess.authorized ?? "—"}`,
        `inchis=${sess.closed ?? "nu"}`,
        `psu=${sess.psu_type ?? "—"}`,
        `accounts=${(sess.accounts ?? []).length}`,
        `accounts_data=${(sess.accounts_data ?? []).length}`,
        `access.accounts=${acces.accounts ? acces.accounts.length : "lipsă"}`,
        `valabil=${acces.valid_until ?? "—"}`,
      ],
    });
  }
  return { ok: true, banci: rezultat };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const body = await req.json();

    // FIRMĂ: toate acțiunile cer administrator. Întoarcerea de la bancă vine tot
    // din aplicație, cu omul logat, deci și ea poate fi verificată.
    const ownerId = await requireOwner(req);

    switch (body.action) {
      case "aspsps":
        return json({ aspsps: await listAspsps(body.country ?? "RO") });
      case "auth":
        return json(await startAuth(
          ownerId,
          body.aspsp,
          body.psu_type ?? "business",
          body.max_validity,
          body.redirect_url,
          Array.isArray(body.ibans) ? body.ibans.map(String) : [],
        ));
      case "callback":
        return json(await handleCallback(body.code, body.state ?? null));
      case "reciteste_conturile":
        return json(await recitesteConturile(body.banca ?? null));
      default:
        return json({ error: "Acțiune necunoscută" }, 400);
    }
  } catch (err) {
    console.error("banca error:", err);
    const msg = String(err);
    const status = /Neautentificat|Doar administratorii/.test(msg) ? 403 : 500;
    return json({ error: msg }, status);
  }
});
