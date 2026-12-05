-- Sincronizarea zilnică a conturilor bancare: solduri și tranzacții noi.
-- 03:37 UTC = 05:37 iarna / 06:37 vara, ora României.
--
-- De ce atunci: agentul CFO își face raportul zilnic la 07:30 și se uită la ziua
-- de ieri. Sincronizarea trebuie să se fi terminat înainte, altfel agentul vede
-- o zi incompletă — sau, mai rău, o zi goală pe care o citește ca liniștită.
--
-- De ce nu la fix: la :00 pornesc toate programările de pe server deodată.
--
-- De rulat MANUAL în SQL Editor, după ce `sync_cron_secret` e pus în Vault cu
-- aceeași valoare ca secretul SYNC_CRON_SECRET al funcției.

select cron.schedule(
  'sync-banca',
  '37 3 * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url')
           || '/functions/v1/sync-banca',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'anon_key'),
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'sync_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
  $$
);

-- Oprire: select cron.unschedule('sync-banca');
