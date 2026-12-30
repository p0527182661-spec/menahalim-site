import re,subprocess,time,sys,os
from playwright.sync_api import sync_playwright
os.chdir('/home/claude/menahalim-site/tests'); TOK='t'*30; subprocess.run(['sh','db.sh',TOK],check=True)
srv=subprocess.Popen(['node','server.js']); time.sleep(3)
B='http://localhost:8080/'; errs=[]; n=0; SH='/tmp/shots'; os.makedirs(SH,exist_ok=True)
def ok(name,c,i=''):
    global n; n+=1; print(('  ok ' if c else 'FAIL ')+name,'' if c else i); 
    if not c: errs.append(name)
def sql(s): return subprocess.run(['psql','-h','/tmp/pg','-p','5544','-U','postgres','-d','e2e','-qAt','-c',s],capture_output=True,text=True).stdout.strip()
try:
  with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    def new(vp=(1280,860)):
        c=br.new_context(viewport={'width':vp[0],'height':vp[1]},locale='he-IL',accept_downloads=True); g=c.new_page(); g.set_default_timeout(9000)
        g.on('pageerror',lambda e:errs.append('JS '+str(e))); g.on('console',lambda m:(m.type=='error' and not re.search('ERR_INTERNET|Failed to load resource|op |fetch|code: FN|code: VIEW',m.text)) and errs.append('CONSOLE '+m.text[:200])); return c,g
    def login(ph,cd,**k):
        c,g=new(**k); g.goto(B); g.fill('[name=phone]',ph); g.fill('[name=code]',cd); g.click('button'); g.wait_for_selector('.top'); return c,g
    ca,a=new(); a.goto(B+'#setup='+TOK); a.fill('[name=first_name]','מנהל'); a.fill('[name=last_name]','ניסיון'); a.fill('[name=phone]','050-0000001'); a.click('button')
    a.wait_for_selector('td.code'); code=a.inner_text('td.code'); ca.grant_permissions(['clipboard-read','clipboard-write']); a.click('[data-k8]'); a.wait_for_timeout(300); ok('copy code only',a.evaluate('navigator.clipboard.readText()')==code); a.screenshot(path=SH+'/code.png'); ok('setup code 8 digits',bool(re.fullmatch(r'\d{8}',code))); a.click('[data-x]'); a.wait_for_selector('.login'); 
    c2,x=new(); x.goto(B+'#setup='+TOK); x.fill('[name=first_name]','א'); x.fill('[name=last_name]','ב'); x.fill('[name=phone]','0500000009'); x.click('button'); x.wait_for_selector('#toast.bad'); ok('setup link single use','נוצל' in x.inner_text('#toast')); c2.close()
    a.fill('[name=phone]','0500000001'); a.fill('[name=code]','11111111'); a.click('button'); a.wait_for_function("document.querySelector('#le').textContent"); ok('wrong code message','אינם נכונים' in a.inner_text('#le')); a.screenshot(path=SH+'/login.png')
    a.fill('[name=code]','שלום מנהל ניסיון, טלפון: 0500000001 קוד אישי: '+code); a.click('button'); a.wait_for_selector('.top'); ok('login with whole pasted message',True)
    # ייבוא
    rows=['תואר,שם פרטי,שם משפחה,מוסד,יישוב,טלפון,מייל,קבוצה,מנהל חץ']+[f'הרב,מנהל{i},משפחה{i},מוסד {i},עיר,50111{i:04d},,קבוצה {1+i%2},{"כן" if i<2 else "לא"}' for i in range(8)]
    open('/tmp/good.csv','w').write('\n'.join(rows)); open('/tmp/bad.csv','w').write('\n'.join(rows+['הרב,כפול,ש,מ,ע,0501110003,,קבוצה 1,לא','הרב,בלי,טלפון,מ,ע,,,קבוצה 1,לא','הרב,ראש,שני,מ,ע,0501119999,,קבוצה 1,כן']))
    a.goto(B+'#/people'); a.wait_for_selector('#im'); a.click('#im'); a.set_input_files('#fi','/tmp/bad.csv'); a.wait_for_selector('#pv table'); t=a.inner_text('#pv'); ok('import errors',all(k in t for k in('טלפון כפול','חסר טלפון','כבר יש מנהל חץ','ב-3 שורות'))); ok('import blocked',a.is_disabled('#sv2'))
    a.set_input_files('#fi','/tmp/good.csv'); a.wait_for_function("document.querySelector('#pv').innerText.includes('הכול תקין')"); a.click('#sv2'); a.wait_for_function("document.querySelectorAll('tbody tr').length>=9"); ok('imported',sql("select count(*) from profiles")=='9'); a.screenshot(path=SH+'/people.png')
    a.click('#hc'); a.click('#ok'); a.wait_for_selector('td.code'); cs=a.eval_on_selector_all('.dlg tbody tr','e=>e.map(r=>[r.cells[1].innerText,r.cells[2].innerText])'); cs=dict(cs); ok('head codes',len(cs)==2); a.click('[data-x]')
    a.wait_for_selector('#ad'); a.click('#ad'); a.fill('.dlg [name=first_name]','מפקח'); a.fill('.dlg [name=last_name]','ניסיון'); a.fill('.dlg [name=phone]','0500000002'); a.select_option('.dlg [name=role]','inspector'); a.click('.dlg .main'); a.wait_for_function("!document.querySelector('.dlg')"); a.wait_for_timeout(900); a.fill('#fq','מפקח'); a.wait_for_timeout(300); a.click('tbody [data-k]'); a.wait_for_selector('td.code'); ic=a.inner_text('td.code'); a.click('[data-x]')
    # אישור נקודות
    a.goto(B+'#/bank'); a.click('#al'); a.click('#ap'); a.wait_for_function("document.querySelector('[data-st=active]').innerText.includes('48')"); ok('bank approve 48',sql("select count(*) from bank_items where status='active'")=='48'); a.click('[data-st=active]'); a.screenshot(path=SH+'/bank.png')
    # מפגש קודם
    def meeting(t,d,topic=''):
        a.goto(B+'#/meetings/new'); a.wait_for_selector('#mf [name=title]'); a.fill('[name=title]',t); a.fill('[name=meeting_date]',d); a.fill('[name=topic]',topic); a.click('#mf .main'); a.wait_for_selector('[data-go=open]'); return a.url.split('/')[-1]
    today=time.strftime('%Y-%m-%d'); m0=meeting('מפגש ראשון','2026-12-29'); a.screenshot(path=SH+'/meeting.png',full_page=True); a.click('[data-go=open]'); a.click('#ok'); a.wait_for_selector('[data-go=closed]')
    c1,h1=login('0501110000',cs['0501110000']); _,h2=login('0501110001',cs['0501110001'])
    ok('admin menu hidden','מנהלים וקבוצות' not in h1.inner_text('nav')); h1.goto(B+'#/people'); h1.wait_for_selector('.empty'); ok('people blocked','הרשאה' in h1.inner_text('#v'))
    def start(g): g.goto(B+'#/'); g.wait_for_selector('.hero a'); g.click('.hero a'); g.wait_for_selector('#go')
    saved=lambda g:g.wait_for_function("document.querySelector('#sv')?.className.includes('s-ok')")
    start(h1); ok('no previous on first','מה קרה מאז' not in h1.inner_text('#v')); h1.click('#all'); h1.fill('[name=g]','אורח כבוד'); h1.click('#gf button:last-child'); h1.locator('[data-v="0"]').nth(1).click(); saved(h1); h1.wait_for_timeout(300); ok('attendance db',sql("select count(*)||'-'||count(*) filter(where present) from attendance")=='5-4'); h1.screenshot(path=SH+'/room1.png')
    h1.click('#go'); h1.wait_for_selector('[data-s]'); ok('topic disabled',h1.is_disabled('[data-s=topic]')); h1.click('[data-s=bank]'); ok('needs item',h1.is_disabled('#nx')); h1.locator('[data-i]').first.click(); h1.screenshot(path=SH+'/room2.png'); h1.click('#nx')
    h1.wait_for_selector('#pr'); h1.select_option('#pr',index=1); h1.fill('#ti','איש צוות ותיק ודרך חדשה'); h1.click('#nx'); h1.wait_for_selector('h2:has-text("חקר")'); h1.fill('#nt','הערה חשובה'); h1.click('#nx'); h1.wait_for_selector('[data-sp]'); h1.locator('[data-sp]').first.click(); h1.screenshot(path=SH+'/room4.png')
    clock=h1.inner_text('#clock'); saved(h1); h1.reload(); h1.wait_for_selector('[data-sp]'); ok('reload keeps stage','שלב 4' in h1.inner_text('#v')); ok('spoken kept',h1.locator('[data-sp][aria-pressed=true]').count()==1); ok('clock continues',h1.inner_text('#clock')<=clock); ok('title saved',sql("select title from challenges")=='איש צוות ותיק ודרך חדשה'); ok('note saved',sql("select body||stage from notes")=='הערה חשובה3')
    # בלי אינטרנט
    c1.set_offline(True); h1.click('#nx'); h1.wait_for_selector('#tk'); h1.fill('#tk','לשתף את הצוות מההתחלה'); h1.click('#an'); h1.wait_for_selector('[data-s]'); h1.click('[data-s=desk]'); h1.click('#nx'); h1.wait_for_selector('#ti'); h1.fill('#ti','אתגר בלי רשת'); h1.wait_for_timeout(900); ok('offline label','אין חיבור' in h1.inner_text('#sv')); ok('offline not in db',sql("select count(*) from challenges")=='1')
    c1.set_offline(False); h1.wait_for_timeout(6500); saved(h1); ok('synced after offline',sql("select string_agg(title||'/'||takeaway,'|' order by position) from challenges")=='איש צוות ותיק ודרך חדשה/לשתף את הצוות מההתחלה|אתגר בלי רשת/')
    h1.reload(); h1.wait_for_selector('#ti'); ok('resume 2nd challenge',h1.input_value('#ti')=='אתגר בלי רשת'); [ (h1.click('#nx'),h1.wait_for_timeout(150)) for _ in range(3)]; h1.wait_for_selector('#en'); h1.click('#en'); h1.click('#ok'); h1.wait_for_selector('.edit')
    h1.click('.edit ~ * #ok, #body #ok'); h1.wait_for_selector('#toast.bad'); ok('empty approve blocked','לפחות מסקנה' in h1.inner_text('#toast'))
    h1.locator('.edit textarea').nth(0).fill('מסקנה א'); h1.locator('.edit textarea').nth(1).fill('מסקנה ב'); h1.click('[data-tk]'); h1.wait_for_timeout(200); ok('takeaway added',h1.locator('.edit textarea').nth(2).input_value()=='לשתף את הצוות מההתחלה'); h1.locator('[data-up="2"]').click(); h1.click('#ad'); h1.locator('.edit textarea').nth(3).fill('זמנית'); h1.locator('.edit textarea').nth(3).fill(''); h1.screenshot(path=SH+'/room6.png')
    ci,i=login('0500000002',ic); i.goto(B+'#/plenary'); i.wait_for_selector('.proj'); ok('waiting shown','ממתין' in i.inner_text('.proj')); ok('draft hidden','מסקנה א' not in i.inner_text('#v'))
    h1.click('#body #ok'); h1.click('.dlg #ok'); h1.wait_for_selector('#ro'); saved(h1); h1.wait_for_timeout(400); ok('approved order',sql("select string_agg(body,'|' order by position) from conclusions where status='approved'")=='מסקנה א|לשתף את הצוות מההתחלה|מסקנה ב'); 
    i.wait_for_function("document.querySelector('.proj').innerText.includes('מסקנה א')",timeout=15000); ok('plenary auto update',True); i.screenshot(path=SH+'/plenary.png')
    h1.click('#ro'); h1.click('.dlg #ok'); h1.wait_for_selector('.edit'); saved(h1); i.wait_for_function("!document.querySelector('.proj').innerText.includes('מסקנה א')",timeout=15000); ok('reopen hides',True); h1.click('#body #ok'); h1.click('.dlg #ok'); h1.wait_for_selector('#ro')
    # קבוצה 2 במקביל, מסקנה אחת
    start(h2); h2.click('#all'); h2.click('#go'); h2.click('[data-s=desk]'); h2.click('#nx'); h2.wait_for_selector('#ti'); saved(h2)
    i.goto(B+'#/board'); i.wait_for_selector('#tb tr'); t=i.inner_text('#tb'); ok('live board','הצגה' in t and 'הושלם' in t); i.fill('#tf input','קו משותף ראשון'); i.click('#tf button'); i.wait_for_selector('[data-a]'); ok('missing groups note','קבוצה 2' in i.inner_text('#th .note')); i.locator('[data-a]').check(); i.wait_for_timeout(300); i.screenshot(path=SH+'/board.png',full_page=True)
    i.goto(B+'#/plenary'); i.wait_for_selector('.dots'); i.locator('.dots button').nth(-2).click(); ok('theme on screen','קו משותף ראשון' in i.inner_text('.proj')); i.keyboard.press('ArrowRight'); 
    h2.goto(B+'#/past'); h2.wait_for_selector('.concl'); t=h2.inner_text('#v'); ok('other group conclusions only','מסקנה א' in t and 'איש צוות ותיק' not in t)
    # הצעה, ממלא מקום
    ok('suggest button is off',h2.locator('#sug').count()==0 and a.locator('[data-nav=ideas]').count()==0)
    # מצב צפייה
    gid={k:sql(f"select id from groups where name='{k}'") for k in('קבוצה 1','קבוצה 2')}; snap=lambda:sql("select md5(string_agg(t,'')) from (select s::text t from sessions s union all select c::text from challenges c union all select c::text from conclusions c union all select b::text from bank_items b union all select a::text from attendance a order by 1) x"); before=snap()
    def view(r,g=None):
        if a.locator('#vx').count(): a.click('#vx'); a.wait_for_selector('#va')
        a.click('#va'); g and a.select_option('#vgs',gid[g]); r=='head' and a.screenshot(path=SH+'/view_pick.png'); a.click(f'[data-v={r}]'); a.wait_for_selector('.vbar'); a.wait_for_selector('.tiles')
    nav=lambda g:g.locator('nav a').all_inner_texts()
    view('inspector'); ok('view inspector nav',nav(a)==nav(i),(nav(a),nav(i))); a.goto(B+'#/board'); a.wait_for_selector('#tb tr'); ok('view inspector board','הצגה' in a.inner_text('#tb')); a.goto(B+'#/bank'); a.wait_for_selector('[data-rm]'); a.locator('[data-rm]').first.click(); a.click('#ok'); a.wait_for_selector('#toast.bad'); ok('view cannot delete','מצב צפייה' in a.inner_text('#toast') and snap()==before)
    view('head','קבוצה 2'); ok('view head nav',nav(a)==nav(h2)); ok('view head sees own room','קבוצה 2' in a.inner_text('.hero')); a.screenshot(path=SH+'/view_head.png'); a.click('.hero a'); a.wait_for_timeout(1500); a.screenshot(path=SH+'/view_room.png'); a.locator('#v button:visible').first.click(); a.wait_for_selector('#toast.on'); ok('room buttons blocked','מצב צפייה' in a.inner_text('#toast') and snap()==before)
    a.goto(B+'#/past'); a.wait_for_selector('.concl'); t=a.inner_text('#v'); ok('view head: other group conclusions only','מסקנה א' in t and 'איש צוות ותיק' not in t); a.reload(); a.wait_for_selector('.vbar'); ok('view survives refresh',True)
    view('principal','קבוצה 1'); m1x=nav(a); ok('view principal nav',m1x==['דף הבית','הדף שלי','מפגשים קודמים','מאגר תובנות','הכירו את המנהלים','עזרה הדדית','הצלחות ושאלת השבוע','משחקים'],m1x); ok('principal has no room',a.locator('.hero').count()==0); a.goto(B+'#/people'); a.wait_for_selector('.empty'); ok('principal: people closed','הרשאה' in a.inner_text('.empty'))
    a.click('#vx'); a.wait_for_selector('#va'); ok('back to admin',a.locator('.vbar').count()==0 and 'הגדרות וגיבוי' in nav(a)); ok('head has no view button',h2.locator('#va').count()==0); ok('nothing changed by viewing',snap()==before)
    # מחיקת נקודות
    a.goto(B+'#/bank'); a.wait_for_selector('[data-st=active]'); a.click('[data-st=active]'); used=sql("select bank_item_id from challenges where bank_item_id is not null limit 1"); c0=int(sql("select count(*) from bank_items"))
    un=sql("select id from bank_items where used_count=0 and status='active' limit 1"); a.click(f'[data-rm="{un}"]'); a.screenshot(path=SH+'/bank_del.png'); a.click('#ok'); a.wait_for_function("document.querySelector('#toast').innerText=='נמחק'"); ok('admin deletes point',int(sql("select count(*) from bank_items"))==c0-1)
    if used: a.click(f'[data-rm="{used}"]'); a.click('#ok'); a.wait_for_selector('#toast.bad'); ok('used point is kept','נבחרה במפגש' in a.inner_text('#toast') and sql(f"select count(*) from bank_items where id='{used}'")=='1')
    i.goto(B+'#/bank'); i.wait_for_selector('[data-rm]'); i.locator('[data-rm]').last.click(); i.click('#ok'); i.wait_for_timeout(700); ok('inspector deletes point',int(sql("select count(*) from bank_items"))==c0-2); h2.goto(B+'#/bank'); h2.wait_for_selector('.items'); ok('head cannot delete',h2.locator('[data-rm]').count()==0)
    a.goto(B+'#/meetings/'+m0); a.wait_for_selector('[data-l]'); 
    a.locator('[data-l]').nth(2).select_option(label='מנהל ניסיון (אני)'); a.wait_for_function("document.querySelector('#toast').innerText.includes('עודכן')"); a.goto(B+'#/'); a.wait_for_selector('.hero'); ok('admin substitutes','קבוצה 3' in a.inner_text('.hero'))
    # סגירה
    a.goto(B+'#/meetings/'+m0); a.click('[data-go=closed]'); a.click('#ok'); a.wait_for_timeout(500); 
    with a.expect_download() as d: a.click('#ok')
    ok('backup file','conclusions' in open(d.value.path()).read()); h1.click('#ro'); h1.click('.dlg #ok'); h1.wait_for_selector('#toast.bad'); ok('closed locks',sql("select count(*) from conclusions where status='approved'")=='3')
    i.goto(B+'#/meetings/'+m0); i.wait_for_selector('#mf'); ok('inspector cannot reopen',i.locator('[data-go]').count()==0)
    m1=meeting('מפגש שני',today,'קליטת תלמידים חדשים'); a.click('[data-go=open]'); a.click('#ok'); a.wait_for_selector('[data-go=closed]'); start(h1); t=h1.inner_text('#v'); ok('previous shown','מה קרה מאז' in t and 'מסקנה א' in t and 'לשתף את הצוות' in t); h1.screenshot(path=SH+'/room_prev.png',full_page=True); h1.click('#go'); h1.click('.dlg #ok'); h1.wait_for_timeout(300); ok('topic + past presenters',not h1.is_disabled('[data-s=topic]') and 'כבר הציגו' in h1.inner_text('#v'))
    a.goto(B+'#/reports'); a.wait_for_selector('td'); a.screenshot(path=SH+'/reports.png'); ok('report',('נעדר' in a.inner_text('table'))); h1.goto(B+'#/reports'); h1.wait_for_selector('td'); ok('head report own group','קבוצה 2' not in h1.inner_text('table'))
    for r in ['','guide','settings','past']: a.goto(B+'#/'+r); a.wait_for_timeout(500); a.screenshot(path=f'{SH}/{r or "home"}.png',full_page=True)
    _,mb=login('0501110000',cs['0501110000'],vp=(390,800)); mb.wait_for_timeout(500); ok('mobile no overflow',mb.evaluate('document.documentElement.scrollWidth<=391')); mb.screenshot(path=SH+'/mobile.png'); mb.click('.hero a'); mb.wait_for_selector('.stage'); mb.wait_for_timeout(300); ok('mobile room',mb.evaluate('document.documentElement.scrollWidth<=391')); mb.screenshot(path=SH+'/mobile_room.png')
except Exception as e:
    errs.append('EXC '+str(e)[:600]); import traceback; traceback.print_exc()
finally: srv.terminate(); subprocess.run(['pkill','postgrest'])
print(n,'checks, problems:',errs)
