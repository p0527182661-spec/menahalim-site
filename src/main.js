// מצב צפייה של מנהל המערכת: {r: inspector | head | principal, g: קבוצה}. ההרשאות עצמן מצומצמות במסד, לפי הכותרת x-view-as
const VIEWER = "00000000-0000-0000-0000-000000000000", VIEW_OK = /\/rpc\/app_(whoami|live_board|past_presenters)\b/;
let VIEW = null; try { VIEW = JSON.parse(sessionStorage.getItem("mm-view")); } catch { }
const vfetch = (u, o = {}) => {
  const s = String(u && u.url || u), m = (o.method || "GET").toUpperCase(); if (!VIEW || s.includes("/auth/v1/")) return fetch(u, o);
  if (!/^(GET|HEAD)$/.test(m) && !VIEW_OK.test(s)) return Promise.resolve(new Response(JSON.stringify({ code: "VIEW", message: "view_only", error: ERR.view_only }), { status: 403, headers: { "content-type": "application/json" } }));
  const H = new Headers(o.headers); if (s.includes("/rest/v1/")) H.set("x-view-as", VIEW.r === "inspector" ? VIEW.r : VIEW.r + ":" + VIEW.g); return fetch(u, { ...o, headers: H });
};
function setView(x) { if (Rec.on) return toast("ההקלטה פועלת. עוצרים אותה לפני שעוברים למצב צפייה", true); try { x ? sessionStorage.setItem("mm-view", JSON.stringify(x)) : sessionStorage.removeItem("mm-view"); } catch { return toast("הדפדפן אינו מאפשר לעבור למצב צפייה", true); } location.hash = ""; location.reload(); }
const VIEWS = { inspector: ["מפקח", "כל הקבוצות, הלוח החי, המליאה וניהול המפגשים"], head: ["ראש ח'", "חדר הקבוצה שלו, מרחב הבחירה ודוח הנוכחות"], principal: ["מנהל רגיל", "מסקנות מאושרות, הקבוצה שלו והמשחקים"] };
const sb = supabase.createClient(CFG.url, CFG.key, { auth: { storageKey: "mm-auth" }, global: { fetch: vfetch } });
// הכפתור "הצעה לשיפור" והלשונית שלו כבויים בינתיים, לבקשת עורך האתר. להחזרה: true
const SUGGEST = false;
let ME = null, P = {}, SET = {}, leave = null, navId = 0;
const nm = id => { const p = P[id]; return p ? [p.title, p.first_name, p.last_name].filter(Boolean).join(" ") : ""; };
const leads = s => VIEW ? VIEW.r === "head" && s.group_id === VIEW.g : s.leader_id === ME.id;
const isAdmin = () => ME.role === "admin", isStaff = () => ME.role !== "principal";
const mailOf = phone => phone + "@u.merhav-menahalim.pages.dev";
const cleanPhone = s => { s = String(s ?? "").trim(); if (/^[\d.]+e\+?\d+$/i.test(s)) s = String(Math.round(Number(s))); s = s.replace(/\D/g, "").replace(/^00/, "").replace(/^972/, "0").replace(/^00/, "0"); return /^[2-9]\d{7,8}$/.test(s) ? "0" + s : s; };
// מי שמדביק את כל ההודעה, או קוד עם רווחים, ייכנס בכל זאת: לוקחים את 8 הספרות האחרונות
const onlyCode = s => { s = String(s ?? "").trim(); const d = s.replace(/\D/g, ""); return d.length >= 8 ? d.slice(-8) : s; };
const okPhone = s => /^0\d{8,9}$/.test(s);

async function boot() {
  const tok = (location.hash.match(/^#setup=([\w-]{20,})$/) || [])[1]; if (tok) return setupPage(tok);
  const { data: { session } } = await sb.auth.getSession();
  if (session && Date.now() - store.get("login", 0) > T.limits.login_days * 864e5) { await sb.auth.signOut({ scope: "local" }); return loginPage("עברו 30 יום מהכניסה האחרונה. היכנסו שוב"); }
  if (!session) return loginPage();
  try { await loadMe(session.user.id); } catch (e) {
    const c = store.get("me", null);
    if (!VIEW && isNet(e) && c && c.uid === session.user.id) { ME = c.ME; P = c.P; SET = c.SET; }
    else { console.error(e); $("#app").innerHTML = val(h`<div class="boot"><p>${heErr(e)}</p><button class="btn main" data-reload>לנסות שוב</button></div>`); return; }
  }
  if (!ME) { await sb.auth.signOut({ scope: "local" }); return loginPage("הכניסה שלכם אינה פעילה. פנו למנהל המערכת"); }
  shell(); route();
}
async function loadMe(u) {
  const mine = await q(sb.rpc("app_whoami"));
  if (VIEW && mine !== VIEWER) { VIEW = null; try { sessionStorage.removeItem("mm-view"); } catch { } return loadMe(u); }
  if (!mine) { ME = null; return; }
  const [ps, gm, gs, st] = await Promise.all([q(sb.from("profiles").select("id,title,first_name,last_name,institution,city,role,active")), q(sb.from("group_members").select("*").is("valid_to", null)), q(sb.from("groups").select("*").order("position")), q(sb.from("settings").select("*"))]);
  P = Object.fromEntries(ps.map(p => [p.id, p])); SET = Object.fromEntries(st.map(s => [s.key, s.value]));
  ME = { ...P[mine], groups: gs, members: gm, head: gm.some(m => m.profile_id === mine && m.role === "head") };
  if (VIEW) { const role = VIEW.r === "inspector" ? "inspector" : "principal", x = { id: VIEWER, title: "", first_name: VIEWS[VIEW.r][0], last_name: "(צפייה)", institution: "", city: "", role, active: true }; if (role === "principal" && !gs.some(g => g.id === VIEW.g)) return setView(null);
    P[VIEWER] = x; ME = { ...x, groups: gs, members: role === "principal" ? [...gm, { group_id: VIEW.g, profile_id: VIEWER, role: VIEW.r === "head" ? "head" : "member", valid_to: null }] : gm, head: VIEW.r === "head" }; return; }
  store.set("me", { uid: u, ME, P, SET });
}
function loginPage(msg) {
  $("#app").innerHTML = val(h`<main class="login"><form class="card" id="lf"><img src="logo.webp" alt="משרד החינוך, מחוז חרדי">
    <h1>${T.site.name}</h1><p class="sub">${T.site.tagline}</p>${msg && h`<p class="note">${msg}</p>`}
    <label>מספר טלפון<input name="phone" inputmode="tel" autocomplete="username" dir="ltr" required></label>
    <label>קוד אישי<input name="code" type="password" inputmode="numeric" autocomplete="current-password" dir="ltr" required></label>
    <p class="err" id="le" role="alert"></p><button class="btn main big">כניסה</button></form></main>`);
  $("#lf").onsubmit = async e => { e.preventDefault(); const b = $("button", e.target), f = e.target; b.disabled = true; $("#le").textContent = "";
    const { error } = await sb.auth.signInWithPassword({ email: mailOf(cleanPhone(f.phone.value)), password: onlyCode(f.code.value) });
    b.disabled = false;
    if (error) { $("#le").textContent = isNet(error) ? heErr(error) : error.status === 429 ? "היו יותר מדי ניסיונות. המתינו כמה דקות ונסו שוב" : T.texts.login_failed; return; }
    store.set("login", Date.now()); boot(); };
}
function setupPage(tok) {
  $("#app").innerHTML = val(h`<main class="login"><form class="card" id="sf"><img src="logo.webp" alt=""><h1>הגדרת מנהל המערכת</h1><p class="sub">הדף הזה נפתח פעם אחת בלבד.</p>
    <label>תואר<input name="title" placeholder="אפשר להשאיר ריק"></label><label>שם פרטי<input name="first_name" required></label><label>שם משפחה<input name="last_name" required></label>
    <label>מספר טלפון<input name="phone" inputmode="tel" dir="ltr" required></label><p class="err" id="le" role="alert"></p><button class="btn main big">יצירת הכניסה שלי</button></form></main>`);
  $("#sf").onsubmit = e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); f.phone = cleanPhone(f.phone);
    if (!okPhone(f.phone)) { $("#le").textContent = "מספר הטלפון אינו תקין"; return; }
    busy($("button", e.target), async () => { const r = await fn({ action: "setup", token: tok, ...f }); history.replaceState(null, "", location.pathname);
      codeBox([{ name: f.first_name + " " + f.last_name, phone: f.phone, code: r.code }], () => boot()); }); };
}
async function fn(body, name = "admin-users") { const { data, error } = await sb.functions.invoke(name, { body }); if (error) { let m; try { m = (await error.context.json()).error; } catch { } throw m ? { code: "FN", message: m, he: m } : error; } return data; }
const _he = heErr; heErr = e => e && e.he ? e.he : _he(e);
function codeBox(list, after) {
  const line = x => `שלום ${x.name}, זו הכניסה שלך לאתר "${T.site.name}": ${location.origin}\nטלפון: ${x.phone}\nקוד אישי: ${x.code}`;
  const m = modal(h`<h2>${list.length > 1 ? "קודים אישיים" : "קוד אישי"}</h2><p class="note">הקוד מוצג עכשיו בלבד, ואינו נשמר באתר. אם הלך לאיבוד, מנפיקים קוד חדש.</p>
    <div class="scroll"><table><thead><tr><th>שם</th><th>טלפון</th><th>קוד</th><th></th></tr></thead><tbody>${list.map((x, i) => h`<tr><td>${x.name}</td><td dir="ltr">${x.phone}</td><td class="code" dir="ltr">${x.code}</td><td><button class="btn sm main" data-k8="${i}">העתקת הקוד</button> <button class="btn sm" data-c="${i}">העתקת הודעה לשליחה</button></td></tr>`)}</tbody></table></div>
    <div class="row end"><button class="btn" data-print>הדפסה</button><button class="btn main" data-x>שמרתי, אפשר לסגור</button></div>`, { sticky: true, wide: true, onclose: after });
  $$("[data-k8]", m.el).forEach(b => b.onclick = () => copy(list[b.dataset.k8].code));
  $$("[data-c]", m.el).forEach(b => b.onclick = () => copy(line(list[b.dataset.c])));
}
const NAV = () => [["", "דף הבית"], isStaff() && ["board", "לוח מפגש חי"], isStaff() && ["plenary", "מסך מליאה"], ["past", "מפגשים קודמים"], ["games", "משחקים"], (isStaff() || ME.head) && ["bank", "מרחב הבחירה"], (isStaff() || ME.head) && ["reports", "דוח נוכחות"], isStaff() && ["meetings", "ניהול מפגשים"], isAdmin() && ["people", "מנהלים וקבוצות"], isAdmin() && ["settings", "הגדרות וגיבוי"], SUGGEST && isStaff() && ["ideas", "הצעות לשיפור"]].filter(Boolean);
function shell() {
  $("#app").innerHTML = val(h`<header class="top"><div class="wrap"><a class="brand" href="#/"><span class="lg"><img src="logo.webp" alt=""></span><span><b>${T.site.name}</b><small>${T.site.tagline}</small></span></a>
    <div class="who"><span>${nm(ME.id)}</span><span class="net" id="net"></span>${SUGGEST && h`<button class="btn sm ghost" id="sug">${T.buttons.suggest}</button>`}${isAdmin() && h`<button class="btn sm ghost" id="va">צפייה בתור...</button>`}<button class="btn sm ghost" id="out">יציאה</button></div></div>
    <nav class="wrap" aria-label="תפריט ראשי">${NAV().map(([k, t]) => h`<a href="#/${k}" data-nav="${k}">${t}</a>`)}</nav></header>
    ${VIEW && h`<div class="vbar" role="status"><div class="wrap"><b>מצב צפייה: ${VIEWS[VIEW.r][0]}</b>${VIEW.r !== "inspector" && h`<select id="vg" aria-label="הקבוצה">${ME.groups.filter(g => g.active).map(g => h`<option value="${g.id}" ${new Raw(g.id === VIEW.g ? "selected" : "")}>${g.name}</option>`)}</select>`}<span>רואים בדיוק מה שהוא רואה. שום דבר לא נשמר.</span><button class="btn sm" id="vx">חזרה למנהל המערכת</button></div></div>`}
    <main class="wrap" id="v" tabindex="-1"></main>`);
  if ($("#va")) $("#va").onclick = viewAs; if ($("#vx")) $("#vx").onclick = () => setView(null); if ($("#vg")) $("#vg").onchange = e => setView({ r: VIEW.r, g: e.target.value });
  $("#out").onclick = async () => { if (Rec.on) return toast("ההקלטה פועלת. עוצרים אותה בחדר הקבוצה לפני היציאה", true); if (await ask("לצאת מהאתר במחשב הזה?", "יציאה")) { await sb.auth.signOut({ scope: "local" }); store.del("me"); store.del("login"); location.hash = ""; location.reload(); } };
  if ($("#sug")) $("#sug").onclick = suggest; net();
}
function viewAs() {
  const gs = ME.groups.filter(g => g.active);
  const m = modal(h`<h2>צפייה באתר בתור...</h2><p class="hint">האתר ייפתח כפי שהוא נראה לבעל התפקיד. במצב הזה אי אפשר לשנות דבר.</p>${gs.length > 0 && h`<label>קבוצה, לראש ח' ולמנהל רגיל<select id="vgs">${gs.map(g => h`<option value="${g.id}">${g.name}</option>`)}</select></label>`}<div class="src va">${Object.entries(VIEWS).map(([k, [t, d]]) => h`<button data-v="${k}" ${new Raw(k !== "inspector" && !gs.length ? "disabled" : "")}><b>${t}</b>${d}</button>`)}</div><div class="row end"><button class="btn" data-x>ביטול</button></div>`);
  $$("[data-v]", m.el).forEach(b => b.onclick = () => setView({ r: b.dataset.v, g: b.dataset.v === "inspector" ? null : $("#vgs").value }));
}
// במצב צפייה חדר הקבוצה מוצג כפי שהוא, והכפתורים שבו אינם פועלים
document.addEventListener("click", e => { if (VIEW && document.body.className.startsWith("p-room") && e.target.closest("#v button")) { e.preventDefault(); e.stopPropagation(); toast(ERR.view_only); } }, true);
const net = () => { const n = $("#net"); if (n) { n.textContent = navigator.onLine ? "" : "אין חיבור"; } };
addEventListener("online", net); addEventListener("offline", net);
const ROUTES = {};
async function route() {
  if (!ME) return; if (leave) { try { leave(); } catch { } leave = null; }
  const [k = "", ...a] = location.hash.replace(/^#\/?/, "").split("/"), v = $("#v"), my = ++navId; if (!v) return;
  const allowed = NAV().some(n => n[0] === k) || ["room", "guide"].includes(k);
  $$("[data-nav]").forEach(x => { x.classList.toggle("on", x.dataset.nav === k); x.dataset.nav === k ? x.setAttribute("aria-current", "page") : x.removeAttribute("aria-current"); });
  document.body.className = "p-" + (k || "home");
  if (!allowed || !ROUTES[k]) { v.innerHTML = val(h`<p class="empty">הדף לא נמצא, או שאין לכם הרשאה לראות אותו. <a href="#/">לדף הבית</a></p>`); return; }
  v.innerHTML = '<p class="empty">טוען...</p>';
  try { await ROUTES[k](v, a, () => my === navId); } catch (e) { console.error(e); if (my === navId) { v.innerHTML = val(h`<p class="empty">${heErr(e)}</p><p class="center"><button class="btn" id="again">לנסות שוב</button></p>`); $("#again").onclick = route; } }
}
addEventListener("hashchange", () => /^#setup=/.test(location.hash) ? boot() : route());
function suggest() {
  const m = modal(h`<h2>${T.buttons.suggest}</h2><form><label>מה כדאי לשנות או להוסיף?<textarea name="b" rows="4" required maxlength="2000"></textarea></label><p class="hint">${T.texts.free_text_hint} ההצעה נשלחת עם שמכם אל מנהל המערכת ואל המפקח.</p><div class="row end"><button type="button" class="btn" data-x>ביטול</button><button class="btn main">שליחה</button></div></form>`);
  $("form", m.el).onsubmit = e => { e.preventDefault(); const b = e.target.b.value.trim(); if (!b) return; busy($(".main", e.target), async () => { await q(sb.from("suggestions").insert({ profile_id: ME.id, screen: document.body.className.slice(2), body: b })); m.close(); toast("תודה, ההצעה נשלחה"); }); };
}
const stBadge = (k, s) => h`<span class="badge b-${s}">${T.statuses[k][s]}</span>`;
const meetTitle = m => h`${m.title}${m.kind === "trial" && h` <span class="badge">ניסיון</span>`}`;

ROUTES[""] = async (v, a, live) => {
  const [ms, ss] = await Promise.all([q(sb.from("meetings").select("*").order("meeting_date", { ascending: false }).limit(12)), q(sb.from("sessions").select("id,meeting_id,group_id,leader_id,status"))]); if (!live()) return;
  const g = Object.fromEntries(ME.groups.map(x => [x.id, x])), open = ms.filter(m => m.status === "open"), drafts = ms.filter(m => m.status === "draft").reverse(), next = drafts.find(m => m.meeting_date >= today());
  const mine = open.flatMap(m => ss.filter(s => s.meeting_id === m.id && leads(s)).map(s => ({ m, s })));
  v.innerHTML = val(h`<h1>שלום, ${nm(ME.id)}</h1>
    ${mine.map(({ m, s }) => h`<section class="card hero"><div><p class="eyebrow">המפגש פתוח</p><h2>${meetTitle(m)}</h2><p>${fmtDate(m.meeting_date)}${m.place && " · " + m.place}${m.topic && " · " + m.topic}</p><p>${g[s.group_id]?.name} · ${stBadge("session", s.status)}</p></div><a class="btn gold big" href="#/room/${s.id}">כניסה לחדר הקבוצה</a></section>`)}
    ${open.filter(m => isStaff() || !mine.some(x => x.m.id === m.id)).map(m => h`<section class="card"><p class="eyebrow">המפגש פתוח</p><h2>${meetTitle(m)}</h2><p>${fmtDate(m.meeting_date)}${m.place && " · " + m.place}</p>${isStaff() && h`<div class="row"><a class="btn main" href="#/board/${m.id}">לוח מפגש חי</a><a class="btn" href="#/plenary/${m.id}">מסך מליאה</a></div>`}</section>`)}
    ${next && h`<section class="card"><p class="eyebrow">המפגש הקרוב</p><h2>${meetTitle(next)}</h2><p>${fmtDate(next.meeting_date)}${next.place && " · " + next.place} · ${stBadge("meeting", next.status)}</p><a class="btn main" href="#/meetings/${next.id}">לפרטים ולפתיחה</a></section>`}
    ${!open.length && !next && h`<section class="card"><h2>אין מפגש פתוח כרגע</h2><p>${isStaff() ? "אפשר ליצור מפגש חדש במסך ניהול מפגשים." : "כשהמפגש ייפתח, חדר הקבוצה יופיע כאן."}</p>${isStaff() && h`<a class="btn main" href="#/meetings/new">מפגש חדש</a>`}</section>`}
    <div class="tiles"><a class="card" href="#/past"><h3>מפגשים קודמים</h3><p>מסקנות הקבוצות, לפי מפגש ולפי קבוצה</p></a><a class="card" href="#/games"><h3>משחקים</h3><p>הפעלה על מסך אחד, קלפים להדפסה ודף למנחה</p></a>${(isStaff() || ME.head) && h`<a class="card" href="#/bank"><h3>מרחב הבחירה</h3><p>נקודות לשיח, לפי תחומים</p></a><a class="card" href="#/guide"><h3>דף הדרכה לראש ח'</h3><p>כל המהלך בעמוד אחד, להדפסה</p></a>`}</div>`);
};
ROUTES.guide = async v => { v.innerHTML = val(h`<article class="card sheet"><h1>דף הדרכה לראש ח'</h1><ol class="guide">
  <li><b>נכנסים:</b> טלפון וקוד אישי, ואז "כניסה לחדר הקבוצה". מומלץ מחשב נייד בדפדפן Chrome או Edge, מחובר לחשמל.</li>
  <li><b>נוכחות:</b> מסמנים לכל אחד נוכח או נעדר. אפשר להוסיף אורח, ולתקן עד שהמפגש נסגר.</li>
  <li><b>מה קרה מאז:</b> קוראים את המסקנות מהמפגש הקודם, ושואלים מה קרה בינתיים.</li>
  <li><b>אתגר:</b> ${T.stages.map(s => `${s.name} (${s.minutes} דקות)`).join(", ")}. השעון מזכיר, אבל עוברים שלב רק כשלוחצים "לשלב הבא".</li>
  <li><b>בחקר</b> שואלים בלבד. <b>בסבב</b> כל אחד נותן תובנה או עצה אחת.</li>
  <li><b>בסיכום</b> רושמים מה המציג לוקח, ובוחרים "אתגר נוסף" או "סיום הדיון".</li>
  <li><b>הקלטה, אם הופעלה למפגש:</b> מקריאים את ההודעה, מסמנים שהודעתם, עושים בדיקת קול ומתחילים. לא סוגרים את המחשב ואת הדפדפן. אפשר לעצור בכל רגע, ואפשר לקיים את הדיון גם בלי הקלטה.</li>
  <li><b>מסקנות:</b> אחרי דיון מוקלט מופיעות הצעות. קוראים, מתקנים ומוחקים. אפשר גם לכתוב לבד. מומלץ 3 עד 5 מסקנות, ובסוף לוחצים "אישור ושליחה למליאה". בלי האישור הן אינן מוצגות.</li>
  <li><b>אין אינטרנט?</b> ממשיכים כרגיל. הכול נשמר במחשב ונשלח כשהחיבור חוזר. לא סוגרים את הדף עד שמופיע "נשמר".</li>
  <li><b>פרטיות:</b> בלי שמות של תלמידים, אנשי צוות או הורים, ובלי פרטים מזהים.</li></ol></article><p class="center noprint"><button class="btn main" data-print>הדפסה</button></p>`); };
document.addEventListener("click", e => { if (e.target.closest("[data-print]")) print(); if (e.target.closest("[data-reload]")) location.reload(); });
