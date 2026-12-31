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
