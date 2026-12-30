-- ===== הצלחות קטנות, ו"יישר כוח" =====
create table public.wins (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id),
  body text not null check (length(btrim(body)) between 1 and 400),
  created_at timestamptz not null default now()
);
create table public.win_cheers (
  win_id uuid not null references public.wins(id) on delete cascade,
  profile_id uuid not null references public.profiles(id),
  primary key (win_id, profile_id)
);
-- ===== שאלת השבוע. המפקח ומנהל המערכת מפרסמים, וכל מחובר עונה פעם אחת =====
create table public.questions (
  id uuid primary key default gen_random_uuid(),
  body text not null check (length(btrim(body)) between 1 and 200),
  starts_on date not null default (now() at time zone 'Asia/Jerusalem')::date,
  created_at timestamptz not null default now()
);
create table public.answers (
  question_id uuid not null references public.questions(id) on delete cascade,
  profile_id uuid not null references public.profiles(id),
  body text not null check (length(btrim(body)) between 1 and 300),
  created_at timestamptz not null default now(),
  primary key (question_id, profile_id)
);
alter table public.wins enable row level security;
alter table public.win_cheers enable row level security;
alter table public.questions enable row level security;
alter table public.answers enable row level security;
revoke all on public.wins, public.win_cheers, public.questions, public.answers from anon, authenticated;
grant select, delete on public.wins, public.win_cheers, public.questions, public.answers to authenticated;
grant insert (id, profile_id, body) on public.wins to authenticated;
grant insert on public.win_cheers to authenticated;
grant insert (id, body, starts_on), update (body, starts_on) on public.questions to authenticated;
grant insert (question_id, profile_id, body), update (body) on public.answers to authenticated;
create policy read on public.wins for select to authenticated using ((select app.me()) is not null);
create policy ins on public.wins for insert to authenticated with check (profile_id = (select app.me()));
create policy del on public.wins for delete to authenticated using (profile_id = (select app.me()) or (select app.is_staff()));
create policy read on public.win_cheers for select to authenticated using ((select app.me()) is not null);
create policy ins on public.win_cheers for insert to authenticated with check (profile_id = (select app.me()) and not exists (select 1 from public.wins w where w.id = win_id and w.profile_id = (select app.me())));
create policy del on public.win_cheers for delete to authenticated using (profile_id = (select app.me()));
create policy read on public.questions for select to authenticated using ((select app.is_staff()) or ((select app.me()) is not null and starts_on <= (now() at time zone 'Asia/Jerusalem')::date));
create policy ins on public.questions for insert to authenticated with check ((select app.is_staff()));
create policy upd on public.questions for update to authenticated using ((select app.is_staff())) with check ((select app.is_staff()));
create policy del on public.questions for delete to authenticated using ((select app.is_staff()));
create policy read on public.answers for select to authenticated using ((select app.me()) is not null);
create policy ins on public.answers for insert to authenticated with check (profile_id = (select app.me()) and exists (select 1 from public.questions x where x.id = question_id));
create policy upd on public.answers for update to authenticated using (profile_id = (select app.me())) with check (profile_id = (select app.me()));
create policy del on public.answers for delete to authenticated using (profile_id = (select app.me()) or (select app.is_staff()));

-- ===== מה חדש במרחב. בלי שמות של אנשים =====
create function public.app_news() returns table (body text, link text, at timestamptz)
language sql stable security definer set search_path = '' as $$
  select n.b, n.l, n.t from (
    select g.name || ' אישרה מסקנות ב' || m.title as b, 'past/' || m.id as l, coalesce(s.ended_at, s.started_at) as t
      from public.sessions s join public.groups g on g.id = s.group_id join public.meetings m on m.id = s.meeting_id where s.status = 'done' and m.kind = 'regular'
    union all select case h.kind when 'need' then 'בקשת עזרה חדשה: ' else 'הצעת עזרה חדשה: ' end || h.domain, 'help', h.created_at from public.help_posts h where h.status = 'open'
    union all select 'הצלחה חדשה שותפה במרחב', 'wins', w.created_at from public.wins w
    union all select 'שאלת השבוע: ' || x.body, 'wins', greatest(x.created_at, x.starts_on::timestamptz) from public.questions x where x.starts_on <= (now() at time zone 'Asia/Jerusalem')::date
    union all select 'נקבע מועד: ' || u.title, '', m.created_at from public.app_upcoming() u join public.meetings m on m.id = u.id
  ) n where app.me() is not null and n.t > now() - interval '30 days' order by n.t desc limit 8 $$;
create function public.app_counters() returns table (insights bigint, worked bigint, helped bigint, wins bigint)
language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.conclusions c join public.sessions s on s.id = c.session_id join public.meetings m on m.id = s.meeting_id where c.status = 'approved' and m.kind = 'regular'),
         (select count(*) from public.commitments where result = 'worked'),
         (select count(distinct r.post_id) from public.help_replies r),
         (select count(*) from public.wins)
  where app.me() is not null $$;
revoke execute on function public.app_news(), public.app_counters() from public, anon;
grant execute on function public.app_news(), public.app_counters() to authenticated;
