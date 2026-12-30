"""המשחק: תוכן מילה במילה, קלפי עצירה, שעון, ניקוד, הדפסה, עריכה והרשאות."""
import subprocess,time,os,json,re
from playwright.sync_api import sync_playwright
os.chdir(os.path.dirname(os.path.abspath(__file__))); TOK='t'*30; subprocess.run(['sh','db.sh',TOK],check=True); srv=subprocess.Popen(['node','server.js']); time.sleep(3); B='http://localhost:8080/'; errs=[]; n=0; SH='/tmp/shots'; os.makedirs(SH,exist_ok=True)
def ok(m,c,i=''):
    global n; n+=1; print('  ok' if c else 'FAIL',m,'' if c else i); c or errs.append(m)
def sql(s): r=subprocess.run(['psql','-h','/tmp/pg','-p','5544','-U','postgres','-d','e2e','-qAt','-c',s],capture_output=True,text=True); assert not r.returncode,r.stderr; return r.stdout.strip()
G=json.load(open('../src/texts.json'))['game']; T=json.load(open('../src/texts.json'))['texts']; DIS=T['game_disclaimer']; CR=G['credit']; STOP=G['stop_card_text']; norm=lambda s:re.sub(r'\s+',' ',s)
try:
  with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    def new(w=1366,hh=768):
        c=br.new_context(viewport={'width':w,'height':hh},locale='he-IL'); g=c.new_page(); g.set_default_timeout(9000); g.on('pageerror',lambda e:errs.append('JS '+str(e))); return c,g
    ca,a=new(); a.goto(B+'#setup='+TOK); a.fill('[name=first_name]','מנהל'); a.fill('[name=last_name]','ניסיון'); a.fill('[name=phone]','0500000001'); a.click('button'); a.wait_for_selector('td.code'); code=a.inner_text('td.code'); a.click('[data-x]'); a.wait_for_selector('.login'); a.fill('[name=phone]','0500000001'); a.fill('[name=code]',code); a.click('button'); a.wait_for_selector('.top')
    a.click('.tiles [href="#/games"]'); a.wait_for_selector('main [href="#/games/one-sign"]'); a.click('main [href="#/games/one-sign"]'); a.wait_for_selector('.hero'); t=a.inner_text('main'); ok('home: steps, disclaimer, credit',all(s in t for s in G['steps']+[DIS,CR])); a.screenshot(path=SH+'/g_home.png',full_page=True)
    foot=lambda:DIS in a.inner_text('.proj') and CR in a.inner_text('.proj')
    fits=lambda:a.evaluate("document.querySelector('.proj').scrollWidth<=document.querySelector('.proj').clientWidth+1")
    a.click('text=הפעלת המשחק'); a.wait_for_selector('.gst'); ok('opening',foot()); a.click('[data-n="1"]'); ok('4 teams',a.inner_text('#gn')=='4'); a.screenshot(path=SH+'/g_open.png',full_page=True)
    allok=True
    for c in G['cards']:
        a.keyboard.press('ArrowLeft'); t=a.inner_text('.proj'); f=a.inner_text('.gfr h1')==c['front'] and foot() and fits() and c['question'] not in t
        f=f and ((STOP in t and not a.query_selector('#gt')) if c['stop_card'] else (a.inner_text('#gt')=='2:00' and STOP not in t))
        a.screenshot(path=f"{SH}/g_{c['position']}f.png",full_page=True); a.keyboard.press('ArrowLeft'); t=a.inner_text('.proj')
        b=', '.join(a.locator('.gbk li').all_inner_texts())==c['back'] and a.inner_text('.gbk p')==c['question'] and foot() and fits() and ((STOP in t and not a.query_selector('.gsc')) if c['stop_card'] else a.query_selector('.gsc') is not None)
        a.screenshot(path=f"{SH}/g_{c['position']}b.png",full_page=True); a.evaluate("document.body.classList.add('full')"); hh=a.evaluate("document.querySelector('.proj').getBoundingClientRect().height"); a.screenshot(path=f"{SH}/g_{c['position']}F.png"); a.evaluate("document.body.classList.remove('full')"); ok(f"fits full screen {c['position']}",hh<=769,hh); ok(f"card {c['position']}",f and b,(f,b)); 
    a.keyboard.press('ArrowLeft'); ok('closing','סימן אחד שהוא מכיר' in a.inner_text('.proj') and foot()); a.screenshot(path=SH+'/g_end.png',full_page=True); a.keyboard.press('ArrowRight'); ok('back from closing',a.locator('.gbk').count()==1)
    a.click('[data-k="1"]'); a.click('#gs'); a.wait_for_timeout(2200); s=a.inner_text('#gt'); ok('timer runs',s in('1:57','1:58'),s); a.click('#gs'); s=a.inner_text('#gt'); a.wait_for_timeout(1300); ok('timer stops',a.inner_text('#gt')==s and a.inner_text('#gs')=='המשך')
    sql("update games set content=jsonb_set(content,'{timer_seconds}','2')"); a.reload(); a.wait_for_selector('.gst'); a.keyboard.press('ArrowLeft'); a.click('#gs'); a.wait_for_selector('#gt.done'); ok('timer ends, stays on card',a.inner_text('#gt')=='הזמן נגמר' and a.locator('.gfr').count()==1); a.screenshot(path=SH+'/g_done.png'); sql("update games set content=jsonb_set(content,'{timer_seconds}','120')")
    a.click('#nx'); a.click('[data-t="1"][data-d="2"]'); a.click('[data-t="1"][data-d="1"]'); a.click('[data-t="0"][data-d="-1"]'); sc=a.locator('.gsc b').all_inner_texts(); ok('score',sc==['0','3','0','0'],sc); a.reload(); a.wait_for_selector('#gz'); a.click('[data-k="1"]'); a.click('#nx'); ok('score survives refresh',a.locator('.gsc b').all_inner_texts()[1]=='3'); a.click('[data-k="0"]'); a.click('#gz'); a.click('#ok'); a.wait_for_function("!document.querySelector('#gz')"); ok('score reset',True)
    a.click('[data-k="1"]'); a.focus('#gs'); a.keyboard.press(' '); ok('space on a button does not skip',a.locator('.gfr').count()==1)
    # הדפסה
    a.goto(B+'#/games/one-sign/print'); a.wait_for_selector('.gp'); fr=a.locator('.gp:nth-child(odd) .gc h2').all_inner_texts(); ok('print fronts',fr==[c['front'] for c in G['cards']]); num=[r for r in a.eval_on_selector_all('.gp','e=>e.map(p=>[...p.querySelectorAll("header b")].map(b=>b.innerText).join())')]; ok('backs mirrored',num==['1,2,3,4','2,1,4,3','5,6,7,8','6,5,8,7','9,10','10,9'],num); ok('every card has credit',all(DIS in x and CR in x for x in a.locator('.gc:not(.blank)').all_inner_texts()))
    a.emulate_media(media='print'); ok('no overflow in cards',a.evaluate("[...document.querySelectorAll('.gc')].every(c=>c.scrollHeight<=c.clientHeight+1&&c.scrollWidth<=c.clientWidth+1)")); a.pdf(path='/tmp/cards.pdf',prefer_css_page_size=True,print_background=False); 
    a.goto(B+'#/games/one-sign/guide'); a.wait_for_selector('.gg'); t=norm(a.inner_text('.gg')); ok('guide text',all(s in t for c in G['cards'] for s in(c['front'],c['back'],c['question'])) and all(s in t for s in G['steps']+[DIS,CR])); a.pdf(path='/tmp/guide.pdf',prefer_css_page_size=True); a.emulate_media(media='screen')
    pg=lambda f:re.findall(r'(Pages|Page size):\s+(.*)',subprocess.run(['pdfinfo',f],capture_output=True,text=True).stdout); print(pg('/tmp/cards.pdf'),pg('/tmp/guide.pdf')); ok('6 landscape pages, four cards each',pg('/tmp/cards.pdf')[0][1]=='6' and pg('/tmp/cards.pdf')[1][1].startswith('84')); ok('guide one page',pg('/tmp/guide.pdf')[0][1]=='1')
    # עריכה
    a.goto(B+'#/games/one-sign/edit'); a.wait_for_selector('[data-e]'); a.screenshot(path=SH+'/g_edit.png'); a.click('[data-e] >> nth=0'); a.fill('.dlg [name=front]','נוסח אחר'); a.screenshot(path=SH+'/g_editd.png'); a.click('.dlg .main'); a.wait_for_function("document.querySelector('main').innerText.includes('נוסח אחר')"); ok('edit saved',sql("select front from game_cards where position=1")=='נוסח אחר'); a.click('[data-e] >> nth=0'); a.click('#og'); a.click('.dlg .main'); a.wait_for_function("!document.querySelector('main').innerText.includes('נוסח אחר')"); ok('restored word for word',sql("select front||'|'||back||'|'||question from game_cards where position=1")=='|'.join(G['cards'][0][k] for k in('front','back','question')))
    # מנהל רגיל
    a.goto(B+'#/people'); a.click('#ad'); a.fill('.dlg [name=first_name]','רגיל'); a.fill('.dlg [name=last_name]','ניסיון'); a.fill('.dlg [name=phone]','0500000005'); a.click('.dlg .main'); a.wait_for_function("!document.querySelector('.dlg')"); a.fill('#fq','רגיל'); a.click('tbody [data-k]'); a.wait_for_selector('td.code'); pc=a.inner_text('td.code')
    cm,m=new(390,800); m.goto(B); m.fill('[name=phone]','0500000005'); m.fill('[name=code]',pc); m.click('button'); m.wait_for_selector('.top'); m.goto(B+'#/games/one-sign'); m.wait_for_selector('.hero'); ok('principal: no edit link',m.locator('[href$="/edit"]').count()==0); m.goto(B+'#/games/one-sign/edit'); m.wait_for_selector('.hero'); ok('principal: edit address closed',m.locator('[data-e]').count()==0); m.goto(B+'#/games/one-sign/play'); m.wait_for_selector('.gst'); m.click('[data-k="4"]'); m.click('#nx'); m.screenshot(path=SH+'/g_mob.png',full_page=True); ok('phone width',m.evaluate("document.documentElement.scrollWidth<=innerWidth"))
finally: srv.terminate(); subprocess.run(['pkill','postgrest'])
print(n,'checks. problems:',errs)
