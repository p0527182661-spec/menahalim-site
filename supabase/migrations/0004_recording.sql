-- שלב 2. שליחה חוזרת של אותו קטע תמלול, אחרי ניתוק, אינה יוצרת כפילות
create unique index transcript_once on public.transcript_segments(session_id, source, start_ms, end_ms, speaker);

-- מחיקת הקול פעם ביום. מה נמחק נקבע ב-app_audio_deletion_due, והפונקציה רק מבצעת
do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') and exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net;
    perform cron.schedule('delete-audio', '23 1 * * *', $c$select net.http_post(url := 'https://lvxnrzlgotedehtwpbkt.supabase.co/functions/v1/discussion-ai', headers := '{"Content-Type":"application/json"}'::jsonb, body := '{"action":"cleanup"}'::jsonb, timeout_milliseconds := 60000)$c$);
  end if;
end $$;
