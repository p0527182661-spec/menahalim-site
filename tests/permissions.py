import subprocess,uuid
U={n:str(uuid.uuid5(uuid.NAMESPACE_DNS,n)) for n in['admin','insp','h1','m1','h2','m2','old','sub','off']}
fails=0;n=0
def q(sql,u=None,role='authenticated'):
    pre=f"set role {role}; select set_config('request.jwt.claim.sub','{U.get(u,'')}',false);" if u or role!='authenticated' else ''
    r=subprocess.run(['psql','-h','/tmp/pg','-p','5544','-U','postgres','-d','t','-qAt','-v','ON_ERROR_STOP=1'],input=pre+'\\echo @@\n'+sql+(';' if not sql.rstrip().endswith(';') else ''),capture_output=True,text=True)
    return (r.returncode==0, r.stdout.split('@@\n')[-1].strip() if r.returncode==0 else r.stderr.strip())
def ck(name,ok):
    global fails,n; n+=1
    if not ok: fails+=1; print('FAIL',name)
def yes(name,sql,u,exp=None,role='authenticated'):
    ok,o=q(sql,u,role); ck(name+' '+o[:150],ok and (exp is None or o==str(exp)))
def no(name,sql,u,role='authenticated'):
    ok,o=q(sql,u,role); ck(name+' -> '+o[:150],(not ok) or o in('','0'))
W=lambda s:f"with x as ({s} returning 1) select count(*) from x"
for k,v in U.items(): q(f"insert into auth.users values('{v}')")
rl={'admin':'admin','insp':'inspector'}
for i,(k,v) in enumerate(U.items()):
    ok,o=q(f"insert into profiles(id,auth_user_id,first_name,last_name,phone,role,active) values('{v}','{v}','{k}','x','050000000{i}','{rl.get(k,'principal')}',{'false' if k=='off' else 'true'})"); assert ok,o
G1,G2=[str(uuid.uuid4()) for _ in'12']
ok,o=q(f"insert into groups(id,name) values('{G1}','g1'),('{G2}','g2'); insert into group_members(group_id,profile_id,role,valid_from,valid_to) values('{G1}','{U['h1']}','head','2026-01-01',null),('{G1}','{U['m1']}','member','2026-01-01',null),('{G2}','{U['h2']}','head','2026-01-01',null),('{G2}','{U['m2']}','member','2026-01-01',null),('{G1}','{U['old']}','member','2026-01-01','2099-01-01')"); assert ok,o
M=str(uuid.uuid4())
no('head creates meeting',W(f"insert into meetings(title,meeting_date) values('x',current_date)"),'h1')
yes('inspector creates',f"insert into meetings(id,title,meeting_date,recording_enabled) values('{M}','a',current_date,true)",'insp')
S1=q(f"select id from sessions where group_id='{G1}'")[1];S2=q(f"select id from sessions where group_id='{G2}'")[1]
yes('leader auto',f"select leader_id from sessions where id='{S1}'",None,U['h1'])
no('draft hidden from head',"select count(*) from meetings",'h1')
att=lambda s,p:W(f"insert into attendance(session_id,profile_id,present) values('{s}','{p}',true)")
no('attendance before open',att(S1,U['m1']),'h1')
no('illegal draft->closed',f"update meetings set status='closed' where id='{M}'",'admin')
no('head opens meeting',W(f"update meetings set status='open' where id='{M}'"),'h1')
yes('open',W(f"update meetings set status='open' where id='{M}'"),'insp',1)
yes('attendance own',att(S1,U['m1']),'h1',1)
yes('marked_by',f"select marked_by from attendance limit 1",'h1',U['h1'])
no('attendance other group',att(S2,U['m2']),'h1')
no('attendance foreign person',att(S1,U['m2']),'h1')
no('member self attendance',att(S1,U['old']),'m1')
yes('guest',W(f"insert into attendance(session_id,guest_name,present) values('{S1}','אורח',true)"),'h1',1)
yes('admin corrects',W(f"update attendance set present=false where session_id='{S1}' and profile_id is not null"),'admin',1)
no('inspector edits attendance',W(f"update attendance set present=true"),'insp')
yes('inspector views attendance',"select count(*) from attendance",'insp',2)
no('other head attendance',"select count(*) from attendance",'h2')
no('member attendance',"select count(*) from attendance",'m1')
no('phone select',"select phone from profiles",'h1'); no('phone via insp',"select phone from profiles",'insp')
yes('names',"select count(*) from profiles",'m1',9)
no('inactive sees nothing',"select count(id) from profiles",'off'); no('anon',"select count(*) from groups",None,'anon')
yes('admin profiles',"select count(*) from app_admin_profiles()",'admin',9); no('head admin_profiles',"select count(*) from app_admin_profiles()",'h1')
no('self promote',W(f"update profiles set role='admin' where id='{U['h1']}'"),'h1')
no('start by member',f"select 1 from app_start_session('{S1}')",'m1'); no('start by inspector',f"select 1 from app_start_session('{S1}')",'insp'); no('admin without appoint',f"select 1 from app_start_session('{S1}')",'admin')
no('direct status',f"update sessions set status='done' where id='{S1}'",'h1')
yes('start',f"select 1 from app_start_session('{S1}')",'h1')
B=q("select id from bank_items limit 1")[1]
no('pending bank to head',"select count(*) from bank_items",'h1')
yes('approve bank',W("update bank_items set status='active'"),'insp',48); yes('bank head',"select count(*) from bank_items",'h1',48); no('bank member',"select count(*) from bank_items",'m1')
yes('head proposes',W(f"insert into bank_items(domain,body,proposed_by) values('א','ב','{U['h1']}')"),'h1',1)
no('head proposes active',W(f"insert into bank_items(domain,body,proposed_by,status) values('א','ב','{U['h1']}','active')"),'h1')
C=str(uuid.uuid4())
yes('challenge',f"insert into challenges(id,session_id,position,source,bank_item_id,title,presenter_id) values('{C}','{S1}',1,'bank','{B}','כ','{U['m1']}')",'h1')
yes('used count',f"select used_count from bank_items where id='{B}'",'h1',1)
yes('stage+rec',W(f"update sessions set current_challenge_id='{C}',current_stage=2,recording_status='recording',recording_started_at=now() where id='{S1}'"),'h1',1)
no('summary by client',f"update challenges set summary='{{}}' where id='{C}'",'h1')
yes('member sees challenge',"select count(*) from challenges",'m1',1); no('other group challenge',"select count(*) from challenges",'h2')
yes('live',W(f"insert into transcript_segments(session_id,start_ms,end_ms,body,source) values('{S1}',0,5,'a','live')") .replace('returning 1','returning id'),'h1',1)
no('fake backup',W(f"insert into transcript_segments(session_id,start_ms,end_ms,body,source) values('{S1}',0,5,'a','backup')"),'h1')
for u,e in(('m1',1),('old',1),('insp',1),('admin',1)): yes('transcript '+u,"select count(*) from transcript_segments",u,e)
no('transcript other head',"select count(*) from transcript_segments",'h2'); no('transcript other member',"select count(*) from transcript_segments",'m2')
yes('chunk',W(f"insert into audio_chunks(session_id,seq,path,start_ms,end_ms) values('{S1}',1,'{S1}/1.webm',0,9)"),'h1',1)
no('chunk bad path',W(f"insert into audio_chunks(session_id,seq,path,start_ms,end_ms) values('{S1}',2,'{S2}/1.webm',0,9)"),'h1')
yes('storage',W(f"insert into storage.objects(bucket_id,name) values('audio','{S1}/1.webm')"),'h1',1); no('storage other',W(f"insert into storage.objects(bucket_id,name) values('audio','{S1}/2.webm')"),'h2'); no('storage junk',W(f"insert into storage.objects(bucket_id,name) values('audio','zz/2.webm')"),'h1'); no('storage read insp',"select count(*) from storage.objects",'insp')
no('conclusion too early',W(f"insert into conclusions(session_id,position,body) values('{S1}',1,'א')"),'h1')
no('end recording w/o chunks',f"select 1 from app_end_session('{S1}')",'h1')
yes('end',f"select 1 from app_end_session('{S1}',1)",'h1')
no('approve empty',f"select 1 from app_approve_conclusions('{S1}')",'h1')
yes('conclusion',W(f"insert into conclusions(session_id,position,body) values('{S1}',1,'א'),('{S1}',2,'ב')"),'h1',2)
no('direct approve',f"update conclusions set status='approved'",'h1')
for u in('insp','m1','h2'): no('draft hidden '+u,"select count(*) from conclusions",u)
yes('draft admin',"select count(*) from conclusions",'admin',2)
no('audio not due',"select count(*) from app_audio_deletion_due()",None,'service_role')
yes('approve',f"select 1 from app_approve_conclusions('{S1}')",'h1')
no('audio due needs transcribed',"select count(*) from app_audio_deletion_due()",None,'service_role')
q("update audio_chunks set transcribed_at=now()"); yes('audio due',"select reason from app_audio_deletion_due()",None,'approved','service_role')
yes('approved to all',"select count(*) from conclusions",'m2',2); no('edit approved',W("update conclusions set body='z'"),'h1')
yes('reopen',f"select 1 from app_reopen_conclusions('{S1}')",'h1'); no('audio again not due',"select count(*) from app_audio_deletion_due()",None,'service_role'); no('hidden again',"select count(*) from conclusions",'m2')
yes('edit draft',W("update conclusions set body='z' where position=1"),'h1',1)
q(f"update sessions set ended_at=now()-interval '8 days' where id='{S1}'"); yes('7 days',"select reason from app_audio_deletion_due()",None,'seven_days','service_role')
yes('reapprove',f"select 1 from app_approve_conclusions('{S1}')",'h1')
yes('board',f"select count(*) from app_live_board('{M}')",'insp',8); no('board head',f"select count(*) from app_live_board('{M}')",'h1')
yes('presenters',f"select times from app_past_presenters('{S1}')",'h1',1)
no('head theme',W(f"insert into plenary_themes(meeting_id,position,body) values('{M}',1,'א')"),'h1'); yes('theme',W(f"insert into plenary_themes(meeting_id,position,body) values('{M}',1,'א')"),'insp',1); no('draft theme hidden',"select count(*) from plenary_themes",'h1'); q("update plenary_themes set status='approved'"); yes('theme shown',"select count(*) from plenary_themes",'m2',1)
no('head appoints',f"select 1 from app_appoint_leader('{S2}','{U['sub']}')",'h2'); yes('appoint',f"select 1 from app_appoint_leader('{S2}','{U['sub']}')",'admin'); yes('sub runs',f"select 1 from app_start_session('{S2}')",'sub'); no('replaced head runs',att(S2,U['m2']),'h2'); yes('sub attendance',att(S2,U['m2']),'sub',1); yes('head still views',"select count(*) from attendance",'h2',1)
yes('suggest',W(f"insert into suggestions(profile_id,body) values('{U['m1']}','ה')"),'m1',1); no('suggest as other',W(f"insert into suggestions(profile_id,body) values('{U['m1']}','ה')"),'m2'); no('see others suggestion',"select count(*) from suggestions",'m2'); yes('insp handles',W("update suggestions set status='done'"),'insp',1)
yes('export admin',"select (app_export_all() ? 'conclusions')",'admin','t'); no('export insp',"select (app_export_all() ? 'conclusions')",'insp')
no('cron by client',"select app_close_overdue_meetings()",'admin')
yes('not overdue',"select app_close_overdue_meetings()",None,0,'service_role'); q(f"update meetings set meeting_date=current_date-1 where id='{M}'"); yes('next day still open',"select app_close_overdue_meetings()",None,0,'service_role'); q("update meetings set meeting_date=current_date-2"); yes('overdue',"select app_close_overdue_meetings()",None,1,'service_role')
no('after close edit',f"select 1 from app_reopen_conclusions('{S1}')",'h1'); no('after close attendance',W("update attendance set present=true"),'h1')
no('insp reopens',f"update meetings set status='open' where id='{M}'",'insp'); yes('admin reopens',W(f"update meetings set status='open' where id='{M}'"),'admin',1); yes('stays open',"select app_close_overdue_meetings()",None,0,'service_role'); yes('fix after reopen',f"select 1 from app_reopen_conclusions('{S1}')",'h1')
no('settings by head',W("update settings set value='1'"),'h1'); yes('settings read',"select count(*) from settings",'h1',3)
yes('game read',"select count(*) from game_cards",'m1',10); no('game anon',"select count(*) from game_cards",None,'anon')
for r in('m1','h1','insp'): no('game edit '+r,W("update game_cards set front='x'"),r); no('game add '+r,W("insert into games(slug,name) values('z','z')"),r); no('card delete '+r,W("delete from game_cards"),r)
yes('game edit admin',W("update game_cards set front=front where position=1"),'admin',1); no('game inactive user',"select count(*) from game_cards",'off')
# מצב צפייה: הכותרת מצמצמת הרשאות של מנהל המערכת בלבד
def vq(u,v,sql,ro=True):
    r=subprocess.run(['psql','-h','/tmp/pg','-p','5544','-U','postgres','-d','t','-qAt','-v','ON_ERROR_STOP=1'],input=f"""set role authenticated; select set_config('request.jwt.claim.sub','{U[u]}',false); select set_config('request.headers','{{"x-view-as":"{v}"}}',false);\nbegin {'read only' if ro else ''};\n\\echo @@\n{sql};\ncommit;""",capture_output=True,text=True)
    return r.stdout.split('@@\n')[-1].strip() if r.returncode==0 else 'ERR'
eq=lambda name,a,b:ck(f'{name}: {a} / {b}',a==b)
plain=lambda u,sql:q(sql,u)[1]
for t in('meetings','sessions','attendance','challenges','notes','conclusions','transcript_segments','audio_chunks','bank_items','plenary_themes'):
    c=f"select count(*) from {t}"
    eq('view inspector = inspector, '+t,vq('admin','inspector',c),plain('insp',c)); eq('view head = head, '+t,vq('admin','head:'+G2,c),plain('h2',c)); eq('view principal = member, '+t,vq('admin','principal:'+G2,c),plain('m2',c))
eq('view as principal: not admin',vq('admin','principal:'+G2,'select app_export_all()'),'ERR'); eq('view inspector: no contacts',vq('admin','inspector','select count(*) from app_admin_profiles()'),'ERR')
for u in('m1','h1','insp'):
    for v in('inspector','head:'+G2,'admin'): eq(f'header ignored for {u} {v}',vq(u,v,"select count(*) from challenges"),plain(u,"select count(*) from challenges"))
eq('writes blocked in view',vq('admin','inspector',W("update bank_items set status='hidden'"),False),'0'); eq('writes blocked in head view',vq('admin','head:'+G1,W("delete from bank_items"),False),'0'); eq('bad header blocked',vq('admin','admin',"select count(*) from meetings"),'0'); ck('anon header',vq('off','inspector',"select count(*) from meetings")=='0')
q(f"insert into suggestions(profile_id,body) values('{U['m1']}','למחיקה')"); no('member deletes suggestion',W("delete from suggestions"),'m1'); no('head deletes suggestion',W("delete from suggestions"),'h1'); yes('inspector deletes suggestion',W("delete from suggestions where body='למחיקה'"),'insp',1)
no('head deletes bank',W("delete from bank_items"),'h1'); yes('inspector deletes unused point',W("delete from bank_items where id=(select id from bank_items where used_count=0 limit 1)"),'insp',1)
# סדר יום, הודעות, גיבוי ועלויות
M9=str(uuid.uuid4()); q(f"insert into meetings(id,title,meeting_date) values('{M9}','עתידי',current_date+20)"); nx="select count(*) from app_next_meeting()"
yes('next staff',nx,'insp',1); no('unannounced hidden from member',nx,'m1'); yes('announce',W(f"update meetings set announced=true, agenda='09:30 פתיחה' where id='{M9}'"),'insp',1); yes('next member',nx,'m1',1); no('next inactive',nx,'off'); no('next anon',nx,None,'anon'); no('member edits agenda',W(f"update meetings set agenda='x' where id='{M9}'"),'m1')
q(f"update meetings set audience='heads' where id='{M9}'"); M8=str(uuid.uuid4()); q(f"insert into meetings(id,title,meeting_date,audience,announced) values('{M8}','ראשי',current_date+2,'heads',true)"); no('heads meeting hidden from member',"select count(*) from app_next_meeting() where title='ראשי'",'m1'); yes('heads meeting for head',"select count(*) from app_next_meeting() where title='ראשי'",'h1',1)
MO=q("select id from meetings where status='open' limit 1")[1]
if not MO: q(f"update meetings set status='open' where id=(select id from meetings where status<>'open' and audience='regular' limit 1)"); MO=q("select id from meetings where status='open' limit 1")[1]
sn=f"select app_set_notice('{MO}','חוזרים',5) is null"; nt=f"select count(*) from app_notice('{MO}')"
for r in('m1','h1','off'): no('notice by '+r,sn,r)
yes('notice by inspector',f"select 1 from app_set_notice('{MO}','חוזרים',5)",'insp'); yes('notice seen',nt,'m1',1); yes('seconds',f"select seconds_left between 290 and 300 from app_notice('{MO}')",'h1','t'); no('notice inactive',nt,'off'); yes('notice removed',f"select 1 from app_set_notice('{MO}','')",'admin'); no('no notice',nt,'m1')
no('nightly by admin client',"select app.nightly_backup()",'admin'); no('dump by client',"select app.dump_all()",'insp'); [q("select app.nightly_backup()") for _ in range(16)]; ck('14 backups kept',q("select count(*) from app.backups")[1]=='14'); yes('backups list',"select count(*) from app_backups()",'admin',14); no('backups insp',"select count(*) from app_backups()",'insp'); yes('backup has data',"select (app_backup_get((select max(id) from app_backups())) ? 'conclusions')",'admin','t'); no('backup get insp',"select app_backup_get(16)",'insp'); no('backup table',"select count(*) from app.backups",'admin')
q("insert into ai_usage(input_tokens,output_tokens) values(1000000,100000)"); yes('costs',"select spent from app_costs() where kind='ai'",'admin','3.00'); no('costs insp',"select count(*) from app_costs()",'insp'); no('budgets insp',"select count(*) from budgets",'insp'); no('usage insert',W("insert into ai_usage(input_tokens,output_tokens) values(1,1)"),'admin'); no('budget by insp',W("update budgets set amount=1"),'insp'); yes('budget admin',W("update budgets set amount=9 where kind='ai'"),'admin',1)
# קהילה: מעקב, אתגרים מראש, עזרה, מייל ומשוב
C1=str(uuid.uuid4()); ok,o=q(f"set session_replication_role=replica; insert into conclusions(id,session_id,position,body,status) values('{C1}','{S1}',9,'מסקנה','approved')"); assert ok,o
cm=lambda p:W(f"insert into commitments(conclusion_id,profile_id) values('{C1}','{U[p]}')"); vc=f"select count(*) from commitments where conclusion_id='{C1}'"
yes('member commits',cm('m1'),'m1',1); no('commit for other',cm('h1'),'m1'); no('other group commits',cm('m2'),'m2'); yes('head adds himself',cm('h1'),'h1',1); no('head adds outsider',cm('m2'),'h1'); no('staff commits',cm('insp'),'insp')
for r in('m1','h1','insp','admin'): yes('commit seen '+r,vc,r,2)
no('commit hidden from other group',vc,'m2'); no('commit hidden other head',vc,'h2'); yes('member result',W(f"update commitments set result='worked' where profile_id='{U['m1']}'"),'m1',1); no('member edits other',W(f"update commitments set result='not' where profile_id='{U['h1']}'"),'m1'); yes('head marks member',W(f"update commitments set result='partly' where profile_id='{U['m1']}'"),'h1',1); no('inspector edits',W("update commitments set result='not'"),'insp'); no('move commit',W(f"update commitments set profile_id='{U['h1']}'"),'m1')
pr=lambda p,g:W(f"insert into proposals(profile_id,group_id,title) values('{U[p]}','{g}','אתגר')"); vp="select count(*) from proposals"
yes('proposal',pr('m1',G1),'m1',1); no('proposal other group',pr('m1',G2),'m1'); no('proposal as other',pr('h1',G1),'m1'); yes('head sees',vp,'h1',1); yes('insp sees',vp,'insp',1); no('other head no',vp,'h2'); no('peer no',vp,'m2'); yes('head marks used',W("update proposals set used_at=now()"),'h1',1); no('member marks used',W("update proposals set used_at=null"),'m1'); no('delete used',W("delete from proposals"),'m1')
hp=lambda p,k='need',ph='true':W(f"insert into help_posts(kind,profile_id,domain,body,show_phone) values('{k}','{U[p]}','הורים','צריך עצה',{ph})")
yes('mail pref',W(f"insert into mail_prefs(profile_id,email) values('{U['m2']}','a@example.com')"),'m2',1); no('mail pref for other',W(f"insert into mail_prefs(profile_id,email) values('{U['h1']}','b@example.com')"),'m2'); no('bad email',W(f"insert into mail_prefs(profile_id,email) values('{U['h2']}','x@y.com, z@y.com')"),'h2'); no('mail prefs private',"select count(*) from mail_prefs",'admin')
q(f"insert into auth.users values('{U['m1']}') on conflict do nothing")
yes('own pref for poster',W(f"insert into mail_prefs(profile_id,email) values('{U['m1']}','c@example.com')"),'m1',1); yes('help post',hp('m1'),'m1',1); no('help as other',hp('h1'),'m1'); no('help inactive',hp('off'),'off'); yes('all see help',"select count(*) from help_posts",'m2',1); no('inactive no help',"select count(*) from help_posts",'off'); no('anon no help',"select count(*) from help_posts",None,'anon'); yes('phone shown',"select count(*) from app_help_phones()",'m2',1); no('phone inactive',"select count(*) from app_help_phones()",'off')
ck('mail to subscriber only',q("select string_agg(email,',') from app.outbox")[1]=='a@example.com'); HP=q("select id from help_posts limit 1")[1]; yes('reply',W(f"insert into help_replies(post_id,profile_id,body) values('{HP}','{U['m2']}','אשמח לעזור')"),'m2',1); ck('mail to owner',q("select count(*) from app.outbox where email='c@example.com'")[1]=='1')
no('others close post',W("update help_posts set status='closed'"),'m2'); no('staff reveals phone',W("update help_posts set show_phone=true"),'insp'); yes('owner hides phone',W("update help_posts set show_phone=false"),'m1',1); no('phone hidden',"select count(*) from app_help_phones()",'m2'); no('other deletes reply',W("delete from help_replies"),'h1'); yes('staff deletes reply',W("delete from help_replies"),'insp',1); no('outbox client',"select count(*) from app_outbox_take()",'admin'); yes('outbox server',"select count(*) from app_outbox_take()",None,2,'service_role'); yes('not twice',"select count(*) from app_outbox_take()",None,0,'service_role')
M7=q(f"select meeting_id from sessions where id='{S1}'")[1]; q(f"set session_replication_role=replica; update meetings set kind='regular', status='open', meeting_date=current_date where id='{M7}'"); fd="select count(*) from app_feedback_due()"; sf=lambda nm:f"select 1 from app_send_feedback('{M7}',{nm},4,'טוב','כלום')"
yes('feedback due',fd,'m1',1); no('feedback staff',fd,'insp'); yes('anonymous',sf('false'),'m1'); no('twice',sf('true'),'m1'); no('due gone',fd,'m1'); yes('named',sf('true'),'m2'); yes('one name kept',"select count(profile_id)||'/'||count(*) from feedback",'insp','1/2'); no('feedback private',"select count(*) from feedback",'h1'); no('who sent hidden',"select count(*) from app.feedback_done",'admin'); no('direct feedback',W(f"insert into feedback(meeting_id,score) values('{M7}',5)"),'m1')
q("update meetings set start_time='10:00'"); yes('upcoming heads',"select count(*) from app_upcoming() where start_time is not null",'h1'); no('upcoming heads meeting hidden',"select count(*) from app_upcoming() where title='ראשי'",'m1'); no('upcoming inactive',"select count(*) from app_upcoming()",'off')
for t in('commitments','proposals','help_posts','feedback'):
    c=f"select count(*) from {t}"; eq('view inspector, '+t,vq('admin','inspector',c),plain('insp',c)); eq('view head '+t,vq('admin','head:'+G2,c),plain('h2',c))
eq('view no writes',vq('admin','principal:'+G1,hp('admin'),False),'ERR')
# אתר חי: הצלחות, שאלת השבוע, חדשות ומונים
wn=lambda p:W(f"insert into wins(profile_id,body) values('{U[p]}','הצליח')")
yes('win',wn('m1'),'m1',1); no('win as other',wn('h1'),'m1'); no('win inactive',wn('off'),'off'); yes('win seen',"select count(*) from wins",'m2',1); no('win anon',"select count(*) from wins",None,'anon'); WN=q("select id from wins limit 1")[1]
chr_=lambda p,w:W(f"insert into win_cheers values('{WN}','{U[w]}')"); yes('cheer',chr_('m2','m2'),'m2',1); no('cheer twice',chr_('m2','m2'),'m2'); no('cheer self',chr_('m1','m1'),'m1'); no('cheer as other',chr_('m2','h1'),'m2'); no('remove other cheer',W("delete from win_cheers"),'h1'); no('delete other win',W("delete from wins"),'m2')
qn=lambda d:W(f"insert into questions(body,starts_on) values('שאלה {d}',current_date+{d})"); yes('question by inspector',qn(0),'insp',1); yes('future question',qn(7),'admin',1); no('question by head',qn(0),'h1'); yes('future hidden',"select count(*) from questions",'m1',1); yes('staff sees future',"select count(*) from questions",'insp',2); Q0=q("select id from questions where body='שאלה 0'")[1]; Q7=q("select id from questions where body='שאלה 7'")[1]
an=lambda p,x:W(f"insert into answers(question_id,profile_id,body) values('{x}','{U[p]}','תשובה')"); yes('answer',an('m1',Q0),'m1',1); no('answer twice',an('m1',Q0),'m1'); no('answer future',an('m1',Q7),'m1'); no('answer as other',an('m1',Q0),'m2'); no('edit other answer',W("update answers set body='x'"),'m2'); yes('edit own',W("update answers set body='x'"),'m1',1); yes('staff removes answer',W("delete from answers"),'insp',1)
yes('news',"select count(*)>0 from app_news()",'m1','t'); no('news no names',"select count(*) from app_news() where body like '%m1%'",'m1'); no('news inactive',"select count(*) from app_news()",'off'); no('news hides heads meeting',"select count(*) from app_news() where body like '%ראשי%'",'m1'); yes('counters',"select wins from app_counters()",'m1',1); no('counters inactive',"select count(*) from app_counters()",'off'); yes('staff removes win',W("delete from wins"),'insp',1)
eq('view no win',vq('admin','head:'+G1,wn('admin'),False),'ERR')
# אישור הגעה, הצבעה, ברכה וסיור
MU=q("select id from meetings where title='עתידי'")[1]; MH=q("select id from meetings where title='ראשי'")[1]; q(f"update meetings set announced=true,audience='regular' where id='{MU}'"); rv=lambda m,x='yes':f"select 1 from app_rsvp('{m}','{x}')"
yes('rsvp',rv(MU),'m1',1); yes('rsvp change',rv(MU,'no'),'m1',1); yes('one rsvp',"select count(*) from rsvps",'m1',1); no('rsvp hidden from others',"select count(*) from rsvps",'m2'); yes('inspector sees rsvps',"select count(*) from rsvps",'insp',1); yes('rsvp m2',rv(MU),'m2',1); yes('count to all',f"select yes from app_rsvp_counts() where meeting_id='{MU}'",'h1',1)
no('rsvp heads meeting by member',rv(MH),'m1'); yes('rsvp heads by head',rv(MH),'h1',1); no('count of heads meeting hidden',f"select count(*) from app_rsvp_counts() where meeting_id='{MH}'",'m1'); no('bad answer',rv(MU,'x'),'m1'); no('rsvp inactive',rv(MU),'off'); no('rsvp direct insert',W(f"insert into rsvps(meeting_id,profile_id,answer) values('{MU}','{U['m2']}','no')"),'m2'); no('rsvp anon',rv(MU),None,'anon'); q(f"update meetings set announced=false where id='{MU}'"); no('rsvp unannounced',rv(MU),'m1')
ps=lambda m,o:f"select 1 from app_poll_set('{m}',{o})"; q(f"set session_replication_role=replica; update sessions set status='done' where id='{S1}'; update conclusions set status='approved' where session_id='{S1}'; insert into conclusions(session_id,position,body,status) values('{S1}',91,'א','approved'),('{S1}',92,'ב','approved'),('{S1}',93,'טיוטה','draft')")
CA=q(f"select id from conclusions where session_id='{S1}' and position=91")[1]; CB=q(f"select id from conclusions where session_id='{S1}' and position=92")[1]; CD=q(f"select id from conclusions where session_id='{S1}' and position=93")[1]; vt=lambda c:f"select 1 from app_vote('{c}')"
no('vote before open',vt(CA),'m1'); no('poll by head',ps(M7,'true'),'h1'); no('poll without conclusions',ps(MU,'true'),'insp'); yes('poll by inspector',ps(M7,'true'),'insp',1); yes('options',f"select count(*)>=2 from app_poll()",'m1','t'); no('no draft option',f"select count(*) from app_poll() where conclusion_id='{CD}'",'m1'); yes('vote',vt(CA),'m1',1); yes('revote',vt(CB),'m1',1); yes('vote 2',vt(CB),'m2',1); no('vote draft',vt(CD),'m1'); no('vote inactive',vt(CA),'off'); no('vote anon',vt(CA),None,'anon'); yes('mine',"select count(*) from app_poll() where mine",'m1',1)
rs=f"select n from app_poll_results('{M7}') limit 1"; yes('results staff',rs,'insp',2); no('results member',f"select count(*) from app_poll_results('{M7}')",'m1'); no('results head',f"select count(*) from app_poll_results('{M7}')",'h1'); no('votes table closed',"select count(*) from votes",'insp'); no('polls table closed',"select count(*) from polls",'admin'); yes('close poll',ps(M7,'false'),'admin',1); no('vote after close',vt(CA),'m1'); no('no options after close',"select count(*) from app_poll()",'m1'); yes('results kept',rs,'insp',2)
q(f"set session_replication_role=replica; update meetings set audience='heads' where id='{M7}'; update polls set is_open=true"); no('heads poll hidden from member',"select count(*) from app_poll()",'m1'); no('heads poll vote by member',vt(CA),'m1'); yes('heads poll for head',"select count(*)>0 from app_poll()",'h1','t'); q("update polls set is_open=false")
gr=lambda b:f"select 1 from app_set_greeting('{b}','חתימה')"; no('greeting by head',gr('x'),'h1'); no('greeting anon',gr('x'),None,'anon'); yes('greeting by inspector',gr('שלום'),'insp',1); yes('greeting seen',"select value->>'body' from settings where key='greeting'",'m1','שלום'); no('inspector cannot edit other settings',W("update settings set value='{}' where key='credit'"),'insp'); no('greeting too long',gr('x'*701),'insp'); yes('greeting removed',gr(' '),'insp',1); no('greeting gone',"select count(*) from settings where key='greeting'",'m1')
q("delete from welcomed"); we=lambda p,u:W(f"insert into welcomed(profile_id) values('{U[u]}')"); yes('welcomed',we('m1','m1'),'m1',1); no('welcomed as other',we('m1','m2'),'m1'); no('welcomed private',"select count(*) from welcomed",'insp')
eq('view cannot greet',vq('admin','inspector',gr('x'),False),'ERR'); eq('view cannot poll',vq('admin','inspector',ps(M7,'true'),False),'ERR')
# כרטיסים ותודות
cd=lambda p,u,ph='true':W(f"insert into cards(profile_id,about,strong,domains,show_phone) values('{U[u]}','א','ב',array['הורים'],{ph})"); yes('card',cd('m1','m1'),'m1',1); no('card as other',cd('m1','m2'),'m1'); no('card inactive',cd('off','off'),'off'); yes('card seen',"select count(*) from cards",'m2',1); no('card anon',"select count(*) from cards",None,'anon'); no('edit other card',W("update cards set about='x'"),'m2'); yes('card phone',"select count(*) from app_card_phones()",'m2',1); no('phone inactive',"select count(*) from app_card_phones()",'off'); yes('hide phone',W("update cards set show_phone=false"),'m1',1); no('phone hidden now',"select count(*) from app_card_phones()",'m2'); no('member deletes other card',W("delete from cards"),'m2'); yes('staff deletes card',W("delete from cards"),'insp',1)
tk=lambda p,f,t:W(f"insert into thanks(from_id,to_id,body) values('{U[f]}','{U[t]}','תודה')"); yes('thank',tk('m1','m1','m2'),'m1',1); no('thank as other',tk('m1','h1','m2'),'m1'); no('thank self',tk('m1','m1','m1'),'m1'); no('thank inactive',tk('m1','m1','off'),'m1'); ct="select count(*) from thanks"; yes('sender sees',ct,'m1',1); yes('recipient sees',ct,'m2',1); no('others do not',ct,'h1'); no('inspector does not',ct,'insp'); no('admin does not',ct,'admin'); no('sender marks seen',W("update thanks set seen_at=now()"),'m1'); yes('recipient marks seen',W("update thanks set seen_at=now()"),'m2',1); no('body fixed',W("update thanks set body='x'"),'m2'); no('other deletes thanks',W("delete from thanks"),'insp'); yes('recipient deletes',W("delete from thanks"),'m2',1)
# נתוני שימוש
import uuid as _u; UA,UB=str(_u.uuid4()),str(_u.uuid4()); st=lambda i:f"select 1 from app_usage_start('{i}','{{\"via\":\"login\",\"device\":\"מחשב\"}}')"; tr=lambda i,k='page':f"select 1 from app_usage_track('{i}','[{{\"kind\":\"{k}\",\"route\":\"help\",\"label\":\"א\",\"ago\":1}},{{\"kind\":\"time\",\"route\":\"help\",\"seconds\":9}}]',30)"; us="select jsonb_array_length(app_usage(now()-interval '1 day')->'events')"
yes('usage start',st(UA),'m1',1); yes('usage track',tr(UA),'m1',1); yes('usage saved',us,'admin',1); yes('time added',"select app_usage(now()-interval '1 day')->'events'->0->>'seconds'",'admin',9); yes('other tracks into my session: ignored',tr(UA),'m2',1); yes('still one',us,'admin',1); yes('bad kind ignored',tr(UA,'hack'),'m1',1); yes('still one b',us,'admin',1); yes('inactive ignored',st(UB),'off',1); yes('one session',"select jsonb_array_length(app_usage(now()-interval '1 day')->'sessions')",'admin',1)
no('inspector no usage',us,'insp'); no('head no usage',us,'h1'); no('member no usage',us,'m1'); no('anon no usage',us,None,'anon'); no('anon start',st(UB),None,'anon'); no('direct table',"select count(*) from app.usage_events",'admin'); eq('view-as cannot read usage',vq('admin','inspector',us,True),'ERR'); eq('usage not in backup',q("select count(*) from jsonb_object_keys(app.dump_all()) k where k like 'usage%'")[1],'0')
# מחיקת סדנה וכניסת צוות לחדר
M9=str(uuid.uuid4()); q(f"insert into meetings(id,title,meeting_date,recording_enabled) values('{M9}','למחיקה',current_date,true)"); S9=q(f"select id from sessions where meeting_id='{M9}' limit 1")[1]; en=f"select 1 from (select app_enter_session('{S9}')) x"; dl=f"select app_delete_meeting('{M9}')"
no('enter before open',en,'insp'); q(f"update meetings set status='open' where id='{M9}'"); no('head cannot enter',en,'h1'); no('member cannot enter',en,'m1'); no('anon cannot enter',en,None,'anon'); yes('inspector enters',en,'insp',1); yes('inspector is leader',f"select leader_id from sessions where id='{S9}'",'admin',U['insp']); yes('inspector starts',f"select 1 from (select app_start_session('{S9}')) x",'insp',1)
q("insert into settings(key,value) values('site','{\"insp\":false}')"); no('inspector blocked by setting',en,'insp'); yes('admin still enters',en,'admin',1); q("delete from settings where key='site'"); eq('view-as cannot enter',vq('admin','inspector',en,False),'ERR')
no('delete open',dl,'admin'); q(f"insert into attendance(session_id,guest_name,present) values('{S9}','אורח',true); update sessions set recording_status='stopped' where id='{S9}'; update meetings set status='closed' where id='{M9}'"); no('inspector delete',dl,'insp'); no('head delete',dl,'h1'); no('anon delete',dl,None,'anon'); eq('view-as cannot delete',vq('admin','inspector',dl,False),'ERR'); yes('admin deletes',dl,'admin','t'); eq('all gone',q(f"select (select count(*) from meetings where id='{M9}')+(select count(*) from sessions where id='{S9}')+(select count(*) from attendance where session_id='{S9}')")[1],'0'); eq('audio queued',q(f"select reason from app_audio_deletion_due() where session_id='{S9}'")[1],'workshop_deleted'); no('orphans private',"select count(*) from app.audio_orphans",'admin')
print(n,'tests',fails,'failed')
