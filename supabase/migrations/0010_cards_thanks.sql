-- ===== הכירו את המנהלים: כרטיס שכל אחד ממלא על עצמו =====
create table public.cards (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  about text not null default '' check (length(about) <= 300),
  strong text not null default '' check (length(strong) <= 200),
  domains text[] not null default '{}' check (cardinality(domains) <= 10 and length(array_to_string(domains, ',')) <= 400),
  show_phone boolean not null default false,
  updated_at timestamptz not null default now()
);
-- ===== תודה אישית. רק השולח והמקבל רואים =====
create table public.thanks (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null references public.profiles(id) on delete cascade,
  to_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (length(btrim(body)) between 1 and 400),
  created_at timestamptz not null default now(),
  seen_at timestamptz,
  check (from_id <> to_id)
);
create index on public.thanks(to_id, created_at);
create index on public.thanks(from_id, created_at);
alter table public.cards enable row level security;
alter table public.thanks enable row level security;
revoke all on public.cards, public.thanks from anon, authenticated;
grant select, delete on public.cards, public.thanks to authenticated;
grant insert (profile_id, about, strong, domains, show_phone, updated_at), update (profile_id, about, strong, domains, show_phone, updated_at) on public.cards to authenticated;
grant insert (from_id, to_id, body), update (seen_at) on public.thanks to authenticated;
create policy read on public.cards for select to authenticated using ((select app.me()) is not null);
create policy ins on public.cards for insert to authenticated with check (profile_id = (select app.me()));
create policy upd on public.cards for update to authenticated using (profile_id = (select app.me())) with check (profile_id = (select app.me()));
create policy del on public.cards for delete to authenticated using (profile_id = (select app.me()) or (select app.is_staff()));
create policy read on public.thanks for select to authenticated using (from_id = (select app.me()) or to_id = (select app.me()));
create policy ins on public.thanks for insert to authenticated with check (from_id = (select app.me()) and exists (select 1 from public.profiles p where p.id = to_id and p.active));
create policy upd on public.thanks for update to authenticated using (to_id = (select app.me())) with check (to_id = (select app.me()));
create policy del on public.thanks for delete to authenticated using (from_id = (select app.me()) or to_id = (select app.me()));
-- הטלפון יוצא רק ממי שבחר להציג אותו בכרטיס שלו
create function public.app_card_phones() returns table (profile_id uuid, phone text) language sql stable security definer set search_path = '' as $$
  select p.id, p.phone from public.cards c join public.profiles p on p.id = c.profile_id where c.show_phone and p.active and p.phone is not null and app.me() is not null $$;
revoke execute on function public.app_card_phones() from public, anon;
grant execute on function public.app_card_phones() to authenticated;
