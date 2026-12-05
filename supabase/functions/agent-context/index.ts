// Supabase Edge Function: ce CITEȘTE agentul CFO înainte de fiecare rulare.
//
// Adaptată din `app/api/agent/context/route.ts` al kit-ului CFO.
// Rostul ei: agentul să nu redescopere la fiecare rulare lucruri deja lămurite,
// să nu re-raporteze alerte deschise ca noi, să nu re-propună ce a fost respins,
// și să-și amintească ce are de verificat.
//
// Deploy: supabase functions deploy agent-context  (verify_jwt false)
// Secrets: AGENT_TOKEN

import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders, json, tokenValid } from "../_shared/agent-auth.ts";

const db = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (!tokenValid(req)) return json({ error: "unauthorized" }, 401);

  const today = new Date().toISOString().slice(0, 10);
  const since = new Date(Date.now() - 45 * 86_400_000).toISOString();

  const [rules, openAlerts, recs, toReview, decisions, targets, banci] = await Promise.all([
    db.from("cfo_context")
      .select("key, value, added_by, created_at").eq("active", true),
    db.from("cfo_alerts")
      .select("dedupe_key, severity, type, title, status, created_at")
      .in("status", ["new", "seen"]).order("created_at", { ascending: false }).limit(50),
    db.from("cfo_recommendations")
      .select("id, dedupe_key, title, status, decision_note, decided_by, decided_at")
      .gte("created_at", since).order("created_at", { ascending: false }),
    db.from("cfo_recommendations")
      .select("id, title, rationale, impact_ron_month, decided_at, review_on")
      .in("status", ["approved", "in_progress"]).lte("review_on", today),
    db.from("cfo_decisions")
      .select("decided_by, decision, note, created_at, recommendation_id, alert_id")
      .gte("created_at", since).order("created_at", { ascending: false }),
    db.from("cfo_targets").select("*").lte("period_start", today).gte("period_end", today),
    // Soldurile din bancă: agentul le are direct, fără să le ceară de altundeva.
    db.from("bank_accounts")
      .select("name, currency, current_balance, include_in_total, updated_at"),
  ]);

  return json({
    today,
    rules: rules.data ?? [],                  // au prioritate față de ce deduce agentul
    open_alerts: openAlerts.data ?? [],       // nu le re-raporta ca noi
    recent_recommendations: recs.data ?? [],  // nu re-propune ce a fost respins
    due_for_review: toReview.data ?? [],      // completează outcomes[] pentru acestea
    recent_decisions: decisions.data ?? [],
    current_targets: targets.data ?? [],
    bank_accounts: banci.data ?? [],
  });
});
