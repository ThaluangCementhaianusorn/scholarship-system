// ตั้งค่าการเชื่อมต่อฐานข้อมูลบน GitHub
// siteRepo = repo สาธารณะที่โฮสต์เว็บ (GitHub Pages) + ไฟล์ข้อมูลสาธารณะ data/public.json
// dbRepo   = repo ส่วนตัว (Private) เก็บฐานข้อมูลเต็ม db.json และไฟล์เอกสารแนบ uploads/
export const CONFIG = {
  owner: 'ThaluangCementhaianusorn',
  siteRepo: 'scholarship-system',
  dbRepo: 'scholarship-db',
  branch: 'main',
  publicPath: 'data/public.json',
  dbPath: 'db.json',
  uploadDir: 'uploads',
  pollMs: 30000,
  maxFileMB: 5,
  maxFiles: 8,
  // ระบบคนดีศรีท่าหลวง (TLDee) — ใช้ QR Code บัตรนักศึกษาและบัญชีนักศึกษาร่วมกัน
  tldeeApi: 'https://script.google.com/macros/s/AKfycbwlZQT6keBpy4W81tMNKm8vTV8ljKiO6bFw4E8ufqVxbcRsx4rCEEbIwJaOOe-lP4sD/exec',
  tldeeSite: 'https://thaluangcementhaianusorn.github.io/TLDee/',
  tldeeSession: 'tldee_session', // localStorage key ของ TLDee (โดเมนเดียวกัน)
  relayDefault: 'https://script.google.com/macros/s/AKfycbz1py4syjdWvtE-O6eM5mbHh0iHVs6xuCTQ1LVCa1PGrvgU5IkUf3XiGq76Tclc3Ok/exec',
};
