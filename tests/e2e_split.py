"""מסך הפתיחה, חדר הסדנאות הנקי ובית המנהלים. דיון מוקלט מתחילתו ועד סופו בלי שלבים."""
import re,subprocess,time,os,json,urllib.request
from playwright.sync_api import sync_playwright
os.chdir(os.path.dirname(os.path.abspath(__file__))); TOK='t'*30; subprocess.run(["sh","db.sh",TOK],check=True,env={**os.environ,"SPLIT":"1"})
srv=subprocess.Popen(['node','server.js']); time.sleep(3)
B='http://localhost:8080/'; errs=[]; n=0; SH='/tmp/shots'; os.makedirs(SH,exist_ok=True)
def ok(name,c,info=''):
    global n; n+=1; print(('  ok ' if c else 'FAIL ')+name,'' if c else info)
    if not c: errs.append(name)
def sql(s):
    r=subprocess.run(['psql','-h','/tmp/pg','-p','5544','-U','postgres','-d','e2e','-qAt','-c',s],capture_output=True,text=True); assert not r.returncode,r.stderr; return r.stdout.strip()
def mock(**k):
    r=urllib.request.Request(B+'_mock',data=json.dumps(k).encode() if k else None,method='POST' if k else 'GET'); return json.load(urllib.request.urlopen(r))
def until(f,t=30):
    e=time.time()+t
    while time.time()<e:
        if f(): return True
        pg.wait_for_timeout(300)
    return False
W={'mode':'ok','n':0,'conns':[],'protos':[]}
def stt(ws):
    W['n']+=1; W['conns'].append(ws)
    if W['mode']=='down': ws.on_message(lambda m: ws.send(json.dumps({'error_code':503,'error_type':'unavailable'})) if isinstance(m,str) and m else None); return
    st={'b':0,'i':0,'cfg':None}
    def msg(m):
        if st['cfg'] is None: st['cfg']=json.loads(m); W['cfg']=st['cfg']; st['t']=time.time(); return
        if m in('',b''): ws.send(json.dumps({'tokens':[],'final_audio_proc_ms':int((time.time()-st['t'])*1000),'finished':True})); ws.close(); return
        if isinstance(m,str): return
        st['b']+=len(m); ms=int((time.time()-st['t'])*1000)
        if ms>=(st['i']+1)*1000:
            i=st['i']; st['i']=ms//1000; ws.send(json.dumps({'tokens':[{'text':f' חי{W["n"]}-{i}','start_ms':i*1000,'end_ms':i*1000+500,'is_final':True,'speaker':str(1+i//4%2)},{'text':' זמני','start_ms':ms,'end_ms':ms,'is_final':False}]+([{'text':'<end>','is_final':True}] if i%4==3 else []),'final_audio_proc_ms':ms-100}))
    ws.on_message(msg)
try:
  with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    def new(vp=(1280,860),chunk=12000):
        c=br.new_context(viewport={'width':vp[0],'height':vp[1]},locale='he-IL'); c.add_init_script(f'window.MM_CHUNK={chunk};window.MM_CHECK=3;'); c.route_web_socket(re.compile('soniox'),stt); g=c.new_page(); g.set_default_timeout(12000)
        g.on('pageerror',lambda e:errs.append('JS '+str(e))); g.on('console',lambda m:(m.type=='error' and not re.search('ERR_INTERNET|Failed to load resource|op |fetch|code: FN|stt|WebSocket',m.text)) and errs.append('CONSOLE '+m.text[:300])); return c,g
    def login(ph,cd,**k):
        c,g=new(**k); g.goto(B); g.fill('[name=phone]',ph); g.fill('[name=code]',cd); g.click('button'); g.wait_for_selector('.top'); return c,g
    ca,a=new(); pg=a; a.goto(B+'#setup='+TOK); a.fill('[name=first_name]','מנהל'); a.fill('[name=last_name]','ניסיון'); a.fill('[name=phone]','0500000001'); a.click('button'); a.wait_for_selector('td.code'); code=a.inner_text('td.code'); a.click('[data-x]'); a.fill('[name=phone]','0500000001'); a.fill('[name=code]',code); a.click('button'); a.wait_for_selector('.top')
    rows=['תואר,שם פרטי,שם משפחה,מוסד,יישוב,טלפון,מייל,קבוצה,מנהל חץ']+[f'הרב,מנהל{i},משפחה{i},מוסד {i},עיר,50111{i:04d},,קבוצה {1+i%2},{"כן" if i<2 else "לא"}' for i in range(6)]
    open('/tmp/g.csv','w').write('\n'.join(rows)); a.goto(B+'#/people'); a.click('#im'); a.set_input_files('#fi','/tmp/g.csv'); a.click('#sv2'); a.wait_for_function("document.querySelectorAll('tbody tr').length>=7"); a.click('#ha'); a.click('#ok'); a.wait_for_selector('td.code'); cs=dict(a.eval_on_selector_all('.dlg tbody tr','e=>e.map(r=>[r.cells[1].innerText,r.cells[2].innerText])')); a.click('[data-x]')
    # בדיקת חיבורים
    a.goto(B+'#/settings'); a.click('#ck'); a.wait_for_selector('#cr .ok'); ok('check ok',a.locator('#cr .ok').count()==2); mock(nokeys=True); a.click('#ck'); a.wait_for_selector('#cr .err'); ok('check missing',a.inner_text('#cr').count('עוד לא הוגדר')==2); mock(nokeys=False,claude='bad'); a.click('#ck'); a.wait_for_function("document.querySelector('#cr').innerText.includes('אינו תקין')"); ok('check bad key',True); mock(claude='ok'); a.screenshot(path=SH+'/r_settings.png')
    cs_=cs; wide=lambda g:g.evaluate('document.documentElement.scrollWidth<=innerWidth+1'); side=lambda g:g.locator('#side').is_visible()
    # מסך הפתיחה
    a.goto(B+'#/'); a.reload(); a.wait_for_selector('.doors'); ok('two doors only',a.locator('#v a').count()==2 and not side(a),a.inner_text('#v')); a.wait_for_timeout(1500); a.screenshot(path=SH+'/s_front.png')
    a.click('.door.main'); a.wait_for_selector('.wlinks'); ok('work is clean',not side(a) and 'חדר הסדנאות' in a.inner_text('h1'))
    a.goto(B+'#/home'); a.wait_for_selector('.tiles'); a.click('#ts') if a.locator('#ts').count() else None; nav=a.inner_text('#side'); ok('home keeps everything',side(a) and all(x in nav for x in ('מאגר תובנות','משחקים','עזרה הדדית','מסך מליאה','נתוני שימוש')) and 'ניהול מפגשים' not in nav,nav); a.wait_for_timeout(900); a.screenshot(path=SH+'/s_home.png')
    # סדנה חדשה
    a.goto(B+'#/meetings/new'); a.wait_for_selector('#mf'); ok('short form',a.locator('#mf [name=sn0]').count()==0 and not a.locator('#mf [name=topic]').is_visible() and a.is_checked('[name=rec]')); a.fill('[name=title]','סדנה לדוגמה'); td=sql("select (now() at time zone 'Asia/Jerusalem')::date"); a.fill('[name=meeting_date]',td); a.screenshot(path=SH+'/s_form.png'); a.click('#mf .main'); a.wait_for_selector('[data-go=open]'); mid=a.url.split('/')[-1]; ok('stages saved',sql('select jsonb_array_length(stages) from meetings')=='5')
    a.click('.wact a'); a.wait_for_selector('#mf'); a.fill('[name=place]','אולם'); a.click('#mf .main'); a.wait_for_selector('.wact'); ok('edit keeps stages',sql("select place||jsonb_array_length(stages) from meetings")=='אולם5')
    a.click('[data-go=open]'); a.click('#ok'); a.wait_for_selector('[data-go=closed]')
    # מנהל המערכת מגיע להקלטה גם בלי שנקבע מראש כמוביל
    ok('hint where to record','ההקלטה מתחילה בתוך החדר' in a.inner_text('.hint')); a.wait_for_selector('[data-in]'); ok('enter every group',a.locator('[data-in]').count()==6); a.locator('[data-in]').nth(5).click(); a.wait_for_selector('#gr'); ok('admin reaches recording',a.locator('.dlg').count()==0); a.goto(B+'#/work/'+mid); a.wait_for_selector('[data-in]'); a.wait_for_timeout(900); a.screenshot(path=SH+'/s_open.png'); a.locator('[data-in]').nth(0).click(); ok('asks before replacing','להחליף' in a.inner_text('.dlg')); a.click('.dlg [data-x]')
    # המפקח נכנס לכל חדר ומקליט. ההחלפה באישור
    # בלי שום פרט, ועם שעה שלא הושלמה
    a.goto(B+'#/meetings/new'); a.wait_for_selector('#mf'); a.focus('[name=start_time]'); a.keyboard.press('1'); a.click('#mf .main'); a.wait_for_selector('[data-go=open]'); x=a.url.split('/')[-1]; ok('nothing is required',sql(f"select title like 'סדנה %' and meeting_date='{td}' and start_time is null from meetings where id='{x}'")=='t'); sql(f"delete from meetings where id='{x}'")
    # מנהל חץ
    c1,h=login('0501110000',cs['0501110000']); pg=h; h.wait_for_selector('.hero'); ok('head lands in workshop',h.locator('.doors').count()==0 and not side(h) and 'בית המנהלים' not in h.inner_text('body') and 'למסך הפתיחה' not in h.inner_text('#v')); h.wait_for_timeout(1300); h.screenshot(path=SH+'/s_head.png')
    for k in ('home','games','insights','plenary','meetings'): h.goto(B+'#/'+k); h.wait_for_timeout(300); ok('head blocked '+k,'לא נמצא' in h.inner_text('#v'))
    h.goto(B+'#/practice'); h.wait_for_selector('#go'); h.click('#all'); h.click('#go'); h.wait_for_selector('.talk'); h.click('#en'); h.click('#ok'); h.wait_for_selector('.edit'); ok('practice clean','שלב' not in h.inner_text('#v')); h.goto(B+'#/guide'); h.wait_for_selector('.guide'); ok('guide short','שלב' not in h.inner_text('.guide'))
    h.goto(B+'#/'); h.click('.hero a'); h.wait_for_selector('#gr'); h.click('#all'); h.wait_for_timeout(300); h.screenshot(path=SH+'/s_room1.png'); h.click('#gr'); h.check('#rk'); h.click('#rc'); h.wait_for_function("!document.querySelector('#rs').disabled",timeout=20000); h.click('#rs'); h.wait_for_selector('.talk'); ok('live',until(lambda:'התמלול החי פועל' in h.inner_text('.recon'))); t=h.inner_text('#v'); ok('no stages while talking',not any(x in t for x in ('שלב','אתגר','נותרו','הערת מנחה')),t); ok('few buttons',h.locator('#v button:visible').count()<=2,h.locator('#v button:visible').all_inner_texts()); h.wait_for_timeout(500); h.screenshot(path=SH+'/s_room2.png')
    ok('one challenge',until(lambda:sql('select count(*) from challenges')=='1')); h.on('dialog',lambda d:d.accept()); h.reload(); ok('resume',until(lambda:h.locator('.recon').count()>0 and 'התמלול החי פועל' in h.inner_text('.recon'))); ok('still one challenge',sql('select count(*) from challenges')=='1'); h.wait_for_timeout(6000)
    h.click('#en'); h.click('#ok'); h.wait_for_selector('.edit',timeout=30000); ok('proposals',until(lambda:'משתפים את הצוות מההתחלה' in h.locator('.edit textarea').nth(0).input_value(),70)); h.screenshot(path=SH+'/s_room3.png'); h.click('#ok'); h.locator('.dlg #ok').click(); h.wait_for_selector('#ro'); ok('approved in db',until(lambda:sql("select status from sessions where ended_at is not null")=='done')); ok('done clean','מליאה' not in h.inner_text('#v') and h.locator('[data-am]').count()==0); h.screenshot(path=SH+'/s_room4.png')
    # מה רואים אחר כך
    a.goto(B+'#/work/'+mid); a.wait_for_selector('.wgr .concl'); t=a.inner_text('#wg'); ok('staff sees who and what','נכחו 3' in t and 'משתפים את הצוות' in t and a.locator('[data-wt]').count()==1,t); a.click('[data-wt]'); a.wait_for_selector('.tall'); a.click('.dlg [data-x]'); a.screenshot(path=SH+'/s_one.png',full_page=True); a.goto(B+'#/report/'+mid); a.wait_for_selector('.rep'); ok('report','אתגר' not in a.inner_text('.rep') and 'משתפים' in a.inner_text('.rep')); a.goto(B+'#/reports'); a.wait_for_selector('table'); a.goto(B+'#/work'); a.wait_for_selector('.wl'); t=a.inner_text('.wl'); ok('list counts','3 נוכחים' in t and '1 מתוך 6' in t,repr(t)); a.screenshot(path=SH+'/s_work.png')
    c2,m=login('0501110002',cs['0501110002']); m.wait_for_selector('.wl'); t=m.inner_text('#v'); ok('member sees own conclusions','משתפים את הצוות' in t and 'נוכחים' not in t and 'דוח נוכחות' not in t,t); m.screenshot(path=SH+'/s_member.png')
    # מחיקה: לא כשפתוחה, ובסדנה עם תוכן נדרש אישור כפול
    a.goto(B+'#/meetings/new'); a.wait_for_selector('#mf'); a.fill('[name=title]','למחיקה'); a.click('#mf .main'); a.wait_for_selector('#wdel'); dx=a.url.split('/')[-1]; a.click('[data-go=open]'); a.click('#ok'); a.wait_for_selector('[data-in]'); a.click('#wdel'); a.wait_for_timeout(300); ok('open not deleted',sql(f"select count(*) from meetings where id='{dx}'")=='1' and 'סגרו' in a.inner_text('#toast')); sql(f"update meetings set status='closed' where id='{dx}'"); a.reload(); a.wait_for_selector('#wdel'); a.wait_for_timeout(500); a.click('#wdel'); a.click('.dlg #ok'); a.wait_for_selector('.wl'); ok('deleted',until(lambda:sql(f"select count(*) from meetings where id='{dx}'")=='0') and 'למחיקה' not in a.inner_text('.wl'))
    a.goto(B+'#/work/'+mid); a.reload(); a.wait_for_selector('#wdel'); a.wait_for_timeout(700); a.screenshot(path=SH+'/s_del.png')
    # המפקח נכנס לכל חדר ומתחיל הקלטה
    sql("update profiles set role='inspector' where phone='0501110002'"); m.goto(B+'#/work/'+mid); m.reload(); m.wait_for_selector('[data-in]'); ok('inspector enters all',m.locator('[data-in]').count()==6 and m.locator('#wdel').count()==0); m.locator('[data-in]').nth(3).click(); m.wait_for_selector('#gr'); m.fill('.guest input, [name=guest], #gn','אורח לדוגמה') if m.locator('.guest input, [name=guest], #gn').count() else None; m.click('#gr'); m.wait_for_timeout(500); m.click('.dlg #ok') if m.locator('#rk').count()==0 else None; m.check('#rk'); m.click('#rc'); m.wait_for_function("!document.querySelector('#rs').disabled",timeout=20000); m.click('#rs'); m.wait_for_selector('.talk'); ok('inspector records',until(lambda:'התמלול החי פועל' in m.inner_text('.recon'))); m.wait_for_timeout(4000); m.click('#en'); m.click('#ok'); m.wait_for_selector('.edit',timeout=30000); ok('inspector gets conclusions',True); sql("update sessions set leader_id=null where leader_id=(select id from profiles where phone='0501110002'); update profiles set role='principal' where phone='0501110002'"); m.goto(B+'#/'); m.reload(); m.wait_for_selector('.wl')
    # מצב צפייה כמפקח
    a.goto(B+'#/'); a.click('#va'); a.click('[data-v=inspector]'); a.wait_for_selector('.doors'); ok('inspector two doors',a.locator('#v a').count()==2); a.goto(B+'#/home'); a.wait_for_selector('.tiles'); a.goto(B+'#/work/'+mid); a.wait_for_selector('.wgr'); a.click('#vx'); a.wait_for_selector('.doors')
    # המתג
    def site(home,st=False,sp=True):
        a.goto(B+'#/settings'); a.wait_for_selector('#xf'); a.select_option('#xf [name=home]',home); a.set_checked('#xf [name=stages]',st); a.set_checked('#xf [name=split]',sp); a.click('#xf .main'); a.wait_for_function("document.querySelector('#toast').innerText.includes('נשמר')"); a.wait_for_timeout(500)
    site('admin'); a.goto(B+'#/'); a.click('#va'); a.click('[data-v=inspector]'); a.wait_for_selector('.wlinks'); ok('inspector without home',a.locator('.doors').count()==0); a.click('#vx'); a.wait_for_selector('.doors')
    site('all'); m.goto(B+'#/'); m.reload(); m.wait_for_selector('.doors'); ok('open to all',True); m.click('.door:not(.main)'); m.wait_for_selector('.tiles'); m.click('#ts') if m.locator('#ts').count() else None; ok('member home',side(m)); ok('member cannot set site',m.evaluate("async()=>{const r=await sb.from('settings').upsert({key:'site',value:{home:'all'}});return !!r.error}"))
    for g,u in ((m,'#/'),(m,'#/work'),(h,'#/work'),(h,'#/practice')): g.set_viewport_size({'width':390,'height':800}); g.goto(B+u); g.wait_for_timeout(700); ok('phone '+u,wide(g))
    m.goto(B+'#/'); m.wait_for_timeout(1500); m.screenshot(path=SH+'/s_phone.png')
    site('all',sp=False); a.goto(B+'#/'); a.wait_for_selector('.tiles'); ok('back to full site','ניהול מפגשים' in a.inner_text('#side') and a.locator('.doors').count()==0)
except Exception as e: errs.append('EXC '+str(e)[:900])
finally: srv.terminate(); subprocess.run(['pkill','postgrest'])
print(n,'checks. problems:',errs)
