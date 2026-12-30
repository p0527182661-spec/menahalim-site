"""שש קבוצות מקליטות יחד: אף קבוצה אינה מאבדת הקלטה, והתמלולים אינם מתערבבים."""
import re,subprocess,time,os,json
from playwright.sync_api import sync_playwright
os.chdir(os.path.dirname(os.path.abspath(__file__))); TOK='t'*30; subprocess.run(['sh','db.sh',TOK],check=True); srv=subprocess.Popen(['node','server.js']); time.sleep(3); B='http://localhost:8080/'; errs=[]
def ok(n,c,i=''): print('  ok' if c else 'FAIL',n,'' if c else i); c or errs.append(n)
def sql(s): r=subprocess.run(['psql','-h','/tmp/pg','-p','5544','-U','postgres','-d','e2e','-qAt','-c',s],capture_output=True,text=True); assert not r.returncode,r.stderr; return r.stdout.strip()
def mk(g):
    def stt(ws):
        st={'i':0,'t':None}
        def msg(m):
            if st['t'] is None: st['t']=time.time(); return
            ms=int((time.time()-st['t'])*1000)
            if m=='' : ws.send(json.dumps({'tokens':[],'final_audio_proc_ms':ms,'finished':True})); return
            if isinstance(m,str): return
            if ms>=(st['i']+1)*1000: i=st['i']; st['i']=ms//1000; ws.send(json.dumps({'tokens':[{'text':f' ג{g}','start_ms':i*1000,'end_ms':i*1000+400,'is_final':True,'speaker':'1'}]+([{'text':'<end>','is_final':True}] if i%4==3 else []),'final_audio_proc_ms':ms}))
        ws.on_message(msg)
    return stt
try:
  with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    def login(ph,cd,g=0):
        c=br.new_context(locale='he-IL'); c.add_init_script('window.MM_CHUNK=10000;window.MM_CHECK=2;'); c.route_web_socket(re.compile('soniox'),mk(g)); x=c.new_page(); x.set_default_timeout(30000); x.on('pageerror',lambda e:errs.append('JS '+str(e))); x.goto(B); x.fill('[name=phone]',ph); x.fill('[name=code]',cd); x.click('button'); x.wait_for_selector('.top'); return x
    a=br.new_page(); a.goto(B+'#setup='+TOK); a.fill('[name=first_name]','מנהל'); a.fill('[name=last_name]','ניסיון'); a.fill('[name=phone]','0500000001'); a.click('button'); a.wait_for_selector('td.code'); code=a.inner_text('td.code'); a.click('[data-x]'); a.fill('[name=phone]','0500000001'); a.fill('[name=code]',code); a.click('button'); a.wait_for_selector('.top')
    rows=['תואר,שם פרטי,שם משפחה,מוסד,יישוב,טלפון,מייל,קבוצה,מנהל חץ']+[f'הרב,מנהל{i},משפחה{i},מוסד {i},עיר,50111{i:04d},,קבוצה {i},כן' for i in range(1,7)]; open('/tmp/g.csv','w').write('\n'.join(rows)); a.goto(B+'#/people'); a.click('#im'); a.set_input_files('#fi','/tmp/g.csv'); a.click('#sv2'); a.wait_for_function("document.querySelectorAll('tbody tr').length>=7"); a.click('#hc'); a.click('#ok'); a.wait_for_selector('td.code'); cs=dict(a.eval_on_selector_all('.dlg tbody tr','e=>e.map(r=>[r.cells[1].innerText,r.cells[2].innerText])')); a.click('[data-x]')
    a.goto(B+'#/meetings/new'); a.wait_for_selector('#mf [name=title]'); a.fill('[name=title]','שש'); a.fill('[name=meeting_date]',time.strftime('%Y-%m-%d')); a.check('[name=rec]'); a.click('#mf .main'); a.wait_for_selector('[data-go=open]'); a.click('[data-go=open]'); a.click('#ok'); a.wait_for_selector('[data-go=closed]')
    H=[login(f'050111{i:04d}',cs[f'050111{i:04d}'],i) for i in range(1,7)]
    for h in H: h.click('.hero a'); h.wait_for_selector('#gr'); h.click('#all'); h.click('#gr'); h.check('#rk'); h.click('#rc')
    for h in H: h.wait_for_function("!document.querySelector('#rs').disabled"); h.click('#rs'); h.wait_for_selector('.recon'); h.click('[data-s=desk]'); h.click('#nx')
    H[0].wait_for_timeout(25000); ok('six recording together',sql("select count(*) from sessions where recording_status='recording'")=='6')
    for h in H: [h.click('#nx') for _ in range(3)]; h.click('#en'); h.click('#ok')
    for h in H: h.wait_for_selector('.edit')
    e=time.time()+60
    while time.time()<e and sql('select count(*) from audio_chunks where transcribed_at is null')!='0': H[0].wait_for_timeout(500)
    ok('every chunk arrived',sql('select count(*) from sessions s where expected_chunks=(select count(*) from audio_chunks a where a.session_id=s.id and transcribed_at is not null)')=='6'); ok('transcripts not mixed',sql("select count(*) from transcript_segments t join sessions s on s.id=t.session_id join groups g on g.id=s.group_id where t.source='live' and t.body !~ ('^(ג'||right(g.name,1)||' ?)+$')")=='0',sql("select body from transcript_segments limit 5")); ok('all groups have text',sql("select count(distinct session_id) from transcript_segments where source='live'")=='6')
    # שבעה ימים: נמחק גם בלי אישור
    ok('not due yet',sql('select count(*) from app_audio_deletion_due()')=='0'); sql("update sessions set ended_at=now()-interval '8 days' where expected_chunks is not null"); r=H[0].evaluate("ai({action:'cleanup'})"); import urllib.request; f=json.load(urllib.request.urlopen(B+'_mock'))['files']; ok('deleted after 7 days',f==0 and sql('select count(*) from sessions where audio_deleted_at is not null')=='6',f)
except Exception as x:
    errs.append('EXC '+str(x)[:500]); import traceback; traceback.print_exc()
finally: srv.terminate(); subprocess.run(['pkill','postgrest'])
print('problems:',errs)
