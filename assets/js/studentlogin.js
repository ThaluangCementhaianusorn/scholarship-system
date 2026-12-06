// นักเรียน นักศึกษา เข้าสู่ระบบ: (1) สแกน QR Code บัตรนักศึกษา  (2) รหัสนักศึกษา + รหัสผ่าน (บัญชีเดียวกับระบบคนดีศรีท่าหลวง)
import { $, esc, icon, toast } from './ui.js';
import { store } from './store.js';
import { warmScanner } from './qrscan.js';

let seq = 0;
export function studentLoginHtml({ title = 'นักเรียน นักศึกษา', sub = 'เข้าสู่ระบบเพื่อดูทุนที่ได้รับ สมัครทุน และติดตามสถานะ', staffLink = true } = {}) {
  const on = !!store.relayUrl();
  const k = `sl${++seq}`;
  return `<section class="sl" data-sl>
    <div class="sl-head"><span class="sl-ic">${icon('graduation')}</span><div><b>${esc(title)}</b><small>${esc(sub)}</small></div></div>
    <button type="button" class="btn primary block xl sl-scan" data-scan ${on ? '' : 'disabled'}>${icon('qr')}<span>สแกน QR Code บัตรนักศึกษา</span></button>
    <div class="or"><span>หรือใช้รหัสนักศึกษา</span></div>
    <form class="sl-form" novalidate>
      <div class="field"><label for="${k}id">รหัสนักศึกษา (USER)</label>
        <div class="in-ic">${icon('user')}<input id="${k}id" name="sid" inputmode="numeric" autocomplete="username" autocapitalize="none" spellcheck="false" required placeholder="เช่น 67201110001"></div></div>
      <div class="field"><label for="${k}pw">รหัสผ่าน (PASS)</label>
        <div class="in-ic pw-wrap">${icon('key')}<input id="${k}pw" name="pw" type="password" autocomplete="current-password" required placeholder="รหัสผ่านระบบคนดีศรีท่าหลวง"><button type="button" class="icon-btn sm" data-eye aria-label="แสดงรหัสผ่าน">${icon('eye')}</button></div></div>
      <button class="btn block lg sl-submit" ${on ? '' : 'disabled'}>${icon('logout')}<span>เข้าสู่ระบบ</span></button>
      <p class="sl-hint">${icon('shield')} ใช้รหัสผ่านเดียวกับระบบคนดีศรีท่าหลวง · ลืมรหัสผ่านติดต่อครูที่ปรึกษา</p>
    </form>
    ${on ? '' : `<p class="hint warn">${icon('alert')} ระบบสำหรับนักศึกษายังไม่เปิดใช้งาน — ผู้ดูแลระบบต้องเชื่อมต่อ Relay ก่อน</p>`}
    ${staffLink ? `<a class="sl-staff" href="#/login/staff">${icon('shield')} บุคลากร / ผู้ดูแลระบบ เข้าสู่ระบบที่นี่ ${icon('arrowRight')}</a>` : ''}
  </section>`;
}

export function mountStudentLogin(root, go = () => { location.hash = '#/my'; }) {
  root.querySelectorAll('[data-sl]').forEach((box) => {
    const form = $('.sl-form', box);
    const pw = form.pw;
    $('[data-eye]', box).onclick = () => { pw.type = pw.type === 'password' ? 'text' : 'password'; $('[data-eye]', box).innerHTML = icon(pw.type === 'password' ? 'eye' : 'x'); pw.focus(); };
    form.onsubmit = async (e) => {
      e.preventDefault();
      if (!form.sid.value.trim()) { form.sid.focus(); return toast('กรุณากรอกรหัสนักศึกษา', 'warning'); }
      if (!pw.value) { pw.focus(); return toast('กรุณากรอกรหัสผ่าน', 'warning'); }
      const b = $('.sl-submit', box); const html = b.innerHTML;
      b.disabled = true; b.innerHTML = `${icon('refresh', 'spin')}<span>กำลังตรวจสอบ...</span>`;
      try {
        await store.loginStudentPassword(form.sid.value, pw.value);
        toast(`ยินดีต้อนรับ ${store.user.name || store.user.username}`);
        go();
      } catch (err) {
        toast(err.message, 'critical');
        if (b.isConnected) { b.disabled = false; b.innerHTML = html; pw.select(); }
      }
    };
  });
  if (store.relayUrl()) warmScanner();
}
