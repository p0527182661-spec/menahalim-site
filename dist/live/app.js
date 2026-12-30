"use strict";
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const val = v => v instanceof Raw ? v.s : Array.isArray(v) ? v.map(val).join("") : v === false || v == null ? "" : esc(v);
const h = (s, ...v) => new Raw(s.reduce((a, x, i) => a + x + (i < v.length ? val(v[i]) : ""), ""));
const uid = () => crypto.randomUUID ? crypto.randomUUID() : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, c => (+c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> +c / 4).toString(16));
const fmtDate = d => d ? new Date(d.length === 10 ? d + "T12:00:00" : d).toLocaleDateString("he-IL", { day: "numeric", month: "numeric", year: "numeric" }) : "";
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Jerusalem" });
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem("mm:" + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem("mm:" + k, JSON.stringify(v)); return true; } catch { return false; } }, del(k) { try { localStorage.removeItem("mm:" + k); } catch { } } };
let toastT;
function toast(m, bad) { const t = $("#toast"); t.textContent = m; t.className = "on" + (bad ? " bad" : ""); clearTimeout(toastT); toastT = setTimeout(() => t.className = "", bad ? 7000 : 3500); }
const ERR = {
  not_allowed: "אין לכם הרשאה לפעולה הזו", conclusions_count: "אפשר לאשר בין מסקנה אחת ל-5 מסקנות", only_admin_reopens: "רק מנהל המערכת יכול לפתוח מפגש שנסגר",
  illegal_session_transition: "מצב הדיון השתנה בינתיים. רעננו את הדף", illegal_meeting_transition: "מצב המפגש השתנה בינתיים. רעננו את הדף",
  audience_is_fixed: "אי אפשר לשנות את סוג הקבוצות אחרי שהמפגש נוצר", profiles_phone_key: "מספר הטלפון כבר רשום אצל אדם אחר", groups_name_key: "כבר יש קבוצה בשם הזה", profiles_phone_check: "מספר הטלפון אינו תקין" };
const isNet = e => !!e && (!e.code || /^PGRST30/.test(e.code)) && (!navigator.onLine || /fetch|network|load failed|timeout|JWT expired/i.test(e.message || ""));
function heErr(e) {
  if (isNet(e)) return "אין חיבור לאינטרנט. נסו שוב כשהחיבור יחזור";
  const m = (e && (e.message || String(e))) || ""; for (const k in ERR) if (m.includes(k)) return ERR[k];
  if (e && e.code === "42501") return "הפעולה לא נשמרה. ייתכן שהמפגש אינו פתוח, או שאין לכם הרשאה";
  return "משהו השתבש. נסו שוב, ואם זה חוזר שלחו הצעה לשיפור" + (e && e.code ? " (" + e.code + ")" : "");
}
async function q(p) { const { data, error } = await p; if (error) throw error; return data; }
const rpc = (n, a) => q(sb.rpc(n, a));
function modal(html, opts = {}) {
  const m = $("#modal"), last = document.activeElement; m.innerHTML = val(h`<div class="ov"><div class="dlg ${opts.wide ? "wide" : ""}" role="dialog" aria-modal="true" tabindex="-1">${html}</div></div>`);
  const close = () => { m.innerHTML = ""; document.removeEventListener("keydown", onk); if (last && last.focus) last.focus(); if (opts.onclose) opts.onclose(); };
  const onk = e => { if (e.key === "Escape" && !opts.sticky) close(); };
  document.addEventListener("keydown", onk); $$("[data-x]", m).forEach(b => b.onclick = close); ($("input,textarea,select", m) || $(".dlg", m)).focus();
  return { el: m, close };
}
const ask = (text, yes = "כן", no = "ביטול") => new Promise(r => { let done = false; const m = modal(h`<p class="ask">${text}</p><div class="row end"><button class="btn" data-x>${no}</button><button class="btn main" id="ok">${yes}</button></div>`, { onclose: () => { if (!done) r(false); } }); $("#ok", m.el).onclick = () => { done = true; m.close(); r(true); }; });
function download(name, text, type) { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
const csv = rows => "\ufeff" + rows.map(r => r.map(c => { let s = String(c ?? ""); if (/^[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }).join(",")).join("\r\n");
async function copy(t) { try { await navigator.clipboard.writeText(t); toast("הועתק"); } catch { toast("ההעתקה לא הצליחה. סמנו והעתיקו ידנית", true); } }
function beep() { try { const c = beep.c = beep.c || new (window.AudioContext || window.webkitAudioContext)(); c.resume(); [0, .35].forEach(d => { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = 660; o.connect(g); g.connect(c.destination); const t = c.currentTime + d; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.18, t + .03); g.gain.exponentialRampToValueAtTime(.001, t + .6); o.start(t); o.stop(t + .65); }); } catch { } }
const busy = async (b, f) => { if (b.disabled) return; b.disabled = true; try { return await f(); } catch (e) { console.error(e); toast(heErr(e), true); } finally { b.disabled = false; } };

const T = {"site":{"name":"מרחב המנהלים","tagline":"הבית הדיגיטלי של מנהלי החינוך המיוחד במחוז החרדי","lang":"he","dir":"rtl"},"roles":{"admin":"מנהל מערכת","inspector":"מפקח","principal":"מנהל","head":"ראש ח'","substitute":"ממלא מקום"},"stages":[{"n":1,"name":"בחירה","minutes":3,"instruction":"במה דנים היום?"},{"n":2,"name":"הצגה","minutes":7,"instruction":"המציג מתאר את האתגר. שאר חברי הקבוצה מקשיבים."},{"n":3,"name":"חקר","minutes":3,"instruction":"שואלים שאלות הבנה בלבד. עדיין לא מייעצים."},{"n":4,"name":"סבב תובנות ועצות","minutes":7,"instruction":"כל אחד בתורו: תובנה או עצה אחת למציג."},{"n":5,"name":"סיכום","minutes":3,"instruction":"מה המציג לוקח מהדיון?"}],"challenge_sources":{"desk":"אתגר משולחן המנהל","bank":"בחירה ממרחב הבחירה","topic":"נושא המפגש"},"statuses":{"meeting":{"draft":"טיוטה","open":"פתוח","closed":"סגור"},"session":{"pending":"טרם התחיל","active":"פעיל","concluding":"בהכנת מסקנות","done":"הושלם"},"conclusion":{"draft":"טיוטה","approved":"מאושרת"},"plenary_card_waiting":"ממתין","recording":{"none":"ללא הקלטה","recording":"מקליט","reconnecting":"מתחבר מחדש","stopped":"ההקלטה הסתיימה"},"suggestion":{"new":"חדש","in_progress":"בטיפול","done":"בוצע"},"bank":{"pending":"ממתין לאישור","active":"פעיל","hidden":"מוסתר"}},"texts":{"recording_notice":"הדיון מוקלט ומתומלל, כדי להפיק ממנו מסקנות. הדיון עוסק בדוגמאות בלבד, שייתכן שלא קרו במציאות. אין להזכיר שמות של תלמידים, של אנשי צוות או של הורים, ולא פרטים מזהים אחרים.","recording_checkbox":"הודעתי למשתתפים שהדיון מוקלט.","free_text_hint":"בלי שמות ובלי פרטים מזהים.","recording_warning":"ההקלטה פועלת. אל תסגרו את המחשב ואת הדפדפן.","game_disclaimer":"המשחק אינו כלי אבחון. הוא מחדד את העין ומכוון לבירור.","upload_warning":"אל תסגרו את המחשב עד שההעלאה מסתיימת","sound_ok":"נשמע טוב","sound_bad":"קרבו את המחשב למרכז, או חברו מיקרופון","mic_help":"הדפדפן לא קיבל גישה למיקרופון. לחצו על סמל ההרשאות שליד שורת הכתובת, אשרו שימוש במיקרופון ונסו שוב.","not_leader":"רק מוביל הקבוצה מפעיל את הדיון","meeting_not_open":"המפגש עוד לא נפתח, או כבר נסגר","what_happened_since":"מה קרה מאז?","takeaway_label":"מה המציג לוקח","partial_transcript":"חלק מהדיון עוד לא תומלל. אפשר להמשיך, ולהשלים בעצמכם מה שחסר.","summary_failed":"הסיכום האוטומטי לא הצליח. אפשר להקליד את המסקנות.","conclusions_recommended":"מומלץ לכתוב 3 עד 5 מסקנות","themes_missing_groups":"בלי הקבוצות: {groups}","themes_overwrite":"ליצור קווים מחדש? התיקונים הקודמים יוחלפו.","offline":"אין חיבור לאינטרנט. אפשר להמשיך כרגיל, והכול יישמר כשהחיבור יחזור.","backup_reminder":"המפגש נסגר. כדאי להוריד עכשיו גיבוי של כל הנתונים.","login_failed":"מספר הטלפון או הקוד אינם נכונים"},"buttons":{"start_recording":"התחל הקלטה","continue_without":"המשך בלי הקלטה","next_stage":"לשלב הבא","another_challenge":"אתגר נוסף","end_session":"סיום הדיון","approve":"אישור ושליחה למליאה","reopen":"פתיחה לתיקון","themes":"קווים משותפים","suggest":"הצעה לשיפור","backup":"הורדת גיבוי"},"limits":{"sound_check_seconds":20,"chunk_max_seconds":120,"chunk_overlap_seconds":2,"live_retries_before_fallback":3,"wait_for_transcript_minutes":3,"summary_attempts":2,"audio_max_days":7,"live_board_refresh_seconds":15,"login_days":30,"login_code_digits":8},"import_columns":["תואר","שם פרטי","שם משפחה","מוסד","יישוב","טלפון","מייל","קבוצה","ראש ח'"],"glossary":["תח\"י","תל\"א","סל אישי","ועדת זכאות ואפיון","מתי\"א","ראש הח'","חנ\"מ","מרחב הבחירה","שולחן המנהל","סבב תובנות","משגיח","מגיד שיעור","חברותא"],"game":{"slug":"one-sign","name":"סימן אחד, כמה אפשרויות","steps":["מתחלקים לצוותים של 3 עד 4 משתתפים.","המנחה חושף את חזית הקלף: סימן אחד שנצפה אצל תלמיד.","לכל צוות שתי דקות לכתוב הסברים אפשריים, ושאלה אחת שכדאי לברר.","המנחה חושף את גב הקלף.","נקודה לכל אפשרות שמופיעה בגב הקלף, ושתי נקודות לשאלת בירור שקרובה לשאלת ההבחנה.","סבב סיום: כל משתתף אומר סימן אחד שהוא מכיר מהמוסד שלו, ושאלה אחת שיברר לגביו השבוע."],"timer_seconds":120,"stop_card_text":"כאן לא ממתינים. מפנים מהר.","credit":"התוכן מבוסס על \"מדריך מתומצת ללקויות ולמאפייניהן\", יחידת הישיבות הקטנות (תרבו\"י) - פיתוחי חותם, מתי\"א ל.ש.ם.","cards":[{"position":1,"front":"קריאה איטית ושגויה","back":"לקות למידה, לקות ראייה, לקות שפה, משכל גבולי","question":"האם ההבנה השמיעתית טובה? האם נבדקה ראייה?","stop_card":false},{"position":2,"front":"לא מקשיב, נראה מרוחק","back":"ADHD, מוגבלות שמיעה, לקות שפה, חרדה או דיכאון","question":"האם זה קורה גם בשיחה אישית בשקט? האם נבדקה שמיעה?","stop_card":false},{"position":3,"front":"התפרצויות והתנהגות מפריעה","back":"הפרעה התנהגותית-רגשית, ADHD, אוטיזם (הצפה חושית), לקות למידה ותסכול","question":"מה קורה מיד לפני ההתפרצות? האם יש שינוי, רעש או מטלה קשה?","stop_card":false},{"position":4,"front":"קושי חברתי","back":"אוטיזם, לקות שפה (פרגמטית), ADHD, חרדה חברתית, מוגבלות שמיעה","question":"באילו מצבים הקושי מופיע? האם יש גם התנהגויות ותחומי עניין מצומצמים? איך הוא מתקשר עם מבוגרים ועם בני משפחה?","stop_card":false},{"position":5,"front":"פער בין בעל-פה לכתב","back":"לקות למידה (קריאה/כתיבה), מוגבלות מוטורית, לקות ראייה","question":"מה קורה כשמקריאים לו או כשהוא מקליד?","stop_card":false},{"position":6,"front":"קושי כללי בכל התחומים","back":"משכל גבולי או מוגבלות שכלית, עיכוב התפתחותי","question":"האם יש פרופיל של פערים, או קושי אחיד? מה מצב העצמאות?","stop_card":false},{"position":7,"front":"שומע אך לא מבין ברעש או בהוראות ארוכות","back":"הפרעה בעיבוד שמיעתי, מוגבלות שמיעה, לקות שפה, ADHD","question":"האם בדיקת השמיעה תקינה? האם הקושי מופיע גם בשקט?","stop_card":false},{"position":8,"front":"סרבול, כתב יד חלש וקושי בארגון","back":"DCD, NVLD, ADHD","question":"האם יש גם קושי חזותי-מרחבי או קושי קשב?","stop_card":false},{"position":9,"front":"\"נתקע\" לשניות ונראה מנותק","back":"ADHD (קשבי), התקפי היעדרות באפילפסיה","question":"האם הניתוק קצר ופתאומי, עם מבט קפוא או מצמוץ, והוא אינו זוכר אותו? - במקרה כזה הפניה לנוירולוג","stop_card":true},{"position":10,"front":"ירידה חדה אצל תלמיד שתפקד","back":"הפרעה נפשית, מצוקה משפחתית, מצב רפואי, פגיעת ראש","question":"מה השתנה בחייו לאחרונה? - מצריך הפניה מהירה","stop_card":true}]},"bank_status":"pending","bank":{"עבודה עם הצוות":1,"קשר עם ההורים":1,"התאמות ותח\"י":1,"אקלים ומשמעת":1,"קליטה ומעברים":1,"ניהול יומיומי":1}};
// קריאת קובצי Office (zip) בדפדפן, בלי ספריות חיצוניות. מחזיר פונקציה שקוראת קובץ XML מתוכו לפי שם.
function openZip(buf) {
  const dv = new DataView(buf), u8 = new Uint8Array(buf);
  let e = buf.byteLength - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error("הקובץ פגום");
  const files = {}; let p = dv.getUint32(e + 16, true);
  for (let i = dv.getUint16(e + 10, true); i > 0; i--) {
    const nl = dv.getUint16(p + 28, true), name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl));
    files[name] = { m: dv.getUint16(p + 10, true), size: dv.getUint32(p + 20, true), off: dv.getUint32(p + 42, true) };
    p += 46 + nl + dv.getUint16(p + 30, true) + dv.getUint16(p + 32, true);
  }
  return async name => {
    const f = files[name]; if (!f) return null;
    const s = f.off + 30 + dv.getUint16(f.off + 26, true) + dv.getUint16(f.off + 28, true);
    const b = new Blob([u8.subarray(s, s + f.size)]);
    const t = await new Response(f.m ? b.stream().pipeThrough(new DecompressionStream("deflate-raw")) : b).text();
    return new DOMParser().parseFromString(t, "application/xml");
  };
}
const isZip = buf => { const u = new Uint8Array(buf, 0, Math.min(2, buf.byteLength)); return u[0] === 0x50 && u[1] === 0x4b; };
const tags = (n, t) => [...n.getElementsByTagNameNS("*", t)];
// קריאת טבלה (xlsx או csv). מחזיר מערך שורות.
async function readTable(file) {
  const buf = await file.arrayBuffer();
  if (!isZip(buf)) {
    if (/\.xls$/i.test(file.name)) throw new Error("קובץ xls ישן לא נתמך. יש לשמור אותו באקסל כ-xlsx");
    let t; try { t = new TextDecoder("utf-8", { fatal: true }).decode(buf); } catch { t = new TextDecoder("windows-1255").decode(buf); }
    return parseCsv(t);
  }
  const xml = openZip(buf);
  const text = n => tags(n, "t").filter(t => t.parentNode.localName !== "rPh").map(t => t.textContent).join("");
  const ss = await xml("xl/sharedStrings.xml"), shared = ss ? tags(ss, "si").map(text) : [];
  const wb = await xml("xl/workbook.xml"), rels = await xml("xl/_rels/workbook.xml.rels");
  const rid = tags(wb, "sheet")[0].getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id");
  const target = tags(rels, "Relationship").find(r => r.getAttribute("Id") === rid).getAttribute("Target");
  const sheet = await xml(target.startsWith("/") ? target.slice(1) : "xl/" + target);
  return tags(sheet, "row").map(r => {
    const out = [];
    tags(r, "c").forEach((c, i) => {
      const ref = (c.getAttribute("r") || "").match(/^[A-Z]+/);
      const col = ref ? [...ref[0]].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1 : i;
      const v = tags(c, "v")[0], t = c.getAttribute("t");
      out[col] = t === "inlineStr" ? text(c) : t === "s" ? shared[+v?.textContent] ?? "" : v ? v.textContent : "";
    });
    return Array.from(out, x => (x ?? "").trim());
  }).filter(r => r.some(Boolean));
}
function parseCsv(t) {
  t = t.replace(/^﻿/, "");
  const first = t.split("\n")[0], sep = first.includes("\t") ? "\t" : first.split(";").length > first.split(",").length ? ";" : ",";
  const rows = []; let row = [], cur = "", q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"' && cur === "") q = true;
    else if (c === sep) { row.push(cur.trim()); cur = ""; }
    else if (c === "\n") { row.push(cur.trim()); rows.push(row); row = []; cur = ""; }
    else if (c !== "\r") cur += c;
  }
  row.push(cur.trim()); rows.push(row);
  return rows.filter(r => r.some(Boolean));
}

const sb = supabase.createClient(CFG.url, CFG.key, { auth: { storageKey: "mm-auth" } });
let ME = null, P = {}, SET = {}, leave = null, navId = 0;
const nm = id => { const p = P[id]; return p ? [p.title, p.first_name, p.last_name].filter(Boolean).join(" ") : ""; };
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
    if (isNet(e) && c && c.uid === session.user.id) { ME = c.ME; P = c.P; SET = c.SET; }
    else { console.error(e); $("#app").innerHTML = val(h`<div class="boot"><p>${heErr(e)}</p><button class="btn main" data-reload>לנסות שוב</button></div>`); return; }
  }
  if (!ME) { await sb.auth.signOut({ scope: "local" }); return loginPage("הכניסה שלכם אינה פעילה. פנו למנהל המערכת"); }
  shell(); route();
}
async function loadMe(u) {
  const mine = await q(sb.rpc("app_whoami"));
  if (!mine) { ME = null; return; }
  const [ps, gm, gs, st] = await Promise.all([q(sb.from("profiles").select("id,title,first_name,last_name,institution,city,role,active")), q(sb.from("group_members").select("*").is("valid_to", null)), q(sb.from("groups").select("*").order("position")), q(sb.from("settings").select("*"))]);
  P = Object.fromEntries(ps.map(p => [p.id, p])); SET = Object.fromEntries(st.map(s => [s.key, s.value]));
  ME = { ...P[mine], groups: gs, members: gm, head: gm.some(m => m.profile_id === mine && m.role === "head") };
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
async function fn(body) { const { data, error } = await sb.functions.invoke("admin-users", { body }); if (error) { let m; try { m = (await error.context.json()).error; } catch { } throw m ? { code: "FN", message: m, he: m } : error; } return data; }
const _he = heErr; heErr = e => e && e.he ? e.he : _he(e);
function codeBox(list, after) {
  const line = x => `שלום ${x.name}, זו הכניסה שלך לאתר "${T.site.name}": ${location.origin}\nטלפון: ${x.phone}\nקוד אישי: ${x.code}`;
  const m = modal(h`<h2>${list.length > 1 ? "קודים אישיים" : "קוד אישי"}</h2><p class="note">הקוד מוצג עכשיו בלבד, ואינו נשמר באתר. אם הלך לאיבוד, מנפיקים קוד חדש.</p>
    <div class="scroll"><table><thead><tr><th>שם</th><th>טלפון</th><th>קוד</th><th></th></tr></thead><tbody>${list.map((x, i) => h`<tr><td>${x.name}</td><td dir="ltr">${x.phone}</td><td class="code" dir="ltr">${x.code}</td><td><button class="btn sm main" data-k8="${i}">העתקת הקוד</button> <button class="btn sm" data-c="${i}">העתקת הודעה לשליחה</button></td></tr>`)}</tbody></table></div>
    <div class="row end"><button class="btn" data-print>הדפסה</button><button class="btn main" data-x>שמרתי, אפשר לסגור</button></div>`, { sticky: true, wide: true, onclose: after });
  $$("[data-k8]", m.el).forEach(b => b.onclick = () => copy(list[b.dataset.k8].code));
  $$("[data-c]", m.el).forEach(b => b.onclick = () => copy(line(list[b.dataset.c])));
}
const NAV = () => [["", "דף הבית"], isStaff() && ["board", "לוח מפגש חי"], isStaff() && ["plenary", "מסך מליאה"], ["past", "מפגשים קודמים"], (isStaff() || ME.head) && ["bank", "מרחב הבחירה"], (isStaff() || ME.head) && ["reports", "דוח נוכחות"], isStaff() && ["meetings", "ניהול מפגשים"], isAdmin() && ["people", "מנהלים וקבוצות"], isAdmin() && ["settings", "הגדרות וגיבוי"], isStaff() && ["ideas", "הצעות לשיפור"]].filter(Boolean);
function shell() {
  $("#app").innerHTML = val(h`<header class="top"><div class="wrap"><a class="brand" href="#/"><span class="lg"><img src="logo.webp" alt=""></span><span><b>${T.site.name}</b><small>${T.site.tagline}</small></span></a>
    <div class="who"><span>${nm(ME.id)}</span><span class="net" id="net"></span><button class="btn sm ghost" id="sug">${T.buttons.suggest}</button><button class="btn sm ghost" id="out">יציאה</button></div></div>
    <nav class="wrap" aria-label="תפריט ראשי">${NAV().map(([k, t]) => h`<a href="#/${k}" data-nav="${k}">${t}</a>`)}</nav></header>
    <main class="wrap" id="v" tabindex="-1"></main>`);
  $("#out").onclick = async () => { if (await ask("לצאת מהאתר במחשב הזה?", "יציאה")) { await sb.auth.signOut({ scope: "local" }); store.del("me"); store.del("login"); location.hash = ""; location.reload(); } };
  $("#sug").onclick = suggest; net();
}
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
  const mine = open.flatMap(m => ss.filter(s => s.meeting_id === m.id && s.leader_id === ME.id).map(s => ({ m, s })));
  v.innerHTML = val(h`<h1>שלום, ${nm(ME.id)}</h1>
    ${mine.map(({ m, s }) => h`<section class="card hero"><div><p class="eyebrow">המפגש פתוח</p><h2>${meetTitle(m)}</h2><p>${fmtDate(m.meeting_date)}${m.place && " · " + m.place}${m.topic && " · " + m.topic}</p><p>${g[s.group_id]?.name} · ${stBadge("session", s.status)}</p></div><a class="btn gold big" href="#/room/${s.id}">כניסה לחדר הקבוצה</a></section>`)}
    ${open.filter(m => isStaff() || !mine.some(x => x.m.id === m.id)).map(m => h`<section class="card"><p class="eyebrow">המפגש פתוח</p><h2>${meetTitle(m)}</h2><p>${fmtDate(m.meeting_date)}${m.place && " · " + m.place}</p>${isStaff() && h`<div class="row"><a class="btn main" href="#/board/${m.id}">לוח מפגש חי</a><a class="btn" href="#/plenary/${m.id}">מסך מליאה</a></div>`}</section>`)}
    ${next && h`<section class="card"><p class="eyebrow">המפגש הקרוב</p><h2>${meetTitle(next)}</h2><p>${fmtDate(next.meeting_date)}${next.place && " · " + next.place} · ${stBadge("meeting", next.status)}</p><a class="btn main" href="#/meetings/${next.id}">לפרטים ולפתיחה</a></section>`}
    ${!open.length && !next && h`<section class="card"><h2>אין מפגש פתוח כרגע</h2><p>${isStaff() ? "אפשר ליצור מפגש חדש במסך ניהול מפגשים." : "כשהמפגש ייפתח, חדר הקבוצה יופיע כאן."}</p>${isStaff() && h`<a class="btn main" href="#/meetings/new">מפגש חדש</a>`}</section>`}
    <div class="tiles"><a class="card" href="#/past"><h3>מפגשים קודמים</h3><p>מסקנות הקבוצות, לפי מפגש ולפי קבוצה</p></a>${(isStaff() || ME.head) && h`<a class="card" href="#/bank"><h3>מרחב הבחירה</h3><p>נקודות לשיח, לפי תחומים</p></a><a class="card" href="#/guide"><h3>דף הדרכה לראש ח'</h3><p>כל המהלך בעמוד אחד, להדפסה</p></a>`}</div>`);
};
ROUTES.guide = async v => { v.innerHTML = val(h`<article class="card sheet"><h1>דף הדרכה לראש ח'</h1><ol class="guide">
  <li><b>נכנסים:</b> טלפון וקוד אישי, ואז "כניסה לחדר הקבוצה". מומלץ מחשב נייד בדפדפן Chrome או Edge, מחובר לחשמל.</li>
  <li><b>נוכחות:</b> מסמנים לכל אחד נוכח או נעדר. אפשר להוסיף אורח, ולתקן עד שהמפגש נסגר.</li>
  <li><b>מה קרה מאז:</b> קוראים את המסקנות מהמפגש הקודם, ושואלים מה קרה בינתיים.</li>
  <li><b>אתגר:</b> ${T.stages.map(s => `${s.name} (${s.minutes} דקות)`).join(", ")}. השעון מזכיר, אבל עוברים שלב רק כשלוחצים "לשלב הבא".</li>
  <li><b>בחקר</b> שואלים בלבד. <b>בסבב</b> כל אחד נותן תובנה או עצה אחת.</li>
  <li><b>בסיכום</b> רושמים מה המציג לוקח, ובוחרים "אתגר נוסף" או "סיום הדיון".</li>
  <li><b>מסקנות:</b> כותבים 3 עד 5 מסקנות, ולוחצים "אישור ושליחה למליאה". בלי האישור הן אינן מוצגות.</li>
  <li><b>אין אינטרנט?</b> ממשיכים כרגיל. הכול נשמר במחשב ונשלח כשהחיבור חוזר. לא סוגרים את הדף עד שמופיע "נשמר".</li>
  <li><b>פרטיות:</b> בלי שמות של תלמידים, אנשי צוות או הורים, ובלי פרטים מזהים.</li></ol></article><p class="center noprint"><button class="btn main" data-print>הדפסה</button></p>`); };
document.addEventListener("click", e => { if (e.target.closest("[data-print]")) print(); if (e.target.closest("[data-reload]")) location.reload(); });

// חדר הקבוצה. המצב נשמר גם במחשב, והשינויים עומדים בתור עד שהם נשמרים במסד
const stagesOf = m => (m.stages && m.stages.length === 5 ? m.stages : SET.stages_default) || T.stages;
class Queue {
  constructor(key, onchange) { this.key = key; this.ops = store.get(key, []); this.on = onchange; this.state = "ok"; this.busy = false; this.dead = false; this.t = setInterval(() => this.flush(), 5000); this.f = () => this.flush(); addEventListener("online", this.f); }
  stop() { this.dead = true; clearInterval(this.t); removeEventListener("online", this.f); }
  save() { this.full = !store.set(this.key, this.ops); }
  add(op) {
    const last = this.ops.findIndex((o, i) => !(this.busy && i === 0) && o.k === "upd" && op.k === "upd" && o.t === op.t && o.id === op.id);
    if (last >= 0 && last === this.ops.length - 1) Object.assign(this.ops[last].v, op.v); else this.ops.push(op);
    this.save(); this.flush();
  }
  set(s) { this.state = this.full ? "full" : s; this.on(this.state); }
  async run(o) {
    const u = async p => { const { data, error } = await p; if (error) throw error; if (!data.length) throw { code: "42501", message: "no rows" }; };
    if (o.k === "ins") { const { error } = await sb.from(o.t).insert(o.v); if (error && error.code !== "23505") throw error; }
    else if (o.k === "upd") await u(sb.from(o.t).update(o.v).eq("id", o.id).select("id"));
    else if (o.k === "del") { const { error } = await sb.from(o.t).delete().eq("id", o.id); if (error) throw error; }
    else if (o.k === "att") { const { error } = await sb.from("attendance").insert(o.v); if (error && error.code === "23505") await u(sb.from("attendance").update({ present: o.v.present }).eq("session_id", o.v.session_id).eq("profile_id", o.v.profile_id).select("id")); else if (error) throw error; }
    else if (o.k === "rpc") { try { await rpc(o.n, o.a); } catch (e) { if (/illegal_session_transition/.test(e.message || "")) { const s = await q(sb.from("sessions").select("status").eq("id", o.a.p_session).single()); if (s.status === o.want) return; } throw e; } }
  }
  async flush() {
    if (this.busy || this.dead) return; if (!this.ops.length) return this.set("ok");
    this.busy = true; this.set("saving"); let failed = null;
    while (this.ops.length && !this.dead) {
      try { await this.run(this.ops[0]); }
      catch (e) { if (isNet(e) || e.status >= 500 || /^5\d\d/.test(e.code || "")) { this.busy = false; return this.set("offline"); } console.error("op", this.ops[0], e); failed = e; }
      this.ops.shift(); this.save();
    }
    this.busy = false; this.set("ok"); if (failed) { toast(heErr(failed), true); if (this.onfail) this.onfail(); }
  }
}
ROUTES.room = async (v, [sid], live) => {
  const lk = "room:" + sid, NET = { ok: "נשמר", saving: "שומר...", offline: "אין חיבור. השינויים ממתינים במחשב", full: "אין מקום לשמור במחשב. אל תסגרו את הדף" };
  let R = null, tick, beeped = null, pick = null;
  const Q = new Queue("q:" + sid, s => { const e = $("#sv"); if (e) { e.textContent = NET[s]; e.className = "sv s-" + s; } });
  Q.onfail = () => load().then(draw).catch(() => { });
  const warn = e => { if (Q.ops.length) { e.preventDefault(); e.returnValue = ""; } };
  addEventListener("beforeunload", warn); leave = () => { Q.stop(); clearInterval(tick); removeEventListener("beforeunload", warn); keep(); };
  const keep = () => R && store.set(lk, R);
  async function load() {
    const s = await q(sb.from("sessions").select("*").eq("id", sid).maybeSingle()); if (!s) { R = null; return; }
    const m = await q(sb.from("meetings").select("*").eq("id", s.meeting_id).maybeSingle());
    const g = ME.groups.find(x => x.id === s.group_id) || {};
    if (!m || m.status !== "open" || s.leader_id !== ME.id) { R = { s, m, g }; return; }
    const by = t => q(sb.from(t).select("*").eq("session_id", sid));
    const [att, ch, notes, con, mem, past, bank] = await Promise.all([by("attendance"), by("challenges"), by("notes"), by("conclusions"), q(sb.from("group_members").select("profile_id").eq("group_id", s.group_id).is("valid_to", null)), rpc("app_past_presenters", { p_session: sid }), q(sb.from("bank_items").select("id,domain,body,used_count").eq("status", "active").order("domain"))]);
    R = { s, m, g, att, ch: ch.sort((a, b) => a.position - b.position), notes, con: con.sort((a, b) => a.position - b.position), mem: mem.map(x => x.profile_id), past, bank, prev: await previous(s, m), pickAt: R && R.pickAt };
    keep();
  }
  async function previous(s, m) {
    const ms = await q(sb.from("meetings").select("id,title,meeting_date").eq("audience", m.audience).eq("kind", "regular").neq("id", m.id).lte("meeting_date", m.meeting_date).neq("status", "draft").order("meeting_date", { ascending: false }).limit(6));
    if (!ms.length) return null;
    const ss = await q(sb.from("sessions").select("id,meeting_id").eq("group_id", s.group_id).eq("status", "done").in("meeting_id", ms.map(x => x.id)));
    const hit = ms.map(x => ({ x, s: ss.find(y => y.meeting_id === x.id) })).find(o => o.s); if (!hit) return null;
    const [c, ch] = await Promise.all([q(sb.from("conclusions").select("body,position").eq("session_id", hit.s.id).eq("status", "approved").order("position")), q(sb.from("challenges").select("title,takeaway,presenter_id,position").eq("session_id", hit.s.id).order("position"))]);
    return { m: hit.x, c, ch: ch.filter(x => x.takeaway) };
  }
  R = store.get(lk, null);
  if (Q.ops.length) await Q.flush();
  try { if (!Q.ops.length) await load(); } catch (e) { if (!(isNet(e) && R && R.att)) { Q.stop(); throw e; } }
  if (!live()) { Q.stop(); return; }
  const cur = () => R.ch.find(c => c.id === R.s.current_challenge_id);
  const upS = x => { Object.assign(R.s, x); Q.add({ k: "upd", t: "sessions", id: sid, v: x }); };
  const upC = (c, x) => { Object.assign(c, x); keep(); Q.add({ k: "upd", t: "challenges", id: c.id, v: x }); };
  const deb = (f, ms = 600) => { let t, last; const g = (...a) => { last = a; clearTimeout(t); t = setTimeout(() => { t = null; f(...last); }, ms); }; g.now = () => { if (t) { clearTimeout(t); t = null; f(...last); } }; pend.push(g); return g; };
  let pend = []; const flushPend = () => { pend.forEach(g => g.now()); };
  const people = () => [...new Set([...R.mem, ...R.att.filter(a => a.profile_id).map(a => a.profile_id)])].sort((a, b) => nm(a).localeCompare(nm(b), "he"));
  const present = () => R.att.filter(a => a.present);
  function draw() {
    flushPend(); pend = []; keep(); clearInterval(tick);
    if (!R || !R.s) { v.innerHTML = '<p class="empty">הדיון לא נמצא.</p>'; return; }
    if (!R.att) { v.innerHTML = val(h`<section class="card center"><h2>${R.g.name || "חדר הקבוצה"}</h2><p>${R.s.leader_id !== ME.id ? T.texts.not_leader : T.texts.meeting_not_open}</p><a class="btn main" href="#/">לדף הבית</a></section>`); return; }
    const st = R.s.status;
    v.innerHTML = val(h`<div class="roomhead"><div><p class="eyebrow">${R.m.title} · ${fmtDate(R.m.meeting_date)}</p><h1>${R.g.name}</h1></div><div class="row"><span class="sv s-${Q.state}" id="sv" role="status">${NET[Q.state]}</span>${stBadge("session", st)}</div></div>
      <div id="att"></div><div id="body"></div>`);
    attendance(st === "pending"); ({ pending, active, concluding, done })[st]();
  }
  function attendance(open) {
    const box = $("#att"), was = $("details", box); const o = was ? was.open : open;
    const find = id => R.att.find(a => a.profile_id === id);
    box.innerHTML = val(h`<details class="card" ${new Raw(o ? "open" : "")}><summary><b>נוכחות</b> <span class="cnt">${present().length} נוכחים מתוך ${people().length} חברי הקבוצה</span></summary>
      ${!R.mem.length && h`<p class="note">עוד לא שויכו מנהלים לקבוצה הזו. אפשר להוסיף אורחים בשם חופשי.</p>`}
      <ul class="att">${people().map(id => { const a = find(id); return h`<li><span><b>${nm(id)}</b><small>${P[id]?.institution}</small></span><span class="seg" role="group" aria-label="נוכחות של ${nm(id)}"><button data-p="${id}" data-v="1" aria-pressed="${!!(a && a.present)}">נוכח</button><button data-p="${id}" data-v="0" aria-pressed="${!!(a && !a.present)}">נעדר</button></span></li>`; })}
      ${R.att.filter(a => a.guest_name).map(a => h`<li><span><b>${a.guest_name}</b><small>אורח</small></span><button class="btn sm" data-dg="${a.id}">הסרה</button></li>`)}</ul>
      <form class="row" id="gf"><button type="button" class="btn sm" id="all">סימון כל מי שלא סומן כנוכח</button><input name="g" placeholder="שם של אורח" maxlength="60" aria-label="שם של אורח"><button class="btn sm">הוספת אורח</button></form></details>`);
    const mark = (id, p) => { const a = find(id); if (a) { if (a.present === p) return; a.present = p; } else R.att.push({ id: uid(), session_id: sid, profile_id: id, present: p }); Q.add({ k: "att", v: { session_id: sid, profile_id: id, present: p } }); };
    $$("[data-p]", box).forEach(b => b.onclick = () => { const { p, v: x } = b.dataset; mark(p, x === "1"); keep(); attendance(); $(`[data-p="${p}"][data-v="${x}"]`, box).focus(); refreshPeople(); });
    $("#all", box).onclick = () => { people().filter(id => !find(id)).forEach(id => mark(id, true)); keep(); attendance(); refreshPeople(); };
    $("#gf", box).onsubmit = e => { e.preventDefault(); const n = e.target.g.value.trim(); if (!n) return; const a = { id: uid(), session_id: sid, guest_name: n, present: true }; R.att.push(a); Q.add({ k: "ins", t: "attendance", v: { ...a } }); keep(); attendance(); };
    $$("[data-dg]", box).forEach(b => b.onclick = () => { R.att = R.att.filter(a => a.id !== b.dataset.dg); Q.add({ k: "del", t: "attendance", id: b.dataset.dg }); keep(); attendance(); });
  }
  let refreshPeople = () => { };
  function pending() {
    refreshPeople = () => { }; const p = R.prev;
    $("#body").innerHTML = val(h`${p && h`<section class="card"><p class="eyebrow">מהמפגש הקודם · ${fmtDate(p.m.meeting_date)}</p><h2>${T.texts.what_happened_since}</h2><ol class="concl">${p.c.map(c => h`<li>${c.body}</li>`)}</ol>${p.ch.length > 0 && h`<h3>מה המציגים לקחו</h3><ul>${p.ch.map(c => h`<li><b>${nm(c.presenter_id)}</b>${c.title && ` (${c.title})`}: ${c.takeaway}</li>`)}</ul>`}</section>`}
      <section class="card center"><p>אחרי סימון הנוכחות, מתחילים.</p><button class="btn gold big" id="go">מתחילים את הדיון</button></section>`);
    $("#go").onclick = async () => { if (!present().length && !await ask("עוד לא סומן אף נוכח. להתחיל בכל זאת?", "להתחיל")) return; R.s.status = "active"; R.pickAt = new Date().toISOString(); Q.add({ k: "rpc", n: "app_start_session", a: { p_session: sid }, want: "active" }); draw(); };
  }
  function timer(from, minutes, key) {
    const el = $("#clock"); if (!el) return; const t0 = Date.parse(from), tot = minutes * 60;
    const f = () => { const left = Math.round(tot - (Date.now() - t0) / 1000), a = Math.abs(left); el.textContent = (left < 0 ? "+" : "") + Math.floor(a / 60) + ":" + String(a % 60).padStart(2, "0"); el.classList.toggle("over", left < 0); $("#clockl").textContent = left < 0 ? "מעבר לזמן" : "נותרו"; if (left <= 0 && left > -5 && beeped !== key) { beeped = key; beep(); } };
    f(); tick = setInterval(f, 500);
  }
  const bar = n => h`<ol class="stages">${stagesOf(R.m).map((s, i) => h`<li class="${i + 1 === n ? "on" : i + 1 < n ? "past" : ""}" ${new Raw(i + 1 === n ? 'aria-current="step"' : "")}><b>${i + 1}</b>${s.name}</li>`)}</ol>`;
  const clock = () => h`<div class="clock"><small id="clockl">נותרו</small><span id="clock" dir="ltr">0:00</span></div>`;
  function active() {
    const c = cur(); if (!c || R.s.current_stage == null) return choose();
    const n = R.s.current_stage, S = stagesOf(R.m), s = S[n - 1], no = c.position;
    $("#body").innerHTML = val(h`<section class="card stage">${bar(n)}<div class="sh"><div><p class="eyebrow">אתגר ${no}${c.title && ": " + c.title}</p><h2>שלב ${n}: ${s.name}</h2><p class="instr">${s.instruction}</p></div>${clock()}</div>
      <div id="sb"></div>
      <div class="notes"><label>הערת מנחה<textarea id="nt" rows="2" maxlength="1500" placeholder="${T.texts.free_text_hint}"></textarea></label><button class="btn sm" id="na">שמירת ההערה</button><ul>${R.notes.filter(x => x.challenge_id === c.id).map(x => h`<li><small>${new Date(x.created_at).toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit" })} · ${S[(x.stage || 1) - 1].name}</small> ${x.body} <button class="lnk" data-dn="${x.id}" aria-label="מחיקת ההערה">מחיקה</button></li>`)}</ul></div>
      <div class="row end">${n > 1 && h`<button class="btn" id="bk">חזרה לשלב הקודם</button>`}${n < 5 ? h`<button class="btn main big" id="nx">${T.buttons.next_stage}</button>` : h`<button class="btn" id="an">${T.buttons.another_challenge}</button><button class="btn main big" id="en">${T.buttons.end_session}</button>`}</div></section>`);
    const box = $("#sb"); refreshPeople = () => { };
    if (n === 2) {
      const f = () => { const ps = present().filter(a => a.profile_id).map(a => a.profile_id), t = id => R.past.find(x => x.profile_id === id)?.times || 0; if (c.presenter_id && !ps.includes(c.presenter_id)) ps.push(c.presenter_id);
        $("#pr").innerHTML = val(h`<option value="">בוחרים מציג</option>${ps.sort((a, b) => t(a) - t(b)).map(id => h`<option value="${id}" ${new Raw(id === c.presenter_id ? "selected" : "")}>${nm(id)}${t(id) ? ` (כבר הציג ${t(id) === 1 ? "פעם אחת" : t(id) + " פעמים"})` : ""}</option>`)}`); };
      box.innerHTML = val(h`<div class="grid2"><label>מי מציג?<select id="pr"></select></label><label>כותרת האתגר<input id="ti" maxlength="120" value="${c.title}" placeholder="${T.texts.free_text_hint}"></label></div>`); f(); refreshPeople = f;
      $("#pr").onchange = e => upC(c, { presenter_id: e.target.value || null }); const d = deb(() => { const t = $("#ti"); if (t || d.v != null) upC(c, { title: (t ? t.value : d.v).trim() }); }); $("#ti").oninput = e => { d.v = e.target.value; d(); };
    }
    if (n === 4) {
      const f = () => { box.innerHTML = val(h`<ul class="spoke">${present().filter(a => a.profile_id && a.profile_id !== c.presenter_id).map(a => h`<li><button data-sp="${a.profile_id}" aria-pressed="${(c.spoken_ids || []).includes(a.profile_id)}">${nm(a.profile_id)}</button></li>`)}</ul><p class="hint">לוחצים על שם אחרי שדיבר.</p>`);
        $$("[data-sp]", box).forEach(b => b.onclick = () => { const id = b.dataset.sp, L = c.spoken_ids || []; upC(c, { spoken_ids: L.includes(id) ? L.filter(x => x !== id) : [...L, id] }); f(); $(`[data-sp="${id}"]`, box).focus(); }); }; f(); refreshPeople = f;
    }
    if (n === 5) { box.innerHTML = val(h`<label>${T.texts.takeaway_label}<textarea id="tk" rows="3" maxlength="1500" placeholder="${T.texts.free_text_hint}">${c.takeaway}</textarea></label>`); let x = c.takeaway; const d = deb(() => upC(c, { takeaway: x.trim() })); $("#tk").oninput = e => { x = e.target.value; d(); }; }
    const note = () => { const t = $("#nt"); const b = t && t.value.trim(); if (!b) return false; const x = { id: uid(), session_id: sid, challenge_id: c.id, stage: n, body: b, created_at: new Date().toISOString() }; R.notes.push(x); Q.add({ k: "ins", t: "notes", v: { ...x } }); return true; };
    $("#na").onclick = () => { if (note()) active2(); };
    $$("[data-dn]").forEach(b => b.onclick = () => { R.notes = R.notes.filter(x => x.id !== b.dataset.dn); Q.add({ k: "del", t: "notes", id: b.dataset.dn }); active2(); });
    const go = k => { note(); flushPend(); const t = { ...c.stage_times }; if (!t[k]) t[k] = new Date().toISOString(); upC(c, { stage_times: t }); upS({ current_stage: k }); draw(); scrollTo(0, 0); };
    if ($("#nx")) $("#nx").onclick = () => go(n + 1); if ($("#bk")) $("#bk").onclick = () => go(n - 1);
    if ($("#an")) $("#an").onclick = () => { note(); flushPend(); R.pickAt = new Date().toISOString(); upS({ current_stage: null }); draw(); scrollTo(0, 0); };
    if ($("#en")) $("#en").onclick = async () => { if (!await ask("לסיים את הדיון ולעבור לכתיבת המסקנות?", T.buttons.end_session)) return; note(); flushPend(); finish(); };
    timer(c.stage_times[n] || new Date().toISOString(), s.minutes, c.id + n);
    function active2() { flushPend(); pend = []; clearInterval(tick); keep(); active(); }
  }
  function finish() { R.s.status = "concluding"; Q.add({ k: "rpc", n: "app_end_session", a: { p_session: sid, p_chunks: null }, want: "concluding" }); draw(); scrollTo(0, 0); }
  function choose() {
    refreshPeople = () => { }; if (!R.pickAt) R.pickAt = new Date().toISOString(); const S = stagesOf(R.m); pick = null;
    const src = [["desk", "אתגר שאחד המנהלים מביא מהמוסד שלו"], ["bank", "נקודה מוכנה, לפי תחומים"], ["topic", R.m.topic || "למפגש הזה לא הוגדר נושא"]];
    $("#body").innerHTML = val(h`<section class="card stage">${bar(1)}<div class="sh"><div><p class="eyebrow">אתגר ${R.ch.length + 1}</p><h2>שלב 1: ${S[0].name}</h2><p class="instr">${S[0].instruction}</p></div>${clock()}</div>
      <div class="src">${src.map(([k, d]) => h`<button data-s="${k}" aria-pressed="false" ${new Raw((k === "topic" && !R.m.topic) || (k === "bank" && !R.bank.length) ? "disabled" : "")}><b>${T.challenge_sources[k]}</b><span>${k === "bank" && !R.bank.length ? "עוד לא אושרו נקודות במרחב הבחירה" : d}</span></button>`)}</div><div id="bk"></div>
      ${R.past.length > 0 && h`<p class="hint">כבר הציגו במפגשים קודמים: ${R.past.map(x => nm(x.profile_id)).filter(Boolean).join(", ")}. כדאי שכולם יגיעו להציג.</p>`}
      <div class="row end">${R.ch.length > 0 && h`<button class="btn" id="en">${T.buttons.end_session}</button>`}<button class="btn main big" id="nx" disabled>${T.buttons.next_stage}</button></div></section>`);
    const ready = () => $("#nx").disabled = !pick || (pick.source === "bank" && !pick.item);
    $$("[data-s]").forEach(b => b.onclick = () => { pick = { source: b.dataset.s }; $$("[data-s]").forEach(x => x.setAttribute("aria-pressed", x === b)); bank(); ready(); });
    function bank() {
      const box = $("#bk"); if (pick.source !== "bank") { box.innerHTML = ""; return; }
      const doms = [...new Set(R.bank.map(x => x.domain))]; if (!pick.dom) pick.dom = doms[0];
      box.innerHTML = val(h`<div class="tabs">${doms.map(d => h`<button data-d="${d}" aria-pressed="${d === pick.dom}">${d}</button>`)}</div><ul class="bank">${R.bank.filter(x => x.domain === pick.dom).map(x => h`<li><button data-i="${x.id}" aria-pressed="${pick.item === x.id}">${x.body}</button></li>`)}</ul>`);
      $$("[data-d]", box).forEach(b => b.onclick = () => { pick.dom = b.dataset.d; bank(); }); $$("[data-i]", box).forEach(b => b.onclick = () => { pick.item = b.dataset.i; bank(); ready(); });
    }
    $("#nx").onclick = () => { const it = pick.item && R.bank.find(x => x.id === pick.item), now = new Date().toISOString();
      const c = { id: uid(), session_id: sid, position: Math.max(0, ...R.ch.map(x => x.position)) + 1, source: pick.source, bank_item_id: pick.source === "bank" ? it.id : null, title: (it ? it.body : pick.source === "topic" ? R.m.topic : "").slice(0, 120), stage_times: { 1: R.pickAt, 2: now } };
      R.ch.push({ ...c, presenter_id: null, spoken_ids: [], takeaway: "" }); Q.add({ k: "ins", t: "challenges", v: c }); R.pickAt = null; upS({ current_challenge_id: c.id, current_stage: 2 }); draw(); scrollTo(0, 0); };
    if ($("#en")) $("#en").onclick = async () => { if (await ask("לסיים את הדיון ולעבור לכתיבת המסקנות?", T.buttons.end_session)) finish(); };
    timer(R.pickAt, S[0].minutes, "p" + R.ch.length);
  }
  function concluding(focus) {
    refreshPeople = () => { }; if (!R.con.length) R.con = [1, 2, 3].map(p => ({ id: uid(), position: p, body: "", nw: true }));
    const tk = R.ch.filter(c => c.takeaway);
    $("#body").innerHTML = val(h`<section class="card"><h2>מסקנות הקבוצה</h2><p class="instr">${T.texts.conclusions_recommended}. כל מסקנה במשפט אחד, שמנהל אחר יכול לפעול לפיו. ${T.texts.free_text_hint}</p>
      <ol class="edit">${R.con.map((c, i) => h`<li><textarea data-c="${c.id}" rows="2" maxlength="400" aria-label="מסקנה ${i + 1}">${c.body}</textarea><span class="mv"><button class="btn sm" data-up="${i}" aria-label="העלאה" ${new Raw(i ? "" : "disabled")}>▲</button><button class="btn sm" data-dw="${i}" aria-label="הורדה" ${new Raw(i < R.con.length - 1 ? "" : "disabled")}>▼</button><button class="btn sm" data-rm="${i}">מחיקה</button></span></li>`)}</ol>
      ${R.con.length < 5 && h`<button class="btn sm" id="ad">הוספת מסקנה</button>`}
      ${tk.length > 0 && h`<div class="help"><h3>מה המציגים לקחו בדיון הזה</h3><ul>${tk.map((c, i) => h`<li>${c.takeaway} <button class="lnk" data-tk="${c.id}">הוספה כמסקנה</button></li>`)}</ul></div>`}
      <div class="row end"><button class="btn gold big" id="ok">${T.buttons.approve}</button></div></section>`);
    const sync = c => { const b = c.body.trim(); if (c.nw && b) { c.nw = false; Q.add({ k: "ins", t: "conclusions", v: { id: c.id, session_id: sid, position: c.position, body: b } }); } else if (!c.nw && b) Q.add({ k: "upd", t: "conclusions", id: c.id, v: { body: b, position: c.position } }); else if (!c.nw) { c.nw = true; Q.add({ k: "del", t: "conclusions", id: c.id }); const n = uid(), el = $(`[data-c="${c.id}"]`); c.id = n; if (el) el.dataset.c = n; } keep(); };
    const re = f => { flushPend(); pend = []; R.con.forEach((c, i) => { if (c.position !== i + 1) { c.position = i + 1; if (!c.nw) Q.add({ k: "upd", t: "conclusions", id: c.id, v: { position: i + 1 } }); } }); keep(); concluding(f); };
    $$("textarea[data-c]").forEach((t, i) => { const c = R.con[i], d = deb(() => sync(c)); t.oninput = () => { c.body = t.value; keep(); d(); }; });
    const sw = (i, j) => { flushPend(); [R.con[i], R.con[j]] = [R.con[j], R.con[i]]; re(j); };
    $$("[data-up]").forEach(b => b.onclick = () => sw(+b.dataset.up, +b.dataset.up - 1)); $$("[data-dw]").forEach(b => b.onclick = () => sw(+b.dataset.dw, +b.dataset.dw + 1));
    $$("[data-rm]").forEach(b => b.onclick = async () => { const c = R.con[+b.dataset.rm]; if (c.body.trim() && !await ask("למחוק את המסקנה?", "מחיקה")) return; flushPend(); R.con = R.con.filter(x => x !== c); if (!c.nw) Q.add({ k: "del", t: "conclusions", id: c.id }); re(); });
    if ($("#ad")) $("#ad").onclick = () => { flushPend(); R.con.push({ id: uid(), position: R.con.length + 1, body: "", nw: true }); re(R.con.length - 1); };
    $$("[data-tk]").forEach(b => b.onclick = () => { flushPend(); const x = R.ch.find(c => c.id === b.dataset.tk); let e = R.con.find(c => !c.body.trim()); if (!e) { if (R.con.length >= 5) return toast("אפשר עד 5 מסקנות", true); e = { id: uid(), position: R.con.length + 1, nw: true }; R.con.push(e); } e.body = x.takeaway.slice(0, 400); sync(e); re(); });
    if (focus != null) { const t = $$("textarea[data-c]")[focus]; if (t) t.focus(); }
    $("#ok").onclick = async () => { flushPend(); const full = R.con.filter(c => c.body.trim()); if (!full.length) return toast("כתבו לפחות מסקנה אחת", true);
      if (!await ask(full.length < 3 ? `נכתבו ${full.length === 1 ? "מסקנה אחת" : "2 מסקנות"}. ${T.texts.conclusions_recommended}. לשלוח בכל זאת?` : "לאשר ולשלוח את המסקנות למליאה?", "אישור ושליחה")) return;
      R.con = full; full.forEach((c, i) => { if (c.position !== i + 1) { c.position = i + 1; Q.add({ k: "upd", t: "conclusions", id: c.id, v: { position: i + 1 } }); } c.status = "approved"; }); R.s.status = "done"; Q.add({ k: "rpc", n: "app_approve_conclusions", a: { p_session: sid }, want: "done" }); draw(); scrollTo(0, 0); };
  }
  function done() {
    refreshPeople = () => { };
    $("#body").innerHTML = val(h`<section class="card"><h2>המסקנות אושרו ונשלחו למליאה</h2><ol class="concl">${R.con.map(c => h`<li>${c.body}</li>`)}</ol><p class="hint">אפשר לתקן עד שהמפגש נסגר. בזמן התיקון המסקנות אינן מוצגות במליאה.</p><div class="row end"><button class="btn" id="ro">${T.buttons.reopen}</button></div></section>`);
    $("#ro").onclick = async () => { if (!await ask("לפתוח את המסקנות לתיקון? הן יוסרו מהמליאה עד לאישור חוזר.", T.buttons.reopen)) return; R.s.status = "concluding"; R.con.forEach(c => c.status = "draft"); Q.add({ k: "rpc", n: "app_reopen_conclusions", a: { p_session: sid }, want: "concluding" }); draw(); };
  }
  draw(); Q.flush();
};

const pickMeeting = async id => { const ms = await q(sb.from("meetings").select("*").neq("status", "draft").order("meeting_date", { ascending: false }).limit(30)); return { ms, m: id ? ms.find(x => x.id === id) : ms.find(x => x.status === "open") || ms[0] }; };
const meetSel = (ms, m, base) => h`<select id="ms" aria-label="בחירת מפגש" data-base="${base}">${ms.map(x => h`<option value="${x.id}" ${new Raw(m && x.id === m.id ? "selected" : "")}>${x.title} · ${fmtDate(x.meeting_date)}</option>`)}</select>`;
document.addEventListener("change", e => { if (e.target.id === "ms") location.hash = `#/${e.target.dataset.base}/${e.target.value}`; });
const poll = (f, ms) => { const t = setInterval(f, ms); const old = leave; leave = () => { clearInterval(t); if (old) old(); }; };

ROUTES.board = async (v, [id], live) => {
  const { ms, m } = await pickMeeting(id); if (!live()) return;
  if (!m) { v.innerHTML = val(h`<h1>לוח מפגש חי</h1><p class="empty">עוד לא נפתח מפגש. <a href="#/meetings">לניהול המפגשים</a></p>`); return; }
  v.innerHTML = val(h`<div class="h-row"><div><h1>לוח מפגש חי</h1><p>${meetSel(ms, m, "board")} ${stBadge("meeting", m.status)}</p></div><div class="row"><small id="upd" class="hint"></small><a class="btn main" href="#/plenary/${m.id}">מסך מליאה</a></div></div>
    <div class="card scroll"><table><thead><tr><th>קבוצה</th><th>מוביל</th><th>נוכחים</th><th>אתגר</th><th>שלב</th><th>הקלטה</th><th>מצב</th></tr></thead><tbody id="tb"></tbody></table></div>
    <section class="card" id="th"></section>`);
  const S = stagesOf(m);
  const f = async () => { try { const r = await rpc("app_live_board", { p_meeting: m.id }); if (!live()) return;
    $("#tb").innerHTML = val(r.map(x => h`<tr><td><b>${x.group_name}</b></td><td>${x.leader_name || "עוד לא נקבע"}</td><td>${x.present_count}</td><td>${x.challenge_no && `${x.challenge_no}. ${x.challenge_title || "בלי כותרת"}`}</td><td>${x.session_status === "active" ? x.stage ? S[x.stage - 1].name : S[0].name : ""}</td><td>${T.statuses.recording[x.recording_status]}</td><td>${stBadge("session", x.session_status)}</td></tr>`)); $("#upd").textContent = "עודכן ב-" + new Date().toLocaleTimeString("he-IL"); } catch (e) { if ($("#upd")) $("#upd").textContent = heErr(e); } };
  await f(); if (!live()) return; poll(f, T.limits.live_board_refresh_seconds * 1000);
  themes($("#th"), m, live);
};
async function themes(box, m, live) {
  const [L0, ss, cs] = [await q(sb.from("plenary_themes").select("*").eq("meeting_id", m.id).order("position")), await q(sb.from("sessions").select("id,group_id,status").eq("meeting_id", m.id)), null]; if (!live()) return; let L = L0;
  const miss = ss.filter(s => s.status !== "done").map(s => ME.groups.find(g => g.id === s.group_id)?.name).filter(Boolean);
  const draw = () => {
    box.innerHTML = val(h`<h2>${T.buttons.themes}</h2><p class="instr">כאן כותבים ומתקנים. במסך המליאה מופיעים רק קווים שסומנו להצגה.</p>${miss.length > 0 && L.length > 0 && h`<p class="note">${T.texts.themes_missing_groups.replace("{groups}", miss.join(", "))}</p>`}
      <ol class="edit">${L.map((x, i) => h`<li><textarea data-t="${i}" rows="2" maxlength="400" aria-label="קו משותף ${i + 1}">${x.body}</textarea><span class="mv"><label class="chk"><input type="checkbox" data-a="${i}" ${new Raw(x.status === "approved" ? "checked" : "")}> להצגה</label><button class="btn sm" data-r="${i}">מחיקה</button></span></li>`)}</ol>
      ${L.length < 5 && h`<form class="row" id="tf"><input name="b" maxlength="400" placeholder="קו משותף חדש" aria-label="קו משותף חדש" required><button class="btn">הוספה</button></form>`}`);
    $$("[data-t]", box).forEach(t => t.onchange = async () => { const x = L[t.dataset.t], b = t.value.trim(); if (!b) { t.value = x.body; return; } try { await q(sb.from("plenary_themes").update({ body: b }).eq("id", x.id)); x.body = b; toast("נשמר"); } catch (e) { toast(heErr(e), true); } });
    $$("[data-a]", box).forEach(c => c.onchange = async () => { const x = L[c.dataset.a], s = c.checked ? "approved" : "draft"; try { await q(sb.from("plenary_themes").update({ status: s }).eq("id", x.id)); x.status = s; } catch (e) { c.checked = !c.checked; toast(heErr(e), true); } });
    $$("[data-r]", box).forEach(b => b.onclick = () => busy(b, async () => { const x = L[b.dataset.r]; if (!await ask("למחוק את הקו?", "מחיקה")) return; await q(sb.from("plenary_themes").delete().eq("id", x.id)); L = L.filter(y => y !== x); draw(); }));
    const tf = $("#tf", box); if (tf) tf.onsubmit = e => { e.preventDefault(); const b = tf.b.value.trim(); if (b) busy($("button", tf), async () => { L.push(...await q(sb.from("plenary_themes").insert({ meeting_id: m.id, position: Math.max(0, ...L.map(x => x.position)) + 1, body: b }).select())); draw(); $("#tf input", box)?.focus(); }); };
  }; draw();
}
async function meetingData(m) {
  const ss = await q(sb.from("sessions").select("id,group_id,leader_id,status").eq("meeting_id", m.id)); const ids = ss.map(s => s.id), none = Promise.resolve([]);
  const [cs, ch, th] = await Promise.all([ids.length ? q(sb.from("conclusions").select("session_id,body,position,status").in("session_id", ids).eq("status", "approved").order("position")) : none, ids.length ? q(sb.from("challenges").select("session_id,title,takeaway,presenter_id,position").in("session_id", ids).order("position")) : none, q(sb.from("plenary_themes").select("body,position").eq("meeting_id", m.id).eq("status", "approved").order("position"))]);
  const pos = id => ME.groups.findIndex(g => g.id === id);
  return { th, L: ss.sort((a, b) => pos(a.group_id) - pos(b.group_id)).map(s => ({ s, g: ME.groups.find(g => g.id === s.group_id)?.name || "", c: s.status === "done" ? cs.filter(c => c.session_id === s.id) : [], ch: ch.filter(c => c.session_id === s.id) })) };
}
ROUTES.plenary = async (v, [id], live) => {
  const { ms, m } = await pickMeeting(id); if (!live()) return; if (!m) { v.innerHTML = '<h1>מסך מליאה</h1><p class="empty">עוד לא נפתח מפגש.</p>'; return; }
  let D = await meetingData(m), i = 0; if (!live()) return; const n = () => D.L.length + 1;
  const draw = () => { const x = D.L[i];
    v.innerHTML = val(h`<div class="h-row noprint pbar"><p>${meetSel(ms, m, "plenary")}</p><div class="row"><button class="btn" data-print>הדפסת סיכום המפגש</button><button class="btn main" id="fs">מסך מלא</button></div></div>
      <section class="proj noprint" id="pj"><header><span>${m.title}</span><span>${i < D.L.length ? `${i + 1} מתוך ${D.L.length}` : ""}</span></header>
      ${x ? h`<div class="pc"><h1>${x.g}</h1><p class="ld">${nm(x.s.leader_id)}</p>${x.ch.some(c => c.title) && h`<p class="cht">${x.ch.map(c => c.title).filter(Boolean).join(" · ")}</p>`}${x.c.length ? h`<ol>${x.c.map(c => h`<li>${c.body}</li>`)}</ol>` : h`<p class="wait">${T.statuses.plenary_card_waiting}</p>`}</div>`
        : h`<div class="pc"><h1>${T.buttons.themes}</h1>${D.th.length ? h`<ol>${D.th.map(c => h`<li>${c.body}</li>`)}</ol>` : h`<p class="wait">עוד לא נבחרו קווים להצגה</p>`}</div>`}
      <footer><button class="btn gold" id="pv" ${new Raw(i ? "" : "disabled")}>הקודם</button><div class="dots">${[...Array(n()).keys()].map(k => h`<button data-k="${k}" class="${k === i ? "on" : ""} ${k < D.L.length && !D.L[k].c.length ? "w" : ""}" aria-label="${k < D.L.length ? D.L[k].g : T.buttons.themes}"></button>`)}</div><button class="btn gold" id="nx" ${new Raw(i < n() - 1 ? "" : "disabled")}>הבא</button></footer></section>${summary(m, D)}`);
    $("#pv").onclick = () => go(i - 1); $("#nx").onclick = () => go(i + 1); $$("[data-k]").forEach(b => b.onclick = () => go(+b.dataset.k));
    $("#fs").onclick = () => document.documentElement.requestFullscreen?.().catch(() => toast("המסך המלא לא נפתח. אפשר ללחוץ F11", true)); };
  const go = k => { if (k >= 0 && k < n()) { i = k; draw(); } };
  const key = e => { if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || $("#modal").innerHTML) return; if (["ArrowLeft", "PageDown", " "].includes(e.key)) { e.preventDefault(); go(i + 1); } if (["ArrowRight", "PageUp"].includes(e.key)) { e.preventDefault(); go(i - 1); } };
  const fsc = () => document.body.classList.toggle("full", !!document.fullscreenElement); fsc();
  addEventListener("keydown", key); document.addEventListener("fullscreenchange", fsc); leave = () => { removeEventListener("keydown", key); document.removeEventListener("fullscreenchange", fsc); };
  draw(); poll(async () => { try { const d = await meetingData(m); if (live() && JSON.stringify(d) !== JSON.stringify(D)) { D = d; draw(); } } catch { } }, 10000);
};
const summary = (m, D) => h`<article class="sheet printonly"><h1>סיכום מפגש: ${m.title}</h1><p>${fmtDate(m.meeting_date)}${m.place && " · " + m.place}${m.topic && " · " + m.topic}</p>${D.th.length > 0 && h`<h2>${T.buttons.themes}</h2><ol>${D.th.map(c => h`<li>${c.body}</li>`)}</ol>`}${D.L.map(x => h`<section><h2>${x.g}</h2><p>${nm(x.s.leader_id)}</p>${x.c.length ? h`<ol>${x.c.map(c => h`<li>${c.body}</li>`)}</ol>` : h`<p>לא אושרו מסקנות.</p>`}</section>`)}</article>`;

ROUTES.past = async (v, [id], live) => {
  const { ms, m } = await pickMeeting(id); if (!live()) return; if (!m) { v.innerHTML = '<h1>מפגשים קודמים</h1><p class="empty">עוד לא היו מפגשים.</p>'; return; }
  const D = await meetingData(m); if (!live()) return;
  v.innerHTML = val(h`<div class="h-row noprint"><h1>מפגשים קודמים</h1><button class="btn" data-print>הדפסה</button></div><p class="noprint">${meetSel(ms, m, "past")} ${stBadge("meeting", m.status)}</p>
    <h2>${meetTitle(m)}</h2><p>${fmtDate(m.meeting_date)}${m.place && " · " + m.place}${m.topic && " · " + m.topic}</p>
    ${D.th.length > 0 && h`<section class="card hero2"><h2>${T.buttons.themes}</h2><ol class="concl">${D.th.map(c => h`<li>${c.body}</li>`)}</ol></section>`}
    ${D.L.map(x => h`<section class="card"><h2>${x.g}</h2><p class="hint">${nm(x.s.leader_id)}</p>${x.c.length ? h`<ol class="concl">${x.c.map(c => h`<li>${c.body}</li>`)}</ol>` : h`<p>אין מסקנות מאושרות.</p>`}
      ${x.ch.length > 0 && h`<details><summary>האתגרים ומה המציגים לקחו</summary><ul>${x.ch.map(c => h`<li><b>${c.title || "בלי כותרת"}</b>${c.presenter_id && ` · ${nm(c.presenter_id)}`}${c.takeaway && h`<br>${T.texts.takeaway_label}: ${c.takeaway}`}</li>`)}</ul></details>`}</section>`)}
    ${!isStaff() && h`<p class="hint">מקבוצות אחרות מוצגות מסקנות מאושרות בלבד.</p>`}`);
};
ROUTES.reports = async (v, a, live) => {
  const ms = (await q(sb.from("meetings").select("id,title,meeting_date").eq("kind", "regular").neq("status", "draft").order("meeting_date"))), ss = await q(sb.from("sessions").select("id,meeting_id,group_id")), at = await q(sb.from("attendance").select("session_id,profile_id,guest_name,present").limit(10000)); if (!live()) return;
  const mine = ME.members.filter(m => m.profile_id === ME.id && m.role === "head").map(m => m.group_id), S = Object.fromEntries(ss.map(s => [s.id, s]));
  const reg = ME.groups.filter(g => g.kind === "regular" && (isStaff() || mine.includes(g.id)));
  const use = ms.filter(m => at.some(x => S[x.session_id]?.meeting_id === m.id));
  const rows = reg.flatMap(g => ME.members.filter(m => m.group_id === g.id).map(m => ({ g: g.name, id: m.profile_id }))).sort((x, y) => x.g.localeCompare(y.g, "he", { numeric: true }) || nm(x.id).localeCompare(nm(y.id), "he"));
  const cell = (id, m) => { const x = at.find(y => y.profile_id === id && S[y.session_id]?.meeting_id === m.id); return x ? x.present ? "נוכח" : "נעדר" : ""; };
  const head = ["קבוצה", "שם", "מוסד", ...use.map(m => `${m.title} ${fmtDate(m.meeting_date)}`)], body = rows.map(r => [r.g, nm(r.id), P[r.id]?.institution, ...use.map(m => cell(r.id, m))]);
  v.innerHTML = val(h`<div class="h-row"><h1>דוח נוכחות</h1><div class="row noprint"><button class="btn" id="cs">הורדה לאקסל</button><button class="btn" data-print>הדפסה</button></div></div><p class="hint">מפגשי ניסיון אינם נכללים. תא ריק פירושו שלא סומן.</p>
    ${rows.length ? h`<div class="card scroll"><table><thead><tr>${head.map(x => h`<th>${x}</th>`)}</tr></thead><tbody>${body.map(r => h`<tr>${r.map(c => h`<td class="${c === "נעדר" ? "abs" : ""}">${c}</td>`)}</tr>`)}</tbody></table></div>` : h`<p class="empty">עוד לא שויכו מנהלים לקבוצות.</p>`}`);
  $("#cs").onclick = () => download("נוכחות.csv", csv([head, ...body]), "text/csv");
};
ROUTES.bank = async (v, a, live) => {
  let L = await q(sb.from("bank_items").select("*").order("domain").order("created_at")); if (!live()) return; let dom = "", st = isStaff() && L.some(x => x.status === "pending") ? "pending" : "active"; const sel = new Set();
  const doms = () => [...new Set([...Object.keys(T.bank), ...L.map(x => x.domain)])];
  const form = x => { const m = modal(h`<h2>${x ? "עריכת נקודה" : isStaff() ? "נקודה חדשה" : "הצעת נקודה"}</h2><form><label>תחום<select name="domain">${doms().map(d => h`<option ${new Raw(x && x.domain === d ? "selected" : "")}>${d}</option>`)}</select></label><label>הנקודה לשיח<textarea name="body" rows="3" required maxlength="300">${x && x.body}</textarea></label><p class="hint">${T.texts.free_text_hint}${!isStaff() && " הנקודה תופיע אחרי אישור."}</p><div class="row end"><button type="button" class="btn" data-x>ביטול</button><button class="btn main">שמירה</button></div></form>`);
    $("form", m.el).onsubmit = e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); busy($(".main", m.el), async () => { if (x) { await q(sb.from("bank_items").update(f).eq("id", x.id)); Object.assign(x, f); } else L.push(...await q(sb.from("bank_items").insert({ ...f, proposed_by: ME.id, status: isStaff() ? "active" : "pending" }).select())); m.close(); toast(isStaff() || x ? "נשמר" : "ההצעה נשלחה לאישור"); draw(); }); }; };
  const setSt = (ids, s) => q(sb.from("bank_items").update({ status: s }).in("id", ids)).then(() => { L.forEach(x => { if (ids.includes(x.id)) x.status = s; }); sel.clear(); draw(); });
  function draw() {
    const show = L.filter(x => (!dom || x.domain === dom) && (!isStaff() || x.status === st)), cnt = s => L.filter(x => x.status === s).length;
    v.innerHTML = val(h`<div class="h-row"><h1>מרחב הבחירה</h1><button class="btn main" id="nw">${isStaff() ? "נקודה חדשה" : "הצעת נקודה"}</button></div>
      ${isStaff() && h`<div class="tabs">${["pending", "active", "hidden"].map(s => h`<button data-st="${s}" aria-pressed="${s === st}">${T.statuses.bank[s]} (${cnt(s)})</button>`)}</div>`}
      <div class="tabs">${["", ...doms()].map(d => h`<button data-d="${d}" aria-pressed="${d === dom}">${d || "כל התחומים"}</button>`)}</div>
      ${isStaff() && st === "pending" && show.length > 0 && h`<div class="row"><button class="btn sm" id="al">סימון כל המוצגים</button><button class="btn main sm" id="ap" ${new Raw(sel.size ? "" : "disabled")}>אישור המסומנים (${sel.size})</button></div>`}
      ${show.length ? h`<ul class="items">${show.map(x => h`<li class="card">${isStaff() && st === "pending" && h`<input type="checkbox" data-c="${x.id}" aria-label="סימון" ${new Raw(sel.has(x.id) ? "checked" : "")}>`}<div><p>${x.body}</p><small>${x.domain}${x.used_count > 0 && ` · נבחרה ${x.used_count} פעמים`}${x.proposed_by && ` · ${nm(x.proposed_by)}`}${!isStaff() && x.status !== "active" && ` · ${T.statuses.bank[x.status]}`}</small></div>${isStaff() && h`<div class="row"><button class="btn sm" data-e="${x.id}">עריכה</button>${x.status !== "active" && h`<button class="btn sm main" data-on="${x.id}">${x.status === "hidden" ? "החזרה" : "אישור"}</button>`}${x.status !== "hidden" && h`<button class="btn sm" data-of="${x.id}">הסתרה</button>`}</div>`}</li>`)}</ul>` : h`<p class="empty">אין כאן נקודות.</p>`}`);
    $("#nw").onclick = () => form(); $$("[data-st]").forEach(b => b.onclick = () => { st = b.dataset.st; sel.clear(); draw(); }); $$("[data-d]").forEach(b => b.onclick = () => { dom = b.dataset.d; sel.clear(); draw(); });
    if ($("#al")) $("#al").onclick = () => { show.forEach(x => sel.add(x.id)); draw(); }; if ($("#ap")) $("#ap").onclick = e => busy(e.target, () => setSt([...sel], "active"));
    $$("[data-c]").forEach(c => c.onchange = () => { c.checked ? sel.add(c.dataset.c) : sel.delete(c.dataset.c); const b = $("#ap"); b.disabled = !sel.size; b.textContent = `אישור המסומנים (${sel.size})`; });
    $$("[data-e]").forEach(b => b.onclick = () => form(L.find(x => x.id === b.dataset.e))); $$("[data-on]").forEach(b => b.onclick = () => busy(b, () => setSt([b.dataset.on], "active"))); $$("[data-of]").forEach(b => b.onclick = () => busy(b, () => setSt([b.dataset.of], "hidden")));
  } draw();
};
ROUTES.ideas = async (v, a, live) => { const L = await q(sb.from("suggestions").select("*").order("created_at", { ascending: false })); if (!live()) return; const sc = { home: "דף הבית", room: "חדר הקבוצה", board: "לוח חי", plenary: "מליאה", past: "מפגשים קודמים", bank: "מרחב הבחירה", reports: "דוח נוכחות", meetings: "ניהול מפגשים", people: "מנהלים", settings: "הגדרות", guide: "דף הדרכה", ideas: "הצעות" };
  v.innerHTML = val(h`<h1>הצעות לשיפור</h1>${L.length ? h`<ul class="items">${L.map(x => h`<li class="card"><div><p class="pre">${x.body}</p><small>${nm(x.profile_id)} · ${sc[x.screen] || x.screen} · ${new Date(x.created_at).toLocaleString("he-IL", { dateStyle: "short", timeStyle: "short" })}</small></div><select data-i="${x.id}" aria-label="מצב ההצעה">${Object.entries(T.statuses.suggestion).map(([k, t]) => h`<option value="${k}" ${new Raw(k === x.status ? "selected" : "")}>${t}</option>`)}</select></li>`)}</ul>` : h`<p class="empty">עוד לא נשלחו הצעות.</p>`}`);
  $$("[data-i]").forEach(s => s.onchange = async () => { try { await q(sb.from("suggestions").update({ status: s.value }).eq("id", s.dataset.i)); toast("נשמר"); } catch (e) { toast(heErr(e), true); } }); };

const stageFields = S => h`<fieldset class="stf"><legend>שלבי הדיון</legend>${S.map((s, i) => h`<div class="grid3"><label>שלב ${i + 1}<input name="sn${i}" value="${s.name}" required maxlength="40"></label><label>דקות<input name="sm${i}" type="number" min="1" max="60" value="${s.minutes}" required></label><label>הנחיה<input name="si${i}" value="${s.instruction}" maxlength="200"></label></div>`)}</fieldset>`;
const readStages = f => [0, 1, 2, 3, 4].map(i => ({ n: i + 1, name: f["sn" + i].trim(), minutes: +f["sm" + i], instruction: f["si" + i].trim() }));
async function backup() { const d = await rpc("app_export_all"); download(`merhav-menahalim-${today()}.json`, JSON.stringify(d), "application/json"); toast("הגיבוי ירד. שמרו אותו במקום בטוח, יש בו פרטי קשר"); }
ROUTES.meetings = async (v, [id], live) => {
  if (id) return meetingForm(v, id, live);
  const L = await q(sb.from("meetings").select("*").order("meeting_date", { ascending: false })); if (!live()) return;
  v.innerHTML = val(h`<div class="h-row"><h1>ניהול מפגשים</h1><a class="btn main" href="#/meetings/new">מפגש חדש</a></div>${L.length ? h`<ul class="items">${L.map(m => h`<li class="card"><div><h3>${meetTitle(m)}</h3><small>${fmtDate(m.meeting_date)}${m.place && " · " + m.place} · ${m.audience === "heads" ? "ראשי הח'" : "כל הקבוצות"}</small></div>${stBadge("meeting", m.status)}<a class="btn sm" href="#/meetings/${m.id}">פתיחה</a></li>`)}</ul>` : h`<p class="empty">עוד אין מפגשים.</p>`}`);
};
async function meetingForm(v, id, live) {
  const nw = id === "new", m = nw ? { title: "", meeting_date: "", place: "", topic: "", kind: "regular", audience: "regular", status: "draft", recording_enabled: false, stages: SET.stages_default || T.stages } : await q(sb.from("meetings").select("*").eq("id", id).single());
  const ss = nw ? [] : await q(sb.from("sessions").select("id,group_id,leader_id,status").eq("meeting_id", id)); if (!live()) return; const ed = m.status !== "closed", op = (n, k, t) => h`<option value="${k}" ${new Raw(m[n] === k ? "selected" : "")}>${t}</option>`;
  v.innerHTML = val(h`<p><a href="#/meetings">לכל המפגשים</a></p><div class="h-row"><h1>${nw ? "מפגש חדש" : m.title}</h1>${!nw && stBadge("meeting", m.status)}</div>
    ${!nw && h`<section class="card"><h2>מצב המפגש</h2>${m.status === "draft" ? h`<p>המפגש עוד סגור לראשי הח'. פותחים אותו ביום המפגש, או לפני כן לניסיון.</p><button class="btn gold big" data-go="open">פתיחת המפגש</button>` : m.status === "open" ? h`<p>ראשי הח' יכולים להיכנס לחדרים. אם לא תסגרו, המפגש ייסגר לבד בסוף היום שאחרי המפגש.</p><div class="row"><a class="btn main" href="#/board/${id}">לוח מפגש חי</a><button class="btn" data-go="closed">סגירת המפגש</button></div>` : h`<p>המפגש סגור. הנוכחות והמסקנות נעולות.</p>${isAdmin() ? h`<div class="row"><button class="btn" data-go="open">פתיחה מחדש</button><button class="btn main" id="bu">${T.buttons.backup}</button></div>` : h`<p class="hint">רק מנהל המערכת יכול לפתוח מחדש.</p>`}`}</section>
    <section class="card"><h2>הקבוצות והמובילים</h2>${ss.length ? h`<ul class="items plain">${ss.sort((a, b) => ME.groups.findIndex(g => g.id === a.group_id) - ME.groups.findIndex(g => g.id === b.group_id)).map(s => h`<li><b>${ME.groups.find(g => g.id === s.group_id)?.name}</b>${isAdmin() ? h`<select data-l="${s.id}" aria-label="מוביל"><option value="">עוד לא נקבע מוביל</option>${leaders(s).map(p => h`<option value="${p.id}" ${new Raw(p.id === s.leader_id ? "selected" : "")}>${nm(p.id)}${p.id === ME.id ? " (אני)" : ""}</option>`)}</select>` : h`<span>${nm(s.leader_id) || "עוד לא נקבע"}</span>`}</li>`)}</ul><p class="hint">המוביל הוא ראש הח'. כאן ממנים ממלא מקום, או את עצמכם. למוביל צריכה להיות כניסה לאתר.</p>` : h`<p>אין קבוצות פעילות.</p>`}</section>`}
    <form class="card" id="mf"><h2>פרטים</h2><fieldset ${new Raw(ed ? "" : "disabled")} class="bare"><div class="grid2"><label>שם המפגש<input name="title" value="${m.title}" required maxlength="100"></label><label>תאריך<input name="meeting_date" type="date" value="${m.meeting_date}" required></label><label>מקום<input name="place" value="${m.place}" maxlength="100"></label><label>נושא המפגש<input name="topic" value="${m.topic}" maxlength="120" placeholder="אפשר להשאיר ריק"></label>
      <label>סוג<select name="kind">${op("kind", "regular", "רגיל")}${op("kind", "trial", "ניסיון (לא נכנס לדוחות)")}</select></label><label>משתתפים<select name="audience" ${new Raw(nw ? "" : "disabled")}>${op("audience", "regular", "כל הקבוצות")}${op("audience", "heads", "קבוצת ראשי הח' בלבד")}</select></label></div>
      <p class="note">ההקלטה תתווסף בשלב הבנייה הבא. בינתיים ראש הח' מקליד את המסקנות.</p>${stageFields(m.stages.length === 5 ? m.stages : T.stages)}</fieldset>${ed && h`<div class="row end"><button class="btn main big">${nw ? "יצירת המפגש" : "שמירה"}</button></div>`}</form>`);
  function leaders(s) { const mem = ME.members.filter(x => x.group_id === s.group_id).map(x => x.profile_id), o = Object.values(P).filter(p => p.active), r = p => p.id === s.leader_id ? 0 : mem.includes(p.id) ? 1 : p.id === ME.id ? 2 : 3; return o.sort((a, b) => r(a) - r(b) || nm(a.id).localeCompare(nm(b.id), "he")); }
  $("#mf").onsubmit = e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)), row = { title: f.title.trim(), meeting_date: f.meeting_date, place: f.place.trim(), topic: f.topic.trim(), kind: f.kind, stages: readStages(f) };
    busy($(".main", e.target), async () => { if (nw) { const [r] = await q(sb.from("meetings").insert({ ...row, audience: f.audience }).select("id")); toast("המפגש נוצר"); location.hash = "#/meetings/" + r.id; } else { await q(sb.from("meetings").update(row).eq("id", id)); toast("נשמר"); route(); } }); };
  $$("[data-go]").forEach(b => b.onclick = () => busy(b, async () => { const s = b.dataset.go, re = m.status === "closed"; const nol = ss.filter(x => !x.leader_id).length;
    if (!await ask(s === "closed" ? "לסגור את המפגש? הנוכחות והמסקנות יינעלו." : re ? "לפתוח מחדש? אפשר יהיה שוב לתקן נוכחות ומסקנות." : `לפתוח את המפגש?${nol ? ` שימו לב, ב-${nol} קבוצות עוד לא נקבע מוביל.` : ""}`, s === "closed" ? "סגירה" : "פתיחה")) return;
    await q(sb.from("meetings").update({ status: s }).eq("id", id)); if (s === "closed" && isAdmin() && await ask(T.texts.backup_reminder, T.buttons.backup, "אחר כך")) await backup(); route(); }));
  if ($("#bu")) $("#bu").onclick = e => busy(e.target, backup);
  $$("[data-l]").forEach(s => s.onchange = async () => { const x = ss.find(y => y.id === s.dataset.l); try { if (!s.value) { s.value = x.leader_id || ""; return; } await rpc("app_appoint_leader", { p_session: x.id, p_profile: s.value }); x.leader_id = s.value; toast("המוביל עודכן"); } catch (e) { s.value = x.leader_id || ""; toast(heErr(e), true); } });
}
ROUTES.people = async (v, a, live) => {
  let L, f = "", g = ""; const load = async () => { L = await rpc("app_admin_profiles"); const [gm, gs] = await Promise.all([q(sb.from("group_members").select("*").is("valid_to", null)), q(sb.from("groups").select("*").order("position"))]); ME.members = gm; ME.groups = gs; ME.head = gm.some(m => m.profile_id === ME.id && m.role === "head"); L.forEach(p => P[p.id] = p); };
  await load(); if (!live()) return; const reg = () => ME.groups.filter(x => x.kind === "regular"), mem = id => ME.members.find(m => m.profile_id === id && m.kind === "regular"), gn = id => ME.groups.find(x => x.id === id)?.name || "";
  const reload = async () => { await load(); if (live()) draw(); };
  const code = async p => { const r = await fn({ action: "code", profile_id: p.id }); p.auth_user_id = p.auth_user_id || true; return { name: nm(p.id), phone: p.phone, code: r.code }; };
  function draw() {
    const show = L.filter(p => (!g || (g === "-" ? !mem(p.id) : mem(p.id)?.group_id === g)) && (!f || [nm(p.id), p.institution, p.city, p.phone].join(" ").includes(f)));
    v.innerHTML = val(h`<div class="h-row"><h1>מנהלים וקבוצות</h1><div class="row"><button class="btn" id="im">ייבוא מאקסל</button><button class="btn" id="hc">קודים לראשי הח'</button><button class="btn main" id="ad">הוספת אדם</button></div></div>
      <details class="card"><summary><b>הקבוצות</b> <span class="cnt">${reg().length} קבוצות</span></summary><ul class="items plain">${reg().map(x => { const hd = ME.members.find(m => m.group_id === x.id && m.role === "head"); return h`<li><input data-gn="${x.id}" value="${x.name}" aria-label="שם הקבוצה" maxlength="40"><span>${hd ? "ראש הח': " + nm(hd.profile_id) : "עוד אין ראש ח'"} · ${ME.members.filter(m => m.group_id === x.id).length} חברים${!x.active && " · לא פעילה"}</span><button class="btn sm" data-ga="${x.id}">${x.active ? "הפסקת פעילות" : "החזרה לפעילות"}</button></li>`; })}</ul><button class="btn sm" id="gA">הוספת קבוצה</button></details>
      <div class="row filt"><input id="fq" placeholder="חיפוש לפי שם, מוסד, יישוב או טלפון" value="${f}" aria-label="חיפוש"><select id="fg" aria-label="סינון לפי קבוצה"><option value="">כל הקבוצות</option>${reg().map(x => h`<option value="${x.id}" ${new Raw(g === x.id ? "selected" : "")}>${x.name}</option>`)}<option value="-" ${new Raw(g === "-" ? "selected" : "")}>בלי קבוצה</option></select><span class="hint">${show.length} מתוך ${L.length}</span></div>
      <div class="card scroll"><table><thead><tr><th>שם</th><th>מוסד</th><th>טלפון</th><th>קבוצה</th><th>תפקיד</th><th>כניסה</th><th></th></tr></thead><tbody>${show.map(p => { const m = mem(p.id); return h`<tr class="${p.active ? "" : "off"}"><td><b>${nm(p.id)}</b></td><td>${[p.institution, p.city].filter(Boolean).join(", ")}</td><td dir="ltr">${p.phone}</td><td>${m && gn(m.group_id)}</td><td>${p.role !== "principal" ? T.roles[p.role] : m && m.role === "head" ? T.roles.head : T.roles.principal}</td><td>${!p.active ? "חסום" : p.auth_user_id ? "יש" : "אין"}</td><td class="row"><button class="btn sm" data-e="${p.id}">עריכה</button><button class="btn sm" data-k="${p.id}" ${new Raw(p.active && p.phone ? "" : "disabled")}>${p.auth_user_id ? "קוד חדש" : "הנפקת קוד"}</button></td></tr>`; })}</tbody></table></div>`);
    $("#fq").oninput = e => { f = e.target.value.trim(); const c = e.target.selectionStart; draw(); const i = $("#fq"); i.focus(); i.setSelectionRange(c, c); }; $("#fg").onchange = e => { g = e.target.value; draw(); };
    $("#ad").onclick = () => person(); $$("[data-e]").forEach(b => b.onclick = () => person(L.find(p => p.id === b.dataset.e))); $("#im").onclick = importDlg;
    $$("[data-k]").forEach(b => b.onclick = () => busy(b, async () => { const p = L.find(x => x.id === b.dataset.k); if (p.auth_user_id && !await ask(`להנפיק קוד חדש ל${nm(p.id)}? הקוד הקודם יפסיק לפעול.`, "קוד חדש")) return; codeBox([await code(p)], reload); }));
    $("#hc").onclick = e => busy(e.target, async () => { const hs = ME.members.filter(m => m.kind === "regular" && m.role === "head").map(m => L.find(p => p.id === m.profile_id)).filter(p => p && p.active && p.phone && !p.auth_user_id); if (!hs.length) return toast("לכל ראשי הח' שנקבעו כבר יש כניסה, או שחסר להם טלפון"); if (!await ask(`להנפיק קודים ל-${hs.length} ראשי ח' שעוד אין להם כניסה?`, "הנפקה")) return; const out = []; try { for (const p of hs) out.push(await code(p)); } finally { if (out.length) codeBox(out, reload); } });
    $$("[data-gn]").forEach(i => i.onchange = async () => { const n = i.value.trim(); if (!n) return draw(); try { await q(sb.from("groups").update({ name: n }).eq("id", i.dataset.gn)); toast("נשמר"); await load(); } catch (e) { toast(heErr(e), true); } });
    $$("[data-ga]").forEach(b => b.onclick = () => busy(b, async () => { const x = ME.groups.find(y => y.id === b.dataset.ga); await q(sb.from("groups").update({ active: !x.active }).eq("id", x.id)); await reload(); }));
    $("#gA").onclick = e => busy(e.target, async () => { let n = reg().length + 1; while (ME.groups.some(x => x.name === "קבוצה " + n)) n++; await q(sb.from("groups").insert({ name: "קבוצה " + n, position: n })); await reload(); });
  }
  function person(p) {
    const x = p || { title: "", first_name: "", last_name: "", phone: "", email: "", institution: "", city: "", role: "principal", active: true }, m = p && mem(p.id), i = (n, t, o = "") => h`<label>${t}<input name="${n}" value="${x[n]}" ${new Raw(o)}></label>`;
    const d = modal(h`<h2>${p ? "עריכת פרטים" : "הוספת אדם"}</h2><form><div class="grid2">${i("title", "תואר")}${i("first_name", "שם פרטי", "required")}${i("last_name", "שם משפחה", "required")}${i("phone", "טלפון", 'dir="ltr" inputmode="tel"')}${i("email", "מייל", 'dir="ltr" type="email"')}${i("institution", "מוסד")}${i("city", "יישוב")}
      <label>הרשאה<select name="role">${["principal", "inspector", "admin"].map(r => h`<option value="${r}" ${new Raw(x.role === r ? "selected" : "")}>${T.roles[r]}</option>`)}</select></label><label>קבוצה<select name="group"><option value="">בלי קבוצה</option>${reg().map(y => h`<option value="${y.id}" ${new Raw(m && m.group_id === y.id ? "selected" : "")}>${y.name}</option>`)}</select></label>
      <label class="chk"><input type="checkbox" name="head" ${new Raw(m && m.role === "head" ? "checked" : "")}> ראש הח' של הקבוצה</label><label class="chk"><input type="checkbox" name="active" ${new Raw(x.active ? "checked" : "")}> פעיל</label></div><p class="err" role="alert"></p><div class="row end"><button type="button" class="btn" data-x>ביטול</button><button class="btn main">שמירה</button></div></form>`, { wide: true });
    $("form", d.el).onsubmit = e => { e.preventDefault(); const y = Object.fromEntries(new FormData(e.target)), err = $(".err", d.el), ph = cleanPhone(y.phone); err.textContent = "";
      if (y.phone.trim() && !okPhone(ph)) return err.textContent = "מספר הטלפון אינו תקין"; if (y.head && !y.group) return err.textContent = "כדי לקבוע ראש ח' בוחרים קבוצה"; if (p && p.id === ME.id && (y.role !== "admin" || !y.active)) return err.textContent = "אי אפשר להסיר את ההרשאה של עצמכם"; if (p && p.auth_user_id && !ph) return err.textContent = "אי אפשר למחוק טלפון של מי שיש לו כניסה";
      const row = { title: y.title.trim(), first_name: y.first_name.trim(), last_name: y.last_name.trim(), phone: ph || null, email: y.email.trim() || null, institution: y.institution.trim(), city: y.city.trim(), role: y.role, active: !!y.active };
      busy($(".main", d.el), async () => { let id = p && p.id; if (p) { const re = p.auth_user_id && p.phone !== ph; await q(sb.from("profiles").update(row).eq("id", id)); if (re) await fn({ action: "phone", profile_id: id }); } else [{ id }] = await q(sb.from("profiles").insert(row).select("id"));
        if ((m ? m.group_id : "") !== y.group || (m && (m.role === "head") !== !!y.head) || (!m && y.group)) await rpc("app_set_membership", { p_profile: id, p_group: y.group || null, p_role: y.head ? "head" : "member" }); d.close(); toast("נשמר"); await reload(); }); };
  }
  function importDlg() {
    const C = T.import_columns, d = modal(h`<h2>ייבוא מנהלים מאקסל</h2><p>העמודות: ${C.join(", ")}. בעמודה "ראש ח'" כותבים כן או לא.</p><div class="row"><button class="btn sm" id="tp">הורדת קובץ לדוגמה</button><input type="file" id="fi" accept=".xlsx,.csv" aria-label="בחירת קובץ"></div><div id="pv"></div>`, { wide: true });
    $("#tp").onclick = () => download("מנהלים לייבוא.csv", csv([C]), "text/csv");
    $("#fi").onchange = async e => { const box = $("#pv"), file = e.target.files[0]; if (!file) return; let R; try { R = await readTable(file); } catch (x) { box.innerHTML = val(h`<p class="err">${/[א-ת]/.test(x.message) ? x.message : "לא הצלחתי לקרוא את הקובץ. שמרו אותו כ-xlsx ונסו שוב"}</p>`); return; }
      const nrm = s => String(s || "").replace(/["'׳״\s]/g, ""), hd = (R[0] || []).map(nrm), ix = C.map(c => hd.indexOf(nrm(c))), miss = C.filter((c, i) => ix[i] < 0 && [1, 2, 5].includes(i));
      if (miss.length) { box.innerHTML = val(h`<p class="err">חסרות עמודות: ${miss.join(", ")}. בדקו שהכותרות בשורה הראשונה.</p>`); return; }
      const seen = {}, heads = {}, rows = R.slice(1).map((r, n) => { const c = i => ix[i] < 0 ? "" : String(r[ix[i]] ?? "").trim(), x = { title: c(0), first_name: c(1), last_name: c(2), institution: c(3), city: c(4), phone: cleanPhone(c(5)), email: c(6), group: c(7), head: /^(כן|v|x|1|true)$/i.test(c(8)) }, er = [], wa = [];
        if (!x.first_name || !x.last_name) er.push("חסר שם"); if (!c(5)) er.push("חסר טלפון"); else if (!okPhone(x.phone)) er.push("טלפון לא תקין"); else if (seen[x.phone]) er.push("טלפון כפול, מופיע גם בשורה " + seen[x.phone]); else seen[x.phone] = n + 2;
        if (x.head && !x.group) er.push("ראש ח' בלי קבוצה"); if (x.head && x.group) { if (heads[x.group]) er.push("כבר יש ראש ח' לקבוצה הזו, בשורה " + heads[x.group]); else heads[x.group] = n + 2; }
        if (x.group && !reg().some(y => y.name === x.group)) wa.push("קבוצה חדשה תיווצר"); if (!x.group) wa.push("בלי קבוצה"); if (L.some(p => p.phone === x.phone)) wa.push("קיים, הפרטים יעודכנו"); return { x, er, wa, n: n + 2 }; });
      const bad = rows.filter(r => r.er.length).length;
      box.innerHTML = val(h`<p class="${bad ? "err" : "ok"}">${rows.length} שורות. ${bad ? `ב-${bad} שורות יש טעות. תקנו בקובץ ובחרו אותו שוב.` : "הכול תקין."}</p><div class="scroll short"><table><thead><tr><th>שורה</th><th>שם</th><th>טלפון</th><th>קבוצה</th><th>הערות</th></tr></thead><tbody>${rows.map(r => h`<tr><td>${r.n}</td><td>${[r.x.title, r.x.first_name, r.x.last_name].join(" ")}</td><td dir="ltr">${r.x.phone}</td><td>${r.x.group}${r.x.head && " (ראש ח')"}</td><td>${r.er.length > 0 && h`<span class="err">${r.er.join(", ")}</span> `}${r.wa.join(", ")}</td></tr>`)}</tbody></table></div><div class="row end"><button class="btn main" id="sv2" ${new Raw(bad || !rows.length ? "disabled" : "")}>ייבוא ${rows.length} שורות</button></div>`);
      $("#sv2").onclick = b => busy(b.target, async () => { const r = await rpc("app_import_principals", { p_rows: rows.map(y => y.x) }); d.close(); toast(`נוספו ${r.added}, עודכנו ${r.updated}`); await reload(); }); };
  }
  draw();
};
ROUTES.settings = async v => {
  v.innerHTML = val(h`<h1>הגדרות וגיבוי</h1><section class="card"><h2>גיבוי</h2><p>קובץ אחד עם כל הנתונים. כדאי להוריד אחרי כל מפגש ולשמור במקום בטוח, כי יש בו פרטי קשר.</p><button class="btn main" id="bu">${T.buttons.backup}</button></section>
    <form class="card" id="sf"><h2>ברירת המחדל למפגש חדש</h2>${stageFields(SET.stages_default || T.stages)}<div class="row end"><button class="btn main">שמירה</button></div></form>
    <form class="card" id="gf"><h2>מונחים מקצועיים לתמלול</h2><label>מונח בכל שורה<textarea name="g" rows="8">${(SET.glossary || []).join("\n")}</textarea></label><p class="hint">הרשימה תשמש את התמלול, כשההקלטה תתווסף.</p><div class="row end"><button class="btn main">שמירה</button></div></form>`);
  $("#bu").onclick = e => busy(e.target, backup); const sv = (k, x, b) => busy(b, async () => { const r = await q(sb.from("settings").update({ value: x }).eq("key", k).select("key")); if (!r.length) throw { message: "not_allowed" }; SET[k] = x; toast("נשמר"); });
  $("#sf").onsubmit = e => { e.preventDefault(); sv("stages_default", readStages(Object.fromEntries(new FormData(e.target))), $("button", e.target)); }; $("#gf").onsubmit = e => { e.preventDefault(); sv("glossary", [...new Set(e.target.g.value.split("\n").map(s => s.trim()).filter(Boolean))], $("button", e.target)); };
};

boot();