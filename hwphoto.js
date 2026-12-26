// 숙제 사진 제출 — 폰 앱·관리자 공용
// 학생이 '완료했어요'를 누르면 푼 페이지 사진을 올려 제출 → 원장님이 보고 [확인] 또는 [다시 제출]
// 사진은 Cloudflare R2 h/<숙제id>/ 에 두었다가, 원장님이 확인하거나 다시 제출을 요청하면 서버에서 지워요 (용량 절약)
import { PUSH_URL } from './push.js';
import { freshToken, fileUrl, shrinkImage } from './board.js';

export const HW_MAX = 20;

export async function uploadHwPhoto(auth, hid, file) {
  const tok = await freshToken(auth);
  // 스캔 화면을 거친 사진은 이미 알맞게 줄여 둬서 그대로 올려요 (다시 압축하면 글씨가 뭉개져요)
  let s; if (file.name === 'scan.jpg' && file.size < 7.5 * 1024 * 1024) { const b = await createImageBitmap(file).catch(() => null); s = { blob: file, w: b ? b.width : 0, h: b ? b.height : 0 }; }
  else s = await shrinkImage(file, 3200, 0.9);
  if (!s) throw new Error('사진 파일만 올릴 수 있어요');
  const ac = new AbortController(); const tm = setTimeout(() => ac.abort(), 45000); let r;
  try { r = await fetch(PUSH_URL + '/hw-photo?hw=' + encodeURIComponent(hid), { method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'image/jpeg' }, body: s.blob, signal: ac.signal }); }
  catch (e) { throw new Error('사진을 올리지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요'); } finally { clearTimeout(tm); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.k) throw new Error(j.error || '사진을 올리지 못했어요');
  return { k: j.k, w: s.w, h: s.h, size: j.size || s.blob.size };
}
export async function clearHwPhotos(auth, hid) {
  const tok = await freshToken(auth);
  await fetch(PUSH_URL + '/hw-clear', { method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify({ hw: hid }) }).catch(() => { });
}
// 제출 사진 작게 보기 (누르면 크게 넘겨 보기 — board.js lightbox가 data-lb를 받아요)
export function hwPhotosHtml(h, esc) {
  const ps = h.photos || []; if (!ps.length) return '';
  const g = esc(ps.map(p => p.k).join(','));
  return '<div class="bimgs" style="margin-top:6px">' + ps.map(p => '<span class="bth" data-lb="' + esc(p.k) + '" data-g="' + g + '"><img loading="lazy" src="' + esc(fileUrl(p.k)) + '" alt=""></span>').join('') + '</div>';
}

/* ---------- 숙제 기한 알림 (워커 예약) ---------- */
// 원장·부원장 기기가 '아직 안 낸 숙제' 목록을 알림 서버에 맞춰 둬요 → 기한 전날 저녁 학생 알림, 기한 지나면 학부모 알림
let lastSig = '';
export async function syncHwReminders(auth, hw, students, late) {
  const act = new Map((students || []).filter(s => !s.left).map(s => [s.id, s.name]));
  const items = (hw || []).filter(h => h.st === 'todo' && act.has(h.sid) && h.due).map(h => ({ id: h.id, sid: h.sid, title: h.title, name: act.get(h.sid), due: h.due }));
  const sig = JSON.stringify([items, late !== false]); if (sig === lastSig) return; lastSig = sig;
  const tok = await freshToken(auth);
  await fetch(PUSH_URL + '/hwr-sync', { method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify({ items, late: late !== false }) }).catch(() => { lastSig = ''; });
}
export async function removeHwReminder(auth, id) {
  const tok = await freshToken(auth);
  await fetch(PUSH_URL + '/hwr-del', { method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) }).catch(() => { });
}

/* ---------- 주인 없는 숙제 사진 정리 (하루 한 번, 원장·부원장 기기) ---------- */
// 숙제가 지워졌거나 이미 확인됐는데 남은 사진, 제출하다 멈춰 6시간 넘게 남은 사진을 지워요
export async function cleanHwOrphans(auth, hw) {
  const key = 'tmm-hworph-' + new Date().toISOString().slice(0, 10);
  try { if (localStorage.getItem(key)) return 0; localStorage.setItem(key, '1'); } catch (e) { }
  const tok = await freshToken(auth);
  const r = await fetch(PUSH_URL + '/hw-orphans', { headers: { Authorization: 'Bearer ' + tok } }).catch(() => null); if (!r || !r.ok) return 0;
  const { list } = await r.json(); const byId = new Map((hw || []).map(h => [h.id, h])); let n = 0;
  for (const o of list || []) {
    const h = byId.get(o.hw); const stale = Date.now() - (o.last || 0) > 6 * 36e5;
    if (!h || h.st === 'checked' || (h.st === 'todo' && stale)) { await clearHwPhotos(auth, o.hw); n += o.n; }
  }
  return n;
}

/* ---------- 검사 결과 ---------- */
export const HW_GRADES = [['good', '잘함', '👍'], ['ok', '보통', '🙂'], ['weak', '아쉬움', '💪']];
const gOf = g => HW_GRADES.find(x => x[0] === g);
export const resText = r => { if (!r) return ''; const g = gOf(r.g); return [g ? g[2] + ' ' + g[1] : '', r.w != null && r.w !== '' ? '틀린 문제 ' + r.w + '개' : '', r.c || ''].filter(Boolean).join(' · '); };
export function resHtml(h, esc) {
  const r = h.res; if (!r || h.st !== 'checked') return '';
  const g = gOf(r.g); const col = r.g === 'good' ? 'var(--ok,#1a7f4b)' : r.g === 'weak' ? 'var(--warn,#b26a00)' : 'var(--pri,#3348e8)';
  return '<div class="sub" style="margin-top:4px"><b style="color:' + col + '">' + (g ? g[2] + ' ' + g[1] : '검사 완료') + '</b>' + (r.w != null && r.w !== '' ? ' · 틀린 문제 ' + esc(String(r.w)) + '개' : '') + (r.c ? ' · ' + esc(r.c) : '') + '</div>';
}

/* ---------- 숙제 성실도 통계 (마감일 기준 그 달) ---------- */
const subDay = t => new Date(t + 9 * 3600e3).toISOString().slice(0, 10);
export function hwStats(hw, students, ym) {
  return (students || []).filter(s => !s.left).map(s => {
    const l = (hw || []).filter(h => h.sid === s.id && (h.due || '').slice(0, 7) === ym);
    const sub = l.filter(h => h.st === 'done' || h.st === 'checked');
    const timed = sub.filter(h => h.subAt); const onTime = timed.filter(h => subDay(h.subAt) <= h.due).length;
    const late = l.filter(h => h.st === 'todo' && h.due < subDay(Date.now())).length;
    const g = { good: 0, ok: 0, weak: 0 }; l.forEach(h => { if (h.res && g[h.res.g] != null) g[h.res.g]++; });
    return { s, n: l.length, sub: sub.length, rate: l.length ? Math.round(sub.length / l.length * 100) : null, onTime, timed: timed.length, late, redo: l.reduce((a, h) => a + (h.redoN || 0), 0), g };
  }).sort((a, b) => (b.n > 0) - (a.n > 0) || (a.rate == null ? 1 : 0) - (b.rate == null ? 1 : 0) || (b.rate || 0) - (a.rate || 0));
}
export function hwStatsHtml(rows, esc, compact) {
  if (!rows.some(r => r.n)) return '<p class="sub" style="margin:0">이 달에 마감인 숙제가 없어요</p>';
  const bar = v => v == null ? '-' : '<span style="display:inline-flex;align-items:center;gap:6px"><span style="display:inline-block;width:' + (compact ? 40 : 60) + 'px;height:6px;border-radius:9px;background:#e6e9f5;overflow:hidden"><i style="display:block;height:100%;width:' + v + '%;background:' + (v >= 80 ? '#1fbf75' : v >= 50 ? '#f5a524' : '#e5484d') + '"></i></span>' + v + '%</span>';
  const gr = r => (r.g.good ? '👍' + r.g.good + ' ' : '') + (r.g.ok ? '🙂' + r.g.ok + ' ' : '') + (r.g.weak ? '💪' + r.g.weak : '') || '-';
  if (compact) return rows.filter(r => r.n).map(r => '<div class="row"><div class="grow"><div class="nm">' + esc(r.s.name) + ' <small class="sub">' + r.sub + '/' + r.n + '개 제출</small></div><div class="sub">기한 내 ' + (r.timed ? r.onTime + '/' + r.timed : '-') + ' · 다시 제출 ' + r.redo + '회' + (r.late ? ' · <b style="color:var(--bad)">밀린 숙제 ' + r.late + '개</b>' : '') + ' · ' + gr(r) + '</div></div>' + bar(r.rate) + '</div>').join('');
  return '<table><thead><tr><th>학생</th><th>받은 숙제</th><th>제출률</th><th>기한 내 제출</th><th>밀린 숙제</th><th>다시 제출</th><th>검사 결과</th></tr></thead><tbody>' + rows.map(r => '<tr><td><b>' + esc(r.s.name) + '</b></td><td>' + r.n + '개</td><td>' + bar(r.rate) + ' <small class="sub">' + r.sub + '/' + r.n + '</small></td><td>' + (r.timed ? r.onTime + '/' + r.timed : '-') + '</td><td>' + (r.late ? '<b style="color:var(--bad)">' + r.late + '개</b>' : '0') + '</td><td>' + r.redo + '회</td><td>' + gr(r) + '</td></tr>').join('') + '</tbody></table>';
}
