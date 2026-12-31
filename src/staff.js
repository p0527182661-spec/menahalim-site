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
