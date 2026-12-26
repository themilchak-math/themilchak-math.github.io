// 학부모 납부 안내 (원비·식대·교재비) — 원장님 관리자가 정산에서 계산해 bills/<학생id>_<YYYY-MM>에 올리고, 학부모 앱이 보여 줘요
// 원비는 그 달 선불, 식대·교재비는 지난달 것을 같이 받아요 (정산과 같은 계산)
// 안내 기간: 매월 말일 ~ 4일은 기본 색, 5일부터 아직 안 냈으면 빨간색
const pad = n => String(n).padStart(2, '0');
export const ymNext = ym => { const [y, m] = ym.split('-').map(Number); return m === 12 ? (y + 1) + '-01' : y + '-' + pad(m + 1); };
export const ymPrev = ym => { const [y, m] = ym.split('-').map(Number); return m === 1 ? (y - 1) + '-12' : y + '-' + pad(m - 1); };
const lastDay = ym => new Date(+ym.slice(0, 4), +ym.slice(5, 7), 0).getDate();
// 오늘(달력 날짜) 기준으로 안내할 달: 말일이면 다음 달, 아니면 이번 달
export function billYm(d = new Date()) { const ym = d.getFullYear() + '-' + pad(d.getMonth() + 1); return d.getDate() === lastDay(ym) ? ymNext(ym) : ym; }
export function billPhase(d = new Date()) { const ym = d.getFullYear() + '-' + pad(d.getMonth() + 1); const day = d.getDate(); return day === lastDay(ym) || day <= 4 ? 'notice' : 'late'; }
const mo = ym => +ym.slice(5, 7) + '월';
const won = n => (+n || 0).toLocaleString('ko-KR') + '원';
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// 학부모 앱 카드: 다 냈으면 안내 기간(말일~4일)에만 '납부 완료', 그 뒤엔 숨김
// start: 아직 첫 등원 전인 새 학생의 첫 등원일(sched.start). 첫 달 원비는 첫 등원 전날까지라, 그 달 안내는 4일이 지나도 '기한 지남'이 아니에요
export function billCardHtml(b, name, d = new Date(), start = '') {
  if (!b || !b.items || !b.items.length) return '';
  const first = /^\d{4}-\d\d-\d\d$/.test(start || '') && start.slice(0, 7) === b.ym && start > d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const dd = first ? new Date(+start.slice(0, 4), +start.slice(5, 7) - 1, +start.slice(8) - 1) : null, due = dd ? (dd.getMonth() + 1) + '월 ' + dd.getDate() + '일' : '';
  const unpaid = b.items.filter(x => !x.paid), phase = first ? 'notice' : billPhase(d), late = phase === 'late' && unpaid.length;
  if (!unpaid.length && phase !== 'notice') return '';
  const left = unpaid.reduce((a, x) => a + (+x.amt || 0), 0);
  const col = late ? '#e5484d' : !unpaid.length ? '#1fbf75' : 'var(--pri,#3348e8)';
  return '<div class="card" style="border:1.5px solid ' + col + (late ? ';background:light-dark(#fff1f1,#3a181c)' : '') + '"><h3 style="display:flex;align-items:center;gap:6px">💳 ' + mo(b.ym) + ' 납부 안내' + (name ? ' <small class="sub" style="font-weight:400">' + esc(name) + '</small>' : '') +
    '<span style="margin-left:auto;font-size:13px;font-weight:700;color:' + col + '">' + (!unpaid.length ? '납부 완료 ✓' : late ? '납부 기한 지남' : first ? due + '까지' : '4일까지') + '</span></h3>' +
    b.items.map(x => '<div style="display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--line,#eef0f6)"><span style="flex:1">' + esc(x.l) + (x.sub ? ' <small class="sub">' + esc(x.sub) + '</small>' : '') + '</span><b>' + won(x.amt) + '</b>' + (x.paid ? '<span style="font-size:12px;color:#1fbf75;font-weight:700;min-width:44px;text-align:right">납부 ✓</span>' : '<span style="font-size:12px;color:' + (late ? '#e5484d' : 'var(--sub,#8a8fa3)') + ';font-weight:700;min-width:44px;text-align:right">미납</span>') + '</div>').join('') +
    (unpaid.length ? '<div style="display:flex;align-items:baseline;margin-top:8px"><span>' + (unpaid.length < b.items.length ? '남은 금액' : '합계') + '</span><b style="margin-left:auto;font-size:20px;color:' + col + '">' + won(left) + '</b></div>' +
      '<p class="sub" style="margin:8px 0 0;' + (late ? 'color:#e5484d' : '') + '">' + (late ? '매월 4일까지 납부예요. 결제선생 청구서로 납부해 주세요. 이미 내셨다면 확인 후 바로 반영할게요.' : first ? '결제선생 청구서로 첫 등원 전날(' + due + ')까지 납부해 주세요.' : '결제선생 청구서로 4일까지 납부해 주세요.') + '</p>' : '<p class="sub" style="margin:8px 0 0">감사합니다.</p>') + '</div>';
}

// 새 달로 넘길 때 납부 표시(원비·식대·교재비, 예전 paid)와 지난달에 발생한 교재비 금액은 지워요: 새 달은 미납·교재비 0원으로 시작
export const unpaidRow = r => { const o = { ...r }; delete o.paid; delete o.paidFee; delete o.paidMeal; delete o.paidBook; delete o.bookAmt; return o; };

/* ---------- 납부 안내 계산 (PC 관리자·원장님 폰 앱 공용 — 정산과 같은 계산) ---------- */
// fin: { 'YYYY-MM': 정산 문서 }, settings: fin/settings, students: 학생 목록
// 그 달 정산이 아직 없으면 '새 달 만들기'처럼 가장 최근 달 원비를 복사해서 계산만 해요
export function computeBills({ fin, settings, students, ym }) {
  const set = Object.assign({ meal: 8000 }, settings || {});
  const months = Object.keys(fin || {}).sort().reverse(); if (!months.length) return [];
  const byId = new Map((students || []).map(s => [s.id, s]));
  const live = r => { const s = r.sid ? byId.get(r.sid) : (students || []).find(x => x.name === r.name); return !s || !s.left; };
  // 아직 안 만든 달은 지난달 줄을 복사해 계산만 하는데, 납부 표시는 새 달로 넘기지 않아요 (미납으로 시작)
  const m = fin[ym] || { ym, rows: JSON.parse(JSON.stringify((fin[months[0]] || {}).rows || [])).filter(live).map(unpaidRow) };
  const pm = fin[ymPrev(ym)] || {}; const meals = pm.meals || {};
  const books = {}; (pm.rows || []).forEach(r => { const v = +r.bookAmt || 0; if (v && r.name) { const k = r.sid || 'n:' + r.name; books[k] = (books[k] || 0) + v; } });
  const paidK = (r, k) => r[k] || r.paid || '';
  const out = [];
  for (const r of m.rows || []) {
    if (!r.sid || !r.name) continue; const st = byId.get(r.sid); if (!st || st.left) continue;
    const fee = (r.price === '' || r.price == null) && (r.disc === '' || r.disc == null) ? 0 : (+r.price || 0) - (+r.disc || 0);
    const mealN = (meals[r.name] || []).length, mealAmt = mealN * set.meal, bookPrev = books[r.sid] || books['n:' + r.name] || 0;
    const items = [];
    if (fee > 0) items.push({ k: 'fee', l: '원비', sub: +ym.slice(5) + '월', amt: fee, paid: paidK(r, 'paidFee') || '' });
    if (mealAmt > 0) items.push({ k: 'meal', l: '식대', sub: +ymPrev(ym).slice(5) + '월 · ' + mealN + '회', amt: mealAmt, paid: paidK(r, 'paidMeal') || '' });
    if (bookPrev > 0) items.push({ k: 'book', l: '교재비', sub: +ymPrev(ym).slice(5) + '월', amt: bookPrev, paid: paidK(r, 'paidBook') || '' });
    out.push({ id: r.sid + '_' + ym, data: { sid: r.sid, ym, items, total: items.reduce((a, x) => a + x.amt, 0) } });
  }
  return out;
}
// 필드 순서와 상관없이 비교 (Firestore는 읽어 올 때 필드 순서가 바뀌어요)
const canon = v => Array.isArray(v) ? '[' + v.map(canon).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v);
// 바뀐 것만 저장 (old: { id: 기존 문서 })
export async function writeBills(fs, db, list, old) {
  let n = 0;
  for (const { id, data } of list) {
    const o = (old || {})[id]; if (o && canon({ sid: o.sid, ym: o.ym, items: o.items, total: o.total }) === canon(data)) continue;
    if (!data.items.length && !o) continue;
    await fs.setDoc(fs.doc(db, 'bills', id), Object.assign({}, data, { ts: Date.now() })); n++;
  }
  return n;
}
