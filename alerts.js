// 자동 확인 알림 두 가지 (출결 태블릿·원장님 PC·원장님 폰 앱 중 켜져 있는 곳에서 1분마다 확인)
// ① 등원 확인(학부모): 자동 발송 안 함(2026-12-15) — lateList로 대시보드·폰 홈에 띄우고 원장님이 [등원 확인 보내기]
//    - 평소 등원 시각 = 최근 8주 같은 요일 등원 시각의 가운데 값(sched.usual, 원장님 기기가 맞춰 둠). 2번 이상 온 요일만
//    - 미등원 일정·결석 통보가 있는 날, 교습소 휴무, 밤 9시 이후, 학부모 자동 알림 끔(또는 지연 알림 끔)이면 안 보내요
// ② 하원 누락 알림(원장님): 밤 10시 반에 등원했는데 하원을 안 누른 학생이 있으면 한 번
// 여러 기기가 동시에 확인해도 한 번만 가도록 alerts/<id> 문서를 먼저 만든 기기만 보내요(이미 있으면 규칙상 덮어쓰기 불가)
import { doc, setDoc, getDocFromServer, getDocsFromServer, collection, query, where } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { plannedOn } from './sched.js';

export const LATE_MIN = 30, NOOUT_AT = '22:30';
const toMin = t => { const m = /^(\d{1,2}):(\d{2})/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : null; };
const toHm = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');

// 평소 등원 시각: { '1'..'6': 'HH:MM' } · attByDate: { 날짜: { sid: 기록 } }
export function usualTimes(sid, attByDate, today) {
  const from = new Date(new Date(today + 'T00:00').getTime() - 56 * 864e5); const out = {};
  const by = {}; Object.entries(attByDate || {}).forEach(([d, m]) => {
    if (d >= today || new Date(d + 'T00:00') < from) return; const r = (m || {})[sid]; const t = r && r.st !== '결석' && toMin(r.at); if (t == null || t === false) return;
    const w = new Date(d + 'T00:00').getDay(); (by[w] || (by[w] = [])).push(t);
  });
  Object.entries(by).forEach(([w, l]) => { if (l.length < 2) return; l.sort((a, b) => a - b); out[w] = toHm(l[Math.floor((l.length - 1) / 2)]); });
  return out;
}

// 지금 보낼 것 계산 · o: { day, nowHm, students, att(sid→기록), sched(sid→문서), absSids(Set), offDay(bool), cfg }
// 평소보다 늦은 학생 (대시보드·폰 홈 표시용): 오늘 수업 예정, 미등원 일정·결석 통보 없음, 평소 등원 시각 + 30분 지남, 아직 기록 없음
export function lateList(o) {
  const now = toMin(o.nowHm); const out = []; if (now == null) return out;
  const w = String(new Date(o.day + 'T00:00').getDay());
  (o.students || []).forEach(s => {
    if (s.left || (o.att || {})[s.id] || (o.absSids && o.absSids.has(s.id))) return;
    const sc = (o.sched || {})[s.id]; if (!plannedOn(sc, o.day, o.offDay)) return;
    const u = toMin(((sc || {}).usual || {})[w]); if (u == null) return;
    if (now >= u + LATE_MIN) out.push({ s, usual: toHm(u), min: now - u });
  });
  return out;
}
export const lateTxt = (s, usual) => '[등원 확인] ' + s.name + ' 학생이 평소 등원 시각(' + usual + ')보다 ' + LATE_MIN + '분 넘게 지났는데 아직 등원 전이에요. 늦는 거라면 괜찮지만, 한 번 확인 부탁드려요.';
// 2026-12-15 원장님 요청: 등원 확인은 자동으로 보내지 않음 → 대시보드에 띄우고 원장님이 눌러서 보냄 (late는 항상 빈 목록)
export function dueAlerts(o) {
  const res = { late: [], noout: [] }; if (toMin(o.nowHm) == null) return res;
  if (o.nowHm >= NOOUT_AT) res.noout = (o.students || []).filter(s => { const r = (o.att || {})[s.id]; return r && r.st !== '결석' && r.at && !r.out; });
  return res;
}

// 한 번만: alerts/<id> 를 먼저 만든 기기만 true
// 보내기 직전에 서버에서 한 번 더 확인: 오늘 출결 기록이 있거나 등원 승인 대기 중이면 보내지 않아요
// (2026-12-07 원장님 앱이 출결을 다 불러오기 전에 확인해서, 이미 와 있던 6명 학부모님께 '아직 등원 전' 알림이 잘못 간 일 → 화면 데이터만 믿지 않기)
// 확인 자체가 안 되면(인터넷 등) 보내지 않아요 — 잘못 가는 것보다 안 가는 게 나아요
async function reallyAbsent(db, day, sid) {
  try {
    const r = await getDocFromServer(doc(db, 'att', day + '_' + sid)); if (r.exists()) return false;
    try { const q = await getDocsFromServer(query(collection(db, 'reqs'), where('sid', '==', sid), where('date', '==', day))); if (q.docs.some(d => (d.data() || {}).st !== 'rej')) return false; } catch (e) { /* 승인 요청 확인 못 하면 출결만으로 판단 */ }
    return true;
  } catch (e) { return false; }
}
async function lock(db, id, by) { try { await setDoc(doc(db, 'alerts', id), { at: Date.now(), by }); return true; } catch (e) { return false; } }

let busy = false;
// send: { late(s, usual, text), noout(list, text) }
export async function runAlerts(db, o, by, send) {
  if (busy) return; busy = true;
  try {
    const d = dueAlerts(o);
    for (const { s, usual } of d.late) {
      if (!(await reallyAbsent(db, o.day, s.id))) continue;
      if (!(await lock(db, 'late_' + o.day + '_' + s.id, by))) continue;
      await send.late(s, usual, lateTxt(s, usual));
    }
    if (d.noout.length && (await lock(db, 'noout_' + o.day, by)))
      await send.noout(d.noout, '[하원 확인] 하원을 안 누른 학생이 있어요: ' + d.noout.map(s => s.name).join(', ') + ' · 하원 처리해야 학부모님께 하원·평가 결과 알림이 가요');
  } catch (e) { console.warn('alerts', e); } finally { busy = false; }
}
