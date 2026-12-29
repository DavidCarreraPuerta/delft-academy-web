-- One-time setup: runs the send-class-emails Edge Function every minute, and
-- deletes old emails from the queue every day.
-- Run it in the Supabase SQL editor AFTER the function and its secrets exist,
-- and after google_calendar_schedule.sql: it reuses the 'class_sync_secret'
-- stored there and the extensions enabled there.
--
-- Replace the placeholder in the SQL editor only. Never save real values in
-- this file: it is part of the repository.

SELECT vault.create_secret('FUNCTION-URL-HERE', 'class_email_url');

SELECT cron.schedule(
  'send-class-emails',
  '* * * * *',
  $$
  SELECT net.http_post(
    url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'class_email_url'),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-sync-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'class_sync_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 55000
  );
  $$
);

-- The queue holds students' notes and the replies, so it is not kept forever.
SELECT cron.schedule(
  'delete-old-class-emails',
  '0 4 * * *',
  $$
  DELETE FROM public.class_emails WHERE created_at < now() - interval '30 days';
  $$
);

-- To stop the emails: SELECT cron.unschedule('send-class-emails');
-- To stop the clean-up: SELECT cron.unschedule('delete-old-class-emails');
