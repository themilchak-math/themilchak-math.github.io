// 저녁 식사 시간 알림 — 등원 예정 학생이 있는 월~금 저녁 6시 30분에 원장님 기기(osubs)로 알림
// 서버(워커)는 시간표를 모르니, 원장·부원장 화면이 앞으로 2주의 '날짜 → 예정 인원'을 보내 둬요
import { PUSH_URL } from './push.js';
import { freshToken } from './board.js';
const pad = n => String(n).padStart(2, '0');
const ds = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
// 앞으로 n일 중 월~금 날짜 목록
export function nextWeekdays(today, n = 14) {
  const out = [], d = new Date(today + 'T00:00');
  for (let i = 0; i < n; i++) { const w = d.getDay(); if (w >= 1 && w <= 5) out.push(ds(d)); d.setDate(d.getDate() + 1); }
  return out;
}
let lastSig = '', lastAt = 0;
// map: { 'YYYY-MM-DD': 예정 인원 } (0명인 날은 빼고)
export async function syncDinner(auth, map) {
  const sig = JSON.stringify(map); const now = Date.now();
  if (sig === lastSig || now - lastAt < 15000) return; lastSig = sig; lastAt = now;
  try {
    const tok = await freshToken(auth);
    const r = await fetch(PUSH_URL + '/dinner-sync', { method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify({ days: map }) });
    if (!r.ok) lastSig = '';
  } catch (e) { lastSig = ''; }
}
