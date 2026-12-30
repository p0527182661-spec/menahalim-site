// שליחת עדכונים במייל למי שנרשם, דרך תיבת ה-Gmail של המתי"א. פועלת רק אם הוגדרו GMAIL_USER ו-GMAIL_APP_PASSWORD.
// מי שפונה לכאן סתם אינו יכול לבחור נמען או תוכן: נשלח רק מה שכבר ממתין במסד. לא שולחים בשישי, בשבת, בערב חג ובחג.
import { createClient } from "npm:@supabase/supabase-js@2.117.2";
import nodemailer from "npm:nodemailer@7.0.11";
const env = (k: string) => (Deno.env.get(k) ?? "").trim();
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json; charset=utf-8" } });
const SITE = "https://merhav-menahalim.pages.dev";
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const fmt = new Intl.DateTimeFormat("en-u-ca-hebrew", { timeZone: "Asia/Jerusalem", day: "numeric", month: "long" });
const HAG = new Set(["1 Tishri", "2 Tishri", "10 Tishri", "15 Tishri", "22 Tishri", "15 Nisan", "21 Nisan", "6 Sivan"]);
export function rest(d: Date) {
  const day = (x: Date) => new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Jerusalem", weekday: "short" }).format(x);
  const hag = (x: Date) => { const p = fmt.formatToParts(x), g = (t: string) => p.find((y) => y.type === t)?.value ?? ""; return HAG.has(`${g("day")} ${g("month")}`); };
  const h = +new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jerusalem", hour: "2-digit", hour12: false }).format(d), next = new Date(d.getTime() + 864e5);
  return ["Fri", "Sat"].includes(day(d)) || hag(d) || hag(next) || h < 8 || h >= 21;
}
Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  if (!env("GMAIL_USER") || !env("GMAIL_APP_PASSWORD")) return json({ ok: true, off: true });
  if (rest(new Date())) return json({ ok: true, rest: true });
  const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await db.rpc("app_outbox_take"); if (error) { console.error("take", error.message); return json({ error: "db" }, 500); }
  if (!data.length) return json({ ok: true, sent: 0 });
  const t = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user: env("GMAIL_USER"), pass: env("GMAIL_APP_PASSWORD").replace(/\s/g, "") } }); let sent = 0;
  for (const m of data) {
    try {
      await t.sendMail({ from: { name: "מרחב המנהלים", address: env("GMAIL_USER") }, to: m.email, subject: m.subject,
        text: `${m.body}\n\nלצפייה ולתשובה: ${SITE}/#/help\nלהפסקת העדכונים: ${SITE}/#/mine`,
        html: `<div dir="rtl" style="font:16px Arial;color:#1d2433;text-align:right"><h2 style="color:#20328d">${esc(m.subject)}</h2><p style="white-space:pre-wrap">${esc(m.body)}</p><p><a href="${SITE}/#/help">לצפייה ולתשובה באתר</a></p><p style="font-size:13px;color:#566074">קיבלת את ההודעה כי נרשמת לעדכונים במרחב המנהלים. <a href="${SITE}/#/mine">להפסקת העדכונים</a></p></div>` });
      await db.rpc("app_outbox_sent", { p_id: m.id }); sent++;
    } catch (e) { console.error("mail", m.id, (e as { code?: string }).code ?? (e as Error).name); }
  }
  return json({ ok: true, sent });
});
