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
