#!/bin/sh
# מאגר בדיקות מקומי
P="psql -h /tmp/pg -p 5544 -U postgres -v ON_ERROR_STOP=1 -q"; D=${DB:-e2e}
$P -c "drop database if exists $D with (force)" -c "create database $D encoding utf8 template template0" 2>/dev/null
sed '/^create role/d' "$(dirname $0)/stub.sql" | $P -d $D
$P -d $D -f "$(dirname $0)/../supabase/migrations/0001_tables_permissions_content.sql" -f "$(dirname $0)/../supabase/migrations/0003_groups_import_setup.sql" -f "$(dirname $0)/../supabase/migrations/0004_recording.sql" -f "$(dirname $0)/../supabase/migrations/0005_delete_and_view_as.sql" -f "$(dirname $0)/../supabase/migrations/0006_agenda_notices_backup_costs.sql" -f "$(dirname $0)/../supabase/migrations/0007_community.sql" -f "$(dirname $0)/../supabase/migrations/0008_lively.sql" -f "$(dirname $0)/../supabase/migrations/0009_rsvp_vote_greeting.sql" -f "$(dirname $0)/../supabase/migrations/0010_cards_thanks.sql" -f "$(dirname $0)/../supabase/migrations/0011_game_credit.sql" -f "$(dirname $0)/../supabase/migrations/0012_usage.sql" -f "$(dirname $0)/../supabase/migrations/0013_hetz.sql" -f "$(dirname $0)/../supabase/migrations/0014_delete_workshop_staff_enter.sql"
$P -d $D -c "create function public.test_claims() returns void language sql as \$\$ select set_config('request.jwt.claim.sub', coalesce(current_setting('request.jwt.claims',true)::json->>'sub',''), true) \$\$; grant execute on function public.test_claims() to anon,authenticated,service_role;"
$P -d $D -c "insert into app.setup values (encode(sha256('$1'::bytea),'hex'), now()+interval '1 day')"

# הסיור הראשון נבדק ב-e2e_fest.py בלבד. בשאר הבדיקות הוא מסומן כאילו כבר נצפה
$P -d $D -c "create function public.t_seen() returns trigger language plpgsql security definer as \$\$ begin insert into public.welcomed(profile_id) values (new.id); return new; end \$\$; create trigger t_seen after insert on public.profiles for each row execute function public.t_seen()"

# permissions.py מריצים אחרי: SPLIT=1 DB=t sh tests/db.sh x
# הבדיקות הוותיקות בודקות את המבנה המלא. המבנה עם מסך הפתיחה נבדק ב-e2e_split.py (SPLIT=1)
[ -n "$SPLIT" ] || $P -d $D -c "insert into public.settings(key,value) values ('site','{\"split\":false}') on conflict (key) do update set value=excluded.value"
