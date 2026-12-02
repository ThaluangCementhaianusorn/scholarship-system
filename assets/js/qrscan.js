// สแกน QR Code บัตรนักศึกษา (ใช้ QR เดียวกับระบบคนดีศรีท่าหลวง: .../#/q/<รหัส>/<ลายเซ็น 12 หลัก>)
import { $, icon, modal } from './ui.js';

const JSQR = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js';
let jsqrP = null;
function loadJsQR() {
  if (window.jsQR) return Promise.resolve();
  jsqrP = jsqrP || new Promise((ok, bad) => {
    const s = Object.assign(document.createElement('script'), { src: JSQR, async: true, onload: ok, onerror: () => { jsqrP = null; bad(new Error('โหลดตัวอ่าน QR ไม่สำเร็จ')); } });
    document.head.append(s);
  });
  return jsqrP;
}
async function detector() {
  try {
    if ('BarcodeDetector' in window && (await window.BarcodeDetector.getSupportedFormats()).includes('qr_code')) return new window.BarcodeDetector({ formats: ['qr_code'] });
  } catch {}
  await loadJsQR();
  return null;
}
const canvas = () => document.createElement('canvas');
function decodeCanvas(c) {
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const r = window.jsQR?.(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: 'attemptBoth' });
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
  const c = Object.assign(canvas(), { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return decodeCanvas(c);
}

/** เปิดกล้องสแกน QR → resolve(ข้อความใน QR) หรือ null เมื่อปิดหน้าต่าง */
export function scanQr({ title = 'สแกน QR Code บัตรนักศึกษา', hint = 'หันกล้องไปที่ QR Code บนบัตรนักศึกษา / บัตรระบบคนดีศรีท่าหลวง' } = {}) {
  return new Promise((resolve) => {
    let stream = null; let timer = 0; let done = false;
    const stop = () => { done = true; clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()); };
    modal({
      title, size: 'sm',
      body: `<div class="scan-box"><video playsinline muted></video><div class="scan-frame"><i></i><i></i><i></i><i></i></div><div class="scan-line"></div></div>
        <p class="scan-msg muted" id="scanMsg">${icon('refresh', 'spin')} กำลังเปิดกล้อง...</p>
        <label class="btn ghost block">${icon('image')} เลือกรูป QR จากเครื่อง<input type="file" accept="image/*" id="scanFile" hidden></label>`,
      onMount(root, m) {
        const video = $('video', root); const msg = $('#scanMsg', root);
        const finish = (text) => { if (done) return; stop(); resolve(text); m.close(); };
        $('#scanFile', root).onchange = async (e) => {
          const f = e.target.files[0]; if (!f) return;
          msg.innerHTML = `${icon('refresh', 'spin')} กำลังอ่านรูป...`;
          try { const t = await readQrImage(f); if (t) finish(t); else msg.textContent = 'ไม่พบ QR Code ในรูปนี้ ลองรูปที่ชัดขึ้น'; } catch (err) { msg.textContent = err.message; }
        };
        if (!navigator.mediaDevices?.getUserMedia) { msg.textContent = 'อุปกรณ์นี้ไม่รองรับการใช้กล้องผ่านเว็บ — เลือกรูป QR จากเครื่องแทนได้'; return; }
        Promise.all([navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false }), detector()])
          .then(([s, det]) => {
            if (done) { s.getTracks().forEach((t) => t.stop()); return; }
            stream = s; video.srcObject = s; video.play().catch(() => {});
            msg.textContent = hint;
            const c = canvas();
            const tick = async () => {
              if (done) return;
              if (video.readyState >= 2) {
                try {
                  if (det) { const r = await det.detect(video); if (r[0]) return finish(r[0].rawValue); }
                  else {
                    const k = Math.min(1, 720 / Math.max(video.videoWidth, video.videoHeight));
                    c.width = Math.round(video.videoWidth * k); c.height = Math.round(video.videoHeight * k);
                    c.getContext('2d', { willReadFrequently: true }).drawImage(video, 0, 0, c.width, c.height);
                    const t = decodeCanvas(c); if (t) return finish(t);
                  }
                } catch {}
              }
              timer = setTimeout(tick, 200);
            };
            tick();
          })
          .catch((e) => { msg.textContent = /Permission|NotAllowed/i.test(e?.name) ? 'ไม่ได้รับอนุญาตให้ใช้กล้อง — อนุญาตในเบราว์เซอร์ หรือเลือกรูป QR จากเครื่อง' : `เปิดกล้องไม่สำเร็จ: ${e?.message || e}`; });
      },
    });
    window.addEventListener('modalclosed', function h() { window.removeEventListener('modalclosed', h); if (!done) { stop(); resolve(null); } });
  });
}
