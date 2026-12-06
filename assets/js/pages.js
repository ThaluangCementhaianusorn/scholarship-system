// หน้าสาธารณะ: แดชบอร์ด, ทุน, ประกาศ, แหล่งทุน, ผู้รับทุน, QR, สมัครทุน, ติดตามสถานะ, ใบสมัครของฉัน, บัญชีของฉัน
import { $, $$, esc, num, baht, thDate, thDateTime, daysLeft, fileSize, icon, badge, toast, modal, confirmBox, empty, field, qrDataUrl, applyUrl, signaturePad } from './ui.js';
import { LEVELS, CLASS_YEARS, TYPES, STATUS, STAGES, ROLES, SCHOLARSHIP_STATUS, PREFIXES, stats, years, isOpen, eligibility, normDate } from './model.js';
import { yearlyStacked, rankBars } from './charts.js';
import { printApplication, printReport, printScholarshipPoster } from './print.js';
import { store } from './store.js';
import { CONFIG } from './config.js';
import { warmScanner, closeScanner } from './qrscan.js';
import { studentLoginHtml, mountStudentLogin } from './studentlogin.js';
import { printGuideHtml, bindPrintGuide, isTouch, isStandalone, onInstallChange, loadQrLib, qrSvg, qrLoginUrl, studentCardHtml, printStudentCards, PRINTER } from './mobile.js';

const deptOpts = (v) => v.departments.map((d) => ({ value: d.id, label: d.name }));
const deptName = (v, id) => v.departments.find((d) => d.id === id)?.name || '-';
const sponsor = (v, id) => v.sponsors.find((s) => s.id === id) || {};
const catName = (v, id) => (v.categories || []).find((c) => c.id === id)?.name || '';
const opt = (value, label, cur) => `<option value="${esc(value)}" ${String(cur) === String(value) ? 'selected' : ''}>${esc(label)}</option>`;
const yearSelect = (v, cur, id = 'yearSel', cls = '') => `<select id="${id}" class="${cls}" aria-label="ปีการศึกษา">${opt('', 'ทุกปีการศึกษา', cur)}${years(v).map((y) => opt(y, `ปีการศึกษา ${y}`, cur)).join('')}</select>`;
const catSelect = (v, cur, id = 'fCat', cls = '') => `<select id="${id}" class="${cls}" aria-label="ประเภททุน">${opt('', 'ทุกประเภททุน', cur)}${(v.categories || []).map((c) => opt(c.id, c.name, cur)).join('')}</select>`;
const rerender = () => window.dispatchEvent(new Event('rerender'));

export function deadlineBadge(s) {
  if (!isOpen(s)) return badge(SCHOLARSHIP_STATUS[s.status === 'open' ? 'closed' : s.status]?.label || 'ปิดรับสมัคร', 'neutral');
  const d = daysLeft(s.deadline);
  if (d === null) return badge('เปิดรับสมัคร', 'good', 'check');
  return d <= 7 ? badge(`เหลือ ${d} วัน`, 'warning', 'clock') : badge(`เปิดรับถึง ${thDate(s.deadline)}`, 'good', 'clock');
}

// ======================= DASHBOARD =======================
const dash = { year: null, cat: '' };
export const dashboard = {
  title: 'แดชบอร์ด', live: true,
  render(v) {
    if (dash.year === null) dash.year = years(v).includes(String(v.institution?.academicYear)) ? String(v.institution.academicYear) : '';
    const s = stats(v, dash.year, { categoryId: dash.cat });
    const extPct = s.total ? Math.round((s.extAmount / s.total) * 100) : 0;
    const open = v.scholarships.filter((x) => isOpen(x)).sort((a, b) => normDate(a.deadline).localeCompare(normDate(b.deadline)));
    const ann = [...v.announcements].filter((a) => !a.draft).sort((a, b) => (b.pinned - a.pinned) || normDate(b.date).localeCompare(normDate(a.date))).slice(0, 3);
    const lvlTotal = s.byLevel.reduce((t, l) => t + l.count, 0) || 1;
    const off = (v.officials || {})[dash.year || v.institution?.academicYear];
    const catMax = Math.max(1, ...s.byCategory.map((c) => c.amount));
    const inst = v.institution || {};
    return `
    <section class="home-top">
      <div class="home-hero">
        <div class="hh-brand"><img class="hh-logo" src="${esc(inst.logo || 'assets/img/logo.png')}" alt="ตราสัญลักษณ์วิทยาลัย"><span>${esc(inst.schoolName || 'วิทยาลัยเทคนิคท่าหลวงซิเมนต์ไทยอนุสรณ์')}</span></div>
        <h1>ระบบทุนการศึกษา<span>${esc(inst.systemTitle || 'TL Scholarship Management Dashboard')}</span></h1>
        <p>${esc(inst.subtitle || 'ระบบสารสนเทศเพื่อการบริหารจัดการและสรุปผลทุนการศึกษา')}</p>
        <div class="hh-stats">
          <a href="#/scholarships" class="hh-stat live${open.length ? ' on' : ''}"><b>${num(open.length)}</b><span>ทุนเปิดรับ</span></a>
          <div class="hh-stat"><b>${num(s.students)}</b><span>ผู้รับทุน (คน)</span></div>
          <div class="hh-stat"><b>${compact(s.total)}</b><span>งบทุน${dash.year ? ` ปี ${esc(dash.year)}` : 'รวม'} (บาท)</span></div>
        </div>
        <div class="hh-cta">
          <a class="btn white xl" href="#/scholarships">${icon('award')}<span>ดูทุนที่เปิดรับ</span></a>
          <a class="btn glass xl" href="#/track">${icon('search')}<span>ติดตามสถานะใบสมัคร</span></a>
        </div>
      </div>
      ${homeSide(v, open)}
    </section>

    ${installBanner()}

    <section class="quick" aria-label="เมนูลัด">${quickTiles().map(([k, l, ic, d]) => (k === 'install'
      ? `<button type="button" class="qt qt-install" data-install>${icon(ic)}<b>${l}</b><small>${d}</small></button>`
      : `<a class="qt" href="#/${k}">${icon(ic)}<b>${l}</b><small>${d}</small></a>`)).join('')}</section>

    ${openRail(v, open)}

    <section class="sec-head">
      <div><span class="eyebrow">${icon('chart')} แดชบอร์ด</span><h2>ภาพรวมทุนการศึกษา</h2><p>งบประมาณ จำนวนทุน และผู้รับทุน ${dash.year ? `ปีการศึกษา ${esc(dash.year)}` : 'ทุกปีการศึกษา'}</p></div>
      <div class="sec-tools">
        ${yearSelect(v, dash.year, 'yearSel', 'select-pill')}
        ${catSelect(v, dash.cat, 'catSel', 'select-pill')}
        <button class="btn ghost" data-print="summary">${icon('printer')} รายงาน PDF</button>
      </div>
    </section>

    ${kpiBoard(v, s, open, extPct)}

    <section class="grid g-3-2">
      <article class="card">
        <header class="card-head"><div><h3>งบประมาณทุนการศึกษารายปี</h3><p>แยกตามแหล่งทุนภายนอกและภายในสถานศึกษา (บาท)</p></div>
          <div class="legend"><span><i style="background:var(--s1)"></i>หน่วยงานภายนอก</span><span><i style="background:var(--s2)"></i>ภายในสถานศึกษา</span></div></header>
        <div class="chart h-280"><canvas id="cYear" role="img" aria-label="กราฟงบประมาณทุนรายปี"></canvas></div>
      </article>
      <article class="card">
        <header class="card-head"><div><h3>สัดส่วนงบประมาณ</h3><p>${dash.year ? `ปีการศึกษา ${esc(dash.year)}` : 'ทุกปีการศึกษา'}</p></div></header>
        <div class="split">
          <div class="split-row"><span>หน่วยงานภายนอก</span><b>${num(s.extAmount)} บาท</b></div>
          <div class="seg"><i style="width:${extPct}%;background:var(--s1)"></i><i style="width:${100 - extPct}%;background:var(--s2)"></i></div>
          <div class="split-row muted"><span>${extPct}% ภายนอก</span><span>${100 - extPct}% ภายใน</span></div>
          <div class="split-row"><span>ภายในสถานศึกษา</span><b>${num(s.intAmount)} บาท</b></div>
        </div>
        <div class="divider"></div>
        <h4 class="mini-title">ผู้รับทุนตามระดับชั้น</h4>
        ${s.byLevel.map((l) => `<div class="meter"><div class="meter-top"><span>${l.level}</span><span>${num(l.count)} ทุน · ${num(l.amount)} บาท</span></div><div class="meter-bar"><i style="width:${(l.count / lvlTotal) * 100}%"></i></div></div>`).join('')}
      </article>
    </section>

    <section class="grid g-2">
      <article class="card">
        <header class="card-head"><div><h3>${icon('trophy')} จัดอันดับแผนกวิชา</h3><p>ยอดเงินทุนที่นักศึกษาในแต่ละแผนกได้รับ</p></div></header>
        <div class="chart" style="height:${Math.max(200, s.byDept.length * 30 + 40)}px"><canvas id="cDept" role="img" aria-label="กราฟจัดอันดับแผนกวิชา"></canvas></div>
        <details class="table-toggle"><summary>ดูเป็นตาราง</summary>${rankTable(s.byDept, 'แผนกวิชา')}</details>
      </article>
      <div class="stack">
        <article class="card">
          <header class="card-head"><div><h3>${icon('tag')} ทุนตามประเภท</h3><p>จำนวนทุนและยอดเงินแยกตามประเภททุน</p></div></header>
          ${s.byCategory.length ? s.byCategory.map((c) => `<div class="meter"><div class="meter-top"><span>${esc(c.name)}</span><span>${num(c.count)} ทุน · ${num(c.amount)} บาท</span></div><div class="meter-bar"><i style="width:${(c.amount / catMax) * 100}%"></i></div></div>`).join('') : empty('ยังไม่มีข้อมูล', 'tag')}
        </article>
        <article class="card">
          <header class="card-head"><div><h3>${icon('building')} ทุนจากหน่วยงานภายนอก</h3><p>สรุปยอดเงินและจำนวนทุนแยกตามหน่วยงาน</p></div>
            <button class="btn ghost sm" data-print="external">${icon('printer')} PDF</button></header>
          ${s.bySponsorExt.length ? rankTable(s.bySponsorExt, 'หน่วยงาน', true) : empty('ยังไม่มีข้อมูลทุนจากหน่วยงานภายนอก', 'building')}
        </article>
      </div>
    </section>

    <section class="grid g-3-2">
      <article class="card">
        <header class="card-head"><div><h3>${icon('award')} อันดับผู้รับทุนสูงสุด</h3><p>เรียงตามยอดเงินทุนรวมที่ได้รับ</p></div><a class="link" href="#/recipients">ดูทั้งหมด ${icon('arrowRight')}</a></header>
        ${s.topStudents.length ? `<div class="table-wrap"><table class="table"><thead><tr><th class="n">#</th><th>ชื่อ-สกุล</th><th>แผนกวิชา</th><th class="n">ทุน</th><th class="n">ยอดรวม (บาท)</th></tr></thead><tbody>
          ${s.topStudents.slice(0, 8).map((t, i) => `<tr><td class="n"><span class="rank r${i + 1}">${i + 1}</span></td><td><b>${esc(t.name)}</b><small class="block muted">${esc(t.level)}</small></td><td>${esc(deptName(v, t.departmentId).replace('แผนกวิชา', ''))}</td><td class="n">${t.count}</td><td class="n strong">${num(t.amount)}</td></tr>`).join('')}
          </tbody></table></div>` : empty('ยังไม่มีข้อมูลผู้รับทุน', 'users')}
      </article>
      <article class="card">
        <header class="card-head"><div><h3>${icon('megaphone')} ประกาศล่าสุด</h3></div><a class="link" href="#/announcements">ทั้งหมด ${icon('arrowRight')}</a></header>
        <div class="feed">${ann.map(annItem).join('') || empty('ยังไม่มีประกาศ', 'megaphone')}</div>
      </article>
    </section>
    ${off ? officialsCard(off, dash.year || v.institution?.academicYear) : ''}`;
  },
  mount(el, v) {
    const s = stats(v, dash.year, { categoryId: dash.cat });
    yearlyStacked('cYear', s.byYear);
    rankBars('cDept', s.byDept);
    countUp(el);
    if (!store.session) mountStudentLogin(el, () => { location.hash = '#/my'; });
    $$('[data-detail]', el).forEach((b) => (b.onclick = () => schDetail(v, b.dataset.detail)));
    $('[data-dismiss-install]', el)?.addEventListener('click', () => { try { localStorage.setItem('tl_install_dismiss', '1'); } catch {} $('.inst-banner', el)?.remove(); });
    if (offInstall) offInstall();
    offInstall = onInstallChange(() => { if (el.isConnected) $$('.inst-banner, .qt-install', el).forEach((n) => (n.hidden = isStandalone())); });
    $('#yearSel', el).onchange = (e) => { dash.year = e.target.value; rerender(); };
    $('#catSel', el).onchange = (e) => { dash.cat = e.target.value; rerender(); };
    $$('[data-print]', el).forEach((b) => (b.onclick = () => printReport(b.dataset.print, v, { year: dash.year, categoryId: dash.cat })));
  },
};

function officialsCard(off, year) {
  const person = (o, fallback) => (o?.name ? `<div class="person"><div class="avatar">${icon('user')}</div><div><b>${esc(o.name)}</b><span>${esc(o.position || o.title || fallback)}</span>${o.duties ? `<small>${esc(o.duties)}</small>` : ''}</div></div>` : '');
  const people = [person(off.director, 'ผู้อำนวยการ'), ...(off.deputies || []).map((d) => person(d, d?.title)), person(off.guidance, 'หัวหน้างานครูที่ปรึกษาและการแนะแนว')].filter(Boolean);
  if (!people.length) return '';
  return `<article class="card"><header class="card-head"><div><h3>${icon('users')} ผู้บริหารและผู้รับผิดชอบงานทุนการศึกษา</h3><p>ปีการศึกษา ${esc(year)}</p></div></header><div class="people">${people.join('')}</div></article>`;
}
// ---------- หน้าแรก: กล่องเข้าสู่ระบบ / ทักทาย, เมนูลัด, ทุนที่เปิดรับ ----------
let offInstall = null;
const compact = (n) => { n = Number(n) || 0; return n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 1 : 2).replace(/\.?0+$/, '')} ล้าน` : num(n); };
const initialOf = (name) => String(name || '?').replace(/^(นาย|นางสาว|นาง|น\.ส\.|ด\.ช\.|ด\.ญ\.)\s*/, '').charAt(0) || '?';
function homeSide(v, open) {
  const u = store.user;
  if (!u) return `<aside class="card home-side">${studentLoginHtml({ title: 'นักเรียน นักศึกษา เข้าสู่ระบบ', sub: 'สแกน QR Code บนบัตร หรือกรอกรหัสนักศึกษาและรหัสผ่าน' })}</aside>`;
  const btns = store.isStudent
    ? [['my', 'ทุนของฉัน', 'award', 'primary'], ['card', 'บัตรนักศึกษา', 'qr', ''], ['scholarships', `สมัครทุน (${num(open.length)})`, 'send', '']]
    : [['admin', 'งานทุนการศึกษา', 'clipboard', 'primary'], ['admin/applications', 'ใบสมัคร', 'file', ''], ['account', 'บัญชีของฉัน', 'user', '']];
  return `<aside class="card home-side hs-user">
    <div class="hs-who"><div class="hs-avatar">${esc(initialOf(u.name))}</div><div><small>สวัสดี</small><b>${esc(u.name || u.username)}</b><span>${esc(ROLES[u.role]?.label || '')}${store.isStudent ? ` · รหัส ${esc(u.username)}` : ''}</span></div></div>
    <div class="hs-btns">${btns.map(([k, l, ic, c]) => `<a class="btn ${c} block lg" href="#/${k}">${icon(ic)}<span>${l}</span></a>`).join('')}</div>
  </aside>`;
}
function quickTiles() {
  const t = [
    ['scholarships', 'ทุนการศึกษา', 'award', 'ค้นหา & สมัคร'],
    ['announcements', 'ประกาศ', 'megaphone', 'ข่าวทุนล่าสุด'],
    ['track', 'ติดตามสถานะ', 'search', 'ใบสมัครของฉัน'],
    ['recipients', 'ผู้ได้รับทุน', 'users', 'รายชื่อประกาศผล'],
    store.isStudent ? ['card', 'บัตรนักศึกษา', 'qr', 'QR เข้าสู่ระบบ'] : ['qr', 'QR สมัครทุน', 'qr', 'สแกนเพื่อสมัคร'],
    ['sponsors', 'แหล่งทุน', 'building', 'ผู้สนับสนุน'],
    ['print-help', 'สั่งพิมพ์มือถือ', 'printer', 'Wi-Fi · Canon'],
  ];
  if (!isStandalone()) t.push(['install', 'ติดตั้งแอป', 'download', 'ใช้บนมือถือ']);
  return t;
}
function installBanner() {
  let off = false;
  try { off = localStorage.getItem('tl_install_dismiss') === '1'; } catch {}
  if (off || isStandalone() || !isTouch()) return '';
  return `<section class="inst-banner"><img src="assets/img/logo-192.png" alt=""><div><b>ติดตั้งแอป TL Scholarship</b><small>เปิดใช้งานจากหน้าจอโฮม เร็วขึ้น เหมือนแอปทั่วไป</small></div>
    <button type="button" class="btn primary" data-install>${icon('download')} ติดตั้ง</button><button type="button" class="icon-btn" data-dismiss-install aria-label="ปิด">${icon('x')}</button></section>`;
}
function openRail(v, open) {
  if (!open.length) return '';
  return `<section class="rail-wrap"><header class="sec-head slim"><div><h2>${icon('filePlus')} ทุนที่เปิดรับขณะนี้</h2></div><a class="link" href="#/scholarships">ดูทั้งหมด ${icon('arrowRight')}</a></header>
    <div class="rail">${open.slice(0, 8).map((x) => {
      const d = daysLeft(x.deadline);
      return `<article class="rail-card">
        <div class="rc-top">${catName(v, x.categoryId) ? `<span class="rc-cat">${esc(catName(v, x.categoryId))}</span>` : ''}${d !== null ? `<span class="rc-days${d <= 7 ? ' soon' : ''}">${icon('clock')} ${d <= 0 ? 'วันสุดท้าย' : `เหลือ ${d} วัน`}</span>` : ''}</div>
        <h3>${esc(x.title)}</h3>
        <p class="rc-sp">${icon('building')} ${esc(sponsor(v, x.sponsorId).name || '-')}</p>
        <div class="rc-amt"><b>${num(x.amount)}</b> บาท/ทุน <span>· ${num(x.quota)} ทุน</span></div>
        <div class="rc-act"><button class="btn ghost" data-detail="${esc(x.id)}">รายละเอียด</button><a class="btn primary" href="#/apply/${esc(x.id)}">${icon('send')} สมัคร</a></div>
      </article>`;
    }).join('')}</div></section>`;
}

// ---------- การ์ดสรุปตัวเลข + กราฟขนาดเล็ก ----------
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const countNum = (n) => `<span data-count="${Number(n) || 0}">${num(n)}</span>`;
function kpiBoard(v, s, open, extPct) {
  const yr = dash.year;
  // 1) งบประมาณรวม + คอลัมน์รายปี
  const ys = s.byYear.map((y) => ({ year: y.year, total: y.external + y.internal, count: y.count }));
  const yMax = Math.max(1, ...ys.map((y) => y.total));
  const cur = ys.find((y) => y.year === yr), prev = ys.find((y) => Number(y.year) === Number(yr) - 1);
  const delta = cur && prev && prev.total ? Math.round(((cur.total - prev.total) / prev.total) * 100) : null;
  const cols = ys.map((y) => {
    const on = !yr || y.year === yr;
    const tip = `ปีการศึกษา ${y.year}: ${num(y.total)} บาท · ${num(y.count)} ทุน`;
    return `<div class="kb-col${on ? ' on' : ''}" title="${esc(tip)}" aria-label="${esc(tip)}"><i style="height:${Math.max(4, (y.total / yMax) * 100)}%"></i><span>${esc(y.year)}</span></div>`;
  }).join('');
  // มีข้อมูลปีเดียว → แสดงยอดเงินแยกตามประเภททุนแทนกราฟรายปี
  const cMax = Math.max(1, ...s.byCategory.map((c) => c.amount));
  const catBars = s.byCategory.length ? `<div class="kb-cols-title">ยอดเงินตามประเภททุน</div><div class="kb-hbars">${s.byCategory.slice(0, 4).map((c) => `<div class="kb-hbar" title="${esc(`${c.name}: ${num(c.amount)} บาท · ${num(c.count)} ทุน`)}"><div class="kb-hbar-top"><span>${esc(c.name)}</span><b>${num(c.amount)} <small>บาท · ${pct(c.amount, s.total)}%</small></b></div><div class="kb-hbar-track"><i style="width:${Math.max(2, (c.amount / cMax) * 100)}%"></i></div></div>`).join('')}</div>` : '';
  const hero = `<article class="kb-card kb-hero">
    <div class="kb-head"><span class="kb-ic">${icon('wallet')}</span><span class="kb-label">งบประมาณทุนรวม</span><span class="kb-chip">${yr ? `ปีการศึกษา ${esc(yr)}` : 'ทุกปีการศึกษา'}</span></div>
    <div class="kb-big">${countNum(s.total)}<small>บาท</small></div>
    <div class="kb-sub">${delta === null ? `เฉลี่ย ${num(s.count ? Math.round(s.total / s.count) : 0)} บาท/ทุน` : `<b>${delta >= 0 ? '▲' : '▼'} ${Math.abs(delta)}%</b> จากปีการศึกษา ${esc(prev.year)} · เฉลี่ย ${num(s.count ? Math.round(s.total / s.count) : 0)} บาท/ทุน`}</div>
    <div class="kb-minis">
      <div><span>ผู้รับทุน</span><b>${num(s.students)}</b><small>คน</small></div>
      <div><span>เฉลี่ยต่อคน</span><b>${num(s.students ? Math.round(s.total / s.students) : 0)}</b><small>บาท</small></div>
      <div><span>สูงสุดต่อคน</span><b>${num(s.topStudents[0]?.amount || 0)}</b><small>บาท</small></div>
    </div>
    ${ys.length >= 2 ? `<div class="kb-cols-title">งบประมาณรายปี (บาท)</div><div class="kb-cols" role="img" aria-label="งบประมาณทุนรายปี">${cols}</div>` : catBars}
  </article>`;

  // 2) จำนวนทุน แยกระดับชั้น
  const lv = s.byLevel.filter((l) => l.count);
  const lvColor = { 'ปวช.': 'var(--s1)', 'ปวส.': 'var(--s2)' };
  const award = `<article class="kb-card">
    <div class="kb-head"><span class="kb-ic">${icon('award')}</span><span class="kb-label">จำนวนทุนที่มอบ</span></div>
    <div class="kb-num">${countNum(s.count)}<small>ทุน</small></div>
    <div class="kb-sub">ผู้รับทุน ${num(s.students)} คน</div>
    <div class="kb-seg" role="img" aria-label="สัดส่วนทุนตามระดับชั้น">${lv.map((l) => `<i style="flex:${l.count};background:${lvColor[l.level] || 'var(--muted)'}" title="${esc(`${l.level} ${num(l.count)} ทุน · ${num(l.amount)} บาท`)}"></i>`).join('') || '<i style="flex:1;background:var(--surface-3)"></i>'}</div>
    <div class="kb-legend">${s.byLevel.map((l) => `<span><i style="background:${lvColor[l.level]}"></i>${l.level} <b>${num(l.count)}</b> (${pct(l.count, s.count)}%)</span>`).join('')}</div>
  </article>`;

  // 3) ภายนอก/ภายใน — โดนัท
  const C = 100, gap = s.extAmount && s.intAmount ? 1.2 : 0;
  const pE = s.total ? (s.extAmount / s.total) * C : 0;
  const ring = (len, off, color, tip) => (len > 0 ? `<circle cx="21" cy="21" r="15.9155" pathLength="100" fill="none" stroke="${color}" stroke-width="5.2" stroke-dasharray="${Math.max(0, len - gap)} ${C - Math.max(0, len - gap)}" stroke-dashoffset="${-off}"><title>${esc(tip)}</title></circle>` : '');
  const donut = `<svg class="kb-donut" viewBox="0 0 42 42" role="img" aria-label="สัดส่วนทุนภายนอก ${extPct}%">
      <circle cx="21" cy="21" r="15.9155" fill="none" stroke="var(--surface-3)" stroke-width="5.2"/>
      ${ring(pE, 0, 'var(--s1)', `หน่วยงานภายนอก ${num(s.extAmount)} บาท`)}
      ${ring(C - pE, pE, 'var(--s2)', `ภายในสถานศึกษา ${num(s.intAmount)} บาท`)}
    </svg>`;
  const ext = `<article class="kb-card">
    <div class="kb-head"><span class="kb-ic">${icon('building')}</span><span class="kb-label">ทุนจากหน่วยงานภายนอก</span></div>
    <div class="kb-donut-row">
      <div class="kb-donut-wrap">${donut}<b class="kb-donut-pct">${extPct}<small>%</small></b></div>
      <div class="kb-donut-side">
        <div class="kb-num sm">${countNum(s.extAmount)}<small>บาท</small></div>
        <div class="kb-sub">${extPct}% ของงบทั้งหมด</div>
      </div>
    </div>
    <div class="kb-legend"><span><i style="background:var(--s1)"></i>ภายนอก <b>${num(s.extCount)}</b> ทุน</span><span><i style="background:var(--s2)"></i>ภายใน <b>${num(s.count - s.extCount)}</b> ทุน · ${num(s.intAmount)} บาท</span></div>
  </article>`;

  // 4) แหล่งทุน
  const top = s.bySponsor[0];
  const spons = `<article class="kb-card">
    <div class="kb-head"><span class="kb-ic">${icon('users')}</span><span class="kb-label">แหล่งทุนที่สนับสนุน</span></div>
    <div class="kb-num">${countNum(s.sponsorsActive)}<small>/ ${num(v.sponsors.length)} แห่ง</small></div>
    <div class="kb-bar" role="img" aria-label="แหล่งทุนที่ให้ทุนในช่วงนี้ ${pct(s.sponsorsActive, v.sponsors.length)}% ของฐานข้อมูล"><i style="width:${pct(s.sponsorsActive, v.sponsors.length)}%"></i></div>
    <div class="kb-sub">${top ? `สูงสุด: <b>${esc(top.name)}</b> ${num(top.amount)} บาท` : 'ยังไม่มีข้อมูล'}</div>
  </article>`;

  // 5) ทุนที่เปิดรับ
  const quota = open.reduce((t, x) => t + (Number(x.quota) || 0), 0);
  const next = open[0];
  const yearSch = v.scholarships.filter((x) => !yr || String(x.year) === yr).length;
  const openCard = `<a class="kb-card kb-link${open.length ? ' is-open' : ''}" href="#/scholarships">
    <div class="kb-head"><span class="kb-ic">${icon('filePlus')}</span><span class="kb-label">ทุนที่เปิดรับขณะนี้</span>${open.length ? '<span class="kb-live"><i></i>เปิดรับ</span>' : ''}</div>
    <div class="kb-num">${countNum(open.length)}<small>ทุน</small></div>
    <div class="kb-sub">${open.length ? `รวมโควตา ${num(quota)} ทุน${next?.deadline ? ` · ใกล้ปิด ${thDate(next.deadline)}` : ''}` : `ยังไม่มีทุนเปิดรับ · ทุน${yr ? `ปี ${esc(yr)}` : 'ทั้งหมด'} ${num(yearSch)} รายการ`}</div>
    <span class="kb-go">ดูทุนการศึกษา ${icon('arrowRight')}</span>
  </a>`;

  return `<section class="kb">${hero}${award}${ext}${spons}${openCard}</section>`;
}
let counted = false;
function countUp(el) {
  const nodes = $$('[data-count]', el);
  if (counted || !nodes.length || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { counted = true; return; }
  counted = true;
  const t0 = performance.now(), dur = 900;
  const step = (t) => {
    const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
    nodes.forEach((n) => { n.textContent = num(Math.round(Number(n.dataset.count) * e)); });
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function rankTable(rows, col, bars = false) {
  const max = Math.max(1, ...rows.map((r) => r.amount));
  return `<div class="table-wrap"><table class="table"><thead><tr><th class="n">#</th><th>${col}</th><th class="n">ทุน</th><th class="n">ยอดเงิน (บาท)</th></tr></thead><tbody>
    ${rows.map((r, i) => `<tr><td class="n">${i + 1}</td><td>${esc(r.name)}${bars ? `<div class="inline-bar"><i style="width:${(r.amount / max) * 100}%"></i></div>` : ''}</td><td class="n">${num(r.count)}</td><td class="n strong">${num(r.amount)}</td></tr>`).join('')}
  </tbody></table></div>`;
}
function annItem(a) {
  return `<a class="feed-item" href="#/announcements">
    <div class="feed-date"><b>${thDate(a.date, { day: 'numeric' })}</b><span>${thDate(a.date, { month: 'short' })}</span></div>
    <div><div class="feed-title">${a.pinned ? icon('pin', 'pin') : ''}${esc(a.title)}</div><p>${esc((a.body || '').slice(0, 110))}${(a.body || '').length > 110 ? '…' : ''}</p></div></a>`;
}

// ======================= SCHOLARSHIPS =======================
const sf = { q: '', type: '', level: '', dept: '', cat: '', year: '', status: 'open' };
export const scholarships = {
  title: 'ทุนการศึกษา', live: true,
  render(v) {
    return `<header class="page-head"><div><h1>ทุนการศึกษา</h1><p>ค้นหาทุนที่เหมาะกับคุณ ตรวจสอบคุณสมบัติ และยื่นสมัครออนไลน์พร้อมแนบเอกสาร</p></div>
      <div class="head-actions">${liveChip()}<a class="btn ghost" href="#/qr">${icon('qr')} QR Code สมัครทุน</a><a class="btn ghost" href="#/track">${icon('search')} ติดตามสถานะ</a></div></header>
    <div class="filters">
      <label class="search">${icon('search')}<input id="q" type="search" placeholder="ค้นหาชื่อทุน หรือหน่วยงาน" value="${esc(sf.q)}"></label>
      ${yearSelect(v, sf.year, 'fYear')}
      ${catSelect(v, sf.cat)}
      <select id="fType">${opt('', 'ภายใน/ภายนอก', sf.type)}${Object.entries(TYPES).map(([k, l]) => opt(k, l, sf.type)).join('')}</select>
      <select id="fLevel">${opt('', 'ทุกระดับชั้น', sf.level)}${LEVELS.map((l) => opt(l, l, sf.level)).join('')}</select>
      <select id="fDept">${opt('', 'ทุกแผนกวิชา', sf.dept)}${deptOpts(v).map((o) => opt(o.value, o.label, sf.dept)).join('')}</select>
      <select id="fStatus">${opt('open', 'เปิดรับสมัคร', sf.status)}${opt('', 'ทั้งหมด', sf.status)}${opt('closed', 'ปิดรับแล้ว', sf.status)}</select>
    </div>
    <div id="schList" class="cards"></div>`;
  },
  mount(el, v) {
    const draw = () => {
      const q = sf.q.toLowerCase();
      const list = v.scholarships.filter((s) =>
        (!q || `${s.title} ${sponsor(v, s.sponsorId).name}`.toLowerCase().includes(q)) &&
        (!sf.year || String(s.year) === sf.year) && (!sf.cat || s.categoryId === sf.cat) &&
        (!sf.type || s.type === sf.type) &&
        (!sf.level || !s.levels?.length || s.levels.includes(sf.level)) &&
        (!sf.dept || !s.departments?.length || s.departments.includes(sf.dept)) &&
        (!sf.status || (sf.status === 'open' ? isOpen(s) : !isOpen(s))))
        .sort((a, b) => isOpen(b) - isOpen(a) || String(b.year).localeCompare(String(a.year)) || normDate(a.deadline).localeCompare(normDate(b.deadline)));
      $('#schList', el).innerHTML = list.map((s) => schCard(v, s)).join('') || empty('ไม่พบทุนที่ตรงกับเงื่อนไข');
      $$('[data-detail]', el).forEach((b) => (b.onclick = () => schDetail(v, b.dataset.detail)));
    };
    $('#q', el).oninput = (e) => { sf.q = e.target.value; draw(); };
    [['#fYear', 'year'], ['#fCat', 'cat'], ['#fType', 'type'], ['#fLevel', 'level'], ['#fDept', 'dept'], ['#fStatus', 'status']].forEach(([id, k]) => ($(id, el).onchange = (e) => { sf[k] = e.target.value; draw(); }));
    draw();
  },
};

function schCard(v, s) {
  const sp = sponsor(v, s.sponsorId);
  const quotaLeft = Math.max(0, (Number(s.quota) || 0) - (s.approved || 0));
  // โปสเตอร์แนวตั้ง (A4) ด้านซ้าย — ถ้าไม่มีโปสเตอร์ใช้ภาพแทนที่ออกแบบจากข้อมูลทุน
  const poster = s.poster
    ? `<img src="${esc(s.poster)}" alt="โปสเตอร์ ${esc(s.title)}" loading="lazy">`
    : `<div class="ph"><img class="ph-logo" src="${esc(v.institution?.logo || 'assets/img/logo-128.png')}" alt=""><span class="ph-cat">${esc(catName(v, s.categoryId) || 'ทุนการศึกษา')}</span><b class="ph-amt">${num(s.amount)}</b><small>บาท / ทุน</small><span class="ph-year">ปีการศึกษา ${esc(s.year)}</span></div>`;
  return `<article class="card sch-card ${isOpen(s) ? '' : 'is-closed'}">
    <button class="sch-poster" data-detail="${esc(s.id)}" aria-label="ดูรายละเอียดและโปสเตอร์ ${esc(s.title)}">${poster}</button>
    <div class="sch-body">
    <div class="sch-top">${catName(v, s.categoryId) ? badge(catName(v, s.categoryId), 'info', 'tag') : ''}${deadlineBadge(s)}</div>
    <h3>${esc(s.title)}</h3>
    <p class="sch-sponsor">${icon('building')} <span>${esc(sp.name || '-')} <span class="muted">· ${esc(TYPES[s.type] || '')}</span></span></p>
    <div class="sch-amount"><b>${num(s.amount)}</b> บาท/ทุน</div>
    <ul class="sch-facts">
      <li>${icon('users')} โควตา ${num(s.quota)} ทุน · คงเหลือ ${num(quotaLeft)}</li>
      <li>${icon('graduation')} ${esc((s.levels || []).join(' / ') || 'ทุกระดับ')} ${s.minGpa ? `· GPA ≥ ${Number(s.minGpa).toFixed(2)}` : ''}</li>
      <li>${icon('calendar')} ปีการศึกษา ${esc(s.year)} · ผู้สมัครแล้ว ${num(s.applicants)} คน</li>
    </ul>
    <div class="sch-actions">
      <button class="btn ghost" data-detail="${esc(s.id)}">${icon('eye')} รายละเอียด</button>
      ${isOpen(s) ? `<a class="btn primary" href="#/apply/${esc(s.id)}">${icon('send')} สมัครทุนนี้</a>` : ''}
    </div>
    </div>
  </article>`;
}

export function schDetail(v, id) {
  const s = v.scholarships.find((x) => x.id === id);
  if (!s) return;
  const sp = sponsor(v, s.sponsorId);
  const depts = s.departments?.length ? s.departments.map((d) => deptName(v, d)).join(', ') : 'ทุกแผนกวิชา';
  const open = isOpen(s);
  modal({
    title: s.title, size: 'lg',
    body: `<div class="detail">
      <div class="detail-head ${s.poster ? 'with-poster' : ''}">
      ${s.poster ? `<a class="detail-poster" href="${esc(s.poster)}" target="_blank" rel="noopener" title="เปิดโปสเตอร์ขนาดเต็ม"><img src="${esc(s.poster)}" alt="โปสเตอร์ประชาสัมพันธ์"><span class="zoom">${icon('eye')} ดูขนาดเต็ม</span></a>` : ''}
      <div>
      <div class="detail-badges">${catName(v, s.categoryId) ? badge(catName(v, s.categoryId), 'info', 'tag') : ''}${badge(TYPES[s.type], 'neutral')}${deadlineBadge(s)}${badge(`ปีการศึกษา ${s.year}`, 'neutral')}</div>
      <div class="detail-stats"><div><span>จำนวนเงิน</span><b>${baht(s.amount)}</b></div><div><span>จำนวนทุน</span><b>${num(s.quota)} ทุน</b></div><div><span>รับสมัคร</span><b>${thDate(s.openDate)} – ${thDate(s.deadline)}</b></div></div>
      ${s.poster ? `<p>${esc(s.description || '')}</p>` : ''}
      </div></div>
      <div class="detail-cols"><div>
        ${s.poster ? '' : `<p>${esc(s.description || '')}</p>`}
        <h4>หน่วยงานผู้ให้ทุน</h4><p>${esc(sp.name || '-')} ${sp.website ? `· <a href="${esc(sp.website)}" target="_blank" rel="noopener">เว็บไซต์</a>` : ''}</p>
        <h4>คุณสมบัติผู้สมัคร</h4>
        <ul class="checklist">
          <li>${icon('check')} ระดับชั้น: ${esc((s.levels || []).join(', ') || 'ทุกระดับ')}</li>
          <li>${icon('check')} แผนกวิชา: ${esc(depts)}</li>
          ${s.minGpa ? `<li>${icon('check')} เกรดเฉลี่ยสะสมไม่ต่ำกว่า ${Number(s.minGpa).toFixed(2)}</li>` : ''}
          ${s.maxIncome ? `<li>${icon('check')} รายได้ครอบครัวไม่เกิน ${num(s.maxIncome)} บาท/ปี</li>` : ''}
          ${(s.requirements || []).map((r) => `<li>${icon('check')} ${esc(r)}</li>`).join('')}
        </ul>
        <h4>เอกสาร/หลักฐานประกอบการสมัคร</h4>
        <ul class="checklist">${(s.documents || []).map((d) => `<li>${icon('paperclip')} ${esc(d)}</li>`).join('')}</ul>
      </div>
      ${open ? `<aside class="qr-box"><img src="${qrDataUrl(applyUrl(s.id), 220)}" alt="QR Code สมัครทุน"><b>สแกนเพื่อสมัคร</b><small>ใช้กล้องโทรศัพท์สแกน QR Code</small></aside>` : ''}</div>
    </div>`,
    actions: `<button class="btn ghost" data-poster>${icon('printer')} พิมพ์ประกาศ + QR (A4)</button><span class="spacer"></span><button class="btn ghost" data-close>ปิด</button>${open ? `<a class="btn primary" href="#/apply/${esc(s.id)}" data-close>${icon('send')} สมัครทุนนี้</a>` : ''}`,
    onMount: (m) => ($('[data-poster]', m).onclick = () => printScholarshipPoster(s, v)),
  });
}

// ======================= QR CODES =======================
export const qr = {
  title: 'QR Code สมัครทุน', live: true,
  render(v) {
    const open = v.scholarships.filter((s) => isOpen(s));
    const home = `${location.origin}${location.pathname}#/scholarships`;
    return `<header class="page-head"><div><h1>QR Code สมัครขอรับทุน</h1><p>สแกนเพื่อเปิดหน้าใบสมัครบนโทรศัพท์ได้ทันที — พิมพ์ติดบอร์ดประชาสัมพันธ์หรือแชร์ในกลุ่มไลน์</p></div></header>
    <div class="cards qr-cards">
      <article class="card qr-card main"><img src="${qrDataUrl(home, 260)}" alt="QR"><h3>รวมทุนการศึกษาทั้งหมด</h3><p class="muted">${esc(home)}</p><button class="btn ghost sm" data-copy="${esc(home)}">${icon('link')} คัดลอกลิงก์</button></article>
      ${open.map((s) => `<article class="card qr-card"><img src="${qrDataUrl(applyUrl(s.id), 220)}" alt="QR ${esc(s.title)}"><h3>${esc(s.title)}</h3><p class="muted">${num(s.amount)} บาท · ปิดรับ ${thDate(s.deadline)}</p>
        <div class="btn-row center-row"><button class="btn ghost sm" data-copy="${esc(applyUrl(s.id))}">${icon('link')} คัดลอกลิงก์</button><button class="btn primary sm" data-poster="${esc(s.id)}">${icon('printer')} พิมพ์ประกาศ A4</button></div></article>`).join('')}
    </div>`;
  },
  mount(el, v) {
    $$('[data-copy]', el).forEach((b) => (b.onclick = async () => { try { await navigator.clipboard.writeText(b.dataset.copy); toast('คัดลอกลิงก์แล้ว'); } catch { toast('คัดลอกไม่สำเร็จ', 'warning'); } }));
    $$('[data-poster]', el).forEach((b) => (b.onclick = () => printScholarshipPoster(v.scholarships.find((s) => s.id === b.dataset.poster), v)));
  },
};

// ======================= ANNOUNCEMENTS =======================
// ประกาศที่ไม่ได้เลือก "เชื่อมกับทุน" → จับคู่กับทุนที่ชื่อตรงกัน (เช่น ประกาศ "กสศ. เปิดรับ...โครงการทุนนวัตกรรม..." ↔ ทุน "โครงการทุนนวัตกรรม...")
const titleKey = (t) => String(t || '').replace(/^(โครงการ|ทุนการศึกษา|ทุน)/, '').replace(/[\s"“”'()\-–—]/g, '');
function matchScholarship(v, a) {
  const at = titleKey(a.title);
  if (!at) return null;
  return v.scholarships.filter((x) => { const k = titleKey(x.title); return k.length >= 8 && at.includes(k); })
    .sort((x, y) => isOpen(y) - isOpen(x) || String(y.year).localeCompare(String(x.year)))[0] || null;
}
// ป้าย "เรียลไทม์" — ข้อมูลอัปเดตอัตโนมัติทุก 30 วินาที
const liveChip = () => `<span class="live-chip" title="อัปเดตอัตโนมัติทุก 30 วินาที"><i></i>เรียลไทม์${store.lastSync ? ` · ${new Date(store.lastSync).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} น.` : ''}</span>`;

export const announcements = {
  title: 'ประกาศประชาสัมพันธ์', live: true,
  render(v) {
    const list = [...v.announcements].filter((a) => !a.draft).sort((a, b) => (b.pinned - a.pinned) || normDate(b.date).localeCompare(normDate(a.date)));
    const open = v.scholarships.filter((x) => isOpen(x)).sort((a, b) => normDate(a.deadline).localeCompare(normDate(b.deadline)));
    return `<header class="page-head"><div><h1>ประกาศประชาสัมพันธ์ทุนการศึกษา</h1><p>ข่าวสารทุนการศึกษาจากหน่วยงานภายในและภายนอกสถานศึกษา</p></div>
      <div class="head-actions">${liveChip()}${store.can('post') ? `<a class="btn primary" href="#/admin/announcements">${icon('plus')} โพสต์ประกาศ</a>` : ''}</div></header>
    ${open.length ? `<section class="ann-open"><header class="sec-head slim"><div><h2>${icon('filePlus')} ทุนที่เปิดรับสมัครขณะนี้ <span class="pill">${num(open.length)}</span></h2></div><a class="link" href="#/scholarships">ดูทุนทั้งหมด ${icon('arrowRight')}</a></header>
      <div class="ann-open-list">${open.map((x) => { const d = daysLeft(x.deadline); return `<article class="ao-item">
        <div class="ao-main"><b>${esc(x.title)}</b><small>${icon('building')} ${esc(sponsor(v, x.sponsorId).name || '-')} · <b>${num(x.amount)}</b> บาท/ทุน · ${num(x.quota)} ทุน</small>
          <small class="ao-dl${d !== null && d <= 7 ? ' soon' : ''}">${icon('clock')} ปิดรับ ${thDate(x.deadline, { day: 'numeric', month: 'long', year: 'numeric' })}${d !== null ? ` (${d <= 0 ? 'วันสุดท้าย' : `เหลือ ${d} วัน`})` : ''}</small></div>
        <div class="ao-act"><button class="btn ghost" data-detail="${esc(x.id)}">${icon('eye')} รายละเอียด</button><a class="btn primary" href="#/apply/${esc(x.id)}">${icon('send')} สมัครทุนนี้</a></div></article>`; }).join('')}</div></section>` : ''}
    <div class="ann-list">${list.map((a) => {
      const s = v.scholarships.find((x) => x.id === a.scholarshipId) || matchScholarship(v, a);
      const sp = sponsor(v, a.sponsorId || s?.sponsorId);
      const poster = a.poster || s?.poster;
      return `<article class="card ann ${a.pinned ? 'pinned' : ''} ${poster ? 'with-poster' : ''}">
        ${poster ? `<a class="ann-poster" href="${esc(poster)}" target="_blank" rel="noopener"><img src="${esc(poster)}" alt="โปสเตอร์ประกาศ" loading="lazy"></a>` : ''}
        <div class="ann-content">
        <div class="ann-meta">${a.pinned ? badge('ปักหมุด', 'warning', 'pin') : ''}${a.tag ? badge(a.tag, 'info') : ''}<span class="muted">${thDate(a.date, { day: 'numeric', month: 'long', year: 'numeric' })}${a.author ? ` · โดย ${esc(a.author)}` : ''}</span></div>
        <h3>${esc(a.title)}</h3>
        ${sp.name ? `<p class="sch-sponsor">${icon('building')} ${esc(sp.name)}</p>` : ''}
        <p class="ann-body">${esc(a.body).replace(/\n/g, '<br>')}</p>
        <div class="ann-actions">${s ? `<button class="btn ghost sm" data-detail="${esc(s.id)}">${icon('eye')} รายละเอียดทุน</button>${isOpen(s) ? `<a class="btn primary sm" href="#/apply/${esc(s.id)}">${icon('send')} สมัครทุนนี้</a>${badge(`ปิดรับ ${thDate(s.deadline)}`, 'good', 'clock')}` : badge('ปิดรับสมัครแล้ว', 'neutral')}` : ''}${a.link ? `<a class="btn ghost sm" href="${esc(a.link)}" target="_blank" rel="noopener">${icon('link')} ลิงก์ที่เกี่ยวข้อง</a>` : ''}</div>
        </div></article>`;
    }).join('') || empty('ยังไม่มีประกาศ', 'megaphone')}</div>`;
  },
  mount(el, v) { $$('[data-detail]', el).forEach((b) => (b.onclick = () => schDetail(v, b.dataset.detail))); },
};

// ======================= SPONSORS =======================
const spf = { q: '', type: '', cat: '' };
export const sponsors = {
  title: 'แหล่งทุนและผู้สนับสนุน', live: true,
  render(v) {
    const cats = [...new Set(v.sponsors.map((s) => s.category).filter(Boolean))];
    return `<header class="page-head"><div><h1>ฐานข้อมูลแหล่งทุนและหน่วยงานผู้สนับสนุน</h1><p>รวบรวมหน่วยงานที่ให้การสนับสนุนทุนการศึกษาแก่นักเรียน นักศึกษา</p></div></header>
    <div class="filters">
      <label class="search">${icon('search')}<input id="q" type="search" placeholder="ค้นหาหน่วยงาน" value="${esc(spf.q)}"></label>
      <select id="fType">${opt('', 'ภายใน/ภายนอก', spf.type)}${Object.entries(TYPES).map(([k, l]) => opt(k, l, spf.type)).join('')}</select>
      <select id="fCat">${opt('', 'ทุกหมวดหมู่หน่วยงาน', spf.cat)}${cats.map((c) => opt(c, c, spf.cat)).join('')}</select>
    </div><div id="spList" class="cards"></div>`;
  },
  mount(el, v) {
    const all = stats(v, '');
    const draw = () => {
      const q = spf.q.toLowerCase();
      const list = v.sponsors.filter((s) => (!q || `${s.name} ${s.category}`.toLowerCase().includes(q)) && (!spf.type || s.type === spf.type) && (!spf.cat || s.category === spf.cat))
        .map((s) => ({ s, st: all.bySponsor.find((x) => x.key === s.id) || { count: 0, amount: 0 }, progs: v.scholarships.filter((x) => x.sponsorId === s.id) }))
        .sort((a, b) => b.st.amount - a.st.amount);
      $('#spList', el).innerHTML = list.map(({ s, st, progs }) => `<article class="card sp-card">
        <div class="sp-head"><div class="avatar">${esc([...(s.name || '?')].find((c) => /[ก-ฮA-Za-z]/.test(c)) || '?')}</div><div><h3>${esc(s.name)}</h3><div class="sp-tags">${badge(TYPES[s.type] || '-', s.type === 'external' ? 'info' : 'neutral')}${s.category ? badge(s.category, 'neutral') : ''}</div></div></div>
        <div class="sp-stats"><div><span>ยอดทุนสะสม</span><b>${num(st.amount)}</b><small>บาท</small></div><div><span>ทุนที่มอบ</span><b>${num(st.count)}</b><small>ทุน</small></div><div><span>โครงการทุน</span><b>${progs.length}</b><small>รายการ</small></div></div>
        ${s.description ? `<p class="muted">${esc(s.description)}</p>` : ''}
        <ul class="sp-contact">${s.contact ? `<li>${icon('users')} ${esc(s.contact)}</li>` : ''}${s.phone ? `<li>${icon('phone')} ${esc(s.phone)}</li>` : ''}${s.email ? `<li>${icon('mail')} ${esc(s.email)}</li>` : ''}${s.website ? `<li>${icon('globe')} <a href="${esc(s.website)}" target="_blank" rel="noopener">${esc(s.website.replace(/^https?:\/\//, ''))}</a></li>` : ''}</ul>
      </article>`).join('') || empty('ไม่พบหน่วยงาน', 'building');
    };
    $('#q', el).oninput = (e) => { spf.q = e.target.value; draw(); };
    $('#fType', el).onchange = (e) => { spf.type = e.target.value; draw(); };
    $('#fCat', el).onchange = (e) => { spf.cat = e.target.value; draw(); };
    draw();
  },
};

// ======================= RECIPIENTS =======================
const rf = { q: '', year: '', dept: '', level: '', type: '', cat: '', sponsor: '', page: 1 };
export const recipients = {
  title: 'ผู้ได้รับทุน', live: true,
  render(v) {
    return `<header class="page-head"><div><h1>ข้อมูลผู้ได้รับทุนการศึกษา</h1><p>ค้นหารายปี รายแผนกวิชา และรายประเภททุน${store.isStaff ? '' : ' (แสดงชื่อแบบย่อเพื่อคุ้มครองข้อมูลส่วนบุคคล)'}</p></div>
      <button class="btn ghost" id="pdf">${icon('printer')} ส่งออก PDF</button></header>
    <div class="filters">
      <label class="search">${icon('search')}<input id="q" type="search" placeholder="ค้นหาชื่อ หรือชื่อทุน" value="${esc(rf.q)}"></label>
      ${yearSelect(v, rf.year, 'fYear')}
      <select id="fDept">${opt('', 'ทุกแผนกวิชา', rf.dept)}${deptOpts(v).map((o) => opt(o.value, o.label, rf.dept)).join('')}</select>
      ${catSelect(v, rf.cat)}
      <select id="fLevel">${opt('', 'ทุกระดับชั้น', rf.level)}${LEVELS.map((l) => opt(l, l, rf.level)).join('')}</select>
      <select id="fType">${opt('', 'ภายใน/ภายนอก', rf.type)}${Object.entries(TYPES).map(([k, l]) => opt(k, l, rf.type)).join('')}</select>
      <select id="fSp">${opt('', 'ทุกแหล่งทุน', rf.sponsor)}${v.sponsors.map((s) => opt(s.id, s.name, rf.sponsor)).join('')}</select>
    </div>
    <div id="recSummary" class="summary-strip"></div>
    <article class="card flush"><div id="recTable"></div></article>`;
  },
  mount(el, v) {
    const PER = 25;
    const filtered = () => {
      const q = rf.q.toLowerCase();
      return v.recipients.filter((r) => (!q || `${r.name} ${r.scholarshipTitle}`.toLowerCase().includes(q)) && (!rf.year || String(r.year) === rf.year) && (!rf.dept || r.departmentId === rf.dept) && (!rf.cat || r.categoryId === rf.cat) && (!rf.level || r.level === rf.level) && (!rf.type || r.type === rf.type) && (!rf.sponsor || r.sponsorId === rf.sponsor))
        .sort((a, b) => String(b.year).localeCompare(String(a.year)) || b.amount - a.amount);
    };
    const draw = () => {
      const list = filtered();
      const pages = Math.max(1, Math.ceil(list.length / PER));
      rf.page = Math.min(rf.page, pages);
      const rows = list.slice((rf.page - 1) * PER, rf.page * PER);
      const total = list.reduce((t, r) => t + (Number(r.amount) || 0), 0);
      $('#recSummary', el).innerHTML = `<span>พบ <b>${num(list.length)}</b> รายการ</span><span>ยอดเงินรวม <b>${num(total)}</b> บาท</span><span>ภายนอก <b>${num(list.filter((r) => r.type === 'external').length)}</b> · ภายใน <b>${num(list.filter((r) => r.type !== 'external').length)}</b></span>`;
      $('#recTable', el).innerHTML = rows.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>ชื่อ-สกุล</th><th>ระดับ</th><th>แผนกวิชา</th><th>ทุนการศึกษา</th><th>ประเภททุน</th><th>แหล่งทุน</th><th>ปี</th><th class="n">จำนวนเงิน</th></tr></thead><tbody>
        ${rows.map((r) => `<tr><td><b>${esc(r.name)}</b>${store.isStaff && r.studentId ? `<small class="block muted">${esc(r.studentId)}</small>` : ''}</td><td>${esc(r.level)}${r.classYear ? `/${esc(r.classYear)}` : ''}</td><td>${esc(deptName(v, r.departmentId).replace('แผนกวิชา', ''))}</td><td>${esc(r.scholarshipTitle)}</td><td>${esc(catName(v, r.categoryId) || '-')}</td><td>${badge(r.type === 'external' ? 'ภายนอก' : 'ภายใน', r.type === 'external' ? 'info' : 'neutral')} <span class="muted">${esc(sponsor(v, r.sponsorId).name || '')}</span></td><td>${esc(r.year)}</td><td class="n strong">${num(r.amount)}</td></tr>`).join('')}
        </tbody></table></div>
        <div class="pager"><button class="btn ghost sm" data-pg="-1" ${rf.page <= 1 ? 'disabled' : ''}>ก่อนหน้า</button><span>หน้า ${rf.page} / ${pages}</span><button class="btn ghost sm" data-pg="1" ${rf.page >= pages ? 'disabled' : ''}>ถัดไป</button></div>` : empty('ไม่พบข้อมูลตามเงื่อนไข', 'users');
      $$('[data-pg]', el).forEach((b) => (b.onclick = () => { rf.page += Number(b.dataset.pg); draw(); }));
    };
    $('#q', el).oninput = (e) => { rf.q = e.target.value; rf.page = 1; draw(); };
    [['#fYear', 'year'], ['#fDept', 'dept'], ['#fCat', 'cat'], ['#fLevel', 'level'], ['#fType', 'type'], ['#fSp', 'sponsor']].forEach(([id, k]) => ($(id, el).onchange = (e) => { rf[k] = e.target.value; rf.page = 1; draw(); }));
    $('#pdf', el).onclick = () => printReport('recipients', v, { year: rf.year, rec: filtered() });
    draw();
  },
};

// ======================= APPLY =======================
const studentFields = (v) => [
  { name: 'prefix', label: 'คำนำหน้า', type: 'select', options: PREFIXES.map((p) => ({ value: p, label: p })), required: true },
  { name: 'firstName', label: 'ชื่อ', required: true },
  { name: 'lastName', label: 'นามสกุล', required: true },
  { name: 'studentId', label: 'รหัสนักศึกษา', required: true, inputmode: 'numeric', pattern: '[0-9]{5,15}', hint: 'ตัวเลข 5–15 หลัก' },
  { name: 'level', label: 'ระดับชั้น', type: 'select', options: LEVELS.map((l) => ({ value: l, label: l })), required: true, empty: 'เลือกระดับชั้น' },
  { name: 'classYear', label: 'ชั้นปี', type: 'select', options: ['1', '2', '3'].map((y) => ({ value: y, label: `ปีที่ ${y}` })), required: true, empty: 'เลือกชั้นปี' },
  { name: 'departmentId', label: 'แผนกวิชา', type: 'select', options: deptOpts(v), required: true, empty: 'เลือกแผนกวิชา', span: 2 },
  { name: 'gpa', label: 'เกรดเฉลี่ยสะสม (GPAX)', type: 'number', step: '0.01', min: 0, max: 4, required: true },
  { name: 'birthDate', label: 'วันเกิด', type: 'date' },
  { name: 'phone', label: 'เบอร์โทรศัพท์', type: 'tel', required: true, placeholder: '08x-xxx-xxxx' },
  { name: 'email', label: 'อีเมล', type: 'email' },
  { name: 'address', label: 'ที่อยู่ปัจจุบัน', type: 'textarea', rows: 2, required: true, span: 3 },
];
const familyFields = [
  { name: 'parentName', label: 'ชื่อ-สกุล ผู้ปกครอง', required: true },
  { name: 'parentRelation', label: 'ความเกี่ยวข้อง', placeholder: 'บิดา / มารดา / ผู้ปกครอง' },
  { name: 'parentJob', label: 'อาชีพผู้ปกครอง', required: true },
  { name: 'parentPhone', label: 'โทรศัพท์ผู้ปกครอง', type: 'tel' },
  { name: 'income', label: 'รายได้ครอบครัวรวม (บาท/ปี)', type: 'number', min: 0, required: true },
  { name: 'siblings', label: 'จำนวนพี่น้อง (รวมตนเอง)', type: 'number', min: 1 },
];
const last = { submitted: null };

function prefillFromUser() {
  const u = store.user;
  if (!u || u.role !== 'student') return { prefix: 'นาย' };
  const m = String(u.name || '').match(/^(นางสาว|นาง|นาย|น\.ส\.)?\s*(\S+)\s*(.*)$/) || [];
  return { prefix: m[1] === 'น.ส.' ? 'นางสาว' : m[1] || 'นาย', firstName: m[2] || '', lastName: m[3] || '', studentId: u.username, level: u.level, classYear: u.classYear, departmentId: u.departmentId, phone: u.phone, email: u.email };
}

export const apply = {
  title: 'ยื่นสมัครขอรับทุน', live: false,
  render(v, [id]) {
    const s = v.scholarships.find((x) => x.id === id);
    if (!s) return `<div class="card">${empty('ไม่พบทุนการศึกษานี้', 'alert')}<div class="center"><a class="btn primary" href="#/scholarships">กลับไปหน้าทุนการศึกษา</a></div></div>`;
    if (last.submitted?.application.scholarshipId === id) return successView(last.submitted);
    const sp = sponsor(v, s.sponsorId);
    const staffMode = store.can('docCheck');
    const relayMissing = store.mode !== 'github' && !store.relayUrl();
    const pre = prefillFromUser();
    return `<a class="back" href="#/scholarships">← กลับไปหน้าทุนการศึกษา</a>
    <header class="page-head"><div><h1>ใบสมัครขอรับทุนการศึกษา</h1><p>${esc(s.title)} · ${esc(sp.name || '')}</p></div></header>
    ${relayMissing ? `<div class="notice tone-warning">${icon('alert')}<div><b>ระบบรับสมัครออนไลน์ยังไม่เปิดใช้งาน</b><p>ผู้ดูแลระบบยังไม่ได้ตั้งค่าตัวรับใบสมัคร (Relay) — กรุณาติดต่องานครูที่ปรึกษาและการแนะแนว หรือกรอกข้อมูลแล้วพิมพ์ใบสมัครเพื่อยื่นด้วยตนเอง</p></div></div>` : ''}
    ${staffMode ? `<div class="notice tone-info">${icon('shield')}<div><b>โหมดเจ้าหน้าที่</b><p>ใบสมัครจะบันทึกในนาม ${esc(store.user.name)}</p></div></div>` : ''}
    <div class="apply-layout">
      <form id="appForm" class="apply-form" novalidate>
        <section class="card"><h3 class="sec-title"><span>1</span>ข้อมูลผู้สมัคร</h3><div class="form-grid">${studentFields(v).map((f) => field(f, pre[f.name] ?? '')).join('')}</div></section>
        <section class="card"><h3 class="sec-title"><span>2</span>ข้อมูลครอบครัว</h3><div class="form-grid">${familyFields.map((f) => field(f, '')).join('')}</div></section>
        <section class="card"><h3 class="sec-title"><span>3</span>เหตุผลและผลงาน</h3>
          <div class="form-grid">${field({ name: 'reason', label: 'เหตุผลความจำเป็นในการขอรับทุน', type: 'textarea', rows: 5, required: true, span: 3, placeholder: 'อธิบายสภาพครอบครัว ความจำเป็น และเป้าหมายทางการศึกษา' })}
          ${field({ name: 'achievements', label: 'ผลงาน / กิจกรรม / ความสามารถพิเศษ (ถ้ามี)', type: 'textarea', rows: 3, span: 3 })}</div></section>
        <section class="card"><h3 class="sec-title"><span>4</span>แนบเอกสารและหลักฐานประกอบ</h3>
          <p class="muted">รองรับไฟล์ PDF, JPG, PNG ขนาดไม่เกิน ${CONFIG.maxFileMB} MB ต่อไฟล์ — เจ้าหน้าที่จะตรวจสอบเอกสารทุกรายการ</p>
          <div class="uploads">${(s.documents || []).map((d, i) => uploadSlot(`doc${i}`, d, true)).join('')}${uploadSlot('extra', 'หลักฐานเพิ่มเติม (ถ้ามี)', false, true)}</div></section>
        <section class="card consent">
          <label class="switch"><input type="checkbox" id="consent" required><span>ข้าพเจ้ายืนยันว่าข้อมูลเป็นความจริง และยินยอมให้สถานศึกษาเก็บรวบรวมและใช้ข้อมูลส่วนบุคคลเพื่อการพิจารณาทุนการศึกษาตาม พ.ร.บ.คุ้มครองข้อมูลส่วนบุคคล พ.ศ. 2562</span></label>
          <div class="form-actions"><button type="button" class="btn ghost" id="previewPdf">${icon('printer')} พิมพ์ใบสมัคร (ร่าง)</button><button class="btn primary lg" id="submitBtn" ${relayMissing ? 'disabled' : ''}>${icon('send')} ยื่นใบสมัคร</button></div>
          <div id="progress" class="progress-line" hidden></div>
        </section>
      </form>
      <aside class="apply-side"><div class="card sticky">
        ${s.poster ? `<img class="side-poster" src="${esc(s.poster)}" alt="">` : ''}
        <span class="eyebrow">${icon('award')} ทุนที่สมัคร</span>
        <h3>${esc(s.title)}</h3>
        <div class="sch-amount"><b>${num(s.amount)}</b> บาท/ทุน</div>
        <div class="side-row"><span>ประเภททุน</span><b>${esc(catName(v, s.categoryId) || TYPES[s.type])}</b></div>
        <div class="side-row"><span>โควตา</span><b>${num(s.quota)} ทุน</b></div>
        <div class="side-row"><span>ปิดรับสมัคร</span><b>${thDate(s.deadline)}</b></div>
        <div class="divider"></div>
        <h4 class="mini-title">ตรวจสอบคุณสมบัติอัตโนมัติ</h4>
        <ul id="elig" class="elig"></ul>
      </div></aside>
    </div>`;
  },
  mount(el, v, [id]) {
    const s = v.scholarships.find((x) => x.id === id);
    if (!s) return;
    if (last.submitted?.application.scholarshipId === id) {
      $('#printApp', el).onclick = () => printApplication(last.submitted.application, store.view());
      $('#newApp', el).onclick = () => { last.submitted = null; rerender(); };
      return;
    }
    const form = $('#appForm', el);
    const fields = [...studentFields(v), ...familyFields];
    const read = () => {
      const st = {};
      for (const f of fields) st[f.name] = form.elements[f.name].value.trim();
      ['gpa', 'income', 'siblings'].forEach((k) => (st[k] = st[k] === '' ? '' : Number(st[k])));
      return st;
    };
    const syncClass = () => {
      const allowed = CLASS_YEARS[form.elements.level.value] || ['1', '2', '3'];
      const cy = form.elements.classYear;
      [...cy.options].forEach((o) => (o.hidden = o.value && !allowed.includes(o.value)));
      if (cy.value && !allowed.includes(cy.value)) cy.value = '';
    };
    const drawElig = () => {
      const e = eligibility(s, read());
      $('#elig', el).innerHTML = e.checks.map((c) => `<li class="${c.ok === true ? 'ok' : c.ok === false ? 'bad' : 'wait'}">${icon(c.ok === true ? 'check' : c.ok === false ? 'x' : 'clock')}<span>${esc(c.label)}</span></li>`).join('');
      return e;
    };
    if (store.isStudent) form.elements.studentId.readOnly = true;
    form.addEventListener('input', drawElig);
    form.elements.level.addEventListener('change', syncClass);
    drawElig();
    bindUploads(el);
    const collect = () => ({ scholarshipId: s.id, year: s.year, student: read(), reason: form.elements.reason.value.trim(), achievements: form.elements.achievements.value.trim() });
    $('#previewPdf', el).onclick = () => printApplication({ ...collect(), code: 'ฉบับร่าง', status: '', submittedAt: new Date().toISOString(), files: gatherFiles(el).map((f) => ({ label: f.label, name: f.file.name })) }, v);

    form.onsubmit = async (e) => {
      e.preventDefault();
      if (!form.checkValidity()) { form.reportValidity(); return; }
      const missing = $$('.upload[data-required="1"]', el).filter((u) => !u._files?.length);
      if (missing.length && !store.can('docCheck')) { toast(`กรุณาแนบเอกสาร: ${missing[0].dataset.label}`, 'warning'); missing[0].scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
      const elig = drawElig();
      if (!elig.ok) {
        if (!store.can('docCheck')) { toast('คุณสมบัติไม่ตรงตามเงื่อนไขของทุนนี้ กรุณาตรวจสอบ', 'warning'); return; }
        if (!(await confirmBox('คุณสมบัติไม่ตรงตามเงื่อนไขทุน (หรืออยู่นอกช่วงรับสมัคร) ต้องการบันทึกใบสมัครต่อในนามเจ้าหน้าที่หรือไม่?', { okText: 'บันทึกต่อ' }))) return;
      }
      const btn = $('#submitBtn', el); const prog = $('#progress', el);
      btn.disabled = true; prog.hidden = false;
      try {
        const application = collect();
        const files = gatherFiles(el);
        const res = await store.submitApplication(application, files, (m) => (prog.textContent = m));
        last.submitted = { code: res.code, application: res.application || { ...application, code: res.code, status: 'submitted', submittedAt: new Date().toISOString(), files: files.map((f) => ({ label: f.label, name: f.file.name })) } };
        toast('ยื่นใบสมัครเรียบร้อยแล้ว');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        rerender();
      } catch (err) {
        toast(err.message, 'critical'); btn.disabled = false; prog.hidden = true;
      }
    };
  },
};
export function uploadSlot(key, label, required, multiple = false) {
  return `<div class="upload" data-key="${key}" data-label="${esc(label)}" data-required="${required ? 1 : 0}">
    <label class="drop">${icon('upload')}<div><b>${esc(label)}${required ? ' <span class="req">*</span>' : ''}</b><small>คลิกหรือลากไฟล์มาวาง</small></div>
      <input type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/*" ${multiple ? 'multiple' : ''}></label>
    <ul class="file-list"></ul></div>`;
}
export function bindUploads(el) {
  $$('.upload', el).forEach((u) => {
    u._files = [];
    const input = $('input', u); const list = $('.file-list', u); const drop = $('.drop', u);
    const draw = () => {
      list.innerHTML = u._files.map((f, i) => `<li>${icon('paperclip')}<span>${esc(f.name)}</span><small>${fileSize(f.size)}</small><button type="button" class="icon-btn sm" data-rm="${i}" aria-label="ลบไฟล์">${icon('x')}</button></li>`).join('');
      u.classList.toggle('has', u._files.length > 0);
      $$('[data-rm]', list).forEach((b) => (b.onclick = () => { u._files.splice(Number(b.dataset.rm), 1); draw(); }));
    };
    const add = (files) => {
      for (const f of files) {
        if (f.size > CONFIG.maxFileMB * 1048576) { toast(`ไฟล์ ${f.name} ใหญ่เกิน ${CONFIG.maxFileMB} MB`, 'warning'); continue; }
        if (!/pdf|image\//.test(f.type) && !/\.(pdf|jpe?g|png)$/i.test(f.name)) { toast(`ไม่รองรับไฟล์ ${f.name}`, 'warning'); continue; }
        if (gatherFiles(el).length >= CONFIG.maxFiles) { toast(`แนบได้สูงสุด ${CONFIG.maxFiles} ไฟล์`, 'warning'); break; }
        if (input.multiple) u._files.push(f); else u._files = [f];
      }
      draw();
    };
    input.onchange = () => { add([...input.files]); input.value = ''; };
    drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); };
    drop.ondragleave = () => drop.classList.remove('over');
    drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('over'); add([...e.dataTransfer.files]); };
  });
}
export const gatherFiles = (el) => $$('.upload', el).flatMap((u) => (u._files || []).map((file) => ({ file, label: u.dataset.key === 'extra' ? 'หลักฐานเพิ่มเติม' : u.dataset.label })));

function successView(r) {
  return `<div class="success card">
    <div class="success-ic">${icon('check')}</div>
    <h1>ยื่นใบสมัครเรียบร้อยแล้ว</h1>
    <p>กรุณาบันทึกเลขที่ใบสมัครไว้เพื่อใช้ติดตามสถานะ</p>
    <div class="code-box">${esc(r.code)}</div>
    <div class="success-actions">
      <button class="btn primary" id="printApp">${icon('printer')} ดาวน์โหลดใบสมัคร PDF (A4)</button>
      <a class="btn ghost" href="${store.isStudent ? '#/my' : '#/track'}">${icon('search')} ติดตามสถานะ</a>
      <button class="btn ghost" id="newApp">${icon('plus')} สมัครทุนอื่น</button>
    </div>
    <p class="muted small">เจ้าหน้าที่จะตรวจสอบเอกสารและหลักฐาน หากไม่ครบถ้วน ระบบจะแจ้งสถานะ "เอกสารไม่ครบ" และสามารถแนบเพิ่มเติมได้ที่หน้าติดตามสถานะ</p>
  </div>`;
}

// ======================= TRACK / MY APPLICATIONS =======================
function reviewSteps(a) {
  const rv = a.review || {};
  const steps = [
    { label: 'ยื่นใบสมัคร', done: true, at: a.submittedAt },
    { label: 'ตรวจสอบเอกสาร/หลักฐาน', done: !!rv.docCheck, bad: rv.docCheck && (rv.docCheck.result || rv.docCheck.decision) === 'incomplete', at: rv.docCheck?.at },
    ...STAGES.filter((s) => !s.optional || rv[s.key]).map((s) => ({ label: s.label.replace('ผลการพิจารณาของ', '').replace('ความเห็น', ''), done: !!rv[s.key], bad: rv[s.key] && ['oppose', 'reject'].includes(rv[s.key].decision), at: rv[s.key]?.at })),
  ];
  return `<ol class="steps">${steps.map((s) => `<li class="${s.done ? (s.bad ? 'bad' : 'done') : ''}"><i>${icon(s.done ? (s.bad ? 'x' : 'check') : 'clock')}</i><b>${esc(s.label)}</b><span>${s.at ? thDate(s.at) : 'รอดำเนินการ'}</span></li>`).join('')}</ol>`;
}
function appCard(a, v, { canAdd }) {
  const s = v.scholarships.find((x) => x.id === a.scholarshipId);
  const st = STATUS[a.status] || {};
  return `<article class="card">
    <div class="track-head"><div><span class="muted">เลขที่ ${esc(a.code)}</span><h3>${esc(s?.title || a.scholarshipTitle || '-')}</h3></div>${badge(st.label || a.status, st.tone, st.icon)}</div>
    ${reviewSteps(a)}
    ${a.status === 'needs_docs' || canAdd ? `<div class="notice tone-warning addfiles" data-app="${esc(a.code)}">${icon('paperclip')}<div><b>${a.status === 'needs_docs' ? 'เจ้าหน้าที่ขอเอกสารเพิ่มเติม' : 'แนบเอกสาร/หลักฐานเพิ่มเติม'}</b>
      <p>${esc([...(a.history || [])].reverse().find((h) => h.status === 'needs_docs')?.note || 'แนบไฟล์หลักฐานเพิ่มเติมได้ที่นี่')}</p>
      <div class="uploads">${uploadSlot('extra', 'เลือกไฟล์เอกสารเพิ่มเติม', false, true)}</div><button class="btn primary sm" data-send>${icon('upload')} ส่งเอกสารเพิ่มเติม</button></div></div>` : ''}
    <details class="table-toggle"><summary>ประวัติการดำเนินการ</summary>
    <ol class="timeline">${(a.history || []).slice().reverse().map((h) => `<li class="tone-${STATUS[h.status]?.tone || 'neutral'}"><b>${esc(STATUS[h.status]?.label || h.status)}</b><span>${thDateTime(h.at)}</span>${h.note ? `<p>${esc(h.note)}</p>` : ''}</li>`).join('')}</ol></details>
  </article>`;
}
function bindAddFiles(box, ident) {
  bindUploads(box);
  $('[data-send]', box).onclick = async (e) => {
    const files = gatherFiles(box);
    if (!files.length) return toast('กรุณาเลือกไฟล์', 'warning');
    e.target.disabled = true;
    try { await store.addFiles(ident, files); toast('ส่งเอกสารเพิ่มเติมแล้ว'); rerender(); } catch (err) { toast(err.message, 'critical'); e.target.disabled = false; }
  };
}

export const track = {
  title: 'ติดตามสถานะใบสมัคร', live: false,
  render() {
    return `<header class="page-head"><div><h1>ติดตามสถานะใบสมัคร</h1><p>กรอกเลขที่ใบสมัครและรหัสนักศึกษาเพื่อตรวจสอบผลการพิจารณา และแนบเอกสารเพิ่มเติม</p></div></header>
    <div class="track-layout"><form id="trackForm" class="card">
      <div class="form-grid cols-1">${field({ name: 'code', label: 'เลขที่ใบสมัคร', required: true, placeholder: 'เช่น TL69-ABC123' })}${field({ name: 'studentId', label: 'รหัสนักศึกษา', required: true, inputmode: 'numeric' })}</div>
      <button class="btn primary block">${icon('search')} ตรวจสอบสถานะ</button></form>
      <div id="trackResult"></div></div>`;
  },
  mount(el, v) {
    const form = $('#trackForm', el);
    form.onsubmit = async (e) => {
      e.preventDefault();
      const box = $('#trackResult', el);
      box.innerHTML = `<div class="card"><div class="skeleton"></div></div>`;
      const code = form.elements.code.value; const studentId = form.elements.studentId.value;
      try {
        const { application: a } = await store.track(code, studentId);
        box.innerHTML = appCard(a, v, { canAdd: !['approved', 'rejected'].includes(a.status) });
        const add = $('.addfiles', box);
        if (add) bindAddFiles(add, { code: code.trim().toUpperCase(), studentId: studentId.trim(), appId: store.isStaff ? a.id : undefined });
      } catch (err) { box.innerHTML = `<div class="notice tone-critical">${icon('alert')}<div><b>ไม่พบข้อมูล</b><p>${esc(err.message)}</p></div></div>`; }
    };
  },
};

// ======================= นักศึกษา: ทุนของฉัน =======================
const MEDAL_TH = { bronze: 'เหรียญทองแดง', silver: 'เหรียญเงิน', gold: 'เหรียญทอง' };
let tldeeCache = null; // { id, data, at }

export const my = {
  title: 'ทุนของฉัน', live: true, student: true,
  render(v) {
    const u = store.user || {};
    const loading = store.mine == null; // เพิ่งสแกนบัตร → ข้อมูลส่วนตัวกำลังโหลดตามมา
    const wait = `<div class="loading"><div class="spinner"></div><p>กำลังโหลดข้อมูล...</p></div>`;
    const mine = store.mine || [];
    const awards = [...(store.awards || [])].sort((a, b) => String(b.year).localeCompare(String(a.year)) || (b.amount || 0) - (a.amount || 0));
    const total = awards.reduce((s, r) => s + (Number(r.amount) || 0), 0);
    const pending = mine.filter((a) => !['approved', 'rejected'].includes(a.status)).length;
    const applied = new Set(mine.filter((a) => a.status !== 'rejected').map((a) => a.scholarshipId));
    const open = v.scholarships.filter((s) => isOpen(s));
    const dept = deptName(v, u.departmentId);
    const initial = String(u.name || '?').replace(/^(นาย|นางสาว|นาง|น\.ส\.|ด\.ช\.|ด\.ญ\.)\s*/, '').charAt(0);
    const byYear = awards.reduce((m, r) => ((m[r.year] = m[r.year] || []).push(r), m), {});
    return `<section class="me-hero card">
      <div class="me-avatar" aria-hidden="true">${esc(initial)}</div>
      <div class="me-id"><span class="eyebrow">${icon('graduation')} นักเรียน นักศึกษา</span><h1>${esc(u.name || u.username)}</h1>
        <a class="btn glass sm me-cardbtn" href="#/card">${icon('qr')} บัตรนักศึกษา</a><p>รหัส <b>${esc(u.username)}</b>${u.level ? ` · ${esc(u.level)}${u.classYear ? ` ปีที่ ${esc(u.classYear)}` : ''}` : ''}${u.departmentId ? ` · ${esc(dept)}` : ''}</p></div>
      <div class="me-tldee" id="tldeeBox"><div class="skeleton"></div></div>
    </section>
    <section class="me-kpis">
      <div class="me-kpi"><span>${icon('award')} ทุนที่ได้รับ</span><b>${loading ? '…' : num(awards.length)}</b><small>ทุน${awards.length ? ` · ${Object.keys(byYear).length} ปีการศึกษา` : ''}</small></div>
      <div class="me-kpi"><span>${icon('wallet')} ยอดเงินรวม</span><b>${loading ? '…' : num(total)}</b><small>บาท</small></div>
      <div class="me-kpi"><span>${icon('clock')} ใบสมัครรอพิจารณา</span><b>${loading ? '…' : num(pending)}</b><small>จากทั้งหมด ${num(mine.length)} ใบ</small></div>
      <a class="me-kpi link" href="#/scholarships"><span>${icon('megaphone')} ทุนที่เปิดรับขณะนี้</span><b>${num(open.length)}</b><small>ดูทุนทั้งหมด →</small></a>
    </section>
    <section class="card"><div class="card-head"><h3>${icon('trophy')} ประวัติการได้รับทุนการศึกษา</h3></div>
      ${loading ? wait : awards.length ? Object.keys(byYear).sort().reverse().map((y) => `<div class="me-year"><div class="me-year-h"><b>ปีการศึกษา ${esc(y)}</b><span>${num(byYear[y].reduce((s, r) => s + (Number(r.amount) || 0), 0))} บาท</span></div>
        <ul class="me-awards">${byYear[y].map((r) => `<li><i class="me-aw-ic ${r.type === 'external' ? 'ext' : 'int'}">${icon('award')}</i>
          <div><b>${esc(r.scholarshipTitle || '-')}</b><small>${esc(sponsor(v, r.sponsorId).name || '')}${catName(v, r.categoryId) ? ` · ${esc(catName(v, r.categoryId))}` : ''}</small></div>
          <span class="me-amt">${num(r.amount)} <small>บาท</small></span></li>`).join('')}</ul></div>`).join('')
        : empty('ยังไม่มีประวัติการได้รับทุนการศึกษา', 'award')}
    </section>
    <section class="card"><div class="card-head"><h3>${icon('megaphone')} ทุนที่เปิดรับสมัคร</h3><a class="btn ghost sm" href="#/scholarships">ดูทั้งหมด</a></div>
      ${open.length ? `<ul class="me-open">${open.map((s) => `<li><div><b>${esc(s.title)}</b><small>${esc(sponsor(v, s.sponsorId).name || '')} · ${num(s.amount)} บาท/ทุน · ปิดรับ ${thDate(s.deadline)}</small></div>
        ${loading ? '' : applied.has(s.id) ? badge('สมัครแล้ว', 'good', 'check') : `<a class="btn primary sm" href="#/apply/${esc(s.id)}">${icon('send')} สมัคร</a>`}</li>`).join('')}</ul>`
        : empty('ขณะนี้ยังไม่มีทุนที่เปิดรับสมัคร — ติดตามประกาศได้ที่หน้าประกาศประชาสัมพันธ์', 'megaphone')}
    </section>
    <h2 class="me-sec">${icon('file')} ใบสมัครของฉัน</h2>
    <div class="stack">${loading ? `<div class="card">${wait}</div>` : mine.length ? mine.map((a) => appCard(a, v, { canAdd: !['approved', 'rejected'].includes(a.status) })).join('') : `<div class="card">${empty('ยังไม่มีใบสมัคร', 'file')}</div>`}</div>`;
  },
  mount(el) {
    $$('.addfiles', el).forEach((box) => { const a = (store.mine || []).find((x) => x.code === box.dataset.app); bindAddFiles(box, { appId: a.id }); });
    const box = $('#tldeeBox', el);
    const link = `<a class="btn ghost sm" href="${esc(CONFIG.tldeeSite)}" target="_blank" rel="noopener">${icon('link')} เปิดระบบคนดีศรีท่าหลวง</a>`;
    const draw = (d) => {
      if (!d) { box.innerHTML = `<span class="eyebrow">${icon('shield')} คนดีศรีท่าหลวง</span><p class="muted small">ดูแต้มความดีและเหรียญได้ในระบบคนดีศรีท่าหลวง</p>${link}`; return; }
      box.innerHTML = `<span class="eyebrow">${icon('shield')} คนดีศรีท่าหลวง (ทำดีมีเกียรติ)</span>
        <div class="me-pts"><b>${num(d.points)}</b><span>แต้มความดี</span>${d.medal ? `<em class="medal ${esc(d.medal)}">${esc(MEDAL_TH[d.medal] || d.medal)}</em>` : ''}</div>${link}`;
    };
    const uid = store.user?.username;
    if (tldeeCache?.id === uid && Date.now() - tldeeCache.at < 300000) return draw(tldeeCache.data);
    store.tldeeProfile().then((d) => { tldeeCache = { id: uid, data: d, at: Date.now() }; if (box.isConnected) draw(d); }).catch(() => box.isConnected && draw(null));
  },
};

// ======================= เข้าสู่ระบบด้วยลิงก์ QR (#/q/<รหัส>/<ลายเซ็น>) / บัญชีคนดีศรีท่าหลวง (#/sso) =======================
let enterBusy = false;
const enterCard = (title, body) => `<div class="login-wrap"><div class="card login center">${body}<h1>${title}</h1></div></div>`;
async function enterWith(el, fn) {
  if (enterBusy) return;
  enterBusy = true;
  closeScanner(); // ปิดหน้าต่างกล้องสแกนทันทีเมื่อเริ่มเข้าสู่ระบบด้วย QR
  history.replaceState(null, '', '#/login'); // ลบรหัส QR ออกจากแถบที่อยู่/ประวัติ
  try {
    if (!store.relayUrl()) throw new Error('ระบบสำหรับนักศึกษายังไม่เปิดใช้งาน (ผู้ดูแลระบบยังไม่ได้เชื่อมต่อ Relay)');
    await fn();
    closeScanner(); // เข้าสู่ระบบสำเร็จ → ไม่ให้มีหน้าต่างสแกนค้าง
    toast(`ยินดีต้อนรับ ${store.user.name || store.user.username}`);
    location.replace('#/my');
  } catch (e) {
    el.innerHTML = enterCard('เข้าสู่ระบบไม่สำเร็จ', `<div class="success-ic bad">${icon('x')}</div>`) ;
    el.querySelector('.login').insertAdjacentHTML('beforeend', `<p class="muted">${esc(e.message)}</p><button type="button" class="btn primary block lg" data-scan>${icon('qr')} สแกน QR Code อีกครั้ง</button><a class="btn ghost block" href="#/">กลับหน้าแรก</a>`);
  } finally { enterBusy = false; }
}
export const qrEnter = {
  title: 'เข้าสู่ระบบด้วย QR Code', live: false,
  render: () => enterCard('กำลังเข้าสู่ระบบ...', `<div class="spinner"></div><p class="muted">ตรวจสอบ QR Code บัตรนักศึกษากับระบบคนดีศรีท่าหลวง</p>`),
  mount(el, v, [id, sig]) {
    if (!id || !/^[0-9a-f]{12}$/i.test(sig || '')) { location.replace('#/login'); return; }
    enterWith(el, () => store.loginQr(id, sig.toLowerCase()));
  },
};
// ลิงก์เดิม #/sso → หน้าเข้าสู่ระบบ (แต่ละระบบเข้าสู่ระบบแยกกัน)
export const sso = { title: 'เข้าสู่ระบบ', live: false, render: () => '', mount() { location.replace('#/login'); } };

// ======================= สั่งพิมพ์ผ่านมือถือ =======================
export const printHelp = {
  title: 'สั่งพิมพ์ผ่านมือถือ', live: false,
  render() {
    const docs = [
      ['เอกสารใบสมัครทุน', 'เปิดใบสมัคร → ปุ่ม "พิมพ์ / PDF"', store.isStudent ? '#/my' : '#/track', 'file'],
      ['รายงานสรุปทุนการศึกษา', 'หน้าแรก → ปุ่ม "รายงาน PDF"', '#/', 'chart'],
      ['โปสเตอร์ประกาศทุน', 'ทุนการศึกษา → รายละเอียด → พิมพ์โปสเตอร์', '#/scholarships', 'image'],
      store.isStudent ? ['บัตรนักศึกษา (QR)', 'บัตรนักศึกษา → ปุ่ม "พิมพ์บัตร"', '#/card', 'qr'] : ['QR Code สมัครทุน', 'หน้า QR Code → พิมพ์', '#/qr', 'qr'],
    ];
    return `<header class="page-head"><div><span class="eyebrow">${icon('printer')} มือถือ · แท็บเล็ต (iOS / Android)</span><h1>สั่งพิมพ์ผ่านมือถือ</h1><p>เชื่อมต่อเครื่องพิมพ์ ${esc(PRINTER.model)} ผ่าน Wi-Fi สำหรับมือถือและแท็บเล็ต แล้วสั่งพิมพ์เอกสารจากระบบได้ทันที</p></div></header>
    <div class="grid g-3-2">
      <article class="card">${printGuideHtml()}</article>
      <div class="stack">
        <article class="card"><h3>${icon('file')} เอกสารที่สั่งพิมพ์ได้</h3>
          <ul class="doc-list">${docs.map(([t, d, h, ic]) => `<li><a href="${h}"><span class="dl-ic">${icon(ic)}</span><div><b>${t}</b><small>${d}</small></div>${icon('arrowRight')}</a></li>`).join('')}</ul>
          <p class="muted small">ทุกครั้งที่กดพิมพ์ ระบบจะแสดงป๊อปอัพขั้นตอนเชื่อมต่อ Canon TS307 และ Serial Number ให้ก่อนพิมพ์</p></article>
        <article class="card inst-card"><h3>${icon('download')} ติดตั้งแอปพลิเคชัน</h3>
          <p class="muted">ติดตั้ง TL Scholarship ไว้บนหน้าจอโฮมของมือถือ/แท็บเล็ต เปิดใช้งานได้เร็วเหมือนแอปทั่วไป</p>
          <button type="button" class="btn primary block lg" data-install ${isStandalone() ? 'disabled' : ''}>${icon('download')} ${isStandalone() ? 'ติดตั้งแล้ว' : 'ติดตั้งแอปบนมือถือ'}</button></article>
      </div>
    </div>`;
  },
  mount(el) {
    bindPrintGuide(el);
  },
};

// ======================= บัตรนักศึกษา (ดิจิทัล + พิมพ์) =======================
export const card = {
  title: 'บัตรนักศึกษา', live: false, student: true,
  render(v) {
    const u = store.user || {};
    const data = { id: u.username, name: u.name, level: u.level, classYear: u.classYear, dept: u.departmentId ? deptName(v, u.departmentId).replace('แผนกวิชา', '') : '' };
    return `<header class="page-head"><div><span class="eyebrow">${icon('qr')} บัตรนักเรียน นักศึกษา</span><h1>บัตรนักศึกษาของฉัน</h1><p>แสดงบัตรนี้ หรือสแกน QR Code เพื่อเข้าสู่ระบบทุนการศึกษา · สั่งพิมพ์ผ่านมือถือได้</p></div></header>
    <section class="idc-stage"><div class="idc-live" id="myCard">${studentCardHtml(data, '<span class="idc-qrbox"><span class="spinner"></span></span>', { logo: v.institution?.logo || 'assets/img/logo-128.png', year: v.institution?.academicYear || '' })}</div></section>
    <div class="card-actions">
      <button type="button" class="btn primary xl" id="cardPrint" disabled>${icon('printer')}<span>พิมพ์บัตร</span></button>
      <button type="button" class="btn xl" id="cardZoom" disabled>${icon('eye')}<span>ขยาย QR</span></button>
    </div>
    <div class="notice tone-warning">${icon('shield')}<div><b>QR Code นี้ใช้เข้าสู่ระบบแทนรหัสผ่าน</b><p>อย่าส่งต่อหรือโพสต์รูปบัตรลงสื่อสังคมออนไลน์ หากบัตรสูญหายแจ้งครูที่ปรึกษาเพื่อออกบัตรใหม่</p></div></div>`;
  },
  async mount(el, v) {
    const u = store.user || {};
    const box = $('.idc-qrbox', el);
    let sig = '';
    try { await loadQrLib(); sig = await store.myQrSig(); } catch {}
    if (!box.isConnected) return;
    if (!sig) {
      box.outerHTML = '<span class="idc-noqr">ไม่พบ QR</span>';
      $('#myCard', el).insertAdjacentHTML('afterend', `<p class="muted center">ไม่พบข้อมูล QR Code — ออกจากระบบแล้ว<b>สแกนบัตรนักศึกษาเดิม</b>หรือเข้าสู่ระบบด้วยรหัสนักศึกษาอีกครั้ง หรือดูบัตรในระบบคนดีศรีท่าหลวง</p><div class="center"><a class="btn ghost" href="${esc(CONFIG.tldeeSite)}" target="_blank" rel="noopener">${icon('link')} เปิดระบบคนดีศรีท่าหลวง</a></div>`);
      return;
    }
    const url = qrLoginUrl(u.username, sig);
    box.outerHTML = qrSvg(url);
    const data = { id: u.username, name: u.name, level: u.level, classYear: u.classYear, dept: u.departmentId ? deptName(v, u.departmentId).replace('แผนกวิชา', '') : '' };
    const opt = { logo: v.institution?.logo || 'assets/img/logo-128.png', year: v.institution?.academicYear || '' };
    const pb = $('#cardPrint', el); const zb = $('#cardZoom', el);
    pb.disabled = zb.disabled = false;
    pb.onclick = () => printStudentCards([{ s: data, qr: qrSvg(url) }], opt);
    zb.onclick = () => modal({ title: 'QR Code เข้าสู่ระบบ', size: 'sm', body: `<div class="qr-zoom">${qrSvg(url)}<b>${esc(u.name || '')}</b><code>${esc(u.username)}</code></div>` });
  },
};

// ======================= ACCOUNT =======================
export const account = {
  title: 'บัญชีของฉัน', live: false, auth: true,
  render() {
    const u = store.user;
    const me = (store.view()?.users || []).find((x) => x.id === u.id) || u;
    const relay = store.mode === 'relay' || !!store.session?.userId; // บัญชีจริงในระบบ (Relay หรือรหัสผ่าน)
    const dept = store.view()?.departments.find((d) => d.id === u.departmentId);
    return `<header class="page-head"><div><span class="eyebrow">${icon('user')} บัญชีผู้ใช้งาน</span><h1>${esc(u.name)}</h1><p>${esc(ROLES[u.role]?.label)}${u.position ? ` · ${esc(u.position)}` : ''}${u.division ? ` · ${esc(u.division)}` : ''}${dept ? ` · ${esc(dept.name)}` : ''}</p></div></header>
    ${!relay ? `<div class="notice tone-info">${icon('key')}<div><b>เข้าสู่ระบบด้วย GitHub Token</b><p>ตั้งรหัสผ่านให้บัญชีผู้ดูแลระบบและครูที่ปรึกษาและการแนะแนว เพื่อเข้าสู่ระบบครั้งต่อไปด้วยชื่อผู้ใช้/รหัสผ่านได้ทันที (ไม่ต้องใช้ Token)</p><a class="btn primary sm" href="#/admin/settings/users">${icon('key')} ไปตั้งรหัสผ่าน</a></div></div>` : ''}
    <div class="grid g-2">
      ${relay && u.role !== 'student' ? `<article class="card"><h3>${icon('pen')} ลายมือชื่ออิเล็กทรอนิกส์</h3>
        <p class="muted">ใช้ลงนามในขั้นตอนพิจารณาทุนและเอกสาร PDF — วาดลายเซ็นด้วยเมาส์/นิ้ว หรืออัปโหลดรูปลายเซ็นพื้นหลังโปร่งใส</p>
        ${me.signature ? `<div class="sig-current"><span>ลายเซ็นปัจจุบัน</span><img src="${esc(me.signature)}" alt="ลายเซ็น"></div>` : ''}
        <canvas id="sigPad" class="sig-pad"></canvas>
        <div class="btn-row"><button class="btn ghost" id="sigClear">${icon('refresh')} ล้าง</button><label class="btn ghost">${icon('upload')} อัปโหลดรูป<input type="file" id="sigFile" accept="image/png" hidden></label><button class="btn primary" id="sigSave">${icon('check')} บันทึกลายเซ็น</button></div></article>` : ''}
      ${relay ? `<form class="card" id="pwForm"><h3>${icon('key')} เปลี่ยนรหัสผ่าน</h3>
        <div class="form-grid cols-1">${field({ name: 'old', label: 'รหัสผ่านเดิม', type: 'password', required: true })}${field({ name: 'nw', label: `รหัสผ่านใหม่ (${store.session?.userId ? 'อย่างน้อย 10 ตัว มีทั้งตัวอักษรและตัวเลข' : 'อย่างน้อย 6 ตัวอักษร'})`, type: 'password', required: true })}${field({ name: 'nw2', label: 'ยืนยันรหัสผ่านใหม่', type: 'password', required: true })}</div>
        <button class="btn primary">${icon('check')} เปลี่ยนรหัสผ่าน</button></form>
        <form class="card" id="profForm"><h3>${icon('phone')} ข้อมูลติดต่อ</h3><div class="form-grid cols-1">${field({ name: 'phone', label: 'โทรศัพท์', type: 'tel' }, me.phone)}${field({ name: 'email', label: 'อีเมล', type: 'email' }, me.email)}</div><button class="btn primary">${icon('check')} บันทึก</button></form>` : ''}
    </div>`;
  },
  mount(el) {
    const canvas = $('#sigPad', el);
    if (canvas) {
      const pad = signaturePad(canvas);
      let uploaded = '';
      $('#sigClear', el).onclick = () => { pad.clear(); uploaded = ''; };
      $('#sigFile', el).onchange = (e) => {
        const f = e.target.files[0]; if (!f) return;
        if (f.size > 200000) return toast('ไฟล์ลายเซ็นต้องไม่เกิน 200 KB', 'warning');
        const r = new FileReader(); r.onload = () => { uploaded = r.result; toast('เลือกรูปลายเซ็นแล้ว กด "บันทึกลายเซ็น"'); }; r.readAsDataURL(f);
      };
      $('#sigSave', el).onclick = async () => {
        const data = uploaded || pad.toDataURL();
        if (!data) return toast('กรุณาวาดลายเซ็นก่อน', 'warning');
        try { await store.op('myProfile', { signature: data }, 'บันทึกลายเซ็น'); toast('บันทึกลายเซ็นแล้ว'); rerender(); } catch (err) { toast(err.message, 'critical'); }
      };
    }
    $('#pwForm', el)?.addEventListener('submit', async (e) => {
      e.preventDefault(); const f = e.target;
      if (f.nw.value !== f.nw2.value) return toast('รหัสผ่านใหม่ไม่ตรงกัน', 'warning');
      try { await store.changePassword(f.old.value, f.nw.value); toast('เปลี่ยนรหัสผ่านแล้ว'); f.reset(); } catch (err) { toast(err.message, 'critical'); }
    });
    $('#profForm', el)?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try { await store.op('myProfile', { phone: e.target.phone.value, email: e.target.email.value }, 'แก้ไขข้อมูลติดต่อ'); toast('บันทึกแล้ว'); } catch (err) { toast(err.message, 'critical'); }
    });
  },
};
