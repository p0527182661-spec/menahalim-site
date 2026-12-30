-- מרחב המנהלים: טבלאות, כללים והרשאות
-- מריצים פעם אחת, כמיגרציה ראשונה, בפרויקט חדש וריק של Supabase (menahalim-hanam).
-- הקובץ נבדק על Postgres 16 מקומי עם תחליפים ל-auth ול-storage. אחרי ההרצה ב-Supabase
-- יש להריץ את בדיקות ההרשאות שבקובץ 4, ואת בדיקת האבטחה של Supabase (advisors).
--
-- עקרונות:
-- 1. profiles.id אינו מזהה הכניסה. auth_user_id ריק למי שעוד אין לו כניסה (רוב המנהלים עד שלב 5).
-- 2. מי שמפעיל דיון הוא תמיד sessions.leader_id: ראש הח', או ממלא מקום שמונה.
--    גם מנהל המערכת ממנה את עצמו קודם (app_appoint_leader), ורק אז מפעיל.
-- 3. מצב של דיון ומצב של מסקנות משתנים רק דרך הפונקציות app_*, לא בעדכון ישיר.
-- 4. טלפון ומייל אינם נקראים מהטבלה. מנהל המערכת מקבל אותם מ-app_admin_profiles().
--    לכן בטבלת profiles לא כותבים select *, אלא מציינים עמודות.
-- 5. Edge Functions עובדות עם service_role, שעוקף את ההרשאות. לכן הן חייבות לבדוק בעצמן מי פנה.

begin;

create schema if not exists app;

-- ========== טבלאות ==========
create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id) on delete set null,
  title text not null default '',
  first_name text not null,
  last_name text not null,
  phone text unique check (phone ~ '^0[0-9]{8,9}$'),
  email text,
  institution text not null default '',
  city text not null default '',
  role text not null default 'principal' check (role in ('admin','inspector','principal')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  kind text not null default 'regular' check (kind in ('regular','heads')),
  position int not null default 0,
  active boolean not null default true,
  unique (id, kind)
);

create table public.group_members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null,
  kind text not null default 'regular',
  profile_id uuid not null references public.profiles(id),
  role text not null default 'member' check (role in ('head','member')),
  valid_from date not null default current_date,
  valid_to date,
  foreign key (group_id, kind) references public.groups(id, kind),
  check (valid_to is null or valid_to >= valid_from)
);
-- מנהל שייך לקבוצה רגילה אחת בכל רגע (ראש ח' יכול להיות גם בקבוצת ראשי הח')
create unique index one_current_group on public.group_members(profile_id, kind) where valid_to is null;
create unique index one_current_head on public.group_members(group_id) where valid_to is null and role = 'head';

create table public.meetings (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  meeting_date date not null,
  place text not null default '',
  topic text not null default '',
  kind text not null default 'regular' check (kind in ('regular','trial')),
  audience text not null default 'regular' check (audience in ('regular','heads')),
  status text not null default 'draft' check (status in ('draft','open','closed')),
  recording_enabled boolean not null default false,
  stages jsonb not null default '[]'::jsonb,
  reopened_at timestamptz,
  closed_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  group_id uuid not null references public.groups(id),
  leader_id uuid references public.profiles(id),
  status text not null default 'pending' check (status in ('pending','active','concluding','done')),
  current_challenge_id uuid,
  current_stage int check (current_stage between 1 and 5),
  recording_status text not null default 'none' check (recording_status in ('none','recording','reconnecting','stopped')),
  recording_started_at timestamptz,
  recording_stopped_at timestamptz,
  expected_chunks int check (expected_chunks >= 0),
  audio_deleted_at timestamptz,
  started_at timestamptz,
  ended_at timestamptz,
  unique (meeting_id, group_id)
);

create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions(id) on delete cascade,
  profile_id uuid references public.profiles(id),
  guest_name text,
  present boolean not null,
  marked_by uuid references public.profiles(id),
  marked_at timestamptz not null default now(),
  unique (session_id, profile_id),
  check ((profile_id is not null) <> (guest_name is not null and btrim(guest_name) <> ''))
);

create table public.bank_items (
  id uuid primary key default gen_random_uuid(),
  domain text not null,
  body text not null,
  source text not null default '',
  status text not null default 'pending' check (status in ('pending','active','hidden')),
  used_count int not null default 0,
  proposed_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.challenges (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions(id) on delete cascade,
  position int not null,
  source text not null check (source in ('desk','bank','topic')),
  bank_item_id uuid references public.bank_items(id),
  title text not null default '',
  presenter_id uuid references public.profiles(id),
  stage_times jsonb not null default '{}'::jsonb,
  spoken_ids uuid[] not null default '{}',
  summary jsonb,
  takeaway text not null default '',
  created_at timestamptz not null default now(),
  unique (session_id, position),
  check ((source = 'bank') = (bank_item_id is not null))
);
alter table public.sessions add foreign key (current_challenge_id) references public.challenges(id) on delete set null;

create table public.notes (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions(id) on delete cascade,
  challenge_id uuid references public.challenges(id) on delete cascade,
  stage int check (stage between 1 and 5),
  body text not null,
  created_at timestamptz not null default now()
);

create table public.audio_chunks (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions(id) on delete cascade,
  seq int not null check (seq >= 1),
  path text not null,
  start_ms int not null check (start_ms >= 0),
  end_ms int not null check (end_ms > start_ms),
  transcribed_at timestamptz,
  deleted_at timestamptz,
  unique (session_id, seq)
);

create table public.transcript_segments (
  id bigint generated always as identity primary key,
  session_id uuid not null references public.sessions(id) on delete cascade,
  start_ms int not null check (start_ms >= 0),
  end_ms int not null check (end_ms >= start_ms),
  speaker text not null default '',
  body text not null,
  source text not null check (source in ('live','backup')),
  created_at timestamptz not null default now()
);
create index on public.transcript_segments(session_id, start_ms);

create table public.conclusions (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions(id) on delete cascade,
  position int not null,
  body text not null check (btrim(body) <> ''),
  status text not null default 'draft' check (status in ('draft','approved')),
  approved_by uuid references public.profiles(id),
  approved_at timestamptz
);
create index on public.conclusions(session_id, position);

create table public.plenary_themes (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  position int not null,
  body text not null check (btrim(body) <> ''),
  status text not null default 'draft' check (status in ('draft','approved'))
);

create table public.games (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  content jsonb not null default '{}'::jsonb,
  active boolean not null default true
);
create table public.game_cards (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  position int not null,
  front text not null,
  back text not null,
  question text not null default '',
  stop_card boolean not null default false,
  source text not null default '',
  unique (game_id, position)
);

create table public.suggestions (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id),
  screen text not null default '',
  body text not null check (btrim(body) <> ''),
  status text not null default 'new' check (status in ('new','in_progress','done')),
  created_at timestamptz not null default now()
);

create table public.settings (
  key text primary key,
  value jsonb not null
);

-- אינדקסים למפתחות זרים שנשאלים הרבה
create index on public.group_members(group_id);
create index on public.sessions(group_id);
create index on public.challenges(presenter_id);
create index on public.notes(session_id);
create index on public.plenary_themes(meeting_id);

-- ========== פונקציות עזר להרשאות ==========
create function app.me() returns uuid language sql stable security definer set search_path = '' as
$$ select id from public.profiles where auth_user_id = auth.uid() and active $$;

create function app.my_role() returns text language sql stable security definer set search_path = '' as
$$ select role from public.profiles where auth_user_id = auth.uid() and active $$;

create function app.is_admin() returns boolean language sql stable set search_path = '' as
$$ select coalesce(app.my_role() = 'admin', false) $$;

create function app.is_staff() returns boolean language sql stable set search_path = '' as
$$ select coalesce(app.my_role() in ('admin','inspector'), false) $$;

create function app.is_any_head() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.group_members m where m.profile_id = app.me() and m.role = 'head' and m.valid_to is null) $$;

create function app.heads_group(g uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.group_members m where m.group_id = g and m.profile_id = app.me() and m.role = 'head' and m.valid_to is null) $$;

create function app.leads(s uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.sessions x where x.id = s and x.leader_id = app.me()) $$;

-- ראש הח' הקבוע של הקבוצה, או מי שמוביל בפועל
create function app.heads_session(s uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.sessions x where x.id = s and (x.leader_id = app.me() or app.heads_group(x.group_id))) $$;

-- חבר בקבוצה היום, או שהיה חבר בה ביום המפגש
create function app.in_session_group(s uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (
     select 1 from public.sessions x
     join public.meetings mt on mt.id = x.meeting_id
     join public.group_members m on m.group_id = x.group_id
     where x.id = s and m.profile_id = app.me()
       and (m.valid_to is null or (m.valid_from <= mt.meeting_date and m.valid_to >= mt.meeting_date))) $$;

create function app.session_open(s uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.sessions x join public.meetings mt on mt.id = x.meeting_id where x.id = s and mt.status = 'open') $$;

create function app.can_run(s uuid) returns boolean language sql stable set search_path = '' as
$$ select app.leads(s) and app.session_open(s) $$;

create function app.member_of_session_group(s uuid, p uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.sessions x join public.group_members m on m.group_id = x.group_id
                  where x.id = s and m.profile_id = p and m.valid_to is null) $$;

-- ========== טריגרים ==========
-- מפגש חדש: נוצר דיון לכל קבוצה פעילה, וראש הח' הוא המוביל.
-- בפתיחת המפגש משלימים קבוצות וראשי ח' שנוספו בינתיים, בלי לשנות ממלא מקום שכבר מונה
create function app.sync_sessions() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and not (old.status = 'draft' and new.status = 'open') then return new; end if;
  insert into public.sessions(meeting_id, group_id)
  select new.id, g.id from public.groups g where g.active and g.kind = new.audience
  on conflict (meeting_id, group_id) do nothing;
  update public.sessions s set leader_id = m.profile_id from public.group_members m
  where s.meeting_id = new.id and s.leader_id is null and m.group_id = s.group_id and m.role = 'head' and m.valid_to is null;
  return new;
end $$;
create trigger meetings_sessions after insert or update on public.meetings for each row execute function app.sync_sessions();

-- מעברי מצב של מפגש (תרשים 8): טיוטה, פתוח, סגור. פתיחה מחדש רק בידי מנהל המערכת
create function app.meeting_status() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'draft' then raise exception 'meeting_must_start_as_draft'; end if;
    return new;
  end if;
  if new.audience <> old.audience then raise exception 'audience_is_fixed'; end if;
  if new.status = old.status then return new; end if;
  if old.status = 'draft' and new.status = 'open' then
    return new;
  elsif old.status = 'open' and new.status = 'closed' then
    new.closed_at := now(); return new;
  elsif old.status = 'closed' and new.status = 'open' then
    if auth.uid() is not null and not app.is_admin() then raise exception 'only_admin_reopens'; end if;
    new.reopened_at := now(); new.closed_at := null; return new;
  end if;
  raise exception 'illegal_meeting_transition';
end $$;
create trigger meetings_status before insert or update on public.meetings for each row execute function app.meeting_status();

create function app.stamp_attendance() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null then new.marked_by := app.me(); end if;
  new.marked_at := now();
  return new;
end $$;
create trigger attendance_stamp before insert or update on public.attendance for each row execute function app.stamp_attendance();

create function app.count_bank_use() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.bank_item_id is not null then
    update public.bank_items set used_count = used_count + 1 where id = new.bank_item_id;
  end if;
  return new;
end $$;
create trigger challenges_bank after insert on public.challenges for each row execute function app.count_bank_use();

-- ========== פעולות (נקראות מהאתר ב-rpc) ==========
-- מינוי ממלא מקום, או מנהל המערכת עצמו
create function public.app_appoint_leader(p_session uuid, p_profile uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not app.is_admin() then raise exception 'not_allowed'; end if;
  if not exists (select 1 from public.profiles where id = p_profile and active) then raise exception 'no_such_profile'; end if;
  update public.sessions set leader_id = p_profile where id = p_session;
  if not found then raise exception 'no_such_session'; end if;
end $$;

-- צעד 8.4 אל 8.5
create function public.app_start_session(p_session uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not app.can_run(p_session) then raise exception 'not_allowed'; end if;
  update public.sessions set status = 'active', started_at = now() where id = p_session and status = 'pending';
  if not found then raise exception 'illegal_session_transition'; end if;
end $$;

-- צעד 5.1. p_chunks: כמה מקטעי קול הוקלטו בסך הכול, או null בלי הקלטה
create function public.app_end_session(p_session uuid, p_chunks int default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not app.can_run(p_session) then raise exception 'not_allowed'; end if;
  update public.sessions set status = 'concluding', ended_at = now(),
         recording_status = case when recording_status = 'none' then 'none' else 'stopped' end,
         recording_stopped_at = case when recording_status = 'none' then null else now() end,
         expected_chunks = p_chunks
  where id = p_session and status = 'active' and (recording_status = 'none' or p_chunks is not null);
  if not found then raise exception 'illegal_session_transition'; end if;
end $$;

-- צעד 5.16. המסך ממליץ על 3 עד 5 מסקנות. המאגר דורש לפחות אחת ולכל היותר 5, כדי לא לתקוע קבוצה
create function public.app_approve_conclusions(p_session uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if not app.can_run(p_session) then raise exception 'not_allowed'; end if;
  perform 1 from public.sessions where id = p_session and status = 'concluding' for update;
  if not found then raise exception 'illegal_session_transition'; end if;
  select count(*) into n from public.conclusions where session_id = p_session;
  if n < 1 or n > 5 then raise exception 'conclusions_count'; end if;
  update public.conclusions set status = 'approved', approved_by = app.me(), approved_at = now() where session_id = p_session;
  update public.sessions set status = 'done' where id = p_session;
end $$;

-- צעד 5.18
create function public.app_reopen_conclusions(p_session uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not app.can_run(p_session) then raise exception 'not_allowed'; end if;
  update public.sessions set status = 'concluding' where id = p_session and status = 'done';
  if not found then raise exception 'illegal_session_transition'; end if;
  update public.conclusions set status = 'draft', approved_by = null, approved_at = null where session_id = p_session;
end $$;

-- לוח המפגש החי: שורה לכל קבוצה. קוראים כל 15 שניות
create function public.app_live_board(p_meeting uuid)
returns table (session_id uuid, group_name text, leader_name text, present_count bigint, challenge_no int,
               challenge_title text, stage int, recording_status text, session_status text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not app.is_staff() then raise exception 'not_allowed'; end if;
  return query
  select s.id, g.name, btrim(concat_ws(' ', nullif(p.title,''), p.first_name, p.last_name)),
         (select count(*) from public.attendance a where a.session_id = s.id and a.present),
         c.position, c.title, s.current_stage, s.recording_status, s.status
  from public.sessions s join public.groups g on g.id = s.group_id
  left join public.profiles p on p.id = s.leader_id
  left join public.challenges c on c.id = s.current_challenge_id
  where s.meeting_id = p_meeting order by g.position, g.name;
end $$;

-- מי כבר הציג אתגר בקבוצה (צעד 3.13). מפגשי ניסיון אינם נספרים
create function public.app_past_presenters(p_session uuid) returns table (profile_id uuid, times bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (app.heads_session(p_session) or app.is_staff()) then raise exception 'not_allowed'; end if;
  return query
  select c.presenter_id, count(*) from public.challenges c
  join public.sessions s on s.id = c.session_id join public.meetings m on m.id = s.meeting_id
  where s.group_id = (select x.group_id from public.sessions x where x.id = p_session)
    and c.presenter_id is not null and m.kind = 'regular' group by 1;
end $$;

create function public.app_admin_profiles() returns setof public.profiles
language plpgsql stable security definer set search_path = '' as $$
begin
  if not app.is_admin() then raise exception 'not_allowed'; end if;
  return query select * from public.profiles order by last_name, first_name;
end $$;

-- הורדת גיבוי: כל הטבלאות בקובץ JSON אחד
create function public.app_export_all() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare t text; part jsonb; res jsonb := '{}'::jsonb;
begin
  if not app.is_admin() then raise exception 'not_allowed'; end if;
  for t in select tablename from pg_catalog.pg_tables where schemaname = 'public' order by 1 loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from public.%I x', t) into part;
    res := res || jsonb_build_object(t, part);
  end loop;
  return res || jsonb_build_object('exported_at', now());
end $$;

-- ===== לשרת בלבד (service_role) =====
-- סגירה אוטומטית בסוף היום שלמחרת (צעד 8.2). אחרי פתיחה מחדש סופרים מיום הפתיחה
create function public.app_close_overdue_meetings() returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  update public.meetings set status = 'closed'
  where status = 'open'
    and greatest(meeting_date, coalesce((reopened_at at time zone 'Asia/Jerusalem')::date, meeting_date)) + 1
        < (now() at time zone 'Asia/Jerusalem')::date;
  get diagnostics n = row_count; return n;
end $$;

-- דיונים שהקול שלהם צריך להימחק עכשיו (תרשים 6).
-- הפונקציה רק מחזירה רשימה. ה-Edge Function מוחקת את הקבצים דרך Storage API,
-- ואחר כך מעדכנת sessions.audio_deleted_at ו-audio_chunks.deleted_at.
create function public.app_audio_deletion_due() returns table (session_id uuid, reason text)
language sql stable security definer set search_path = '' as $$
  select s.id, case when s.week_passed then 'seven_days' else 'approved' end
  from (select x.*, coalesce(x.ended_at, x.recording_started_at) + interval '7 days' < now() as week_passed from public.sessions x) s
  where s.recording_status <> 'none' and s.audio_deleted_at is null
    and (s.week_passed
      or (s.recording_status = 'stopped' and s.status = 'done' and s.expected_chunks is not null
          and (select count(*) from public.audio_chunks a where a.session_id = s.id and a.transcribed_at is not null) >= s.expected_chunks))
$$;

-- ========== הרשאות ==========
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

grant usage on schema app to authenticated;
revoke execute on all functions in schema app from public, anon;
grant execute on function app.me(), app.my_role(), app.is_admin(), app.is_staff(), app.is_any_head(), app.heads_group(uuid),
  app.leads(uuid), app.heads_session(uuid), app.in_session_group(uuid), app.session_open(uuid), app.can_run(uuid),
  app.member_of_session_group(uuid, uuid) to authenticated;

revoke execute on function public.app_appoint_leader(uuid,uuid), public.app_start_session(uuid), public.app_end_session(uuid,int),
  public.app_approve_conclusions(uuid), public.app_reopen_conclusions(uuid), public.app_live_board(uuid), public.app_past_presenters(uuid),
  public.app_admin_profiles(), public.app_export_all(), public.app_close_overdue_meetings(), public.app_audio_deletion_due()
  from public, anon, authenticated;
grant execute on function public.app_appoint_leader(uuid,uuid), public.app_start_session(uuid), public.app_end_session(uuid,int),
  public.app_approve_conclusions(uuid), public.app_reopen_conclusions(uuid), public.app_live_board(uuid), public.app_past_presenters(uuid),
  public.app_admin_profiles(), public.app_export_all() to authenticated;
grant execute on function public.app_close_overdue_meetings(), public.app_audio_deletion_due() to service_role;

-- משתמשים וקבוצות
grant select (id, title, first_name, last_name, institution, city, role, active) on public.profiles to authenticated;
grant insert, delete on public.profiles to authenticated;
grant update (title, first_name, last_name, phone, email, institution, city, role, active) on public.profiles to authenticated;
create policy read on public.profiles for select to authenticated using ((select app.me()) is not null);
create policy admin_ins on public.profiles for insert to authenticated with check ((select app.is_admin()));
create policy admin_upd on public.profiles for update to authenticated using ((select app.is_admin())) with check ((select app.is_admin()));
create policy admin_del on public.profiles for delete to authenticated using ((select app.is_admin()));

grant select, insert, update, delete on public.groups, public.group_members, public.settings, public.games, public.game_cards to authenticated;
do $$ declare t text; begin
  foreach t in array array['groups','group_members','settings','games','game_cards'] loop
    execute format('create policy read on public.%I for select to authenticated using ((select app.me()) is not null)', t);
    execute format('create policy admin_ins on public.%I for insert to authenticated with check ((select app.is_admin()))', t);
    execute format('create policy admin_upd on public.%I for update to authenticated using ((select app.is_admin())) with check ((select app.is_admin()))', t);
    execute format('create policy admin_del on public.%I for delete to authenticated using ((select app.is_admin()))', t);
  end loop;
end $$;

-- מפגשים
grant select, insert on public.meetings to authenticated;
grant update (title, meeting_date, place, topic, kind, status, recording_enabled, stages) on public.meetings to authenticated;
create policy read on public.meetings for select to authenticated
  using ((select app.is_staff()) or (status <> 'draft' and (select app.me()) is not null));
create policy staff_ins on public.meetings for insert to authenticated with check ((select app.is_staff()));
create policy staff_upd on public.meetings for update to authenticated using ((select app.is_staff())) with check ((select app.is_staff()));

-- דיוני קבוצה
grant select on public.sessions to authenticated;
grant update (current_challenge_id, current_stage, recording_status, recording_started_at) on public.sessions to authenticated;
create policy read on public.sessions for select to authenticated using ((select app.me()) is not null);
create policy leader_upd on public.sessions for update to authenticated using (app.can_run(id)) with check (app.can_run(id));

-- נוכחות: רושם המוביל. מנהל המערכת מתקן. המפקח וראש הח' הקבוע צופים
grant select, insert, delete on public.attendance to authenticated;
grant update (present, guest_name) on public.attendance to authenticated;
create policy read on public.attendance for select to authenticated using ((select app.is_staff()) or app.heads_session(session_id));
create policy ins on public.attendance for insert to authenticated with check (
  (app.can_run(session_id) or ((select app.is_admin()) and app.session_open(session_id)))
  and (profile_id is null or app.member_of_session_group(session_id, profile_id)));
create policy upd on public.attendance for update to authenticated
  using (app.can_run(session_id) or ((select app.is_admin()) and app.session_open(session_id)))
  with check (app.can_run(session_id) or ((select app.is_admin()) and app.session_open(session_id)));
create policy del on public.attendance for delete to authenticated
  using (guest_name is not null and (app.can_run(session_id) or ((select app.is_admin()) and app.session_open(session_id))));

-- אתגרים: תוכן האתגר גלוי לקבוצה, למפקח ולמנהל המערכת. שאר הקבוצות רואות רק מסקנות מאושרות
grant select, insert on public.challenges to authenticated;
grant update (title, presenter_id, stage_times, spoken_ids, takeaway) on public.challenges to authenticated;
create policy read on public.challenges for select to authenticated
  using ((select app.is_staff()) or app.heads_session(session_id) or app.in_session_group(session_id));
create policy ins on public.challenges for insert to authenticated with check (app.can_run(session_id) and summary is null);
create policy upd on public.challenges for update to authenticated using (app.can_run(session_id)) with check (app.can_run(session_id));

grant select, insert, delete on public.notes to authenticated;
grant update (body) on public.notes to authenticated;
create policy read on public.notes for select to authenticated using ((select app.is_admin()) or app.heads_session(session_id));
create policy ins on public.notes for insert to authenticated with check (app.can_run(session_id));
create policy upd on public.notes for update to authenticated using (app.can_run(session_id)) with check (app.can_run(session_id));
create policy del on public.notes for delete to authenticated using (app.can_run(session_id));

-- תמלול: הקבוצה שלו בלבד, ולמפקח ולמנהל המערכת הכול. מקור "גיבוי" נכתב רק מהשרת
grant select on public.transcript_segments to authenticated;
grant insert (session_id, start_ms, end_ms, speaker, body, source) on public.transcript_segments to authenticated;
create policy read on public.transcript_segments for select to authenticated
  using ((select app.is_staff()) or app.heads_session(session_id) or app.in_session_group(session_id));
create policy ins on public.transcript_segments for insert to authenticated with check (app.can_run(session_id) and source = 'live');

grant select on public.audio_chunks to authenticated;
grant insert (session_id, seq, path, start_ms, end_ms) on public.audio_chunks to authenticated;
create policy read on public.audio_chunks for select to authenticated using ((select app.is_admin()) or app.leads(session_id));
create policy ins on public.audio_chunks for insert to authenticated
  with check (app.leads(session_id) and path like session_id::text || '/%');

-- מסקנות: מאושרות גלויות לכולם. טיוטה גלויה לראש הח' ולמנהל המערכת בלבד
grant select, delete on public.conclusions to authenticated;
grant insert (session_id, position, body) on public.conclusions to authenticated;
grant update (position, body) on public.conclusions to authenticated;
create policy read on public.conclusions for select to authenticated
  using ((status = 'approved' and (select app.me()) is not null) or (select app.is_admin()) or app.heads_session(session_id));
create policy ins on public.conclusions for insert to authenticated with check (app.can_run(session_id) and status = 'draft'
  and exists (select 1 from public.sessions s where s.id = session_id and s.status = 'concluding'));
create policy upd on public.conclusions for update to authenticated using (app.can_run(session_id) and status = 'draft') with check (app.can_run(session_id) and status = 'draft');
create policy del on public.conclusions for delete to authenticated using (app.can_run(session_id) and status = 'draft');

-- קווים משותפים
grant select, insert, update, delete on public.plenary_themes to authenticated;
create policy read on public.plenary_themes for select to authenticated using ((select app.is_staff()) or (status = 'approved' and (select app.me()) is not null));
create policy ins on public.plenary_themes for insert to authenticated with check ((select app.is_staff()));
create policy upd on public.plenary_themes for update to authenticated using ((select app.is_staff())) with check ((select app.is_staff()));
create policy del on public.plenary_themes for delete to authenticated using ((select app.is_staff()));

-- מרחב הבחירה
grant select, insert, delete on public.bank_items to authenticated;
grant update (domain, body, source, status) on public.bank_items to authenticated;
create policy read on public.bank_items for select to authenticated
  using ((select app.is_staff()) or proposed_by = (select app.me()) or (status = 'active' and (select app.is_any_head())));
create policy ins on public.bank_items for insert to authenticated
  with check ((select app.is_staff()) or ((select app.is_any_head()) and status = 'pending' and proposed_by = (select app.me()) and used_count = 0));
create policy upd on public.bank_items for update to authenticated using ((select app.is_staff())) with check ((select app.is_staff()));
create policy del on public.bank_items for delete to authenticated using ((select app.is_staff()));

-- הצעות לשיפור
grant select on public.suggestions to authenticated;
grant insert (profile_id, screen, body) on public.suggestions to authenticated;
grant update (status) on public.suggestions to authenticated;
create policy read on public.suggestions for select to authenticated using ((select app.is_staff()) or profile_id = (select app.me()));
create policy ins on public.suggestions for insert to authenticated with check (profile_id = (select app.me()));
create policy upd on public.suggestions for update to authenticated using ((select app.is_staff())) with check ((select app.is_staff()));

-- מאגר הקול: פרטי. נתיב הקובץ: <מזהה הדיון>/<מספר סידורי>.webm
insert into storage.buckets (id, name, public) values ('audio', 'audio', false) on conflict (id) do nothing;
create function app.path_session(p text) returns uuid language sql immutable set search_path = '' as
$$ select case when split_part(p,'/',1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then split_part(p,'/',1)::uuid end $$;
revoke execute on function app.path_session(text) from public, anon;
grant execute on function app.path_session(text) to authenticated;
create policy audio_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'audio' and app.leads(app.path_session(name)));
create policy audio_read on storage.objects for select to authenticated
  using (bucket_id = 'audio' and (app.leads(app.path_session(name)) or (select app.is_admin())));

-- סגירה אוטומטית, פעם בשעה, כשההרחבה pg_cron זמינה
do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('close-overdue-meetings', '7 * * * *', 'select public.app_close_overdue_meetings()');
  end if;
end $$;

-- ========== תוכן התחלתי ==========
insert into public.settings(key, value) values
  ('stages_default', '[{"n": 1, "name": "בחירה", "minutes": 3, "instruction": "במה דנים היום?"}, {"n": 2, "name": "הצגה", "minutes": 7, "instruction": "המציג מתאר את האתגר. שאר חברי הקבוצה מקשיבים."}, {"n": 3, "name": "חקר", "minutes": 3, "instruction": "שואלים שאלות הבנה בלבד. עדיין לא מייעצים."}, {"n": 4, "name": "סבב תובנות ועצות", "minutes": 7, "instruction": "כל אחד בתורו: תובנה או עצה אחת למציג."}, {"n": 5, "name": "סיכום", "minutes": 3, "instruction": "מה המציג לוקח מהדיון?"}]'::jsonb),
  ('glossary', '["תח\"י", "תל\"א", "סל אישי", "ועדת זכאות ואפיון", "מתי\"א", "ראש הח''", "חנ\"מ", "מרחב הבחירה", "שולחן המנהל", "סבב תובנות", "משגיח", "מגיד שיעור", "חברותא"]'::jsonb),
  ('limits', '{"sound_check_seconds": 20, "chunk_max_seconds": 120, "chunk_overlap_seconds": 2, "live_retries_before_fallback": 3, "wait_for_transcript_minutes": 3, "summary_attempts": 2, "audio_max_days": 7, "live_board_refresh_seconds": 15, "login_days": 30, "login_code_digits": 8}'::jsonb);

with g as (insert into public.games(slug, name, content) values ('one-sign', 'סימן אחד, כמה אפשרויות', '{"steps": ["מתחלקים לצוותים של 3 עד 4 משתתפים.", "המנחה חושף את חזית הקלף: סימן אחד שנצפה אצל תלמיד.", "לכל צוות שתי דקות לכתוב הסברים אפשריים, ושאלה אחת שכדאי לברר.", "המנחה חושף את גב הקלף.", "נקודה לכל אפשרות שמופיעה בגב הקלף, ושתי נקודות לשאלת בירור שקרובה לשאלת ההבחנה.", "סבב סיום: כל משתתף אומר סימן אחד שהוא מכיר מהמוסד שלו, ושאלה אחת שיברר לגביו השבוע."], "timer_seconds": 120, "stop_card_text": "כאן לא ממתינים. מפנים מהר.", "credit": "התוכן מבוסס על \"מדריך מתומצת ללקויות ולמאפייניהן\", יחידת הישיבות הקטנות (תרבו\"י) - פיתוחי חותם, מתי\"א ל.ש.ם."}'::jsonb) returning id)
insert into public.game_cards(game_id, position, front, back, question, stop_card, source)
select g.id, v.* from g, (values
  (1, 'קריאה איטית ושגויה', 'לקות למידה, לקות ראייה, לקות שפה, משכל גבולי', 'האם ההבנה השמיעתית טובה? האם נבדקה ראייה?', false, 'פרק 16'),
  (2, 'לא מקשיב, נראה מרוחק', 'ADHD, מוגבלות שמיעה, לקות שפה, חרדה או דיכאון', 'האם זה קורה גם בשיחה אישית בשקט? האם נבדקה שמיעה?', false, 'פרק 16'),
  (3, 'התפרצויות והתנהגות מפריעה', 'הפרעה התנהגותית-רגשית, ADHD, אוטיזם (הצפה חושית), לקות למידה ותסכול', 'מה קורה מיד לפני ההתפרצות? האם יש שינוי, רעש או מטלה קשה?', false, 'פרק 16'),
  (4, 'קושי חברתי', 'אוטיזם, לקות שפה (פרגמטית), ADHD, חרדה חברתית, מוגבלות שמיעה', 'באילו מצבים הקושי מופיע? האם יש גם התנהגויות ותחומי עניין מצומצמים? איך הוא מתקשר עם מבוגרים ועם בני משפחה?', false, 'פרק 16'),
  (5, 'פער בין בעל-פה לכתב', 'לקות למידה (קריאה/כתיבה), מוגבלות מוטורית, לקות ראייה', 'מה קורה כשמקריאים לו או כשהוא מקליד?', false, 'פרק 16'),
  (6, 'קושי כללי בכל התחומים', 'משכל גבולי או מוגבלות שכלית, עיכוב התפתחותי', 'האם יש פרופיל של פערים, או קושי אחיד? מה מצב העצמאות?', false, 'פרק 16'),
  (7, 'שומע אך לא מבין ברעש או בהוראות ארוכות', 'הפרעה בעיבוד שמיעתי, מוגבלות שמיעה, לקות שפה, ADHD', 'האם בדיקת השמיעה תקינה? האם הקושי מופיע גם בשקט?', false, 'פרק 16'),
  (8, 'סרבול, כתב יד חלש וקושי בארגון', 'DCD, NVLD, ADHD', 'האם יש גם קושי חזותי-מרחבי או קושי קשב?', false, 'פרק 16'),
  (9, '"נתקע" לשניות ונראה מנותק', 'ADHD (קשבי), התקפי היעדרות באפילפסיה', 'האם הניתוק קצר ופתאומי, עם מבט קפוא או מצמוץ, והוא אינו זוכר אותו? - במקרה כזה הפניה לנוירולוג', true, 'פרק 16'),
  (10, 'ירידה חדה אצל תלמיד שתפקד', 'הפרעה נפשית, מצוקה משפחתית, מצב רפואי, פגיעת ראש', 'מה השתנה בחייו לאחרונה? - מצריך הפניה מהירה', true, 'פרק 16')) v;

-- 48 נקודות לשיח. ממתינות לאישור במסך מרחב הבחירה
insert into public.bank_items(domain, body) values
  ('עבודה עם הצוות', 'איש צוות ותיק מתנגד לדרך עבודה חדשה. איך מתחילים איתו?'),
  ('עבודה עם הצוות', 'שני אנשי צוות חלוקים בשאלה איך לנהוג בתלמיד. מי מכריע, ואיך?'),
  ('עבודה עם הצוות', 'ישיבת הצוות גולשת לעניינים טכניים. איך מפנים בה מקום לדיון חינוכי?'),
  ('עבודה עם הצוות', 'איש צוות מצוין נשחק. איך מזהים את זה בזמן, ומה מציעים לו?'),
  ('עבודה עם הצוות', 'איך נותנים משוב על שיעור שלא הצליח, בלי לפגוע?'),
  ('עבודה עם הצוות', 'איך קולטים איש צוות חדש שאין לו ניסיון בחינוך מיוחד?'),
  ('עבודה עם הצוות', 'הצוות הטיפולי והצוות הלימודי עובדים כל אחד לבדו. איך מחברים ביניהם?'),
  ('עבודה עם הצוות', 'איזו החלטה כדאי להעביר לצוות, ואיזו נשארת אצל המנהל?'),
  ('קשר עם ההורים', 'הורים שאינם מקבלים את תמונת המצב של בנם. איך פותחים את השיחה?'),
  ('קשר עם ההורים', 'הורים שפונים כמעט כל יום. איך שומרים גם על הקשר וגם על גבול?'),
  ('קשר עם ההורים', 'הורים שכמעט אינם מגיבים לפניות. מה עוד אפשר לנסות?'),
  ('קשר עם ההורים', 'איך מספרים להורים על קושי חדש שהתגלה?'),
  ('קשר עם ההורים', 'ההורים מבקשים דבר אחד, והצוות סבור אחרת. איך מתקדמים?'),
  ('קשר עם ההורים', 'איך משתפים הורים בהצלחות, ולא רק בבעיות?'),
  ('קשר עם ההורים', 'מה עושים כשהמסר בבית שונה מהמסר במוסד?'),
  ('קשר עם ההורים', 'איך מכינים אסיפת הורים שההורים יוצאים ממנה מחוזקים?'),
  ('התאמות ותח"י', 'תח"י שנכתבה היטב אבל אינה מורגשת בכיתה. איך הופכים אותה לכלי עבודה?'),
  ('התאמות ותח"י', 'איך מנסחים יעד שאפשר לדעת אם הושג?'),
  ('התאמות ותח"י', 'איך מתאימים לימוד לתלמיד בלי שירגיש שונה מחבריו?'),
  ('התאמות ותח"י', 'מתי מוותרים על הספק, ומתי מתעקשים עליו?'),
  ('התאמות ותח"י', 'מי בצוות אחראי לעקוב אחרי היעדים, ומתי בודקים?'),
  ('התאמות ותח"י', 'איך משלבים את התלמיד עצמו בקביעת היעדים שלו?'),
  ('התאמות ותח"י', 'התאמה שעבדה והפסיקה לעבוד. מה בודקים קודם?'),
  ('התאמות ותח"י', 'איך מחלקים שעות תמיכה כשהצרכים רבים מהשעות?'),
  ('אקלים ומשמעת', 'תלמיד אחד מפר את הסדר של כולם. איך עוזרים לו בלי להזניח את הכיתה?'),
  ('אקלים ומשמעת', 'מה ההבדל בין תגובה מחנכת לבין עונש, ואיך זה נראה אצלכם?'),
  ('אקלים ומשמעת', 'איך מחזירים תלמיד לכיתה אחרי אירוע קשה?'),
  ('אקלים ומשמעת', 'הפסקות וזמני מעבר הם שעת התקלות. מה אפשר לשנות בהם?'),
  ('אקלים ומשמעת', 'איך יוצרים כללים שכל הצוות פועל לפיהם?'),
  ('אקלים ומשמעת', 'תלמיד שחבריו מתרחקים ממנו. מה תפקיד המוסד?'),
  ('אקלים ומשמעת', 'מתי אירוע נשאר אצל איש הצוות, ומתי הוא מגיע למנהל?'),
  ('אקלים ומשמעת', 'איך מחזקים תלמיד ששומע בעיקר הערות?'),
  ('קליטה ומעברים', 'מה חשוב לדעת על תלמיד חדש עוד לפני היום הראשון?'),
  ('קליטה ומעברים', 'איך נראים השבועיים הראשונים של תלמיד חדש?'),
  ('קליטה ומעברים', 'איך מעבירים מידע בין מוסדות באופן שמועיל לתלמיד ושומר על כבודו?'),
  ('קליטה ומעברים', 'תלמיד שהקליטה שלו אינה מצליחה. מתי מחליטים לשנות כיוון?'),
  ('קליטה ומעברים', 'איך מכינים תלמיד למעבר למסגרת הבאה?'),
  ('קליטה ומעברים', 'איך מלווים תלמיד שעובר משיעור לשיעור או מכיתה לכיתה בתוך המוסד?'),
  ('קליטה ומעברים', 'איך מכינים את הכיתה לקליטת תלמיד עם צרכים מורכבים?'),
  ('קליטה ומעברים', 'מה כדאי לשמר בקשר עם תלמיד שסיים את לימודיו במוסד?'),
  ('ניהול יומיומי', 'היום מתמלא בכיבוי שריפות. איך שומרים זמן לדברים החשובים?'),
  ('ניהול יומיומי', 'איש צוות נעדר בבוקר. איך נערכים מראש, בלי אלתור?'),
  ('ניהול יומיומי', 'איך מקבלים החלטה כשאין את כל המידע?'),
  ('ניהול יומיומי', 'איך יודעים שדבר שהוחלט אכן מתבצע?'),
  ('ניהול יומיומי', 'משימות התיעוד רבות. מה באמת חייבים, ואיך מקלים?'),
  ('ניהול יומיומי', 'עם מי המנהל עצמו מתייעץ, ומתי?'),
  ('ניהול יומיומי', 'איך מתעדפים כשהתקציב אינו מספיק לכול?'),
  ('ניהול יומיומי', 'איך פותחים יוזמה חדשה בלי להעמיס על צוות עמוס?');
commit;

-- מנהל המערכת הראשון: אחרי שיוצרים לו משתמש כניסה ב-Auth, מריצים פעם אחת עם הפרטים האמיתיים:
-- insert into public.profiles (auth_user_id, title, first_name, last_name, phone, role)
-- values ('<מזהה המשתמש>', '<תואר>', '<שם פרטי>', '<שם משפחה>', '<טלפון>', 'admin');
