"""דיון מוקלט מתחילתו ועד סופו: מיקרופון מדומה, Soniox ו-Claude מדומים, פונקציית השרת האמיתית, Postgres מקומי."""
import re,subprocess,time,os,json,urllib.request
from playwright.sync_api import sync_playwright
os.chdir(os.path.dirname(os.path.abspath(__file__))); TOK='t'*30; subprocess.run(['sh','db.sh',TOK],check=True)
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
    rows=['תואר,שם פרטי,שם משפחה,מוסד,יישוב,טלפון,מייל,קבוצה,ראש ח\'']+[f'הרב,מנהל{i},משפחה{i},מוסד {i},עיר,50111{i:04d},,קבוצה {1+i%2},{"כן" if i<2 else "לא"}' for i in range(6)]
    open('/tmp/g.csv','w').write('\n'.join(rows)); a.goto(B+'#/people'); a.click('#im'); a.set_input_files('#fi','/tmp/g.csv'); a.click('#sv2'); a.wait_for_function("document.querySelectorAll('tbody tr').length>=7"); a.click('#hc'); a.click('#ok'); a.wait_for_selector('td.code'); cs=dict(a.eval_on_selector_all('.dlg tbody tr','e=>e.map(r=>[r.cells[1].innerText,r.cells[2].innerText])')); a.click('[data-x]')
    # בדיקת חיבורים
    a.goto(B+'#/settings'); a.click('#ck'); a.wait_for_selector('#cr .ok'); ok('check ok',a.locator('#cr .ok').count()==2); mock(nokeys=True); a.click('#ck'); a.wait_for_selector('#cr .err'); ok('check missing',a.inner_text('#cr').count('עוד לא הוגדר')==2); mock(nokeys=False,claude='bad'); a.click('#ck'); a.wait_for_function("document.querySelector('#cr').innerText.includes('אינו תקין')"); ok('check bad key',True); mock(claude='ok'); a.screenshot(path=SH+'/r_settings.png')
    a.goto(B+'#/meetings/new'); a.wait_for_selector('#mf [name=title]'); a.fill('[name=title]','דיון מוקלט'); a.fill('[name=meeting_date]',time.strftime('%Y-%m-%d')); a.check('[name=rec]'); a.click('#mf .main'); a.wait_for_selector('[data-go=open]'); mid=a.url.split('/')[-1]; ok('recording saved',sql('select recording_enabled from meetings')=='t'); a.click('[data-go=open]'); a.click('#ok'); a.wait_for_selector('[data-go=closed]')
    # הכנה להקלטה
    c1,h=login('0501110000',cs['0501110000']); pg=h; h.click('.hero a'); h.wait_for_selector('#gr'); h.click('#all'); h.click('#gr'); h.wait_for_selector('#rk'); ok('locked without notice',h.is_disabled('#rc') and h.is_disabled('#rs')); h.check('#rk'); ok('needs sound check',h.is_disabled('#rs')); h.screenshot(path=SH+'/r_setup.png'); h.click('#rc'); h.wait_for_function("!document.querySelector('#rs').disabled",timeout=15000); print('   sound:',h.inner_text('#rt')); h.screenshot(path=SH+'/r_setup2.png')
    h.click('#rs'); h.wait_for_selector('.recon'); ok('live on',until(lambda:'התמלול החי פועל' in h.inner_text('.recon'))); ok('live segments',until(lambda:int(sql("select count(*) from transcript_segments where source='live'"))>=2)); ok('board shows recording',sql("select recording_status from sessions where recording_started_at is not null")=='recording')
    ok('config',W['cfg']['model']=='stt-rt-v6' and W['cfg']['enable_speaker_diarization'] and 'api_key' not in W['cfg'] and len(W['cfg']['context']['terms'])>5,W.get('cfg')); 
    h.click('[data-s=desk]'); h.click('#nx'); h.wait_for_selector('#ti'); h.fill('#ti','צוות ותיק'); h.click('.recon summary'); h.screenshot(path=SH+'/r_room.png')
    # מקטעים עולים, ומה שתומלל חי אינו מתומלל שוב
    ok('chunk uploaded',until(lambda:sql('select count(*) from audio_chunks where transcribed_at is not null')>='1',40)); 
    # ניתוק התמלול בלבד
    k=W['n']; W['conns'][-1].close(); ok('live reconnects',until(lambda:W['n']>k and 'התמלול החי פועל' in h.inner_text('.recon')))
    # ניתוק אינטרנט
    c1.set_offline(True); W['conns'][-1].close(); ok('offline label',until(lambda:'אין אינטרנט' in h.inner_text('.recon'))); h.screenshot(path=SH+'/r_offline.png'); t_off=time.time(); h.wait_for_timeout(9000); up=sql('select count(*) from audio_chunks'); c1.set_offline(False)
    ok('back online',until(lambda:'התמלול החי פועל' in h.inner_text('.recon'))); ok('gap filled from backup',until(lambda:int(sql("select count(*) from transcript_segments where source='backup'"))>0,60))
    # חסימה: מסלול חלופי
    W['mode']='down'; W['conns'][-1].close(); ok('fallback after 3',until(lambda:'אינו זמין' in h.inner_text('.recon'),40)); h.goto(B+'#/past'); h.wait_for_selector('#recbar'); ok('recbar on other page',True); h.click('#out'); ok('logout blocked','ההקלטה פועלת' in h.inner_text('#toast')); h.click('#recbar'); h.wait_for_selector('.recon'); W['mode']='ok'
    # רענון ממשיך לבד
    h.on('dialog',lambda d:d.accept()); h.reload(); ok('resume after reload',until(lambda:h.locator('.recon').count()>0 and 'התמלול החי פועל' in h.inner_text('.recon'))); h.wait_for_timeout(3000)
    # עצירה וחידוש
    h.click('#rx'); h.click('#ok'); h.wait_for_selector('#rg'); ok('stopped in db',until(lambda:sql("select recording_status from sessions where recording_started_at is not null")=='stopped')); h.click('#rg'); h.check('#rk'); h.click('#rc'); h.wait_for_function("!document.querySelector('#rs').disabled",timeout=15000); h.click('#rs'); h.wait_for_selector('.recon'); h.wait_for_timeout(4000)
    h.click('#nx'); h.click('#nx'); h.click('#nx'); h.wait_for_selector('#tk'); ok('stage 5 draft',until(lambda:'סיכום אוטומטי' in h.inner_text('#sb') and h.locator('#dt').count()==1)); h.screenshot(path=SH+'/r_draft.png'); h.click('#dt'); ok('takeaway copied',h.input_value('#tk')=='לשתף'); h.fill('#tk','לשתף את הצוות'); h.wait_for_timeout(800); h.click('#en'); h.click('#ok'); h.wait_for_selector('.edit',timeout=25000); h.screenshot(path=SH+'/r_wait.png')
    ok('proposals filled',until(lambda:'משתפים את הצוות מההתחלה' in h.locator('.edit textarea').nth(0).input_value(),60)); h.wait_for_timeout(1000); h.screenshot(path=SH+'/r_props.png'); ok('proposals are drafts',sql("select count(*)||max(status) from conclusions")=='2draft'); ok('ai note','נכתבו אוטומטית' in h.inner_text('#aip'))
    s=json.loads(sql('select summary from challenges')); ok('names scrubbed','משפחה0' not in json.dumps(s,ensure_ascii=False) and 'מוסד 0' not in json.dumps(s,ensure_ascii=False) and ';' not in s['challenge'] and '—' not in s['challenge'],s)
    ex=sql('select expected_chunks from sessions where expected_chunks is not null'); ok('all chunks counted',until(lambda:ex==sql('select count(*) from audio_chunks'),40) and not pg.wait_for_timeout(6000) and ex==sql('select count(*) from audio_chunks'),ex+' '+sql('select count(*) from audio_chunks')); ok('all transcribed',until(lambda:sql('select count(*) from audio_chunks where transcribed_at is null')=='0',60)); ok('session stopped',sql('select recording_status from sessions where expected_chunks is not null')=='stopped')
    # רצף הזמן: כל שנייה מוקלטת מכוסה, ובלי כפל בין חי לגיבוי
    segs=[l.split('|') for l in sql("select start_ms,end_ms,source from transcript_segments order by start_ms").split('\n')]; cov=json.loads(h.evaluate("localStorage.getItem('mm:cov:'+location.hash.split('/').pop())")); over=[x for x in segs if x[2]=='backup' and any(int(x[0])<b-1500 and int(x[1])>a+1500 for a,b in cov)]
    ok('no overlap live/backup',not over,over[:4]); ch=[[int(y) for y in l.split('|')] for l in sql('select start_ms,end_ms from audio_chunks order by start_ms').split('\n')]
    miss=[t for a,b in ch for t in range(a+1500,b-1500,1000) if not any(int(x[0])-2600<=t<=int(x[1])+2600 for x in segs)]; ok('no holes',not miss,miss[:10])
    m=mock(); ok('audio still kept',m['files']>0); h.click('#tr'); h.wait_for_selector('.tall'); h.screenshot(path=SH+'/r_trans.png'); h.click('[data-x]')
    dl=[x for x in m['calls'] if 'DELETE' in x]; ok('cleaned at soniox',len(dl)==2*len([x for x in m['calls'] if x=='sx POST /files']),m['calls'][-8:])
    pr=m['last']['messages'][0]['content']; ok('no main key in browser','secret' not in h.content() and 'secret' not in h.evaluate('JSON.stringify(localStorage)'))
    h.click('.edit ~ * #ok, #body #ok'); h.click('.dlg #ok'); h.wait_for_selector('#ro'); ok('audio deleted after approval',until(lambda:mock()['files']==0 and sql('select count(*) from sessions where audio_deleted_at is not null')=='1',30)); ok('local audio gone',h.evaluate("Up.left(location.hash.split('/').pop()).then(x=>x.all)")==0)
    # קבוצה 2: Claude נכשל, ואחר כך קווים משותפים
    W['mode']='down'; mock(claude='bad',calls=[]); c2,g=login('0501110001',cs['0501110001']); pg=g; g.click('.hero a'); g.wait_for_selector('#gr'); g.click('#all'); g.click('#gr'); g.check('#rk'); g.click('#rc'); g.wait_for_function("!document.querySelector('#rs').disabled",timeout=15000); g.click('#rs'); g.wait_for_selector('.recon'); g.click('[data-s=desk]'); g.click('#nx'); g.wait_for_timeout(9000); ok('fallback immediately','אינו זמין' in g.inner_text('.recon')); [g.click('#nx') for _ in range(3)]; g.click('#en'); g.click('#ok'); g.wait_for_selector('.edit',timeout=25000)
    ok('claude failure message',until(lambda:'לא הצליח' in g.inner_text('#aip'),60)); ok('only two tries each',mock()['calls'].count('claude')==2,mock()['calls'].count('claude')); g.screenshot(path=SH+'/r_fail.png'); g.locator('.edit textarea').nth(0).fill('מסקנה ידנית'); mock(claude='ok'); g.click('#ag'); ok('retry lists beside typed',until(lambda:g.locator('[data-ab]').count()==2,40)); g.click('[data-ab]'); ok('typed kept',g.locator('.edit textarea').nth(0).input_value()=='מסקנה ידנית' and 'משתפים' in g.locator('.edit textarea').nth(1).input_value()); g.wait_for_timeout(900); g.click('#body #ok'); g.click('.dlg #ok'); g.wait_for_selector('#ro'); ok('all backup transcript',until(lambda:sql("select count(*) from transcript_segments t join sessions s on s.id=t.session_id join groups g on g.id=s.group_id where g.name='קבוצה 2' and source='backup'")>'0'))
    pg=a; a.goto(B+'#/board/'+mid); a.wait_for_selector('#tg'); a.click('#tg'); a.wait_for_selector('[data-t]'); ok('themes drafts',sql("select body||status from plenary_themes")=='שיתוף הצוותdraft' and 'עלה ב: קבוצה 1' in a.inner_text('#th')); a.fill('#tf input','ידני'); a.click('#tf button'); a.wait_for_function("document.querySelectorAll('[data-t]').length==2"); a.click('#tg'); a.click('#ok'); a.wait_for_function("document.querySelectorAll('[data-t]').length==1"); ok('themes replaced after warning',sql('select count(*) from plenary_themes')=='1'); a.screenshot(path=SH+'/r_board.png',full_page=True)
    a.locator('[data-tr]').first.click(); a.wait_for_selector('.tall'); ok('staff transcript from board','קבוצה 1' in a.inner_text('.dlg h2') and 'דובר' in a.inner_text('.tall')); a.click('[data-x]')
    a.goto(B+'#/past'); a.wait_for_selector('.card [data-tr]'); ok('staff transcript in past',a.locator('.card [data-tr]').count()==2); a.locator('.card [data-tr]').nth(1).click(); a.wait_for_selector('.tall'); a.click('[data-x]'); a.click('details summary'); a.click('[data-tb]'); ok('bank prefilled',a.input_value('.dlg textarea')=='צוות ותיק'); a.screenshot(path=SH+'/r_tobank.png'); a.fill('.dlg textarea','איך משתפים איש צוות ותיק בשינוי?'); a.click('.dlg .main'); a.wait_for_function("!document.querySelector('.dlg')"); ok('added to bank',sql("select status from bank_items where body like 'איך משתפים איש צוות ותיק%'")=='active')
    mock(eu=True); a.goto(B+'#/settings'); a.click('#ck'); a.wait_for_selector('#cr p'); ok('region shown',until(lambda:'מעובד באירופה' in a.inner_text('#cr')))
    # הרשאות בפונקציה
    r=h.evaluate("async m=>{const o={};for(const [k,b] of Object.entries({themes:{action:'themes',meeting_id:m},check:{action:'check'},key:{action:'stt-key',session_id:'"+sql("select s.id from sessions s join groups g on g.id=s.group_id where g.name='קבוצה 2'")+"'}})){try{await ai(b);o[k]='allowed'}catch(e){o[k]=e.message}}return o}",mid); ok('head cannot use staff/other actions',all('הרשאה' in v for v in r.values()),r)
    h.goto(B+'#/past'); h.wait_for_selector('details'); ok('head reads own transcript only',h.locator('.card [data-tr]').count()==1); h.click('details summary'); ok('summary in past','סיכום אוטומטי' in h.inner_text('#v')); h.screenshot(path=SH+'/r_past.png',full_page=True)
    _,mb=login('0501110000',cs['0501110000'],vp=(390,800)); ok('mobile',mb.evaluate('document.documentElement.scrollWidth<=391'))
except Exception as e:
    errs.append('EXC '+str(e)[:700]); import traceback; traceback.print_exc()
    try: pg.screenshot(path=SH+'/fail.png'); print(pg.inner_text('body')[:1200])
    except Exception: pass
finally: srv.terminate(); subprocess.run(['pkill','postgrest'])
print(n,'checks, problems:',errs)
