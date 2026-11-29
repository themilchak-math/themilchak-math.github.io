// 출결 태블릿 전용 서비스워커: '앱 설치'(홈 화면에서 전체화면으로 열기)용. 화면은 항상 최신 파일을 먼저 받고, 인터넷이 끊기면 마지막 저장본을 보여 줘요
const C = 'kiosk-v1';
self.addEventListener('install', e => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(C).then(x => x.put(e.request, c)); } return r; }).catch(() => caches.match(e.request)));
});
