// 출결 태블릿 전용 서비스워커: '앱 설치'(홈 화면에서 전체화면으로 열기)용.
// 항상 서버에 최신 파일이 있는지 먼저 확인(no-cache)하고, 인터넷이 끊기면 마지막 저장본을 보여 줘요
const C = 'kiosk-v3';
self.addEventListener('install', e => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(u.href, { cache: 'no-cache', credentials: 'same-origin' }).then(r => { if (r.ok && !u.searchParams.has('t')) { const c = r.clone(); caches.open(C).then(x => x.put(e.request, c)); } return r; }).catch(() => caches.match(e.request)));
});
