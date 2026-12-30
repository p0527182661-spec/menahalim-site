-- ===== נתוני שימוש, למנהל המערכת בלבד =====
-- נרשמים: כניסות, דפים ומשך הצפייה, לחיצות על כפתורים, סוג מכשיר ודפדפן.
-- לא נרשמים: כתובת IP, מיקום, תוכן שמוקלד, הצבעה, משוב ותודה אישית. נמחק אחרי 180 יום.
-- הטבלאות בסכמה app, ולכן אינן נגישות ישירות ואינן נכנסות לגיבוי. לפני הרחבת הצפייה לתפקיד נוסף שואלים את עורך האתר.
create table app.usage_sessions (
  id uuid primary key,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  via text not null check (via in ('login','resume')),
  started_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  active_seconds int not null default 0,
  pages int not null default 0,
  actions int not null default 0,
  device text not null default '', os text not null default '', browser text not null default '', screen text not null default ''
);
create table app.usage_events (
  id bigint generated always as identity primary key,
  session_id uuid not null references app.usage_sessions(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  at timestamptz not null default now(),
  kind text not null check (kind in ('login','page','action','logout')),
  route text not null default '', label text not null default '',
  seconds int not null default 0
);
create index on app.usage_sessions(profile_id, started_at);
create index on app.usage_sessions(last_seen_at);
create index on app.usage_events(session_id);
create index on app.usage_events(profile_id, at);
create index on app.usage_events(at);
revoke all on app.usage_sessions, app.usage_events from public, anon, authenticated;

create function public.app_usage_start(p_id uuid, p_info jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me();
begin
  if u is null or p_id is null or (select count(*) from app.usage_sessions where profile_id = u and started_at > now() - interval '1 day') >= 300 then return; end if;
  insert into app.usage_sessions(id, profile_id, via, device, os, browser, screen)
  values (p_id, u, case when p_info->>'via' = 'login' then 'login' else 'resume' end, left(coalesce(p_info->>'device',''),30), left(coalesce(p_info->>'os',''),30), left(coalesce(p_info->>'browser',''),30), left(coalesce(p_info->>'screen',''),20))
  on conflict (id) do nothing;
  delete from app.usage_sessions where last_seen_at < now() - interval '180 days';
end $$;
-- p_events: [{kind, route, label, seconds, ago}]. kind 'time' מוסיף זמן לצפייה האחרונה באותו דף
create function public.app_usage_track(p_id uuid, p_events jsonb, p_active int) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me(); s app.usage_sessions; e jsonb; k text; sec int; np int := 0; na int := 0; cap int;
begin
  if u is null then return; end if;
  select * into s from app.usage_sessions where id = p_id and profile_id = u;
  if not found then return; end if;
  cap := 5000 - (select count(*) from app.usage_events where profile_id = u and at > now() - interval '1 day')::int;
  if jsonb_typeof(p_events) = 'array' and cap > 0 then
    for e in select value from jsonb_array_elements(p_events) limit least(100, cap) loop
      k := e->>'kind'; sec := least(greatest(coalesce((e->>'seconds')::numeric, 0), 0), 600)::int;
      if k = 'time' then
        update app.usage_events set seconds = least(seconds + sec, 14400) where id = (select max(id) from app.usage_events where session_id = p_id and kind = 'page' and route = left(coalesce(e->>'route',''),40));
      elsif k in ('login','page','action','logout') then
        insert into app.usage_events(session_id, profile_id, at, kind, route, label)
        values (p_id, u, greatest(s.started_at, now() - make_interval(secs => least(greatest(coalesce((e->>'ago')::numeric, 0), 0), 86400)::float8)), k, left(coalesce(e->>'route',''),40), left(coalesce(e->>'label',''),80));
        np := np + (k = 'page')::int; na := na + (k = 'action')::int;
      end if;
    end loop;
  end if;
  update app.usage_sessions set last_seen_at = now(), pages = pages + np, actions = actions + na,
    active_seconds = active_seconds + least(greatest(coalesce(p_active, 0), 0), extract(epoch from now() - s.last_seen_at)::int + 60) where id = p_id;
end $$;
create function public.app_usage(p_from timestamptz) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not coalesce(app.is_admin(), false) then raise exception 'not_allowed' using errcode = '42501'; end if;
  return jsonb_build_object(
    'sessions', coalesce((select jsonb_agg(to_jsonb(s) order by s.last_seen_at desc) from app.usage_sessions s where s.last_seen_at >= p_from), '[]'),
    'events', coalesce((select jsonb_agg(to_jsonb(x)) from (select e.session_id, e.profile_id, e.at, e.kind, e.route, e.label, e.seconds from app.usage_events e where e.at >= p_from order by e.at desc, e.id desc limit 30000) x), '[]'),
    'seen', coalesce((select jsonb_object_agg(z.profile_id, z.t) from (select profile_id, max(last_seen_at) t from app.usage_sessions group by 1) z), '{}'));
end $$;
revoke execute on function public.app_usage_start(uuid,jsonb), public.app_usage_track(uuid,jsonb,int), public.app_usage(timestamptz) from public, anon;
grant execute on function public.app_usage_start(uuid,jsonb), public.app_usage_track(uuid,jsonb,int), public.app_usage(timestamptz) to authenticated;
