// Service worker ของห้องเรียนออนไลน์
// - เปิดจากแคชทันที (เร็ว) แล้วโหลดเวอร์ชันล่าสุดมาเก็บเบื้องหลัง ถ้ามีเวอร์ชันใหม่จะแจ้งหน้าเว็บให้ขึ้นแถบ "มีเวอร์ชันใหม่"
// - ไม่แตะคำขอไป Apps Script/เว็บภายนอก และไม่ยุ่งกับหน้า ?reset=1 และ ?diag=1 (ใช้กู้แอปเมื่อเปิดไม่ได้)
const V = 'cr-v12';
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(V).then(c => c.addAll(['./', 'icon-192.png']).catch(() => {}))); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request, url = new URL(r.url);
  if (r.method !== 'GET' || url.origin !== location.origin) return;
  if (url.searchParams.has('reset') || url.searchParams.has('diag')) return; // ผ่านตรงไปที่เครือข่ายเสมอ
  const nav = r.mode === 'navigate', key = nav ? new Request(url.origin + url.pathname) : r; // หน้าเว็บเก็บแบบไม่สนพารามิเตอร์ ไม่ให้แคชบวม
  e.respondWith((async () => {
    const c = await caches.open(V), hit = await c.match(key);
    const net = fetch(r, { cache: 'no-cache' }).then(async res => {
      if (res && res.ok) {
        if (hit && (nav || /(\/|index\.html)$/.test(url.pathname))) {
          try {
            const a = await hit.clone().text(), b = await res.clone().text();
            if (a !== b) (await self.clients.matchAll()).forEach(cl => cl.postMessage({ type: 'updated' }));
          } catch (x) {}
        }
        await c.put(key, res.clone());
      }
      return res;
    }).catch(() => null);
    e.waitUntil(net);
    return hit || (await net) || Response.error();
  })());
});
