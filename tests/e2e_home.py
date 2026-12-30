"""אישור הגעה, ברכת פתיחה, סיור ראשון, הצבעה חיה במליאה וסיכום שנה."""
import subprocess,time,os,re,datetime
from playwright.sync_api import sync_playwright
os.chdir(os.path.dirname(os.path.abspath(__file__))); TOK='t'*30; subprocess.run(['sh','db.sh',TOK],check=True); srv=subprocess.Popen(['node','server.js']); time.sleep(3); B='http://localhost:8080/'; errs=[]; n=0; SH='/tmp/shots'
def ok(m,c,i=''):
    global n; n+=1; print('  ok' if c else 'FAIL',m,'' if c else i); c or errs.append(m)
def sql(s): r=subprocess.run(['psql','-h','/tmp/pg','-p','5544','-U','postgres','-d','e2e','-qAt','-c',s],capture_output=True,text=True); assert not r.returncode,r.stderr; return r.stdout.strip()
try:
  with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    def new(w=1366,hh=820):
        c=br.new_context(viewport={'width':w,'height':hh},locale='he-IL'); g=c.new_page(); g.set_default_timeout(9000); g.on('pageerror',lambda e:errs.append('JS '+str(e))); return c,g
    def login(ph,cd,**k):
        c,g=new(**k); g.goto(B); g.fill('[name=phone]',ph); g.fill('[name=code]',cd); g.click('button'); g.wait_for_selector('.hello'); return c,g
    toast=lambda g,t:g.wait_for_function("t=>document.querySelector('#toast').innerText.includes(t)",arg=t)
    ca,a=new(); a.goto(B+'#setup='+TOK); a.fill('[name=first_name]','מנהל'); a.fill('[name=last_name]','ניסיון'); a.fill('[name=phone]','0500000001'); a.click('button'); a.wait_for_selector('td.code'); code=a.inner_text('td.code'); a.click('[data-x]'); a.wait_for_selector('.login'); a.fill('[name=phone]','0500000001'); a.fill('[name=code]',code); a.click('button'); a.wait_for_selector('.hello'); ok('greeting and hebrew date',re.search('טוב',a.inner_text('.hello')) and re.search('יום .*, .*ב',a.inner_text('.hello p')),a.inner_text('.hello'))
    rows=['תואר,שם פרטי,שם משפחה,מוסד,יישוב,טלפון,מייל,קבוצה,מנהל חץ']+[f'הרב,פלוני{i},אלמוני{i},מוסד {i},עיר,05011{i:05d},,קבוצה {1+i%2},{"כן" if i<2 else "לא"}' for i in range(6)]
    open('/tmp/c.csv','w').write('\n'.join(rows)); a.goto(B+'#/people'); a.click('#im'); a.set_input_files('#fi','/tmp/c.csv'); a.wait_for_function("document.querySelector('#pv').innerText.includes('הכול תקין')"); a.click('#sv2'); a.wait_for_function("document.querySelectorAll('tbody tr').length>=6 && !document.querySelector('.dlg')"); a.click('#ha'); a.click('#ok'); a.wait_for_selector('td.code'); cs=dict(a.eval_on_selector_all('.dlg tbody tr','e=>e.map(r=>[r.cells[1].innerText,r.cells[2].innerText])')); ok('codes for everyone shown',len(cs)==6,cs); a.click('[data-x]'); a.goto(B+'#/bank'); a.click('#al'); a.click('#ap'); toast(a,''); a.wait_for_timeout(500)
    cnt=lambda:sql("select (select count(*) from sessions)||'/'||(select count(*) from challenges)||'/'||(select count(*) from conclusions)||'/'||(select count(*) from attendance)||'/'||(select count(*) from commitments)")
    today=str(datetime.date.today()); sql("delete from welcomed where profile_id in (select id from profiles where phone in ('0501100002','0501100000'))"); mu=sql("insert into meetings(title,meeting_date,start_time,announced,place) values('מפגש גדול',current_date+15,'10:00',true,'אולם לדוגמה') returning id")
    # אף משבצת בדף הבית אינה נמתחת לרוחב כל הדף, בכל מצב של מפגש
    today=sql("select (now() at time zone 'Asia/Jerusalem')::date")
    W='''()=>{const M=document.querySelector('.hrow').getBoundingClientRect().width;return [...document.querySelectorAll('#v .card,#v .news,#v .note,#v .together,#v .winh,#v .pls')].filter(e=>e.offsetWidth>M*.8).map(e=>e.className+' '+Math.round(e.offsetWidth)+'/'+Math.round(M))}'''
    def chk(g,st,clock):
        g.set_viewport_size({'width':1520,'height':695}); g.goto(B+'#/'); g.reload(); g.wait_for_selector('.tl'); g.wait_for_timeout(900); w=g.evaluate(W); ok('no full-width box: '+st,not w,w); ok('clock: '+st,(g.locator('.cdn .cd').count()==1)==clock); g.screenshot(path=SH+'/h_'+st+'.png',full_page=True)
    _,h=login('0501100000',cs['0501100000']); _,m=login('0501100003',cs['0501100003']); [x.click('#ts') for x in (h,m) if x.locator('#ts').count()]
    all3=lambda st,c,hc=None:(chk(a,'admin-'+st,c),chk(h,'head-'+st,c if hc is None else hc),chk(m,'principal-'+st,c))
    all3('upcoming',True); ok('one glance',a.evaluate("document.querySelector('.tl').getBoundingClientRect().bottom<=696"),a.evaluate("document.querySelector('.tl').getBoundingClientRect().bottom"))
    sql(f"update meetings set status='open' where id='{mu}'"); all3('open-early',True); chk(a,'admin-open-early',True); t=a.inner_text('.cdn'); ok('open early buttons','לוח מפגש חי' in t and 'המפגש פתוח' in t); ok('one glance open',a.evaluate("document.querySelector('.tl').getBoundingClientRect().bottom<=696"),a.evaluate("document.querySelector('.tl').getBoundingClientRect().bottom")); ok('time in clock',a.locator('.cdn [data-cd]').get_attribute('data-cd')[11:16] in('08:00','07:00'))
    sql(f"update meetings set meeting_date='{today}' where id='{mu}'"); all3('today',True,False)
    sql(f"update sessions set status='done' where meeting_id='{mu}'; insert into conclusions(session_id,position,body,status) select id,1,'תובנה לדוגמה','approved' from sessions where meeting_id='{mu}' limit 1; update meetings set status='closed' where id='{mu}'; insert into questions(body,starts_on) values('שאלה לדוגמה?','{today}')"); all3('closed',False)
    m.set_viewport_size({'width':390,'height':800}); ok('phone',m.evaluate('document.documentElement.scrollWidth<=391'))
except Exception as e: errs.append('EXC '+str(e)[:700])
finally: srv.terminate(); subprocess.run(['pkill','postgrest'])
print(n,'checks. problems:',errs)
