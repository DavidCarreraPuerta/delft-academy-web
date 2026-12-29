-- One-time setup: runs the sync-google-calendar Edge Function every minute.
-- Run it in the Supabase SQL editor AFTER the function and its secrets exist.
--
-- Replace the two placeholders in the SQL editor only. Never save the real
-- secret in this file: it is part of the repository.

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

SELECT vault.create_secret('FUNCTION-URL-HERE', 'class_sync_url');
SELECT vault.create_secret('SYNC-SECRET-HERE', 'class_sync_secret');

SELECT cron.schedule(
  'sync-google-calendar',
  '* * * * *',
  $$
  SELECT net.http_post(
    url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'class_sync_url'),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-sync-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'class_sync_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
  $$
);

-- To stop it: SELECT cron.unschedule('sync-google-calendar');
