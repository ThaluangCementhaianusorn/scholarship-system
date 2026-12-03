// ทะเบียนนักเรียน นักศึกษา และครูที่ปรึกษา (ฐานข้อมูลของระบบทุนเอง)
// คัดลอกจากระบบคนดีศรีท่าหลวง / นำเข้าไฟล์ Excel, CSV / สร้างจากข้อมูลที่มีในระบบ
// ใช้ตรวจบัตร QR ได้ทันที (Relay ไม่ต้องรอเซิร์ฟเวอร์ภายนอก) และดูประวัติการได้รับทุน/การสมัครทุนรายคน
import { $, $$, esc, num, thDate, thDateTime, icon, badge, toast, modal, confirmBox, formGrid, readForm, empty } from './ui.js';
import { LEVELS, STATUS } from './model.js';
import { store } from './store.js';
import { CONFIG } from './config.js';
import { shell, run, appDetail, downloadCSV, opt } from './admin.js';

const db = () => store.db;
const rerender = () => window.dispatchEvent(new Event('rerender'));
const st = { tab: 'students', q: '', dept: '', level: '', adv: '', flag: '', limit: 100, view: 'table' };
const SUB = [['students', 'นักเรียน นักศึกษา', 'graduation'], ['advisors', 'ครูที่ปรึกษา', 'users'], ['import', 'นำเข้า / ตั้งค่า', 'upload']];
const lc = (s) => String(s || '').toLowerCase();
const deptName = (id) => db().departments.find((d) => d.id === id)?.name || '';
const deptShort = (s) => (deptName(s.departmentId) || s.dept || '-').replace('แผนกวิชา', '');
const advName = (id) => db().advisors.find((a) => a.id === id)?.name || '';
const hasQr = (s) => !!(s.qrHash || s.qr);
const hasSig = (s) => /^[0-9a-f]{12}$/.test(s.qrSig || '');

// ---------- บัตร QR เข้าสู่ระบบ (สแกนด้วยกล้องมือถือ → เปิดระบบทุนและเข้าสู่ระบบอัตโนมัติ) ----------
const loginUrl = (s) => `${location.origin}${location.pathname}#/q/${encodeURIComponent(s.id)}/${s.qrSig}`;
const QR_LIB = 'https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js';
let qrLibP = null;
function loadQrLib() {
  if (window.qrcode) return Promise.resolve();
  qrLibP = qrLibP || new Promise((ok, bad) => document.head.append(Object.assign(document.createElement('script'), { src: QR_LIB, onload: ok, onerror: () => { qrLibP = null; bad(new Error('โหลดตัวสร้าง QR Code ไม่สำเร็จ')); } })));
  return qrLibP;
}
/** SVG ของ QR Code (ขยายเต็มกล่องได้) — ต้องโหลด loadQrLib() ก่อน */
function qrSvg(text) {
  const q = window.qrcode(0, 'M'); q.addData(text); q.make();
  const n = q.getModuleCount(); const m = 2; let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + m} ${r + m}h1v1h-1z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + m * 2} ${n + m * 2}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
/** เติมรูป QR ลงทุกช่อง [data-qr="<รหัส>"] ในหน้า */
async function fillQrs(root) {
  const boxes = $$('[data-qr]', root); if (!boxes.length) return;
  try { await loadQrLib(); } catch (e) { boxes.forEach((b) => (b.textContent = e.message)); return; }
  const byId = new Map(db().students.map((s) => [s.id, s]));
  for (const b of boxes) { const s = byId.get(b.dataset.qr); if (s && hasSig(s)) b.innerHTML = qrSvg(loginUrl(s)); }
}
const cardHtml = (s) => `<div class="qr-card"><div class="qr-card-head"><b>${esc(CONFIG.orgShort || 'วิทยาลัยเทคนิคท่าหลวงซิเมนต์ไทยอนุสรณ์')}</b><small>บัตรเข้าสู่ระบบทุนการศึกษา</small></div>
  <div class="qr-img" data-qr="${esc(s.id)}">${hasSig(s) ? '' : '<span class="muted small">ยังไม่มีข้อมูล QR</span>'}</div>
  <div class="qr-card-body"><b>${esc(s.name || '-')}</b><code>${esc(s.id)}</code><small class="muted">${esc(s.level || '')}${esc(s.classYear || '')} · ${esc(deptShort(s))}</small></div></div>`;

function showStudentQr(s) {
  if (!hasSig(s)) return toast('นักศึกษาคนนี้ยังไม่มีข้อมูล QR — ไปที่ "นำเข้า / ตั้งค่า" แล้วกดดึงข้อมูลจากระบบคนดีศรีท่าหลวงอีกครั้ง', 'warning');
  modal({
    title: `บัตร QR เข้าสู่ระบบ · ${s.name}`, size: 'sm',
    body: `<div class="qr-single">${cardHtml(s)}</div><p class="muted small center">สแกนด้วยกล้องมือถือ หรือปุ่ม "สแกน QR Code บัตรนักศึกษา" ในระบบ → เข้าสู่ระบบทุนอัตโนมัติ</p>`,
    actions: `<button class="btn ghost" data-copy>${icon('link')} คัดลอกลิงก์</button><button class="btn primary" data-print>${icon('printer')} พิมพ์บัตร</button>`,
    onMount(m) {
      fillQrs(m);
      $('[data-copy]', m).onclick = async () => { try { await navigator.clipboard.writeText(loginUrl(s)); toast('คัดลอกลิงก์เข้าสู่ระบบแล้ว'); } catch { toast('คัดลอกไม่สำเร็จ', 'warning'); } };
      $('[data-print]', m).onclick = () => printCards([s]);
    },
  });
}

// พิมพ์บัตร QR (A4 แผ่นละ 8 บัตร)
async function printCards(list) {
  list = list.filter(hasSig);
  if (!list.length) return toast('ไม่มีนักศึกษาที่มีข้อมูล QR ในรายการนี้', 'warning');
  const w = window.open('', '_blank');
  if (!w) return toast('เบราว์เซอร์บล็อกหน้าต่างใหม่ — กรุณาอนุญาต pop-up', 'warning');
  w.document.write('<p style="font-family:sans-serif">กำลังสร้างบัตร QR...</p>');
  try { await loadQrLib(); } catch (e) { w.close(); return toast(e.message, 'critical'); }
  const org = esc(CONFIG.orgShort || 'วิทยาลัยเทคนิคท่าหลวงซิเมนต์ไทยอนุสรณ์');
  const cards = list.map((s) => `<div class="c"><div class="h"><b>${org}</b><small>บัตรเข้าสู่ระบบทุนการศึกษา</small></div><div class="q">${qrSvg(loginUrl(s))}</div><div class="n"><b>${esc(s.name || '-')}</b><span>${esc(s.id)}</span><small>${esc(s.level || '')}${esc(s.classYear || '')} · ${esc(deptShort(s))}</small></div></div>`).join('');
  w.document.open();
  w.document.write(`<!doctype html><html lang="th"><head><meta charset="utf-8"><title>บัตร QR นักศึกษา (${list.length} ใบ)</title>
<link href="https://fonts.googleapis.com/css2?family=Anuphan:wght@400;600&display=swap" rel="stylesheet"><style>
@page{size:A4;margin:10mm}*{box-sizing:border-box}body{margin:0;font-family:Anuphan,sans-serif;color:#111}
.g{display:grid;grid-template-columns:repeat(2,1fr);gap:6mm}
.c{border:1px dashed #999;border-radius:4mm;padding:4mm;display:grid;grid-template-columns:34mm 1fr;grid-template-rows:auto 1fr;gap:2mm 4mm;height:62mm;break-inside:avoid}
.h{grid-column:1/3;border-bottom:2px solid #D99B26;padding-bottom:1.5mm;font-size:10pt;line-height:1.3}.h small{display:block;color:#555;font-size:8.5pt}
.q svg{width:34mm;height:34mm;display:block}.n{display:flex;flex-direction:column;justify-content:center;gap:1mm;font-size:10.5pt}.n span{font-family:monospace;font-size:11pt}.n small{color:#555;font-size:9pt}
</style></head><body><div class="g">${cards}</div><script>document.fonts.ready.then(function(){setTimeout(function(){print()},300)})<\/script></body></html>`);
  w.document.close();
}

// ประวัติทุน/ใบสมัครรายคน (คำนวณครั้งเดียวต่อข้อมูลชุดหนึ่ง)
let idx = { db: null };
function index() {
  if (idx.db === db()) return idx;
  const rec = new Map(); const apps = new Map();
  for (const r of db().recipients) if (r.studentId) { const k = lc(r.studentId); if (!rec.has(k)) rec.set(k, []); rec.get(k).push(r); }
  for (const a of db().applications) { const k = lc(a.student?.studentId); if (!k) continue; if (!apps.has(k)) apps.set(k, []); apps.get(k).push(a); }
  const advisees = new Map();
  for (const s of db().students) if (s.advisorId) advisees.set(s.advisorId, (advisees.get(s.advisorId) || 0) + 1);
  idx = { db: db(), rec, apps, advisees };
  return idx;
}
const recOf = (sid) => index().rec.get(lc(sid)) || [];
const appsOf = (sid) => index().apps.get(lc(sid)) || [];
const sumAmt = (l) => l.reduce((t, r) => t + (Number(r.amount) || 0), 0);

// ---------- จับคู่แผนกวิชา (ชื่อจากระบบคนดีศรีท่าหลวง/ไฟล์ → แผนกในระบบทุน) ----------
const dkey = (s) => String(s || '').replace(/^แผนกวิชา|^แผนก|^สาขาวิชา|^สาขา/, '').replace(/\s+/g, '');
function matchDept(name, map) {
  const n = dkey(name);
  if (!n) return '';
  if (map && map[name] !== undefined) return map[name];
  const ds = db().departments;
  const hit = ds.find((d) => dkey(d.name) === n) || ds.find((d) => d.id === name) || ds.find((d) => { const k = dkey(d.name); return k && (k.includes(n) || n.includes(k)); });
  return hit ? hit.id : '';
}
function parseLevel(v, cy) {
  const s = String(v || '');
  const m = s.match(/(ปวช|ปวส)\.?\s*(\d)?/);
  const level = m ? `${m[1]}.` : /ส/.test(s) ? 'ปวส.' : /ช/.test(s) ? 'ปวช.' : '';
  return { level, classYear: String(cy || (m && m[2]) || '').replace(/\D/g, '').slice(0, 1) };
}
async function sha256hex(s) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// ======================= PAGE =======================
export const registry = {
  title: 'บุคลากร · ทะเบียนนักศึกษา', live: true, admin: 'registry',
  render(v, params) {
    if (params?.[0] && SUB.some((s) => s[0] === params[0])) st.tab = params[0];
    const d = db();
    const active = d.students.filter((s) => s.active !== false);
    const withRec = active.filter((s) => recOf(s.id).length).length;
    const kpis = `<div class="kpis reg-kpis">
      ${kpi('graduation', 'นักเรียน นักศึกษาในทะเบียน', num(active.length), `${num(d.students.length - active.length)} ระงับ/จบการศึกษา`)}
      ${kpi('users', 'ครูที่ปรึกษา', num(d.advisors.filter((a) => a.active !== false).length), `${num(active.filter((s) => s.advisorId).length)} คนมีครูที่ปรึกษา`)}
      ${kpi('qr', 'ผูกบัตร QR แล้ว (สแกนเข้าทันที)', num(active.filter(hasQr).length), `${active.length ? Math.round((active.filter(hasQr).length / active.length) * 100) : 0}% ของทะเบียน`)}
      ${kpi('award', 'เคยได้รับทุน', num(withRec), `${num(d.applications.length)} ใบสมัครทั้งหมด`)}</div>`;
    const nav = `<nav class="subtabs">${SUB.map(([k, l, ic]) => `<a href="#/admin/registry/${k}" class="${k === st.tab ? 'active' : ''}">${icon(ic)} ${l}</a>`).join('')}</nav>`;
    const inner = st.tab === 'advisors' ? advisorsView() : st.tab === 'import' ? importView() : studentsView();
    return shell('registry', kpis + nav + inner);
  },
  mount(el) {
    if (st.tab === 'advisors') mountAdvisors(el);
    else if (st.tab === 'import') mountImport(el);
    else mountStudents(el);
  },
};
const kpi = (ic, label, val, sub) => `<article class="kpi"><div class="kpi-ic">${icon(ic)}</div><div class="kpi-body"><span class="kpi-label">${label}</span><div class="kpi-value">${val}</div><small class="muted">${sub}</small></div></article>`;

// ======================= นักเรียน นักศึกษา =======================
function filteredStudents() {
  const q = lc(st.q).trim();
  return db().students.filter((s) => {
    if (st.dept && s.departmentId !== st.dept) return false;
    if (st.level && `${s.level}${s.classYear}` !== st.level && s.level !== st.level) return false;
    if (st.adv && (st.adv === '-' ? s.advisorId : s.advisorId !== st.adv)) return false;
    if (st.flag === 'rec' && !recOf(s.id).length) return false;
    if (st.flag === 'app' && !appsOf(s.id).length) return false;
    if (st.flag === 'noqr' && hasQr(s)) return false;
    if (st.flag === 'off' && s.active !== false) return false;
    if (!st.flag && s.active === false) return false;
    return !q || lc(`${s.id} ${s.name} ${advName(s.advisorId)} ${s.dept}`).includes(q);
  }).sort((a, b) => String(a.id).localeCompare(String(b.id)));
}
function studentsView() {
  const list = filteredStudents();
  const shown = list.slice(0, st.limit);
  const lv = LEVELS.flatMap((l) => (l === 'ปวช.' ? ['1', '2', '3'] : ['1', '2']).map((y) => `${l}${y}`));
  return `<div class="filters">
      <label class="search">${icon('search')}<input id="rq" type="search" placeholder="ค้นหารหัส / ชื่อ / ครูที่ปรึกษา" value="${esc(st.q)}"></label>
      <select data-rf="dept">${opt('', 'ทุกแผนกวิชา', st.dept)}${db().departments.map((d) => opt(d.id, d.name.replace('แผนกวิชา', ''), st.dept)).join('')}</select>
      <select data-rf="level">${opt('', 'ทุกระดับชั้น', st.level)}${LEVELS.map((l) => opt(l, `${l} ทุกชั้นปี`, st.level)).join('')}${lv.map((l) => opt(l, l, st.level)).join('')}</select>
      <select data-rf="adv">${opt('', 'ครูที่ปรึกษาทุกท่าน', st.adv)}${opt('-', '— ยังไม่มีครูที่ปรึกษา —', st.adv)}${[...db().advisors].sort((a, b) => a.name.localeCompare(b.name, 'th')).map((a) => opt(a.id, a.name, st.adv)).join('')}</select>
      <select data-rf="flag">${opt('', 'ที่ใช้งานอยู่', st.flag)}${opt('rec', 'เคยได้รับทุน', st.flag)}${opt('app', 'เคยยื่นสมัครทุน', st.flag)}${opt('noqr', 'ยังไม่ผูกบัตร QR', st.flag)}${opt('off', 'ระงับ / จบการศึกษา', st.flag)}</select>
      <button class="btn primary" id="addSt">${icon('plus')} เพิ่มนักศึกษา</button></div>
    <div class="reg-qrbar"><div class="seg-tabs reg-view"><button class="${st.view === 'cards' ? '' : 'active'}" data-view-mode="table">${icon('list')} รายชื่อ</button><button class="${st.view === 'cards' ? 'active' : ''}" data-view-mode="cards">${icon('qr')} บัตร QR</button></div>
      <span class="muted small">${num(list.filter(hasSig).length)} จาก ${num(list.length)} คนมี QR เข้าสู่ระบบ — สแกนด้วยกล้องมือถือแล้วเข้าระบบทุนอัตโนมัติ</span>
      <button class="btn ghost" id="printQr">${icon('printer')} พิมพ์บัตร QR (${num(list.filter(hasSig).length)} ใบ)</button></div>
    ${st.view === 'cards' ? `<div class="qr-grid">${shown.map(cardHtml).join('') || empty('ไม่พบนักศึกษาตามเงื่อนไข', 'graduation')}</div>
      <div class="table-foot">แสดง ${num(shown.length)} จาก ${num(list.length)} คน ${list.length > shown.length ? `<button class="btn ghost sm" id="more">แสดงเพิ่ม</button>` : ''}</div>` : `
    <article class="card flush">${shown.length ? `<div class="table-wrap"><table class="table hover"><thead><tr><th>รหัส / ชื่อ-สกุล</th><th>ระดับ / แผนกวิชา</th><th>ครูที่ปรึกษา</th><th class="n">ทุนที่ได้รับ</th><th class="n">ใบสมัคร</th><th>สถานะ</th><th class="n">จัดการ</th></tr></thead><tbody>
      ${shown.map((s) => { const r = recOf(s.id); const a = appsOf(s.id); return `<tr data-view="${esc(s.id)}" class="clickable">
        <td><b>${esc(s.name || '-')}</b><small class="block muted"><code>${esc(s.id)}</code></small></td>
        <td>${esc(s.level || '-')}${esc(s.classYear || '')}<small class="block muted">${esc(deptShort(s))}</small></td>
        <td>${esc(advName(s.advisorId) || '-')}</td>
        <td class="n">${r.length ? `<b>${r.length}</b> ทุน<small class="block muted">${num(sumAmt(r))} บาท</small>` : '<span class="muted">-</span>'}</td>
        <td class="n">${a.length ? `<b>${a.length}</b><small class="block muted">${esc(STATUS[a[a.length - 1].status]?.label || '')}</small>` : '<span class="muted">-</span>'}</td>
        <td>${s.active === false ? badge('ระงับ', 'critical') : badge('ใช้งาน', 'good')}${hasQr(s) ? `<small class="block">${badge('บัตร QR', 'info', 'qr')}</small>` : ''}</td>
        <td class="n nowrap">${hasSig(s) ? `<button class="icon-btn" data-sqr="${esc(s.id)}" aria-label="บัตร QR" title="บัตร QR เข้าสู่ระบบ">${icon('qr')}</button>` : ''}<button class="icon-btn" data-sedit="${esc(s.id)}" aria-label="แก้ไข">${icon('edit')}</button><button class="icon-btn danger" data-sdel="${esc(s.id)}" aria-label="ลบ">${icon('trash')}</button></td></tr>`; }).join('')}
      </tbody></table></div>` : empty(db().students.length ? 'ไม่พบนักศึกษาตามเงื่อนไข' : 'ยังไม่มีข้อมูลในทะเบียน — ไปที่แท็บ "นำเข้า / ตั้งค่า" เพื่อคัดลอกจากระบบคนดีศรีท่าหลวงหรือนำเข้าไฟล์', 'graduation')}
      <div class="table-foot">แสดง ${num(shown.length)} จาก ${num(list.length)} คน ${list.length > shown.length ? `<button class="btn ghost sm" id="more">แสดงเพิ่ม</button>` : ''}</div></article>`}`;
}
function mountStudents(el) {
  let t = 0;
  $('#rq', el).oninput = (e) => { st.q = e.target.value; st.limit = 100; clearTimeout(t); t = setTimeout(() => { rerender(); setTimeout(() => { const i = $('#rq'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }); }, 250); };
  $$('[data-rf]', el).forEach((s) => (s.onchange = () => { st[s.dataset.rf] = s.value; st.limit = 100; rerender(); }));
  $('#more', el)?.addEventListener('click', () => { st.limit += 200; rerender(); });
  $('#addSt', el).onclick = () => editStudent(null);
  $$('[data-view-mode]', el).forEach((b) => (b.onclick = () => { st.view = b.dataset.viewMode; st.limit = st.view === 'cards' ? 60 : 100; rerender(); }));
  $('#printQr', el).onclick = () => printCards(filteredStudents());
  $$('[data-sqr]', el).forEach((b) => (b.onclick = () => showStudentQr(db().students.find((s) => s.id === b.dataset.sqr))));
  $$('.qr-card', el).forEach((c) => (c.onclick = () => { const id = c.querySelector('[data-qr]')?.dataset.qr; if (id) studentProfile(id); }));
  fillQrs(el);
  $$('[data-view]', el).forEach((tr) => (tr.onclick = (e) => { if (!e.target.closest('button')) studentProfile(tr.dataset.view); }));
  $$('[data-sedit]', el).forEach((b) => (b.onclick = () => editStudent(db().students.find((s) => s.id === b.dataset.sedit))));
  $$('[data-sdel]', el).forEach((b) => (b.onclick = async () => {
    const s = db().students.find((x) => x.id === b.dataset.sdel);
    if (await confirmBox(`ลบ ${s.name} (${s.id}) ออกจากทะเบียน? (ประวัติทุนและใบสมัครยังอยู่ครบ)`, { okText: 'ลบ', tone: 'danger' })) run('deleteStudent', { id: s.id }, `ลบนักศึกษา ${s.id} จากทะเบียน`, 'ลบแล้ว');
  }));
}

export function studentProfile(sid) {
  const s = db().students.find((x) => lc(x.id) === lc(sid)) || { id: sid, name: recOf(sid)[0]?.name || '' };
  const recs = [...recOf(sid)].sort((a, b) => String(b.year).localeCompare(String(a.year)));
  const apps = [...appsOf(sid)].sort((a, b) => String(b.submittedAt).localeCompare(String(a.submittedAt)));
  const adv = db().advisors.find((a) => a.id === s.advisorId);
  const acct = db().users.find((u) => lc(u.username) === lc(sid));
  const spName = (id) => db().sponsors.find((x) => x.id === id)?.name || '';
  modal({
    title: `${s.name || sid}`, size: 'lg',
    body: `<div class="profile-head"><div class="avatar">${icon('graduation')}</div><div><b>${esc(s.name || '-')}</b><small class="block muted">รหัสนักศึกษา <code>${esc(s.id)}</code> · ${esc(s.level || '')}${esc(s.classYear || '')} · ${esc(deptShort(s))}</small>
        <div class="badges">${s.active === false ? badge('ระงับ / จบการศึกษา', 'critical') : badge('ใช้งาน', 'good')}${hasQr(s) ? badge('ผูกบัตร QR แล้ว', 'info', 'qr') : badge('ยังไม่ผูกบัตร QR', 'neutral')}${acct ? badge('มีบัญชีในระบบทุน', 'info', 'user') : ''}</div></div></div>
      <dl class="dl cols-2"><dt>ครูที่ปรึกษา</dt><dd>${esc(adv?.name || '-')}${adv?.phone ? ` · ${esc(adv.phone)}` : ''}</dd>
        <dt>โทรศัพท์ / อีเมล</dt><dd>${esc([s.phone, s.email].filter(Boolean).join(' · ') || '-')}</dd>
        <dt>แหล่งข้อมูล</dt><dd>${esc({ tldee: 'ระบบคนดีศรีท่าหลวง', file: 'นำเข้าไฟล์', users: 'ข้อมูลในระบบทุน', manual: 'เพิ่มเอง' }[s.src] || '-')} · ปรับปรุง ${thDateTime(s.updatedAt || s.createdAt)}</dd>
        ${s.note ? `<dt>หมายเหตุ</dt><dd>${esc(s.note)}</dd>` : ''}</dl>
      <h4>${icon('award')} ประวัติการได้รับทุน <span class="muted small">(${recs.length} ทุน · ${num(sumAmt(recs))} บาท)</span></h4>
      ${recs.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>ปี</th><th>ทุนการศึกษา</th><th>แหล่งทุน</th><th class="n">จำนวนเงิน</th></tr></thead><tbody>
        ${recs.map((r) => `<tr><td>${esc(r.year)}</td><td>${esc(r.scholarshipTitle)}${r.appId ? `<small class="block muted">จากใบสมัครออนไลน์</small>` : ''}</td><td>${esc(spName(r.sponsorId) || '-')}</td><td class="n">${num(r.amount)}</td></tr>`).join('')}
        </tbody></table></div>` : `<p class="muted">ยังไม่เคยได้รับทุน</p>`}
      <h4>${icon('clipboard')} การยื่นสมัครทุน <span class="muted small">(${apps.length} ใบสมัคร)</span></h4>
      ${apps.length ? `<div class="table-wrap"><table class="table hover"><thead><tr><th>เลขที่</th><th>ทุนที่สมัคร</th><th>วันที่ยื่น</th><th>สถานะ</th><th></th></tr></thead><tbody>
        ${apps.map((a) => `<tr><td><code>${esc(a.code)}</code></td><td>${esc(db().scholarships.find((x) => x.id === a.scholarshipId)?.title || '-')}<small class="block muted">ปี ${esc(a.year)}</small></td><td>${thDate(a.submittedAt)}</td><td>${badge(STATUS[a.status]?.label, STATUS[a.status]?.tone)}</td><td class="n"><button class="btn ghost sm" data-app="${esc(a.id)}">${icon('eye')} ดู</button></td></tr>`).join('')}
        </tbody></table></div>` : `<p class="muted">ยังไม่เคยยื่นสมัครทุนผ่านระบบ</p>`}`,
    actions: `<button class="btn ghost" data-close>ปิด</button>${hasSig(s) ? `<button class="btn ghost" data-qrcard>${icon('qr')} บัตร QR เข้าสู่ระบบ</button>` : ''}${db().students.some((x) => x.id === s.id) ? `<button class="btn primary" data-edit>${icon('edit')} แก้ไขข้อมูล</button>` : ''}`,
    onMount(m, api) {
      $$('[data-app]', m).forEach((b) => (b.onclick = () => { api.close(); setTimeout(() => appDetail(b.dataset.app), 200); }));
      $('[data-edit]', m)?.addEventListener('click', () => { api.close(); setTimeout(() => editStudent(s), 200); });
      $('[data-qrcard]', m)?.addEventListener('click', () => { api.close(); setTimeout(() => showStudentQr(s), 200); });
    },
  });
}

function editStudent(s) {
  const isNew = !s;
  const advOpts = [...db().advisors].sort((a, b) => a.name.localeCompare(b.name, 'th')).map((a) => ({ value: a.id, label: a.name }));
  const fields = [
    { name: 'id', label: 'รหัสนักศึกษา', required: true, pattern: '[0-9A-Za-z._\\-]{2,20}' },
    { name: 'name', label: 'ชื่อ-สกุล (พร้อมคำนำหน้า)', required: true, span: 2 },
    { name: 'level', label: 'ระดับชั้น', type: 'select', empty: '—', options: LEVELS.map((l) => ({ value: l, label: l })) },
    { name: 'classYear', label: 'ชั้นปี', type: 'select', empty: '—', options: ['1', '2', '3'].map((y) => ({ value: y, label: y })) },
    { name: 'departmentId', label: 'แผนกวิชา', type: 'select', empty: '—', options: db().departments.map((d) => ({ value: d.id, label: d.name.replace('แผนกวิชา', '') })) },
    { name: 'advisorId', label: 'ครูที่ปรึกษา', type: 'select', empty: '— ไม่ระบุ —', options: advOpts, span: 2 },
    { name: 'active', label: 'สถานะ', type: 'checkbox', text: 'กำลังศึกษา (ใช้งาน)' },
    { name: 'phone', label: 'โทรศัพท์' }, { name: 'email', label: 'อีเมล', type: 'email' },
    { name: 'note', label: 'หมายเหตุ', span: 3 },
  ];
  modal({
    title: isNew ? 'เพิ่มนักศึกษาในทะเบียน' : `แก้ไขข้อมูล · ${s.name}`, size: 'lg',
    body: `<form id="sForm" novalidate>${formGrid(fields, { active: true, ...(s || {}) })}</form>`,
    actions: `<button class="btn ghost" data-close>ยกเลิก</button><button class="btn primary" data-save>${icon('check')} บันทึก</button>`,
    onMount(m, api) {
      const f = $('#sForm', m);
      if (!isNew) f.elements.id.readOnly = true;
      $('[data-save]', m).onclick = async () => {
        if (!f.checkValidity()) return f.reportValidity();
        const vals = readForm(f, fields);
        if (await run('saveStudent', { student: vals, isNew }, `${isNew ? 'เพิ่ม' : 'แก้ไข'}นักศึกษา ${vals.id}`)) api.close();
      };
    },
  });
}

// ======================= ครูที่ปรึกษา =======================
const af = { q: '', dept: '' };
function advisorsView() {
  const { advisees } = index();
  const q = lc(af.q);
  const list = db().advisors.filter((a) => (!af.dept || a.departmentId === af.dept) && (!q || lc(`${a.id} ${a.name} ${a.dept}`).includes(q))).sort((a, b) => a.name.localeCompare(b.name, 'th'));
  const stat = (a) => { const ss = db().students.filter((s) => s.advisorId === a.id); const recs = ss.flatMap((s) => recOf(s.id)); return { n: ss.length, got: ss.filter((s) => recOf(s.id).length).length, amt: sumAmt(recs) }; };
  return `<div class="filters"><label class="search">${icon('search')}<input id="aq" type="search" placeholder="ค้นหาชื่อครูที่ปรึกษา" value="${esc(af.q)}"></label>
      <select id="adept">${opt('', 'ทุกแผนกวิชา', af.dept)}${db().departments.map((d) => opt(d.id, d.name.replace('แผนกวิชา', ''), af.dept)).join('')}</select>
      <button class="btn primary" id="addAdv">${icon('plus')} เพิ่มครูที่ปรึกษา</button></div>
    <article class="card flush">${list.length ? `<div class="table-wrap"><table class="table hover"><thead><tr><th>ครูที่ปรึกษา</th><th>แผนกวิชา</th><th class="n">นักศึกษาในที่ปรึกษา</th><th class="n">ได้รับทุน</th><th class="n">ยอดทุนรวม (บาท)</th><th class="n">จัดการ</th></tr></thead><tbody>
      ${list.map((a) => { const x = stat(a); return `<tr data-aview="${esc(a.id)}" class="clickable"><td><b>${esc(a.name)}</b><small class="block muted"><code>${esc(a.id)}</code>${a.phone ? ` · ${esc(a.phone)}` : ''}</small></td><td>${esc((deptName(a.departmentId) || a.dept || '-').replace('แผนกวิชา', ''))}</td>
        <td class="n">${num(advisees.get(a.id) || 0)}</td><td class="n">${num(x.got)}</td><td class="n">${num(x.amt)}</td>
        <td class="n nowrap"><button class="icon-btn" data-aedit="${esc(a.id)}" aria-label="แก้ไข">${icon('edit')}</button><button class="icon-btn danger" data-adel="${esc(a.id)}" aria-label="ลบ">${icon('trash')}</button></td></tr>`; }).join('')}
      </tbody></table></div>` : empty('ยังไม่มีครูที่ปรึกษาในทะเบียน — คัดลอกจากระบบคนดีศรีท่าหลวงได้ที่แท็บ "นำเข้า / ตั้งค่า"', 'users')}
      <div class="table-foot">${num(list.length)} ท่าน</div></article>`;
}
function mountAdvisors(el) {
  $('#aq', el).onchange = (e) => { af.q = e.target.value; rerender(); };
  $('#adept', el).onchange = (e) => { af.dept = e.target.value; rerender(); };
  $('#addAdv', el).onclick = () => editAdvisor(null);
  $$('[data-aview]', el).forEach((tr) => (tr.onclick = (e) => { if (!e.target.closest('button')) advisorProfile(tr.dataset.aview); }));
  $$('[data-aedit]', el).forEach((b) => (b.onclick = () => editAdvisor(db().advisors.find((a) => a.id === b.dataset.aedit))));
  $$('[data-adel]', el).forEach((b) => (b.onclick = async () => {
    const a = db().advisors.find((x) => x.id === b.dataset.adel);
    if (await confirmBox(`ลบครูที่ปรึกษา ${a.name}? (นักศึกษาในที่ปรึกษาจะเป็น "ไม่ระบุ")`, { okText: 'ลบ', tone: 'danger' })) run('deleteAdvisor', { id: a.id }, `ลบครูที่ปรึกษา ${a.name}`, 'ลบแล้ว');
  }));
}
function advisorProfile(id) {
  const a = db().advisors.find((x) => x.id === id);
  const ss = db().students.filter((s) => s.advisorId === id).sort((x, y) => String(x.id).localeCompare(String(y.id)));
  modal({
    title: `ครูที่ปรึกษา · ${a.name}`, size: 'lg',
    body: `<p class="muted">${esc((deptName(a.departmentId) || a.dept || '').replace('แผนกวิชา', 'แผนกวิชา'))}${a.phone ? ` · โทร ${esc(a.phone)}` : ''}${a.email ? ` · ${esc(a.email)}` : ''}</p>
      ${ss.length ? `<div class="table-wrap"><table class="table hover"><thead><tr><th>นักศึกษาในที่ปรึกษา (${ss.length} คน)</th><th>ระดับ</th><th class="n">ทุนที่ได้รับ</th><th class="n">ใบสมัคร</th></tr></thead><tbody>
      ${ss.map((s) => { const r = recOf(s.id); return `<tr class="clickable" data-sv="${esc(s.id)}"><td><b>${esc(s.name)}</b><small class="block muted"><code>${esc(s.id)}</code></small></td><td>${esc(s.level)}${esc(s.classYear || '')}</td><td class="n">${r.length ? `${r.length} ทุน · ${num(sumAmt(r))}` : '-'}</td><td class="n">${appsOf(s.id).length || '-'}</td></tr>`; }).join('')}
      </tbody></table></div>` : empty('ยังไม่มีนักศึกษาในที่ปรึกษา', 'users')}`,
    actions: `<button class="btn ghost" data-close>ปิด</button>`,
    onMount(m, api) { $$('[data-sv]', m).forEach((tr) => (tr.onclick = () => { api.close(); setTimeout(() => studentProfile(tr.dataset.sv), 200); })); },
  });
}
function editAdvisor(a) {
  const isNew = !a;
  const fields = [
    { name: 'id', label: 'รหัสครู (ตรงกับระบบคนดีศรีท่าหลวง ถ้ามี)', pattern: '[0-9A-Za-z._\\-]{2,20}', placeholder: 'เว้นว่าง = สร้างให้อัตโนมัติ' },
    { name: 'name', label: 'ชื่อ-สกุล (พร้อมคำนำหน้า)', required: true, span: 2 },
    { name: 'departmentId', label: 'แผนกวิชา', type: 'select', empty: '—', options: db().departments.map((d) => ({ value: d.id, label: d.name.replace('แผนกวิชา', '') })) },
    { name: 'phone', label: 'โทรศัพท์' }, { name: 'email', label: 'อีเมล', type: 'email' },
    { name: 'active', label: 'สถานะ', type: 'checkbox', text: 'ใช้งาน' },
  ];
  modal({
    title: isNew ? 'เพิ่มครูที่ปรึกษา' : `แก้ไข · ${a.name}`, size: 'md',
    body: `<form id="aForm" novalidate>${formGrid(fields, { active: true, ...(a || {}) })}</form>`,
    actions: `<button class="btn ghost" data-close>ยกเลิก</button><button class="btn primary" data-save>${icon('check')} บันทึก</button>`,
    onMount(m, api) {
      const f = $('#aForm', m);
      if (!isNew) f.elements.id.readOnly = true;
      $('[data-save]', m).onclick = async () => {
        if (!f.checkValidity()) return f.reportValidity();
        const vals = readForm(f, fields);
        if (await run('saveAdvisor', { advisor: vals, isNew }, `${isNew ? 'เพิ่ม' : 'แก้ไข'}ครูที่ปรึกษา ${vals.name}`)) api.close();
      };
    },
  });
}

// ======================= นำเข้า / ตั้งค่า =======================
function importView() {
  const r = db().meta?.registry || {};
  return `<div class="grid g-2">
    <form class="card" id="tldeeForm" autocomplete="off"><h3>${icon('refresh')} คัดลอกจากระบบคนดีศรีท่าหลวง</h3>
      <p class="muted">ดึงรายชื่อนักเรียน นักศึกษา ครูที่ปรึกษา และข้อมูลบัตร QR มาเก็บในระบบทุน — นักศึกษาสแกนบัตรเข้าสู่ระบบได้ทันทีโดยไม่ต้องรอระบบคนดีศรีท่าหลวง (กดซ้ำได้เพื่ออัปเดตข้อมูลล่าสุด)</p>
      <div class="form-grid"><div class="field"><label for="tdId">รหัสผู้ใช้ระบบคนดีศรีท่าหลวง</label><input id="tdId" required placeholder="ผู้ดูแลระบบ หรือครู" autocomplete="off"></div>
        <div class="field span-2"><label for="tdPw">รหัสผ่าน</label><input id="tdPw" type="password" required autocomplete="new-password"></div></div>
      <p class="hint">${icon('key')} ใช้บัญชีผู้ดูแลระบบหรือครูของระบบคนดีศรีท่าหลวง — ระบบใช้รหัสผ่านเพื่อดึงข้อมูลครั้งนี้เท่านั้น ไม่มีการบันทึกรหัสผ่าน</p>
      <div id="tdProg" class="progress-line"></div>
      <button class="btn primary">${icon('download')} ดึงข้อมูลจากระบบคนดีศรีท่าหลวง</button>
      <p class="muted small">คัดลอกล่าสุด: ${r.tldeeAt ? thDateTime(r.tldeeAt) : 'ยังไม่เคย'}</p></form>
    <article class="card"><h3>${icon('upload')} นำเข้าไฟล์ Excel / CSV</h3>
      <p class="muted">หัวตาราง (แถวแรก) ใช้ชื่อภาษาไทยหรืออังกฤษได้ เช่น <code>รหัสนักศึกษา, ชื่อ-สกุล, ระดับชั้น, ชั้นปี, แผนกวิชา, ครูที่ปรึกษา, โทรศัพท์</code> — รหัสเดิมจะถูกปรับปรุงข้อมูล รหัสใหม่จะถูกเพิ่ม</p>
      <div class="form-grid"><div class="field"><label for="fType">ประเภทข้อมูล</label><select id="fType"><option value="students">นักเรียน นักศึกษา</option><option value="advisors">ครูที่ปรึกษา</option></select></div>
        <div class="field span-2"><label for="fFile">ไฟล์ (.xlsx, .xls, .csv)</label><input id="fFile" type="file" accept=".xlsx,.xls,.csv,text/csv"></div></div>
      <div class="btn-row"><button type="button" class="btn ghost sm" id="tplSt">${icon('download')} แบบฟอร์มนักศึกษา</button><button type="button" class="btn ghost sm" id="tplAdv">${icon('download')} แบบฟอร์มครูที่ปรึกษา</button></div>
      <p class="muted small">นำเข้าไฟล์ล่าสุด: ${r.fileAt ? thDateTime(r.fileAt) : 'ยังไม่เคย'}</p></article>
    <article class="card"><h3>${icon('database')} สร้างจากข้อมูลที่มีในระบบทุน</h3>
      <p class="muted">เพิ่มนักศึกษาจากบัญชีนักศึกษา รายชื่อผู้รับทุน และใบสมัครที่มีอยู่แล้วลงทะเบียน (ไม่แก้ไขข้อมูลที่มีในทะเบียนอยู่แล้ว)</p>
      <button class="btn ghost" id="fromUsers">${icon('refresh')} สร้าง/เติมทะเบียนจากข้อมูลในระบบ</button>
      <p class="muted small">ล่าสุด: ${r.usersAt ? thDateTime(r.usersAt) : 'ยังไม่เคย'}</p></article>
    <article class="card"><h3>${icon('download')} ส่งออกทะเบียน</h3><p class="muted">ดาวน์โหลดเป็น CSV เปิดด้วย Excel ได้ (รวมจำนวนทุนและยอดเงินที่ได้รับ)</p>
      <div class="btn-row"><button class="btn ghost" id="expSt">${icon('download')} นักเรียน นักศึกษา (CSV)</button><button class="btn ghost" id="expAdv">${icon('download')} ครูที่ปรึกษา (CSV)</button></div></article>
  </div>`;
}

const tldee = async (payload) => {
  const r = await fetch(CONFIG.tldeeApi, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) });
  let j; try { j = await r.json(); } catch { throw new Error('เชื่อมต่อระบบคนดีศรีท่าหลวงไม่สำเร็จ กรุณาลองใหม่'); }
  if (!j.ok) throw new Error(j.error || 'ระบบคนดีศรีท่าหลวงตอบกลับผิดพลาด');
  return j.data;
};

function mountImport(el) {
  // ----- คัดลอกจากระบบคนดีศรีท่าหลวง -----
  const f = $('#tldeeForm', el);
  f.onsubmit = async (e) => {
    e.preventDefault();
    const prog = $('#tdProg', el); const btn = $('button.primary', f);
    const id = $('#tdId', el).value.trim(); const pw = $('#tdPw', el).value;
    if (!id || !pw) return toast('กรุณากรอกรหัสผู้ใช้และรหัสผ่านระบบคนดีศรีท่าหลวง', 'warning');
    btn.disabled = true;
    try {
      prog.textContent = 'กำลังเข้าสู่ระบบคนดีศรีท่าหลวง...';
      const lg = await tldee({ action: 'login', id, password: pw });
      $('#tdPw', el).value = '';
      if (!['admin', 'teacher'].includes(lg.user?.role)) throw new Error('ต้องใช้บัญชีผู้ดูแลระบบหรือครูของระบบคนดีศรีท่าหลวง');
      prog.textContent = 'กำลังดึงรายชื่อครู นักศึกษา และข้อมูลบัตร QR (อาจใช้เวลาสักครู่)...';
      const [cfg, studs, qrs] = await Promise.all([tldee({ action: 'config' }), tldee({ action: 'students', token: lg.token, year: 'all' }), tldee({ action: 'qrCodes', token: lg.token })]);
      prog.textContent = 'กำลังเตรียมข้อมูล...';
      const sig = new Map((qrs || []).map((q) => [lc(q.id), q.sig]));
      const students = [];
      for (const s of studs || []) {
        const lv = parseLevel(s.level);
        const q = sig.get(lc(s.id));
        students.push({ id: String(s.id), name: s.name, level: lv.level, classYear: lv.classYear, dept: s.dept || '', advisorId: s.advisorId || '', advisorName: s.advisorName || '', active: true, qrHash: q ? await sha256hex(`${lc(s.id)}|${lc(q)}`) : '', qrSig: q ? lc(q) : '' });
      }
      const advisors = (cfg?.teachers || []).map((t) => ({ id: String(t.id), name: t.name, dept: t.dept || '', active: true }));
      prog.textContent = '';
      previewImport({ source: 'tldee', students, advisors, title: 'คัดลอกจากระบบคนดีศรีท่าหลวง' });
    } catch (err) { prog.textContent = ''; toast(err.message, 'critical'); } finally { btn.disabled = false; }
  };

  // ----- ไฟล์ Excel / CSV -----
  $('#tplSt', el).onclick = () => downloadCSV('แบบฟอร์มนักศึกษา.csv', ['รหัสนักศึกษา', 'ชื่อ-สกุล', 'ระดับชั้น', 'ชั้นปี', 'แผนกวิชา', 'ครูที่ปรึกษา', 'โทรศัพท์', 'อีเมล'], [['6720101001', 'นายตัวอย่าง ใจดี', 'ปวช.', '1', 'ช่างยนต์', 'นายครู ที่ปรึกษา', '0812345678', '']]);
  $('#tplAdv', el).onclick = () => downloadCSV('แบบฟอร์มครูที่ปรึกษา.csv', ['รหัสครู', 'ชื่อ-สกุล', 'แผนกวิชา', 'โทรศัพท์', 'อีเมล'], [['T001', 'นายครู ที่ปรึกษา', 'ช่างยนต์', '0812345678', '']]);
  $('#fFile', el).onchange = async (e) => {
    const file = e.target.files[0]; if (!file) return;
    try {
      const rows = await readTable(file);
      const type = $('#fType', el).value;
      const data = type === 'advisors' ? { advisors: rowsToAdvisors(rows), students: [] } : { students: rowsToStudents(rows), advisors: [] };
      if (!data.students.length && !data.advisors.length) throw new Error('ไม่พบข้อมูลที่ถูกต้องในไฟล์ (ตรวจสอบแถวหัวตารางและคอลัมน์รหัส)');
      previewImport({ source: 'file', ...data, title: `นำเข้าไฟล์ ${file.name}` });
    } catch (err) { toast(err.message, 'critical'); } finally { e.target.value = ''; }
  };

  // ----- จากข้อมูลในระบบ -----
  $('#fromUsers', el).onclick = async () => {
    const have = new Set(db().students.map((s) => lc(s.id)));
    const m = new Map();
    const add = (o) => { const k = lc(o.id); if (!o.id || have.has(k) || !/^[0-9A-Za-z\-_.]{2,20}$/.test(o.id)) return; const ex = m.get(k) || {}; m.set(k, Object.assign({}, o, Object.fromEntries(Object.entries(ex).filter(([, v]) => v)))); };
    db().users.filter((u) => u.role === 'student' && !u.sample).forEach((u) => add({ id: u.username, name: u.name, level: u.level, classYear: u.classYear, departmentId: u.departmentId, phone: u.phone, email: u.email, active: u.active !== false }));
    db().applications.forEach((a) => { const s = a.student || {}; add({ id: s.studentId, name: `${s.prefix || ''}${s.firstName || ''} ${s.lastName || ''}`.trim(), level: s.level, classYear: s.classYear, departmentId: s.departmentId, phone: s.phone, email: s.email }); });
    db().recipients.filter((r) => !r.sample).forEach((r) => add({ id: r.studentId, name: r.name, level: r.level, classYear: r.classYear, departmentId: r.departmentId }));
    const students = [...m.values()];
    if (!students.length) return toast('ข้อมูลในระบบมีอยู่ในทะเบียนครบแล้ว');
    if (!(await confirmBox(`เพิ่มนักศึกษา ${num(students.length)} คนจากข้อมูลในระบบลงทะเบียน?`, { okText: 'เพิ่มลงทะเบียน' }))) return;
    const r = await run('importRegistry', { source: 'users', students, advisors: [] }, `สร้างทะเบียนนักศึกษาจากข้อมูลในระบบ ${students.length} คน`, 'สร้างทะเบียนเรียบร้อย');
    if (r) toast(`เพิ่มใหม่ ${num(r.students.added)} คน`);
  };

  // ----- ส่งออก -----
  $('#expSt', el).onclick = () => downloadCSV(`ทะเบียนนักศึกษา_${new Date().toISOString().slice(0, 10)}.csv`, ['รหัสนักศึกษา', 'ชื่อ-สกุล', 'ระดับชั้น', 'ชั้นปี', 'แผนกวิชา', 'ครูที่ปรึกษา', 'โทรศัพท์', 'อีเมล', 'สถานะ', 'ผูกบัตร QR', 'จำนวนทุนที่ได้รับ', 'ยอดทุนรวม', 'จำนวนใบสมัคร'],
    db().students.map((s) => [s.id, s.name, s.level, s.classYear, deptName(s.departmentId) || s.dept, advName(s.advisorId), s.phone, s.email, s.active === false ? 'ระงับ' : 'ใช้งาน', hasQr(s) ? 'ใช่' : '', recOf(s.id).length, sumAmt(recOf(s.id)), appsOf(s.id).length]));
  $('#expAdv', el).onclick = () => downloadCSV(`ครูที่ปรึกษา_${new Date().toISOString().slice(0, 10)}.csv`, ['รหัสครู', 'ชื่อ-สกุล', 'แผนกวิชา', 'โทรศัพท์', 'อีเมล', 'จำนวนนักศึกษาในที่ปรึกษา'],
    db().advisors.map((a) => [a.id, a.name, deptName(a.departmentId) || a.dept, a.phone, a.email, index().advisees.get(a.id) || 0]));
}

// ตรวจทาน + จับคู่แผนกวิชาก่อนนำเข้า
function previewImport({ source, students, advisors, title }) {
  const raw = [...new Set([...students, ...advisors].filter((x) => !x.departmentId && x.dept).map((x) => x.dept))];
  const unmatched = raw.filter((n) => !matchDept(n));
  const exist = new Set(db().students.map((s) => lc(s.id)));
  const nNew = students.filter((s) => !exist.has(lc(s.id))).length;
  const nQr = students.filter((s) => s.qrHash).length;
  const nAdvLink = students.filter((s) => s.advisorId || s.advisorName).length;
  modal({
    title, size: 'lg',
    body: `<div class="kpis">${kpi('graduation', 'นักเรียน นักศึกษา', num(students.length), `ใหม่ ${num(nNew)} · ปรับปรุง ${num(students.length - nNew)}`)}${kpi('users', 'ครูที่ปรึกษา', num(advisors.length), `${num(nAdvLink)} คนมีครูที่ปรึกษา`)}${source === 'tldee' ? kpi('qr', 'ข้อมูลบัตร QR', num(nQr), 'สแกนเข้าระบบทุนได้ทันที') : ''}</div>
      ${unmatched.length ? `<h4>${icon('alert')} จับคู่แผนกวิชา</h4><p class="muted small">ชื่อแผนกต่อไปนี้ไม่ตรงกับแผนกในระบบทุน — เลือกแผนกที่ตรงกัน (เว้นว่างได้ ระบบจะเก็บชื่อเดิมไว้)</p>
        <div class="form-grid">${unmatched.map((n, i) => `<div class="field"><label>${esc(n)}</label><select data-map="${i}">${opt('', '— ไม่ระบุ —', '')}${db().departments.map((d) => opt(d.id, d.name.replace('แผนกวิชา', ''), '')).join('')}</select></div>`).join('')}</div>` : ''}
      <h4>ตัวอย่างข้อมูล</h4><div class="table-wrap"><table class="table"><thead><tr><th>รหัส</th><th>ชื่อ-สกุล</th><th>ระดับ</th><th>แผนกวิชา</th>${students.length ? '<th>ครูที่ปรึกษา</th>' : ''}</tr></thead><tbody>
      ${(students.length ? students : advisors).slice(0, 8).map((x) => `<tr><td><code>${esc(x.id)}</code></td><td>${esc(x.name)}</td><td>${esc(x.level || '')}${esc(x.classYear || '')}</td><td>${esc(deptName(x.departmentId || matchDept(x.dept)) || x.dept || '-')}</td>${students.length ? `<td>${esc(x.advisorName || advisors.find((a) => a.id === x.advisorId)?.name || advName(x.advisorId) || '-')}</td>` : ''}</tr>`).join('')}
      </tbody></table></div><p class="muted small">ข้อมูลที่มีอยู่แล้วจะถูกปรับปรุงเฉพาะช่องที่มีค่า — ประวัติทุนและใบสมัครไม่ถูกแก้ไข</p><div id="impProg" class="progress-line"></div>`,
    actions: `<button class="btn ghost" data-close>ยกเลิก</button><button class="btn primary" data-go>${icon('check')} นำเข้า ${num(students.length + advisors.length)} รายการ</button>`,
    onMount(m, api) {
      $('[data-go]', m).onclick = async (e) => {
        const map = {};
        $$('[data-map]', m).forEach((s) => { map[unmatched[Number(s.dataset.map)]] = s.value; });
        const fix = (x) => Object.assign({}, x, { departmentId: x.departmentId || matchDept(x.dept, map) });
        e.target.disabled = true;
        $('#impProg', m).textContent = 'กำลังบันทึกลงฐานข้อมูล...';
        const r = await run('importRegistry', { source, students: students.map(fix), advisors: advisors.map(fix) }, `${title} (${students.length} นักศึกษา / ${advisors.length} ครู)`, 'นำเข้าเรียบร้อย');
        if (r) { toast(`นักศึกษา: ใหม่ ${num(r.students.added)} · ปรับปรุง ${num(r.students.updated)} | ครู: ใหม่ ${num(r.advisors.added)} · ปรับปรุง ${num(r.advisors.updated)}`); api.close(); st.tab = 'students'; location.hash = '#/admin/registry/students'; }
        else { e.target.disabled = false; $('#impProg', m).textContent = ''; }
      };
    },
  });
}

// ---------- อ่านไฟล์ตาราง ----------
const XLSX_URL = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
let xlsxP = null;
function loadXlsx() {
  if (window.XLSX) return Promise.resolve();
  xlsxP = xlsxP || new Promise((ok, bad) => document.head.append(Object.assign(document.createElement('script'), { src: XLSX_URL, onload: ok, onerror: () => { xlsxP = null; bad(new Error('โหลดตัวอ่านไฟล์ Excel ไม่สำเร็จ')); } })));
  return xlsxP;
}
async function readTable(file) {
  if (/\.csv$/i.test(file.name) || file.type === 'text/csv') return parseCSV((await file.text()).replace(/^﻿/, ''));
  await loadXlsx();
  const wb = window.XLSX.read(await file.arrayBuffer(), { type: 'array' });
  return window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: '' });
}
function parseCSV(text) {
  const rows = []; let row = []; let cell = ''; let q = false;
  const sep = (text.split('\n')[0].match(/\t/g) || []).length > (text.split('\n')[0].match(/,/g) || []).length ? '\t' : ',';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === sep) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
// หาคอลัมน์จากชื่อหัวตาราง (ไทย/อังกฤษ)
function cols(head, spec) {
  const h = head.map((x) => String(x || '').replace(/\s+/g, '').toLowerCase());
  const out = {};
  for (const [k, names] of Object.entries(spec)) out[k] = h.findIndex((x) => names.some((n) => x === n || (n.length > 3 && x.includes(n))));
  return out;
}
const cell = (r, i) => (i >= 0 ? String(r[i] ?? '').trim() : '');
function headerRow(rows) { const i = rows.findIndex((r) => r.filter((x) => String(x).trim()).length >= 2); return i < 0 ? 0 : i; }
function rowsToStudents(rows) {
  const hi = headerRow(rows);
  const c = cols(rows[hi] || [], {
    id: ['รหัสนักศึกษา', 'รหัสนักเรียน', 'รหัสประจำตัว', 'รหัส', 'studentid', 'id'], prefix: ['คำนำหน้า', 'คำนำหน้าชื่อ', 'prefix'], first: ['ชื่อ', 'firstname'], last: ['นามสกุล', 'สกุล', 'lastname'],
    name: ['ชื่อ-สกุล', 'ชื่อ-นามสกุล', 'ชื่อสกุล', 'ชื่อนามสกุล', 'fullname', 'name'], level: ['ระดับชั้น', 'ระดับ', 'level'], cy: ['ชั้นปี', 'classyear', 'year'],
    dept: ['แผนกวิชา', 'แผนก', 'สาขาวิชา', 'สาขา', 'department', 'dept'], adv: ['ครูที่ปรึกษา', 'advisor', 'advisorname'], advId: ['รหัสครูที่ปรึกษา', 'advisorid'],
    phone: ['โทรศัพท์', 'เบอร์โทร', 'phone', 'tel'], email: ['อีเมล', 'email'], status: ['สถานะ', 'status'],
  });
  if (c.id < 0) throw new Error('ไม่พบคอลัมน์ "รหัสนักศึกษา" ในแถวหัวตาราง');
  if (c.name === c.first) c.first = -1;
  return rows.slice(hi + 1).map((r) => {
    const id = cell(r, c.id).replace(/\s/g, '');
    const name = cell(r, c.name) || `${cell(r, c.prefix)}${cell(r, c.first)} ${cell(r, c.last)}`.trim();
    const lv = parseLevel(cell(r, c.level), cell(r, c.cy));
    const status = cell(r, c.status);
    return { id, name, level: lv.level, classYear: lv.classYear, dept: cell(r, c.dept), departmentId: matchDept(cell(r, c.dept)) || '', advisorId: cell(r, c.advId), advisorName: cell(r, c.adv), phone: cell(r, c.phone), email: cell(r, c.email), active: !/ระงับ|พ้น|ลาออก|จบ|inactive/i.test(status) };
  }).filter((s) => /^[0-9A-Za-z\-_.]{2,20}$/.test(s.id) && s.name);
}
function rowsToAdvisors(rows) {
  const hi = headerRow(rows);
  const c = cols(rows[hi] || [], { id: ['รหัสครู', 'รหัส', 'id'], name: ['ชื่อ-สกุล', 'ชื่อ-นามสกุล', 'ชื่อสกุล', 'ชื่อ', 'name'], dept: ['แผนกวิชา', 'แผนก', 'department', 'dept'], phone: ['โทรศัพท์', 'เบอร์โทร', 'phone'], email: ['อีเมล', 'email'] });
  if (c.name < 0) throw new Error('ไม่พบคอลัมน์ "ชื่อ-สกุล" ในแถวหัวตาราง');
  return rows.slice(hi + 1).map((r, i) => {
    const name = cell(r, c.name);
    const id = cell(r, c.id).replace(/\s/g, '') || db().advisors.find((a) => a.name === name)?.id || `t${Date.now().toString(36)}${i}`;
    return { id, name, dept: cell(r, c.dept), departmentId: matchDept(cell(r, c.dept)) || '', phone: cell(r, c.phone), email: cell(r, c.email), active: true };
  }).filter((a) => a.name && /^[0-9A-Za-z\-_.]{2,20}$/.test(a.id));
}
