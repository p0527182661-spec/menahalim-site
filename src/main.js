// מצב צפייה של מנהל המערכת: {r: inspector | head | principal, g: קבוצה}. ההרשאות עצמן מצומצמות במסד, לפי הכותרת x-view-as
const VIEWER = "00000000-0000-0000-0000-000000000000", VIEW_OK = /\/rpc\/app_(whoami|live_board|past_presenters|next_meeting|notice|upcoming|help_phones|feedback_due|news|counters|rsvp_counts|poll|poll_results|card_phones)\b/;
let VIEW = null; try { VIEW = JSON.parse(sessionStorage.getItem("mm-view")); } catch { }
const vfetch = (u, o = {}) => {
  const s = String(u && u.url || u), m = (o.method || "GET").toUpperCase(); if (s.includes("/rpc/app_usage_track")) o = { ...o, keepalive: true }; if (!VIEW || s.includes("/auth/v1/")) return fetch(u, o);
  if (!/^(GET|HEAD)$/.test(m) && !VIEW_OK.test(s)) return Promise.resolve(new Response(JSON.stringify({ code: "VIEW", message: "view_only", error: ERR.view_only }), { status: 403, headers: { "content-type": "application/json" } }));
  const H = new Headers(o.headers); if (s.includes("/rest/v1/")) H.set("x-view-as", VIEW.r === "inspector" ? VIEW.r : VIEW.r + ":" + VIEW.g); return fetch(u, { ...o, headers: H });
};
function setView(x) { if (Rec.on) return toast("ההקלטה פועלת. עוצרים אותה לפני שעוברים למצב צפייה", true); try { x ? sessionStorage.setItem("mm-view", JSON.stringify(x)) : sessionStorage.removeItem("mm-view"); } catch { return toast("הדפדפן אינו מאפשר לעבור למצב צפייה", true); } location.hash = ""; location.reload(); }
const VIEWS = { inspector: ["מפקח", "כל הקבוצות, הלוח החי, המליאה וניהול המפגשים"], head: ["מנהל חץ", "חדר הקבוצה שלו, מרחב הבחירה ודוח הנוכחות"], principal: ["מנהל רגיל", "מסקנות מאושרות, הקבוצה שלו והמשחקים"] };
const sb = supabase.createClient(CFG.url, CFG.key, { auth: { storageKey: "mm-auth" }, global: { fetch: vfetch } });
// הכפתור "הצעה לשיפור" והלשונית שלו כבויים בינתיים, לבקשת עורך האתר. להחזרה: true
const SUGGEST = false;
let ME = null, P = {}, SET = {}, leave = null, navId = 0;
const nm = id => { const p = P[id]; return p ? [p.title, p.first_name, p.last_name].filter(Boolean).join(" ") : ""; };
const leads = s => VIEW ? VIEW.r === "head" && s.group_id === VIEW.g : s.leader_id === ME.id;
const isAdmin = () => ME.role === "admin", isStaff = () => ME.role !== "principal";
// מבנה האתר: מסך פתיחה עם שני חלקים. home: מי רואה את "בית המנהלים" (admin, staff, all). stages: שלבי הדיון בחדר
const SITE = () => ({ split: true, home: "staff", stages: false, insp: true, ...(SET.site || {}) }), split = () => SITE().split, simple = () => split() && !SITE().stages;
const hasHome = () => !split() || isAdmin() || SITE().home === "all" || (SITE().home === "staff" && isStaff());
const WORK = ["work", "room", "practice", "guide", "meetings", "reports", "report"], HK = () => split() ? "home" : "";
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
    store.set("login", Date.now()); utLogin(); boot(); };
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
// סמלים פשוטים לתפריט, קווים בלבד
const ICON = { usage: "M4 20V10M10 20V4M16 20v-7M22 20H2", meet: "M4 4h16v16H4zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M7 17c.5-2.500 2-3.500 5-3.500s4.500 1 5 3.500", welcome: "M4 21V9l8-6 8 6v12M9 21v-7h6v7", wins: "M12 3l2.6 5.6 6 .7-4.5 4.1 1.3 6-5.4-3.1-5.4 3.1 1.3-6L3.4 9.3l6-.7z", mine: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21c0-5 3-7 8-7s8 2 8 7", year: "M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6", practice: "M8 5v14l11-7z", help: "M3 5h12v8H8l-5 4zM18 9h3v11l-4-3h-6v-2", "": "M3 11 12 4l9 7M5 10v10h14V10M10 20v-6h4v6", board: "M4 5h16v11H4zM8 20h8M12 16v4M8 12l3-3 2 2 3-4", plenary: "M3 4h18v12H3zM12 16v4M8 20h8M7 8h10M7 11h6", meetings: "M4 6h16v14H4zM4 10h16M8 3v5M16 3v5", reports: "M5 3h14v18H5zM8 8h8M8 12h8M8 16h5", past: "M12 4a8 8 0 1 0 8 8M12 8v4l3 2M20 4v5h-5", insights: "M9 18h6M10 21h4M7 14a6 6 0 1 1 10 0l-1 2H8z", bank: "M4 5c3-1 6-1 8 1 2-2 5-2 8-1v13c-3-1-6-1-8 1-2-2-5-2-8-1zM12 6v13", games: "M4 6h10v14H4zM10 6V3h10v14h-6", people: "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6M3 20c0-4 2-6 6-6s6 2 6 6M16 5a3 3 0 0 1 0 6M18 14c2 1 3 3 3 6", settings: "M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6h4V4zM6 14v6h4v-6z", ideas: "M4 5h16v11H9l-5 4z" };
const icon = k => new Raw(`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[k] || ""}"/></svg>`);
const NAVG = () => !hasHome() ? [["", [["", "חדר הסדנאות"]]]] : [["", [split() && ["", "מסך הפתיחה"], [HK(), "דף הבית"], ["mine", "הדף שלי"]]],
  ["המפגש", [isStaff() && ["board", "לוח מפגש חי"], isStaff() && ["welcome", "מסך פתיחה"], isStaff() && ["plenary", "מסך מליאה"], !split() && isStaff() && ["meetings", "ניהול מפגשים"], !split() && (isStaff() || ME.head) && ["reports", "דוח נוכחות"], isStaff() && ["year", "מבט שנתי"], !split() && (isStaff() || ME.head) && ["practice", "חדר תרגול"]]],
  ["הידע", [["past", "מפגשים קודמים"], ["insights", "מאגר תובנות"], ["meet", "הכירו את המנהלים"], ["help", "עזרה הדדית"], ["wins", "הצלחות ושאלת השבוע"], (isStaff() || ME.head) && ["bank", "מרחב הבחירה"], ["games", "משחקים"]]],
  ["ניהול", [isAdmin() && ["people", "מנהלים וקבוצות"], isAdmin() && ["usage", "נתוני שימוש"], isAdmin() && ["settings", "הגדרות וגיבוי"], SUGGEST && isStaff() && ["ideas", "הצעות לשיפור"]]]].map(([t, L]) => [t, L.filter(Boolean)]).filter(x => x[1].length);
const NAV = () => NAVG().flatMap(x => x[1]);
function shell() {
  $("#app").innerHTML = val(h`<header class="top"><div class="bar"><button class="menu" id="mn" aria-label="תפריט" aria-expanded="false" aria-controls="side"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button><a class="brand" href="#/"><span class="lg"><img src="logo.webp" alt=""></span><span><b>${T.site.name}</b><small>${T.site.tagline}</small></span></a>
    <div class="who"><span class="me">${nm(ME.id)}</span><span class="net" id="net"></span>${SUGGEST && h`<button class="btn sm ghost" id="sug">${T.buttons.suggest}</button>`}${isAdmin() && h`<button class="btn sm ghost" id="va">צפייה בתור...</button>`}<button class="btn sm ghost" id="out">יציאה</button></div></div>${creditBar()}</header>
    ${VIEW && h`<div class="vbar" role="status"><div class="wrap"><b>מצב צפייה: ${VIEWS[VIEW.r][0]}</b>${VIEW.r !== "inspector" && h`<select id="vg" aria-label="הקבוצה">${ME.groups.filter(g => g.active).map(g => h`<option value="${g.id}" ${new Raw(g.id === VIEW.g ? "selected" : "")}>${g.name}</option>`)}</select>`}<span>רואים בדיוק מה שהוא רואה. שום דבר לא נשמר.</span><button class="btn sm" id="vx">חזרה למנהל המערכת</button></div></div>`}
    <div class="shell"><nav id="side" aria-label="תפריט ראשי">${NAVG().map(([t, L]) => h`${t && h`<p>${t}</p>`}${L.map(([k, n]) => h`<a href="#/${k}" data-nav="${k}">${icon(k)}${n}</a>`)}`)}</nav><div class="veil" id="veil"></div><main class="wrap" id="v" tabindex="-1"></main></div><footer class="ufoot noprint">מערכת האתר מנטרת את נתוני השימוש לצורך שיפור האתר. <button class="lnk" id="ufi">פרטים</button></footer>`); $("#ufi").onclick = () => modal(h`<h2>נתוני השימוש באתר</h2><p>${UT_NOTE}</p><div class="row end"><button class="btn main" data-x>סגירה</button></div>`);
  const menu = on => { document.body.classList.toggle("open", on); $("#mn").setAttribute("aria-expanded", on); }; $("#mn").onclick = () => menu(!document.body.classList.contains("open")); $("#veil").onclick = () => menu(false); $("#side").onclick = e => { if (e.target.closest("a")) menu(false); };
  if ($("#va")) $("#va").onclick = viewAs; if ($("#vx")) $("#vx").onclick = () => setView(null); if ($("#vg")) $("#vg").onchange = e => setView({ r: VIEW.r, g: e.target.value });
  $("#out").onclick = async () => { if (Rec.on) return toast("ההקלטה פועלת. עוצרים אותה בחדר הקבוצה לפני היציאה", true); if (await ask("לצאת מהאתר במחשב הזה?", "יציאה")) { await utBye(); await sb.auth.signOut({ scope: "local" }); store.del("me"); store.del("login"); location.hash = ""; location.reload(); } };
  if ($("#sug")) $("#sug").onclick = suggest; net();
}
function viewAs() {
  const gs = ME.groups.filter(g => g.active);
  const m = modal(h`<h2>צפייה באתר בתור...</h2><p class="hint">האתר ייפתח כפי שהוא נראה לבעל התפקיד. במצב הזה אי אפשר לשנות דבר.</p>${gs.length > 0 && h`<label>קבוצה, למנהל חץ ולמנהל רגיל<select id="vgs">${gs.map(g => h`<option value="${g.id}">${g.name}</option>`)}</select></label>`}<div class="src va">${Object.entries(VIEWS).map(([k, [t, d]]) => h`<button data-v="${k}" ${new Raw(k !== "inspector" && !gs.length ? "disabled" : "")}><b>${t}</b>${d}</button>`)}</div><div class="row end"><button class="btn" data-x>ביטול</button></div>`);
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
  const allowed = NAV().some(n => n[0] === k) || ["room", "guide", "vote"].includes(k) || (["report", "summary"].includes(k) && isStaff()) || (split() && (k === "work" || (k === "meetings" && isStaff()) || (["reports", "practice"].includes(k) && (isStaff() || ME.head))));
  $$("[data-nav]").forEach(x => { x.classList.toggle("on", x.dataset.nav === k); x.dataset.nav === k ? x.setAttribute("aria-current", "page") : x.removeAttribute("aria-current"); });
  document.body.className = "p-" + (k || (!split() ? "home" : hasHome() ? "front" : "work")) + (split() && (!k || WORK.includes(k) || !hasHome()) ? " clean" : "");
  if (!allowed || !ROUTES[k]) { v.innerHTML = val(h`<p class="empty">הדף לא נמצא, או שאין לכם הרשאה לראות אותו. <a href="#/">לדף הבית</a></p>`); return; }
  v.innerHTML = '<p class="empty">טוען...</p>';
  clearTimeout(route.t); if (!route.q) v.classList.add("enter"); route.q = false; route.t = setTimeout(() => v.classList.remove("enter"), 1800);
  utPage(k);
  try { await ROUTES[k](v, a, () => my === navId); } catch (e) { console.error(e); if (my === navId) { v.innerHTML = val(h`<p class="empty">${heErr(e)}</p><p class="center"><button class="btn" id="again">לנסות שוב</button></p>`); $("#again").onclick = route; } }
}
addEventListener("hashchange", () => /^#setup=/.test(location.hash) ? boot() : route());
function suggest() {
  const m = modal(h`<h2>${T.buttons.suggest}</h2><form><label>מה כדאי לשנות או להוסיף?<textarea name="b" rows="4" required maxlength="2000"></textarea></label><p class="hint">${T.texts.free_text_hint} ההצעה נשלחת עם שמכם אל מנהל המערכת ואל המפקח.</p><div class="row end"><button type="button" class="btn" data-x>ביטול</button><button class="btn main">שליחה</button></div></form>`);
  $("form", m.el).onsubmit = e => { e.preventDefault(); const b = e.target.b.value.trim(); if (!b) return; busy($(".main", e.target), async () => { await q(sb.from("suggestions").insert({ profile_id: ME.id, screen: document.body.className.slice(2), body: b })); m.close(); toast("תודה, ההצעה נשלחה"); }); };
}
const stBadge = (k, s) => h`<span class="badge b-${s}">${T.statuses[k][s]}</span>`;
const meetTitle = m => h`${m.title}${m.kind === "trial" && h` <span class="badge">ניסיון</span>`}`;

// סדר היום: שורה לכל פריט, ובתחילתה שעה
const agendaOf = s => String(s || "").split("\n").map(x => x.trim()).filter(Boolean).map(x => { const r = x.match(/^(\d{1,2}):(\d{2})\s*-?\s*(.*)$/); return r ? { t: +r[1] * 60 + +r[2], h: r[1] + ":" + r[2], x: r[3] } : { t: null, h: "", x }; });
const nowMin = () => { const [a, b] = new Date().toLocaleTimeString("en-GB", { timeZone: "Asia/Jerusalem", hour: "2-digit", minute: "2-digit" }).split(":"); return a * 60 + +b; };
function agendaView(m) { const L = agendaOf(m.agenda); if (!L.length) return false; const n = m.meeting_date === today() ? nowMin() : -1, cur = L.reduce((a, x, i) => x.t != null && x.t <= n ? i : a, -1); return h`<ol class="agenda">${L.map((x, i) => h`<li class="${i === cur ? "on" : ""}"><b dir="ltr">${x.h}</b><span>${x.x}</span>${i === cur && h`<em>עכשיו</em>`}</li>`)}</ol>`; }
const daysTo = d => Math.round((Date.parse(d + "T12:00:00Z") - Date.parse(today() + "T12:00:00Z")) / 864e5);
const ilTime = (d, t) => { const u = Date.parse(`${d}T${(t || "00:00").slice(0, 5)}:00Z`); return new Date(u - (Date.parse(new Date(u).toLocaleString("sv-SE", { timeZone: "Asia/Jerusalem" }).replace(" ", "T") + "Z") - u)).toISOString(); };
const inDays = n => n === 0 ? "היום" : n === 1 ? "מחר" : n === 2 ? "בעוד יומיים" : `בעוד ${n} ימים`;
const dayNo = () => Math.floor(Date.parse(today() + "T12:00:00Z") / 864e5);
const allConclusions = async () => {
  const ms = await q(sb.from("meetings").select("id,title,meeting_date,topic").eq("kind", "regular").neq("status", "draft").order("meeting_date", { ascending: false })); if (!ms.length) return { ms, L: [] };
  const ss = await q(sb.from("sessions").select("id,meeting_id,group_id").eq("status", "done").in("meeting_id", ms.map(m => m.id))), L = [];
  for (let i = 0; i < ss.length; i += 100) for (let p = 0; ; p += 1000) { const d = await q(sb.from("conclusions").select("id,body,position,session_id").eq("status", "approved").in("session_id", ss.slice(i, i + 100).map(s => s.id)).order("id").range(p, p + 999)); L.push(...d); if (d.length < 1000) break; }
  const S = Object.fromEntries(ss.map(s => [s.id, s])), at = Object.fromEntries(ms.map((m, i) => [m.id, i])), gi = id => ME.groups.findIndex(g => g.id === id);
  return { ms, L: L.map(c => { const s = S[c.session_id]; return { ...c, m: ms[at[s.meeting_id]], gid: s.group_id, g: ME.groups[gi(s.group_id)]?.name || "" }; }).sort((a, b) => at[a.m.id] - at[b.m.id] || gi(a.gid) - gi(b.gid) || a.position - b.position) };
};
const homeTiles = Q => { const st = isStaff() || ME.head, L = [st && ["practice", "חדר תרגול", "בלי שיישמר דבר"], ["wins", "הצלחות קטנות", "ושאלת השבוע"], ["meet", "הכירו את המנהלים", Q.card ? "ובמה אפשר להתייעץ" : "הכרטיס שלך עוד ריק"], ["help", "עזרה הדדית", "מבקשים ומציעים עצה"], ["past", "מפגשים קודמים", "המסקנות של כל קבוצה"], ["insights", "מאגר תובנות", "חיפוש בכל המסקנות"], ["games", "משחקים", "לשחק ולהדפיס קלפים"], st && ["bank", "מרחב הבחירה", "נקודות מוכנות לשיח"], st && ["guide", "דף הדרכה למנהל חץ", "עמוד אחד להדפסה", "reports"]].filter(Boolean); const x = (k, t, d) => h`${icon(k)}<span><b>${t}</b><small>${d}</small></span>`; return h`<div class="tiles tl" style="--n:${Math.ceil((L.length + 1) / 2)}">${L.map(([k, t, d, i]) => h`<a class="card" href="#/${k}">${x(i || k, t, d)}</a>`)}<button class="card" id="trg">${x("welcome", "סיור קצר באתר", "כל מה שיש כאן")}</button></div>`; };
ROUTES[""] = (v, a, live) => !split() ? ROUTES.home(v, a, live) : hasHome() ? frontPage(v) : ROUTES.work(v, [], live);
ROUTES.home = async (v, a, live) => {
  const [ms, ss, ups, C, cost, fbd, hp, V, E, Q] = await Promise.all([q(sb.from("meetings").select("*").eq("status", "open").order("meeting_date")), q(sb.from("sessions").select("id,meeting_id,group_id,leader_id,status")), rpc("app_upcoming"), allConclusions(), isAdmin() ? rpc("app_costs").catch(() => []) : [], rpc("app_feedback_due"), q(sb.from("help_posts").select("id,kind,domain,body,profile_id").eq("status", "open").order("created_at", { ascending: false }).limit(3)), livelyData(), eventsData(), meetData()]); if (!live()) return;
  const g = Object.fromEntries(ME.groups.map(x => [x.id, x])), mine = ms.flatMap(m => ss.filter(s => s.meeting_id === m.id && leads(s)).map(s => ({ m, s })));
  // מפגש שכבר נפתח ומועדו עוד לא עבר נשאר במשבצת השעון, כדי שמבנה הדף לא ישתנה
  const op = ups[0] ? null : ms.find(m => m.meeting_date > today() || (m.meeting_date === today() && !mine.some(x => x.m.id === m.id))), next = ups[0] || (op && { ...op, starts_at: ilTime(op.meeting_date, op.start_time) });
  const say = T.avot[dayNo() % T.avot.length], week = C.L.length ? C.L[Math.floor((dayNo() + 4) / 7) % C.L.length] : null, last = C.L.length ? C.L.filter(c => c.m.id === C.L[0].m.id) : [], tight = cost.filter(c => +c.amount > 0 && c.spent / c.amount >= .7);
  v.innerHTML = val(h`<div class="hrow"><header class="hello"><h1>${greet()}, ${nm(ME.id)}</h1><p>${hebDate()}${calGreet() && h` · <b>${calGreet()}</b>`}</p></header></div>
    ${E.G && E.G.body || isStaff() || V.N.length ? h`<div class="grow2">${greetCard(E.G)}${V.N.length ? newsBar(V.N) : h`<section class="news"><b>מה חדש</b><span>${op ? "המפגש נפתח: " + op.title : "אין עדכון חדש כרגע"}</span></section>`}</div>` : ""}<div class="homeg"><div class="hc">${mine.map(({ m, s }) => h`<section class="card hero"><div><p class="eyebrow">המפגש פתוח</p><h2>${meetTitle(m)}</h2><p>${fmtDate(m.meeting_date)}${m.place && " · " + m.place}${m.topic && " · " + m.topic}</p><p>${g[s.group_id]?.name} · ${stBadge("session", s.status)}</p></div><a class="btn gold big" href="#/room/${s.id}">כניסה לחדר הקבוצה</a>${agendaView(m)}</section>`)}${ms.filter(m => m !== op && (isStaff() || !mine.some(x => x.m.id === m.id))).map(m => h`<section class="card"><p class="eyebrow">המפגש פתוח</p><h2>${meetTitle(m)}</h2><p>${fmtDate(m.meeting_date)}${m.place && " · " + m.place}${m.topic && " · " + m.topic}</p>${isStaff() && h`<div class="row"><a class="btn main" href="#/board/${m.id}">לוח מפגש חי</a><a class="btn" href="#/plenary/${m.id}">מסך מליאה</a></div>`}${agendaView(m)}</section>`)}${next ? h`<section class="card next cdn">${cdBox(next)}<div class="cdt"><p class="eyebrow">${op ? "המפגש פתוח" : ups.length > 1 ? "המפגש הבא" : "המפגש הקרוב"}</p><h2>${op ? meetTitle(op) : next.title}</h2><p class="when">${new Date(next.meeting_date + "T12:00:00").toLocaleDateString("he-IL", { weekday: "long" })}, ${fmtDate(next.meeting_date)}${next.start_time && ` בשעה ${next.start_time.slice(0, 5)}`}${next.place && " · " + next.place}</p>${next.topic && h`<p>הנושא: ${next.topic}</p>`}${!op && rsvpBox(next, E)}${isStaff() && (op ? h`<div class="row"><a class="btn sm gold" href="#/board/${op.id}">לוח מפגש חי</a><a class="btn sm gold" href="#/plenary/${op.id}">מסך מליאה</a><a class="btn sm gold" href="#/meetings/${op.id}">לפרטים</a></div>` : h`<a class="btn sm gold" href="#/meetings/${next.id}">לפרטים ולפתיחה</a>`)}</div>${next.agenda && h`<details ${new Raw(next.meeting_date === today() ? "open" : "")}><summary>סדר היום</summary>${agendaView(next)}</details>`}${ups.length > 1 && h`<ul class="more">${ups.slice(1).map(u => h`<li><b>${u.title}</b> <span>${fmtDate(u.meeting_date)} · ${inDays(daysTo(u.meeting_date))}</span></li>`)}</ul>`}</section>` : !ms.length && h`<section class="card next"><div><p class="eyebrow">המפגש הקרוב</p><h2>המועד עוד לא נקבע</h2><p>${isStaff() ? "אפשר ליצור מפגש חדש, ולבחור אם להציג את המועד לכולם." : "כשייקבע מועד הוא יופיע כאן."}</p>${isStaff() && h`<a class="btn main" href="#/meetings/new">מפגש חדש</a>`}</div></section>`}</div>
      <div class="hc"><div id="pls"></div>${tight.map(c => h`<p class="note warnbox"><b>היתרה ב${c.kind === "stt" ? "תמלול" : "סיכומים"} מתקרבת לסוף.</b> לפי הערכת האתר נוצלו ${c.spent} מתוך ${c.amount} דולר. <a href="#/settings">לפרטים</a></p>`)}${fbd.map(f => h`<section class="card fbk"><div><h2>איך היה ${f.title}?</h2><p>שתי שאלות קצרות, חצי דקה. אפשר גם בעילום שם.</p></div><button class="btn gold big" id="fbb">למילוי המשוב</button></section>`)}${meetHome(Q)}<section class="card say"><p class="eyebrow">פתגם יומי</p><blockquote>${say[1]}</blockquote><p class="hint">${say[0]}</p></section></div></div>
    ${homeTiles(Q)}
    <div class="duo">${counters(V.K)}${qCard(V.W)}${V.L.length > 0 && h`<section class="winh"><div class="h-row"><h2>הצלחה קטנה</h2><a href="#/wins">לשתף גם</a></div><ul class="items">${V.L.map(w => winItem(w, V.C))}</ul></section>`}
    ${week && h`<section class="card week"><p class="eyebrow">תובנה שבועית</p><blockquote>${week.body}</blockquote><p class="hint">${week.g} · ${week.m.title} · <a href="#/insights">לכל התובנות</a></p></section>`}
    ${last.length > 0 && h`<section class="card"><div class="h-row"><h2>מהמפגש האחרון</h2><a href="#/past/${last[0].m.id}">לכל המסקנות</a></div><ul class="lastc">${ME.groups.filter(x => last.some(c => c.gid === x.id)).map(x => last.find(c => c.gid === x.id)).map(c => h`<li><b>${c.g}</b>${c.body}</li>`)}</ul></section>`}
    ${hp.length > 0 && h`<section class="card"><div class="h-row"><h2>עזרה הדדית</h2><a href="#/help">לכל הפניות</a></div><ul class="lastc">${hp.map(x => h`<li><b>${x.kind === "need" ? "מבקש עזרה" : "מציע עזרה"} · ${x.domain}</b>${x.body.length > 110 ? x.body.slice(0, 110) + "..." : x.body}</li>`)}</ul></section>`}</div>`);
  runCountdowns(); runNews(V.N); countUp(); const quiet = () => { route.q = true; return route(); }; bindQ(V.W, quiet); bindWins(V.C, quiet); bindRsvp(quiet); bindMeet(quiet); bindGreet(E.G, quiet); if (ms.length || ups.some(u => u.meeting_date === today())) watchPoll(live); $("#trg").onclick = () => tour(next, false); if (E.first && !tour.did) { tour.did = true; tour(next, true); } if ($("#fbb")) $("#fbb").onclick = () => feedbackDlg(fbd[0]);
};
ROUTES.guide = async v => { if (simple()) { v.innerHTML = val(h`${back("work", "לחדר הסדנאות")}<article class="card sheet"><h1>דף הדרכה למנהל חץ</h1><ol class="guide">
  <li><b>לפני שמתחילים:</b> מחשב נייד בדפדפן Chrome או Edge, מחובר לחשמל, במרכז השולחן. נכנסים עם הטלפון והקוד האישי, ולוחצים "כניסה לחדר".</li>
  <li><b>נוכחות:</b> מסמנים מי נמצא. אפשר להוסיף אורח, ולתקן עד שהסדנה נסגרת.</li>
  <li><b>הקלטה:</b> לוחצים "התחלת ההקלטה", מקריאים למשתתפים את ההודעה, ועושים בדיקת קול קצרה.</li>
  <li><b>השיחה:</b> מניחים את המחשב בצד ומדברים. אין צורך ללחוץ על דבר. לא סוגרים את המחשב ואת הדפדפן. אפשר לעצור את ההקלטה בכל רגע.</li>
  <li><b>מסקנות:</b> לוחצים "סיום השיחה". אחרי דקה בערך מופיעות הצעות מתוך ההקלטה. קוראים יחד, מתקנים, מוחקים ומאשרים. מומלץ 3 עד 5 מסקנות.</li>
  <li><b>אין הקלטה?</b> אפשר לקיים את השיחה בלעדיה, ולכתוב את המסקנות לבד.</li>
  <li><b>אין אינטרנט?</b> ממשיכים כרגיל. הכול נשמר במחשב ונשלח כשהחיבור חוזר. לא סוגרים את הדף עד שמופיע "נשמר".</li>
  <li><b>פרטיות:</b> בלי שמות של תלמידים, אנשי צוות או הורים, ובלי פרטים מזהים.</li></ol></article><p class="center noprint"><button class="btn main" data-print>הדפסה</button></p>`); return; } v.innerHTML = val(h`<article class="card sheet"><h1>דף הדרכה למנהל חץ</h1><ol class="guide">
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
