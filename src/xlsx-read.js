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
