// มือถือ/แท็บเล็ต: คู่มือสั่งพิมพ์ผ่าน Wi-Fi, ติดตั้งแอป (PWA), ตัวสร้าง QR Code และบัตรนักศึกษาแบบใหม่
import { $, esc, icon, toast, modal } from './ui.js';

// ---------------- อุปกรณ์ ----------------
export const isTouch = () => matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
export const isIOS = () => /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

// ---------------- สั่งพิมพ์ผ่านมือถือ (Canon PIXMA TS307 · ห้องงานทะเบียน) ----------------
export const PRINTER = {
  model: 'Canon PIXMA TS307',
  room: 'ห้องงานทะเบียน',
  app: 'Canon PRINT',
  serial: 'KSFV22232',
  play: 'https://play.google.com/store/apps/details?id=jp.co.canon.bsd.ad.pixmaprint',
  appStore: 'https://apps.apple.com/th/app/canon-print/id523390520',
};
const SKIP_KEY = 'tl_print_guide_skip';

export function printGuideHtml({ compact = false } = {}) {
  const P = PRINTER;
  const step = (n, body) => `<li class="pg-step"><span class="pg-n">${n}</span><div>${body}</div></li>`;
  return `<div class="pg${compact ? ' compact' : ''}">
    <div class="pg-printer">
      <span class="pg-printer-ic">${icon('printer')}</span>
      <div><small>ตั้งค่าเครื่องพิมพ์</small><b>${esc(P.model)}</b><span>${icon('building')} ${esc(P.room)} · ${icon('phone')} แอป ${esc(P.app)}</span></div>
    </div>
    <h4 class="pg-title">${icon('globe')} วิธีการเชื่อมต่อผ่าน Wi-Fi</h4>
    <ol class="pg-steps">
      ${step(1, '<b>เชื่อมต่อ Wi-Fi</b> ของมือถือเข้ากับเครือข่ายของเครื่องปริ้นเตอร์ <b>TS307</b>')}
      ${step(2, `<b>ดาวน์โหลดและเปิดแอป ${esc(P.app)}</b> บนมือถือหรือแท็บเล็ต`)}
      ${step(3, 'ทำตามขั้นตอนในแอปเพื่อ<b>ลงทะเบียนเครื่องปริ้นเตอร์</b>')}
      ${step(4, `ใส่รหัสผ่าน <b>Serial Number</b> ของเครื่อง (ตัวเลขใหญ่ด้านล่าง)
        <div class="pg-serial"><small>Serial Number (รหัสผ่านเครื่องปริ้นเตอร์)</small><code>${esc(P.serial)}</code>
        <button type="button" class="btn sm" data-copy-serial>${icon('clipboard')} คัดลอก</button></div>`)}
      ${step(5, '<b>เปิดไฟล์ และสั่งพิมพ์ได้เลย</b> — เลือกเครื่องพิมพ์ TS307 · กระดาษ A4')}
    </ol>
    <div class="pg-stores">
      <a class="btn" href="${esc(P.play)}" target="_blank" rel="noopener">${icon('download')} ดาวน์โหลดแอป · Google Play</a>
      <a class="btn" href="${esc(P.appStore)}" target="_blank" rel="noopener">${icon('download')} iPhone/iPad · App Store</a>
    </div>
    <p class="pg-note">${icon('search')} iPhone/iPad ค้นหา “${esc(P.app)}” ใน App Store · หรือใช้ AirPrint ของ iOS ได้เมื่อเชื่อมต่อ Wi-Fi เดียวกัน</p>
  </div>`;
}
export function bindPrintGuide(root) {
  root.querySelectorAll('[data-copy-serial]').forEach((b) => (b.onclick = async () => {
    try { await navigator.clipboard.writeText(PRINTER.serial); toast(`คัดลอก ${PRINTER.serial} แล้ว`); }
    catch { toast(`Serial Number: ${PRINTER.serial}`, 'warning'); }
  }));
}

/** แสดงขั้นตอนการพิมพ์ผ่านมือถือก่อนพิมพ์ (เฉพาะมือถือ/แท็บเล็ต ยกเว้นเลือก "ไม่ต้องแสดงอีก") */
export function beforePrint(doPrint, { force = false } = {}) {
  let skip = false;
  try { skip = localStorage.getItem(SKIP_KEY) === '1'; } catch {}
  if (!force && (!isTouch() || skip)) { doPrint(); return; }
  modal({
    title: 'สั่งพิมพ์ผ่านมือถือ', size: 'md',
    body: `<p class="muted">เชื่อมต่อเครื่องพิมพ์ ${esc(PRINTER.model)} ผ่าน Wi-Fi สำหรับมือถือและแท็บเล็ต (iOS / Android) ก่อนสั่งพิมพ์</p>${printGuideHtml()}
      <label class="switch inline pg-skip"><input type="checkbox" id="pgSkip"><span>เชื่อมต่อแล้ว ไม่ต้องแสดงขั้นตอนนี้อีก</span></label>`,
    actions: `<button class="btn ghost" data-close>ยกเลิก</button><button class="btn primary lg" data-go>${icon('printer')} พิมพ์เลย</button>`,
    onMount(m, api) {
      bindPrintGuide(m);
      $('[data-go]', m).onclick = () => {
        try { if ($('#pgSkip', m).checked) localStorage.setItem(SKIP_KEY, '1'); } catch {}
        api.close();
        doPrint();
      };
    },
  });
}
export const resetPrintGuide = () => { try { localStorage.removeItem(SKIP_KEY); } catch {} };

// ---------------- ติดตั้งแอปพลิเคชัน (PWA) ----------------
let deferred = null;
const listeners = new Set();
export const onInstallChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const notify = () => listeners.forEach((fn) => { try { fn(); } catch {} });
export const canInstall = () => !isStandalone();
export function initPwa() {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; notify(); });
  window.addEventListener('appinstalled', () => { deferred = null; toast('ติดตั้งแอปเรียบร้อยแล้ว'); notify(); });
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
}
export async function installApp() {
  if (isStandalone()) return toast('เปิดใช้งานแบบแอปอยู่แล้ว');
  if (deferred) {
    deferred.prompt();
    try { await deferred.userChoice; } catch {}
    deferred = null; notify();
    return;
  }
  const ios = isIOS();
  const step = (n, t) => `<li class="pg-step"><span class="pg-n">${n}</span><div>${t}</div></li>`;
  modal({
    title: 'ติดตั้งแอปพลิเคชันบนมือถือ', size: 'sm',
    body: `<div class="inst-head"><img src="assets/img/logo-192.png" alt=""><div><b>TL Scholarship</b><small>ระบบทุนการศึกษา · ใช้งานเหมือนแอป เปิดจากหน้าจอโฮม</small></div></div>
      <ol class="pg-steps">${ios
        ? step(1, 'เปิดหน้านี้ด้วย <b>Safari</b>') + step(2, 'แตะปุ่ม <b>แชร์</b> <span class="kbd">⬆︎</span> ด้านล่างจอ') + step(3, 'เลือก <b>“เพิ่มไปยังหน้าจอโฮม”</b> (Add to Home Screen)') + step(4, 'แตะ <b>เพิ่ม</b> — ไอคอนแอปจะอยู่บนหน้าจอโฮม')
        : step(1, 'เปิดหน้านี้ด้วย <b>Google Chrome</b>') + step(2, 'แตะเมนู <b>⋮</b> มุมขวาบน') + step(3, 'เลือก <b>“ติดตั้งแอป”</b> หรือ <b>“เพิ่มลงในหน้าจอหลัก”</b>') + step(4, 'แตะ <b>ติดตั้ง</b> — เปิดใช้งานได้จากหน้าจอหลัก')}</ol>`,
    actions: '<button class="btn primary" data-close>เข้าใจแล้ว</button>',
  });
}

// ---------------- QR Code (SVG คมชัด ขยายได้) ----------------
const QR_LIB = 'https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js';
let qrLibP = null;
export function loadQrLib() {
  if (window.qrcode) return Promise.resolve();
  qrLibP = qrLibP || new Promise((ok, bad) => document.head.append(Object.assign(document.createElement('script'), { src: QR_LIB, onload: ok, onerror: () => { qrLibP = null; bad(new Error('โหลดตัวสร้าง QR Code ไม่สำเร็จ')); } })));
  return qrLibP;
}
/** SVG ของ QR Code — ต้องเรียก loadQrLib() ก่อน */
export function qrSvg(text, dark = '#0b1530') {
  const q = window.qrcode(0, 'M'); q.addData(text); q.make();
  const n = q.getModuleCount(); const m = 2; let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + m} ${r + m}h1v1h-1z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + m * 2} ${n + m * 2}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="${dark}"/></svg>`;
}
export const qrLoginUrl = (id, sig) => `${location.origin}${location.pathname}#/q/${encodeURIComponent(id)}/${sig}`;

// ---------------- บัตรนักศึกษา (ดีไซน์ใหม่ · ขนาดบัตรมาตรฐาน 85.6 × 54 มม.) ----------------
const ORG = 'วิทยาลัยเทคนิคท่าหลวงซิเมนต์ไทยอนุสรณ์';
const initialOf = (name) => String(name || '?').replace(/^(นาย|นางสาว|นาง|น\.ส\.|ด\.ช\.|ด\.ญ\.)\s*/, '').charAt(0) || '?';
/**
 * s = { id, name, level, classYear, dept }, qr = SVG string ('' = ยังไม่มี), opt.logo
 * ใช้ทั้งบนหน้าเว็บ (class idc) และหน้าพิมพ์ (CSS ใน CARD_PRINT_CSS)
 */
export function studentCardHtml(s, qr, { logo = 'assets/img/logo-128.png', org = ORG, year = '' } = {}) {
  const lv = [s.level, s.classYear ? `ปี ${s.classYear}` : ''].filter(Boolean).join(' ');
  return `<div class="idc">
    <div class="idc-top"><img class="idc-logo" src="${esc(logo)}" alt=""><div class="idc-org"><b>${esc(org)}</b><small>STUDENT ID CARD · บัตรนักเรียน นักศึกษา</small></div></div>
    <div class="idc-body">
      <div class="idc-info">
        <div class="idc-avatar" aria-hidden="true">${esc(initialOf(s.name))}</div>
        <div class="idc-name">${esc(s.name || '-')}</div>
        <div class="idc-id"><small>รหัสนักศึกษา</small><b>${esc(s.id)}</b></div>
        <div class="idc-meta">${esc(lv || '-')}${s.dept ? ` · ${esc(s.dept)}` : ''}</div>
      </div>
      <div class="idc-qr">${qr || '<span class="idc-noqr">ยังไม่มี QR</span>'}<small>สแกนเข้าสู่ระบบทุน</small></div>
    </div>
    <div class="idc-foot"><span>TL Scholarship</span><span>${year ? `ปีการศึกษา ${esc(year)}` : 'ระบบทุนการศึกษา'}</span></div>
  </div>`;
}
export const CARD_PRINT_CSS = `
.idc{position:relative;width:85.6mm;height:54mm;border-radius:3.2mm;overflow:hidden;background:#fff;color:#0b1530;display:grid;grid-template-rows:auto 1fr auto;font-family:Anuphan,sans-serif;break-inside:avoid;box-shadow:0 0 0 .2mm #c9cfdc;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.idc-top{display:flex;align-items:center;gap:2mm;padding:2mm 3mm;background:linear-gradient(120deg,#0e2470,#1d4fd0);color:#fff;border-bottom:.8mm solid #D99B26}
.idc-logo{width:8.5mm;height:8.5mm;object-fit:contain;background:#fff;border-radius:1.6mm;padding:.4mm}
.idc-org b{display:block;font-size:6.6pt;line-height:1.2}.idc-org small{display:block;font-size:4.8pt;letter-spacing:.04em;opacity:.85}
.idc-body{display:grid;grid-template-columns:1fr 25mm;gap:2mm;padding:2mm 3mm 1mm;min-height:0}
.idc-info{display:grid;grid-template-columns:11mm 1fr;grid-template-rows:auto auto 1fr;column-gap:2mm;align-content:start;min-width:0}
.idc-avatar{grid-row:1/3;width:11mm;height:13mm;border-radius:1.6mm;background:linear-gradient(160deg,#e7ecfb,#c9d5f7);color:#1c3fae;display:grid;place-items:center;font-size:15pt;font-weight:700}
.idc-name{font-size:8pt;font-weight:700;line-height:1.2;align-self:end;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.idc-id small{display:block;font-size:4.6pt;color:#5b6478}.idc-id b{font-family:ui-monospace,Consolas,monospace;font-size:9pt;letter-spacing:.06em;color:#1c3fae}
.idc-meta{grid-column:1/3;font-size:5.6pt;color:#44506a;line-height:1.3;margin-top:1mm;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.idc-qr{display:flex;flex-direction:column;align-items:center;gap:.5mm}.idc-qr svg{width:23mm;height:23mm;display:block}.idc-qr small{font-size:4.6pt;color:#5b6478;white-space:nowrap}
.idc-noqr{width:23mm;height:23mm;display:grid;place-items:center;border:.3mm dashed #aab;font-size:6pt;color:#889}
.idc-foot{display:flex;justify-content:space-between;padding:.9mm 3mm;background:#0e2470;color:#fff;font-size:4.8pt;letter-spacing:.05em}
`;

/** เปิดหน้าพิมพ์บัตร (A4 แผ่นละ 10 ใบ ขนาดบัตรจริง) — list = [{ s, qr }] */
export function printStudentCards(list, opt = {}) {
  if (!list.length) return toast('ไม่มีบัตรที่จะพิมพ์', 'warning');
  beforePrint(() => {
    const w = window.open('', '_blank');
    if (!w) return toast('เบราว์เซอร์บล็อกหน้าต่างใหม่ — กรุณาอนุญาต pop-up', 'warning');
    const logo = new URL(opt.logo || 'assets/img/logo-128.png', location.href).href;
    const cards = list.map(({ s, qr }) => studentCardHtml(s, qr, { ...opt, logo })).join('');
    w.document.open();
    w.document.write(`<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>บัตรนักศึกษา (${list.length} ใบ)</title>
<link href="https://fonts.googleapis.com/css2?family=Anuphan:wght@400;600;700&display=swap" rel="stylesheet"><style>
@page{size:A4;margin:10mm}*{box-sizing:border-box}body{margin:0;font-family:Anuphan,sans-serif;background:#fff}
.g{display:grid;grid-template-columns:repeat(2,85.6mm);gap:6mm 8mm;justify-content:center}
${CARD_PRINT_CSS}
</style></head><body><div class="g">${cards}</div><script>Promise.all([document.fonts.ready].concat([].map.call(document.images,function(i){return i.complete?0:new Promise(function(r){i.onload=i.onerror=r})}))).then(function(){setTimeout(function(){print()},300)})<\/script></body></html>`);
    w.document.close();
  });
}
