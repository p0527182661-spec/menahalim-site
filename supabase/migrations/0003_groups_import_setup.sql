-- מזהה שנוצר בדפדפן, כדי שעבודה בלי אינטרנט לא תיצור כפילויות
grant insert (id) on public.conclusions to authenticated;

create function public.app_whoami() returns uuid language sql stable security definer set search_path = '' as $$ select app.me() $$;
revoke execute on function public.app_whoami() from public, anon;
grant execute on function public.app_whoami() to authenticated;

-- שיוך לקבוצה, עם שמירת ההיסטוריה. ראש קבוצה רגילה מצטרף לבד לקבוצת ראשי הח'
create function app.set_membership(p_profile uuid, p_group uuid, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
declare cur record; k text; hg uuid;
begin
  if p_group is not null then
    select kind into k from public.groups where id = p_group;
    if k is distinct from 'regular' then raise exception 'regular_group_only'; end if;
  end if;
  if p_role = 'head' and p_group is not null then
    update public.group_members set role = 'member'
    where group_id = p_group and role = 'head' and valid_to is null and profile_id <> p_profile;
  end if;
  select * into cur from public.group_members where profile_id = p_profile and kind = 'regular' and valid_to is null;
  if cur.id is not null and cur.group_id is not distinct from p_group then
    update public.group_members set role = p_role where id = cur.id;
  else
    if cur.id is not null then
      if cur.valid_from = current_date then delete from public.group_members where id = cur.id;
      else update public.group_members set valid_to = current_date - 1 where id = cur.id; end if;
    end if;
    if p_group is not null then
      insert into public.group_members(group_id, kind, profile_id, role) values (p_group, 'regular', p_profile, p_role);
    end if;
  end if;
  -- קבוצת ראשי הח': בדיוק ראשי הקבוצות הרגילות
  select id into hg from public.groups where kind = 'heads' and active order by position limit 1;
  if hg is not null then
    delete from public.group_members h where h.group_id = hg and h.valid_from = current_date
      and not exists (select 1 from public.group_members m where m.profile_id = h.profile_id and m.kind = 'regular' and m.role = 'head' and m.valid_to is null);
    update public.group_members h set valid_to = current_date - 1 where h.group_id = hg and h.valid_to is null
      and not exists (select 1 from public.group_members m where m.profile_id = h.profile_id and m.kind = 'regular' and m.role = 'head' and m.valid_to is null);
    insert into public.group_members(group_id, kind, profile_id, role)
    select hg, 'heads', m.profile_id, 'member' from public.group_members m
    where m.kind = 'regular' and m.role = 'head' and m.valid_to is null
      and not exists (select 1 from public.group_members h where h.group_id = hg and h.profile_id = m.profile_id and h.valid_to is null);
  end if;
end $$;

create function public.app_set_membership(p_profile uuid, p_group uuid, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not app.is_admin() then raise exception 'not_allowed'; end if;
  perform app.set_membership(p_profile, p_group, p_role);
end $$;

-- ייבוא מנהלים: הכול או כלום. לפי הטלפון: קיים מתעדכן, חדש נוסף
create function public.app_import_principals(p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r jsonb; pid uuid; gid uuid; added int := 0; updated int := 0;
begin
  if not app.is_admin() then raise exception 'not_allowed'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    select id into pid from public.profiles where phone = r->>'phone';
    if pid is null then
      insert into public.profiles(title, first_name, last_name, institution, city, phone, email)
      values (coalesce(r->>'title',''), r->>'first_name', r->>'last_name', coalesce(r->>'institution',''), coalesce(r->>'city',''), r->>'phone', nullif(r->>'email',''))
      returning id into pid;
      added := added + 1;
    else
      update public.profiles set title = coalesce(r->>'title',''), first_name = r->>'first_name', last_name = r->>'last_name',
        institution = coalesce(r->>'institution',''), city = coalesce(r->>'city',''), email = coalesce(nullif(r->>'email',''), email) where id = pid;
      updated := updated + 1;
    end if;
    if coalesce(r->>'group','') <> '' then
      select id into gid from public.groups where name = r->>'group' and kind = 'regular';
      if gid is null then
        insert into public.groups(name, position) values (r->>'group', (select coalesce(max(position),0)+1 from public.groups)) returning id into gid;
      end if;
      perform app.set_membership(pid, gid, case when (r->>'head')::boolean then 'head' else 'member' end);
    end if;
  end loop;
  return jsonb_build_object('added', added, 'updated', updated);
end $$;

-- התקנה ראשונה: קישור חד-פעמי שמגדיר את מנהל המערכת. נשמר רק גיבוב, והוא פג
create table app.setup (token_hash text primary key, expires_at timestamptz not null);
create function public.app_use_setup_token(p_hash text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.profiles where role = 'admin') then return false; end if;
  delete from app.setup where token_hash = p_hash and expires_at > now();
  return found;
end $$;

revoke execute on function app.set_membership(uuid,uuid,text), public.app_set_membership(uuid,uuid,text), public.app_import_principals(jsonb), public.app_use_setup_token(text)
  from public, anon, authenticated;
grant execute on function public.app_set_membership(uuid,uuid,text), public.app_import_principals(jsonb) to authenticated;
grant execute on function public.app_use_setup_token(text) to service_role;
insert into public.groups(name, kind, position) values ('קבוצה 1','regular',1),('קבוצה 2','regular',2),('קבוצה 3','regular',3),('קבוצה 4','regular',4),('קבוצה 5','regular',5),('קבוצה 6','regular',6),('ראשי הח''','heads',7);
