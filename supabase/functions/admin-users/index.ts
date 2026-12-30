// כניסות לאתר: הנפקת קוד אישי, שינוי טלפון, והתקנה ראשונה. הפונקציה עוקפת את ההרשאות, ולכן בודקת בעצמה מי פנה.
import { createClient } from "npm:@supabase/supabase-js@2.117.2";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
const mail = (phone: string) => phone + "@u.merhav-menahalim.pages.dev";
const okPhone = (p: unknown): p is string => typeof p === "string" && /^0\d{8,9}$/.test(p);
function newCode() { let s = ""; while (s.length < 8) { const b = crypto.getRandomValues(new Uint8Array(1))[0]; if (b < 250) s += b % 10; } return s; }
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const url = Deno.env.get("SUPABASE_URL")!;
  const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
  let b: Record<string, unknown>; try { b = await req.json(); } catch { return json({ error: "בקשה לא תקינה" }, 400); }

  if (b.action === "setup") {
    const s = (k: string) => String(b[k] ?? "").trim().slice(0, 60);
    if (!okPhone(b.phone) || !s("first_name") || !s("last_name")) return json({ error: "חסרים פרטים" }, 400);
    const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(b.token ?? "")));
    const hash = [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, "0")).join("");
    const { data: ok } = await db.rpc("app_use_setup_token", { p_hash: hash });
    if (ok !== true) return json({ error: "הקישור כבר נוצל, או שפג תוקפו" }, 403);
    const code = newCode();
    const { data: u, error } = await db.auth.admin.createUser({ email: mail(b.phone), password: code, email_confirm: true });
    if (error) { console.error("setup user", error.message); return json({ error: "יצירת הכניסה נכשלה. צריך קישור חדש" }, 500); }
    const { error: e2 } = await db.from("profiles").insert({ auth_user_id: u.user.id, title: s("title"), first_name: s("first_name"), last_name: s("last_name"), phone: b.phone, role: "admin" });
    if (e2) { console.error("setup profile", e2.message); await db.auth.admin.deleteUser(u.user.id); return json({ error: "שמירת הפרטים נכשלה. צריך קישור חדש" }, 500); }
    return json({ code });
  }

  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer /, "");
  const { data: who } = await db.auth.getUser(jwt);
  if (!who?.user) return json({ error: "אין הרשאה" }, 401);
  const { data: me } = await db.from("profiles").select("role,active").eq("auth_user_id", who.user.id).maybeSingle();
  if (!me || !me.active || me.role !== "admin") return json({ error: "אין הרשאה" }, 403);

  const { data: p } = await db.from("profiles").select("id,auth_user_id,phone,active").eq("id", String(b.profile_id ?? "")).maybeSingle();
  if (!p || !p.active || !okPhone(p.phone)) return json({ error: "לא נמצא אדם פעיל עם מספר טלפון תקין" }, 400);
  if (b.action === "code") {
    const code = newCode();
    if (p.auth_user_id) {
      const { error } = await db.auth.admin.updateUserById(p.auth_user_id, { password: code, email: mail(p.phone), email_confirm: true });
      if (error) { console.error("code", error.message); return json({ error: "הנפקת הקוד נכשלה" }, 500); }
    } else {
      const { data: u, error } = await db.auth.admin.createUser({ email: mail(p.phone), password: code, email_confirm: true });
      if (error) { console.error("create", error.message); return json({ error: /already/i.test(error.message) ? "כבר יש כניסה עם מספר הטלפון הזה" : "הנפקת הקוד נכשלה" }, 500); }
      const { error: e2 } = await db.from("profiles").update({ auth_user_id: u.user.id }).eq("id", p.id);
      if (e2) { await db.auth.admin.deleteUser(u.user.id); return json({ error: "הנפקת הקוד נכשלה" }, 500); }
    }
    return json({ code });
  }
  if (b.action === "phone" && p.auth_user_id) {
    const { error } = await db.auth.admin.updateUserById(p.auth_user_id, { email: mail(p.phone), email_confirm: true });
    if (error) { console.error("phone", error.message); return json({ error: "הטלפון נשמר, אבל הכניסה לא עודכנה. הנפיקו קוד חדש" }, 500); }
    return json({ ok: true });
  }
  return json({ error: "פעולה לא מוכרת" }, 400);
});
