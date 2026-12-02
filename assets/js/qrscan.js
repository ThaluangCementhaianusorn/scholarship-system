// สแกน QR Code บัตรนักศึกษา (ใช้ QR เดียวกับระบบคนดีศรีท่าหลวง: .../#/q/<รหัส>/<ลายเซ็น 12 หลัก>)
import { modal, toast } from './ui.js';
import { store } from './store.js';

const JSQR = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js';
let jsqrP = null;
let detP = null;
function loadJsQR() {
  if (window.jsQR) return Promise.resolve();
  jsqrP = jsqrP || new Promise((ok, bad) => {
    const s = Object.assign(document.createElement('script'), { src: JSQR, async: true, onload: ok, onerror: () => { jsqrP = null; bad(new Error('โหลดตัวอ่าน QR ไม่สำเร็จ')); } });
    document.head.append(s);
  });
  return jsqrP;
}
// ตัวอ่าน QR ในตัวเบราว์เซอร์ (Android/Chrome เร็วมาก) — ถ้าไม่มีใช้ jsQR
function detector() {
  detP = detP || (async () => {
    try {
      if ('BarcodeDetector' in window && (await window.BarcodeDetector.getSupportedFormats()).includes('qr_code')) return new window.BarcodeDetector({ formats: ['qr_code'] });
    } catch {}
    await loadJsQR();
    return null;
  })().catch((e) => { detP = null; throw e; });
  return detP;
}
/** โหลดตัวอ่าน QR ล่วงหน้า (เรียกตอนเปิดหน้า) เพื่อให้กดสแกนแล้วเริ่มอ่านได้ทันที */
export function warmScanner() { detector().catch(() => {}); }

function jsqrRead(ctx, w, h, invert) {
  const r = window.jsQR?.(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: invert ? 'attemptBoth' : 'dontInvert' });
  return r?.data || '';
}

export function parseStudentQr(text) {
  const m = String(text || '').match(/#\/q\/([^/\s?#]+)\/([0-9a-fA-F]{12})/);
  return m ? { id: decodeURIComponent(m[1]), sig: m[2].toLowerCase() } : null;
}

// อ่าน QR จากไฟล์รูป (เช่น ภาพหน้าจอบัตร QR)
export async function readQrImage(file) {
  const det = await detector();
  const bmp = await createImageBitmap(file);
  if (det) { const r = await det.detect(bmp).catch(() => []); if (r[0]) return r[0].rawValue; await loadJsQR(); }
  const k = Math.min(1, 1400 / Math.max(bmp.width, bmp.height));
  const c = Object.assign(document.createElement('canvas'), { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  return jsqrRead(ctx, c.width, c.height, true);
}

// หน้าต่างสแกนที่เปิดอยู่ (มีได้ครั้งละหนึ่งหน้าต่าง)
let active = null;
/** ปิดหน้าต่างกล้องสแกนทันที + ปิดกล้อง (เรียกได้ทุกที่ เช่น เข้าสู่ระบบสำเร็จ / เปลี่ยนหน้า) */
export function closeScanner() {
  const a = active; active = null;
  a?.cancel();
  document.querySelectorAll('.modal-wrap.scan-modal').forEach((w) => w.remove());
}

/** เปิดกล้องสแกน QR → resolve(ข้อความใน QR) ทันทีที่อ่านได้ (ปิดหน้าต่างทันที) หรือ null เมื่อปิดหน้าต่าง */
export function scanQr({ title = 'สแกน QR Code เข้าสู่ระบบ', hint = 'หันกล้องไปที่ QR Code ให้อยู่ในกรอบ' } = {}) {
  closeScanner(); // ไม่ให้มีหน้าต่างสแกนซ้อนกัน
  return new Promise((resolve) => {
    let stream = null; let timer = 0; let done = false; let api = null;
    const stop = () => { done = true; clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()); };
    const shut = () => { if (api) { api.el.remove(); api.close(); } }; // ปิดหน้าต่างสแกนทันที (ไม่มีแอนิเมชัน)
    const me = {
      cancel() { if (done) { shut(); return; } stop(); shut(); resolve(null); },
    };
    const finish = (text) => {
      if (done) return;
      stop();
      if (active === me) active = null;
      shut();
      try { navigator.vibrate?.(60); } catch {}
      resolve(text);
    };
    api = modal({
      title, size: 'sm',
      body: `<div class="scan-box"><video playsinline muted autoplay></video><div class="scan-frame"></div></div>`+
        `<p class="scan-msg muted" id="scanMsg">กำลังเปิดกล้อง... หันกล้องไปที่ QR Code</p>`,
      onMount(root) {
        root.classList.add('no-anim', 'scan-modal');
        const video = root.querySelector('video'); const msg = root.querySelector('#scanMsg');
        if (!navigator.mediaDevices?.getUserMedia) { msg.textContent = 'อุปกรณ์นี้ไม่รองรับการใช้กล้องผ่านเว็บ — ใช้แอปกล้องสแกน QR แทนได้'; return; }
        const cam = navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } });
        Promise.all([cam, detector()])
          .then(([s, det]) => {
            if (done) { s.getTracks().forEach((t) => t.stop()); return; }
            stream = s; video.srcObject = s; video.play().catch(() => {});
            // โฟกัสอัตโนมัติต่อเนื่อง (ถ้ากล้องรองรับ) ช่วยให้อ่านบัตรระยะใกล้ได้เร็วขึ้น
            try { const tr = s.getVideoTracks()[0]; const cap = tr.getCapabilities?.() || {}; if ((cap.focusMode || []).includes('continuous')) tr.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {}); } catch {}
            msg.textContent = hint;
            const c = document.createElement('canvas'); const ctx = c.getContext('2d', { willReadFrequently: true });
            let n = 0;
            const next = () => { if (done) return; if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(() => tick()); else timer = setTimeout(tick, 60); };
            const tick = async () => {
              if (done) return;
              if (video.readyState >= 2 && video.videoWidth) {
                try {
                  if (det) { const r = await det.detect(video); if (r[0]?.rawValue) return finish(r[0].rawValue); }
                  else {
                    // อ่านเฉพาะกลางภาพ (บริเวณกรอบ) ขนาดเล็ก → เร็วขึ้นมาก; ทุก 4 เฟรมลองทั้งภาพ + กลับสี
                    const vw = video.videoWidth; const vh = video.videoHeight; const full = ++n % 4 === 0;
                    const side = full ? Math.max(vw, vh) : Math.min(vw, vh) * 0.75;
                    const sx = full ? 0 : (vw - side) / 2; const sy = full ? 0 : (vh - side) / 2;
                    const sw = full ? vw : side; const sh = full ? vh : side;
                    const k = Math.min(1, (full ? 640 : 420) / Math.max(sw, sh));
                    c.width = Math.round(sw * k); c.height = Math.round(sh * k);
                    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, c.width, c.height);
                    const t = jsqrRead(ctx, c.width, c.height, full); if (t) return finish(t);
                  }
                } catch {}
              }
              next();
            };
            next();
          })
          .catch((e) => { msg.textContent = /Permission|NotAllowed/i.test(e?.name) ? 'ไม่ได้รับอนุญาตให้ใช้กล้อง กรุณาอนุญาตในเบราว์เซอร์' : `เปิดกล้องไม่สำเร็จ: ${e?.message || e}`; });
      },
    });
    active = me;
    // ปิดด้วยปุ่ม X / คลิกพื้นหลัง / Esc → ปิดกล้อง (ไม่สนใจเหตุการณ์ปิดของหน้าต่างอื่น)
    window.addEventListener('modalclosed', function h() {
      if (api?.el.isConnected) return;
      window.removeEventListener('modalclosed', h);
      if (active === me) active = null;
      if (!done) { stop(); resolve(null); }
    });
  });
}

/** ปุ่ม "สแกน QR บัตรนักศึกษา" ทุกจุดในระบบ → สแกน → หน้าเข้าสู่ระบบเต็มจอ → หน้าข้อมูลนักศึกษา */
export async function startStudentScan() {
  store.relayStatus().catch(() => {}); // ปลุกเซิร์ฟเวอร์ Relay ระหว่างเล็งกล้อง → ตรวจ QR ได้เร็วขึ้น
  const text = await scanQr();
  closeScanner();
  if (!text) return;
  const q = parseStudentQr(text);
  if (!q) return toast('QR Code นี้ไม่ใช่บัตรนักศึกษา / บัตรระบบคนดีศรีท่าหลวง', 'warning');
  location.hash = `#/q/${encodeURIComponent(q.id)}/${q.sig}`;
}
