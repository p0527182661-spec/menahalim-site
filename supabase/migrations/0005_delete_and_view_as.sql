-- מחיקת הצעות לשיפור בידי המפקח ומנהל המערכת (מחיקת נקודות ממרחב הבחירה כבר מותרת להם מ-0001)
grant delete on public.suggestions to authenticated;
create policy del on public.suggestions for delete to authenticated using ((select app.is_staff()));

-- מצב צפייה: מנהל המערכת רואה את האתר כמו מפקח, ראש ח' או מנהל רגיל.
-- האתר שולח כותרת x-view-as. היא נקראת רק ממנהל המערכת, ורק מצמצמת הרשאות.
-- בפעולה שכותבת למסד הערך הוא blocked, ואז אין שום הרשאה. לכן במצב צפייה אי אפשר לשנות דבר.
create function app.view_as() returns text language plpgsql stable security definer set search_path = '' as $$
declare v text := nullif(current_setting('request.headers', true), '')::json ->> 'x-view-as';
begin
  if v is null then return null; end if;
  if not exists (select 1 from public.profiles where auth_user_id = auth.uid() and active and role = 'admin') then return null; end if;
  if current_setting('transaction_read_only') <> 'on' or v !~ '^(inspector|(head|principal):[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12})$' then return 'blocked'; end if;
  return v;
end $$;
revoke execute on function app.view_as() from public, anon;
grant execute on function app.view_as() to authenticated;

create or replace function app.me() returns uuid language sql stable security definer set search_path = '' as
$$ select case when v.x is null then (select id from public.profiles where auth_user_id = auth.uid() and active)
               when v.x = 'blocked' then null else '00000000-0000-0000-0000-000000000000'::uuid end
   from (select app.view_as() as x) v $$;

create or replace function app.my_role() returns text language sql stable security definer set search_path = '' as
$$ select case when v.x is null then (select role from public.profiles where auth_user_id = auth.uid() and active)
               when v.x = 'blocked' then null when v.x = 'inspector' then 'inspector' else 'principal' end
   from (select app.view_as() as x) v $$;

create or replace function app.is_any_head() returns boolean language sql stable security definer set search_path = '' as
$$ select coalesce(app.view_as() like 'head:%', false)
       or exists (select 1 from public.group_members m where m.profile_id = app.me() and m.role = 'head' and m.valid_to is null) $$;

create or replace function app.heads_group(g uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select coalesce(app.view_as() = 'head:' || g::text, false)
       or exists (select 1 from public.group_members m where m.group_id = g and m.profile_id = app.me() and m.role = 'head' and m.valid_to is null) $$;

create or replace function app.leads(s uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.sessions x where x.id = s and (x.leader_id = app.me() or app.view_as() = 'head:' || x.group_id::text)) $$;

create or replace function app.in_session_group(s uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.sessions x where x.id = s and app.view_as() in ('head:' || x.group_id::text, 'principal:' || x.group_id::text))
       or exists (
     select 1 from public.sessions x
     join public.meetings mt on mt.id = x.meeting_id
     join public.group_members m on m.group_id = x.group_id
     where x.id = s and m.profile_id = app.me()
       and (m.valid_to is null or (m.valid_from <= mt.meeting_date and m.valid_to >= mt.meeting_date))) $$;
