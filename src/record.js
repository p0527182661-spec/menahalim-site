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
function recBar() { let b = $("#recbar"); const show = Rec.on && location.hash !== "#/room/" + Rec.sid; if (!show) { if (b) b.remove(); return; } if (!b) { b = document.createElement("a"); b.id = "recbar"; b.className = "noprint"; document.body.append(b); } b.href = "#/room/" + Rec.sid; b.textContent = "ההקלטה פועלת. חזרה לחדר הקבוצה"; }
addEventListener("rec", recBar); addEventListener("hashchange", recBar);
addEventListener("beforeunload", e => { if (Rec.on) { e.preventDefault(); e.returnValue = ""; } });
const mmss = ms => Math.floor(ms / 60000) + ":" + String(Math.floor(ms / 1000) % 60).padStart(2, "0");
async function showTranscript(sid, name) {
  const L = []; for (let p = 0; ; p += 1000) { const d = await q(sb.from("transcript_segments").select("start_ms,speaker,body").eq("session_id", sid).order("start_ms").order("id").range(p, p + 999)); L.push(...d); if (d.length < 1000) break; }
  modal(h`<h2>תמלול הדיון${name && ": " + name}</h2><p class="hint">התמלול אוטומטי, ויש בו שגיאות. מספרי הדוברים עלולים להתחלף באמצע.</p>${L.length ? h`<div class="scroll tall">${L.map(x => h`<p><small dir="ltr">${mmss(x.start_ms)}</small> <b>${x.speaker}</b> ${x.body}</p>`)}</div>` : h`<p class="empty">עוד אין תמלול.</p>`}<div class="row end"><button class="btn main" data-x>סגירה</button></div>`, { wide: true });
}
const sumView = s => s && s.enough ? h`<div class="sum"><small>סיכום אוטומטי, לא נבדק</small><p>${s.challenge}</p>${s.inquiry.length > 0 && h`<b>מהחקר</b><ul>${s.inquiry.map(x => h`<li>${x}</li>`)}</ul>`}${s.insights.length > 0 && h`<b>תובנות ועצות</b><ul>${s.insights.map(x => h`<li>${x}</li>`)}</ul>`}</div>` : "";
