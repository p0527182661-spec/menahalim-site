-- ===== מעקב אחרי מסקנות: מי מנסה, עד מתי, ומה יצא. גלוי לקבוצה, למפקח ולמנהל המערכת =====
create function app.approved_session(c uuid) returns uuid language sql stable security definer set search_path = '' as
$$ select session_id from public.conclusions where id = c and status = 'approved' $$;
create table public.commitments (
  id uuid primary key default gen_random_uuid(),
  conclusion_id uuid not null references public.conclusions(id) on delete cascade,
  profile_id uuid not null references public.profiles(id),
  due date, result text check (result in ('worked','partly','not')),
  note text not null default '' check (length(note) <= 500),
  created_at timestamptz not null default now(),
  unique (conclusion_id, profile_id)
);
alter table public.commitments enable row level security;
revoke all on public.commitments from anon, authenticated;
grant select, insert, delete on public.commitments to authenticated;
grant update (due, result, note) on public.commitments to authenticated;
create policy read on public.commitments for select to authenticated using ((select app.is_staff()) or app.heads_session(app.approved_session(conclusion_id)) or app.in_session_group(app.approved_session(conclusion_id)));
create policy ins on public.commitments for insert to authenticated with check (
  (profile_id = (select app.me()) and app.in_session_group(app.approved_session(conclusion_id)))
  or (app.heads_session(app.approved_session(conclusion_id)) and app.member_of_session_group(app.approved_session(conclusion_id), profile_id)));
create policy upd on public.commitments for update to authenticated
  using (profile_id = (select app.me()) or app.heads_session(app.approved_session(conclusion_id)))
  with check (profile_id = (select app.me()) or app.heads_session(app.approved_session(conclusion_id)));
create policy del on public.commitments for delete to authenticated using (profile_id = (select app.me()) or app.heads_session(app.approved_session(conclusion_id)));

-- ===== אתגר שנשלח מראש לראש הח' =====
create function app.my_group(g uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select coalesce(app.view_as() in ('head:' || g::text, 'principal:' || g::text), false)
       or exists (select 1 from public.group_members m where m.group_id = g and m.profile_id = app.me() and m.valid_to is null) $$;
create function app.leads_group(g uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select app.heads_group(g) or exists (select 1 from public.sessions s join public.meetings m on m.id = s.meeting_id where s.group_id = g and s.leader_id = app.me() and m.status = 'open') $$;
create table public.proposals (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id),
  group_id uuid not null references public.groups(id),
  title text not null check (length(btrim(title)) between 1 and 120),
  body text not null default '' check (length(body) <= 600),
  created_at timestamptz not null default now(), used_at timestamptz
);
alter table public.proposals enable row level security;
revoke all on public.proposals from anon, authenticated;
grant select, delete on public.proposals to authenticated;
grant insert (id, profile_id, group_id, title, body) on public.proposals to authenticated;
grant update (used_at) on public.proposals to authenticated;
create policy read on public.proposals for select to authenticated using (profile_id = (select app.me()) or app.leads_group(group_id) or (select app.is_staff()));
create policy ins on public.proposals for insert to authenticated with check (profile_id = (select app.me()) and app.my_group(group_id));
create policy upd on public.proposals for update to authenticated using (app.leads_group(group_id)) with check (app.leads_group(group_id));
create policy del on public.proposals for delete to authenticated using (profile_id = (select app.me()) and used_at is null);

-- ===== עזרה הדדית: בקשה או הצעה. גלוי לכל מי שמחובר =====
create table public.help_posts (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('need','offer')),
  profile_id uuid not null references public.profiles(id),
  domain text not null check (length(domain) <= 60),
  body text not null check (length(btrim(body)) between 1 and 600),
  show_phone boolean not null default false,
  status text not null default 'open' check (status in ('open','closed')),
  created_at timestamptz not null default now()
);
create table public.help_replies (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.help_posts(id) on delete cascade,
  profile_id uuid not null references public.profiles(id),
  body text not null check (length(btrim(body)) between 1 and 600),
  created_at timestamptz not null default now()
);
alter table public.help_posts enable row level security;
alter table public.help_replies enable row level security;
revoke all on public.help_posts, public.help_replies from anon, authenticated;
grant select, delete on public.help_posts, public.help_replies to authenticated;
grant insert (id, kind, profile_id, domain, body, show_phone) on public.help_posts to authenticated;
grant update (status, show_phone) on public.help_posts to authenticated;
grant insert (id, post_id, profile_id, body) on public.help_replies to authenticated;
create policy read on public.help_posts for select to authenticated using ((select app.me()) is not null);
create policy ins on public.help_posts for insert to authenticated with check (profile_id = (select app.me()));
create policy upd on public.help_posts for update to authenticated using (profile_id = (select app.me()) or (select app.is_staff())) with check (profile_id = (select app.me()) or ((select app.is_staff()) and not show_phone));
create policy del on public.help_posts for delete to authenticated using (profile_id = (select app.me()) or (select app.is_staff()));
create policy read on public.help_replies for select to authenticated using ((select app.me()) is not null);
create policy ins on public.help_replies for insert to authenticated with check (profile_id = (select app.me()));
create policy del on public.help_replies for delete to authenticated using (profile_id = (select app.me()) or (select app.is_staff()));
-- הטלפון יוצא רק ממי שבחר להציג אותו בפנייה פתוחה
create function public.app_help_phones() returns table (post_id uuid, phone text)
language sql stable security definer set search_path = '' as
$$ select h.id, p.phone from public.help_posts h join public.profiles p on p.id = h.profile_id
   where h.show_phone and h.status = 'open' and p.active and p.phone is not null and app.me() is not null $$;

-- ===== עדכונים במייל, רק למי שנרשם בעצמו =====
create table public.mail_prefs (
  profile_id uuid primary key references public.profiles(id),
  email text not null check (length(email) <= 200 and email ~ '^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+$'),
  on_need boolean not null default true, on_offer boolean not null default true, on_reply boolean not null default true
);
alter table public.mail_prefs enable row level security;
revoke all on public.mail_prefs from anon, authenticated;
grant select, insert, update, delete on public.mail_prefs to authenticated;
create policy own on public.mail_prefs for all to authenticated using (profile_id = (select app.me())) with check (profile_id = (select app.me()));
create table app.outbox (id bigint generated always as identity primary key, email text not null, subject text not null, body text not null,
  made_at timestamptz not null default now(), tries int not null default 0, next_try timestamptz not null default now(), sent_at timestamptz);
create function app.mail_post() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into app.outbox(email, subject, body)
  select m.email, case new.kind when 'need' then 'בקשת עזרה חדשה: ' else 'הצעת עזרה חדשה: ' end || new.domain, new.body
  from public.mail_prefs m join public.profiles p on p.id = m.profile_id
  where p.active and p.auth_user_id is not null and m.profile_id <> new.profile_id and case new.kind when 'need' then m.on_need else m.on_offer end;
  return new;
end $$;
create trigger help_posts_mail after insert on public.help_posts for each row execute function app.mail_post();
create function app.mail_reply() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into app.outbox(email, subject, body)
  select m.email, 'תשובה חדשה לפנייה שלך: ' || h.domain, new.body
  from public.help_posts h join public.mail_prefs m on m.profile_id = h.profile_id join public.profiles p on p.id = m.profile_id
  where h.id = new.post_id and p.active and m.on_reply and h.profile_id <> new.profile_id;
  return new;
end $$;
create trigger help_replies_mail after insert on public.help_replies for each row execute function app.mail_reply();
-- הפונקציה השולחת לוקחת מכאן. ניסיון שנכשל חוזר אחרי שעה, עד 4 פעמים, ומייל ישן מ-4 ימים כבר לא נשלח
create function public.app_outbox_take() returns table (id bigint, email text, subject text, body text)
language sql security definer set search_path = '' as $$
  update app.outbox o set tries = o.tries + 1, next_try = now() + interval '1 hour'
  where o.id in (select x.id from app.outbox x where x.sent_at is null and x.tries < 4 and x.next_try <= now() and x.made_at > now() - interval '4 days' order by x.id limit 30 for update skip locked)
  returning o.id, o.email, o.subject, o.body $$;
create function public.app_outbox_sent(p_id bigint) returns void language sql security definer set search_path = '' as
$$ update app.outbox set sent_at = now(), body = '' where id = p_id $$;

-- ===== משוב אחרי מפגש. בשליחה בעילום שם לא נשמר מי שלח, אלא רק שהוא כבר שלח =====
create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  profile_id uuid references public.profiles(id),
  score int not null check (score between 1 and 5),
  useful text not null default '' check (length(useful) <= 600), improve text not null default '' check (length(improve) <= 600)
);
alter table public.feedback enable row level security;
revoke all on public.feedback from anon, authenticated;
grant select on public.feedback to authenticated;
create policy read on public.feedback for select to authenticated using ((select app.is_staff()));
create table app.feedback_done (meeting_id uuid references public.meetings(id) on delete cascade, profile_id uuid, primary key (meeting_id, profile_id));
create function public.app_feedback_due() returns table (id uuid, title text)
language sql stable security definer set search_path = '' as $$
  select m.id, m.title from public.meetings m
  where m.status <> 'draft' and m.kind = 'regular' and not app.is_staff() and app.me() is not null
    and (now() at time zone 'Asia/Jerusalem')::date between m.meeting_date and m.meeting_date + 14
    and exists (select 1 from public.sessions s where s.meeting_id = m.id and (app.in_session_group(s.id) or app.heads_session(s.id)))
    and not exists (select 1 from app.feedback_done d where d.meeting_id = m.id and d.profile_id = app.me())
  order by m.meeting_date desc limit 1 $$;
create function public.app_send_feedback(p_meeting uuid, p_named boolean, p_score int, p_useful text, p_improve text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.app_feedback_due() f where f.id = p_meeting) then raise exception 'not_allowed'; end if;
  insert into app.feedback_done(meeting_id, profile_id) values (p_meeting, app.me());
  insert into public.feedback(meeting_id, profile_id, score, useful, improve)
  values (p_meeting, case when p_named then app.me() end, p_score, left(btrim(coalesce(p_useful, '')), 600), left(btrim(coalesce(p_improve, '')), 600));
end $$;

-- ===== שעת התחלה, ושעון לאחור למפגשים הקרובים =====
alter table public.meetings add column start_time time;
grant update (start_time) on public.meetings to authenticated;
create function public.app_upcoming() returns table (id uuid, title text, meeting_date date, start_time time, place text, topic text, agenda text, starts_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select m.id, m.title, m.meeting_date, m.start_time, m.place, m.topic, m.agenda, (m.meeting_date + coalesce(m.start_time, time '00:00')) at time zone 'Asia/Jerusalem'
  from public.meetings m
  where m.status = 'draft' and m.kind = 'regular' and m.meeting_date >= (now() at time zone 'Asia/Jerusalem')::date and app.me() is not null
    and (app.is_staff() or (m.announced and (m.audience = 'regular' or app.is_any_head())))
  order by m.meeting_date, m.start_time limit 4 $$;

revoke execute on function app.approved_session(uuid), app.my_group(uuid), app.leads_group(uuid), app.mail_post(), app.mail_reply() from public, anon;
grant execute on function app.approved_session(uuid), app.my_group(uuid), app.leads_group(uuid) to authenticated;
revoke execute on function public.app_upcoming(), public.app_help_phones(), public.app_feedback_due(), public.app_send_feedback(uuid,boolean,int,text,text), public.app_outbox_take(), public.app_outbox_sent(bigint) from public, anon, authenticated;
grant execute on function public.app_upcoming(), public.app_help_phones(), public.app_feedback_due(), public.app_send_feedback(uuid,boolean,int,text,text) to authenticated;
grant execute on function public.app_outbox_take(), public.app_outbox_sent(bigint) to service_role;
do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') and exists (select 1 from pg_available_extensions where name = 'pg_net') then
    perform cron.schedule('send-mail', '*/10 * * * *', $c$select net.http_post(url := 'https://lvxnrzlgotedehtwpbkt.supabase.co/functions/v1/send-mail', headers := '{"Content-Type":"application/json"}'::jsonb, body := '{}'::jsonb, timeout_milliseconds := 60000) where exists (select 1 from app.outbox where sent_at is null and tries < 4 and next_try <= now() and made_at > now() - interval '4 days')$c$);
  end if;
end $$;
