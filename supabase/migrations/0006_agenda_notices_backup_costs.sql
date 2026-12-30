-- סדר יום, ופרסום המועד לכולם עוד לפני שהמפגש נפתח
alter table public.meetings add column agenda text not null default '', add column announced boolean not null default false;
grant update (agenda, announced) on public.meetings to authenticated;

create function public.app_next_meeting() returns table (id uuid, title text, meeting_date date, place text, topic text, agenda text)
language sql stable security definer set search_path = '' as $$
  select m.id, m.title, m.meeting_date, m.place, m.topic, m.agenda from public.meetings m
  where m.status = 'draft' and m.kind = 'regular' and m.meeting_date >= (now() at time zone 'Asia/Jerusalem')::date
    and app.me() is not null
    and (app.is_staff() or (m.announced and (m.audience = 'regular' or app.is_any_head())))
  order by m.meeting_date limit 1 $$;

-- הודעה לכל החדרים, עם ספירה לאחור. השניות מחושבות בשרת, כי שעון המחשב בחדר עלול לטעות
create table app.notices (
  meeting_id uuid primary key references public.meetings(id) on delete cascade,
  body text not null, until timestamptz, made_at timestamptz not null default now()
);
create function public.app_set_notice(p_meeting uuid, p_body text, p_minutes int default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not app.is_staff() then raise exception 'not_allowed'; end if;
  if btrim(coalesce(p_body, '')) = '' then delete from app.notices where meeting_id = p_meeting; return; end if;
  if not exists (select 1 from public.meetings where id = p_meeting and status = 'open') then raise exception 'meeting_not_open'; end if;
  insert into app.notices(meeting_id, body, until, made_at)
  values (p_meeting, left(btrim(p_body), 200), case when p_minutes between 1 and 120 then now() + make_interval(mins => p_minutes) end, now())
  on conflict (meeting_id) do update set body = excluded.body, until = excluded.until, made_at = excluded.made_at;
end $$;
create function public.app_notice(p_meeting uuid) returns table (key text, body text, seconds_left int)
language sql stable security definer set search_path = '' as $$
  select extract(epoch from n.made_at)::text, n.body, ceil(extract(epoch from n.until - now()))::int
  from app.notices n join public.meetings m on m.id = n.meeting_id
  where n.meeting_id = p_meeting and m.status = 'open' and app.me() is not null
    and coalesce(n.until, n.made_at + interval '10 minutes') > now() - interval '10 minutes' $$;

-- גיבוי אוטומטי כל לילה. נשמרים 14 האחרונים, במקום שאינו נגיש מהאתר
create table app.backups (id bigint generated always as identity primary key, made_at timestamptz not null default now(), data jsonb not null);
create function app.dump_all() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare t text; part jsonb; res jsonb := '{}'::jsonb;
begin
  for t in select tablename from pg_catalog.pg_tables where schemaname = 'public' order by 1 loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from public.%I x', t) into part;
    res := res || jsonb_build_object(t, part);
  end loop;
  return res || jsonb_build_object('exported_at', now());
end $$;
create or replace function public.app_export_all() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not app.is_admin() then raise exception 'not_allowed'; end if;
  return app.dump_all();
end $$;
create function app.nightly_backup() returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into app.backups(data) values (app.dump_all());
  delete from app.backups where id not in (select id from app.backups order by id desc limit 14);
end $$;
create function public.app_backups() returns table (id bigint, made_at timestamptz, bytes int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not app.is_admin() then raise exception 'not_allowed'; end if;
  return query select b.id, b.made_at, pg_column_size(b.data) from app.backups b order by b.id desc;
end $$;
create function public.app_backup_get(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not app.is_admin() then raise exception 'not_allowed'; end if;
  return (select data from app.backups where id = p_id);
end $$;

-- מד עלויות. האתר מעריך כמה נוצל מהסכום שהוטען, ומתריע לפני שהוא נגמר
create table public.ai_usage (id bigint generated always as identity primary key, at timestamptz not null default now(), input_tokens int not null, output_tokens int not null);
create table public.budgets (kind text primary key check (kind in ('stt','ai')), amount numeric not null check (amount >= 0), since timestamptz not null default now());
alter table public.ai_usage enable row level security;
alter table public.budgets enable row level security;
revoke all on public.ai_usage, public.budgets from anon, authenticated;
grant select on public.ai_usage to authenticated;
grant select, update (amount, since) on public.budgets to authenticated;
grant insert on public.ai_usage to service_role;
create policy read on public.ai_usage for select to authenticated using ((select app.is_admin()));
create policy read on public.budgets for select to authenticated using ((select app.is_admin()));
create policy upd on public.budgets for update to authenticated using ((select app.is_admin())) with check ((select app.is_admin()));
insert into public.budgets(kind, amount) values ('stt', 20), ('ai', 5);
-- תמלול: 0.12 דולר לשעה חיה ועוד 0.10 לשעה מהגיבוי, כלומר הערכה מחמירה. סיכומים: 2 דולר למיליון יחידות קלט, 10 למיליון פלט
create function public.app_costs() returns table (kind text, amount numeric, spent numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not app.is_admin() then raise exception 'not_allowed'; end if;
  return query select b.kind, b.amount, round(case b.kind
    when 'stt' then (select coalesce(sum(c.end_ms - c.start_ms), 0) / 3600000.0 * 0.22 from public.audio_chunks c join public.sessions s on s.id = c.session_id where coalesce(s.recording_started_at, s.started_at) >= b.since)
    else (select coalesce(sum(u.input_tokens * 2.0 + u.output_tokens * 10.0), 0) / 1000000.0 from public.ai_usage u where u.at >= b.since) end, 2)
  from public.budgets b order by b.kind desc;
end $$;

revoke execute on function app.dump_all(), app.nightly_backup() from public, anon, authenticated;
revoke execute on function public.app_next_meeting(), public.app_set_notice(uuid,text,int), public.app_notice(uuid), public.app_backups(), public.app_backup_get(bigint), public.app_costs() from public, anon;
grant execute on function public.app_next_meeting(), public.app_set_notice(uuid,text,int), public.app_notice(uuid), public.app_backups(), public.app_backup_get(bigint), public.app_costs() to authenticated;
do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    perform cron.schedule('nightly-backup', '41 0 * * *', 'select app.nightly_backup()');
  end if;
end $$;
