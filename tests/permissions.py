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
print(n,'tests',fails,'failed')
