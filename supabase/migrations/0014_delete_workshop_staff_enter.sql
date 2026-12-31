-- 0014: מחיקת סדנה על ידי מנהל המערכת, וכניסת צוות לכל חדר (לתקופת הניסויים)
begin;

-- קובצי קול של סדנה שנמחקה. הניקוי הלילי עובר עליהם שלושה לילות, כדי שלא תישאר הקלטה יתומה
create table app.audio_orphans (session_id uuid primary key, deleted_at timestamptz not null default now());
revoke all on app.audio_orphans from public, anon, authenticated;

create or replace function public.app_audio_deletion_due() returns table (session_id uuid, reason text)
language sql stable security definer set search_path = '' as $$
  select s.id, case when s.week_passed then 'seven_days' else 'approved' end
  from (select x.*, coalesce(x.ended_at, x.recording_started_at) + interval '7 days' < now() as week_passed from public.sessions x) s
  where s.recording_status <> 'none' and s.audio_deleted_at is null
    and (s.week_passed
      or (s.recording_status = 'stopped' and s.status = 'done' and s.expected_chunks is not null
          and (select count(*) from public.audio_chunks a where a.session_id = s.id and a.transcribed_at is not null) >= s.expected_chunks))
  union all
  select o.session_id, 'workshop_deleted' from app.audio_orphans o where o.deleted_at > now() - interval '3 days'
$$;

-- מחזירה אמת אם היו בסדנה הקלטות, ואז האתר מפעיל ניקוי מיד
create function public.app_delete_meeting(p_meeting uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare st text; had boolean;
begin
  if not app.is_admin() then raise exception 'not_allowed'; end if;
  select status into st from public.meetings where id = p_meeting for update;
  if st is null then raise exception 'no_such_meeting'; end if;
  if st = 'open' then raise exception 'close_before_delete'; end if;
  insert into app.audio_orphans(session_id)
    select id from public.sessions where meeting_id = p_meeting and recording_status <> 'none' and audio_deleted_at is null
    on conflict (session_id) do update set deleted_at = now();
  had := found;
  delete from public.meetings where id = p_meeting;
  return had;
end $$;

-- מנהל המערכת נכנס לכל חדר. מפקח נכנס כל עוד ההגדרה site.insp אינה false
create function public.app_enter_session(p_session uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r text;
begin
  select role into r from public.profiles where id = app.me() and active;
  if r is null or r not in ('admin', 'inspector') then raise exception 'not_allowed'; end if;
  if r = 'inspector' and coalesce((select value ->> 'insp' from public.settings where key = 'site'), 'true') = 'false' then raise exception 'not_allowed'; end if;
  update public.sessions s set leader_id = app.me() from public.meetings m where s.id = p_session and m.id = s.meeting_id and m.status = 'open';
  if not found then raise exception 'meeting_not_open'; end if;
end $$;

revoke execute on function public.app_delete_meeting(uuid), public.app_enter_session(uuid) from public, anon, authenticated;
grant execute on function public.app_delete_meeting(uuid), public.app_enter_session(uuid) to authenticated;
commit;
