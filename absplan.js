// 미등원 일정: 원장님·부원장이 학생별로 기간과 사유를 등록 (여행·입원·시험 준비 등)
// 저장은 학부모 '결석 알리기'와 같은 abs/<날짜>_<학생id> 문서를 날짜마다 하나씩 (ok:true, grp로 한 묶음)
// → 그 기간엔 등원 예정 인원에서 빠지고, 오지 않으니 저녁 식사 확인 명단에도 안 들어가요
const pad = n => String(n).padStart(2, '0');
const ds = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
export const NV_MAX = 92; // 한 번에 최대 3달

export function rangeDates(from, to) {
  const out = []; if (!from) return out; to = to && to >= from ? to : from;
  const d = new Date(from + 'T00:00'); while (out.length < NV_MAX) { const s = ds(d); if (s > to) break; out.push(s); d.setDate(d.getDate() + 1); }
  return out;
}

// 아직 끝나지 않은 결석 예정을 묶음으로 (원장님 등록은 grp, 학부모 통보는 하루씩)
// 이미 시작된 일정도 처음 날부터 보여요 (예: 12/2~12/8 중 오늘이 12/5면 12/2 ~ 12/8)
export function nvGroups(abs, today) {
  const m = new Map();
  (abs || []).forEach(x => {
    const k = x.grp || x.id; const g = m.get(k) || { key: k, sid: x.sid, reason: x.reason || '', who: x.who || '', mine: !!x.grp, ok: true, ids: [], from: x.date, to: x.date };
    g.ids.push(x.id); if (x.date < g.from) g.from = x.date; if (x.date > g.to) g.to = x.date; if (!x.ok) g.ok = false; m.set(k, g);
  });
  return [...m.values()].filter(g => g.to >= today).sort((a, b) => a.from < b.from ? -1 : a.from > b.from ? 1 : 0);
}

// 등록: 이미 결석 통보가 있는 날은 그대로 두고 나머지 날만 추가
export async function addNv(fs, db, { sid, from, to, reason, who, uid, abs }) {
  const days = rangeDates(from, to); if (!days.length) throw new Error('날짜를 골라 주세요');
  const have = new Set((abs || []).filter(x => x.sid === sid).map(x => x.date));
  const grp = 'nv' + Date.now(), ts = Date.now(); const b = fs.writeBatch(db); let n = 0;
  days.filter(d => !have.has(d)).forEach(d => { b.set(fs.doc(db, 'abs', d + '_' + sid), { sid, date: d, reason, uid, who, ts, ok: true, grp }); n++; });
  if (n) await b.commit();
  return { n, skip: days.length - n };
}
// 삭제: 그 묶음의 오늘 이후 날짜만 (지난 날은 기록으로 남김)
export async function delNv(fs, db, g, today) {
  const b = fs.writeBatch(db); let n = 0;
  g.ids.forEach(id => { if (id.slice(0, 10) >= today) { b.delete(fs.doc(db, 'abs', id)); n++; } });
  if (n) await b.commit(); return n;
}
// 수정: 기간·사유 바꾸기. 지난 날은 날짜를 그대로 두고(사유만 같이 고침), 오늘 이후만 다시 맞춰요
//  - 새 기간에서 빠진 날(오늘 이후) 지우기 · 새로 들어온 날 추가(다른 결석 통보가 있는 날은 그대로) · 남는 날은 사유만 바꾸기
export async function editNv(fs, db, g, { from, to, reason, who, uid, abs }, today) {
  const keep = rangeDates(from, to); if (!keep.length) throw new Error('날짜를 골라 주세요');
  const want = new Set(keep.filter(d => d >= today));
  const mineIds = new Set(g.ids); const other = new Set((abs || []).filter(x => x.sid === g.sid && !mineIds.has(x.id)).map(x => x.date));
  const grp = g.mine ? g.key : 'nv' + Date.now(); const b = fs.writeBatch(db); let add = 0, del = 0, up = 0; const have = new Set();
  g.ids.forEach(id => { const d = id.slice(0, 10); if (d < today) { if (reason !== g.reason) { b.update(fs.doc(db, 'abs', id), { reason }); up++; } return; } have.add(d);
    if (!want.has(d)) { b.delete(fs.doc(db, 'abs', id)); del++; } else { b.update(fs.doc(db, 'abs', id), { reason }); up++; } });
  [...want].filter(d => !have.has(d) && !other.has(d)).forEach(d => { b.set(fs.doc(db, 'abs', d + '_' + g.sid), { sid: g.sid, date: d, reason, uid, who, ts: Date.now(), ok: true, grp }); add++; });
  if (add + del + up) await b.commit();
  return { add, del, up };
}
