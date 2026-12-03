// 저녁 식사 시간 알림 — 등원 예정 학생이 있는 월~금 저녁 6시 30분에 원장님·부원장 기기(push/teacher)로 알림
// 알림 서버의 기존 '예약 알림'(/remind)을 써요: 원장님 화면이 앞으로 2주 날짜마다 6시 30분 예약을 넣고, 예정이 없어진 날은 예약을 지워요
import { PUSH_URL } from './push.js';
import { doc, getDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
const pad = n => String(n).padStart(2, '0');
const ds = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
export const DINNER_AT = '18:30';
// 앞으로 n일 중 월~금 날짜 목록
export function nextWeekdays(today, n = 14) {
  const out = [], d = new Date(today + 'T00:00');
  for (let i = 0; i < n; i++) { const w = d.getDay(); if (w >= 1 && w <= 5) out.push(ds(d)); d.setDate(d.getDate() + 1); }
  return out;
}
const atOf = d => Date.parse(d + 'T' + DINNER_AT + ':00+09:00'); // 한국 시간 6시 30분
let lastSig = '', busy = false;
// map: { 'YYYY-MM-DD': 예정 인원 } (0명인 날은 빼고) · days: 확인한 날짜 전체(예정 없으면 예약 지움)
export async function syncDinner(db, auth, map, days) {
  if (busy || !auth.currentUser || !PUSH_URL) return;
  const now = Date.now(); const fut = (days || Object.keys(map)).filter(d => atOf(d) > now + 60e3);
  // 6시간마다 한 번은 다시 맞춰요: 그 사이 알림을 새로 켠 원장님·부원장 기기도 예약에 들어가게
  const sig = Math.floor(now / 216e5) + JSON.stringify(fut.map(d => [d, map[d] || 0])); if (sig === lastSig) return;
  busy = true;
  try {
    const sd = await getDoc(doc(db, 'push', 'teacher')); const subs = sd.exists() ? (sd.data().subs || []).filter(x => x && x.endpoint).slice(0, 20) : [];
    if (!subs.length) return;
    const tok = await auth.currentUser.getIdToken(); const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok };
    for (const d of fut) {
      const n = map[d] || 0, id = 'dinner' + d.replace(/-/g, '');
      const r = n ? await fetch(PUSH_URL + '/remind', { method: 'POST', headers: H, body: JSON.stringify({ id, uid: auth.currentUser.uid, at: atOf(d), subs, title: '🍽 저녁 식사 시간이에요', body: '오늘 등원 예정 학생 ' + n + '명 · 저녁 식사를 챙겨 주세요', url: './', tag: 'dinner' }) })
        : await fetch(PUSH_URL + '/remind-del', { method: 'POST', headers: H, body: JSON.stringify({ id }) });
      if (!r.ok) throw new Error('remind ' + r.status);
    }
    lastSig = sig;
  } catch (e) { console.warn('dinner', e); } finally { busy = false; }
}
