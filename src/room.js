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
