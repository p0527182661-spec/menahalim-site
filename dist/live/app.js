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
const ERR = { poll_needs_conclusions: "אפשר לפתוח הצבעה רק במפגש פתוח, אחרי שיש בו לפחות שתי מסקנות מאושרות", poll_closed: "ההצבעה נסגרה",
  mail_prefs_email_check: "כתובת המייל אינה תקינה",
  view_only: "מצב צפייה בלבד. שום דבר לא נשמר ולא השתנה", close_before_delete: "אי אפשר למחוק סדנה פתוחה. סגרו אותה קודם", meeting_not_open: "הסדנה אינה פתוחה", not_allowed: "אין לכם הרשאה לפעולה הזו", conclusions_count: "אפשר לאשר בין מסקנה אחת ל-5 מסקנות", only_admin_reopens: "רק מנהל המערכת יכול לפתוח מפגש שנסגר",
  illegal_session_transition: "מצב הדיון השתנה בינתיים. רעננו את הדף", illegal_meeting_transition: "מצב המפגש השתנה בינתיים. רעננו את הדף",
  audience_is_fixed: "אי אפשר לשנות את סוג הקבוצות אחרי שהמפגש נוצר", profiles_phone_key: "מספר הטלפון כבר רשום אצל אדם אחר", groups_name_key: "כבר יש קבוצה בשם הזה", profiles_phone_check: "מספר הטלפון אינו תקין" };
const isNet = e => !!e && (!e.code || /^PGRST30/.test(e.code)) && (!navigator.onLine || /fetch|network|load failed|timeout|JWT expired/i.test(e.message || ""));
function heErr(e) {
  if (isNet(e)) return "אין חיבור לאינטרנט. נסו שוב כשהחיבור יחזור";
  const m = (e && (e.message || String(e))) || ""; for (const k in ERR) if (m.includes(k)) return ERR[k];
  if (e && e.code === "42501") return "הפעולה לא נשמרה. ייתכן שהמפגש אינו פתוח, או שאין לכם הרשאה";
  return "משהו השתבש. נסו שוב, ואם זה חוזר פנו למנהל המערכת" + (e && e.code ? " (" + e.code + ")" : "");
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

const T = {"site":{"name":"מרחב המנהלים","tagline":"הבית הדיגיטלי של מנהלי החינוך המיוחד במחוז החרדי","lang":"he","dir":"rtl"},"roles":{"admin":"מנהל מערכת","inspector":"מפקח","principal":"מנהל","head":"מנהל חץ","substitute":"ממלא מקום"},"stages":[{"n":1,"name":"בחירה","minutes":3,"instruction":"במה דנים היום?"},{"n":2,"name":"הצגה","minutes":7,"instruction":"המציג מתאר את האתגר. שאר חברי הקבוצה מקשיבים."},{"n":3,"name":"חקר","minutes":3,"instruction":"שואלים שאלות הבנה בלבד. עדיין לא מייעצים."},{"n":4,"name":"סבב תובנות ועצות","minutes":7,"instruction":"כל אחד בתורו: תובנה או עצה אחת למציג."},{"n":5,"name":"סיכום","minutes":3,"instruction":"מה המציג לוקח מהדיון?"}],"challenge_sources":{"desk":"אתגר משולחן המנהל","bank":"בחירה ממרחב הבחירה","topic":"נושא המפגש"},"statuses":{"meeting":{"draft":"טיוטה","open":"פתוח","closed":"סגור"},"session":{"pending":"טרם התחיל","active":"פעיל","concluding":"בהכנת מסקנות","done":"הושלם"},"conclusion":{"draft":"טיוטה","approved":"מאושרת"},"plenary_card_waiting":"ממתין","recording":{"none":"ללא הקלטה","recording":"מקליט","reconnecting":"מתחבר מחדש","stopped":"ההקלטה הסתיימה"},"suggestion":{"new":"חדש","in_progress":"בטיפול","done":"בוצע"},"bank":{"pending":"ממתין לאישור","active":"פעיל","hidden":"מוסתר"}},"texts":{"recording_notice":"הדיון מוקלט ומתומלל, כדי להפיק ממנו מסקנות. הדיון עוסק בדוגמאות בלבד, שייתכן שלא קרו במציאות. אין להזכיר שמות של תלמידים, של אנשי צוות או של הורים, ולא פרטים מזהים אחרים.","recording_checkbox":"הודעתי למשתתפים שהדיון מוקלט.","free_text_hint":"בלי שמות ובלי פרטים מזהים.","recording_warning":"ההקלטה פועלת. אל תסגרו את המחשב ואת הדפדפן.","game_disclaimer":"המשחק אינו כלי אבחון. הוא מחדד את העין ומכוון לבירור.","upload_warning":"אל תסגרו את המחשב עד שההעלאה מסתיימת","sound_ok":"נשמע טוב","sound_bad":"קרבו את המחשב למרכז, או חברו מיקרופון","mic_help":"הדפדפן לא קיבל גישה למיקרופון. לחצו על סמל ההרשאות שליד שורת הכתובת, אשרו שימוש במיקרופון ונסו שוב.","not_leader":"רק מוביל הקבוצה מפעיל את הדיון","meeting_not_open":"המפגש עוד לא נפתח, או כבר נסגר","what_happened_since":"מה קרה מאז?","takeaway_label":"מה המציג לוקח","partial_transcript":"חלק מהדיון עוד לא תומלל. אפשר להמשיך, ולהשלים בעצמכם מה שחסר.","summary_failed":"הסיכום האוטומטי לא הצליח. אפשר להקליד את המסקנות.","conclusions_recommended":"מומלץ לכתוב 3 עד 5 מסקנות","themes_missing_groups":"בלי הקבוצות: {groups}","themes_overwrite":"ליצור קווים מחדש? התיקונים הקודמים יוחלפו.","offline":"אין חיבור לאינטרנט. אפשר להמשיך כרגיל, והכול יישמר כשהחיבור יחזור.","backup_reminder":"המפגש נסגר. כדאי להוריד עכשיו גיבוי של כל הנתונים.","login_failed":"מספר הטלפון או הקוד אינם נכונים"},"buttons":{"start_recording":"התחל הקלטה","continue_without":"המשך בלי הקלטה","next_stage":"לשלב הבא","another_challenge":"אתגר נוסף","end_session":"סיום הדיון","approve":"אישור ושליחה למליאה","reopen":"פתיחה לתיקון","themes":"קווים משותפים","suggest":"הצעה לשיפור","backup":"הורדת גיבוי"},"limits":{"sound_check_seconds":20,"chunk_max_seconds":120,"chunk_overlap_seconds":2,"live_retries_before_fallback":3,"wait_for_transcript_minutes":3,"summary_attempts":2,"audio_max_days":7,"live_board_refresh_seconds":15,"login_days":30,"login_code_digits":8},"import_columns":["תואר","שם פרטי","שם משפחה","מוסד","יישוב","טלפון","מייל","קבוצה","מנהל חץ"],"glossary":["תח\"י","תל\"א","סל אישי","ועדת זכאות ואפיון","מתי\"א","מנהל החץ","חנ\"מ","מרחב הבחירה","שולחן המנהל","סבב תובנות","משגיח","מגיד שיעור","חברותא"],"game":{"slug":"one-sign","name":"סימן אחד, כמה אפשרויות","steps":["מתחלקים לצוותים של 3 עד 4 משתתפים.","המנחה חושף את חזית הקלף: סימן אחד שנצפה אצל תלמיד.","לכל צוות שתי דקות לכתוב הסברים אפשריים, ושאלה אחת שכדאי לברר.","המנחה חושף את גב הקלף.","נקודה לכל אפשרות שמופיעה בגב הקלף, ושתי נקודות לשאלת בירור שקרובה לשאלת ההבחנה.","סבב סיום: כל משתתף אומר סימן אחד שהוא מכיר מהמוסד שלו, ושאלה אחת שיברר לגביו השבוע."],"timer_seconds":120,"stop_card_text":"כאן לא ממתינים. מפנים מהר.","credit":"התוכן מבוסס על \"מדריך מתומצת ללקויות ולמאפייניהן\", בעריכת פינחס וגשל","cards":[{"position":1,"front":"קריאה איטית ושגויה","back":"לקות למידה, לקות ראייה, לקות שפה, משכל גבולי","question":"האם ההבנה השמיעתית טובה? האם נבדקה ראייה?","stop_card":false},{"position":2,"front":"לא מקשיב, נראה מרוחק","back":"ADHD, מוגבלות שמיעה, לקות שפה, חרדה או דיכאון","question":"האם זה קורה גם בשיחה אישית בשקט? האם נבדקה שמיעה?","stop_card":false},{"position":3,"front":"התפרצויות והתנהגות מפריעה","back":"הפרעה התנהגותית-רגשית, ADHD, אוטיזם (הצפה חושית), לקות למידה ותסכול","question":"מה קורה מיד לפני ההתפרצות? האם יש שינוי, רעש או מטלה קשה?","stop_card":false},{"position":4,"front":"קושי חברתי","back":"אוטיזם, לקות שפה (פרגמטית), ADHD, חרדה חברתית, מוגבלות שמיעה","question":"באילו מצבים הקושי מופיע? האם יש גם התנהגויות ותחומי עניין מצומצמים? איך הוא מתקשר עם מבוגרים ועם בני משפחה?","stop_card":false},{"position":5,"front":"פער בין בעל-פה לכתב","back":"לקות למידה (קריאה/כתיבה), מוגבלות מוטורית, לקות ראייה","question":"מה קורה כשמקריאים לו או כשהוא מקליד?","stop_card":false},{"position":6,"front":"קושי כללי בכל התחומים","back":"משכל גבולי או מוגבלות שכלית, עיכוב התפתחותי","question":"האם יש פרופיל של פערים, או קושי אחיד? מה מצב העצמאות?","stop_card":false},{"position":7,"front":"שומע אך לא מבין ברעש או בהוראות ארוכות","back":"הפרעה בעיבוד שמיעתי, מוגבלות שמיעה, לקות שפה, ADHD","question":"האם בדיקת השמיעה תקינה? האם הקושי מופיע גם בשקט?","stop_card":false},{"position":8,"front":"סרבול, כתב יד חלש וקושי בארגון","back":"DCD, NVLD, ADHD","question":"האם יש גם קושי חזותי-מרחבי או קושי קשב?","stop_card":false},{"position":9,"front":"\"נתקע\" לשניות ונראה מנותק","back":"ADHD (קשבי), התקפי היעדרות באפילפסיה","question":"האם הניתוק קצר ופתאומי, עם מבט קפוא או מצמוץ, והוא אינו זוכר אותו? - במקרה כזה הפניה לנוירולוג","stop_card":true},{"position":10,"front":"ירידה חדה אצל תלמיד שתפקד","back":"הפרעה נפשית, מצוקה משפחתית, מצב רפואי, פגיעת ראש","question":"מה השתנה בחייו לאחרונה? - מצריך הפניה מהירה","stop_card":true}]},"bank_status":"pending","bank":{"עבודה עם הצוות":1,"קשר עם ההורים":1,"התאמות ותח\"י":1,"אקלים ומשמעת":1,"קליטה ומעברים":1,"ניהול יומיומי":1},"avot":[["אבות א, א","הֱווּ מְתוּנִים בַּדִּין, וְהַעֲמִידוּ תַלְמִידִים הַרְבֵּה, וַעֲשׂוּ סְיָג לַתּוֹרָה"],["אבות א, ב","עַל שְׁלשָׁה דְבָרִים הָעוֹלָם עוֹמֵד, עַל הַתּוֹרָה וְעַל הָעֲבוֹדָה וְעַל גְּמִילוּת חֲסָדִים"],["אבות א, ו","עֲשֵׂה לְךָ רַב, וּקְנֵה לְךָ חָבֵר, וֶהֱוֵי דָן אֶת כָּל הָאָדָם לְכַף זְכוּת"],["אבות א, יב","הֱוֵי מִתַּלְמִידָיו שֶׁל אַהֲרֹן, אוֹהֵב שָׁלוֹם וְרוֹדֵף שָׁלוֹם, אוֹהֵב אֶת הַבְּרִיּוֹת וּמְקָרְבָן לַתּוֹרָה"],["אבות א, יד","אִם אֵין אֲנִי לִי, מִי לִי. וּכְשֶׁאֲנִי לְעַצְמִי, מָה אֲנִי. וְאִם לֹא עַכְשָׁיו, אֵימָתָי"],["אבות א, טו","אֱמֹר מְעַט וַעֲשֵׂה הַרְבֵּה, וֶהֱוֵי מְקַבֵּל אֶת כָּל הָאָדָם בְּסֵבֶר פָּנִים יָפוֹת"],["אבות א, יז","וְלֹא הַמִּדְרָשׁ הוּא הָעִקָּר, אֶלָּא הַמַּעֲשֶׂה"],["אבות א, יח","עַל שְׁלשָׁה דְבָרִים הָעוֹלָם עוֹמֵד, עַל הַדִּין וְעַל הָאֱמֶת וְעַל הַשָּׁלוֹם"],["אבות ב, א","וֶהֱוֵי זָהִיר בְּמִצְוָה קַלָּה כְבַחֲמוּרָה, שֶׁאֵין אַתָּה יוֹדֵעַ מַתַּן שְׂכָרָן שֶׁל מִצְוֹת"],["אבות ב, ב","וְכָל הָעֲמֵלִים עִם הַצִּבּוּר, יִהְיוּ עֲמֵלִים עִמָּהֶם לְשֵׁם שָׁמַיִם"],["אבות ב, ד","אַל תִּפְרֹשׁ מִן הַצִּבּוּר"],["אבות ב, ד","וְאַל תָּדִין אֶת חֲבֵרְךָ עַד שֶׁתַּגִּיעַ לִמְקוֹמוֹ"],["אבות ב, ה","וְלֹא הַבַּיְשָׁן לָמֵד, וְלֹא הַקַּפְּדָן מְלַמֵּד"],["אבות ב, ה","וּבְמָקוֹם שֶׁאֵין אֲנָשִׁים, הִשְׁתַּדֵּל לִהְיוֹת אִישׁ"],["אבות ב, י","יְהִי כְבוֹד חֲבֵרְךָ חָבִיב עָלֶיךָ כְּשֶׁלָּךְ, וְאַל תְּהִי נוֹחַ לִכְעֹס"],["אבות ב, יב","וְכָל מַעֲשֶׂיךָ יִהְיוּ לְשֵׁם שָׁמָיִם"],["אבות ב, טו","הַיּוֹם קָצָר וְהַמְּלָאכָה מְרֻבָּה"],["אבות ב, טז","לֹא עָלֶיךָ הַמְּלָאכָה לִגְמֹר, וְלֹא אַתָּה בֶן חוֹרִין לִבָּטֵל מִמֶּנָּה"],["אבות ג, י","כָּל שֶׁרוּחַ הַבְּרִיּוֹת נוֹחָה הֵימֶנּוּ, רוּחַ הַמָּקוֹם נוֹחָה הֵימֶנּוּ"],["אבות ג, יב","וֶהֱוֵי מְקַבֵּל אֶת כָּל הָאָדָם בְּשִׂמְחָה"],["אבות ג, יג","סְיָג לַחָכְמָה, שְׁתִיקָה"],["אבות ג, יז","אִם אֵין תּוֹרָה, אֵין דֶּרֶךְ אֶרֶץ. אִם אֵין דֶּרֶךְ אֶרֶץ, אֵין תּוֹרָה"],["אבות ג, יז","אִם אֵין קֶמַח, אֵין תּוֹרָה. אִם אֵין תּוֹרָה, אֵין קֶמַח"],["אבות ד, א","אֵיזֶהוּ חָכָם, הַלּוֹמֵד מִכָּל אָדָם"],["אבות ד, א","אֵיזֶהוּ מְכֻבָּד, הַמְכַבֵּד אֶת הַבְּרִיּוֹת"],["אבות ד, ג","אַל תְּהִי בָז לְכָל אָדָם, וְאַל תְּהִי מַפְלִיג לְכָל דָּבָר, שֶׁאֵין לְךָ אָדָם שֶׁאֵין לוֹ שָׁעָה וְאֵין לְךָ דָבָר שֶׁאֵין לוֹ מָקוֹם"],["אבות ד, ה","וְהַלּוֹמֵד עַל מְנָת לַעֲשׂוֹת, מַסְפִּיקִין בְּיָדוֹ לִלְמֹד וּלְלַמֵּד לִשְׁמֹר וְלַעֲשׂוֹת"],["אבות ד, ח","וְאַל תֹּאמַר קַבְּלוּ דַעְתִּי, שֶׁהֵן רַשָּׁאִין וְלֹא אָתָּה"],["אבות ד, יא","כָּל כְּנֵסִיָּה שֶׁהִיא לְשֵׁם שָׁמַיִם, סוֹפָהּ לְהִתְקַיֵּם"],["אבות ד, יב","יְהִי כְבוֹד תַּלְמִידְךָ חָבִיב עָלֶיךָ כְּשֶׁלְּךָ"],["אבות ד, טו","הֱוֵי מַקְדִּים בִּשְׁלוֹם כָּל אָדָם"],["אבות ד, כ","אַל תִּסְתַּכֵּל בַּקַּנְקַן, אֶלָּא בְמַה שֶּׁיֶּשׁ בּוֹ"]]};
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

// הקלטה בשני מסלולים: תמלול חי, ומקטעי גיבוי שנשמרים במחשב ועולים לאתר. תקלה באחד אינה עוצרת את השני.
// כל הזמנים הם אלפיות שנייה מתחילת ההקלטה של הדיון (sessions.recording_started_at)
const ai = body => fn(body, "discussion-ai");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const recOk = () => !!(navigator.mediaDevices && window.MediaRecorder && window.indexedDB && MediaRecorder.isTypeSupported("audio/webm;codecs=opus"));
const DB = {
  open() { return this.p = this.p || new Promise((ok, no) => { const r = indexedDB.open("mm-audio", 1); r.onupgradeneeded = () => { r.result.createObjectStore("chunks", { keyPath: "id" }); r.result.createObjectStore("parts", { keyPath: ["id", "n"] }); }; r.onsuccess = () => ok(r.result); r.onerror = () => { this.p = null; no(r.error); }; }); },
  async tx(f, mode = "readwrite") { const d = await this.open(); return new Promise((ok, no) => { const t = d.transaction(["chunks", "parts"], mode); let out; const r = f(t.objectStore("chunks"), t.objectStore("parts")); if (r) r.onsuccess = () => out = r.result; t.oncomplete = () => ok(out); t.onerror = t.onabort = () => no(t.error); }); },
  chunks: () => DB.tx(c => c.getAll(), "readonly"), parts: () => DB.tx((c, p) => p.getAll(), "readonly"),
  range: id => IDBKeyRange.bound([id, -1], [id, 1e9])
};
// ===== העלאה ותמלול של המקטעים. פועל גם אחרי רענון, ומכל דף באתר =====
const Up = {
  busy: false, kick() { this.tick().catch(e => console.error("upload", e)); },
  async tick() {
    if (this.busy || !ME) return; this.busy = true;
    try { const f = async () => { await this.sealOld(); if (navigator.onLine) await this.run(); }; navigator.locks ? await navigator.locks.request("mm-up", { ifAvailable: true }, l => l && f()) : await f(); }
    finally { this.busy = false; dispatchEvent(new Event("rec")); }
  },
  // מקטע שנשאר פתוח כשהדף נסגר באמצע
  async sealOld() {
    const by = {}; (await DB.parts()).forEach(p => (by[p.id] = by[p.id] || []).push(p));
    for (const id in by) if (!Rec.cur.has(id) && Date.now() - Math.max(...by[id].map(p => p.at)) > 20000) await Rec.seal(id, false);
    for (const c of await DB.chunks()) if (Date.now() - c.at > T.limits.audio_max_days * 864e5) await DB.tx(s => { s.delete(c.id); });
  },
  async run() {
    for (const c of (await DB.chunks()).sort((a, b) => a.at - b.at)) {
      if (c.next > Date.now()) continue;
      try {
        if (!c.up) await this.send(c);
        const g = Rec.gaps(c); if (!g) continue;
        await ai({ action: "transcribe", session_id: c.sid, seq: c.seq, gaps: g }); await DB.tx(s => { s.delete(c.id); });
      } catch (e) { if (isNet(e) || !navigator.onLine) return; console.error("chunk", e); c.tries = (c.tries || 0) + 1; c.next = Date.now() + Math.min(600000, 5000 * 2 ** c.tries); c.err = heErr(e); await DB.tx(s => { s.put(c); }); }
    }
  },
  async send(c) {
    const path = `${c.sid}/${c.id}.webm`, { error } = await sb.storage.from("audio").upload(path, c.blob, { contentType: "audio/webm" });
    if (error && !/exist|duplicate/i.test(error.message + (error.error || ""))) throw error;
    for (let i = 0; ; i++) {
      const L = await q(sb.from("audio_chunks").select("seq,path").eq("session_id", c.sid)), me = L.find(x => x.path === path);
      if (me) { c.seq = me.seq; break; }
      const seq = Math.max(0, ...L.map(x => x.seq)) + 1, r = await sb.from("audio_chunks").insert({ session_id: c.sid, seq, path, start_ms: c.start, end_ms: c.end });
      if (!r.error) { c.seq = seq; break; } if (r.error.code !== "23505" || i > 5) throw r.error;
    }
    const k = "upl:" + c.sid; store.set(k, [...new Set([...store.get(k, []), c.id])]); c.up = true; c.tries = 0; await DB.tx(s => { s.put(c); });
  },
  async left(sid) { const L = (await DB.chunks()).filter(c => c.sid === sid), n = new Set((await DB.parts()).filter(p => p.sid === sid).map(p => p.id)).size; return { up: L.filter(c => !c.up).length + n, all: L.length + n, err: L.map(c => c.err).filter(Boolean)[0] }; },
  // כמה מקטעים הוקלטו בסך הכול: מה שעלה, ומה שעוד במחשב
  async total(sid) { const ids = new Set(store.get("upl:" + sid, [])); [...await DB.chunks(), ...await DB.parts()].filter(c => c.sid === sid).forEach(c => ids.add(c.id)); try { (await q(sb.from("audio_chunks").select("path").eq("session_id", sid))).forEach(x => ids.add(x.path.split("/")[1].replace(".webm", ""))); } catch { } return ids.size; }
};
setInterval(() => VIEW || Up.kick(), 4000);

const Rec = {
  on: false, sid: null, live: "off", fails: 0, cur: new Set(), text: [], level: 0, skip: 0, L: null,
  rel() { return this.base + performance.now() - this.p0; },
  changed() { dispatchEvent(new Event("rec")); },
  mic: () => navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: true, autoGainControl: true } }),
  recorder(ms, data, stop) { const m = new MediaRecorder(this.stream, { mimeType: "audio/webm;codecs=opus", audioBitsPerSecond: 32000 }); m.ondataavailable = e => { if (e.data.size) data(e.data); }; m.onstop = stop || null; m.start(ms); return m; },
  async start(sid, t0, stream, where) {
    if (this.on) return; Object.assign(this, { on: true, sid, stream, where, base: Math.max(0, Date.now() - t0), p0: performance.now(), fails: 0, live: "connecting", skip: 0, text: store.get("txt:" + sid, []), quiet: 0, warned: false, st: null });
    this.Q = new Queue("qs:" + sid, () => { }); this.meter = levelMeter(stream, l => { this.level = l; this.quiet = l > .06 ? 0 : this.quiet + .1; if (this.quiet > 60 && !this.warned) { this.warned = true; toast("כבר דקה לא נשמע קול. בדקו שהמיקרופון מחובר ואינו מושתק", true); } if (l > .06) this.warned = false; });
    stream.getAudioTracks()[0].onended = () => { if (this.on) { toast("המיקרופון התנתק", true); this.stop(true); } };
    this.chunk = this.cut(false); const every = (T.limits.chunk_max_seconds - T.limits.chunk_overlap_seconds) * 1000;
    this.rot = setInterval(() => { const old = this.chunk; this.chunk = this.cut(true); setTimeout(() => old.end(true), T.limits.chunk_overlap_seconds * 1000); }, window.MM_CHUNK || every);
    this.awake(); this.vis = () => { if (document.visibilityState === "visible") this.awake(); }; document.addEventListener("visibilitychange", this.vis); this.status("recording"); this.dial(); this.changed();
  },
  async awake() { try { this.lock = await navigator.wakeLock.request("screen"); } catch { } },
  status(s) { if (!this.on || this.st === s) return; this.st = s; this.Q.add({ k: "upd", t: "sessions", id: this.sid, v: { recording_status: s } }); },
  // --- גיבוי ---
  cut(ov) {
    const id = uid(), sid = this.sid, start = Math.round(this.rel()); let n = 0, wr = Promise.resolve(), done; const fin = new Promise(r => done = r); this.cur.add(id);
    const m = this.recorder(5000, blob => { const p = { id, sid, n: n++, start, end: Math.round(this.rel()), ov, blob, at: Date.now() }; wr = wr.then(() => DB.tx((c, s) => { s.put(p); })).catch(e => { console.error("save", e); toast("אין מקום לשמור את ההקלטה במחשב הזה", true); }); }, async () => { await wr; try { await this.seal(id, m.ovN); } catch (e) { console.error("seal", e); } this.cur.delete(id); done(); Up.kick(); });
    return { end: ovN => { m.ovN = ovN; if (m.state !== "inactive") m.stop(); return fin; } };
  },
  async seal(id, ovN) {
    const P = (await DB.parts()).filter(p => p.id === id).sort((a, b) => a.n - b.n); if (!P.length) return; const a = P[0], end = Math.max(a.start + 1, P[P.length - 1].end), half = T.limits.chunk_overlap_seconds * 500;
    // החפיפה מתחלקת בין שני המקטעים, ולכן משפט אינו מופיע פעמיים
    const c = { id, sid: a.sid, start: a.start, end, from: a.start + (a.ov ? half : 0), to: end - (ovN ? half : 0), blob: new Blob(P.map(p => p.blob), { type: "audio/webm" }), at: Date.now() };
    await DB.tx((s, p) => { s.put(c); p.delete(DB.range(id)); });
  },
  // אילו חלקים במקטע לא תומללו בזמן אמת. null פירושו: עוד מוקדם לדעת
  gaps(c) {
    const L = this.sid === c.sid ? this.L : null, age = Date.now() - c.at;
    if (L && L.t0 != null && L.t0 < c.to) { if (!L.ok) return null; if (L.safe < c.to) { if (age < 30000) return null; if (!L.fz) { L.fz = true; try { L.ws.send('{"type":"finalize"}'); } catch { } return null; } if (age < 60000) return null; this.skip = Math.max(this.skip, c.to); } }
    let g = [[c.from, c.to]]; for (const [a, b] of store.get("cov:" + c.sid, [])) g = g.flatMap(([x, y]) => b <= x || a >= y ? [[x, y]] : [[x, a], [b, y]].filter(([p, r]) => r > p));
    return g.filter(([a, b]) => b - a > 700).map(x => x.map(Math.round));
  },
  // --- תמלול חי ---
  async dial() {
    if (!this.on || this.L) return; if (!navigator.onLine) { this.setLive("waiting"); return this.again(3000); }
    this.setLive("connecting"); const L = this.L = { ok: false, t0: null, safe: 0, buf: null, at: Date.now() };
    try { const k = await ai({ action: "stt-key", session_id: this.sid }); if (this.L !== L || !this.on) return; L.ws = new WebSocket(k.url, ["soniox-api-key", k.key]);
      L.ws.onopen = () => { if (this.L !== L || !this.on) return L.ws.close(); L.ws.send(JSON.stringify(k.config)); L.t0 = L.safe = this.rel(); L.mr = this.recorder(250, b => { if (L.ws.readyState === 1) L.ws.send(b); }, () => { if (L.ending && L.ws.readyState === 1) L.ws.send(""); }); };
      L.ws.onmessage = e => { try { this.got(L, JSON.parse(e.data)); } catch (x) { console.error("stt", x); this.drop(L); } }; L.ws.onclose = L.ws.onerror = () => this.drop(L);
      L.to = setTimeout(() => { if (!L.ok) this.drop(L); }, 15000);
    } catch (e) { console.error("stt-key", e); this.err = e.he || ""; this.drop(L, isNet(e)); }
  },
  got(L, m) {
    if (this.L !== L) return; if (m.error_code) { console.error("stt", m.error_code, m.error_type); return this.drop(L); }
    if (!L.ok) { L.ok = true; this.fails = 0; this.setLive("on"); }
    for (const t of m.tokens || []) { if (!t.is_final) continue; if (/^<\w+>$/.test(t.text)) { this.flush(L); continue; } const a = L.t0 + (t.start_ms || 0), b = L.t0 + (t.end_ms || t.start_ms || 0); if (b <= this.skip) continue;
      const u = L.buf, sp = t.speaker || ""; if (u && (u.sp !== sp || a - u.b > 2000 || (u.t.length > 220 && /^\s/.test(t.text)))) this.flush(L); if (!L.buf) L.buf = { a, b, sp, t: "" }; L.buf.t += t.text; L.buf.b = b; }
    L.end = Math.max(L.end || 0, L.t0 + (m.final_audio_proc_ms || 0)); this.cover(L); if (m.finished) { L.fin = true; this.drop(L); }
  },
  flush(L) { const u = L.buf; L.buf = null; if (!u || !u.t.trim()) return; const v = { session_id: this.sid, start_ms: Math.round(u.a), end_ms: Math.max(Math.round(u.a), Math.round(u.b)), speaker: u.sp ? "דובר " + u.sp : "", body: u.t.trim(), source: "live" }; this.Q.add({ k: "ins", t: "transcript_segments", v }); this.text = [...this.text, { s: v.speaker, b: v.body }].slice(-12); store.set("txt:" + this.sid, this.text); this.changed(); },
  // רק מה שכבר נשמר נחשב מתומלל
  cover(L) { const b = L.buf ? L.buf.a : Math.max(L.safe, L.end || 0); if (b <= L.safe) return; L.safe = b; const k = "cov:" + this.sid, C = store.get(k, []), x = C.find(y => y[0] === L.t0); x ? x[1] = b : C.push([L.t0, b]); store.set(k, C); },
  drop(L, net) {
    if (this.L !== L) return; clearTimeout(L.to); if (L.t0 != null) { this.flush(L); this.cover(L); } this.L = null; if (L.mr && L.mr.state !== "inactive") L.mr.stop(); if (L.ws) { L.ws.onclose = L.ws.onerror = L.ws.onmessage = null; try { L.ws.close(); } catch { } } if (L.done) L.done(); if (!this.on) return;
    if (!navigator.onLine || net) { this.setLive("waiting"); return this.again(3000); } if (!L.ok) this.fails++;
    if (this.fails >= T.limits.live_retries_before_fallback) return this.setLive("fallback"); this.setLive("connecting"); this.again(L.ok ? 500 : 2000);
  },
  again(ms) { clearTimeout(this.re); this.re = setTimeout(() => this.dial(), ms); },
  setLive(s) { this.live = s; this.status(s === "waiting" ? "reconnecting" : "recording"); this.changed(); },
  async stop(lost) {
    if (!this.on) return this.stopping; this.on = false; clearInterval(this.rot); clearTimeout(this.re); document.removeEventListener("visibilitychange", this.vis); this.lost = !!lost;
    this.Q.ops = this.Q.ops.filter((o, i) => (this.Q.busy && !i) || o.t !== "sessions"); this.Q.save();
    return this.stopping = (async () => {
      const L = this.L; if (L && L.ok && L.mr) { const end = new Promise(r => L.done = r); L.ending = true; if (L.mr.state !== "inactive") L.mr.stop(); await Promise.race([end, sleep(10000)]); } if (this.L) this.drop(this.L);
      await this.chunk.end(false); this.stream.getTracks().forEach(t => { t.onended = null; t.stop(); }); this.meter(); if (this.lock) this.lock.release().catch(() => { }); this.live = "off";
      for (let i = 0; i < 15 && this.Q.ops.length && navigator.onLine; i++) await sleep(200);
      this.changed(); Up.kick();
    })();
  }
};
function levelMeter(stream, f) {
  const c = new (window.AudioContext || window.webkitAudioContext)(), a = c.createAnalyser(), s = c.createMediaStreamSource(stream), d = new Float32Array(a.fftSize = 2048); s.connect(a); if (c.state === "suspended") c.resume().catch(() => { });
  const t = setInterval(() => { a.getFloatTimeDomainData(d); let x = 0; for (const v of d) x += v * v; const db = 10 * Math.log10(x / d.length + 1e-9); f(Math.max(0, Math.min(1, (db + 60) / 50))); }, 100);
  return () => { clearInterval(t); s.disconnect(); c.close().catch(() => { }); };
}
// הודעה למשתתפים, סימון, הרשאת מיקרופון ובדיקת קול. מחזיר מיקרופון פתוח, או null
const recSetup = () => new Promise(res => {
  let stream = null, given = false, off = null, dead = false; const quit = () => { if (off) off(); off = null; };
  const m = modal(h`<h2>הכנה להקלטה</h2><p class="hint">מקריאים למשתתפים:</p><p class="note big">${T.texts.recording_notice}</p><label class="chk"><input type="checkbox" id="rk"> ${T.texts.recording_checkbox}</label><div id="rt"></div><div class="row end"><button class="btn" data-x>ביטול</button><button class="btn" id="rc" disabled>בדיקת קול</button><button class="btn gold" id="rs" disabled>${T.buttons.start_recording}</button></div>`, { sticky: true, onclose: () => { dead = true; quit(); if (!given && stream) stream.getTracks().forEach(t => t.stop()); res(given ? stream : null); } });
  const E = s => $(s, m.el), box = E("#rt"); let ready = false; const upd = () => { E("#rc").disabled = !E("#rk").checked || !!off; E("#rs").disabled = !E("#rk").checked || !ready; }; E("#rk").onchange = upd;
  E("#rs").onclick = () => { given = true; m.close(); };
  E("#rc").onclick = async () => {
    E("#rc").disabled = true; box.innerHTML = '<p class="hint">מחכים לאישור המיקרופון בדפדפן...</p>';
    try { if (!stream || !stream.active) stream = await Rec.mic(); } catch (e) { console.error("mic", e); if (dead) return; box.innerHTML = val(h`<p class="err">${e.name === "NotFoundError" ? "לא נמצא מיקרופון. חברו מיקרופון ונסו שוב." : T.texts.mic_help}</p>`); E("#rc").textContent = "ניסיון נוסף"; return upd(); }
    if (dead) return stream.getTracks().forEach(t => t.stop());
    ready = false; let voiced = 0; const t0 = Date.now(), sec = window.MM_CHECK || T.limits.sound_check_seconds;
    box.innerHTML = val(h`<p>דברו כרגיל, גם מהמקום הרחוק ביותר בשולחן. <b id="rl"></b></p><div class="meter"><i id="rm"></i></div>`);
    off = levelMeter(stream, l => { const i = E("#rm"); if (!i) return; i.style.width = l * 100 + "%"; if (l > .3) voiced += .1; const left = Math.ceil(sec - (Date.now() - t0) / 1000); E("#rl").textContent = left > 0 ? `עוד ${left} שניות` : ""; if (left > 0) return;
      quit(); const good = voiced >= sec * .15; ready = true; box.innerHTML = val(good ? h`<p class="ok">${T.texts.sound_ok}</p>` : h`<p class="err">${T.texts.sound_bad}</p><p class="hint">אפשר לבדוק שוב, או להתחיל בכל זאת.</p>`); E("#rc").textContent = "בדיקה חוזרת"; upd(); }); upd();
  };
});
// פס קבוע בתחתית, כשעוברים לדף אחר באמצע הקלטה
function recBar() { let b = $("#recbar"); const show = Rec.on && location.hash !== "#/room/" + Rec.sid; if (!show) { if (b) b.remove(); return; } if (!b) { b = document.createElement("a"); b.id = "recbar"; b.className = "noprint"; document.body.append(b); } b.href = "#/room/" + Rec.sid; b.textContent = "ההקלטה פועלת. חזרה לחדר"; }
addEventListener("rec", recBar); addEventListener("hashchange", recBar);
addEventListener("beforeunload", e => { if (Rec.on) { e.preventDefault(); e.returnValue = ""; } });
const mmss = ms => Math.floor(ms / 60000) + ":" + String(Math.floor(ms / 1000) % 60).padStart(2, "0");
async function showTranscript(sid, name) {
  const L = []; for (let p = 0; ; p += 1000) { const d = await q(sb.from("transcript_segments").select("start_ms,speaker,body").eq("session_id", sid).order("start_ms").order("id").range(p, p + 999)); L.push(...d); if (d.length < 1000) break; }
  modal(h`<h2>תמלול הדיון${name && ": " + name}</h2><p class="hint">התמלול אוטומטי, ויש בו שגיאות. מספרי הדוברים עלולים להתחלף באמצע.</p>${L.length ? h`<div class="scroll tall">${L.map(x => h`<p><small dir="ltr">${mmss(x.start_ms)}</small> <b>${x.speaker}</b> ${x.body}</p>`)}</div>` : h`<p class="empty">עוד אין תמלול.</p>`}<div class="row end"><button class="btn main" data-x>סגירה</button></div>`, { wide: true });
}
const sumView = s => s && s.enough ? h`<div class="sum"><small>סיכום אוטומטי, לא נבדק</small><p>${s.challenge}</p>${s.inquiry.length > 0 && h`<b>מהחקר</b><ul>${s.inquiry.map(x => h`<li>${x}</li>`)}</ul>`}${s.insights.length > 0 && h`<b>תובנות ועצות</b><ul>${s.insights.map(x => h`<li>${x}</li>`)}</ul>`}</div>` : "";

// חדר הקבוצה. המצב נשמר גם במחשב, והשינויים עומדים בתור עד שהם נשמרים במסד
const stagesOf = m => (m.stages && m.stages.length === 5 ? m.stages : SET.stages_default) || T.stages;
class Queue {
  constructor(key, onchange) { this.key = key; this.ops = store.get(key, []); this.on = onchange; this.state = "ok"; this.busy = false; this.dead = false; this.t = setInterval(() => this.flush(), 5000); this.f = () => this.flush(); addEventListener("online", this.f); }
  stop() { this.dead = true; clearInterval(this.t); removeEventListener("online", this.f); }
  save() { this.full = !store.set(this.key, this.ops); }
  add(op) {
    if (PRACT) return this.on("ok");
    if (VIEW) { toast(ERR.view_only); if (this.onfail) this.onfail(); return; }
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
    if (PRACT || this.busy || this.dead) return; if (!this.ops.length) return this.set("ok");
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
  const lk = "room:" + sid, NET = { ok: PRACT ? "תרגול" : "נשמר", saving: "שומר...", offline: "אין חיבור. השינויים ממתינים במחשב", full: "אין מקום לשמור במחשב. אל תסגרו את הדף" };
  let R = null, tick, aiT, beeped = null, pick = null, svc = null, ending = false, running = null;
  const Q = new Queue((VIEW ? "view:" : "q:") + sid, s => { const e = $("#sv"); if (e) { e.textContent = NET[s]; e.className = "sv s-" + s; } });
  Q.onfail = () => load().then(draw).catch(() => { });
  const warn = e => { if (Q.ops.length) { e.preventDefault(); e.returnValue = ""; } };
  addEventListener("beforeunload", warn); leave = () => { Q.stop(); clearInterval(tick); clearInterval(aiT); removeEventListener("rec", recPanel); removeEventListener("beforeunload", warn); keep(); };
  const keep = () => R && !VIEW && !PRACT && store.set(lk, R);
  async function load() {
    if (PRACT) { R = R || await practiceRoom(); return; }
    const s = await q(sb.from("sessions").select("*").eq("id", sid).maybeSingle()); if (!s) { R = null; return; }
    const m = await q(sb.from("meetings").select("*").eq("id", s.meeting_id).maybeSingle());
    const g = ME.groups.find(x => x.id === s.group_id) || {};
    if (!m || m.status !== "open" || !leads(s)) { R = { s, m, g }; return; }
    const by = t => q(sb.from(t).select("*").eq("session_id", sid));
    const [att, ch, notes, con, mem, past, bank, props] = await Promise.all([by("attendance"), by("challenges"), by("notes"), by("conclusions"), q(sb.from("group_members").select("profile_id").eq("group_id", s.group_id).is("valid_to", null)), rpc("app_past_presenters", { p_session: sid }), q(sb.from("bank_items").select("id,domain,body,used_count").eq("status", "active").order("domain")), q(sb.from("proposals").select("id,profile_id,title,body").eq("group_id", s.group_id).is("used_at", null).order("created_at"))]);
    const cmt = con.length ? await q(sb.from("commitments").select("*").in("conclusion_id", con.map(c => c.id))) : [];
    R = { s, m, g, att, ch: ch.sort((a, b) => a.position - b.position), notes, con: con.sort((a, b) => a.position - b.position), mem: mem.map(x => x.profile_id), past, bank, props, cmt, prev: await previous(s, m), pickAt: R && R.pickAt, prop: R && R.prop };
    keep();
  }
  async function previous(s, m) {
    const ms = await q(sb.from("meetings").select("id,title,meeting_date").eq("audience", m.audience).eq("kind", "regular").neq("id", m.id).lte("meeting_date", m.meeting_date).neq("status", "draft").order("meeting_date", { ascending: false }).limit(6));
    if (!ms.length) return null;
    const ss = await q(sb.from("sessions").select("id,meeting_id").eq("group_id", s.group_id).eq("status", "done").in("meeting_id", ms.map(x => x.id)));
    const hit = ms.map(x => ({ x, s: ss.find(y => y.meeting_id === x.id) })).find(o => o.s); if (!hit) return null;
    const [c, ch] = await Promise.all([q(sb.from("conclusions").select("id,body,position").eq("session_id", hit.s.id).eq("status", "approved").order("position")), q(sb.from("challenges").select("title,takeaway,presenter_id,position").eq("session_id", hit.s.id).order("position"))]);
    const cmt = c.length ? await q(sb.from("commitments").select("*").in("conclusion_id", c.map(x => x.id))) : [];
    return { m: hit.x, c, cmt, ch: ch.filter(x => x.takeaway) };
  }
  R = VIEW || PRACT ? null : store.get(lk, null);
  if (Q.ops.length) await Q.flush();
  try { if (!Q.ops.length) await load(); } catch (e) { if (!(isNet(e) && R && R.att)) { Q.stop(); throw e; } }
  if (!live()) { Q.stop(); return; }
  if (R && R.att && !PRACT) noticeBar(R.m.id, live);
  // האם השרת מוכן להקלטה ולסיכומים
  if (VIEW) svc = { stt: true, ai: true }; else if (R && R.att && R.m.recording_enabled) { try { svc = await ai({ action: "status" }); store.set("svc", svc); } catch (e) { console.error(e); svc = store.get("svc", null); } if (!live()) { Q.stop(); return; } }
  const canRec = () => R.m.recording_enabled && svc && svc.stt && recOk(), recorded = () => R.s.recording_status !== "none";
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
    if (!R.att) { v.innerHTML = val(h`<section class="card center"><h2>${R.g.name || "חדר הקבוצה"}</h2><p>${!leads(R.s) ? T.texts.not_leader : T.texts.meeting_not_open}</p><a class="btn main" href="#/">לדף הבית</a></section>`); return; }
    const st = R.s.status;
    v.innerHTML = val(h`${simple() && !PRACT && st !== "active" && back("work", "לחדר הסדנאות")}<div class="roomhead"><div><p class="eyebrow">${R.m.title} · ${fmtDate(R.m.meeting_date)}</p><h1>${R.g.name}</h1></div><div class="row"><span class="sv s-${Q.state}" id="sv" role="status">${NET[Q.state]}</span>${simple() ? h`<span class="badge">${SST[st]}</span>` : stBadge("session", st)}</div></div>
      <div id="rec"></div><div id="att"></div><div id="body"></div>`);
    attendance(st === "pending"); recPanel(); clearInterval(aiT); ({ pending, active, concluding, done })[st]();
  }
  async function record() {
    if (Rec.on) return toast("כבר פועלת הקלטה בדיון אחר", true); const stream = await recSetup(); if (!stream) return false; begin(stream); return true;
  }
  function begin(stream) { const v = { recording_status: "recording" }; if (!R.s.recording_started_at) v.recording_started_at = new Date().toISOString(); upS(v); keep(); Rec.start(sid, Date.parse(R.s.recording_started_at), stream); recPanel(); }
  let tried = false;
  function recPanel() {
    const box = $("#rec"); if (!box || !R.s || !R.att) return; const on = Rec.on && Rec.sid === sid; if (on && R.s.recording_status !== Rec.st) { R.s.recording_status = Rec.st || "recording"; keep(); }
    if (R.s.status !== "active" || ending) { box.innerHTML = ""; return; }
    if (on) { const w = { on: "התמלול החי פועל", connecting: "מתחבר לתמלול. בינתיים ההקלטה נשמרת", waiting: "אין אינטרנט. ההקלטה נשמרת במחשב, ותתומלל כשהחיבור יחזור", fallback: "התמלול החי אינו זמין. התמלול יתקבל מתוך ההקלטה, באיחור של כמה דקות", off: "" }[Rec.live], was = $("details", box);
      box.innerHTML = val(h`<section class="card recon"><div class="row"><span class="dot ${Rec.live === "waiting" ? "w" : ""}"></span><b>${T.statuses.recording[Rec.st || "recording"]}</b><span class="hint grow" role="status">${w}</span><div class="meter sm"><i id="lv"></i></div><button class="btn sm" id="rx">עצירת ההקלטה</button></div><p class="warn">${T.texts.recording_warning}</p>${!simple() && Rec.text.length > 0 && h`<details ${new Raw(was && was.open ? "open" : "")}><summary>מה נקלט עד עכשיו</summary><div class="live">${Rec.text.slice(-6).map(x => h`<p><b>${x.s}</b> ${x.b}</p>`)}</div></details>`}</section>`);
      $("#rx").onclick = async () => { if (!await ask("לעצור את ההקלטה? השיחה תמשיך כרגיל, ומה שהוקלט עד עכשיו יישמר.", "עצירה")) return; await halt(); }; return; }
    if (!canRec()) { box.innerHTML = recorded() && !recOk() ? val(h`<p class="note">הדפדפן הזה אינו תומך בהקלטה. מומלץ Chrome או Edge.</p>`) : ""; return; }
    const cut = recorded() && R.s.recording_status !== "stopped";
    box.innerHTML = val(h`<p class="note row"><span class="grow">${cut ? "ההקלטה אינה פועלת כרגע. מה שהוקלט עד עכשיו נשמר." : recorded() ? T.statuses.recording.stopped : simple() ? "השיחה מתקיימת בלי הקלטה." : "הדיון מתקיים בלי הקלטה."}</span><button class="btn sm ${cut ? "main" : ""}" id="rg">${recorded() ? "המשך ההקלטה" : T.buttons.start_recording}</button></p>`);
    $("#rg").onclick = async () => { if (Rec.stopping) await Rec.stopping; if (cut) { try { begin(await Rec.mic()); } catch (e) { console.error(e); toast(T.texts.mic_help, true); } } else record(); };
    // אחרי רענון ממשיכים לבד, אם הדפדפן כבר אישר את המיקרופון
    if (cut && !tried && !Rec.on) { tried = true; Rec.mic().then(s => { if (live() && R.s.status === "active" && !Rec.on) begin(s); else s.getTracks().forEach(t => t.stop()); }).catch(e => console.error("resume", e)); }
  }
  async function halt() { tried = true; await Rec.stop(); upS({ recording_status: "stopped" }); recPanel(); }
  addEventListener("rec", recPanel);
  function attendance(open) {
    const box = $("#att"), was = $("details", box); const o = was ? was.open : open;
    const find = id => R.att.find(a => a.profile_id === id);
    box.innerHTML = val(h`<details class="card" ${new Raw(o ? "open" : "")}><summary><b>${simple() ? "מי נמצא?" : "נוכחות"}</b> <span class="cnt">${present().length} נוכחים מתוך ${people().length} חברי הקבוצה</span></summary>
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
    $("#body").innerHTML = val(h`${p && !simple() && h`<section class="card"><p class="eyebrow">מהמפגש הקודם · ${fmtDate(p.m.meeting_date)}</p><h2>${T.texts.what_happened_since}</h2><ol class="concl">${p.c.map(c => { const L = (p.cmt || []).filter(x => x.conclusion_id === c.id); return h`<li>${c.body}${L.length > 0 && h`<ul class="cmts">${L.map(x => commitLine(x, true))}</ul>`}</li>`; })}</ol>${p.ch.length > 0 && h`<h3>מה המציגים לקחו</h3><ul>${p.ch.map(c => h`<li><b>${nm(c.presenter_id)}</b>${c.title && ` (${c.title})`}: ${c.takeaway}</li>`)}</ul>`}</section>`}
      ${!simple() && agendaView(R.m) && h`<details class="card"><summary><b>סדר היום</b></summary>${agendaView(R.m)}</details>`}<section class="card center"><p>${simple() ? "סימנתם מי נמצא? אפשר להתחיל." : "אחרי סימון הנוכחות, מתחילים."}</p>${canRec() ? h`<div class="row mid"><button class="btn gold big" id="gr">${simple() ? "התחלת ההקלטה" : "הכנת ההקלטה והתחלה"}</button><button class="btn" id="go">${T.buttons.continue_without}</button></div>` : h`${R.m.recording_enabled && h`<p class="note">${svc && svc.stt && !recOk() ? "הדפדפן הזה אינו תומך בהקלטה. כדי להקליט, פתחו את האתר ב-Chrome או ב-Edge." : "ההקלטה אינה זמינה כרגע. אפשר לקיים את הדיון בלעדיה, ולהקליד את המסקנות."}</p>`}<button class="btn gold big" id="go">${simple() ? "התחלת השיחה" : "מתחילים את הדיון"}</button>`}</section>`);
    $$("[data-cr]").forEach(b => b.onclick = () => { const x = p.cmt.find(y => y.id === b.dataset.cr), r = x.result === b.dataset.v ? null : b.dataset.v; x.result = r; keep(); Q.add({ k: "upd", t: "commitments", id: x.id, v: { result: r } }); pending(); });
    if ($("#gr")) $("#gr").onclick = async () => { if (!present().length && !await ask("עוד לא סומן אף נוכח. להתחיל בכל זאת?", "להתחיל")) return; const stream = await recSetup(); if (!stream) return; go(); begin(stream); };
    const go = () => { R.s.status = "active"; R.pickAt = new Date().toISOString(); Q.add({ k: "rpc", n: "app_start_session", a: { p_session: sid }, want: "active" }); draw(); };
    $("#go").onclick = async () => { if (!present().length && !await ask("עוד לא סומן אף נוכח. להתחיל בכל זאת?", "להתחיל")) return; go(); };
  }
  function timer(from, minutes, key) {
    const el = $("#clock"); if (!el) return; const t0 = Date.parse(from), tot = minutes * 60;
    const f = () => { const left = Math.round(tot - (Date.now() - t0) / 1000), a = Math.abs(left); el.textContent = (left < 0 ? "+" : "") + Math.floor(a / 60) + ":" + String(a % 60).padStart(2, "0"); el.classList.toggle("over", left < 0); $("#clockl").textContent = left < 0 ? "מעבר לזמן" : "נותרו"; if (left <= 0 && left > -5 && beeped !== key) { beeped = key; beep(); } };
    f(); tick = setInterval(f, 500);
  }
  const bar = n => h`<ol class="stages">${stagesOf(R.m).map((s, i) => h`<li class="${i + 1 === n ? "on" : i + 1 < n ? "past" : ""}" ${new Raw(i + 1 === n ? 'aria-current="step"' : "")}><b>${i + 1}</b>${s.name}</li>`)}</ol>`;
  const clock = () => h`<div class="clock"><small id="clockl">נותרו</small><span id="clock" dir="ltr">0:00</span></div>`;
  // חדר נקי: בזמן השיחה אין שלבים ואין מה ללחוץ. כל השיחה נרשמת כאתגר אחד, כדי שהסיכום האוטומטי יקרא את כולה
  function talk() {
    if (!R.ch.length && !VIEW) { const c = { id: uid(), session_id: sid, position: 1, source: "desk", title: "", stage_times: {} }; R.ch.push({ ...c, spoken_ids: [], takeaway: "", presenter_id: null }); Q.add({ k: "ins", t: "challenges", v: c }); upS({ current_challenge_id: c.id, current_stage: 2 }); keep(); }
    refreshPeople = () => { };
    $("#body").innerHTML = val(h`<section class="card center talk"><h2>השיחה שלכם</h2><p>אפשר להניח את המחשב בצד. אין צורך ללחוץ על דבר עד הסוף.</p><button class="btn main big" id="en">סיום השיחה</button></section>`);
    $("#en").onclick = async () => { if (await ask("לסיים את השיחה ולעבור למסקנות?", "סיום השיחה")) finish(); };
  }
  function active() {
    if (simple()) return talk();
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
    if (n === 5) { box.innerHTML = val(h`<label>${T.texts.takeaway_label}<textarea id="tk" rows="3" maxlength="1500" placeholder="${T.texts.free_text_hint}">${c.takeaway}</textarea></label>`); let x = c.takeaway; const d = deb(() => upC(c, { takeaway: x.trim() })); $("#tk").oninput = e => { x = e.target.value; d(); }; if (recorded() && svc && svc.ai) draft(c, t => { const k = $("#tk"); if (!k) return; k.value = x = t; d(); }); }
    const note = () => { const t = $("#nt"); const b = t && t.value.trim(); if (!b) return false; const x = { id: uid(), session_id: sid, challenge_id: c.id, stage: n, body: b, created_at: new Date().toISOString() }; R.notes.push(x); Q.add({ k: "ins", t: "notes", v: { ...x } }); return true; };
    $("#na").onclick = () => { if (note()) active2(); };
    $$("[data-dn]").forEach(b => b.onclick = () => { R.notes = R.notes.filter(x => x.id !== b.dataset.dn); Q.add({ k: "del", t: "notes", id: b.dataset.dn }); active2(); });
    const go = k => { note(); flushPend(); const t = { ...c.stage_times }; if (!t[k]) t[k] = new Date().toISOString(); upC(c, { stage_times: t }); upS({ current_stage: k }); draw(); scrollTo(0, 0); };
    if ($("#nx")) $("#nx").onclick = () => go(n + 1); if ($("#bk")) $("#bk").onclick = () => go(n - 1);
    if ($("#an")) $("#an").onclick = () => { note(); flushPend(); if (recorded() && svc && svc.ai) setTimeout(() => ai({ action: "summarize", session_id: sid, challenge_id: c.id }).catch(e => console.error("summary", e)), 30000); R.pickAt = new Date().toISOString(); upS({ current_stage: null }); draw(); scrollTo(0, 0); };
    if ($("#en")) $("#en").onclick = async () => { if (!await ask("לסיים את הדיון ולעבור לכתיבת המסקנות?", T.buttons.end_session)) return; note(); flushPend(); finish(); };
    timer(c.stage_times[n] || new Date().toISOString(), s.minutes, c.id + n);
    function active2() { flushPend(); pend = []; clearInterval(tick); keep(); active(); }
  }
  async function finish() {
    if (ending) return; ending = true; let n = null; clearInterval(tick);
    if (recorded()) { recPanel(); $("#body").innerHTML = '<section class="card center"><h2>סוגרים את ההקלטה</h2><p>עוד כמה שניות. אל תסגרו את הדף.</p></section>'; if (Rec.on && Rec.sid === sid) await Rec.stop(); else if (Rec.stopping) await Rec.stopping; n = await Up.total(sid); R.s.recording_status = "stopped"; if (svc && svc.ai) R.prop = { st: "wait", at: Date.now() }; }
    ending = false; R.s.status = "concluding"; keep(); Q.add({ k: "rpc", n: "app_end_session", a: { p_session: sid, p_chunks: n }, want: "concluding" }); if (!live()) return; draw(); scrollTo(0, 0);
  }
  // טיוטת סיכום של האתגר, בזמן שלב הסיכום. לא מעכבת את הדיון
  function draft(c, use) {
    const box = document.createElement("div"); $("#sb").append(box); const mine = () => box.isConnected && live();
    const show = s => { box.innerHTML = val(h`${s && s.enough ? h`${sumView(s)}${s.takeaway && h`<p class="hint">מתוך ההקלטה, מה המציג לוקח: ${s.takeaway} <button class="lnk" id="dt">העתקה לשדה</button></p>`}` : h`<p class="hint">${s ? "עוד לא נקלט די תוכן לסיכום אוטומטי." : "הסיכום האוטומטי לא התקבל. אפשר להמשיך בלעדיו."}</p>`}<button class="btn sm" id="dr">רענון הסיכום</button>`); if ($("#dt")) $("#dt").onclick = () => use(s.takeaway); $("#dr").onclick = run; };
    const run = async () => { box.innerHTML = '<p class="hint">מכינים טיוטת סיכום מתוך ההקלטה...</p>'; await sleep(4000); if (!mine()) return; let s = null; try { s = (await ai({ action: "summarize", session_id: sid, challenge_id: c.id })).summary; } catch (e) { console.error("summary", e); } if (mine()) show(s); };
    run();
  }
  // ===== הצעות למסקנות מתוך ההקלטה =====
  async function aiStep() {
    const box = $("#aip"); if (!box || !R.prop) return; const p = R.prop, L = await Up.left(sid).catch(() => ({ up: 0, all: 0 })); if (!$("#aip")) return;
    const up = L.up > 0 && h`<p class="warn">${T.texts.upload_warning}. נשארו ${L.up} מקטעים.</p>`, left = Rec.Q && Rec.sid === sid ? Rec.Q.ops.length : 0;
    if (p.st === "wait") {
      box.innerHTML = val(h`<div class="help"><h3>מכינים הצעות למסקנות</h3><p>${navigator.onLine ? L.all ? "משלימים את התמלול. אפשר כבר להתחיל לכתוב." : "קוראים את התמלול. אפשר כבר להתחיל לכתוב." : "אין חיבור לאינטרנט. אפשר לכתוב את המסקנות לבד."}</p>${up}</div>`);
      const late = Date.now() - p.at > T.limits.wait_for_transcript_minutes * 60000; if (Q.ops.length || !navigator.onLine) { if (late) { p.st = "failed"; keep(); } return; } if ((L.all || left) && !late) return;
      p.st = "work"; p.part = L.all > 0; keep(); running = p; propose(p); return aiStep();
    }
    if (p.st === "work") box.innerHTML = val(h`<div class="help"><h3>מכינים הצעות למסקנות</h3><p>בדרך כלל עד דקה. אפשר כבר להתחיל לכתוב.</p>${up}</div>`);
    if (p.st === "failed") { box.innerHTML = val(h`<div class="help"><p>${T.texts.summary_failed}</p>${p.err && h`<p class="hint">${p.err}</p>`}${up}<button class="btn sm" id="ag">ניסיון נוסף</button></div>`); $("#ag").onclick = () => { R.prop = { st: "wait", at: Date.now() }; keep(); aiStep(); }; }
    if (p.st === "done") { const free = p.list.filter(b => !R.con.some(c => c.body.trim() === b)); box.innerHTML = val(h`${p.filled && h`<p class="note">ההצעות נכתבו אוטומטית מתוך ההקלטה. קראו אותן, תקנו ומחקו לפני האישור.</p>`}${p.part && h`<p class="note">${T.texts.partial_transcript}</p>`}${!p.filled && free.length > 0 && h`<div class="help"><h3>הצעות מתוך ההקלטה</h3><ul>${free.map(b => h`<li>${b} <button class="lnk" data-ab="${b}">הוספה כמסקנה</button></li>`)}</ul></div>`}${up}`);
      $$("[data-ab]", box).forEach(b => b.onclick = () => addCon(b.dataset.ab)); if (!L.all) clearInterval(aiT); }
  }
  let addCon = () => { };
  async function propose(p) {
    try { for (const r of await Promise.allSettled(R.ch.map(c => ai({ action: "summarize", session_id: sid, challenge_id: c.id })))) if (r.status === "rejected") { console.error("summary", r.reason); p.err = r.reason.he || ""; }
      const r = await ai({ action: "conclusions", session_id: sid }); p.list = r.conclusions; p.st = "done"; }
    catch (e) { console.error("propose", e); p.st = "failed"; p.err = p.err || e.he || ""; }
    if (R.prop !== p) return; keep(); if (!live() || R.s.status !== "concluding") return;
    if (p.st === "done" && R.con.every(c => c.nw && !c.body.trim())) { p.filled = true; R.con = p.list.map((b, i) => ({ id: uid(), position: i + 1, body: b })); R.con.forEach(c => Q.add({ k: "ins", t: "conclusions", v: { id: c.id, session_id: sid, position: c.position, body: c.body } })); keep(); concluding(); } else aiStep();
  }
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
      const box = $("#bk"), pl = R.props || []; if (pick.source === "desk" && pl.length) { box.innerHTML = val(h`<h3>אתגרים שנשלחו מראש</h3><ul class="bank">${pl.map(x => h`<li><button data-pp="${x.id}" aria-pressed="${pick.prop === x.id}"><b>${nm(x.profile_id)}:</b> ${x.title}${x.body && h`<br><small>${x.body}</small>`}</button></li>`)}</ul><p class="hint">אפשר לבחור אחד מהם, או להמשיך בלי לבחור.</p>`); $$("[data-pp]", box).forEach(b => b.onclick = () => { pick.prop = pick.prop === b.dataset.pp ? null : b.dataset.pp; bank(); }); return; } if (pick.source !== "bank") { box.innerHTML = ""; return; }
      const doms = [...new Set(R.bank.map(x => x.domain))]; if (!pick.dom) pick.dom = doms[0];
      box.innerHTML = val(h`<div class="tabs">${doms.map(d => h`<button data-d="${d}" aria-pressed="${d === pick.dom}">${d}</button>`)}</div><ul class="bank">${R.bank.filter(x => x.domain === pick.dom).map(x => h`<li><button data-i="${x.id}" aria-pressed="${pick.item === x.id}">${x.body}</button></li>`)}</ul>`);
      $$("[data-d]", box).forEach(b => b.onclick = () => { pick.dom = b.dataset.d; bank(); }); $$("[data-i]", box).forEach(b => b.onclick = () => { pick.item = b.dataset.i; bank(); ready(); });
    }
    $("#nx").onclick = () => { const it = pick.item && R.bank.find(x => x.id === pick.item), pp = pick.prop && R.props.find(x => x.id === pick.prop), who = pp && R.mem.includes(pp.profile_id) ? pp.profile_id : null, now = new Date().toISOString();
      const c = { id: uid(), session_id: sid, position: Math.max(0, ...R.ch.map(x => x.position)) + 1, source: pick.source, bank_item_id: pick.source === "bank" ? it.id : null, title: (it ? it.body : pp ? pp.title : pick.source === "topic" ? R.m.topic : "").slice(0, 120), stage_times: { 1: R.pickAt, 2: now }, ...(who ? { presenter_id: who } : {}) };
      R.ch.push({ ...c, presenter_id: who, spoken_ids: [], takeaway: "" }); Q.add({ k: "ins", t: "challenges", v: c }); if (pp) { R.props = R.props.filter(x => x !== pp); Q.add({ k: "upd", t: "proposals", id: pp.id, v: { used_at: now } }); } R.pickAt = null; upS({ current_challenge_id: c.id, current_stage: 2 }); draw(); scrollTo(0, 0); };
    if ($("#en")) $("#en").onclick = async () => { if (await ask("לסיים את הדיון ולעבור לכתיבת המסקנות?", T.buttons.end_session)) finish(); };
    timer(R.pickAt, S[0].minutes, "p" + R.ch.length);
  }
  function concluding(focus) {
    refreshPeople = () => { }; clearInterval(aiT); if (!R.prop && recorded() && svc && svc.ai && !R.con.length) R.prop = { st: "wait", at: Date.now() }; if (R.prop && R.prop.st === "work" && running !== R.prop) R.prop = { st: "wait", at: Date.now() };
    if (!R.con.length) R.con = [1, 2, 3].map(p => ({ id: uid(), position: p, body: "", nw: true }));
    const tk = R.ch.filter(c => c.takeaway);
    $("#body").innerHTML = val(h`<section class="card"><h2>מסקנות הקבוצה</h2><p class="instr">${T.texts.conclusions_recommended}. כל מסקנה במשפט אחד, שמנהל אחר יכול לפעול לפיו. ${T.texts.free_text_hint}</p><div id="aip"></div>
      <ol class="edit">${R.con.map((c, i) => h`<li><textarea data-c="${c.id}" rows="2" maxlength="400" aria-label="מסקנה ${i + 1}">${c.body}</textarea><span class="mv"><button class="btn sm" data-up="${i}" aria-label="העלאה" ${new Raw(i ? "" : "disabled")}>▲</button><button class="btn sm" data-dw="${i}" aria-label="הורדה" ${new Raw(i < R.con.length - 1 ? "" : "disabled")}>▼</button><button class="btn sm" data-rm="${i}">מחיקה</button></span></li>`)}</ol>
      ${R.con.length < 5 && h`<button class="btn sm" id="ad">הוספת מסקנה</button>`}
      ${tk.length > 0 && h`<div class="help"><h3>מה המציגים לקחו בדיון הזה</h3><ul>${tk.map((c, i) => h`<li>${c.takeaway} <button class="lnk" data-tk="${c.id}">הוספה כמסקנה</button></li>`)}</ul></div>`}
      <div class="row end">${recorded() && h`<button class="btn" id="tr">הצגת התמלול</button>`}<button class="btn gold big" id="ok">${simple() ? "אישור המסקנות" : T.buttons.approve}</button></div></section>`);
    const sync = c => { const b = c.body.trim(); if (c.nw && b) { c.nw = false; Q.add({ k: "ins", t: "conclusions", v: { id: c.id, session_id: sid, position: c.position, body: b } }); } else if (!c.nw && b) Q.add({ k: "upd", t: "conclusions", id: c.id, v: { body: b, position: c.position } }); else if (!c.nw) { c.nw = true; Q.add({ k: "del", t: "conclusions", id: c.id }); const n = uid(), el = $(`[data-c="${c.id}"]`); c.id = n; if (el) el.dataset.c = n; } keep(); };
    const re = f => { flushPend(); pend = []; R.con.forEach((c, i) => { if (c.position !== i + 1) { c.position = i + 1; if (!c.nw) Q.add({ k: "upd", t: "conclusions", id: c.id, v: { position: i + 1 } }); } }); keep(); concluding(f); };
    $$("textarea[data-c]").forEach((t, i) => { const c = R.con[i], d = deb(() => sync(c)); t.oninput = () => { c.body = t.value; keep(); d(); }; });
    const sw = (i, j) => { flushPend(); [R.con[i], R.con[j]] = [R.con[j], R.con[i]]; re(j); };
    $$("[data-up]").forEach(b => b.onclick = () => sw(+b.dataset.up, +b.dataset.up - 1)); $$("[data-dw]").forEach(b => b.onclick = () => sw(+b.dataset.dw, +b.dataset.dw + 1));
    $$("[data-rm]").forEach(b => b.onclick = async () => { const c = R.con[+b.dataset.rm]; if (c.body.trim() && !await ask("למחוק את המסקנה?", "מחיקה")) return; flushPend(); R.con = R.con.filter(x => x !== c); if (!c.nw) Q.add({ k: "del", t: "conclusions", id: c.id }); re(); });
    if ($("#ad")) $("#ad").onclick = () => { flushPend(); R.con.push({ id: uid(), position: R.con.length + 1, body: "", nw: true }); re(R.con.length - 1); };
    $$("[data-tk]").forEach(b => b.onclick = () => { flushPend(); const x = R.ch.find(c => c.id === b.dataset.tk); addCon(x.takeaway); });
    addCon = b => { flushPend(); let e = R.con.find(c => !c.body.trim()); if (!e) { if (R.con.length >= 5) return toast("אפשר עד 5 מסקנות", true); e = { id: uid(), position: R.con.length + 1, nw: true }; R.con.push(e); } e.body = b.slice(0, 400); sync(e); re(); };
    if ($("#tr")) $("#tr").onclick = e => busy(e.target, () => showTranscript(sid)); if (R.prop) { aiStep(); aiT = setInterval(aiStep, 3000); }
    if (focus != null) { const t = $$("textarea[data-c]")[focus]; if (t) t.focus(); }
    $("#ok").onclick = async () => { flushPend(); const full = R.con.filter(c => c.body.trim()); if (!full.length) return toast("כתבו לפחות מסקנה אחת", true);
      if (!await ask(full.length < 3 ? `נכתבו ${full.length === 1 ? "מסקנה אחת" : "2 מסקנות"}. ${T.texts.conclusions_recommended}. ${simple() ? "לאשר" : "לשלוח"} בכל זאת?` : simple() ? "לאשר את המסקנות?" : "לאשר ולשלוח את המסקנות למליאה?", simple() ? "אישור" : "אישור ושליחה")) return;
      R.con = full; full.forEach((c, i) => { if (c.position !== i + 1) { c.position = i + 1; Q.add({ k: "upd", t: "conclusions", id: c.id, v: { position: i + 1 } }); } c.status = "approved"; }); R.s.status = "done"; Q.add({ k: "rpc", n: "app_approve_conclusions", a: { p_session: sid }, want: "done" }); if (recorded()) setTimeout(() => ai({ action: "cleanup" }).catch(() => { }), 8000); draw(); scrollTo(0, 0); };
  }
  function done() {
    refreshPeople = () => { };
    $("#body").innerHTML = val(h`<section class="card"><h2>${simple() ? "המסקנות אושרו" : "המסקנות אושרו ונשלחו למליאה"}</h2><ol class="concl">${R.con.map(c => { const L = (R.cmt = R.cmt || []).filter(x => x.conclusion_id === c.id), F = people().filter(id => R.mem.includes(id) && !L.some(x => x.profile_id === id)); if (simple()) return h`<li>${c.body}</li>`; return h`<li>${c.body}<div class="try">${L.map(x => h`<span class="chip">${nm(x.profile_id)}<button data-xm="${x.id}" aria-label="הסרת ${nm(x.profile_id)}">×</button></span>`)}${F.length > 0 && h`<select data-am="${c.id}" aria-label="מי מנסה את מסקנה ${c.position}"><option value="">${L.length ? "ועוד מי?" : "מי מנסה את זה?"}</option>${F.map(id => h`<option value="${id}">${nm(id)}</option>`)}</select>`}</div></li>`; })}</ol>${simple() ? h`<p class="hint">תודה. אפשר לתקן עד שהסדנה נסגרת.</p>` : h`<p class="hint">מי שמסומן יופיע במפגש הבא ב"מה קרה מאז", והשם גלוי רק לקבוצה ולמפקח.</p><p class="hint">אפשר לתקן עד שהמפגש נסגר. בזמן התיקון המסקנות אינן מוצגות במליאה.</p>`}<div class="row end">${recorded() && h`<button class="btn" id="tr">הצגת התמלול</button>`}<button class="btn" id="ro">${T.buttons.reopen}</button></div></section>`);
    if ($("#tr")) $("#tr").onclick = e => busy(e.target, () => showTranscript(sid));
    $$("[data-am]").forEach(s => s.onchange = () => { if (!s.value) return; const x = { id: uid(), conclusion_id: s.dataset.am, profile_id: s.value }; R.cmt.push({ ...x, due: null, result: null }); keep(); Q.add({ k: "ins", t: "commitments", v: x }); done(); }); $$("[data-xm]").forEach(b => b.onclick = () => { R.cmt = R.cmt.filter(x => x.id !== b.dataset.xm); keep(); Q.add({ k: "del", t: "commitments", id: b.dataset.xm }); done(); });
    $("#ro").onclick = async () => { if (!await ask(simple() ? "לפתוח את המסקנות לתיקון? הן יוסתרו עד לאישור חוזר." : "לפתוח את המסקנות לתיקון? הן יוסרו מהמליאה עד לאישור חוזר.", T.buttons.reopen)) return; R.s.status = "concluding"; R.con.forEach(c => c.status = "draft"); Q.add({ k: "rpc", n: "app_reopen_conclusions", a: { p_session: sid }, want: "concluding" }); draw(); };
  }
  draw(); Q.flush();
  const lv = setInterval(() => { const i = $("#lv"); if (i) i.style.width = Rec.level * 100 + "%"; }, 150), lo = leave; leave = () => { clearInterval(lv); lo(); };
};

const pickMeeting = async id => { const ms = await q(sb.from("meetings").select("*").neq("status", "draft").order("meeting_date", { ascending: false }).limit(30)); return { ms, m: id ? ms.find(x => x.id === id) : ms.find(x => x.status === "open") || ms[0] }; };
const meetSel = (ms, m, base) => h`<select id="ms" aria-label="בחירת מפגש" data-base="${base}">${ms.map(x => h`<option value="${x.id}" ${new Raw(m && x.id === m.id ? "selected" : "")}>${x.title} · ${fmtDate(x.meeting_date)}</option>`)}</select>`;
document.addEventListener("change", e => { if (e.target.id === "ms") location.hash = `#/${e.target.dataset.base}/${e.target.value}`; });
const poll = (f, ms) => { const t = setInterval(f, ms); const old = leave; leave = () => { clearInterval(t); if (old) old(); }; };

ROUTES.board = async (v, [id], live) => {
  const { ms, m } = await pickMeeting(id); if (!live()) return;
  if (!m) { v.innerHTML = val(h`<h1>לוח מפגש חי</h1><p class="empty">עוד לא נפתח מפגש. <a href="#/meetings">לניהול המפגשים</a></p>`); return; }
  v.innerHTML = val(h`<div class="h-row"><div><h1>לוח מפגש חי</h1><p>${meetSel(ms, m, "board")} ${stBadge("meeting", m.status)}</p></div><div class="row"><small id="upd" class="hint"></small><a class="btn" href="#/welcome/${m.id}">מסך פתיחה</a><a class="btn main" href="#/plenary/${m.id}">מסך מליאה</a></div></div>
    <div class="card scroll"><table><thead><tr><th>קבוצה</th><th>מוביל</th><th>נוכחים</th><th>אתגר</th><th>שלב</th><th>הקלטה</th><th>מצב</th></tr></thead><tbody id="tb"></tbody></table></div>
    ${m.status === "open" && h`<section class="card"><h2>הודעה לכל החדרים</h2><div class="row"><button class="btn gold" data-nt="10">חוזרים למליאה בעוד 10 דקות</button><button class="btn gold" data-nt="5">בעוד 5 דקות</button><button class="btn" data-nt="0">חוזרים עכשיו</button></div><form class="row gap" id="nf"><input name="b" maxlength="200" placeholder="או הודעה אחרת" aria-label="הודעה לכל החדרים" required class="grow"><button class="btn">שליחה</button></form><div id="ns" role="status"></div></section>`}
    <section class="card" id="th"></section>`);
  if (m.status === "open") {
    const show = async () => { try { const [n] = await rpc("app_notice", { p_meeting: m.id }); if (!$("#ns")) return; $("#ns").innerHTML = val(n ? h`<p class="note row"><span class="grow">מוצג עכשיו בחדרים: <b>${n.body}</b>${n.seconds_left > 0 && ` (נותרו ${Math.ceil(n.seconds_left / 60)} דקות)`}</span><button class="btn sm" id="nx0">הסרה</button></p>` : ""); if (n) $("#nx0").onclick = e => busy(e.target, () => send("")); } catch (e) { console.error(e); } };
    const send = async (b, k) => { await rpc("app_set_notice", { p_meeting: m.id, p_body: b, p_minutes: k || null }); toast(b ? "ההודעה נשלחה לכל החדרים" : "ההודעה הוסרה"); await show(); };
    $$("[data-nt]").forEach(b => b.onclick = () => busy(b, () => send(+b.dataset.nt ? "חוזרים למליאה. מסכמים ומאשרים מסקנות" : "חוזרים למליאה עכשיו", +b.dataset.nt))); $("#nf").onsubmit = e => { e.preventDefault(); const b = e.target.b.value.trim(); if (b) busy($("button", e.target), async () => { await send(b); e.target.reset(); }); };
    show(); poll(show, 15000);
  }
  const S = stagesOf(m); let TH = null;
  const f = async () => { try { const r = await rpc("app_live_board", { p_meeting: m.id }); if (!live()) return;
    $("#tb").innerHTML = val(r.map(x => h`<tr><td><b>${x.group_name}</b></td><td>${x.leader_name || "עוד לא נקבע"}</td><td>${x.present_count}</td><td>${x.challenge_no && `${x.challenge_no}. ${x.challenge_title || "בלי כותרת"}`}</td><td>${x.session_status === "active" ? x.stage ? S[x.stage - 1].name : S[0].name : ""}</td><td>${T.statuses.recording[x.recording_status]}${x.recording_status !== "none" && h` <button class="lnk" data-tr="${x.session_id}" data-tn="${x.group_name}">תמלול</button>`}</td><td>${stBadge("session", x.session_status)}</td></tr>`)); $("#upd").textContent = "עודכן ב-" + new Date().toLocaleTimeString("he-IL"); if (TH) TH(r); } catch (e) { if ($("#upd")) $("#upd").textContent = heErr(e); } };
  await f(); if (!live()) return; poll(f, T.limits.live_board_refresh_seconds * 1000);
  TH = await themes($("#th"), m, live);
};
async function themes(box, m, live) {
  const [L0, ss, cs] = [await q(sb.from("plenary_themes").select("*").eq("meeting_id", m.id).order("position")), await q(sb.from("sessions").select("id,group_id,status").eq("meeting_id", m.id)), null]; if (!live()) return; let L = L0;
  let miss = ss.filter(s => s.status !== "done").map(s => ME.groups.find(g => g.id === s.group_id)?.name).filter(Boolean); const kM = "themes:" + m.id; let src = [];
  const late = () => store.get(kM, []).filter(n => !miss.includes(n));
  const draw = () => {
    box.innerHTML = val(h`<h2>${T.buttons.themes}</h2><p class="instr">כאן כותבים ומתקנים. במסך המליאה מופיעים רק קווים שסומנו להצגה.</p><p><button class="btn" id="tg" ${new Raw(m.status === "draft" ? "disabled" : "")}>הצעת קווים מתוך המסקנות המאושרות</button></p>${late().length > 0 && h`<p class="note">אישרו בינתיים: ${late().join(", ")}. אפשר ליצור הצעה חדשה שכוללת אותן.</p>`}${miss.length > 0 && L.length > 0 && h`<p class="note">${T.texts.themes_missing_groups.replace("{groups}", miss.join(", "))}</p>`}
      <ol class="edit">${L.map((x, i) => h`<li><textarea data-t="${i}" rows="2" maxlength="400" aria-label="קו משותף ${i + 1}">${x.body}</textarea>${src[i] && h`<small class="hint">עלה ב: ${src[i].join(", ")}</small>`}<span class="mv"><label class="chk"><input type="checkbox" data-a="${i}" ${new Raw(x.status === "approved" ? "checked" : "")}> להצגה</label><button class="btn sm" data-r="${i}">מחיקה</button></span></li>`)}</ol>
      ${L.length < 5 && h`<form class="row" id="tf"><input name="b" maxlength="400" placeholder="קו משותף חדש" aria-label="קו משותף חדש" required><button class="btn">הוספה</button></form>`}`);
    $$("[data-t]", box).forEach(t => t.onchange = async () => { const x = L[t.dataset.t], b = t.value.trim(); if (!b) { t.value = x.body; return; } try { await q(sb.from("plenary_themes").update({ body: b }).eq("id", x.id)); x.body = b; toast("נשמר"); } catch (e) { toast(heErr(e), true); } });
    $$("[data-a]", box).forEach(c => c.onchange = async () => { const x = L[c.dataset.a], s = c.checked ? "approved" : "draft"; try { await q(sb.from("plenary_themes").update({ status: s }).eq("id", x.id)); x.status = s; } catch (e) { c.checked = !c.checked; toast(heErr(e), true); } });
    $$("[data-r]", box).forEach(b => b.onclick = () => busy(b, async () => { const x = L[b.dataset.r]; if (!await ask("למחוק את הקו?", "מחיקה")) return; await q(sb.from("plenary_themes").delete().eq("id", x.id)); L = L.filter(y => y !== x); src = []; draw(); }));
    $("#tg", box).onclick = e => busy(e.target, async () => { if (L.length && !await ask(T.texts.themes_overwrite, "יצירה מחדש")) return; const b = $("#tg", box); b.textContent = "מכין הצעה, עד דקה..."; let r; try { r = await ai({ action: "themes", meeting_id: m.id }); } catch (x) { b.textContent = "הצעת קווים מתוך המסקנות המאושרות"; throw x; }
      if (!r.themes.length) { draw(); return toast("לא נמצאו קווים משותפים. אפשר להקליד", true); } const old = L.map(x => x.id), rows = await q(sb.from("plenary_themes").insert(r.themes.map((x, i) => ({ meeting_id: m.id, position: 100 + i, body: x.text }))).select()); if (old.length) await q(sb.from("plenary_themes").delete().in("id", old)); L = rows.sort((a, b) => a.position - b.position); src = r.themes.map(x => x.groups); store.set(kM, miss); draw(); });
    const tf = $("#tf", box); if (tf) tf.onsubmit = e => { e.preventDefault(); const b = tf.b.value.trim(); if (b) busy($("button", tf), async () => { L.push(...await q(sb.from("plenary_themes").insert({ meeting_id: m.id, position: Math.max(0, ...L.map(x => x.position)) + 1, body: b }).select())); draw(); $("#tf input", box)?.focus(); }); };
  }; draw();
  return r => { const n = r.filter(x => x.session_status !== "done").map(x => x.group_name); if (n.join() !== miss.join() && !box.contains(document.activeElement)) { miss = n; draw(); } };
}
async function meetingData(m) {
  const ss = await q(sb.from("sessions").select("id,group_id,leader_id,status,recording_status").eq("meeting_id", m.id)); const ids = ss.map(s => s.id), none = Promise.resolve([]);
  const [cs, ch, th] = await Promise.all([ids.length ? q(sb.from("conclusions").select("session_id,body,position,status").in("session_id", ids).eq("status", "approved").order("position")) : none, ids.length ? q(sb.from("challenges").select("id,session_id,title,takeaway,presenter_id,position,summary,source").in("session_id", ids).order("position")) : none, q(sb.from("plenary_themes").select("body,position").eq("meeting_id", m.id).eq("status", "approved").order("position"))]);
  const pos = id => ME.groups.findIndex(g => g.id === id);
  return { th, L: ss.sort((a, b) => pos(a.group_id) - pos(b.group_id)).map(s => ({ s, g: ME.groups.find(g => g.id === s.group_id)?.name || "", c: s.status === "done" ? cs.filter(c => c.session_id === s.id) : [], ch: ch.filter(c => c.session_id === s.id) })) };
}
ROUTES.plenary = async (v, [id], live) => {
  const { ms, m } = await pickMeeting(id); if (!live()) return; if (!m) { v.innerHTML = '<h1>מסך מליאה</h1><p class="empty">עוד לא נפתח מפגש.</p>'; return; }
  let D = await meetingData(m), i = 0; if (!live()) return; const ag = agendaOf(m.agenda).length ? 1 : 0, n = () => D.L.length + 2 + ag; let V = []; const loadV = async () => { try { V = await rpc("app_poll_results", { p_meeting: m.id }); } catch (e) { console.error(e); } }; await loadV(); if (!live()) return; noticeBar(m.id, live);
  const draw = () => { const k0 = i - ag, x = D.L[k0], day = ag && !i, vot = i === n() - 1;
    v.innerHTML = val(h`<div class="h-row noprint pbar"><p>${meetSel(ms, m, "plenary")}</p><div class="row"><a class="btn" href="#/report/${m.id}">דוח המפגש</a><button class="btn" data-print>הדפסת סיכום המפגש</button><button class="btn main" id="fs">מסך מלא</button></div></div>
      <section class="proj noprint" id="pj"><header><span>${m.title}</span><span>${x ? `${k0 + 1} מתוך ${D.L.length}` : ""}</span></header>${progBar(D)}
      ${x ? h`<div class="pc"><h1>${x.g}</h1><p class="ld">${nm(x.s.leader_id)}</p>${x.ch.some(c => c.title) && h`<p class="cht">${x.ch.map(c => c.title).filter(Boolean).join(" · ")}</p>`}${x.c.length ? h`<ol>${x.c.map(c => h`<li>${c.body}</li>`)}</ol>` : h`<p class="wait">${T.statuses.plenary_card_waiting}</p>`}</div>`
        : vot ? voteSlide(m, V, D.L.reduce((s, y) => s + y.c.length, 0) > 1) : day ? h`<div class="pc"><h1>סדר היום</h1>${agendaView(m)}</div>` : h`<div class="pc"><h1>${T.buttons.themes}</h1>${D.th.length ? h`<ol>${D.th.map(c => h`<li>${c.body}</li>`)}</ol>` : h`<p class="wait">עוד לא נבחרו קווים להצגה</p>`}</div>`}
      <footer><button class="btn gold" id="pv" ${new Raw(i ? "" : "disabled")}>הקודם</button><div class="dots">${[...Array(n()).keys()].map(k => h`<button data-k="${k}" class="${k === i ? "on" : ""} ${D.L[k - ag] && !D.L[k - ag].c.length ? "w" : ""}" aria-label="${D.L[k - ag] ? D.L[k - ag].g : k === n() - 1 ? "הצבעה" : k || !ag ? T.buttons.themes : "סדר היום"}"></button>`)}</div><button class="btn gold" id="nx" ${new Raw(i < n() - 1 ? "" : "disabled")}>הבא</button></footer></section>${summary(m, D)}`);
    if ($("#vtg")) $("#vtg").onclick = e => busy(e.target, async () => { await rpc("app_poll_set", { p_meeting: m.id, p_open: !(V.length && V[0].is_open) }); await loadV(); draw(); });
    $("#pv").onclick = () => go(i - 1); $("#nx").onclick = () => go(i + 1); $$("[data-k]").forEach(b => b.onclick = () => go(+b.dataset.k));
    $("#fs").onclick = () => document.documentElement.requestFullscreen?.().catch(() => toast("המסך המלא לא נפתח. אפשר ללחוץ F11", true)); };
  const go = k => { if (k >= 0 && k < n()) { i = k; draw(); } };
  const key = e => { if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || $("#modal").innerHTML) return; if (["ArrowLeft", "PageDown", " "].includes(e.key)) { e.preventDefault(); go(i + 1); } if (["ArrowRight", "PageUp"].includes(e.key)) { e.preventDefault(); go(i - 1); } };
  const fsc = () => document.body.classList.toggle("full", !!document.fullscreenElement); fsc();
  addEventListener("keydown", key); document.addEventListener("fullscreenchange", fsc); leave = () => { removeEventListener("keydown", key); document.removeEventListener("fullscreenchange", fsc); };
  poll(async () => { if (i !== n() - 1 || !V.length || !V[0].is_open) return; const o = JSON.stringify(V); await loadV(); if (live() && i === n() - 1 && JSON.stringify(V) !== o) draw(); }, 3000);
  draw(); celebrate(m, D); poll(async () => { try { const d = await meetingData(m); if (live() && JSON.stringify(d) !== JSON.stringify(D)) { D = d; draw(); celebrate(m, D); } } catch { } }, 10000);
};
const summary = (m, D) => h`<article class="sheet printonly"><h1>סיכום מפגש: ${m.title}</h1><p>${fmtDate(m.meeting_date)}${m.place && " · " + m.place}${m.topic && " · " + m.topic}</p>${D.th.length > 0 && h`<h2>${T.buttons.themes}</h2><ol>${D.th.map(c => h`<li>${c.body}</li>`)}</ol>`}${D.L.map(x => h`<section><h2>${x.g}</h2><p>${nm(x.s.leader_id)}</p>${x.c.length ? h`<ol>${x.c.map(c => h`<li>${c.body}</li>`)}</ol>` : h`<p>לא אושרו מסקנות.</p>`}</section>`)}</article>`;

// את התמלול רואים המפקח, מנהל המערכת וחברי הקבוצה. ההרשאה עצמה נקבעת במסד
const mayRead = s => isStaff() || leads(s) || ME.members.some(m => m.profile_id === ME.id && m.group_id === s.group_id);
document.addEventListener("click", e => { const t = e.target.closest("[data-tr]"), b = e.target.closest("[data-tb]"); if (t) busy(t, () => showTranscript(t.dataset.tr, t.dataset.tn)); if (b) bankAdd(b.dataset.tb); });
// אתגר שנדון במפגש נכנס למאגר, בניסוח כללי
function bankAdd(text) {
  const m = modal(h`<h2>${isStaff() ? "הוספה למרחב הבחירה" : "הצעה למרחב הבחירה"}</h2><form><label>תחום<select name="domain">${Object.keys(T.bank).map(d => h`<option>${d}</option>`)}</select></label><label>הנקודה לשיח<textarea name="body" rows="3" required maxlength="300">${text}</textarea></label><p class="note">נסחו באופן כללי, שמתאים לכל מוסד. ${T.texts.free_text_hint}${!isStaff() && " הנקודה תופיע אחרי אישור."}</p><div class="row end"><button type="button" class="btn" data-x>ביטול</button><button class="btn main">שמירה</button></div></form>`);
  $("form", m.el).onsubmit = e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); if (!f.body.trim()) return; busy($(".main", m.el), async () => { await q(sb.from("bank_items").insert({ domain: f.domain, body: f.body.trim(), proposed_by: ME.id, status: isStaff() ? "active" : "pending" })); m.close(); toast(isStaff() ? "נוסף למרחב הבחירה" : "ההצעה נשלחה לאישור"); }); };
}
ROUTES.past = async (v, [id], live) => {
  const { ms, m } = await pickMeeting(id); if (!live()) return; if (!m) { v.innerHTML = '<h1>מפגשים קודמים</h1><p class="empty">עוד לא היו מפגשים.</p>'; return; }
  const D = await meetingData(m); if (!live()) return;
  v.innerHTML = val(h`<div class="h-row noprint"><h1>מפגשים קודמים</h1><div class="row">${isStaff() && h`<a class="btn main" href="#/report/${m.id}">דוח המפגש</a>`}<button class="btn" data-print>הדפסה</button></div></div><p class="noprint">${meetSel(ms, m, "past")} ${stBadge("meeting", m.status)}</p>
    <h2>${meetTitle(m)}</h2><p>${fmtDate(m.meeting_date)}${m.place && " · " + m.place}${m.topic && " · " + m.topic}</p>
    ${D.th.length > 0 && h`<section class="card hero2"><h2>${T.buttons.themes}</h2><ol class="concl">${D.th.map(c => h`<li>${c.body}</li>`)}</ol></section>`}
    ${D.L.filter(x => !x.c.length && !x.ch.length && x.s.recording_status === "none").length > 0 && h`<p class="note">בלי מסקנות: ${D.L.filter(x => !x.c.length && !x.ch.length && x.s.recording_status === "none").map(x => x.g).join(", ")}</p>`}
    ${D.L.filter(x => x.c.length || x.ch.length || x.s.recording_status !== "none").map(x => h`<section class="card"><div class="h-row"><h2>${x.g}</h2>${x.s.recording_status !== "none" && mayRead(x.s) && h`<button class="btn sm noprint" data-tr="${x.s.id}" data-tn="${x.g}">הצגת התמלול</button>`}</div><p class="hint">${nm(x.s.leader_id)}</p>${x.c.length ? h`<ol class="concl">${x.c.map(c => h`<li>${c.body}</li>`)}</ol>` : h`<p>אין מסקנות מאושרות.</p>`}
      ${x.ch.length > 0 && h`<details><summary>האתגרים ומה המציגים לקחו</summary><ul>${x.ch.map(c => h`<li><b>${c.title || "בלי כותרת"}</b>${c.presenter_id && ` · ${nm(c.presenter_id)}`}${c.takeaway && h`<br>${T.texts.takeaway_label}: ${c.takeaway}`}${sumView(c.summary)}${c.source !== "bank" && c.title && (isStaff() || ME.head) && h`<br><button class="lnk noprint" data-tb="${c.title}">${isStaff() ? "הוספה למרחב הבחירה" : "הצעה למרחב הבחירה"}</button>`}</li>`)}</ul></details>`}</section>`)}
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
  v.innerHTML = val(h`${split() && back("work", "לחדר הסדנאות")}<div class="h-row"><h1>דוח נוכחות</h1><div class="row noprint"><button class="btn" id="cs">הורדה לאקסל</button><button class="btn" data-print>הדפסה</button></div></div><p class="hint">מפגשי ניסיון אינם נכללים. תא ריק פירושו שלא סומן.</p>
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
      ${show.length ? h`<ul class="items">${show.map(x => h`<li class="card">${isStaff() && st === "pending" && h`<input type="checkbox" data-c="${x.id}" aria-label="סימון" ${new Raw(sel.has(x.id) ? "checked" : "")}>`}<div><p>${x.body}</p><small>${x.domain}${x.used_count > 0 && ` · נבחרה ${x.used_count} פעמים`}${x.proposed_by && ` · ${nm(x.proposed_by)}`}${!isStaff() && x.status !== "active" && ` · ${T.statuses.bank[x.status]}`}</small></div>${isStaff() && h`<div class="row"><button class="btn sm" data-e="${x.id}">עריכה</button>${x.status !== "active" && h`<button class="btn sm main" data-on="${x.id}">${x.status === "hidden" ? "החזרה" : "אישור"}</button>`}${x.status !== "hidden" && h`<button class="btn sm" data-of="${x.id}">הסתרה</button>`}<button class="btn sm del" data-rm="${x.id}">מחיקה</button></div>`}</li>`)}</ul>` : h`<p class="empty">אין כאן נקודות.</p>`}`);
    $("#nw").onclick = () => form(); $$("[data-st]").forEach(b => b.onclick = () => { st = b.dataset.st; sel.clear(); draw(); }); $$("[data-d]").forEach(b => b.onclick = () => { dom = b.dataset.d; sel.clear(); draw(); });
    if ($("#al")) $("#al").onclick = () => { show.forEach(x => sel.add(x.id)); draw(); }; if ($("#ap")) $("#ap").onclick = e => busy(e.target, () => setSt([...sel], "active"));
    $$("[data-c]").forEach(c => c.onchange = () => { c.checked ? sel.add(c.dataset.c) : sel.delete(c.dataset.c); const b = $("#ap"); b.disabled = !sel.size; b.textContent = `אישור המסומנים (${sel.size})`; });
    $$("[data-rm]").forEach(b => b.onclick = async () => { const x = L.find(y => y.id === b.dataset.rm); if (!await ask(`למחוק לצמיתות? "${x.body}"`, "מחיקה")) return;
      busy(b, async () => { let r; try { r = await q(sb.from("bank_items").delete().eq("id", x.id).select("id")); } catch (e) { if (e.code === "23503") return toast("הנקודה כבר נבחרה במפגש, ולכן אי אפשר למחוק אותה. אפשר להסתיר", true); throw e; } if (!r.length) throw { message: "not_allowed" }; L = L.filter(y => y !== x); sel.delete(x.id); toast("נמחק"); draw(); }); });
    $$("[data-e]").forEach(b => b.onclick = () => form(L.find(x => x.id === b.dataset.e))); $$("[data-on]").forEach(b => b.onclick = () => busy(b, () => setSt([b.dataset.on], "active"))); $$("[data-of]").forEach(b => b.onclick = () => busy(b, () => setSt([b.dataset.of], "hidden")));
  } draw();
};
ROUTES.ideas = async (v, a, live) => { const L = await q(sb.from("suggestions").select("*").order("created_at", { ascending: false })); if (!live()) return; const sc = { home: "דף הבית", room: "חדר הקבוצה", board: "לוח חי", plenary: "מליאה", past: "מפגשים קודמים", bank: "מרחב הבחירה", reports: "דוח נוכחות", meetings: "ניהול מפגשים", people: "מנהלים", settings: "הגדרות", guide: "דף הדרכה", ideas: "הצעות" };
  v.innerHTML = val(h`<h1>הצעות לשיפור</h1>${L.length ? h`<ul class="items">${L.map(x => h`<li class="card"><div><p class="pre">${x.body}</p><small>${nm(x.profile_id)} · ${sc[x.screen] || x.screen} · ${new Date(x.created_at).toLocaleString("he-IL", { dateStyle: "short", timeStyle: "short" })}</small></div><select data-i="${x.id}" aria-label="מצב ההצעה">${Object.entries(T.statuses.suggestion).map(([k, t]) => h`<option value="${k}" ${new Raw(k === x.status ? "selected" : "")}>${t}</option>`)}</select><button class="btn sm del" data-ri="${x.id}">מחיקה</button></li>`)}</ul>` : h`<p class="empty">עוד לא נשלחו הצעות.</p>`}`);
  $$("[data-ri]").forEach(b => b.onclick = async () => { if (await ask("למחוק את ההצעה לצמיתות?", "מחיקה")) busy(b, async () => { const r = await q(sb.from("suggestions").delete().eq("id", b.dataset.ri).select("id")); if (!r.length) throw { message: "not_allowed" }; toast("נמחק"); route(); }); });
  $$("[data-i]").forEach(s => s.onchange = async () => { try { await q(sb.from("suggestions").update({ status: s.value }).eq("id", s.dataset.i)); toast("נשמר"); } catch (e) { toast(heErr(e), true); } }); };

// מאגר התובנות: כל המסקנות המאושרות מכל המפגשים
ROUTES.insights = async (v, a, live) => {
  const { ms, L } = await allConclusions(); if (!live()) return; const gs = ME.groups.filter(g => L.some(c => c.gid === g.id));
  if (!L.length) { v.innerHTML = '<h1>מאגר תובנות</h1><p class="empty">כאן יופיעו כל המסקנות שהקבוצות אישרו, מכל המפגשים. המאגר יתמלא אחרי המפגש הראשון.</p>'; return; }
  v.innerHTML = val(h`<h1>מאגר תובנות</h1><div class="row filt"><input id="iq" type="search" placeholder="חיפוש מילה, למשל: הורים" aria-label="חיפוש"><select id="im" aria-label="מפגש"><option value="">כל המפגשים</option>${ms.filter(m => L.some(c => c.m.id === m.id)).map(m => h`<option value="${m.id}">${m.title} · ${fmtDate(m.meeting_date)}</option>`)}</select><select id="ig" aria-label="קבוצה"><option value="">כל הקבוצות</option>${gs.map(g => h`<option value="${g.id}">${g.name}</option>`)}</select></div><p class="hint" id="ic" role="status"></p><ul class="items" id="il"></ul>`);
  const n = s => String(s).replace(/[\u0591-\u05c7"'׳״]/g, "").toLowerCase();
  const draw = () => { const w = n($("#iq").value).split(/\s+/).filter(Boolean), M = $("#im").value, G = $("#ig").value, R = L.filter(c => (!M || c.m.id === M) && (!G || c.gid === G) && w.every(x => n(c.body + " " + c.m.topic + " " + c.m.title).includes(x)));
    $("#ic").textContent = R.length === 1 ? "תובנה אחת" : `${R.length} תובנות`; $("#il").innerHTML = val(R.slice(0, 300).map(c => h`<li class="card"><div><p>${c.body}</p><small>${c.g} · <a href="#/past/${c.m.id}">${c.m.title}</a> · ${fmtDate(c.m.meeting_date)}</small></div><button class="btn sm" data-cp="${c.id}">העתקה</button></li>`)); $$("[data-cp]").forEach(b => b.onclick = () => copy(L.find(c => c.id === b.dataset.cp).body)); };
  $("#iq").oninput = draw; $("#im").onchange = draw; $("#ig").onchange = draw; draw();
};
// דוח מפגש למפקח, בעמוד אחד
ROUTES.report = async (v, [id], live) => {
  const [m] = await q(sb.from("meetings").select("*").eq("id", id || VIEWER)); if (!live()) return; if (!m || m.status === "draft") { v.innerHTML = '<p class="empty">הדוח זמין אחרי פתיחת המפגש. <a href="#/meetings">לניהול המפגשים</a></p>'; return; }
  const D = await meetingData(m), ids = D.L.map(x => x.s.id), at = ids.length ? await q(sb.from("attendance").select("session_id,profile_id,guest_name,present").in("session_id", ids)) : []; if (!live()) return;
  const of = x => at.filter(y => y.session_id === x.s.id), pr = at.filter(y => y.present).length, ab = x => of(x).filter(y => !y.present).map(y => nm(y.profile_id)).filter(Boolean), done = D.L.filter(x => x.c.length).length;
  const text = () => [`דוח מפגש: ${m.title}`, [fmtDate(m.meeting_date), m.place, m.topic].filter(Boolean).join(" · "), `נכחו ${pr}. ${done} מתוך ${D.L.length} קבוצות אישרו מסקנות.`, ...(D.th.length ? ["", "קווים משותפים:", ...D.th.map((c, i) => `${i + 1}. ${c.body}`)] : []), ...D.L.filter(x => x.c.length).flatMap(x => ["", x.g + ":", ...x.c.map((c, i) => `${i + 1}. ${c.body}`)])].join("\n");
  v.innerHTML = val(h`<style>@page{size:A4;margin:11mm}</style><div class="h-row noprint">${split() ? back("work/" + m.id, "חזרה לסדנה") : h`<p><a href="#/past/${m.id}">למסקנות המלאות</a></p>`}<div class="row"><button class="btn" id="rc">העתקה כטקסט</button><button class="btn main" data-print>הדפסה</button></div></div>
    <article class="card sheet rep"><header><div><p class="eyebrow">דוח מפגש</p><h1>${m.title}</h1><p>${fmtDate(m.meeting_date)}${m.place && " · " + m.place}${m.topic && " · " + m.topic}</p></div><img src="logo.webp" alt="משרד החינוך, מחוז חרדי"></header>
    <div class="nums"><div><b>${pr}</b>נוכחים</div><div><b>${done}/${D.L.length}</b>קבוצות שאישרו מסקנות</div>${!simple() && h`<div><b>${D.L.reduce((n, x) => n + x.ch.length, 0)}</b>אתגרים שנדונו</div>`}</div>
    ${D.th.length > 0 && h`<section class="rth"><h2>${T.buttons.themes}</h2><ol>${D.th.map(c => h`<li>${c.body}</li>`)}</ol></section>`}
    <div class="rcols">${D.L.map(x => h`<section><h3>${x.g}</h3><p class="hint">${nm(x.s.leader_id)}${nm(x.s.leader_id) && " · "}נכחו ${of(x).filter(y => y.present).length}${ab(x).length > 0 && `. נעדרו: ${ab(x).join(", ")}`}</p>${x.ch.some(c => c.title) && h`<p><b>נדון:</b> ${x.ch.map(c => c.title).filter(Boolean).join(", ")}</p>`}${x.c.length ? h`<ol>${x.c.map(c => h`<li>${c.body}</li>`)}</ol>` : h`<p>לא אושרו מסקנות.</p>`}</section>`)}</div></article>`);
  $("#rc").onclick = () => copy(text());
};
// ההודעה מהמפקח, בראש חדר הקבוצה ומסך המליאה
function noticeBar(mid, live) {
  let N = null, end = 0, key = store.get("ntc", ""), first = true; const box = () => { let b = $("#ntc"); if (!b) { b = document.createElement("div"); b.id = "ntc"; b.setAttribute("role", "alert"); document.body.append(b); } return b; }, off = () => { const b = $("#ntc"); if (b) b.remove(); };
  const paint = () => { if (!N) return off(); const s = Math.max(0, Math.round((end - Date.now()) / 1000)), b = box(); if (b.dataset.k !== N.key) { b.dataset.k = N.key; b.innerHTML = val(h`<span></span><b dir="ltr"></b>`); } $("span", b).textContent = N.body; $("b", b).textContent = N.seconds_left == null ? "" : s ? Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0") : "עכשיו"; };
  const get = async () => { try { const [n] = await rpc("app_notice", { p_meeting: mid }); if (!live()) return; N = n || null; if (n) { end = Date.now() + (n.seconds_left || 0) * 1000; if (n.key !== key) { key = n.key; store.set("ntc", key); if (!first || n.seconds_left > 0) beep(); } } first = false; paint(); } catch { } };
  get(); poll(get, 10000); poll(paint, 1000); const old = leave; leave = () => { off(); if (old) old(); };
}

// שעון לאחור חי, מעקב אחרי מסקנות, אתגר מראש, עזרה הדדית, משוב, מבט שנתי וחדר תרגול
const RES = { worked: "עבד", partly: "עבד חלקית", not: "לא עבד" };
const greet = () => { const n = nowMin() / 60; return n >= 5 && n < 12 ? "בוקר טוב" : n >= 12 && n < 17 ? "צהריים טובים" : n >= 17 && n < 22 ? "ערב טוב" : "לילה טוב"; };
const hebDate = () => { try { const p = new Intl.DateTimeFormat("he-u-ca-hebrew", { timeZone: "Asia/Jerusalem", weekday: "long", day: "numeric", month: "long" }).formatToParts(new Date()), g = t => (p.find(x => x.type === t) || {}).value || "", d = +g("day"), L = "אבגדהוזחט", s = d === 15 ? "טו" : d === 16 ? "טז" : (d >= 30 ? "ל" : d >= 20 ? "כ" : d >= 10 ? "י" : "") + (d % 10 ? L[d % 10 - 1] : ""); return s ? `${g("weekday")}, ${s.length > 1 ? s.slice(0, -1) + '"' + s.slice(-1) : s + "'"} ב${g("month")}` : ""; } catch { return ""; } };
// השעון לאחור כשעון עגול: מסגרת, שנתות ומחוג שניות, והזמן שנותר בתוך הלוח
const DIAL = new Raw(`<svg viewBox="0 0 200 200" aria-hidden="true"><defs><linearGradient id="bez" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f7e8c4"/><stop offset=".5" stop-color="#b48a5e"/><stop offset="1" stop-color="#f0d9a8"/></linearGradient></defs><circle cx="100" cy="100" r="98" fill="url(#bez)"/><circle cx="100" cy="100" r="89" fill="#fffdf8"/>${[...Array(60).keys()].map(k => `<line x1="100" y1="${k % 5 ? 17 : 15}" x2="100" y2="${k % 15 ? k % 5 ? 21 : 25 : 29}" stroke="${k % 5 ? "#b9bfd6" : "#20328d"}" stroke-width="${k % 5 ? 1.2 : k % 15 ? 3 : 4.5}" transform="rotate(${k * 6} 100 100)"/>`).join("")}<g class="sh"><path d="M100 36 L96 9 L104 9 Z" fill="#b4632f"/></g></svg>`);
const cdBox = m => h`<div class="cd" data-cd="${m.starts_at}" data-exact="${m.start_time ? 1 : ""}" role="timer" aria-label="הזמן שנותר עד ${m.title}">${DIAL}<div class="dl"><span class="cu" data-u="d"><b>0</b><small>ימים</small></span><span class="hms" dir="ltr">${["h", "m", "s"].map((k, i) => h`${i > 0 && ":"}<span data-u="${k}" title="${["שעות", "דקות", "שניות"][i]}"><b>00</b></span>`)}</span></div></div>`;
function runCountdowns() {
  const f = () => $$("[data-cd]").forEach(e => { const l = Math.max(0, Math.floor((Date.parse(e.dataset.cd) - Date.now()) / 1000)), v = { d: Math.floor(l / 86400), h: Math.floor(l / 3600) % 24, m: Math.floor(l / 60) % 60, s: l % 60 }; e.classList.toggle("zero", !l); $(".sh", e).style.transform = `rotate(${-(l % 3600) * 6}deg)`; $(".hms", e).hidden = !e.dataset.exact;
    $$("[data-u]", e).forEach(u => { u.hidden = !e.dataset.exact && u.dataset.u !== "d"; const b = u.firstChild, t = u.dataset.u === "d" ? String(e.dataset.exact ? v.d : Math.max(0, daysTo(new Date(e.dataset.cd).toLocaleDateString("sv-SE", { timeZone: "Asia/Jerusalem" })))) : String(v[u.dataset.u]).padStart(2, "0"); if (b.textContent !== t) { b.textContent = t; b.classList.remove("tk"); void b.offsetWidth; b.classList.add("tk"); } }); });
  f(); poll(f, 1000);
}
const myGroup = () => { const m = ME.members.find(x => x.profile_id === ME.id && (ME.groups.find(g => g.id === x.group_id) || {}).kind === "regular"); return m ? ME.groups.find(g => g.id === m.group_id) : null; };
const commitLine = (c, edit) => h`<li class="cmt"><span><b>${nm(c.profile_id)}</b>${c.due && ` עד ${fmtDate(c.due)}`}${c.result && h` <span class="badge r-${c.result}">${RES[c.result]}</span>`}</span>${edit && h`<span class="row" role="group" aria-label="מה יצא אצל ${nm(c.profile_id)}">${Object.entries(RES).map(([k, t]) => h`<button class="btn sm" data-cr="${c.id}" data-v="${k}" aria-pressed="${c.result === k}">${t}</button>`)}</span>`}</li>`;
// ===== הדף שלי =====
ROUTES.mine = async (v, a, live) => {
  const g = myGroup(); let L = [], cm = [], chs = [], mm = null;
  const [pr, mp] = await Promise.all([q(sb.from("proposals").select("*").eq("profile_id", ME.id).order("created_at", { ascending: false })), VIEW ? null : q(sb.from("mail_prefs").select("*").eq("profile_id", ME.id).maybeSingle())]);
  if (g) { const C = await allConclusions(); L = C.L.filter(c => c.gid === g.id); if (L.length) { mm = L[0].m; cm = (await Promise.all(Array.from({ length: Math.ceil(L.length / 100) }, (_, i) => q(sb.from("commitments").select("*").in("conclusion_id", L.slice(i * 100, i * 100 + 100).map(c => c.id)))))).flat(); chs = await q(sb.from("challenges").select("title,takeaway,presenter_id,position").eq("session_id", L[0].session_id).order("position")); } }
  if (!live()) return; let email = mp ? mp.email : "";
  const draw = () => {
    const last = L.filter(c => mm && c.m.id === mm.id), mine = c => cm.find(x => x.conclusion_id === c.id && x.profile_id === ME.id), old = cm.filter(x => x.profile_id === ME.id && !last.some(c => c.id === x.conclusion_id));
    v.innerHTML = val(h`<h1 class="noprint">הדף שלי</h1>
      ${mm ? h`<article class="card sheet my"><div class="h-row"><div><p class="eyebrow">מה לקחתי</p><h2>${mm.title} · ${g.name}</h2><p class="hint">${fmtDate(mm.meeting_date)}${mm.topic && " · " + mm.topic}</p></div><button class="btn noprint" data-print>הדפסת הדף שלי</button></div>
        <ol class="concl">${last.map(c => { const x = mine(c), o = cm.filter(y => y.conclusion_id === c.id && y.profile_id !== ME.id); return h`<li>${c.body}<div class="try">${x ? h`<span class="ok">אני מנסה את זה${x.due && ` עד ${fmtDate(x.due)}`}</span><span class="row noprint"><label class="inl">עד מתי <input type="date" data-du="${x.id}" value="${x.due || ""}"></label>${Object.entries(RES).map(([k, t]) => h`<button class="btn sm" data-cr="${x.id}" data-v="${k}" aria-pressed="${x.result === k}">${t}</button>`)}<button class="lnk" data-cx="${x.id}">ביטול</button></span>${x.result && h`<span class="printonly">מה יצא: ${RES[x.result]}</span>`}` : h`<button class="btn sm gold noprint" data-ct="${c.id}">אנסה את זה</button>`}${o.length > 0 && h`<small class="hint noprint">מנסים גם: ${o.map(y => nm(y.profile_id) + (y.result ? ` (${RES[y.result]})` : "")).join(", ")}</small>`}</div></li>`; })}</ol>
        ${chs.some(c => c.takeaway) && h`<h3>מה המציגים לקחו</h3><ul>${chs.filter(c => c.takeaway).map(c => h`<li><b>${nm(c.presenter_id)}</b>: ${c.takeaway}</li>`)}</ul>`}<p class="printonly">לרשום לעצמי: ______________________________________________</p></article>` : h`<section class="card"><p class="eyebrow">מה לקחתי</p><p>${g ? "אחרי המפגש הראשון יופיעו כאן המסקנות של הקבוצה, ואפשר יהיה לבחור מה לנסות." : "עוד לא שויכתם לקבוצה, ולכן אין כאן מסקנות."}</p></section>`}
      ${old.length > 0 && h`<section class="card noprint"><h2>מה ניסיתי ממפגשים קודמים</h2><ul class="items plain">${old.map(x => h`<li><div><p>${(L.find(c => c.id === x.conclusion_id) || {}).body}</p></div><span class="row">${Object.entries(RES).map(([k, t]) => h`<button class="btn sm" data-cr="${x.id}" data-v="${k}" aria-pressed="${x.result === k}">${t}</button>`)}</span></li>`)}</ul></section>`}
      ${g && h`<section class="card noprint"><h2>אתגר שאני רוצה להביא למפגש הבא</h2><p class="hint">נשלח למנהל החץ של ${g.name}, והוא יראה אותו כשבוחרים אתגר. ${T.texts.free_text_hint}</p><form id="pf"><label>האתגר במשפט אחד<input name="title" maxlength="120" required></label><label>עוד פרטים, אם רוצים<textarea name="body" rows="2" maxlength="600"></textarea></label><button class="btn main">שליחה למנהל החץ</button></form>${pr.length > 0 && h`<ul class="items plain">${pr.map(x => h`<li><div><p>${x.title}</p><small>${fmtDate(x.created_at)}${x.used_at ? " · נדון במפגש" : " · ממתין"}</small></div>${!x.used_at && h`<button class="lnk" data-px="${x.id}">מחיקה</button>`}</li>`)}</ul>`}</section>`}
      <section class="card noprint"><h2>עדכונים למייל</h2><form id="mp"><label>כתובת המייל<input name="email" type="email" dir="ltr" value="${email}" placeholder="ריק = בלי מיילים"></label>${[["on_need", "כשמישהו מבקש עזרה"], ["on_offer", "כשמישהו מציע עזרה"], ["on_reply", "כשעונים לפנייה שלי"]].map(([k, t]) => h`<label class="chk blk"><input type="checkbox" name="${k}" ${new Raw(!mp || mp[k] ? "checked" : "")}> ${t}</label>`)}<p class="hint">לא נשלחים מיילים בימי שישי, בשבתות, בחגים ובלילה. הם מחכים ליום העבודה הבא.</p><button class="btn main">שמירה</button></form></section>`);
    const by = id => cm.find(x => x.id === id);
    $$("[data-ct]", v).forEach(b => b.onclick = () => busy(b, async () => { cm.push(...await q(sb.from("commitments").insert({ conclusion_id: b.dataset.ct, profile_id: ME.id }).select())); toast("בהצלחה! נזכיר לך במפגש הבא"); draw(); }));
    $$("[data-cx]", v).forEach(b => b.onclick = () => busy(b, async () => { await q(sb.from("commitments").delete().eq("id", b.dataset.cx)); cm = cm.filter(x => x.id !== b.dataset.cx); draw(); }));
    const up = async (id, d) => { const r = await q(sb.from("commitments").update(d).eq("id", id).select("id")); if (!r.length) throw { message: "not_allowed" }; Object.assign(by(id), d); toast("נשמר"); draw(); };
    $$("[data-cr]", v).forEach(b => b.onclick = () => busy(b, () => up(b.dataset.cr, { result: by(b.dataset.cr).result === b.dataset.v ? null : b.dataset.v }))); $$("[data-du]", v).forEach(i => i.onchange = () => up(i.dataset.du, { due: i.value || null }).catch(e => toast(heErr(e), true)));
    if ($("#pf")) $("#pf").onsubmit = e => { e.preventDefault(); const f = e.target; if (!f.title.value.trim()) return; busy($("button", f), async () => { await q(sb.from("proposals").insert({ profile_id: ME.id, group_id: g.id, title: f.title.value.trim(), body: f.body.value.trim() })); toast("נשלח למנהל החץ"); route(); }); };
    $$("[data-px]", v).forEach(b => b.onclick = async () => { if (await ask("למחוק את האתגר?", "מחיקה")) busy(b, async () => { await q(sb.from("proposals").delete().eq("id", b.dataset.px)); route(); }); });
    $("#mp").onsubmit = e => { e.preventDefault(); const f = e.target, m = f.email.value.trim(); busy($("button", f), async () => { if (!m) await q(sb.from("mail_prefs").delete().eq("profile_id", ME.id)); else await q(sb.from("mail_prefs").upsert({ profile_id: ME.id, email: m, on_need: f.on_need.checked, on_offer: f.on_offer.checked, on_reply: f.on_reply.checked })); email = m; toast(m ? "נשמר" : "לא יישלחו מיילים"); }); };
  };
  draw();
};
// ===== עזרה הדדית =====
ROUTES.help = async (v, a, live) => {
  let H, Rp, Ph, tab = store.get("htab", "need"), dom = ""; const load = async () => { [H, Rp, Ph] = await Promise.all([q(sb.from("help_posts").select("*").order("created_at", { ascending: false }).limit(300)), q(sb.from("help_replies").select("*").order("created_at").limit(1000)), rpc("app_help_phones")]); };
  await load(); if (!live()) return; const base = Object.keys(T.bank), dl = () => [...base, ...[...new Set(H.map(x => x.domain))].filter(d => !base.includes(d)).sort((x, y) => x.localeCompare(y, "he"))];
  const ago = d => { const n = -daysTo(new Date(d).toLocaleDateString("sv-SE", { timeZone: "Asia/Jerusalem" })); return n <= 0 ? "היום" : n === 1 ? "אתמול" : `לפני ${n} ימים`; };
  const form = kind => { const m = modal(h`<h2>${kind === "need" ? "אני מבקש עזרה" : "אני יכול לעזור"}</h2><form><label>בתחום<select name="domain">${dl().map(d => h`<option value="${d}">${d}</option>`)}<option value="+">תחום אחר...</option></select></label><label id="od" hidden>איזה תחום?<input name="other" maxlength="40" placeholder="במילים שלך"></label><label>${kind === "need" ? "במה נדרשת עזרה?" : "במה אפשר להיעזר בי?"}<textarea name="body" rows="4" maxlength="600" required></textarea></label><p class="note">כל מי שמחובר למרחב יראה את הפנייה ואת השם שלך. ${T.texts.free_text_hint}</p><label class="chk blk"><input type="checkbox" name="ph"> להציג גם את מספר הטלפון שלי</label><div class="row end"><button type="button" class="btn" data-x>ביטול</button><button class="btn main">פרסום</button></div></form>`);
    const sl = $("[name=domain]", m.el); sl.onchange = () => { const o = sl.value === "+"; $("#od").hidden = !o; $("[name=other]", m.el).required = o; if (o) $("[name=other]", m.el).focus(); };
    $("form", m.el).onsubmit = e => { e.preventDefault(); const f = e.target, dm = sl.value === "+" ? f.other.value.trim().replace(/\s+/g, " ") : sl.value; if (!f.body.value.trim() || !dm) return; busy($(".main", f), async () => { await q(sb.from("help_posts").insert({ kind, profile_id: ME.id, domain: dm, body: f.body.value.trim(), show_phone: f.ph.checked })); m.close(); toast(kind === "need" ? "הבקשה פורסמה" : "תודה! ההצעה פורסמה"); tab = kind; await load(); draw(); }); }; };
  const draw = () => {
    const S = H.filter(x => x.kind === tab && (!dom || x.domain === dom)).sort((x, y) => (x.status === "closed") - (y.status === "closed")), n = k => H.filter(x => x.kind === k && x.status === "open").length;
    v.innerHTML = val(h`<h1>עזרה הדדית</h1><p class="instr">מנהלים עוזרים למנהלים. מבקשים עצה, או מציעים ניסיון.</p><div class="two"><button class="card big1" id="hn"><b>נדרשת לי עזרה ב...</b><span>פרסום בקשה לכל המנהלים</span></button><button class="card big1 g" id="ho"><b>אני יכול לעזור ב...</b><span>הצעה לשתף מהניסיון שלי</span></button></div>
      <div class="tabs"><button data-ht="need" aria-pressed="${tab === "need"}">מבקשים עזרה (${n("need")})</button><button data-ht="offer" aria-pressed="${tab === "offer"}">מציעים עזרה (${n("offer")})</button><select id="hd" aria-label="תחום"><option value="">כל התחומים</option>${dl().map(d => h`<option ${new Raw(d === dom ? "selected" : "")}>${d}</option>`)}</select></div>
      ${S.length ? S.map(x => { const own = x.profile_id === ME.id, r = Rp.filter(y => y.post_id === x.id), ph = Ph.find(y => y.post_id === x.id); return h`<section class="card post ${x.status === "closed" ? "cl" : ""}"><div class="h-row"><div><span class="badge">${x.domain}</span>${x.status === "closed" && h` <span class="badge r-worked">טופל</span>`}</div><small class="hint">${ago(x.created_at)}</small></div><p class="pre pbody">${x.body}</p><p class="hint"><b>${nm(x.profile_id)}</b>${P[x.profile_id]?.institution && ` · ${P[x.profile_id].institution}`}${ph && h` · <a href="tel:${ph.phone}" dir="ltr">${ph.phone}</a>`}</p>
        ${r.length > 0 && h`<ul class="rep1">${r.map(y => h`<li><b>${nm(y.profile_id)}</b> <span class="pre">${y.body}</span>${own && y.profile_id !== ME.id && h` <button class="lnk" data-thank="${y.profile_id}">שליחת תודה</button>`}${(y.profile_id === ME.id || isStaff()) && h` <button class="lnk" data-ry="${y.id}">מחיקה</button>`}</li>`)}</ul>`}
        ${x.status === "open" && h`<form class="row" data-rf="${x.id}"><input name="b" maxlength="600" required class="grow" placeholder="${tab === "need" ? "תשובה או עצה" : "פנייה למציע"}" aria-label="תשובה"><button class="btn">שליחה</button></form>`}
        ${(own || isStaff()) && h`<div class="row end">${own && x.status === "open" && h`<button class="btn sm" data-hp="${x.id}">${x.show_phone ? "הסתרת הטלפון" : "הצגת הטלפון שלי"}</button>`}<button class="btn sm" data-hs="${x.id}">${x.status === "open" ? "סימון כטופל" : "פתיחה מחדש"}</button><button class="btn sm del" data-hx="${x.id}">מחיקה</button></div>`}</section>`; }) : h`<p class="empty">${tab === "need" ? "אין כרגע בקשות פתוחות." : "עוד לא הוצעה עזרה. אפשר להיות הראשון."}</p>`}`);
    $("#hn").onclick = () => form("need"); $("#ho").onclick = () => form("offer"); $$("[data-ht]").forEach(b => b.onclick = () => { tab = b.dataset.ht; store.set("htab", tab); draw(); }); $("#hd").onchange = e => { dom = e.target.value; draw(); };
    const act = (b, f, msg) => busy(b, async () => { const r = await q(f()); if (!r.length) throw { message: "not_allowed" }; toast(msg); await load(); draw(); });
    $$("[data-rf]").forEach(f => f.onsubmit = e => { e.preventDefault(); const t = f.b.value.trim(); if (t) busy($("button", f), async () => { await q(sb.from("help_replies").insert({ post_id: f.dataset.rf, profile_id: ME.id, body: t })); toast("נשלח"); await load(); draw(); }); });
    const T1 = t => sb.from(t); $$("[data-hs]").forEach(b => b.onclick = () => { const x = H.find(y => y.id === b.dataset.hs); act(b, () => T1("help_posts").update({ status: x.status === "open" ? "closed" : "open", ...(x.profile_id !== ME.id ? { show_phone: false } : {}) }).eq("id", x.id).select("id"), "נשמר"); });
    $$("[data-hp]").forEach(b => b.onclick = () => { const x = H.find(y => y.id === b.dataset.hp); act(b, () => T1("help_posts").update({ show_phone: !x.show_phone }).eq("id", x.id).select("id"), "נשמר"); });
    $$("[data-hx]").forEach(b => b.onclick = async () => { if (await ask("למחוק את הפנייה ואת התשובות לה?", "מחיקה")) act(b, () => T1("help_posts").delete().eq("id", b.dataset.hx).select("id"), "נמחק"); }); $$("[data-ry]").forEach(b => b.onclick = async () => { if (await ask("למחוק את התשובה?", "מחיקה")) act(b, () => T1("help_replies").delete().eq("id", b.dataset.ry).select("id"), "נמחק"); });
  };
  draw();
};
// ===== משוב =====
function feedbackDlg(f) {
  const m = modal(h`<h2>איך היה ${f.title}?</h2><form data-nolog><fieldset class="bare"><legend>כמה המפגש הועיל לך?</legend><div class="sc5">${[1, 2, 3, 4, 5].map(n => h`<label><input type="radio" name="s" value="${n}" required><span>${n}</span></label>`)}</div><p class="hint">1 = מעט, 5 = הרבה מאוד</p></fieldset><label>מה היה מועיל?<textarea name="u" rows="2" maxlength="600"></textarea></label><label>מה כדאי לשנות בפעם הבאה?<textarea name="i" rows="2" maxlength="600"></textarea></label>
    <fieldset class="bare"><legend>איך לשלוח?</legend><label class="chk blk"><input type="radio" name="w" value="0" checked> בעילום שם. לא נשמר מי כתב, אלא רק שכבר מילאת</label><label class="chk blk"><input type="radio" name="w" value="1"> עם השם שלי, כדי שאפשר יהיה לחזור אליי</label></fieldset><div class="row end"><button type="button" class="btn" data-x>אחר כך</button><button class="btn main">שליחה</button></div></form>`);
  $("form", m.el).onsubmit = e => { e.preventDefault(); const y = e.target; busy($(".main", y), async () => { await rpc("app_send_feedback", { p_meeting: f.id, p_named: y.w.value === "1", p_score: +y.s.value, p_useful: y.u.value, p_improve: y.i.value }); m.close(); toast("תודה! המשוב עוזר לנו לשפר"); route(); }); };
}
// ===== מבט שנתי, למפקח =====
ROUTES.year = async (v, a, live) => {
  const all = async f => { const o = []; for (let p = 0; ; p += 1000) { const d = await q(f().range(p, p + 999)); o.push(...d); if (d.length < 1000) return o; } };
  const [ms, ss, at, ch, cm, fb, bk] = await Promise.all([q(sb.from("meetings").select("id,title,meeting_date,topic").eq("kind", "regular").eq("audience", "regular").neq("status", "draft").order("meeting_date")), all(() => sb.from("sessions").select("id,meeting_id,group_id").order("id")), all(() => sb.from("attendance").select("id,session_id,profile_id,present").not("profile_id", "is", null).order("id")), all(() => sb.from("challenges").select("id,session_id,presenter_id,bank_item_id,title").order("id")), all(() => sb.from("commitments").select("id,result").order("id")), all(() => sb.from("feedback").select("*").order("id")), all(() => sb.from("bank_items").select("id,domain").order("id"))]); if (!live()) return;
  if (!ms.length) { v.innerHTML = '<h1>מבט שנתי</h1><p class="empty">המבט השנתי יתמלא אחרי המפגש הראשון.</p>'; return; }
  const S = Object.fromEntries(ss.map(s => [s.id, s])), ok = new Set(ms.map(m => m.id)), A = at.filter(x => S[x.session_id] && ok.has(S[x.session_id].meeting_id)), C = ch.filter(x => S[x.session_id] && ok.has(S[x.session_id].meeting_id)), D = Object.fromEntries(bk.map(b => [b.id, b.domain]));
  const reg = ME.groups.filter(g => g.kind === "regular"), mem = ME.members.filter(m => reg.some(g => g.id === m.group_id)), gn = id => (reg.find(g => g.id === id) || {}).name;
  const miss = mem.map(m => { let n = 0; for (const x of [...ms].reverse()) { const y = A.find(z => z.profile_id === m.profile_id && S[z.session_id].meeting_id === x.id); if (!y) continue; if (y.present) break; n++; } return { m, n }; }).filter(x => x.n >= 2).sort((x, y) => y.n - x.n);
  const pres = new Set(C.map(c => c.presenter_id)), noP = reg.map(g => ({ g, L: mem.filter(m => m.group_id === g.id && !pres.has(m.profile_id)), n: mem.filter(m => m.group_id === g.id).length })).filter(x => x.n);
  const dm = {}; C.forEach(c => { if (D[c.bank_item_id]) dm[D[c.bank_item_id]] = (dm[D[c.bank_item_id]] || 0) + 1; }); const dl = Object.entries(dm).sort((x, y) => y[1] - x[1]), mx = dl.length ? dl[0][1] : 1;
  const rate = m => { const L = A.filter(x => S[x.session_id].meeting_id === m.id); return L.length ? Math.round(L.filter(x => x.present).length / L.length * 100) : null; }, rs = k => cm.filter(c => c.result === k).length;
  v.innerHTML = val(h`<div class="h-row"><h1>מבט שנתי</h1><div class="row noprint"><a class="btn gold" href="#/summary">סיכום שנה חגיגי</a><button class="btn" data-print>הדפסה</button></div></div><div class="nums"><div><b>${ms.length}</b>מפגשים</div><div><b>${C.length}</b>אתגרים שנדונו</div><div><b>${cm.length}</b>ניסיונות ליישם מסקנה</div></div>
    <section class="card"><h2>נוכחות לפי מפגש</h2>${ms.map(m => { const r = rate(m); return h`<div class="barr"><span>${m.title}<small>${fmtDate(m.meeting_date)}${m.topic && " · " + m.topic}</small></span>${r == null ? h`<em>לא סומנה</em>` : h`<div class="meter"><i style="width:${r}%"></i></div><b>${r}%</b>`}</div>`; })}</section>
    <div class="two"><section class="card"><h2>נעדרו ברצף</h2><p class="hint">פעמיים או יותר, עד המפגש האחרון שסומן.</p>${miss.length ? h`<ul class="items plain">${miss.map(x => h`<li><div><b>${nm(x.m.profile_id)}</b> <small>${gn(x.m.group_id)}</small></div><span>${x.n} מפגשים</span></li>`)}</ul>` : h`<p>אין. כולם הגיעו לאחרונה.</p>`}</section>
    <section class="card"><h2>עוד לא הציגו אתגר</h2>${noP.map(x => h`<details><summary><b>${x.g.name}</b> <span class="cnt">${x.L.length} מתוך ${x.n}</span></summary><p>${x.L.map(m => nm(m.profile_id)).join(", ") || "כולם הציגו"}</p></details>`)}</section></div>
    <div class="two"><section class="card"><h2>תחומים שחוזרים</h2><p class="hint">לפי נקודות שנבחרו ממרחב הבחירה.</p>${dl.length ? dl.map(([d, n]) => h`<div class="barr"><span>${d}</span><div class="meter"><i style="width:${n / mx * 100}%"></i></div><b>${n}</b></div>`) : h`<p>עוד לא נבחרו נקודות.</p>`}</section>
    <section class="card"><h2>מה יצא מהמסקנות</h2>${cm.length ? h`${Object.entries(RES).map(([k, t]) => h`<div class="barr"><span>${t}</span><div class="meter"><i style="width:${rs(k) / cm.length * 100}%"></i></div><b>${rs(k)}</b></div>`)}<p class="hint">${rs(null)} עוד לא דיווחו.</p>` : h`<p>עוד לא סומן מי מנסה.</p>`}</section></div>
    <section class="card"><h2>משוב</h2>${fb.length ? [...ms].reverse().map(m => { const L = fb.filter(f => f.meeting_id === m.id); return L.length > 0 && h`<details><summary><b>${m.title}</b> <span class="cnt">ציון ${(L.reduce((n, x) => n + x.score, 0) / L.length).toFixed(1)} מתוך 5, ${L.length === 1 ? "משיב אחד" : L.length + " משיבים"}</span></summary>${L.filter(x => x.useful || x.improve).map(x => h`<div class="help">${x.useful && h`<p><b>הועיל:</b> ${x.useful}</p>`}${x.improve && h`<p><b>לשנות:</b> ${x.improve}</p>`}<small>${x.profile_id ? nm(x.profile_id) : "בעילום שם"}</small></div>`)}</details>`; }) : h`<p>עוד לא התקבל משוב.</p>`}</section>`);
};
// ===== חדר תרגול: אותו חדר בדיוק, עם קבוצה לדוגמה. שום דבר לא נשמר ולא נשלח =====
let PRACT = false;
async function practiceRoom() {
  const id = i => `11111111-0000-4000-8000-00000000000${i}`, nms = ["א'", "ב'", "ג'", "ד'", "ה'", "ו'"]; nms.forEach((n, i) => P[id(i)] = { id: id(i), title: "", first_name: "מנהל", last_name: `${n} (לדוגמה)`, institution: "מוסד לדוגמה", active: true });
  let bank = []; try { bank = await q(sb.from("bank_items").select("id,domain,body,used_count").eq("status", "active").order("domain")); } catch (e) { console.error(e); }
  return { s: { id: "practice", status: "pending", leader_id: ME.id, group_id: "practice", current_challenge_id: null, current_stage: null, recording_status: "none" }, m: { id: "practice", title: "תרגול", meeting_date: today(), topic: "קשר עם ההורים", status: "open", recording_enabled: false, stages: [], agenda: "" }, g: { name: "קבוצה לדוגמה" }, att: [], ch: [], notes: [], con: [], mem: nms.map((_, i) => id(i)), past: [{ profile_id: id(1), times: 1 }], bank, cmt: [], props: [{ id: id(8), profile_id: id(2), title: "הורים שפונים כמעט כל יום. איך שומרים גם על הקשר וגם על גבול?", body: "" }],
    prev: { m: { title: "מפגש לדוגמה", meeting_date: "2026-11-10" }, c: [{ id: id(9), body: "משתפים את ההורים בהצלחה אחת בכל שבוע, עוד לפני שמדברים על הקושי." }], ch: [], cmt: [{ id: id(7), conclusion_id: id(9), profile_id: id(0), due: null, result: null }] } };
}
ROUTES.practice = async (v, a, live) => {
  v.innerHTML = val(h`${split() && back("work", "לחדר הסדנאות")}<div class="note prac noprint"><b>${split() ? "התנסות." : "חדר תרגול."}</b> זה בדיוק החדר שיהיה ${split() ? "בסדנה" : "במפגש"}, עם קבוצה לדוגמה. אפשר ללחוץ על הכול, ושום דבר לא נשמר ולא נשלח. <span class="row"><button class="btn sm" id="prr">להתחיל מחדש</button><button class="btn sm" id="prm">בדיקת מיקרופון</button><a class="btn sm" href="#/guide">דף ההדרכה</a></span></div><div id="pv1"></div>`);
  $("#prr").onclick = route; $("#prm").onclick = async () => { const s = await recSetup(); if (s) { s.getTracks().forEach(t => t.stop()); toast("המיקרופון עובד. בתרגול לא מקליטים"); } };
  PRACT = true; try { await ROUTES.room($("#pv1"), ["practice"], live); } finally { if (!live()) PRACT = false; } const o = leave; leave = () => { PRACT = false; if (o) o(); };
};

// אתר חי: מה חדש, מונים, הצלחות, שאלת השבוע, ברכה לפי הלוח, מסך פתיחה והתקדמות במליאה
const hebDay = d => { try { const p = new Intl.DateTimeFormat("en-u-ca-hebrew", { timeZone: "Asia/Jerusalem", day: "numeric", month: "long" }).formatToParts(d), g = t => (p.find(x => x.type === t) || {}).value || ""; return [+g("day"), g("month")]; } catch { return [0, ""]; } };
const HM = { Tishri: "תשרי", Heshvan: "מרחשוון", Kislev: "כסלו", Tevet: "טבת", Shevat: "שבט", "Adar I": "אדר א'", Adar: "אדר", "Adar II": "אדר ב'", Nisan: "ניסן", Iyar: "אייר", Sivan: "סיוון", Tamuz: "תמוז", Av: "מנחם אב", Elul: "אלול" };
// ברכה לפי הלוח. בימי צום ואבלות אין ברכה
function calGreet(d = new Date()) {
  const [n, m] = hebDay(d), nx = hebDay(new Date(+d + 864e5)), wd = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Jerusalem", weekday: "short" }).format(d), o = [];
  const ch = m === "Kislev" && n >= 25 ? n - 24 : m === "Tevet" && n <= 3 ? (() => { let k = 0, x = new Date(d); while (k < 9) { const [a, b] = hebDay(x); if (a === 25 && b === "Kislev") return k + 1; x = new Date(+x - 864e5); k++; } return 0; })() : 0;
  if (ch && ch <= 8) o.push("חנוכה שמח"); if (m === "Shevat" && n === 15) o.push("ט\"ו בשבט שמח"); if (/^Adar( II)?$/.test(m) && (n === 14 || n === 15)) o.push("פורים שמח"); if (m === "Iyar" && n === 18) o.push("ל\"ג בעומר שמח"); if (m === "Nisan" && n >= 7 && n <= 13) o.push("חג פסח כשר ושמח"); if (m === "Sivan" && n >= 2 && n <= 4) o.push("הכנה טובה לקבלת התורה"); if (m === "Tishri" && n >= 11 && n <= 13) o.push("חג סוכות שמח"); if (m === "Elul" && n > 1 && n < 29 || m === "Tishri" && n >= 3 && n <= 8) o.push("כתיבה וחתימה טובה");
  const rc = n === 1 && !["Tishri", ""].includes(m) ? m : n === 30 ? nx[1] : ""; if (rc) o.push(rc === "Av" ? "" : `חודש טוב, ראש חודש ${HM[rc] || ""}`);
  if (rc === "Elul") o.push("זמן אלול פורה ומוצלח"); if (rc === "Heshvan") o.push("זמן חורף מוצלח"); if (rc === "Iyar") o.push("זמן קיץ מוצלח");
  if (wd === "Fri") o.push("שבת שלום ומבורך"); if (wd === "Sun" && !o.length && !(m === "Av" && n <= 10) && !(m === "Tamuz" && n >= 17)) o.push("שבוע טוב ומבורך"); return o.filter(Boolean).join(" · ");
}
// מונה שעולה בעדינות עד המספר
function countUp() { if (matchMedia("(prefers-reduced-motion:reduce)").matches) return; $$("[data-up2]").forEach(e => { const n = +e.dataset.up2, t0 = performance.now(), f = t => { const p = Math.min(1, (t - t0) / 1100); e.textContent = Math.round(n * (1 - (1 - p) ** 3)); if (p < 1 && e.isConnected) requestAnimationFrame(f); }; if (n > 1) requestAnimationFrame(f); }); }
const counters = c => { const L = c ? [[c.insights, "תובנות"], [c.worked, "ניסיונות שהצליחו"], [c.helped, "פניות שנענו"], [c.wins, "הצלחות ששותפו"]].filter(x => +x[0] > 0) : []; return L.length > 0 && h`<section class="together" aria-label="עד היום, ביחד"><span>עד היום, ביחד</span>${L.map(([n, t]) => h`<div><b data-up2="${n}">${n}</b>${t}</div>`)}</section>`; };
const newsBar = N => N.length > 0 && h`<section class="news" aria-label="מה חדש במרחב"><b>מה חדש</b><a id="nw1" href="#/${N[0].link}">${N[0].body}</a>${N.length > 1 && h`<button class="lnk" id="nwp" aria-pressed="false">עצירה</button>`}</section>`;
function runNews(N) { if (N.length < 2 || !$("#nw1")) return; let i = 0, stop = false; $("#nwp").onclick = e => { stop = !stop; e.target.textContent = stop ? "המשך" : "עצירה"; e.target.setAttribute("aria-pressed", stop); }; poll(() => { const a = $("#nw1"); if (!a || stop || a.matches(":hover,:focus")) return; i = (i + 1) % N.length; a.textContent = N[i].body; a.href = "#/" + N[i].link; a.classList.remove("nin"); void a.offsetWidth; a.classList.add("nin"); }, 5000); }
// ===== שאלת השבוע והצלחות =====
const Q_IDEAS = ["מה הדבר הראשון שאתם עושים כשאתם נכנסים למוסד בבוקר?", "איזו שאלה פותחת אצלכם שיחה טובה עם איש צוות?", "מה הרגע הקטן השבוע שהזכיר לכם למה אתם בתפקיד?", "איזה הרגל קטן חוסך לכם הכי הרבה זמן?", "איך אתם מסיימים שיחה קשה עם הורים?", "מה הייתם אומרים למנהל בשנתו הראשונה?", "איזו התאמה פשוטה עשתה אצלכם הבדל גדול?", "איך אתם מראים לאיש צוות שראיתם את ההשקעה שלו?"];
async function weekQ() { const L = await q(sb.from("questions").select("*").lte("starts_on", today()).order("starts_on", { ascending: false }).order("created_at", { ascending: false }).limit(1)); const x = L[0]; return x && daysTo(x.starts_on) > -21 ? { x, A: await q(sb.from("answers").select("*").eq("question_id", x.id).order("created_at")) } : null; }
const qCard = (W, full) => { if (!W) return false; const me = W.A.find(a => a.profile_id === ME.id), O = W.A.filter(a => a !== me), S = full ? W.A : O.slice(-3); return h`<section class="card wq"><p class="eyebrow">שאלת השבוע</p><h2>${W.x.body}</h2><form class="row" id="wqf"><input name="b" maxlength="300" required class="grow" value="${me ? me.body : ""}" placeholder="עונים במשפט אחד" aria-label="התשובה שלי"><button class="btn gold">${me ? "עדכון" : "שליחה"}</button></form>${W.A.length > 0 && h`<ul class="ans">${S.map(a => h`<li><b>${nm(a.profile_id)}</b> ${a.body}${full && isStaff() && h` <button class="lnk" data-ad="${a.profile_id}">מחיקה</button>`}</li>`)}</ul>`}${!full && h`<p class="hint">${W.A.length === 0 ? "עוד לא ענו. אפשר להיות הראשון." : W.A.length === 1 ? "תשובה אחת." : `${W.A.length} תשובות.`} <a href="#/wins">לכל התשובות</a></p>`}</section>`; };
function bindQ(W, again) { const f = $("#wqf"); if (!f || !W) return; f.onsubmit = e => { e.preventDefault(); const b = f.b.value.trim(); if (!b) return; busy($("button", f), async () => { const me = W.A.find(a => a.profile_id === ME.id); if (me) await q(sb.from("answers").update({ body: b }).eq("question_id", W.x.id).eq("profile_id", ME.id)); else await q(sb.from("answers").insert({ question_id: W.x.id, profile_id: ME.id, body: b })); toast("תודה! התשובה נשמרה"); again(); }); }; }
const winItem = (w, C) => { const L = C.filter(c => c.win_id === w.id), me = L.some(c => c.profile_id === ME.id), own = w.profile_id === ME.id; return h`<li class="card win"><p class="pre pbody">${w.body}</p><div class="row"><span class="hint grow"><b>${nm(w.profile_id)}</b>${P[w.profile_id]?.institution && ` · ${P[w.profile_id].institution}`} · ${fmtDate(w.created_at)}</span>${(own || isStaff()) && h`<button class="lnk" data-wd="${w.id}">מחיקה</button>`}<button class="btn sm yk" data-wy="${w.id}" aria-pressed="${me}" ${new Raw(own ? "disabled" : "")}>יישר כוח${L.length > 0 && ` · ${L.length}`}</button></div></li>`; };
ROUTES.wins = async (v, a, live) => {
  let W, L, C, F; const load = async () => { [W, L, C, F] = await Promise.all([weekQ(), q(sb.from("wins").select("*").order("created_at", { ascending: false }).limit(100)), q(sb.from("win_cheers").select("*").limit(1000)), isStaff() ? q(sb.from("questions").select("*").order("starts_on", { ascending: false }).limit(20)) : []]); };
  await load(); if (!live()) return;
  const draw = () => {
    v.innerHTML = val(h`<h1>הצלחות ושאלת השבוע</h1>${W ? qCard(W, true) : h`<section class="card wq"><p class="eyebrow">שאלת השבוע</p><p>עוד לא פורסמה שאלה השבוע.</p></section>`}
      ${isStaff() && h`<details class="card"><summary><b>פרסום שאלה</b> <span class="cnt">פתוח למפקח ולמנהל המערכת</span></summary><form id="qf"><label>השאלה<input name="b" maxlength="200" required list="qi"></label><datalist id="qi">${Q_IDEAS.map(x => h`<option value="${x}"></option>`)}</datalist><label>מופיעה החל מ-<input name="d" type="date" value="${today()}" required></label><button class="btn main">פרסום</button></form><p class="hint">אפשר להכין כמה שאלות מראש, כל אחת עם התאריך שלה. הצעות מוכנות:</p><div class="row">${Q_IDEAS.filter(x => !F.some(y => y.body === x)).slice(0, 4).map(x => h`<button class="btn sm" data-qi="${x}">${x}</button>`)}</div>${F.length > 0 && h`<ul class="items plain">${F.map(x => h`<li><div><p>${x.body}</p><small>${fmtDate(x.starts_on)}${x.starts_on > today() ? " · ממתינה" : ""}</small></div><button class="lnk" data-qd="${x.id}">מחיקה</button></li>`)}</ul>`}</details>`}
      <section class="card"><h2>הצלחה קטנה מהשבוע</h2><p class="hint">דבר אחד שעבד אצלך, במשפט או שניים. ${T.texts.free_text_hint}</p><form id="wf"><textarea name="b" rows="2" maxlength="400" required aria-label="ההצלחה שלי"></textarea><div class="row end"><button class="btn main">שיתוף</button></div></form></section>
      ${L.length ? h`<ul class="items">${L.map(w => winItem(w, C))}</ul>` : h`<p class="empty">עוד לא שותפו הצלחות. אפשר לפתוח.</p>`}`);
    const again = async () => { await load(); if (live()) draw(); }; bindQ(W, again); bindWins(C, again);
    $("#wf").onsubmit = e => { e.preventDefault(); const b = e.target.b.value.trim(); if (b) busy($("button", e.target), async () => { await q(sb.from("wins").insert({ profile_id: ME.id, body: b })); toast("יישר כוח! ההצלחה שותפה"); await again(); }); };
    if ($("#qf")) $("#qf").onsubmit = e => { e.preventDefault(); const f = e.target, b = f.b.value.trim(); if (b) busy($("button", f), async () => { await q(sb.from("questions").insert({ body: b, starts_on: f.d.value })); toast("נשמר"); await again(); }); };
    $$("[data-qi]").forEach(b => b.onclick = () => { $("#qf").b.value = b.dataset.qi; $("#qf").b.focus(); });
    $$("[data-qd]").forEach(b => b.onclick = async () => { if (await ask("למחוק את השאלה ואת כל התשובות לה?", "מחיקה")) busy(b, async () => { await q(sb.from("questions").delete().eq("id", b.dataset.qd)); await again(); }); });
    $$("[data-ad]").forEach(b => b.onclick = async () => { if (await ask("למחוק את התשובה?", "מחיקה")) busy(b, async () => { await q(sb.from("answers").delete().eq("question_id", W.x.id).eq("profile_id", b.dataset.ad)); await again(); }); });
  };
  draw();
};
function bindWins(C, again) {
  $$("[data-wy]").forEach(b => b.onclick = () => busy(b, async () => { const id = b.dataset.wy, me = C.some(c => c.win_id === id && c.profile_id === ME.id); if (me) await q(sb.from("win_cheers").delete().eq("win_id", id).eq("profile_id", ME.id)); else await q(sb.from("win_cheers").insert({ win_id: id, profile_id: ME.id })); await again(); }));
  $$("[data-wd]").forEach(b => b.onclick = async () => { if (await ask("למחוק את השיתוף?", "מחיקה")) busy(b, async () => { await q(sb.from("wins").delete().eq("id", b.dataset.wd)); await again(); }); });
}
// מה שנטען לדף הבית. תקלה כאן אינה מפילה את הדף
async function livelyData() { const s = p => p.catch(e => { console.error("lively", e); return null; }); const [N, K, W, L] = await Promise.all([s(rpc("app_news")), s(rpc("app_counters")), s(weekQ()), s(q(sb.from("wins").select("*").order("created_at", { ascending: false }).limit(1)))]); const C = L && L.length ? await s(q(sb.from("win_cheers").select("*").eq("win_id", L[0].id))) : []; return { N: N || [], K: K && K[0], W, L: L || [], C: C || [] }; }
// ===== מסך פתיחה למקרן =====
ROUTES.welcome = async (v, [id], live) => {
  const up = await rpc("app_upcoming"), op = await q(sb.from("meetings").select("*").eq("status", "open").order("meeting_date")); if (!live()) return; const ms = [...op, ...up], m = ms.find(x => x.id === id) || ms[0];
  if (!m) { v.innerHTML = '<h1>מסך פתיחה</h1><p class="empty">אין מפגש קרוב. <a href="#/meetings/new">ליצירת מפגש</a></p>'; return; }
  const at = m.starts_at || (m.start_time ? new Date(`${m.meeting_date}T${m.start_time.slice(0, 5)}:00${tzOff(m.meeting_date)}`).toISOString() : null), say = T.avot[dayNo() % T.avot.length], g = calGreet();
  v.innerHTML = val(h`<div class="h-row noprint pbar"><p>${ms.length > 1 ? h`<select id="wm" aria-label="בחירת מפגש">${ms.map(x => h`<option value="${x.id}" ${new Raw(x.id === m.id ? "selected" : "")}>${x.title}</option>`)}</select>` : h`<span class="hint">מקרינים בזמן שהמנהלים נכנסים</span>`}</p><div class="row"><a class="btn" href="#/plenary">מסך מליאה</a><button class="btn main" id="fs">מסך מלא</button></div></div>
    <section class="proj welc"><img src="logo.webp" alt=""><p class="wl1">ברוכים הבאים</p><h1>${m.title}</h1><p class="wl3">${new Date(m.meeting_date + "T12:00:00").toLocaleDateString("he-IL", { weekday: "long" })}, ${fmtDate(m.meeting_date)}${m.place && " · " + m.place}${m.topic && " · " + m.topic}</p><div class="wrow"><div>${at && m.start_time && h`<div id="wcd">${cdBox({ ...m, starts_at: at })}</div><p class="wl2" id="wst" hidden>מתחילים</p>`}</div>${agendaView(m)}</div><p class="wl4">${say[1]} <small>(${say[0]})</small></p>${g && h`<p class="wl3">${g}</p>`}${creditBar()}</section>`);
  if ($("#wm")) $("#wm").onchange = e => location.hash = "#/welcome/" + e.target.value; $("#fs").onclick = () => document.documentElement.requestFullscreen?.().catch(() => toast("המסך המלא לא נפתח. אפשר ללחוץ F11", true));
  const fsc = () => document.body.classList.toggle("full", !!document.fullscreenElement); fsc(); document.addEventListener("fullscreenchange", fsc); leave = () => { document.removeEventListener("fullscreenchange", fsc); document.body.classList.remove("full"); };
  runCountdowns(); const st = () => { if (at && $("#wst")) { const z = Date.parse(at) <= Date.now(); $("#wst").hidden = !z; $("#wcd").hidden = z; } }; st(); poll(st, 1000);
};
const tzOff = d => { try { const p = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Jerusalem", timeZoneName: "longOffset" }).formatToParts(new Date(d + "T12:00:00Z")).find(x => x.type === "timeZoneName").value; return p.replace("GMT", "") || "+02:00"; } catch { return "+02:00"; } };
// ===== התקדמות הקבוצות במליאה, וחגיגה כשכולן סיימו =====
const progBar = D => { const n = D.L.filter(x => x.c.length).length, t = D.L.length; return t > 1 && h`<div class="prog ${n === t ? "all" : ""}" role="status"><span>${n === t ? "כל הקבוצות סיימו" : n === 0 ? "הקבוצות עובדות" : `${n === 1 ? "קבוצה אחת סיימה" : `${n} קבוצות סיימו`} מתוך ${t}`}</span><div>${D.L.map(x => h`<i class="${x.c.length ? "f" : ""}" title="${x.g}"></i>`)}</div></div>`; };
function celebrate(m, D) { const n = D.L.filter(x => x.c.length).length, k = "celeb:" + m.id; if (D.L.length < 2 || n < D.L.length || m.status !== "open" || store.get(k, 0)) return; store.set(k, 1); const b = document.createElement("div"); b.className = "celeb"; b.setAttribute("role", "status"); b.innerHTML = val(h`<div><p>כל הקבוצות סיימו</p><h1>יישר כוח!</h1><p>${D.L.reduce((a, x) => a + x.c.length, 0)} תובנות נולדו כאן היום</p></div>`); document.body.append(b); const off = () => b.remove(); b.onclick = off; setTimeout(off, 7000); }
// ===== קרדיט בראש האתר. הנוסח נשמר במסד, ומנהל המערכת עורך אותו בהגדרות =====
const creditBar = () => { const c = SET.credit; return c && (c.a || c.b) ? h`<p class="cred"><span>${c.a}</span>${c.b && h`<span class="cb">${c.b}</span>`}</p>` : false; };

// אישור הגעה, הצבעה חיה, ברכת פתיחה, סיור ראשון וסיכום שנה
// ===== אישור הגעה =====
const RSVP = { yes: "אגיע", maybe: "עוד לא בטוח", no: "לא אגיע" };
const rsvpBox = (m, E) => { const me = E.R.find(r => r.meeting_id === m.id && r.profile_id === ME.id), n = +(E.N.find(x => x.meeting_id === m.id) || {}).yes || 0, all = E.R.filter(r => r.meeting_id === m.id);
  const yes = n > 0 && h`<b>${n === 1 ? "מנהל אחד" : `${n} מנהלים`}</b> כבר ${n === 1 ? "אישר" : "אישרו"} הגעה`;
  return h`<div class="rsvp">${!isStaff() ? h`<p class="rn"><b>${me ? "התשובה שלך נרשמה" : "מגיעים?"}</b>${yes && h` · ${yes}`}</p><div class="row">${Object.entries(RSVP).map(([k, t]) => h`<button class="btn" data-rv="${k}" data-rm="${m.id}" aria-pressed="${!!me && me.answer === k}">${t}</button>`)}</div>` : h`<p class="rn">${all.length ? h`מגיעים: ${n} · לא בטוחים: ${all.filter(r => r.answer === "maybe").length} · לא מגיעים: ${all.filter(r => r.answer === "no").length}` : "עוד לא התקבלו תשובות"} · <a href="#/meetings/${m.id}">מי מגיע</a></p>`}</div>`; };
const bindRsvp = again => $$("[data-rv]").forEach(b => b.onclick = () => busy(b, async () => { await rpc("app_rsvp", { p_meeting: b.dataset.rm, p_answer: b.dataset.rv }); toast(b.dataset.rv === "yes" ? "מצוין, נתראה!" : "נרשם, תודה"); await again(); }));
// במסך המפגש, למפקח ולמנהל המערכת: השמות, ומי עוד לא ענה
async function rsvpCard(m) {
  const R = await q(sb.from("rsvps").select("*").eq("meeting_id", m.id)), gs = ME.groups.filter(g => g.active && g.kind === m.audience).map(g => g.id), mem = [...new Set(ME.members.filter(x => gs.includes(x.group_id)).map(x => x.profile_id))].filter(i => P[i]?.active), who = k => R.filter(r => r.answer === k && P[r.profile_id]?.active).map(r => r.profile_id), left = mem.filter(i => !R.some(r => r.profile_id === i));
  if (!R.length && !m.announced) return false;
  const row = (t, L) => h`<details><summary><b>${t}</b> <span class="cnt">${L.length}</span></summary><p>${L.map(nm).sort((a, b) => a.localeCompare(b, "he")).join(", ") || "אין"}</p></details>`;
  return h`<section class="card" id="rsc"><h2>מי מגיע</h2>${row("מגיעים", who("yes"))}${row("עוד לא בטוחים", who("maybe"))}${row("לא מגיעים", who("no"))}${row("עוד לא ענו", left)}${left.length > 0 && h`<button class="btn sm" id="cpl">העתקת רשימת מי שלא ענו</button>`}</section>`;
}
async function eventsData() { const s = p => p.catch(e => { console.error("events", e); return null; }); const [R, N, G, W] = await Promise.all([s(q(sb.from("rsvps").select("*"))), s(rpc("app_rsvp_counts")), s(q(sb.from("settings").select("value").eq("key", "greeting"))), VIEW ? [{}] : s(q(sb.from("welcomed").select("profile_id").eq("profile_id", ME.id)))]); return { R: R || [], N: N || [], G: G && G[0] ? G[0].value : null, first: !!W && !W.length }; }
// ===== ברכת פתיחה =====
const greetCard = G => G && G.body ? h`<section class="card grt"><p class="eyebrow">ברכת פתיחה</p><div class="grow"><p class="pre pbody">${G.body}</p></div>${(G.by || isStaff()) && h`<div class="gend">${G.by && h`<p class="sig">${G.by}</p>`}${isStaff() && h`<button class="lnk" id="ge">עריכה</button>`}</div>`}</section>` : isStaff() && h`<p class="note grt0">עוד לא נכתבה ברכת פתיחה לדף הבית. <button class="lnk" id="ge">לכתיבה</button> <small>(ההודעה הזאת גלויה רק למפקח ולמנהל המערכת)</small></p>`;
function bindGreet(G, again) { if (!$("#ge")) return; $("#ge").onclick = () => {
  const m = modal(h`<h2>ברכת פתיחה לדף הבית</h2><form><label>הברכה<textarea name="b" rows="7" maxlength="700">${G ? G.body : ""}</textarea></label><label>חתימה<input name="s" maxlength="80" value="${G ? G.by : nm(ME.id)}"></label><p class="hint">מוצגת לכל מי שמחובר. ${isAdmin() ? "אם הברכה בשם המפקח, מפרסמים רק נוסח שהוא אישר. " : ""}להסרה, מוחקים את הטקסט ושומרים.</p><div class="row end"><button type="button" class="btn" data-x>ביטול</button><button class="btn main">שמירה</button></div></form>`);
  $("form", m.el).onsubmit = e => { e.preventDefault(); const f = e.target; busy($(".main", f), async () => { await rpc("app_set_greeting", { p_body: f.b.value, p_by: f.s.value }); m.close(); toast(f.b.value.trim() ? "הברכה עלתה לדף הבית" : "הברכה הוסרה"); await again(); }); }; }; }
// ===== סיור: נבנה מהתפריט עצמו, ולכן כל אחד רואה את כל מה שפתוח לו. מוצג פעם אחת לכל אדם, ואחר כך לפי בקשה =====
const TOUR = { mine: "מה לקחתי מהמפגש, מה אני מנסה, אתגר למפגש הבא ועדכונים למייל", board: "מצב כל הקבוצות בזמן אמת, והודעה לכל החדרים", welcome: "ברוכים הבאים ושעון גדול, למקרן בזמן שנכנסים", plenary: "המסקנות של כל קבוצה, התקדמות והצבעה חיה", meetings: "מועד, מקום, סדר יום, מובילים, הקלטה ומי מגיע", reports: "מי נכח ומי נעדר, עם הדפסה", year: "נוכחות, תחומים, משוב, וסיכום שנה חגיגי להדפסה", practice: "חדר הקבוצה לניסיון, ושום דבר לא נשמר", past: "המסקנות של כל קבוצה, מכל מפגש", insights: "חיפוש בכל מה שהקבוצות סיכמו", meet: "כרטיס קצר על כל מנהל, ותודה אישית", help: "מבקשים עצה, או מציעים מהניסיון שלכם", wins: "משתפים דבר שעבד, ועונים על שאלה אחת", bank: "נקודות מוכנות לשיח, לפי תחומים", games: "משחק על מסך אחד, קלפים להדפסה ודף למנחה", usage: "מי נכנס, מתי, באילו דפים, וייצוא לאקסל", people: "הוספה, ייבוא מקובץ, קבוצות וקודי כניסה", settings: "קרדיט, שלבי הדיון, עלויות וגיבוי", ideas: "מה שהמשתמשים הציעו" };
function tour(next, save) {
  const it = (k, t, d, u) => h`<li>${icon(k)}<div>${u == null ? h`<b>${t}</b>` : h`<a href="#/${u}" data-go1>${t}</a>`}<span>${d}</span></div></li>`, grid = L => h`<ul class="trl">${L.filter(Boolean)}</ul>`, head = ME.head, st = isStaff();
  const G = NAVG().filter(g => g[0]).map(([t, L]) => h`<h2>${t}</h2>${grid([...L.map(([k, n]) => it(k, n, TOUR[k] || "", k)), t === "המפגש" && (st || head) && it("reports", "דף הדרכה למנהל חץ", "כל המהלך בעמוד אחד, להדפסה", "guide"), t === "ניהול" && it("mine", "צפייה בתור", "הכפתור למעלה: רואים את האתר כמו מפקח, מנהל חץ או מנהל")])}`);
  const S = [h`<h2>ברוך הבא, ${nm(ME.id)}</h2><p>כאן נפגשים המפקח ונבחרת המנהלים: מתכוננים למפגשים, מתייעצים, ושומרים את מה שעבד.</p><p>מה שכותבים כאן גלוי למי שמחובר לאתר. לכן כותבים בלי שמות של תלמידים, אנשי צוות או הורים, ובלי פרטים מזהים.</p><p class="hint">בסיור מופיע כל מה שפתוח לכם באתר. לחיצה על שם פותחת את הדף.</p>`,
    h`<h2>בדף הבית</h2>${grid([it("meetings", "המפגש הקרוב", st ? "שעון לאחור, סדר היום וכמה אישרו הגעה" : "שעון לאחור, סדר היום ואישור הגעה בלחיצה"), head && it("board", "כניסה לחדר הקבוצה", "מופיעה כשהמפגש נפתח: נוכחות, אתגר, הקלטה ומסקנות"), it("plenary", "הצבעה", "כשהיא נפתחת במליאה, בוחרים תובנה מהטלפון"), it("past", "מה קרה מאז?", "שבועיים אחרי המפגש, תזכורת על מה שלקחתם לנסות"), it("ideas", "משוב על המפגש", "שתי שאלות קצרות, גם בעילום שם"), it("wins", "שאלת השבוע והצלחות", "עונים במשפט, ולוחצים \"יישר כוח\""), it("insights", "מה חדש, תובנה ופתגם", "מתחלפים לאורך השבוע"), it("mine", "הדף שלי", TOUR.mine, "mine")])}`, ...G,
    h`<h2>${next ? "המפגש הקרוב" : "מתחילים"}</h2>${next ? h`<p><b>${next.title}</b><br>${new Date(next.meeting_date + "T12:00:00").toLocaleDateString("he-IL", { weekday: "long" })}, ${fmtDate(next.meeting_date)}${next.start_time && ` בשעה ${next.start_time.slice(0, 5)}`}${next.place && " · " + next.place}</p>${!st && h`<p>בדף הבית אפשר לאשר הגעה בלחיצה אחת.</p>`}` : h`<p>כשייקבע מועד למפגש, הוא יופיע בדף הבית עם שעון לאחור.</p>`}<p>רוצים לקבל עדכונים במייל? נרשמים ב"הדף שלי".</p><p class="hint">אפשר לראות את הסיור שוב בכל עת, מתחתית דף הבית.</p>`];
  let i = 0; const done = () => { if (save) q(sb.from("welcomed").insert({ profile_id: ME.id })).catch(e => console.error(e)); };
  const m = modal(h`<div id="tr"></div>`, { onclose: done, wide: true });
  const draw = () => { $("#tr").innerHTML = val(h`<div class="trb">${S[i]}</div><div class="row trf"><span class="trd" aria-label="מסך ${i + 1} מתוך ${S.length}">${S.map((x, k) => h`<i class="${k === i ? "on" : ""}"></i>`)}</span>${i > 0 && h`<button class="btn" id="tb">הקודם</button>`}${i < S.length - 1 && h`<button class="btn" id="ts">דילוג</button>`}<button class="btn main" id="tn">${i < S.length - 1 ? "הבא" : "יוצאים לדרך"}</button></div>`); if ($("#ts")) $("#ts").onclick = m.close; if ($("#tb")) $("#tb").onclick = () => { i--; draw(); }; $$("[data-go1]", m.el).forEach(b => b.onclick = () => setTimeout(m.close)); $("#tn").onclick = () => { if (++i < S.length) draw(); else m.close(); }; $("#tn").focus(); }; draw();
}
// ===== הצבעה חיה =====
const pollCard = L => { const T1 = L[0], me = L.some(x => x.mine); return h`<section class="card hero vt"><div><p class="eyebrow">הצבעה פתוחה עכשיו</p><h2>איזו תובנה אתם לוקחים?</h2><p>${me ? "ההצבעה שלך נקלטה. אפשר לשנות עד הסגירה." : T1.title}</p></div><a class="btn gold big" href="#/vote">${me ? "שינוי הבחירה" : "להצבעה"}</a></section>`; };
async function watchPoll(live) { const f = async () => { try { const L = await rpc("app_poll"), s = $("#pls"); if (!live() || !s) return; const x = L.length ? val(pollCard(L)) : ""; if (s.dataset.x !== x) { s.dataset.x = x; s.innerHTML = x; } } catch { } }; f(); poll(f, 8000); }
ROUTES.vote = async (v, a, live) => {
  let L = await rpc("app_poll"); if (!live()) return;
  const draw = () => { if (!L.length) { v.innerHTML = val(h`<h1>הצבעה</h1><p class="empty">אין כרגע הצבעה פתוחה. <a href="#/">לדף הבית</a></p>`); return; }
    const gs = [...new Set(L.map(x => x.group_name))], me = L.some(x => x.mine);
    v.innerHTML = val(h`<h1>איזו תובנה אתם לוקחים?</h1><p class="hint">${me ? "ההצבעה שלך נקלטה. אפשר לשנות עד הסגירה." : "בוחרים אחת."} על המסך מוצגים רק מספרים, בלי שמות.</p>${gs.map(g => h`<section class="card"><h2>${g}</h2><div class="vopts">${L.filter(x => x.group_name === g).map(x => h`<button data-vt="${x.conclusion_id}" aria-pressed="${x.mine}">${x.body}</button>`)}</div></section>`)}`);
    $$("[data-vt]").forEach(b => b.onclick = () => busy(b, async () => { try { await rpc("app_vote", { p_conclusion: b.dataset.vt }); toast("ההצבעה נקלטה"); } finally { L = await rpc("app_poll"); if (live()) draw(); } })); };
  draw(); poll(async () => { try { const n = await rpc("app_poll"); if (live() && JSON.stringify(n) !== JSON.stringify(L)) { L = n; draw(); } } catch { } }, 8000);
};
// השקופית האחרונה במסך המליאה
const voteSlide = (m, V, can) => { const n = V.reduce((s, x) => s + +x.n, 0), mx = V.length ? +V[0].n : 0, op = V.length && V[0].is_open && m.status === "open"; return h`<div class="pc vs"><h1>${V.length && !op ? "התובנות שנבחרו" : "איזו תובנה אתם לוקחים?"}</h1>${!V.length ? h`<p class="wait">${m.status !== "open" ? "לא התקיימה הצבעה במפגש הזה" : can ? "כל אחד בוחר מהטלפון תובנה אחת, והתוצאות עולות כאן" : "אפשר לפתוח הצבעה אחרי שיש שתי מסקנות מאושרות"}</p>` : h`${op && h`<p class="ld">נכנסים מהטלפון ל-<b dir="ltr">${location.host}</b>, ובדף הבית לוחצים "להצבעה"</p>`}${n ? h`<div class="vbars">${V.filter(x => +x.n).slice(0, 5).map((x, k) => h`<div class="${!op && +x.n === mx ? "win1" : ""}"><p>${x.body} <small>${x.group_name}</small></p><div><i style="width:${x.n / mx * 100}%"></i><b>${x.n}</b></div></div>`)}</div>` : h`<p class="wait">מחכים להצבעה הראשונה</p>`}<p class="ld">${n === 1 ? "הצביע מנהל אחד" : `הצביעו ${n}`}</p>`}${m.status === "open" && h`<button class="btn gold noprint" id="vtg" ${new Raw(can || op ? "" : "disabled")}>${op ? "סגירת ההצבעה" : V.length ? "פתיחה מחדש" : "פתיחת ההצבעה"}</button>`}</div>`; };
// ===== סיכום שנה חגיגי, עמוד אחד להדפסה =====
const hebYear = d => { try { const n = +new Intl.DateTimeFormat("en-u-ca-hebrew", { year: "numeric" }).formatToParts(d).find(p => /year/i.test(p.type)).value % 1000; let r = n, s = ""; for (const [k, l] of [[400, "ת"], [300, "ש"], [200, "ר"], [100, "ק"]]) while (r >= k) { s += l; r -= k; } if (r === 15 || r === 16) { s += r === 15 ? "טו" : "טז"; r = 0; } if (r >= 10) { s += "יכלמנסעפצ"[Math.floor(r / 10) - 1]; r %= 10; } if (r) s += "אבגדהוזחט"[r - 1]; return s.slice(0, -1) + '"' + s.slice(-1); } catch { return ""; } };
ROUTES.summary = async (v, [y], live) => {
  const t = today(), cy = +t.slice(0, 4) - (t.slice(5) < "09-01" ? 1 : 0), Y = /^\d{4}$/.test(y || "") ? +y : cy, from = `${Y}-09-01`, to = `${Y + 1}-08-31`, inY = d => d >= from && d <= to, day = x => String(x || "").slice(0, 10);
  const all = async f => { const o = []; for (let p = 0; ; p += 1000) { const d = await q(f().range(p, p + 999)); o.push(...d); if (d.length < 1000) return o; } };
  const [ms, ss, at, ch, cn, cm, wn, hp] = await Promise.all([q(sb.from("meetings").select("id,title,meeting_date,topic").eq("kind", "regular").neq("status", "draft").order("meeting_date")), all(() => sb.from("sessions").select("id,meeting_id,group_id").order("id")), all(() => sb.from("attendance").select("id,session_id,profile_id,present").eq("present", true).order("id")), all(() => sb.from("challenges").select("id,session_id").order("id")), all(() => sb.from("conclusions").select("id,session_id,body").eq("status", "approved").order("id")), all(() => sb.from("commitments").select("id,conclusion_id,result").order("id")), all(() => sb.from("wins").select("id,body,created_at").order("created_at", { ascending: false })), all(() => sb.from("help_replies").select("post_id,created_at").order("created_at"))]);
  const M = ms.filter(m => inY(m.meeting_date)), S = Object.fromEntries(ss.filter(s => M.some(m => m.id === s.meeting_id)).map(s => [s.id, s])), top = (await Promise.all(M.slice(-12).map(m => rpc("app_poll_results", { p_meeting: m.id }).then(r => r[0] && +r[0].n ? { m, ...r[0] } : null).catch(() => null)))).filter(Boolean); if (!live()) return;
  const C = cn.filter(c => S[c.session_id]), ok = c => cm.filter(x => x.conclusion_id === c.id && x.result === "worked").length, wk = C.map(c => ({ c, n: ok(c) })).filter(x => x.n).sort((x, y) => y.n - x.n), W = wn.filter(w => inY(day(w.created_at))), gn = c => (ME.groups.find(g => g.id === S[c.session_id].group_id) || {}).name;
  const N = [[M.length, "מפגשים"], [new Set(at.filter(x => S[x.session_id] && x.profile_id).map(x => x.profile_id)).size, "מנהלים השתתפו"], [ch.filter(x => S[x.session_id]).length, "אתגרים נדונו"], [C.length, "תובנות אושרו"], [wk.reduce((s, x) => s + x.n, 0), "ניסיונות הצליחו"], [new Set(hp.filter(r => inY(day(r.created_at))).map(r => r.post_id)).size, "פניות נענו"], [W.length, "הצלחות שותפו"]].filter(x => x[0]);
  v.innerHTML = val(h`<div class="row noprint"><a href="#/year">למבט השנתי</a><span class="grow"></span>${Y > 2026 && h`<a class="btn sm" href="#/summary/${Y - 1}">השנה הקודמת</a>`}${Y < cy && h`<a class="btn sm" href="#/summary/${Y + 1}">השנה הבאה</a>`}<button class="btn main" data-print>הדפסה</button></div>
    <article class="card sheet ysum"><header><img src="logo.webp" alt=""><p>סיכום שנת ${hebYear(new Date(Y, 11, 1))}</p><h1>${T.site.name}</h1></header>
    ${!N.length ? h`<p class="empty">הסיכום יתמלא אחרי המפגש הראשון של השנה.</p>` : h`<div class="ynums">${N.map(([n, t]) => h`<div><b>${n}</b>${t}</div>`)}</div>
    ${wk.length > 0 && h`<section><h2>מה עבד בשטח</h2><ul>${wk.slice(0, 5).map(x => h`<li>${x.c.body} <small>${gn(x.c)}</small></li>`)}</ul></section>`}
    ${top.length > 0 && h`<section><h2>התובנות שהמליאה בחרה</h2><ul>${top.slice(-5).map(x => h`<li>${x.body} <small>${x.m.title}</small></li>`)}</ul></section>`}
    ${W.length > 0 && h`<section><h2>הצלחות קטנות מהדרך</h2><ul>${W.slice(0, 5).map(w => h`<li>${w.body}</li>`)}</ul></section>`}
    ${M.some(m => m.topic) && h`<section><h2>על מה דיברנו</h2><p>${M.map(m => m.topic).filter(Boolean).join(" · ")}</p></section>`}`}<footer><p>יישר כוח לכל השותפים</p>${creditBar()}</footer></article>`);
};

// הכירו את המנהלים, תודה אישית, ותזכורת "מה קרה מאז?"
const thankDlg = (to, after) => { const m = modal(h`<h2>תודה אישית ל${nm(to)}</h2><form data-nolog><label>על מה התודה?<textarea name="b" rows="4" maxlength="400" required placeholder="למשל: העצה שלך על ישיבת הצוות עזרה לי מאוד"></textarea></label><p class="hint">באתר התודה מוצגת רק לך ולמקבל. ${T.texts.free_text_hint}</p><div class="row end"><button type="button" class="btn" data-x>ביטול</button><button class="btn main">שליחה</button></div></form>`);
  $("form", m.el).onsubmit = e => { e.preventDefault(); const f = e.target, b = f.b.value.trim(); if (b) busy($(".main", f), async () => { await q(sb.from("thanks").insert({ from_id: ME.id, to_id: to, body: b })); m.close(); toast("התודה נשלחה"); if (after) await after(); }); }; };
document.addEventListener("click", e => { const b = e.target.closest("[data-thank]"); if (b) thankDlg(b.dataset.thank, thankDlg.after); });
// מה שמחכה לי בדף הבית: תודות שעוד לא נקראו, ומסקנות שלקחתי לפני שבועיים ויותר, או שהמועד שלהן הגיע
async function meetData() {
  if (VIEW) return { Th: [], Cm: [], card: true }; const s = p => p.catch(e => { console.error("meet", e); return null; });
  const [Th, Cm, C] = await Promise.all([s(q(sb.from("thanks").select("*").eq("to_id", ME.id).is("seen_at", null).order("created_at").limit(5))), s(q(sb.from("commitments").select("id,due,conclusions(body,sessions(meetings(title,meeting_date)))").eq("profile_id", ME.id).is("result", null).limit(200))), s(q(sb.from("cards").select("profile_id").eq("profile_id", ME.id)))]);
  const due = x => { const m = x.conclusions?.sessions?.meetings; return m ? x.due ? daysTo(x.due) <= 0 : daysTo(m.meeting_date) <= -14 : false; };
  return { Th: Th || [], Cm: (Cm || []).filter(due), card: !C || C.length > 0 };
}
const meetHome = M => h`${M.Th.map(t => h`<section class="card thx"><p class="eyebrow">קיבלת תודה</p><p class="pre pbody">${t.body}</p><div class="row"><b class="grow">${nm(t.from_id)}</b><button class="btn sm" data-ts="${t.id}">קראתי</button></div></section>`)}${M.Cm.slice(0, 1).map(x => h`<section class="card since"><p class="eyebrow">מה קרה מאז?</p><h2>${x.conclusions.body}</h2><p class="hint">לקחת על עצמך לנסות את זה ב${x.conclusions.sessions.meetings.title}, ${fmtDate(x.conclusions.sessions.meetings.meeting_date)}.${M.Cm.length > 1 && ` יש עוד ${M.Cm.length === 2 ? "אחת" : M.Cm.length - 1}, והיא תופיע אחרי התשובה.`}</p><div class="row">${Object.entries(RES).map(([k, t]) => h`<button class="btn" data-sr="${x.id}" data-v="${k}">${t}</button>`)}<button class="lnk" data-sz="${x.id}">עוד לא ניסיתי, להזכיר בעוד שבוע</button></div></section>`)}`;
function bindMeet(again) {
  $$("[data-ts]").forEach(b => b.onclick = () => busy(b, async () => { await q(sb.from("thanks").update({ seen_at: new Date().toISOString() }).eq("id", b.dataset.ts)); await again(); }));
  $$("[data-sr]").forEach(b => b.onclick = () => busy(b, async () => { await q(sb.from("commitments").update({ result: b.dataset.v }).eq("id", b.dataset.sr)); toast(b.dataset.v === "worked" ? "יישר כוח! אפשר לשתף גם בהצלחות" : "נרשם, תודה. שווה לספר על זה במפגש הבא"); await again(); }));
  $$("[data-sz]").forEach(b => b.onclick = () => busy(b, async () => { const d = new Date(Date.parse(today() + "T12:00:00Z") + 7 * 864e5).toISOString().slice(0, 10); await q(sb.from("commitments").update({ due: d }).eq("id", b.dataset.sz)); toast("נזכיר בעוד שבוע"); await again(); }));
}
ROUTES.meet = async (v, a, live) => {
  let C, Ph, Th, dom = "", s = ""; const load = async () => { [C, Ph, Th] = await Promise.all([q(sb.from("cards").select("*").limit(1000)), rpc("app_card_phones"), VIEW ? [] : q(sb.from("thanks").select("*").order("created_at", { ascending: false }).limit(100))]); C = C.filter(c => P[c.profile_id]?.active).sort((x, y) => nm(x.profile_id).localeCompare(nm(y.profile_id), "he")); };
  await load(); if (!live()) return; const doms = Object.keys(T.bank), again = async () => { await load(); if (live()) draw(); }; thankDlg.after = again; leave = () => { thankDlg.after = null; };
  const more = () => [...new Set(C.flatMap(c => c.domains))].filter(d => !doms.includes(d)).sort((x, y) => x.localeCompare(y, "he")), box = (d, on) => h`<label class="dchip"><input type="checkbox" name="d" value="${d}" ${new Raw(on ? "checked" : "")}><span>${d}</span></label>`;
  const card = c => { const p = P[c.profile_id], ph = Ph.find(x => x.profile_id === c.profile_id), own = c.profile_id === ME.id; return h`<section class="card mc"><h3>${nm(c.profile_id)}</h3><p class="hint">${[p.institution, p.city].filter(Boolean).join(", ")}</p>${c.about && h`<p class="pre">${c.about}</p>`}${c.strong && h`<p><b>החוזק שלי:</b> ${c.strong}</p>`}${c.domains.length > 0 && h`<p class="mds"><b>אפשר להתייעץ איתי על:</b> ${c.domains.map(d => h`<span class="badge">${d}</span> `)}</p>`}<div class="row">${ph && h`<a href="tel:${ph.phone}" dir="ltr">${ph.phone}</a>`}<span class="grow"></span>${own ? h`<button class="btn sm" id="me1">עריכה</button>` : h`<button class="btn sm" data-thank="${c.profile_id}">שליחת תודה</button>`}${!own && isStaff() && h`<button class="lnk" data-cdel="${c.profile_id}">מחיקה</button>`}</div></section>`; };
  const list = () => { const S = C.filter(c => (!dom || c.domains.includes(dom)) && (!s || [nm(c.profile_id), P[c.profile_id].institution, P[c.profile_id].city, c.about, c.strong].join(" ").includes(s))); $("#ml").innerHTML = val(S.length ? h`<div class="mgrid">${S.map(card)}</div>` : h`<p class="empty">${C.length ? "לא נמצא מנהל מתאים." : "עוד לא מולאו כרטיסים. אפשר להיות הראשון."}</p>`); if ($("#me1")) $("#me1").onclick = edit;
    $$("[data-cdel]").forEach(b => b.onclick = async () => { if (await ask("למחוק את הכרטיס?", "מחיקה")) busy(b, async () => { await q(sb.from("cards").delete().eq("profile_id", b.dataset.cdel)); await again(); }); }); };
  const edit = () => { const c = C.find(x => x.profile_id === ME.id) || { about: "", strong: "", domains: [], show_phone: false }, had = C.some(x => x.profile_id === ME.id), D = [...new Set([...doms, ...c.domains])];
    const m = modal(h`<h2>הכרטיס שלי</h2><form><label>על עצמי ועל המוסד, במשפט או שניים<textarea name="about" rows="3" maxlength="300">${c.about}</textarea></label><label>במה החוזק שלי?<input name="strong" maxlength="200" value="${c.strong}"></label><fieldset class="bare"><legend>אפשר להתייעץ איתי על</legend><div class="chips" id="cps">${D.map(d => box(d, c.domains.includes(d)))}</div><div class="row addd"><input id="dn" class="grow" maxlength="40" list="dl0" placeholder="תחום נוסף, במילים שלך" aria-label="תחום נוסף"><datalist id="dl0">${more().filter(d => !D.includes(d)).map(d => h`<option value="${d}"></option>`)}</datalist><button type="button" class="btn" id="da">הוספה</button></div></fieldset><label class="chk blk"><input type="checkbox" name="ph" ${new Raw(c.show_phone ? "checked" : "")}> להציג את מספר הטלפון שלי</label><p class="hint">כל מי שמחובר למרחב רואה את הכרטיס. ${T.texts.free_text_hint}</p><div class="row end">${had && h`<button type="button" class="lnk" id="cdel">מחיקת הכרטיס</button>`}<button type="button" class="btn" data-x>ביטול</button><button class="btn main">שמירה</button></div></form>`, { wide: true });
    const add = () => { const d = $("#dn").value.trim().replace(/\s+/g, " "); if (!d) return true; const old = $$("[name=d]", m.el).find(x => x.value === d); if (!old && $$("[name=d]:checked", m.el).length >= 10) { toast("אפשר לבחור עד 10 תחומים", true); return false; } if (old) old.checked = true; else $("#cps").insertAdjacentHTML("beforeend", val(box(d, true))); $("#dn").value = ""; $("#dn").focus(); return true; };
    $("#da").onclick = add; $("#dn").onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); add(); } };
    $("form", m.el).onsubmit = e => { e.preventDefault(); if (!add()) return; if ($$("[name=d]:checked", m.el).length > 10) return toast("אפשר לבחור עד 10 תחומים", true); const f = e.target, row = { profile_id: ME.id, about: f.about.value.trim(), strong: f.strong.value.trim(), domains: $$("[name=d]:checked", f).map(x => x.value), show_phone: f.ph.checked, updated_at: new Date().toISOString() }; if (!row.about && !row.strong && !row.domains.length) return toast("כדאי למלא לפחות שורה אחת", true); busy($(".main", f), async () => { await q(sb.from("cards").upsert(row)); m.close(); toast("הכרטיס נשמר"); await again(); }); };
    if ($("#cdel")) $("#cdel").onclick = e => busy(e.target, async () => { await q(sb.from("cards").delete().eq("profile_id", ME.id)); m.close(); toast("הכרטיס נמחק"); await again(); }); };
  const draw = () => { const G = Th.filter(t => t.to_id === ME.id), O = Th.filter(t => t.from_id === ME.id), li = (t, w) => h`<li><div><p class="pre">${t.body}</p><small>${nm(w)} · ${fmtDate(t.created_at)}</small></div><button class="lnk" data-td="${t.id}">מחיקה</button></li>`, ppl = Object.values(P).filter(p => p.active && p.id !== ME.id && p.id !== VIEWER).sort((x, y) => nm(x.id).localeCompare(nm(y.id), "he"));
    v.innerHTML = val(h`<div class="h-row"><h1>הכירו את המנהלים</h1><button class="btn main" id="mn1">${C.some(c => c.profile_id === ME.id) ? "עריכת הכרטיס שלי" : "מילוי הכרטיס שלי"}</button></div><p class="instr">מי נמצא איתנו, במה הוא חזק ובמה אפשר להתייעץ איתו.</p>
      <div class="row mfl"><input id="ms" class="grow" placeholder="חיפוש לפי שם, מוסד או יישוב" aria-label="חיפוש" value="${s}"><select id="md" aria-label="תחום"><option value="">כל התחומים</option>${[...doms, ...more()].map(d => h`<option ${new Raw(d === dom ? "selected" : "")}>${d}</option>`)}</select></div><div id="ml"></div>
      <section class="card"><h2>תודה אישית</h2><p>מנהל עזר לך? שתי מילים טובות מגיעות אליו ישר לדף הבית.</p><form class="row" id="tf"><select name="to" class="grow" required aria-label="למי"><option value="">למי?</option>${ppl.map(p => h`<option value="${p.id}">${nm(p.id)}${p.institution && ` · ${p.institution}`}</option>`)}</select><button class="btn gold">כתיבת תודה</button></form>${G.length > 0 && h`<h3>תודות שקיבלתי</h3><ul class="items plain">${G.map(t => li(t, t.from_id))}</ul>`}${O.length > 0 && h`<details><summary><b>תודות ששלחתי</b> <span class="cnt">${O.length}</span></summary><ul class="items plain">${O.map(t => li(t, t.to_id))}</ul></details>`}</section>`);
    $("#mn1").onclick = edit; $("#ms").oninput = e => { s = e.target.value.trim(); list(); }; $("#md").onchange = e => { dom = e.target.value; list(); }; $("#tf").onsubmit = e => { e.preventDefault(); thankDlg(e.target.to.value, again); };
    $$("[data-td]").forEach(b => b.onclick = async () => { if (await ask("למחוק את התודה? היא תימחק גם אצל הצד השני.", "מחיקה")) busy(b, async () => { await q(sb.from("thanks").delete().eq("id", b.dataset.td)); await again(); }); }); list(); };
  draw();
};

// חדר הסדנאות: נוכחות, הקלטה ומסקנות בלבד. שאר האתר נמצא ב"בית המנהלים"
const WST = { draft: "מתוכננת", open: "פתוחה עכשיו", closed: "הסתיימה" }, SST = { pending: "עוד לא התחילה", active: "השיחה מתקיימת", concluding: "כותבים מסקנות", done: "המסקנות אושרו" };
const wBadge = s => h`<span class="badge b-${s}">${WST[s]}</span>`, back = (u, t) => h`<p class="wback noprint"><a href="#/${u}">${t}</a></p>`;
const wWhen = m => [new Date(m.meeting_date + "T12:00:00").toLocaleDateString("he-IL", { weekday: "long" }), fmtDate(m.meeting_date)].join(", ") + (m.start_time ? ` בשעה ${m.start_time.slice(0, 5)}` : "") + (m.place ? " · " + m.place : "");
const wPeople = n => n === 1 ? "נוכח אחד" : `${n} נוכחים`;
const mayEnter = () => isAdmin() || (isStaff() && SITE().insp);
function frontPage(v) {
  v.innerHTML = val(h`<header class="hello center"><h1>${greet()}, ${nm(ME.id)}</h1><p>${hebDate()}</p></header>
    <div class="doors"><a class="door main" href="#/work">${icon("people")}<b>חדר הסדנאות</b><span>נוכחות, הקלטה ומסקנות</span></a><a class="door" href="#/home">${icon("")}<b>בית המנהלים</b><span>ידע, שיתוף וכלים לעבודה</span></a></div>`);
}
ROUTES.work = async (v, [id], live) => {
  if (id && isStaff()) return workOne(v, id, live);
  const [ms, ss, ups] = await Promise.all([q(sb.from("meetings").select("*").order("meeting_date", { ascending: false }).limit(60)), q(sb.from("sessions").select("id,meeting_id,group_id,leader_id,status")), rpc("app_upcoming")]);
  const can = isStaff() || ME.head, my = ME.members.filter(m => m.profile_id === ME.id).map(m => m.group_id), L = isStaff() ? ms : ms.filter(m => m.status !== "draft"), ids = ss.filter(s => L.some(m => m.id === s.meeting_id) && (isStaff() || my.includes(s.group_id))).map(s => s.id);
  const [at, cs] = ids.length ? await Promise.all([can ? q(sb.from("attendance").select("session_id,present").in("session_id", ids).eq("present", true).limit(10000)) : [], isStaff() ? [] : q(sb.from("conclusions").select("session_id,body,position").in("session_id", ids).eq("status", "approved").order("position"))]) : [[], []]; if (!live()) return;
  const mine = ms.filter(m => m.status === "open").flatMap(m => ss.filter(s => s.meeting_id === m.id && leads(s)).map(s => ({ m, s }))), gn = i => ME.groups.find(g => g.id === i)?.name || "", next = ups[0], rest = L.filter(m => isStaff() || !mine.some(x => x.m.id === m.id));
  const row = m => { const S = ss.filter(s => s.meeting_id === m.id && ids.includes(s.id)), n = at.filter(x => S.some(s => s.id === x.session_id)).length, d = S.filter(s => s.status === "done").length, C = cs.filter(c => S.some(s => s.id === c.session_id));
    const sub = h`<small>${wWhen(m)}</small>${can && m.status !== "draft" && h`<small>${n > 0 ? wPeople(n) : "עוד לא סומנה נוכחות"}${isStaff() && ` · ${d} מתוך ${S.length} קבוצות אישרו מסקנות`}</small>`}`;
    return isStaff() ? h`<li><a class="card wk" href="#/work/${m.id}"><div><h3>${meetTitle(m)}</h3>${sub}</div>${wBadge(m.status)}</a></li>` : h`<li class="card"><div class="wk"><div><h3>${meetTitle(m)}</h3>${sub}</div>${wBadge(m.status)}</div>${C.length > 0 && h`<h4>מה הסקנו</h4><ol class="concl">${C.map(c => h`<li>${c.body}</li>`)}</ol>`}</li>`; };
  v.innerHTML = val(h`${hasHome() && back("", "למסך הפתיחה")}<div class="h-row"><h1>חדר הסדנאות</h1>${isStaff() && h`<a class="btn main" href="#/meetings/new">סדנה חדשה</a>`}</div>
    ${mine.map(({ m, s }) => h`<section class="card hero"><div><p class="eyebrow">${m.title} · ${fmtDate(m.meeting_date)}</p><h2>${gn(s.group_id)}</h2><p>${SST[s.status]}</p></div><a class="btn gold big" href="#/room/${s.id}">${s.status === "done" ? "למסקנות" : "כניסה לחדר"}</a></section>`)}
    ${!mine.length && !isStaff() && !L.some(m => m.status === "open") && h`<section class="card center wnext">${next ? h`<p class="eyebrow">הסדנה הבאה</p><h2>${next.title}</h2><p>${wWhen(next)}</p>${ME.head && h`<p class="hint">החדר ייפתח כאן ביום הסדנה.</p>`}` : h`<h2>אין כרגע סדנה פתוחה</h2><p>כשתיפתח סדנה, היא תופיע כאן.</p>`}</section>`}
    ${rest.length > 0 ? h`${!isStaff() && h`<h2>${mine.length ? "סדנאות קודמות" : "סדנאות"}</h2>`}<ul class="items wl">${rest.map(row)}</ul>` : isStaff() && !L.length && h`<p class="empty">עוד אין סדנאות.</p>`}
    ${can && h`<p class="center wlinks"><a href="#/practice">התנסות בחדר, בלי לשמור</a><a href="#/reports">דוח נוכחות</a></p>`}`);
};
async function workOne(v, id, live) {
  const m = await q(sb.from("meetings").select("*").eq("id", id).maybeSingle()); if (!live()) return;
  if (!m) { v.innerHTML = val(h`${back("work", "לכל הסדנאות")}<p class="empty">הסדנה לא נמצאה.</p>`); return; }
  v.innerHTML = val(h`${back("work", "לכל הסדנאות")}<div class="h-row"><div><h1>${meetTitle(m)}</h1><p>${wWhen(m)}</p></div>${wBadge(m.status)}</div>
    <div class="row wact">${m.status === "draft" ? h`<button class="btn gold big" data-go="open">פתיחת הסדנה</button>` : m.status === "open" ? h`<button class="btn" data-go="closed">סגירת הסדנה</button>` : isAdmin() && h`<button class="btn" data-go="open">פתיחה מחדש</button>`}<a class="btn" href="#/meetings/${id}">פרטים ועריכה</a>${m.status !== "draft" && h`<a class="btn" href="#/report/${id}">סיכום להדפסה</a>`}${isAdmin() && h`<button class="btn danger" id="wdel">מחיקה</button>`}</div>
    <p class="hint">${m.recording_enabled ? m.status === "open" ? mayEnter() ? "ההקלטה מתחילה בתוך החדר. בחרו קבוצה למטה ולחצו \"כניסה לחדר והקלטה\"." : "ההקלטה מתחילה בתוך החדר, אצל מנהל החץ שמוביל את הקבוצה." : m.status === "closed" ? "" : "אחרי פתיחת הסדנה, ההקלטה מתחילה בתוך החדר של כל קבוצה." : "ההקלטה כבויה בסדנה הזו. אפשר להפעיל אותה בפרטים ועריכה."}${""}</p><div id="wg"></div>`);
  let ss = [];
  const f = async () => {
    ss = await q(sb.from("sessions").select("id,group_id,leader_id,status,recording_status").eq("meeting_id", id)); const ids = ss.map(s => s.id);
    const [at, cs] = ids.length ? await Promise.all([q(sb.from("attendance").select("session_id,profile_id,guest_name,present").in("session_id", ids).limit(5000)), q(sb.from("conclusions").select("session_id,body,position").in("session_id", ids).eq("status", "approved").order("position"))]) : [[], []]; if (!live()) return;
    const pos = s => ME.groups.findIndex(g => g.id === s.group_id), who = (s, p) => at.filter(a => a.session_id === s.id && a.present === p).map(a => a.guest_name || nm(a.profile_id)).filter(Boolean);
    $("#wg").innerHTML = val(ss.sort((a, b) => pos(a) - pos(b)).map(s => { const y = who(s, true), n = who(s, false), C = cs.filter(c => c.session_id === s.id); return h`<section class="card wgr"><div class="h-row"><div><h2>${ME.groups[pos(s)]?.name}</h2><small>${s.leader_id ? "מנהל חץ: " + nm(s.leader_id) : "עוד לא נקבע מוביל"}</small></div>${m.status !== "draft" && h`<span class="badge">${SST[s.status]}</span>`}</div>
      ${m.status !== "draft" && h`${y.length > 0 && h`<p><b>נכחו ${y.length}:</b> ${y.join(", ")}</p>`}${n.length > 0 && h`<p class="hint"><b>נעדרו ${n.length}:</b> ${n.join(", ")}</p>`}${C.length > 0 && h`<h3>מסקנות</h3><ol class="concl">${C.map(c => h`<li>${c.body}</li>`)}</ol>`}<div class="row">${m.status === "open" && (leads(s) || mayEnter()) && h`<button class="btn main" data-in="${s.id}">${s.status === "done" ? "למסקנות" : m.recording_enabled ? "כניסה לחדר והקלטה" : "כניסה לחדר"}</button>`}${s.recording_status !== "none" && h`<button class="btn sm" data-wt="${s.id}" data-tn="${ME.groups[pos(s)]?.name}">הצגת התמלול</button>`}</div>`}</section>`; }));
    // מנהל המערכת, ובתקופת הניסויים גם המפקח, נכנסים לכל חדר. מי שאינו המוביל נקבע כמוביל אחרי אישור
    $$("[data-in]").forEach(b => b.onclick = () => busy(b, async () => { const s = ss.find(x => x.id === b.dataset.in), g = ME.groups[pos(s)]?.name;
      if (!leads(s)) { if (s.leader_id && !await ask(`${nm(s.leader_id)} מוביל את ${g}. להחליף אותו בך ולהיכנס לחדר? הוא לא יוכל להפעיל את החדר, עד ${isAdmin() ? "שתקבע" : "שמנהל המערכת יקבע"} אותו שוב בפרטי הסדנה.${s.recording_status === "recording" ? " שימו לב: בחדר הזה מתקיימת עכשיו הקלטה, והכניסה תפריע לה." : ""}`, "החלפה וכניסה")) return; await rpc("app_enter_session", { p_session: s.id }); }
      location.hash = "#/room/" + s.id; }));
    $$("[data-wt]").forEach(b => b.onclick = () => busy(b, () => showTranscript(b.dataset.wt, b.dataset.tn)));
  };
  await f(); if (!live()) return; if (m.status === "open") poll(() => f().catch(e => console.error(e)), T.limits.live_board_refresh_seconds * 1000);
  if ($("#wdel")) $("#wdel").onclick = e => busy(e.target, async () => {
    if (m.status === "open") return toast(ERR.close_before_delete, true);
    const has = ss.some(s => s.status !== "pending" || s.recording_status !== "none");
    if (!await ask(`למחוק לצמיתות את "${m.title}"? ${has ? "יימחקו גם הנוכחות, התמלולים, המסקנות וההקלטות של כל הקבוצות." : "לא התקיימה בה עדיין שיחה."} אי אפשר לשחזר.`, "מחיקה לצמיתות")) return;
    if (has && !await ask("בטוח? יש בסדנה הזו תוכן שנשמר.", "כן, למחוק")) return;
    const had = await rpc("app_delete_meeting", { p_meeting: id }); if (had) fn({ action: "cleanup" }, "discussion-ai").catch(x => console.error(x)); toast("הסדנה נמחקה"); location.hash = "#/work"; });
  $$("[data-go]").forEach(b => b.onclick = () => busy(b, async () => { const s = b.dataset.go, nol = ss.filter(x => !x.leader_id).length, early = daysTo(m.meeting_date);
    if (!await ask(s === "closed" ? "לסגור את הסדנה? הנוכחות והמסקנות יינעלו." : m.status === "closed" ? "לפתוח מחדש? אפשר יהיה שוב לתקן נוכחות ומסקנות." : `לפתוח את הסדנה עכשיו?${early > 0 ? ` המועד שנקבע הוא ${inDays(early)}, ואי אפשר לחזור ממצב פתוח למתוכנן.` : ""}${nol ? ` ב-${nol} קבוצות עוד לא נקבע מוביל.` : ""}`, s === "closed" ? "סגירה" : "פתיחה")) return;
    await q(sb.from("meetings").update({ status: s }).eq("id", id)); if (s === "closed" && isAdmin() && await ask("הסדנה נסגרה. כדאי להוריד עכשיו גיבוי של כל הנתונים.", T.buttons.backup, "אחר כך")) await backup(); route(); }));
}
async function workForm(v, id, live) {
  const nw = id === "new", m = nw ? { title: "", meeting_date: today(), place: "", topic: "", kind: "regular", audience: "regular", status: "draft", recording_enabled: true, agenda: "", announced: false, start_time: null, stages: SET.stages_default || T.stages } : await q(sb.from("meetings").select("*").eq("id", id).single());
  const ss = nw ? [] : await q(sb.from("sessions").select("id,group_id,leader_id").eq("meeting_id", id)); if (!live()) return; const ed = m.status !== "closed", op = (n, k, t) => h`<option value="${k}" ${new Raw(m[n] === k ? "selected" : "")}>${t}</option>`, pos = s => ME.groups.findIndex(g => g.id === s.group_id);
  const lead = s => { const mem = ME.members.filter(x => x.group_id === s.group_id).map(x => x.profile_id), r = p => p.id === s.leader_id ? 0 : mem.includes(p.id) ? 1 : p.id === ME.id ? 2 : 3; return Object.values(P).filter(p => p.active).sort((a, b) => r(a) - r(b) || nm(a.id).localeCompare(nm(b.id), "he")); };
  v.innerHTML = val(h`${back(nw ? "work" : "work/" + id, nw ? "לכל הסדנאות" : "חזרה לסדנה")}<h1>${nw ? "סדנה חדשה" : "פרטי הסדנה"}</h1>
    <form class="card" id="mf" novalidate><fieldset ${new Raw(ed ? "" : "disabled")} class="bare"><label>שם הסדנה<input name="title" value="${m.title}" maxlength="100" placeholder="לא חובה. בלי שם ייכתב: סדנה והתאריך"></label><div class="grid2"><label>תאריך<input name="meeting_date" type="date" value="${m.meeting_date}"></label><label>שעה (לא חובה)<input name="start_time" type="time" value="${(m.start_time || "").slice(0, 5)}"></label><label>מקום (לא חובה)<input name="place" value="${m.place}" maxlength="100"></label><label>משתתפים<select name="audience" ${new Raw(nw ? "" : "disabled")}>${op("audience", "regular", "כל הקבוצות")}${op("audience", "heads", "קבוצת מנהלי החץ בלבד")}</select></label></div>
      <label class="chk"><input type="checkbox" name="rec" ${new Raw(m.recording_enabled ? "checked" : "")}> לאפשר הקלטה ותמלול</label><p class="hint">כל מנהל חץ בוחר בחדר שלו אם להקליט. הקול נמחק אחרי התמלול ואישור המסקנות, ולכל המאוחר אחרי שבוע.</p>
      <details class="wmore"><summary>אפשרויות נוספות</summary><label class="chk"><input type="checkbox" name="ann" ${new Raw(m.announced ? "checked" : "")}> להציג את המועד למשתתפים עוד לפני הפתיחה</label><div class="grid2"><label>נושא<input name="topic" value="${m.topic}" maxlength="120"></label><label>סוג<select name="kind">${op("kind", "regular", "רגילה")}${op("kind", "trial", "ניסיון (לא נכנסת לדוחות)")}</select></label></div><label>סדר היום<textarea name="agenda" rows="4" maxlength="1500" placeholder="${"09:30 פתיחה\n10:15 עבודה בקבוצות"}">${m.agenda}</textarea></label>${SITE().stages && stageFields(m.stages.length === 5 ? m.stages : T.stages)}</details></fieldset>${ed && h`<div class="row end"><button class="btn main big">${nw ? "יצירת הסדנה" : "שמירה"}</button></div>`}</form>
    ${ss.length > 0 && h`<section class="card"><h2>מי מוביל כל קבוצה</h2><ul class="items plain">${ss.sort((a, b) => pos(a) - pos(b)).map(s => h`<li><b>${ME.groups[pos(s)]?.name}</b>${isAdmin() ? h`<select data-l="${s.id}" aria-label="מוביל"><option value="">עוד לא נקבע מוביל</option>${lead(s).map(p => h`<option value="${p.id}" ${new Raw(p.id === s.leader_id ? "selected" : "")}>${nm(p.id)}${p.id === ME.id ? " (אני)" : ""}</option>`)}</select>` : h`<span>${nm(s.leader_id) || "עוד לא נקבע"}</span>`}</li>`)}</ul></section>`}<div id="rs0"></div>`);
  if (!nw && hasHome()) rsvpCard(m).then(c => { if (!live() || !c) return; $("#rs0").innerHTML = val(c); if ($("#cpl")) $("#cpl").onclick = () => copy($$("#rsc details:last-of-type p").map(p => p.textContent.split(", ").join("\n")).join("")); }).catch(e => console.error(e));
  $("#mf").onsubmit = e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)), dt = f.meeting_date || m.meeting_date, half = e.target.start_time.validity.badInput, row = { title: f.title.trim() || "סדנה " + fmtDate(dt), meeting_date: dt, start_time: f.start_time || null, place: f.place.trim(), topic: f.topic.trim(), agenda: f.agenda.trim(), announced: !!f.ann, kind: f.kind, recording_enabled: !!f.rec, ...(SITE().stages ? { stages: readStages(f) } : nw ? { stages: m.stages } : {}) };
    busy($(".main", e.target), async () => { if (nw) { const [r] = await q(sb.from("meetings").insert({ ...row, audience: f.audience }).select("id")); toast(half ? "הסדנה נוצרה. השעה לא הושלמה, ולכן לא נשמרה" : "הסדנה נוצרה"); location.hash = "#/work/" + r.id; } else { await q(sb.from("meetings").update(row).eq("id", id)); toast(half ? "נשמר, חוץ מהשעה שלא הושלמה" : "נשמר"); location.hash = "#/work/" + id; } }); };
  $$("[data-l]").forEach(s => s.onchange = async () => { const x = ss.find(y => y.id === s.dataset.l); try { if (!s.value) { s.value = x.leader_id || ""; return; } await rpc("app_appoint_leader", { p_session: x.id, p_profile: s.value }); x.leader_id = s.value; toast("המוביל עודכן"); } catch (e) { s.value = x.leader_id || ""; toast(heErr(e), true); } });
}

// נתוני שימוש: הרישום, והמסך של מנהל המערכת. לא נרשמים תוכן מוקלד, הצבעה, משוב ותודה אישית
const UT = { sid: null, q: [], cur: null, act: 0, inp: Date.now(), beat: Date.now(), ready: null, busy: false }, UT_GAP = 30 * 60000;
const utOn = () => ME && !VIEW;
const UT_NAMES = { work: "חדר הסדנאות", home: "בית המנהלים", meetings: "ניהול מפגשים", reports: "דוח נוכחות", practice: "חדר תרגול", room: "חדר הקבוצה", guide: "דף הדרכה למנהל חץ", vote: "הצבעה", report: "דוח המפגש", summary: "סיכום שנה" };
const utName = r => (r === "" ? !split() ? "דף הבית" : hasHome() ? "מסך הפתיחה" : "חדר הסדנאות" : UT_NAMES[r]) || (NAV().find(n => n[0] === r) || [])[1] || r;
function utInfo() {
  const u = navigator.userAgent, tab = /iPad|Tablet/i.test(u) || /Android/i.test(u) && !/Mobile/i.test(u) || /Macintosh/.test(u) && navigator.maxTouchPoints > 1;
  let via = "resume"; try { if (sessionStorage.getItem("mm-ulogin")) { via = "login"; sessionStorage.removeItem("mm-ulogin"); } } catch { }
  return { via, device: tab ? "טאבלט" : /Mobi|iPhone|Android/i.test(u) ? "טלפון" : "מחשב", os: /Windows/i.test(u) ? "Windows" : /Android/i.test(u) ? "Android" : /iPhone|iPad/i.test(u) ? "iOS" : /Mac OS/i.test(u) ? "macOS" : /Linux/i.test(u) ? "Linux" : "אחר", browser: /Edg\//.test(u) ? "Edge" : /SamsungBrowser/.test(u) ? "Samsung" : /OPR\//.test(u) ? "Opera" : /Firefox|FxiOS/.test(u) ? "Firefox" : /Chrome|CriOS/.test(u) ? "Chrome" : /Safari/.test(u) ? "Safari" : "אחר", screen: screen.width + "×" + screen.height };
}
const utSave = () => { try { sessionStorage.setItem("mm-usage", JSON.stringify({ sid: UT.sid, u: ME.id, t: Date.now() })); } catch { } };
// כניסה אחת לכל לשונית. כניסה חדשה אחרי 30 דקות בלי פעילות, או אחרי התחברות
function utEnsure() {
  if (!utOn()) return false; if (UT.sid && Date.now() - UT.inp < UT_GAP) return true;
  let st = null; try { st = JSON.parse(sessionStorage.getItem("mm-usage")); if (sessionStorage.getItem("mm-ulogin")) st = null; } catch { }
  if (!UT.sid && st && st.u === ME.id && Date.now() - st.t < UT_GAP) { UT.sid = st.sid; UT.ready = Promise.resolve(); return true; }
  UT.sid = uid(); UT.q = []; UT.act = 0; UT.cur = null; const i = utInfo(); if (i.via === "login") UT.q.push({ kind: "login", label: "התחברות", t: Date.now() });
  UT.ready = rpc("app_usage_start", { p_id: UT.sid, p_info: i }); UT.ready.catch(() => { }); utSave(); return true;
}
const utClose = () => { const c = UT.cur; if (c && c.s >= 1) { UT.q.push({ kind: "time", route: c.r, seconds: Math.round(c.s), t: Date.now() }); c.s = 0; } };
function utPage(r) { try { if (!utEnsure() || UT.cur && UT.cur.r === r) return; utClose(); UT.cur = { r, s: 0 }; UT.q.push({ kind: "page", route: r, label: utName(r), t: Date.now() }); UT.inp = Date.now(); } catch (e) { console.error("usage", e); } }
async function utFlush(end) {
  if (!utOn() || !UT.sid || UT.busy && !end) return; utClose(); const act = Math.round(UT.act), now = Date.now(); if (!UT.q.length && act < 1) return;
  const E = UT.q.splice(0, 100); UT.act = 0; UT.busy = true;
  try { await UT.ready; await rpc("app_usage_track", { p_id: UT.sid, p_active: act, p_events: E.map(e => ({ kind: e.kind, route: e.route || "", label: e.label || "", seconds: e.seconds || 0, ago: Math.max(0, (now - e.t) / 1000) })) }); utSave(); } catch (e) { if (isNet(e) && UT.q.length < 300) { UT.q.unshift(...E); UT.act += act; } } finally { UT.busy = false; }
}
// זמן פעיל: הלשונית גלויה, והייתה תנועה ב-90 השניות האחרונות או שהקלטה פועלת
setInterval(() => { const n = Date.now(), d = (n - UT.beat) / 1000; UT.beat = n; if (!UT.sid || document.visibilityState !== "visible" || d > 20 || n - UT.inp > 90000 && !Rec.on) return; if (Rec.on) UT.inp = n; UT.act += d; if (UT.cur) UT.cur.s += d; }, 5000);
setInterval(() => utFlush(), window.MM_USAGE || 45000);
["mousemove", "keydown", "scroll", "touchstart", "click"].forEach(k => document.addEventListener(k, () => { if (UT.sid && Date.now() - UT.inp >= UT_GAP && utOn()) { const r = UT.cur ? UT.cur.r : ""; UT.sid = null; try { sessionStorage.removeItem("mm-usage"); } catch { } UT.inp = Date.now(); utPage(r); } UT.inp = Date.now(); }, { passive: true, capture: true }));
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") utFlush(true); else UT.beat = Date.now(); }); addEventListener("pagehide", () => utFlush(true));
// לחיצות. רק הכיתוב הקבוע של הכפתור. אזורים פרטיים מדולגים לגמרי
const UT_SKIP = "[data-nolog],.vopts,#tf,.thx,[data-thank],[data-td],#fbb,#tr";
document.addEventListener("click", e => { try { if (!utOn() || !UT.sid) return; const b = e.target.closest && e.target.closest("button,a[download],a[href^=http],summary"); if (!b || b.closest(UT_SKIP) || b.disabled) return; const t = ((b.querySelector("b") || b).textContent || b.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim().slice(0, 60); if (t.length > 1) { UT.q.push({ kind: "action", route: UT.cur ? UT.cur.r : "", label: t, t: Date.now() }); if (UT.q.length > 60) utFlush(); } } catch { } }, true);
const utLogin = () => { try { sessionStorage.setItem("mm-ulogin", "1"); sessionStorage.removeItem("mm-usage"); } catch { } UT.sid = null; UT.cur = null; };
const utBye = async () => { try { if (utOn() && UT.sid) { UT.q.push({ kind: "logout", route: UT.cur ? UT.cur.r : "", label: "יציאה", t: Date.now() }); await Promise.race([utFlush(true), new Promise(r => setTimeout(r, 2500))]); } sessionStorage.removeItem("mm-usage"); } catch { } UT.sid = null; };
const UT_NOTE = "לשיפור האתר נרשמים כניסות, דפים, לחיצות על כפתורים וסוג המכשיר. לא נרשמים כתובת IP, מיקום ותוכן שמוקלד, וגם לא ההצבעה, המשוב והתודות. רק מנהל המערכת רואה את הנתונים, והם נמחקים אחרי 180 יום.";
// ===== המסך =====
const uDur = s => { s = Math.round(s || 0); if (s < 60) return s + " שנ'"; const m = Math.round(s / 60); return m < 60 ? m + " דק'" : `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")} שע'`; };
const uAgo = t => { if (!t) return "עוד לא נכנס"; const s = (Date.now() - Date.parse(t)) / 1000; return s < 180 ? "מחובר עכשיו" : s < 3600 ? `לפני ${Math.round(s / 60)} דק'` : s < 86400 ? `לפני ${Math.round(s / 3600)} שע'` : s < 172800 ? "אתמול" : `לפני ${Math.round(s / 86400)} ימים`; };
const uTime = (t, o = { hour: "2-digit", minute: "2-digit" }) => new Date(t).toLocaleTimeString("he-IL", o), uDT = t => `${new Date(t).toLocaleDateString("he-IL", { day: "numeric", month: "numeric" })} ${uTime(t)}`, uDay = t => new Date(t).toLocaleDateString("sv-SE");
const uCount = (L, f) => { const o = {}; L.forEach(x => { const k = f(x); if (k) o[k] = (o[k] || 0) + 1; }); return Object.entries(o).sort((a, b) => b[1] - a[1]); };
const uBars = (R, sub) => R.length ? R.map(([k, n]) => h`<div class="barr"><span>${k}${sub && h`<small>${sub(k, n)}</small>`}</span><div class="meter"><i style="width:${Math.max(2, n / R[0][1] * 100)}%"></i></div><b>${n}</b></div>`) : h`<p class="hint">אין נתונים בטווח.</p>`;
const U_KIND = { login: "התחברות", page: "דף", action: "פעולה", logout: "יציאה" }, U_PER = { 1: "היום", 7: "7 ימים", 30: "30 יום", 90: "90 יום", 180: "הכול" };
ROUTES.usage = async (v, a, live) => {
  let D, per = store.get("uper", 30), me = store.get("ume", true), who = "", sort = "last", dir = -1, open = "", s = "", nl = 100;
  const load = async () => { const f = new Date(); f.setHours(0, 0, 0, 0); f.setDate(f.getDate() - per + 1); await utFlush(); D = await rpc("app_usage", { p_from: f.toISOString() }); D.from = f; };
  await load(); if (!live()) return; const keep = x => me || x.profile_id !== ME.id, role = p => p.role === "admin" ? "מנהל המערכת" : p.role === "inspector" ? "מפקח" : ME.members.some(m => m.profile_id === p.id && m.role === "head") ? "מנהל חץ" : "מנהל";
  const users = (S, E) => { const U = {}; S.forEach(x => { const u = U[x.profile_id] = U[x.profile_id] || { id: x.profile_id, name: nm(x.profile_id) || "הוסר", ss: 0, sec: 0, pages: 0, acts: 0, days: new Set(), last: "", dev: new Set() }; u.ss++; u.sec += x.active_seconds; u.pages += x.pages; u.acts += x.actions; u.days.add(uDay(x.started_at)); u.dev.add(x.device); if (x.last_seen_at > u.last) u.last = x.last_seen_at; }); return Object.values(U).map(u => ({ ...u, nd: u.days.size, top: (uCount(E.filter(e => e.profile_id === u.id && e.kind === "page"), e => e.label)[0] || [""])[0] })).sort((x, y) => (typeof x[sort] === "string" ? x[sort].localeCompare(y[sort], "he") : x[sort] - y[sort]) * dir); };
  const log = E => { const L = E.filter(e => !s || `${nm(e.profile_id)} ${e.label} ${U_KIND[e.kind]} ${utName(e.route)}`.includes(s)); $("#ulog").innerHTML = val(L.length ? h`<div class="scroll"><table><thead><tr><th>מתי</th><th>שם</th><th>סוג</th><th>פירוט</th><th>דף</th><th>זמן</th></tr></thead><tbody>${L.slice(0, nl).map(e => h`<tr><td>${uDT(e.at)}</td><td>${nm(e.profile_id)}</td><td><span class="badge u-${e.kind}">${U_KIND[e.kind]}</span></td><td>${e.label}</td><td>${e.kind === "action" ? utName(e.route) : ""}</td><td>${e.seconds ? uDur(e.seconds) : ""}</td></tr>`)}</tbody></table></div>${L.length > nl && h`<p class="center"><button class="btn sm" id="umore">עוד (${L.length - nl})</button></p>`}` : h`<p class="hint">לא נמצאו רישומים.</p>`); if ($("#umore")) $("#umore").onclick = () => { nl += 200; log(E); }; };
  const draw = () => {
    const A = D.sessions.filter(keep), S = A.filter(x => !who || x.profile_id === who), E = D.events.filter(x => keep(x) && (!who || x.profile_id === who)), U = users(S, E), on = [...new Set(A.filter(x => Date.now() - Date.parse(x.last_seen_at) < 180000).map(x => x.profile_id))], pv = E.filter(e => e.kind === "page"), ac = E.filter(e => e.kind === "action"), sec = S.reduce((n, x) => n + x.active_seconds, 0), reg = Object.values(P).filter(p => p.active && p.id !== VIEWER && (me || p.id !== ME.id)), seen = new Set(A.map(x => x.profile_id)), idle = reg.filter(p => !seen.has(p.id)).sort((x, y) => nm(x.id).localeCompare(nm(y.id), "he"));
    const nd = Math.min(per, 60), days = [...Array(nd).keys()].map(i => { const d = new Date(); d.setDate(d.getDate() - nd + 1 + i); const k = uDay(d), L = S.filter(x => uDay(x.started_at) === k); return { d, n: L.length, u: new Set(L.map(x => x.profile_id)).size }; }), mx = Math.max(1, ...days.map(d => d.n)), hm = {}; let hx = 1; [...pv, ...ac].forEach(e => { const d = new Date(e.at), k = d.getDay() + "|" + d.getHours(); hm[k] = (hm[k] || 0) + 1; hx = Math.max(hx, hm[k]); }); const hrs = [...Array(18).keys()].map(i => i + 6), th = (k, t) => h`<th aria-sort="${sort === k ? dir > 0 ? "ascending" : "descending" : "none"}"><button class="lnk" data-us="${k}">${t}${sort === k ? dir > 0 ? " ▲" : " ▼" : ""}</button></th>`;
    const pu = {}, ps = {}; pv.forEach(e => { (pu[e.label] = pu[e.label] || new Set()).add(e.profile_id); ps[e.label] = (ps[e.label] || 0) + e.seconds; });
    v.innerHTML = val(h`<div data-nolog><div class="h-row"><h1>נתוני שימוש</h1><div class="row noprint"><button class="btn" id="urf">רענון</button><button class="btn" id="ucs">יומן לאקסל</button></div></div>
      <div class="tabs">${Object.entries(U_PER).map(([k, t]) => h`<button data-up="${k}" aria-pressed="${+k === per}">${t}</button>`)}<select id="uw" aria-label="משתמש"><option value="">כל המשתמשים</option>${reg.sort((x, y) => nm(x.id).localeCompare(nm(y.id), "he")).map(p => h`<option value="${p.id}" ${new Raw(p.id === who ? "selected" : "")}>${nm(p.id)}</option>`)}</select><label class="chk"><input type="checkbox" id="ume" ${new Raw(me ? "checked" : "")}> כולל אותי</label></div>
      <div class="nums unums"><div><b>${on.length}</b>מחוברים עכשיו<small>${on.map(nm).join(", ")}</small></div><div><b>${U.length}</b>נכנסו בטווח<small>מתוך ${reg.length} רשומים</small></div><div><b>${S.length}</b>כניסות<small>${S.filter(x => x.via === "login").length} עם קוד</small></div><div><b>${uDur(sec)}</b>זמן פעיל<small>${S.length ? "ממוצע לכניסה " + uDur(sec / S.length) : ""}</small></div><div><b>${pv.length}</b>צפיות בדפים</div><div><b>${ac.length}</b>פעולות</div></div>
      ${who ? h`<section class="card"><div class="h-row"><h2>${nm(who)} <span class="badge">${role(P[who])}</span></h2><button class="btn sm" id="uall">לכל המשתמשים</button></div><p class="hint">נראה לאחרונה: ${uAgo(D.seen[who])}${U[0] && h` · ימים פעילים: ${U[0].nd} · מכשירים: ${[...U[0].dev].join(", ")}`}</p>${S.length ? h`<h3>הכניסות</h3><ul class="usess">${S.slice(0, 150).map(x => h`<li><button data-uo="${x.id}" aria-expanded="${open === x.id}"><b>${uDT(x.started_at)}</b><span>${uDur(x.active_seconds)} פעיל · ${x.pages} דפים · ${x.actions} פעולות</span><span class="hint">${x.device} · ${x.os} · ${x.browser} · ${x.via === "login" ? "התחברות עם קוד" : "חיבור שמור"}</span></button>${open === x.id && h`<ol>${E.filter(e => e.session_id === x.id).reverse().map(e => h`<li><time>${uTime(e.at, { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</time><span class="badge u-${e.kind}">${U_KIND[e.kind]}</span> ${e.label}${e.seconds > 0 && h` <small>${uDur(e.seconds)}</small>`}</li>`)}</ol>`}</li>`)}</ul>` : h`<p>אין פעילות בטווח שנבחר.</p>`}</section>`
        : h`<section class="card"><h2>משתמשים</h2>${U.length ? h`<div class="scroll"><table><thead><tr>${th("name", "שם")}${th("last", "פעילות אחרונה")}${th("ss", "כניסות")}${th("nd", "ימים")}${th("sec", "זמן פעיל")}${th("pages", "דפים")}${th("acts", "פעולות")}<th>הדף הנפוץ</th></tr></thead><tbody>${U.map(u => h`<tr><td><button class="lnk" data-uu="${u.id}">${u.name}</button> <small class="hint">${P[u.id] ? role(P[u.id]) : ""}</small></td><td>${uAgo(u.last)}</td><td>${u.ss}</td><td>${u.nd}</td><td>${uDur(u.sec)}</td><td>${u.pages}</td><td>${u.acts}</td><td>${u.top}</td></tr>`)}</tbody></table></div><p class="hint">לחיצה על שם פותחת את כל הכניסות שלו.</p>` : h`<p>אין פעילות בטווח שנבחר.</p>`}</section>`}
      <section class="card"><h2>כניסות לפי יום</h2><div class="udays" role="img" aria-label="כניסות לפי יום">${days.map(d => h`<i title="${fmtDate(uDay(d.d))}: ${d.n} כניסות, ${d.u} משתמשים" class="${d.n ? "" : "z"}" style="height:${d.n ? Math.max(4, d.n / mx * 100) : 2}%"></i>`)}</div><div class="h-row hint"><span>${fmtDate(uDay(days[0].d))}</span><span>השיא: ${Math.max(...days.map(d => d.n))} ביום</span><span>${fmtDate(uDay(days[nd - 1].d))}</span></div></section>
      <div class="two"><section class="card"><h2>הדפים הנצפים</h2>${uBars(uCount(pv, e => e.label).slice(0, 12), (k, n) => `${pu[k].size === 1 ? "משתמש אחד" : pu[k].size + " משתמשים"}, ${uDur(ps[k] / n)} בממוצע`)}</section><section class="card"><h2>פעולות נפוצות</h2>${uBars(uCount(ac, e => e.label).slice(0, 12))}</section></div>
      <div class="two"><section class="card"><h2>מתי עובדים באתר</h2><div class="uheat">${["א'", "ב'", "ג'", "ד'", "ה'", "ו'", "ש'"].map((d, i) => h`<b>${d}</b>${hrs.map(x => { const n = hm[i + "|" + x] || 0; return h`<i title="יום ${d} ${x}:00, ${n} פעולות" style="${n ? `background:rgba(32,50,141,${(.15 + .85 * n / hx).toFixed(2)})` : ""}"></i>`; })}`)}<span></span>${hrs.map(x => h`<small>${x % 3 ? "" : x}</small>`)}</div></section><section class="card"><h2>מכשירים ודפדפנים</h2>${uBars(uCount(S, x => x.device))}<hr>${uBars(uCount(S, x => x.browser).slice(0, 5))}</section></div>
      ${!who && h`<section class="card"><details><summary><b>לא נכנסו בטווח</b> <span class="cnt">${idle.length}</span></summary><ul class="items plain">${idle.map(p => h`<li><button class="lnk" data-uu="${p.id}">${nm(p.id)}</button><small>${uAgo(D.seen[p.id])}</small></li>`)}</ul></details></section>`}
      <section class="card"><div class="h-row"><h2>היומן המלא</h2><input id="uq" placeholder="חיפוש לפי שם, דף או פעולה" aria-label="חיפוש ביומן" value="${s}"></div><div id="ulog"></div></section><p class="hint">${UT_NOTE}</p></div>`);
    log(E); $$("[data-up]").forEach(b => b.onclick = () => busy(b, async () => { per = +b.dataset.up; store.set("uper", per); await load(); if (live()) draw(); })); $("#uw").onchange = e => { who = e.target.value; open = ""; draw(); }; $("#ume").onchange = e => { me = e.target.checked; store.set("ume", me); draw(); }; $("#urf").onclick = e => busy(e.target, async () => { await load(); if (live()) draw(); });
    $$("[data-us]").forEach(b => b.onclick = () => { const k = b.dataset.us; dir = sort === k ? -dir : k === "name" ? 1 : -1; sort = k; draw(); }); $$("[data-uu]").forEach(b => b.onclick = () => { who = b.dataset.uu; open = ""; draw(); scrollTo(0, 0); }); if ($("#uall")) $("#uall").onclick = () => { who = ""; draw(); }; $$("[data-uo]").forEach(b => b.onclick = () => { open = open === b.dataset.uo ? "" : b.dataset.uo; draw(); }); $("#uq").oninput = e => { s = e.target.value.trim(); nl = 100; log(E); };
    $("#ucs").onclick = () => download(`נתוני שימוש ${today()}.csv`, csv([["תאריך", "שעה", "שם", "סוג", "פירוט", "דף", "שניות"], ...E.map(e => [new Date(e.at).toLocaleDateString("he-IL"), uTime(e.at), nm(e.profile_id), U_KIND[e.kind], e.label, utName(e.route), e.seconds || ""])]), "text/csv;charset=utf-8");
  };
  draw();
};

// משחקים. התוכן נשמר במסד (games, game_cards), ומנהל המערכת עורך אותו מהאתר
const gParts = s => s.split(/,\s*(?![^(]*\))/).map(x => x.trim()).filter(Boolean);
const gFoot = c => h`<div class="gfoot"><b>${T.texts.game_disclaimer}</b><small>${c.credit}</small></div>`;
async function loadGame(slug) {
  const [g] = await q(sb.from("games").select("*").eq("slug", slug).eq("active", true)); if (!g) return null;
  return { g, c: { ...T.game, ...g.content }, L: await q(sb.from("game_cards").select("*").eq("game_id", g.id).order("position")) };
}
ROUTES.games = async (v, [slug, view], live) => {
  if (!slug) {
    const L = await q(sb.from("games").select("slug,name").eq("active", true).order("name")); if (!live()) return;
    v.innerHTML = val(h`<h1>משחקים</h1>${L.length ? h`<div class="glist">${L.map(g => h`<section class="card gcard"><h2><a href="#/games/${g.slug}">${g.name}</a></h2><p>הפעלה על מסך אחד, קלפים להדפסה ודף למנחה</p><div class="row"><a class="btn gold big" href="#/games/${g.slug}/play">לחץ להפעלה</a><a class="btn" href="#/games/${g.slug}/print">קלפים להדפסה</a><a class="btn" href="#/games/${g.slug}/guide">דף למנחה</a></div></section>`)}</div>` : h`<p class="empty">עוד אין משחקים.</p>`}`); return;
  }
  const G = await loadGame(slug); if (!live()) return;
  if (!G || !G.L.length) { v.innerHTML = '<p class="empty">המשחק לא נמצא. <a href="#/games">לכל המשחקים</a></p>'; return; }
  ({ play: gamePlay, print: gamePrint, guide: gameGuide, edit: isAdmin() && gameEdit }[view] || gameHome)(v, G);
};
function gameHome(v, { g, c, L }) {
  const u = "#/games/" + g.slug;
  v.innerHTML = val(h`<p><a href="#/games">לכל המשחקים</a></p><h1>${g.name}</h1><section class="card hero"><div><h2>${L.length} קלפים, מסך אחד</h2><p>המשתתפים אינם צריכים מכשיר. מספיקים דף ועט לכל צוות.</p></div><a class="btn gold big" href="${u}/play">הפעלת המשחק</a></section>
    <section class="card"><h2>מהלך המשחק</h2><ol class="guide">${c.steps.map(s => h`<li>${s}</li>`)}</ol></section>
    <div class="tiles"><a class="card" href="${u}/print"><h3>קלפים להדפסה</h3><p>ארבעה קלפים בכל עמוד A4 לרוחב</p></a><a class="card" href="${u}/guide"><h3>דף למנחה</h3><p>המהלך וכל התשובות בעמוד אחד</p></a>${isAdmin() && h`<a class="card" href="${u}/edit"><h3>עריכת הקלפים</h3><p>פתוח למנהל המערכת בלבד</p></a>`}</div>${gFoot(c)}`);
}
function gamePlay(v, { g, c, L }) {
  const key = "game:" + g.slug, N = L.length + 2, sv = store.get(key, {}), sc = Array.isArray(sv.sc) && sv.sc.length ? sv.sc : [0, 0, 0];
  let i = 0, back = false, left = c.timer_seconds, end = 0, iv;
  const save = () => store.set(key, { sc }), halt = () => { clearInterval(iv); if (end) left = Math.max(0, Math.ceil((end - Date.now()) / 1000)); end = 0; };
  const tick = () => { left = Math.max(0, Math.ceil((end - Date.now()) / 1000)); if (!left) { halt(); left = 0; beep(); } clk(); };
  const clk = () => { const t = $("#gt"); if (!t) return; t.textContent = left ? mmss(left * 1000) : "הזמן נגמר"; t.classList.toggle("done", !left); $("#gs").textContent = end ? "עצירה" : left === 0 ? "מהתחלה" : left < c.timer_seconds ? "המשך" : "התחלת השעון"; };
  const run = () => { if (end) halt(); else { if (!left) left = c.timer_seconds; end = Date.now() + left * 1000; iv = setInterval(tick, 250); beep.c || beepWarm(); } clk(); };
  const score = () => h`<div class="gsc" role="group" aria-label="ניקוד">${sc.map((n, k) => h`<div><span>צוות ${k + 1}</span><b>${n}</b><span class="gb"><button data-t="${k}" data-d="1" aria-label="נקודה לצוות ${k + 1}">+1</button><button data-t="${k}" data-d="2" aria-label="שתי נקודות לצוות ${k + 1}">+2</button><button data-t="${k}" data-d="-1" aria-label="הורדת נקודה מצוות ${k + 1}">-1</button></span></div>`)}</div>`;
  const body = () => {
    if (!i) return h`<div class="pc"><h1 class="gm">${g.name}</h1><ol class="gst">${c.steps.map(s => h`<li>${s}</li>`)}</ol><p class="row noprint">מספר הצוותים <button class="btn sm" data-n="-1" aria-label="פחות צוותים">-</button><b id="gn">${sc.length}</b><button class="btn sm" data-n="1" aria-label="עוד צוותים">+</button>${sc.some(Boolean) && h`<button class="btn sm" id="gz">איפוס הניקוד</button>`}</p></div>`;
    if (i === N - 1) return h`<div class="pc"><h1 class="gm">סבב סיום</h1><p class="gq">${c.steps[c.steps.length - 1].replace(/^סבב סיום:\s*/, "")}</p>${score()}</div>`;
    const x = L[i - 1], stop = x.stop_card && h`<p class="gstop">${c.stop_card_text}</p>`;
    if (!back) return h`<div class="pc gfr"><p class="ld">הסימן שנצפה</p><h1>${x.front}</h1>${stop || h`<div class="gtm"><span id="gt" role="timer"></span><button class="btn" id="gs"></button></div><p class="cht">${c.steps[2]}</p>`}</div>`;
    return h`<div class="pc"><p class="ld">${x.front}</p>${stop}<div class="gbk"><div><h2>מוגבלויות אפשריות</h2><ul>${gParts(x.back).map(p => h`<li>${p}</li>`)}</ul></div><div><h2>שאלת ההבחנה</h2><p>${x.question}</p></div></div>${!x.stop_card && h`<p class="cht">${c.steps[4]}</p>${score()}`}</div>`;
  };
  const draw = () => {
    const card = i > 0 && i < N - 1;
    v.innerHTML = val(h`<div class="h-row pbar"><a href="#/games/${g.slug}">חזרה לדף המשחק</a><button class="btn main" id="fs">מסך מלא</button></div>
      <section class="proj game ${card && L[i - 1].stop_card ? "stop" : ""}"><header><span>${g.name}</span><span>${card ? `קלף ${i} מתוך ${L.length}` : ""}</span></header>${body()}
      <footer><button class="btn gold" id="pv" ${new Raw(i ? "" : "disabled")}>הקודם</button><div class="dots">${[...Array(N).keys()].map(k => h`<button data-k="${k}" class="${k === i ? "on" : ""}" ${new Raw(k === i ? 'aria-current="true"' : "")} aria-label="${!k ? "פתיחה" : k === N - 1 ? "סבב סיום" : "קלף " + k}">${k && k < N - 1 ? k : ""}</button>`)}</div><button class="btn gold" id="nx" ${new Raw(i < N - 1 ? "" : "disabled")}>${card && !back ? "חשיפת הגב" : !i ? "מתחילים" : "הבא"}</button></footer>${gFoot(c)}</section>`);
    $("#pv").onclick = prev; $("#nx").onclick = next; $$("[data-k]", v).forEach(b => b.onclick = () => go(+b.dataset.k));
    $("#fs").onclick = () => document.documentElement.requestFullscreen?.().catch(() => toast("המסך המלא לא נפתח. אפשר ללחוץ F11", true));
    if ($("#gs")) { $("#gs").onclick = run; clk(); }
    $$("[data-t]", v).forEach(b => b.onclick = () => { const k = +b.dataset.t; sc[k] = Math.max(0, sc[k] + +b.dataset.d); save(); draw(); $(`[data-t="${k}"][data-d="${b.dataset.d}"]`).focus(); });
    $$("[data-n]", v).forEach(b => b.onclick = () => { if (b.dataset.n > 0) { if (sc.length < 8) sc.push(0); } else if (sc.length > 2) sc.pop(); save(); draw(); $(`[data-n="${b.dataset.n}"]`).focus(); });
    if ($("#gz")) $("#gz").onclick = async () => { if (await ask("לאפס את הניקוד של כל הצוותים?", "איפוס")) { sc.fill(0); save(); draw(); } };
  };
  const go = (k, b = false) => { if (k < 0 || k >= N) return; halt(); left = c.timer_seconds; i = k; back = b; draw(); };
  const next = () => i > 0 && i < N - 1 && !back ? go(i, true) : go(i + 1);
  const prev = () => back ? go(i) : go(i - 1, i - 1 > 0 && i - 1 < N - 1);
  const onk = e => { if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || $("#modal").innerHTML) return; if (e.key === " " && e.target.closest("button,a")) return; if (["ArrowLeft", "PageDown", " "].includes(e.key)) { e.preventDefault(); next(); } if (["ArrowRight", "PageUp"].includes(e.key)) { e.preventDefault(); prev(); } };
  const fsc = () => document.body.classList.toggle("full", !!document.fullscreenElement); fsc();
  addEventListener("keydown", onk); document.addEventListener("fullscreenchange", fsc);
  leave = () => { clearInterval(iv); removeEventListener("keydown", onk); document.removeEventListener("fullscreenchange", fsc); document.body.classList.remove("full"); };
  draw();
}
// הדפדפן מרשה צליל רק אחרי לחיצה, ולכן מכינים אותו כבר בהפעלת השעון
function beepWarm() { try { beep.c = new (window.AudioContext || window.webkitAudioContext)(); beep.c.resume(); } catch { } }
function gamePrint(v, { g, c, L }) {
  const four = []; for (let k = 0; k < L.length; k += 4) four.push([0, 1, 2, 3].map(j => L[k + j]));
  const stop = x => x.stop_card && h`<p class="gstop">${c.stop_card_text}</p>`;
  const face = (x, b) => x ? h`<article class="gc ${x.stop_card ? "stop" : ""}"><header><span>${g.name}</span><b>${x.position}</b></header>${b ? h`<div class="gin"><h3>מוגבלויות אפשריות</h3><ul>${gParts(x.back).map(p => h`<li>${p}</li>`)}</ul><h3>שאלת ההבחנה</h3><p class="qq">${x.question}</p>${stop(x)}</div>` : h`<div class="gin mid1"><small>הסימן שנצפה</small><h2>${x.front}</h2>${stop(x)}</div>`}${gFoot(c)}</article>` : h`<article class="gc blank"></article>`;
  // בגב העמוד הסדר מתהפך בכל שורה, כדי שכל גב ייפול מאחורי החזית שלו
  v.innerHTML = val(h`<style>@page{size:A4 landscape;margin:0}</style><div class="noprint"><p><a href="#/games/${g.slug}">חזרה לדף המשחק</a></p><div class="h-row"><h1>קלפים להדפסה</h1><button class="btn main" data-print>הדפסה</button></div>
    <div class="card"><p><b>הדפסה דו-צדדית:</b> בחלון ההדפסה בוחרים "הדפסה משני הצדדים" עם היפוך על הצד הקצר, וחותכים כל דף לארבעה, לאורך הקווים.</p><p><b>אין הדפסה דו-צדדית?</b> מדפיסים רגיל, חותכים, ומדביקים כל גב לחזית עם אותו מספר.</p><p class="hint">בחלון ההדפסה משאירים את הגודל על 100% ואת השוליים על ברירת המחדל. מומלץ דף עבה.</p></div></div>
    <div class="gpages">${four.map(([a, b, d, e]) => h`<div class="gp">${[a, b, d, e].map(x => face(x))}</div><div class="gp">${[b, a, e, d].map(x => face(x, 1))}</div>`)}</div>`);
}
function gameGuide(v, { g, c, L }) {
  v.innerHTML = val(h`<style>@page{size:A4;margin:11mm}</style><p class="noprint"><a href="#/games/${g.slug}">חזרה לדף המשחק</a></p><article class="card sheet gg"><h1>${g.name}: דף למנחה</h1><ol>${c.steps.map(s => h`<li>${s}</li>`)}</ol>
    <table><thead><tr><th>מס'</th><th>הסימן שנצפה</th><th>מוגבלויות אפשריות</th><th>שאלת ההבחנה</th></tr></thead><tbody>${L.map(x => h`<tr class="${x.stop_card ? "st" : ""}"><td>${x.position}</td><td><b>${x.front}</b></td><td>${x.back}</td><td>${x.question}${x.stop_card && h` <b>${c.stop_card_text}</b>`}</td></tr>`)}</tbody></table>
    ${L.some(x => x.stop_card) && h`<p>קלפים ${L.filter(x => x.stop_card).map(x => x.position).join(" ו-")} הם קלפי עצירה: בלי ניקוד ובלי שעון.</p>`}${gFoot(c)}</article><p class="center noprint"><button class="btn main" data-print>הדפסה</button></p>`);
}
function gameEdit(v, G) {
  const { g, L } = G;
  v.innerHTML = val(h`<p><a href="#/games/${g.slug}">חזרה לדף המשחק</a></p><h1>עריכת הקלפים</h1><p class="note">הנוסח לקוח מילה במילה מהמדריך. שינוי כאן מופיע מיד במסך המשחק, בקלפים להדפסה ובדף למנחה.</p>
    <ul class="items">${L.map(x => h`<li class="card"><div><h3>${x.position}. ${x.front} ${x.stop_card && h`<span class="badge b-concluding">קלף עצירה</span>`}</h3><p>${x.back}</p><small>${x.question}</small></div><button class="btn" data-e="${x.id}">עריכה</button></li>`)}</ul>${gFoot(G.c)}`);
  $$("[data-e]", v).forEach(b => b.onclick = () => {
    const x = L.find(y => y.id === b.dataset.e), o = g.slug === T.game.slug && T.game.cards.find(y => y.position === x.position);
    const m = modal(h`<h2>קלף ${x.position}</h2><form><label>חזית: הסימן שנצפה<input name="front" required maxlength="80" value="${x.front}"></label><label>גב: מוגבלויות אפשריות<textarea name="back" rows="3" required maxlength="250">${x.back}</textarea></label><p class="hint">מפרידים בפסיק בין אפשרות לאפשרות.</p><label>גב: שאלת ההבחנה<textarea name="question" rows="3" required maxlength="250">${x.question}</textarea></label><label class="chk"><input type="checkbox" name="stop_card" ${new Raw(x.stop_card ? "checked" : "")}>קלף עצירה: בלי ניקוד ובלי שעון</label><div class="row end">${o && h`<button type="button" class="btn" id="og">הנוסח מהמדריך</button>`}<button type="button" class="btn" data-x>ביטול</button><button class="btn main">שמירה</button></div></form>`);
    const f = $("form", m.el); if (o) $("#og").onclick = () => { ["front", "back", "question"].forEach(k => f[k].value = o[k]); f.stop_card.checked = o.stop_card; };
    f.onsubmit = e => { e.preventDefault(); const d = { front: f.front.value.trim(), back: f.back.value.trim(), question: f.question.value.trim(), stop_card: f.stop_card.checked }; if (!d.front || !d.back || !d.question) return toast("יש למלא את כל השדות", true);
      busy($(".main", f), async () => { const r = await q(sb.from("game_cards").update(d).eq("id", x.id).select("id")); if (!r.length) throw { message: "not_allowed" }; m.close(); toast("נשמר"); route(); }); };
  });
}

const stageFields = S => h`<fieldset class="stf"><legend>שלבי הדיון</legend>${S.map((s, i) => h`<div class="grid3"><label>שלב ${i + 1}<input name="sn${i}" value="${s.name}" required maxlength="40"></label><label>דקות<input name="sm${i}" type="number" min="1" max="60" value="${s.minutes}" required></label><label>הנחיה<input name="si${i}" value="${s.instruction}" maxlength="200"></label></div>`)}</fieldset>`;
const readStages = f => [0, 1, 2, 3, 4].map(i => ({ n: i + 1, name: f["sn" + i].trim(), minutes: +f["sm" + i], instruction: f["si" + i].trim() }));
async function backup() { const d = await rpc("app_export_all"); download(`merhav-menahalim-${today()}.json`, JSON.stringify(d), "application/json"); toast("הגיבוי ירד. שמרו אותו במקום בטוח, יש בו פרטי קשר"); }
ROUTES.meetings = async (v, [id], live) => {
  if (split()) return id ? workForm(v, id, live) : void location.replace("#/work");
  if (id) return meetingForm(v, id, live);
  const L = await q(sb.from("meetings").select("*").order("meeting_date", { ascending: false })); if (!live()) return;
  v.innerHTML = val(h`<div class="h-row"><h1>ניהול מפגשים</h1><a class="btn main" href="#/meetings/new">מפגש חדש</a></div>${L.length ? h`<ul class="items">${L.map(m => h`<li class="card"><div><h3>${meetTitle(m)}</h3><small>${fmtDate(m.meeting_date)}${m.place && " · " + m.place} · ${m.audience === "heads" ? "מנהלי החץ" : "כל הקבוצות"}</small></div>${stBadge("meeting", m.status)}<a class="btn sm" href="#/meetings/${m.id}">פתיחה</a></li>`)}</ul>` : h`<p class="empty">עוד אין מפגשים.</p>`}`);
};
async function meetingForm(v, id, live) {
  const nw = id === "new", m = nw ? { title: "", meeting_date: "", place: "", topic: "", kind: "regular", audience: "regular", status: "draft", recording_enabled: false, agenda: "", announced: false, start_time: null, stages: SET.stages_default || T.stages } : await q(sb.from("meetings").select("*").eq("id", id).single());
  const ss = nw ? [] : await q(sb.from("sessions").select("id,group_id,leader_id,status").eq("meeting_id", id)); if (!live()) return; const ed = m.status !== "closed", op = (n, k, t) => h`<option value="${k}" ${new Raw(m[n] === k ? "selected" : "")}>${t}</option>`;
  v.innerHTML = val(h`<p><a href="#/meetings">לכל המפגשים</a></p><div class="h-row"><h1>${nw ? "מפגש חדש" : m.title}</h1>${!nw && stBadge("meeting", m.status)}</div>
    ${!nw && h`<section class="card"><h2>מצב המפגש</h2>${m.status === "draft" ? h`<p>המפגש עוד סגור למנהלי החץ. פותחים אותו ביום המפגש, או לפני כן לניסיון.</p><button class="btn gold big" data-go="open">פתיחת המפגש</button>` : m.status === "open" ? h`<p>מנהלי החץ יכולים להיכנס לחדרים. אם לא תסגרו, המפגש ייסגר לבד בסוף היום שאחרי המפגש.</p><div class="row"><a class="btn main" href="#/board/${id}">לוח מפגש חי</a><a class="btn" href="#/report/${id}">דוח המפגש</a><button class="btn" data-go="closed">סגירת המפגש</button></div>` : h`<p>המפגש סגור. הנוכחות והמסקנות נעולות.</p><p><a class="btn main" href="#/report/${id}">דוח המפגש</a></p>${isAdmin() ? h`<div class="row"><button class="btn" data-go="open">פתיחה מחדש</button><button class="btn main" id="bu">${T.buttons.backup}</button></div>` : h`<p class="hint">רק מנהל המערכת יכול לפתוח מחדש.</p>`}`}</section>
    <section class="card"><h2>הקבוצות והמובילים</h2>${ss.length ? h`<ul class="items plain">${ss.sort((a, b) => ME.groups.findIndex(g => g.id === a.group_id) - ME.groups.findIndex(g => g.id === b.group_id)).map(s => h`<li><b>${ME.groups.find(g => g.id === s.group_id)?.name}</b>${isAdmin() ? h`<select data-l="${s.id}" aria-label="מוביל"><option value="">עוד לא נקבע מוביל</option>${leaders(s).map(p => h`<option value="${p.id}" ${new Raw(p.id === s.leader_id ? "selected" : "")}>${nm(p.id)}${p.id === ME.id ? " (אני)" : ""}</option>`)}</select>` : h`<span>${nm(s.leader_id) || "עוד לא נקבע"}</span>`}</li>`)}</ul><p class="hint">המוביל הוא מנהל החץ. כאן ממנים ממלא מקום, או את עצמכם. למוביל צריכה להיות כניסה לאתר.</p>` : h`<p>אין קבוצות פעילות.</p>`}</section>`}
    <div id="rs0"></div><form class="card" id="mf"><h2>פרטים</h2><fieldset ${new Raw(ed ? "" : "disabled")} class="bare"><div class="grid2"><label>שם המפגש<input name="title" value="${m.title}" required maxlength="100"></label><label>תאריך<input name="meeting_date" type="date" value="${m.meeting_date}" required></label><label>שעת התחלה<input name="start_time" type="time" value="${(m.start_time || "").slice(0, 5)}"></label><label>מקום<input name="place" value="${m.place}" maxlength="100"></label><label>נושא המפגש<input name="topic" value="${m.topic}" maxlength="120" placeholder="אפשר להשאיר ריק"></label>
      <label>סוג<select name="kind">${op("kind", "regular", "רגיל")}${op("kind", "trial", "ניסיון (לא נכנס לדוחות)")}</select></label><label>משתתפים<select name="audience" ${new Raw(nw ? "" : "disabled")}>${op("audience", "regular", "כל הקבוצות")}${op("audience", "heads", "קבוצת מנהלי החץ בלבד")}</select></label></div>
      <label>סדר היום<textarea name="agenda" rows="5" maxlength="1500" placeholder="${"09:30 הרצאת פתיחה\n10:15 עבודה בקבוצות\n11:45 מליאה וסיכום"}">${m.agenda}</textarea></label><p class="hint">שורה לכל פריט, מתחילים בשעה. סדר היום מופיע בדף הבית ובמסך המליאה.</p>
      <label class="chk"><input type="checkbox" name="ann" ${new Raw(m.announced ? "checked" : "")}> להציג את המועד בדף הבית לכל המשתתפים, עוד לפני פתיחת המפגש</label><br>
      <label class="chk"><input type="checkbox" name="rec" ${new Raw(m.recording_enabled ? "checked" : "")}> לאפשר הקלטה ותמלול במפגש הזה</label><p class="hint">כל מנהל חץ בוחר בחדר שלו אם להקליט. הקול נמחק אחרי התמלול ואישור המסקנות, ולכל המאוחר אחרי שבוע.</p>${stageFields(m.stages.length === 5 ? m.stages : T.stages)}</fieldset>${ed && h`<div class="row end"><button class="btn main big">${nw ? "יצירת המפגש" : "שמירה"}</button></div>`}</form>`);
  function leaders(s) { const mem = ME.members.filter(x => x.group_id === s.group_id).map(x => x.profile_id), o = Object.values(P).filter(p => p.active), r = p => p.id === s.leader_id ? 0 : mem.includes(p.id) ? 1 : p.id === ME.id ? 2 : 3; return o.sort((a, b) => r(a) - r(b) || nm(a.id).localeCompare(nm(b.id), "he")); }
  if (!nw) rsvpCard(m).then(c => { if (!live() || !c) return; $("#rs0").innerHTML = val(c); if ($("#cpl")) $("#cpl").onclick = () => copy($$("#rsc details:last-of-type p").map(p => p.textContent.split(", ").join("\n")).join("")); }).catch(e => console.error(e));
  $("#mf").onsubmit = e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)), row = { title: f.title.trim(), meeting_date: f.meeting_date, start_time: f.start_time || null, place: f.place.trim(), topic: f.topic.trim(), agenda: f.agenda.trim(), announced: !!f.ann, kind: f.kind, recording_enabled: !!f.rec, stages: readStages(f) };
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
    v.innerHTML = val(h`<div class="h-row"><h1>מנהלים וקבוצות</h1><div class="row"><button class="btn" id="im">ייבוא מאקסל</button><button class="btn" id="hc">קודים למנהלי החץ</button><button class="btn" id="ha">קודים לכל המוצגים</button><button class="btn main" id="ad">הוספת אדם</button></div></div>
      <details class="card"><summary><b>הקבוצות</b> <span class="cnt">${reg().length} קבוצות</span></summary><ul class="items plain">${reg().map(x => { const hd = ME.members.find(m => m.group_id === x.id && m.role === "head"); return h`<li><input data-gn="${x.id}" value="${x.name}" aria-label="שם הקבוצה" maxlength="40"><span>${hd ? "מנהל החץ: " + nm(hd.profile_id) : "עוד אין מנהל חץ"} · ${ME.members.filter(m => m.group_id === x.id).length} חברים${!x.active && " · לא פעילה"}</span><button class="btn sm" data-ga="${x.id}">${x.active ? "הפסקת פעילות" : "החזרה לפעילות"}</button></li>`; })}</ul><button class="btn sm" id="gA">הוספת קבוצה</button></details>
      <div class="row filt"><input id="fq" placeholder="חיפוש לפי שם, מוסד, יישוב או טלפון" value="${f}" aria-label="חיפוש"><select id="fg" aria-label="סינון לפי קבוצה"><option value="">כל הקבוצות</option>${reg().map(x => h`<option value="${x.id}" ${new Raw(g === x.id ? "selected" : "")}>${x.name}</option>`)}<option value="-" ${new Raw(g === "-" ? "selected" : "")}>בלי קבוצה</option></select><span class="hint">${show.length} מתוך ${L.length}</span></div>
      <div class="card scroll"><table><thead><tr><th>שם</th><th>מוסד</th><th>טלפון</th><th>קבוצה</th><th>תפקיד</th><th>כניסה</th><th></th></tr></thead><tbody>${show.map(p => { const m = mem(p.id); return h`<tr class="${p.active ? "" : "off"}"><td><b>${nm(p.id)}</b></td><td>${[p.institution, p.city].filter(Boolean).join(", ")}</td><td dir="ltr">${p.phone}</td><td>${m && gn(m.group_id)}</td><td>${p.role !== "principal" ? T.roles[p.role] : m && m.role === "head" ? T.roles.head : T.roles.principal}</td><td>${!p.active ? "חסום" : p.auth_user_id ? "יש" : "אין"}</td><td class="row"><button class="btn sm" data-e="${p.id}">עריכה</button><button class="btn sm" data-k="${p.id}" ${new Raw(p.active && p.phone ? "" : "disabled")}>${p.auth_user_id ? "קוד חדש" : "הנפקת קוד"}</button></td></tr>`; })}</tbody></table></div>`);
    $("#fq").oninput = e => { f = e.target.value.trim(); const c = e.target.selectionStart; draw(); const i = $("#fq"); i.focus(); i.setSelectionRange(c, c); }; $("#fg").onchange = e => { g = e.target.value; draw(); };
    $("#ad").onclick = () => person(); $$("[data-e]").forEach(b => b.onclick = () => person(L.find(p => p.id === b.dataset.e))); $("#im").onclick = importDlg;
    $$("[data-k]").forEach(b => b.onclick = () => busy(b, async () => { const p = L.find(x => x.id === b.dataset.k); if (p.auth_user_id && !await ask(`להנפיק קוד חדש ל${nm(p.id)}? הקוד הקודם יפסיק לפעול.`, "קוד חדש")) return; codeBox([await code(p)], reload); }));
    $("#hc").onclick = e => busy(e.target, async () => { const hs = ME.members.filter(m => m.kind === "regular" && m.role === "head").map(m => L.find(p => p.id === m.profile_id)).filter(p => p && p.active && p.phone && !p.auth_user_id); if (!hs.length) return toast("לכל מנהלי החץ שנקבעו כבר יש כניסה, או שחסר להם טלפון"); if (!await ask(`להנפיק קודים ל-${hs.length} מנהלי חץ שעוד אין להם כניסה?`, "הנפקה")) return; const out = []; try { for (const p of hs) out.push(await code(p)); } finally { if (out.length) codeBox(out, reload); } });
    $("#ha").onclick = e => busy(e.target, async () => { const hs = show.filter(p => p.active && p.phone && !p.auth_user_id); if (!hs.length) return toast("לכל מי שמוצג ברשימה כבר יש כניסה, או שחסר טלפון"); if (!await ask(`להנפיק קודים ל-${hs.length} מנהלים שמוצגים ברשימה ועוד אין להם כניסה? הקודים יוצגו פעם אחת.`, "הנפקה")) return; const out = []; let er = null; for (const p of hs) { e.target.textContent = `מנפיק ${out.length + 1} מתוך ${hs.length}`; try { out.push(await code(p)); } catch (x) { er = x; break; } } if (er) toast(`נעצר אחרי ${out.length}. ${heErr(er)}`, true); if (out.length) codeBox(out, reload); else reload(); });
    $$("[data-gn]").forEach(i => i.onchange = async () => { const n = i.value.trim(); if (!n) return draw(); try { await q(sb.from("groups").update({ name: n }).eq("id", i.dataset.gn)); toast("נשמר"); await load(); } catch (e) { toast(heErr(e), true); } });
    $$("[data-ga]").forEach(b => b.onclick = () => busy(b, async () => { const x = ME.groups.find(y => y.id === b.dataset.ga); await q(sb.from("groups").update({ active: !x.active }).eq("id", x.id)); await reload(); }));
    $("#gA").onclick = e => busy(e.target, async () => { let n = reg().length + 1; while (ME.groups.some(x => x.name === "קבוצה " + n)) n++; await q(sb.from("groups").insert({ name: "קבוצה " + n, position: n })); await reload(); });
  }
  function person(p) {
    const x = p || { title: "", first_name: "", last_name: "", phone: "", email: "", institution: "", city: "", role: "principal", active: true }, m = p && mem(p.id), i = (n, t, o = "") => h`<label>${t}<input name="${n}" value="${x[n]}" ${new Raw(o)}></label>`;
    const d = modal(h`<h2>${p ? "עריכת פרטים" : "הוספת אדם"}</h2><form><div class="grid2">${i("title", "תואר")}${i("first_name", "שם פרטי", "required")}${i("last_name", "שם משפחה", "required")}${i("phone", "טלפון", 'dir="ltr" inputmode="tel"')}${i("email", "מייל", 'dir="ltr" type="email"')}${i("institution", "מוסד")}${i("city", "יישוב")}
      <label>הרשאה<select name="role">${["principal", "inspector", "admin"].map(r => h`<option value="${r}" ${new Raw(x.role === r ? "selected" : "")}>${T.roles[r]}</option>`)}</select></label><label>קבוצה<select name="group"><option value="">בלי קבוצה</option>${reg().map(y => h`<option value="${y.id}" ${new Raw(m && m.group_id === y.id ? "selected" : "")}>${y.name}</option>`)}</select></label>
      <label class="chk"><input type="checkbox" name="head" ${new Raw(m && m.role === "head" ? "checked" : "")}> מנהל החץ של הקבוצה</label><label class="chk"><input type="checkbox" name="active" ${new Raw(x.active ? "checked" : "")}> פעיל</label></div><p class="err" role="alert"></p><div class="row end"><button type="button" class="btn" data-x>ביטול</button><button class="btn main">שמירה</button></div></form>`, { wide: true });
    $("form", d.el).onsubmit = e => { e.preventDefault(); const y = Object.fromEntries(new FormData(e.target)), err = $(".err", d.el), ph = cleanPhone(y.phone); err.textContent = "";
      if (y.phone.trim() && !okPhone(ph)) return err.textContent = "מספר הטלפון אינו תקין"; if (y.head && !y.group) return err.textContent = "כדי לקבוע מנהל חץ בוחרים קבוצה"; if (p && p.id === ME.id && (y.role !== "admin" || !y.active)) return err.textContent = "אי אפשר להסיר את ההרשאה של עצמכם"; if (p && p.auth_user_id && !ph) return err.textContent = "אי אפשר למחוק טלפון של מי שיש לו כניסה";
      const row = { title: y.title.trim(), first_name: y.first_name.trim(), last_name: y.last_name.trim(), phone: ph || null, email: y.email.trim() || null, institution: y.institution.trim(), city: y.city.trim(), role: y.role, active: !!y.active };
      busy($(".main", d.el), async () => { let id = p && p.id; if (p) { const re = p.auth_user_id && p.phone !== ph; await q(sb.from("profiles").update(row).eq("id", id)); if (re) await fn({ action: "phone", profile_id: id }); } else [{ id }] = await q(sb.from("profiles").insert(row).select("id"));
        if ((m ? m.group_id : "") !== y.group || (m && (m.role === "head") !== !!y.head) || (!m && y.group)) await rpc("app_set_membership", { p_profile: id, p_group: y.group || null, p_role: y.head ? "head" : "member" }); d.close(); toast("נשמר"); await reload(); }); };
  }
  function importDlg() {
    const C = T.import_columns, d = modal(h`<h2>ייבוא מנהלים מאקסל</h2><p>העמודות: ${C.join(", ")}. בעמודה "מנהל חץ" כותבים כן או לא.</p><div class="row"><button class="btn sm" id="tp">הורדת קובץ לדוגמה</button><input type="file" id="fi" accept=".xlsx,.csv" aria-label="בחירת קובץ"></div><div id="pv"></div>`, { wide: true });
    $("#tp").onclick = () => download("מנהלים לייבוא.csv", csv([C]), "text/csv");
    $("#fi").onchange = async e => { const box = $("#pv"), file = e.target.files[0]; if (!file) return; let R; try { R = await readTable(file); } catch (x) { box.innerHTML = val(h`<p class="err">${/[א-ת]/.test(x.message) ? x.message : "לא הצלחתי לקרוא את הקובץ. שמרו אותו כ-xlsx ונסו שוב"}</p>`); return; }
      const nrm = s => String(s || "").replace(/["'׳״\s]/g, ""), hd = (R[0] || []).map(x => nrm(x).replace(/^ראשה?ח$/, nrm(C[8]))), ix = C.map(c => hd.indexOf(nrm(c))), miss = C.filter((c, i) => ix[i] < 0 && [1, 2, 5].includes(i));
      if (miss.length) { box.innerHTML = val(h`<p class="err">חסרות עמודות: ${miss.join(", ")}. בדקו שהכותרות בשורה הראשונה.</p>`); return; }
      const seen = {}, heads = {}, rows = R.slice(1).map((r, n) => { const c = i => ix[i] < 0 ? "" : String(r[ix[i]] ?? "").trim(), x = { title: c(0), first_name: c(1), last_name: c(2), institution: c(3), city: c(4), phone: cleanPhone(c(5)), email: c(6), group: c(7), head: /^(כן|v|x|1|true)$/i.test(c(8)) }, er = [], wa = [];
        if (!x.first_name || !x.last_name) er.push("חסר שם"); if (!c(5)) er.push("חסר טלפון"); else if (!okPhone(x.phone)) er.push("טלפון לא תקין"); else if (seen[x.phone]) er.push("טלפון כפול, מופיע גם בשורה " + seen[x.phone]); else seen[x.phone] = n + 2;
        if (x.head && !x.group) er.push("מנהל חץ בלי קבוצה"); if (x.head && x.group) { if (heads[x.group]) er.push("כבר יש מנהל חץ לקבוצה הזו, בשורה " + heads[x.group]); else heads[x.group] = n + 2; }
        if (x.group && !reg().some(y => y.name === x.group)) wa.push("קבוצה חדשה תיווצר"); if (!x.group) wa.push("בלי קבוצה"); if (L.some(p => p.phone === x.phone)) wa.push("קיים, הפרטים יעודכנו"); return { x, er, wa, n: n + 2 }; });
      const bad = rows.filter(r => r.er.length).length;
      box.innerHTML = val(h`<p class="${bad ? "err" : "ok"}">${rows.length} שורות. ${bad ? `ב-${bad} שורות יש טעות. תקנו בקובץ ובחרו אותו שוב.` : "הכול תקין."}</p><div class="scroll short"><table><thead><tr><th>שורה</th><th>שם</th><th>טלפון</th><th>קבוצה</th><th>הערות</th></tr></thead><tbody>${rows.map(r => h`<tr><td>${r.n}</td><td>${[r.x.title, r.x.first_name, r.x.last_name].join(" ")}</td><td dir="ltr">${r.x.phone}</td><td>${r.x.group}${r.x.head && " (מנהל חץ)"}</td><td>${r.er.length > 0 && h`<span class="err">${r.er.join(", ")}</span> `}${r.wa.join(", ")}</td></tr>`)}</tbody></table></div><div class="row end"><button class="btn main" id="sv2" ${new Raw(bad || !rows.length ? "disabled" : "")}>ייבוא ${rows.length} שורות</button></div>`);
      $("#sv2").onclick = b => busy(b.target, async () => { const r = await rpc("app_import_principals", { p_rows: rows.map(y => y.x) }); d.close(); toast(`נוספו ${r.added}, עודכנו ${r.updated}`); await reload(); }); };
  }
  draw();
};
ROUTES.settings = async v => {
  v.innerHTML = val(h`<h1>הגדרות וגיבוי</h1><section class="card"><h2>גיבוי</h2><p>קובץ אחד עם כל הנתונים. כדאי להוריד אחרי כל מפגש ולשמור במקום בטוח, כי יש בו פרטי קשר.</p><button class="btn main" id="bu">${T.buttons.backup}</button>
    <h3 class="gap">גיבוי אוטומטי</h3><p>האתר שומר לבד גיבוי בכל לילה, ומחזיק את 14 האחרונים. הוא מגן מפני מחיקה בטעות. הוא נשמר באותו שרת, ולכן כדאי להמשיך להוריד עותק למחשב אחרי כל מפגש.</p><div id="bl"><p class="hint">טוען...</p></div></section>
    <section class="card"><h2>עלויות</h2><p>הערכה של האתר, מחמירה מעט. היתרה המדויקת מופיעה בחשבון של כל שירות. כשינוצלו 70% תופיע כאן ובדף הבית התראה.</p><div id="cs"></div><p class="hint">אחרי הטענה חדשה מעדכנים כאן את הסכום, והספירה מתחילה מחדש. האתר עצמו אינו יכול להטעין או לחייב.</p></section>
    <section class="card"><h2>תמלול וסיכומים</h2><p>בודקים שהמפתחות של שירות התמלול ושל שירות הסיכומים הוגדרו ופועלים. כדאי לבדוק שבוע לפני מפגש, ויום לפניו.</p><button class="btn" id="ck">בדיקת החיבורים</button><div id="cr"></div></section>
    <form class="card" id="xf"><h2>מבנה האתר</h2><label>מי רואה את "בית המנהלים"?<select name="home">${[["admin", "רק אני"], ["staff", "אני והמפקח"], ["all", "כולם"]].map(([k, t]) => h`<option value="${k}" ${new Raw(SITE().home === k ? "selected" : "")}>${t}</option>`)}</select></label><p class="hint">מי שאינו רואה אותו נכנס ישר לחדר הסדנאות.</p><label class="chk"><input type="checkbox" name="insp" ${new Raw(SITE().insp ? "checked" : "")}> לאפשר למפקח להיכנס לכל חדר ולהקליט (לתקופת הניסויים)</label><br><label class="chk"><input type="checkbox" name="stages" ${new Raw(SITE().stages ? "checked" : "")}> להפעיל שלבים ושעון בזמן השיחה</label><br><label class="chk"><input type="checkbox" name="split" ${new Raw(split() ? "checked" : "")}> להפריד בין חדר הסדנאות לבית המנהלים</label><p class="hint">בלי הסימון האחרון, האתר חוזר למבנה הקודם וכולם רואים הכול.</p><div class="row end"><button class="btn main">שמירה</button></div></form>
    <form class="card" id="sf"><h2>ברירת המחדל למפגש חדש</h2>${stageFields(SET.stages_default || T.stages)}<div class="row end"><button class="btn main">שמירה</button></div></form>
    <form class="card" id="cf"><h2>קרדיט בראש האתר</h2><label>שורה ראשונה<input name="a" maxlength="120" value="${(SET.credit || {}).a || ""}"></label><label>בפינה<input name="b" maxlength="80" value="${(SET.credit || {}).b || ""}"></label><p class="hint">מופיע לכל מי שמחובר. ריק = לא מופיע.</p><div class="row end"><button class="btn main">שמירה</button></div></form>
    <form class="card" id="gf"><h2>מונחים מקצועיים לתמלול</h2><label>מונח בכל שורה<textarea name="g" rows="8">${(SET.glossary || []).join("\n")}</textarea></label><p class="hint">הרשימה עוזרת לתמלול לזהות מונחים. לא כותבים כאן שמות של אנשים.</p><div class="row end"><button class="btn main">שמירה</button></div></form>`);
  const bk = async () => { try { const L = await rpc("app_backups"); if ($("#bl")) { $("#bl").innerHTML = val(L.length ? h`<details><summary>הגיבוי האחרון: ${new Date(L[0].made_at).toLocaleString("he-IL", { dateStyle: "short", timeStyle: "short" })} (${L.length} שמורים)</summary><ul class="items plain">${L.map(b => h`<li><b>${new Date(b.made_at).toLocaleString("he-IL", { dateStyle: "short", timeStyle: "short" })}</b><button class="btn sm" data-bg="${b.id}">הורדה</button></li>`)}</ul></details>` : h`<p class="hint">הגיבוי הראשון ייווצר הלילה.</p>`);
    $$("[data-bg]").forEach(b => b.onclick = () => busy(b, async () => { const d = await rpc("app_backup_get", { p_id: +b.dataset.bg }); download(`merhav-menahalim-auto-${String(d.exported_at).slice(0, 10)}.json`, JSON.stringify(d), "application/json"); })); } } catch (e) { if ($("#bl")) $("#bl").innerHTML = val(h`<p class="err">${heErr(e)}</p>`); } };
  const cs = async () => { try { const L = await rpc("app_costs"); if (!$("#cs")) return; $("#cs").innerHTML = val(L.map(c => { const p = +c.amount ? Math.min(100, Math.round(c.spent / c.amount * 100)) : 0; return h`<div class="cost"><div class="row"><b class="grow">${c.kind === "stt" ? "תמלול (Soniox)" : "סיכומים (Claude)"}</b><span>נוצלו כ-${c.spent} מתוך ${c.amount} דולר</span><button class="btn sm" data-cb="${c.kind}">הוטען סכום חדש</button></div><div class="meter"><i style="width:${p}%" class="${p >= 70 ? "hot" : ""}"></i></div></div>`; }));
    $$("[data-cb]").forEach(b => b.onclick = () => { const d = modal(h`<h2>היתרה אחרי ההטענה</h2><form><label>כמה דולרים יש עכשיו בחשבון?<input name="n" type="number" min="0" max="1000" step="0.01" required dir="ltr"></label><div class="row end"><button type="button" class="btn" data-x>ביטול</button><button class="btn main">שמירה</button></div></form>`); $("form", d.el).onsubmit = e => { e.preventDefault(); busy($(".main", d.el), async () => { const r = await q(sb.from("budgets").update({ amount: +e.target.n.value, since: new Date().toISOString() }).eq("kind", b.dataset.cb).select("kind")); if (!r.length) throw { message: "not_allowed" }; d.close(); toast("נשמר"); cs(); }); }; }); } catch (e) { if ($("#cs")) $("#cs").innerHTML = val(h`<p class="err">${heErr(e)}</p>`); } };
  bk(); cs();
  $("#bu").onclick = e => busy(e.target, backup); $("#ck").onclick = e => busy(e.target, async () => { $("#cr").innerHTML = '<p class="hint">בודק...</p>'; let r; try { r = await ai({ action: "check" }); } catch (x) { $("#cr").innerHTML = ""; throw x; } const t = s => s === "ok" ? h`<span class="ok">פועל</span>` : h`<span class="err">${s === "missing" ? "עוד לא הוגדר מפתח" : s}</span>`; $("#cr").innerHTML = val(h`<p>תמלול (Soniox): ${t(r.stt)}${r.region && ` · הקול מעובד ב${r.region}`}</p><p>סיכומים (Claude): ${t(r.ai)}</p>`); }); const sv = (k, x, b) => busy(b, async () => { const r = await q(sb.from("settings").update({ value: x }).eq("key", k).select("key")); if (!r.length) throw { message: "not_allowed" }; SET[k] = x; toast("נשמר"); });
  $("#sf").onsubmit = e => { e.preventDefault(); sv("stages_default", readStages(Object.fromEntries(new FormData(e.target))), $("button", e.target)); }; $("#xf").onsubmit = e => { e.preventDefault(); const f = e.target, x = { split: f.split.checked, home: f.home.value, stages: f.stages.checked, insp: f.insp.checked }; busy($("button", f), async () => { await q(sb.from("settings").upsert({ key: "site", value: x })); SET.site = x; toast("נשמר"); shell(); route(); }); }; $("#cf").onsubmit = e => { e.preventDefault(); const x = { a: e.target.a.value.trim(), b: e.target.b.value.trim() }; busy($("button", e.target), async () => { await q(sb.from("settings").upsert({ key: "credit", value: x })); SET.credit = x; toast("נשמר"); shell(); route(); }); }; $("#gf").onsubmit = e => { e.preventDefault(); sv("glossary", [...new Set(e.target.g.value.split("\n").map(s => s.trim()).filter(Boolean))], $("button", e.target)); };
};

boot();