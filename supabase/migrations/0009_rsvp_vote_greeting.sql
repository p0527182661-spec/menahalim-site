-- ===== אישור הגעה, הצבעה במליאה, ברכת פתיחה וסיור ראשון =====
create table public.rsvps (
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  answer text not null check (answer in ('yes','maybe','no')),
  updated_at timestamptz not null default now(),
  primary key (meeting_id, profile_id)
);
create table public.polls (
  meeting_id uuid primary key references public.meetings(id) on delete cascade,
  is_open boolean not null default true,
  opened_at timestamptz not null default now()
);
create table public.votes (
  meeting_id uuid not null references public.polls(meeting_id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  conclusion_id uuid not null references public.conclusions(id) on delete cascade,
  primary key (meeting_id, profile_id)
);
create table public.welcomed (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  at timestamptz not null default now()
);
create index on public.votes(conclusion_id);
alter table public.rsvps enable row level security;
alter table public.polls enable row level security;
alter table public.votes enable row level security;
alter table public.welcomed enable row level security;
revoke all on public.rsvps, public.polls, public.votes, public.welcomed from anon, authenticated;
-- מי מגיע: כל אחד רואה את התשובה שלו, והמפקח ומנהל המערכת רואים את כולן. הכתיבה רק דרך הפונקציה
grant select on public.rsvps to authenticated;
create policy read on public.rsvps for select to authenticated using (profile_id = (select app.me()) or (select app.is_staff()));
grant select, insert (profile_id) on public.welcomed to authenticated;
create policy read on public.welcomed for select to authenticated using (profile_id = (select app.me()));
create policy ins on public.welcomed for insert to authenticated with check (profile_id = (select app.me()));
-- polls ו-votes: בלי גישה ישירה לאיש. רואים רק סכומים, דרך הפונקציות

create function public.app_rsvp(p_meeting uuid, p_answer text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if app.me() is null or not exists (select 1 from public.app_upcoming() u where u.id = p_meeting) then raise exception 'not_allowed' using errcode = '42501'; end if;
  insert into public.rsvps(meeting_id, profile_id, answer) values (p_meeting, app.me(), p_answer)
  on conflict (meeting_id, profile_id) do update set answer = excluded.answer, updated_at = now();
end $$;
create function public.app_rsvp_counts() returns table (meeting_id uuid, yes bigint) language sql stable security definer set search_path = '' as $$
  select u.id, count(r.profile_id) from public.app_upcoming() u join public.rsvps r on r.meeting_id = u.id and r.answer = 'yes' join public.profiles p on p.id = r.profile_id and p.active group by u.id $$;

create function app.poll_for_me(p_meeting uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select app.me() is not null and exists (select 1 from public.polls p join public.meetings m on m.id = p.meeting_id
    where p.meeting_id = p_meeting and p.is_open and m.status = 'open' and (m.audience = 'regular' or app.is_any_head() or app.is_staff())) $$;
create function public.app_poll_set(p_meeting uuid, p_open boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(app.is_staff(), false) or p_open is null then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_open and (not exists (select 1 from public.meetings where id = p_meeting and status = 'open')
    or (select count(*) from public.conclusions c join public.sessions s on s.id = c.session_id where s.meeting_id = p_meeting and s.status = 'done' and c.status = 'approved') < 2) then raise exception 'poll_needs_conclusions'; end if;
  if p_open then insert into public.polls(meeting_id) values (p_meeting) on conflict (meeting_id) do update set is_open = true;
  else update public.polls set is_open = false where meeting_id = p_meeting; end if;
end $$;
-- ההצבעה הפתוחה, כפי שהמשתתף רואה אותה. בלי תוצאות
create function public.app_poll() returns table (meeting_id uuid, title text, conclusion_id uuid, group_name text, body text, mine boolean) language sql stable security definer set search_path = '' as $$
  select m.id, m.title, c.id, g.name, c.body, exists (select 1 from public.votes v where v.meeting_id = m.id and v.profile_id = app.me() and v.conclusion_id = c.id)
  from public.polls p join public.meetings m on m.id = p.meeting_id join public.sessions s on s.meeting_id = m.id and s.status = 'done' join public.groups g on g.id = s.group_id
  join public.conclusions c on c.session_id = s.id and c.status = 'approved'
  where app.poll_for_me(m.id) order by m.meeting_date, m.id, g.position, c.position $$;
create function public.app_vote(p_conclusion uuid) returns void language plpgsql security definer set search_path = '' as $$
declare mt uuid := (select s.meeting_id from public.conclusions c join public.sessions s on s.id = c.session_id where c.id = p_conclusion and c.status = 'approved' and s.status = 'done');
begin
  if mt is null or not app.poll_for_me(mt) then raise exception 'poll_closed'; end if;
  insert into public.votes values (mt, app.me(), p_conclusion) on conflict (meeting_id, profile_id) do update set conclusion_id = excluded.conclusion_id;
end $$;
create function public.app_poll_results(p_meeting uuid) returns table (is_open boolean, conclusion_id uuid, group_name text, body text, n bigint) language sql stable security definer set search_path = '' as $$
  select p.is_open, c.id, g.name, c.body, count(v.profile_id)
  from public.polls p join public.sessions s on s.meeting_id = p.meeting_id and s.status = 'done' join public.groups g on g.id = s.group_id join public.conclusions c on c.session_id = s.id and c.status = 'approved'
  left join public.votes v on v.conclusion_id = c.id and v.meeting_id = p.meeting_id
  where p.meeting_id = p_meeting and app.is_staff() group by p.is_open, c.id, g.name, g.position, c.body, c.position order by count(v.profile_id) desc, g.position, c.position $$;

-- ברכת הפתיחה נשמרת בהגדרות, והמפקח ומנהל המערכת מחליפים אותה. טקסט ריק מסיר
create function public.app_set_greeting(p_body text, p_by text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(app.is_staff(), false) then raise exception 'not_allowed' using errcode = '42501'; end if;
  if length(coalesce(p_body, '')) > 700 or length(coalesce(p_by, '')) > 80 then raise exception 'too_long' using errcode = '22001'; end if;
  if btrim(coalesce(p_body, '')) = '' then delete from public.settings where key = 'greeting';
  else insert into public.settings(key, value) values ('greeting', jsonb_build_object('body', btrim(p_body), 'by', btrim(coalesce(p_by, '')), 'at', now()))
    on conflict (key) do update set value = excluded.value; end if;
end $$;
revoke execute on function public.app_rsvp(uuid,text), public.app_rsvp_counts(), app.poll_for_me(uuid), public.app_poll_set(uuid,boolean), public.app_poll(), public.app_vote(uuid), public.app_poll_results(uuid), public.app_set_greeting(text,text) from public, anon;
grant execute on function public.app_rsvp(uuid,text), public.app_rsvp_counts(), public.app_poll_set(uuid,boolean), public.app_poll(), public.app_vote(uuid), public.app_poll_results(uuid), public.app_set_greeting(text,text) to authenticated;
