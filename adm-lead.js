// 더밀착수학 관리자 — 정산·진단·상담 (admin.js에서 나눔, 공통 상태·도우미는 admin.js에서 가져옴)
import { CLASSES } from './forms.js';
import { adoptForms, enrollLead as enrollFromLead } from './enroll.js';
import { billYm, computeBills, unpaidRow, writeBills } from './bills.js';
import { doc, setDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { leadHasResult, leadPhone, leadStLabel, leadTodo } from './leads.js';
import { D, TODAY, V, WD, active, chip, db, digits, ds, esc, fail, famSids, fmtD, fmtP, isIOSdev, isOwnerMe, msg, off, pad, sr, stu, tip } from './admin.js';
import { addYear, docLinks } from './adm-students.js';

/* ---------- 정산 (원장님만) : 월별 원비 · 식대 ---------- */
const DAYS6 = ['월', '화', '수', '목', '금', '토'];
const FIN_MAX = 20; // 기존 엑셀과 같은 한 달 최대 학생 줄 수
const won = n => (n === '' || n == null) ? '' : Number(n).toLocaleString('ko-KR');
const finSet = () => Object.assign({ meal: 8000, cap1: 6, cap2: 9, sibPct: 10, longAmt: 40000 }, D.finSet || {});
// 할인: 형제(정가의 %) + 장기수강(정액). 체크하면 할인 칸이 자동으로 채워져요 (직접 고쳐 써도 돼요)
const isLong = r => r.lng != null ? !!r.lng : finSet().longAmt > 0 && +r.disc === finSet().longAmt; // 장기 할인을 0원으로 두면 체크 안 한 옛 줄이 모두 '장기'로 보이지 않게
const autoDisc = r => { const set = finSet(); const v = (r.sib ? Math.round((+r.price || 0) * set.sibPct / 100) : 0) + (isLong(r) ? set.longAmt : 0); r.disc = v ? v : ''; };
const ymOf = d => d.slice(0, 7);
const ymLabel = ym => ym.replace('-', '.');
const daysIn = ym => new Date(+ym.slice(0, 4), +ym.slice(5, 7), 0).getDate();
const dateOf = (ym, d) => ym + '-' + pad(d);
const finMonths = () => Object.keys(D.fin || {}).sort().reverse();
const clone = o => JSON.parse(JSON.stringify(o || {}));
const numOr = v => (v === '' || v == null || isNaN(+v)) ? '' : +v;
function calcRow(r, meals, set, books) {
  const wk = (r.d || []).filter(Boolean).length;
  const fee = (r.price === '' || r.price == null) && (r.disc === '' || r.disc == null) ? '' : (+r.price || 0) - (+r.disc || 0);
  const mealN = r.name ? ((meals || {})[r.name] || []).length : 0;
  const bookPrev = r.name ? bookOf(r, books) : 0;
  const mealAmt = mealN * set.meal; return { wk, fee, mealN, mealAmt, bookPrev, total: (+fee || 0) + mealAmt + bookPrev };
}
// 교재비도 후불: ○월에 발생한 교재비(bookAmt)는 다음 달 정산에 청구
const billBooks = m => { const o = {}; const p = m && m.ym && D.fin[prevYm(m.ym)]; ((p && p.rows) || []).forEach(r => { const v = +r.bookAmt || 0; if (v && r.name) { const k = r.sid || 'n:' + r.name; o[k] = (o[k] || 0) + v; } }); return o; };
const bookOf = (r, b) => (b && ((r.sid && b[r.sid]) || b['n:' + r.name])) || 0;
// 납부: 원비·식대·교재비 따로 체크 (예전 paid 하나는 셋 다 낸 것으로)
const PAYK = [['paidFee', '원비', 'fee'], ['paidMeal', '식대', 'mealAmt'], ['paidBook', '교재비', 'bookPrev']];
const paidK = (r, k) => r[k] || r.paid || '';
const unpaidParts = (r, c) => PAYK.filter(([k, , a]) => (+c[a] || 0) > 0 && !paidK(r, k)).map(([k, l, a]) => ({ k, l, amt: +c[a] }));
// 식대는 후불: ○월 정산에는 전월(○-1월) 식대 출석표의 횟수가 청구돼요 (원비는 선불로 그달 것)
const prevYm = ym => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 2, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
const billMeals = m => (m && m.ym && D.fin[prevYm(m.ym)] && D.fin[prevYm(m.ym)].meals) || {};
const monL = ym => +ym.slice(5) + '월';
function calcMonth(m, set) {
  set = set || finSet(); const rows = (m.rows || []).filter(r => r.name || r.price);
  const bm = billMeals(m); const bb = billBooks(m); const cs = rows.map(r => calcRow(r, bm, set, bb));
  const sum = k => cs.reduce((a, c) => a + (+c[k] || 0), 0);
  const staff = ((bm['원장'] || []).length + (bm['부원장'] || []).length) * set.meal;
  const perDay = DAYS6.map((_, k) => rows.filter(r => (r.d || [])[k]).length);
  return { n: rows.filter(r => r.name).length, fee: sum('fee'), disc: rows.reduce((a, r) => a + (+r.disc || 0), 0), price: rows.reduce((a, r) => a + (+r.price || 0), 0), meal: sum('mealAmt'), mealN: sum('mealN'), book: sum('bookPrev'), bookNow: rows.reduce((a, r) => a + (+r.bookAmt || 0), 0), total: sum('total'), staff, wk: sum('wk'), perDay };
}
const finCur = () => V.finEdit && V.finEdit.ym === V.ym ? V.finEdit : null;
function finOpen(ym) { V.ym = ym; V.finEdit = D.fin[ym] ? clone(D.fin[ym]) : null; V.finDirty = false; }
let finT = null;
function finTouch() {
  V.finDirty = true; V.finSaving = 'pending'; clearTimeout(finT);
  finT = setTimeout(async () => {
    const m = V.finEdit; if (!m) return; V.finSaving = 'saving'; sr();
    try { await setDoc(doc(db, 'fin', 'm_' + m.ym), m); V.finDirty = false; V.finSaving = 'saved'; } catch (e) { V.finSaving = 'error'; fail(e, '정산을 저장하지 못했어요. 인터넷 연결을 확인해 주세요.'); }
    sr();
  }, 700);
}
const finN = v => { if (v === '' || v == null) return ''; const n = +String(v).replace(/[^\d.-]/g, ''); return isFinite(n) && String(v).replace(/[^\d]/g, '') !== '' ? n.toLocaleString('ko-KR') : esc(v); };
const saveBadge = () => V.finSaving === 'saving' || V.finSaving === 'pending' ? chip('저장 중...', 'warn') : V.finSaving === 'error' ? chip('저장 실패', 'bad') : chip('자동 저장됨', 'ok');
const rowStu = r => r.sid ? stu(r.sid) : D.students.find(x => x.name === r.name);
const blankRow = s => ({ name: s.name, sid: s.id, course: '', d: [0, 0, 0, 0, 0, 0], price: '', disc: '', extra: '', book: '', memo: '' });
// 이번 달·다음 달 정산에는 재원생이 자동으로 들어가요 (학생은 학생명부에서만 추가)
// 정산 줄 자동 맞춤: 학생명부의 첫 등록일이 그달 말일 이전인 재원생만 들어와요 (다음 달 1일 시작이면 그 달부터)
const joinedOf = s => (D.sinfo[s.id] || {}).joined || '';
// 등록 순서: 학생명부의 첫 등록일이 빠른 순 (없는 학생은 맨 뒤, 같은 날이면 이름순)
const byJoin = (a, b) => (joinedOf(a) || '9999') .localeCompare(joinedOf(b) || '9999') || a.name.localeCompare(b.name, 'ko');
const inMonth = (s, ym) => { const j = joinedOf(s); return !j || j.slice(0, 7) <= ym; };
const blankFinRow = r => !r.price && !r.disc && !r.extra && !r.book && !r.bookAmt && !r.memo && !(r.d || []).some(Boolean);
// 그 달 정산을 만들기 전에 저녁 식대를 먼저 저장하면 줄 없는 달이 생겨요 → 정산을 열 때 [새 달 만들기]처럼 가장 가까운 앞 달의 학생·요일·원비를 채워요
// (줄이 0개일 때만 → 두 번 채워지지 않음 · 납부 표시·교재비는 넘기지 않음 · 식대 출석표·확인 표시는 그대로)
function finFill(m) {
  if (!m || !D.finLoaded || m.ym < ymOf(TODAY) || (m.rows || []).length) return false;
  const p = finMonths().find(k => k < m.ym && ((D.fin[k] || {}).rows || []).length); if (!p) return false;
  const rows = clone(D.fin[p].rows).filter(r => { const s = r.sid ? stu(r.sid) : D.students.find(x => x.name === r.name); return !s || !s.left; }).map(unpaidRow);
  if (!rows.length) return false; m.rows = rows; return true;
}
function finSync(m) {
  if (!m || m.ym < ymOf(TODAY)) return false; m.rows = m.rows || []; let ch = false;
  for (const s of active()) { const r = m.rows.find(x => x.sid === s.id || (!x.sid && x.name === s.name));
    if (!inMonth(s, m.ym)) { if (r && blankFinRow(r) && !((m.meals || {})[r.name] || []).length) { m.rows.splice(m.rows.indexOf(r), 1); ch = true; } continue; }
    if (!r) { if (m.rows.length < FIN_MAX) { m.rows.push({ ...blankRow(s), ...(joinedOf(s).slice(0, 7) === m.ym ? (D.sinfo[s.id] || {}).fin0 : {}) }); ch = true; } } else if (!r.sid || r.name !== s.name) { if (r.name !== s.name && m.meals && m.meals[r.name]) { m.meals[s.name] = m.meals[r.name]; delete m.meals[r.name]; } r.sid = s.id; r.name = s.name; ch = true; } }
  for (const r of [...m.rows]) { const s = r.sid ? stu(r.sid) : null; if (s && s.left && m.ym > String(s.leftAt || TODAY).slice(0, 7) && !r.paid && !r.paidFee && !r.paidMeal && !r.paidBook) { m.rows.splice(m.rows.indexOf(r), 1); ch = true; } }
  return ch;
}
// 학생 이름을 고치기 전에 만든 지난달 정산: 줄 이름이 지금 학생 이름과 다르면 '전월 식대'를 이름으로 못 찾아 0회가 돼요
// → 이번 달(또는 그 뒤 달) 정산을 열 때 바로 앞 달의 줄 이름과 식대 출석표 이름표를 지금 이름으로 맞춰 저장 (횟수·금액은 그대로 · 같은 이름이 이미 따로 있으면 안 건드림 · 달마다 한 번만 시도)
const healed = {};
function finHealPrev(m) {
  const pk = prevYm(m.ym), p0 = D.fin[pk]; if (!p0 || !D.finLoaded || m.ym < ymOf(TODAY) || healed[pk]) return;
  const renamed = r => { const s = r.sid && stu(r.sid); return s && r.name && s.name && s.name !== r.name ? s : null; };
  if (!(p0.rows || []).some(renamed)) return;
  healed[pk] = 1; const p = clone(p0), ml = p.meals || {}; let ch = false;
  (p.rows || []).forEach(r => { const s = renamed(r); if (!s || (p.rows || []).some(x => x !== r && x.name === s.name) || ml[s.name]) return; if (ml[r.name]) { ml[s.name] = ml[r.name]; delete ml[r.name]; } r.name = s.name; ch = true; });
  if (ch) setDoc(doc(db, 'fin', 'm_' + pk), p).catch(e => console.warn('finHeal', e));
}
/* ---------- 진단·상담 (무료 정밀진단 → 등록) ---------- */
const CONSULT = 'https://themilchak-math.github.io/consult.html';
const formOf = l => (l && l.tok && D.forms[l.tok]) || null;
const formUrl = (tok, w) => CONSULT + '?t=' + tok + (w ? '&w=' + w : '');
const formChips = f => !f ? '' : f.st === 'remote' ? chip('📝 비대면 입학신청서 ✓', 'ok') : [['student', '학생 설문'], ['parent', '학부모 설문'], ['apply', '입학신청서']].map(([k, t]) => chip(t + (f[k] ? (f[k].part ? ' 작성 중' : ' ✓') : ''), f[k] ? (f[k].part ? 'warn' : 'ok') : '')).join(' ') + (f.st !== 'open' ? ' ' + chip('링크 닫힘', '') : '');
// 진단 추가 창: 이름·어머님 번호·학생 번호가 다 맞아야 저장 버튼이 켜져요
window.__leadV = f => { const ph = x => /^01\d{8,9}$/.test(String(x && x.value || '').replace(/\D/g, '')); const nm = !!(f.ldN && f.ldN.value.trim()) && ph(f.p_ldM); const st = f.p_ldP && String(f.p_ldP.value || '').replace(/\D/g, ''); const ok = nm && ph(f.p_ldP);
  f.querySelectorAll('[type=submit]').forEach(b => { b.disabled = b.dataset.need === 'm' ? !(nm && (!st || ph(f.p_ldP))) : !ok; }); }; // ⚡ 테스트만: 학생 번호 없어도 돼요
const BOOK_URL = CONSULT + '?book=1';
const bookText = () => '[더밀착수학교습소] 무료 정밀진단 예약 안내\n\n안녕하세요, 더밀착수학교습소입니다.\n아래 링크에서 학생 정보와 희망 일정을 적어 주시면 확인 후 진단 날짜를 확정해 연락드릴게요. (1분)\n▶ ' + BOOK_URL + '\n\n진단 테스트(약 1시간) 후 1:1 결과 브리핑으로 아이의 실력과 공부 습관을 정확히 짚어 드려요.';
const bookSms = () => 'sms:' + (isIOSdev() ? '&' : '?') + 'body=' + encodeURIComponent(bookText());
const formSmsText = (l, w) => w === 'apply' ? '[더밀착수학교습소] ' + l.name + ' 학생 학부모님, 안녕하세요.\n아래 링크에서 입학신청서를 작성해 주세요. (약 5분)\n반·희망 요일·등원 시각을 고르고 서명하시면 접수돼요.\n접수되면 교습비 결제 안내(결제선생 청구서)를 보내 드려요.\n▶ ' + formUrl(l.tok, 'apply') : w === 'student' ? '[더밀착수학교습소] ' + l.name + ' 학생, 반가워요!\n진단 테스트 전에 학생 설문을 작성해 주세요. (5분, 시험 아니에요)\n▶ ' + formUrl(l.tok, 'student') : '[더밀착수학교습소] ' + l.name + ' 학생 학부모님, 안녕하세요.\n정밀진단 상담 전에 학부모 사전 진단 설문을 작성해 주세요. (약 10분)\n작성해 주신 내용은 1:1 결과 브리핑과 맞춤 처방에 그대로 반영해요.\n▶ ' + formUrl(l.tok, 'parent');
const smsBtns = (l, cls) => (l.pMother || l.pFather) && !(formOf(l) && formOf(l).apply) && l.st !== 'enrolled' ? '<button type="button" class="btn ' + cls + ' ghost" data-a="formSms" data-w="apply" data-id="' + l.id + '">📝 입학신청서 문자</button> ' + smsBtns0(l, cls) : smsBtns0(l, cls);
const smsBtns0 = (l, cls) => (l.pMother || l.pFather ? '<button type="button" class="btn ' + cls + ' ghost" data-a="formSms" data-w="parent" data-id="' + l.id + '">💬 학부모 설문 문자</button>' : '') + (l.pStudent ? ' <button type="button" class="btn ' + cls + ' ghost" data-a="formSms" data-w="student" data-id="' + l.id + '">💬 학생 설문 문자</button>' : '');
const LOGIC = ['체계적', '식 생략 많음', '개념 적용 흔들림', '속도 느림'], STUCK = ['', '끝까지 시도', '조건 해석 부족', '포기·찍기'];
const newTok = () => Array.from(crypto.getRandomValues(new Uint8Array(18)), b => b.toString(36).padStart(2, '0')).join('').slice(0, 28);
const DAYS_IDX = { 월: 0, 화: 1, 수: 2, 목: 3, 금: 4, 토: 5 };
function formBox(l) {
  const f = formOf(l);
  if (f && f.st === 'remote') return '<div class="card" style="background:var(--soft);border:0;margin:10px 0"><b>📝 비대면 입학신청서</b> ' + formChips(f) + '<div class="bar" style="margin-top:8px"><a class="btn sm" target="_blank" href="./brief.html?id=' + l.id + '&doc=apply">🖨 입학신청서 보기</a><span class="sub">확인 후 목록에서 [등록 처리]를 누르면 신청서 내용이 학생명부·정산으로 넘어가요</span></div></div>';
  if (!f) return '<div class="card" style="background:var(--soft);border:0;margin:10px 0"><b>📋 상담 서류 (태블릿 · 학부모님 폰)</b><p class="sub" style="margin:4px 0 8px">학생 설문 · 학부모 사전 진단 설문 · 입학신청서를 종이 대신 화면으로 받아요. 적은 내용이 결과 브리핑과 등록 처리에 바로 이어져요.</p><button type="button" class="btn sm" data-a="formNew" data-id="' + l.id + '">상담 시작 · 서류 링크 만들기</button></div>';
  return '<div class="card" style="background:var(--soft);border:0;margin:10px 0"><b>📋 상담 서류</b> ' + formChips(f) +
    '<div class="bar" style="margin-top:8px;flex-wrap:wrap"><a class="btn sm" target="_blank" href="' + esc(formUrl(l.tok)) + '">태블릿에서 열기</a><button type="button" class="btn sm ghost" data-a="formQR" data-id="' + l.id + '">' + (V.formQR === l.id ? 'QR 닫기' : '학부모님 폰 QR') + '</button><button type="button" class="btn sm ghost" data-a="formCopy" data-id="' + l.id + '">링크 복사</button>' + smsBtns(l, 'sm') +
    '<a class="btn sm ghost" target="_blank" href="./brief.html?id=' + l.id + '&send=1">📊 분석 결과 보내기</a>' + (f.apply ? '<a class="btn sm ghost" target="_blank" href="./brief.html?id=' + l.id + '&doc=apply">🖨 입학신청서</a>' : '') +
    (f.st === 'open' ? '<button type="button" class="btn sm ghost" data-a="formClose" data-id="' + l.id + '">링크 닫기</button>' : '<button type="button" class="btn sm ghost" data-a="formOpen" data-id="' + l.id + '">링크 다시 열기</button>') + '</div>' +
    (V.formQR === l.id ? '<div style="text-align:center;margin-top:10px"><div id="formQRBox" style="display:inline-block;padding:12px;background:#fff;border-radius:14px"></div><p class="sub">학부모님 폰 카메라로 찍으면 설문이 바로 열려요</p></div>' : '') + '</div>';
}
// 비대면 입학신청서(join.html → consult.html?remote=1)가 들어오면 진단·상담 목록에 한 줄로 만들어요 (id가 고정이라 여러 기기에서 열려 있어도 한 번만)
const adoptRemote = () => adoptForms(db, { forms: D.forms, leads: D.leads, today: TODAY });
// 등록하지 않은 진단 기록의 마지막 활동일(수정일·진단일·만든 날 중 가장 늦은 날)이 1년 지났으면 파기 대상 — 예약만 하고 안 온 기록·비대면 신청서도 포함
const leadLastDay = l => [l.up, l.date, l.ts ? ds(new Date(l.ts)) : ''].filter(x => typeof x === 'string' && /^\d{4}-\d\d-\d\d$/.test(x)).sort().pop() || '';
const leadExpired = l => l.st !== 'enrolled' && leadLastDay(l) && leadLastDay(l) < off(-365);
// 개인정보 처리방침: 등록 안 한 진단 기록은 마지막 상담 후 1년 지나야 삭제 · 등록한 학생 기록은 퇴원 후 1년에 학생 정보와 같이 파기 (그 전엔 강제 삭제 없음)
const leadDelWhen = l => { if (l.st === 'enrolled') return '등록한 학생 기록은 학생이 퇴원하고 1년 뒤 [학생 › 정보 파기]에서 같이 지워져요'; const d = leadLastDay(l); if (!d) return '마지막 상담 날짜가 없어서 아직 지울 수 없어요'; const due = addYear(d); return due <= TODAY ? '' : due.replace(/-/g, '.') + '부터 삭제할 수 있어요 (마지막 상담 후 1년 · 개인정보 처리방침)'; };
const leadDelBtn = (l, cls) => { if (!isOwnerMe()) return ''; const why = leadDelWhen(l); if (why) return '<button type="button" class="btn ' + cls + ' ghost" data-a="leadDel" data-id="' + l.id + '" title="' + esc(why) + '" style="opacity:.5">🔒 삭제</button>'; // 누르면 언제부터 지울 수 있는지 알려 줘요
  return '<button type="button" class="btn ' + cls + ' ghost danger" data-a="leadDel" data-id="' + l.id + '"' + (V.confirmLeadDel === l.id ? ' style="background:var(--acc);color:#fff"' : '') + ' title="보관 기간(1년)이 지나 삭제할 수 있어요">' + (V.confirmLeadDel === l.id ? '한 번 더 누르면 영구 삭제' : '삭제 (보관 기간 지남)') + '</button>'; };
const leadDays = l => l.date ? fmtD(l.date) + (l.time ? ' ' + l.time : '') : '<span class="sub">' + (l.remote ? '비대면 신청' : '날짜 미정') + '</span>';
const leadTel = l => leadPhone(l) ? '<a class="btn xs ghost" href="tel:' + esc(leadPhone(l)) + '">📞 ' + esc(fmtP(leadPhone(l))) + '</a>' : '';
// 입학신청서가 들어온 진행 중 기록 = 결제 받을 차례: 청구서 보내기 → 납부 완료 누르면 자동 등록
const billOf = l => { const ap = formOf(l) && formOf(l).apply; if (!ap) return null; const cl = CLASSES.find(c => c.k === ap.cls); return { amt: +ap.price || 0, cls: cl ? cl.label : '', phone: digits(ap.gPhone) || l.pMother || l.pFather || '' }; };
const payLeads = () => D.leads.filter(l => (l.st === 'booked' || l.st === 'done') && billOf(l));
function payRow(l, dash) {
  const b = billOf(l); const own = isOwnerMe();
  const info = esc([b.cls, b.amt ? won(b.amt) + '원' : '', b.phone && '보호자 ' + fmtP(b.phone)].filter(Boolean).join(' · '));
  const msg = !l.billSent ? '<b style="color:#00a37a">💳 입학신청서 접수 · 결제선생 청구서를 보내 주세요</b>' : '<b style="color:var(--warn)">⏳ 청구서 보냄(' + esc(l.billSent.slice(5).replace('-', '/')) + ') · 납부 기다리는 중</b>';
  const btns = !own ? '' : (!l.billSent ? (b.amt ? '<button class="btn xs ghost" data-a="billCopy" data-id="' + l.id + '">금액 복사</button>' : '') + '<a class="btn xs" style="background:#007a5c" href="' + PAYSSAM_URL + '" target="_blank" rel="noopener">💳 결제선생 열기</a><button class="btn xs ghost" data-a="billSent" data-id="' + l.id + '">청구서 보냈어요</button>' : '') +
    '<button class="btn ' + (l.billSent ? 'sm' : 'xs ghost') + '" style="' + (l.billSent ? 'background:var(--ok)' : '') + '" data-a="leadPaid" data-id="' + l.id + '">✓ 납부 완료 → 학생 등록</button>';
  if (dash) return '<div class="row" style="flex-wrap:wrap;gap:6px"><div class="grow"><b>' + esc(l.name) + '</b> <span class="sub">' + esc(l.grade || '') + '</span><div class="sub">' + msg + ' · ' + info + '</div></div>' + btns + '</div>';
  return '<div class="payx"><div class="sub">' + msg + ' · ' + info + '</div><div class="bar" style="margin:6px 0 0">' + btns + '</div></div>';
}
// 상담이 사람마다 달라서: 설문·입학신청서 없이 테스트 결과만 적고 바로 결과 보고서(브리핑)를 보내는 짧은 길
const quickBtn = (l, cls) => '<button type="button" class="btn ' + cls + (cls === 'sm' ? '' : ' ghost') + '" data-a="modal" data-v="leadQ" data-id="' + l.id + '" title="설문+테스트 / 설문만 / 테스트만 — 어떤 상담이든 오늘 결과를 적고 같은 양식으로 학부모님께 보내요 (맨 아래 입학신청서 포함)">📝 오늘 상담 결과 적기</button>';
const leadHasAns = l => { const f = formOf(l); return !!(f && (f.parent || f.student)); };
const sendLink = (l, cls) => '<a class="btn ' + cls + '" target="_blank" href="./brief.html?id=' + l.id + '&send=1" title="상담 분석 결과 + 맨 아래 입학신청서를 학부모님께 보내요">📊 분석 결과 보내기</a>' + (l.share ? ' ' + chip('보냄' + (l.shareAt ? ' ' + l.shareAt : ''), 'ok') : '');
// 노쇼·예약 취소: 진단 예약만 하고 안 온 기록 정리 (등록률에서 빠짐 · [다시 진행]으로 되돌림)
const noshowBtn = l => '<button type="button" class="btn xs ghost danger" data-a="leadNoshow" data-id="' + l.id + '"' + (V.confirmNoshow === l.id ? ' style="background:var(--acc);color:#fff"' : '') + ' title="예약하고 안 오셨거나 취소하셨을 때">' + (V.confirmNoshow === l.id ? '한 번 더 누르면 노쇼·취소' : '🚫 노쇼·취소') + '</button>';
function leadDash() {
  const t = leadTodo(D.leads, TODAY, off(1)); const pay = payLeads(); t.remote = t.remote.filter(l => !pay.includes(l)); if (!t.n && !pay.length) return '';
  const row = (l, sub) => '<div class="row" style="flex-wrap:wrap;gap:6px"><div class="grow"><b>' + esc(l.name) + '</b> <span class="sub">' + esc(l.grade || '') + ' ' + esc(l.school || '') + '</span><div class="sub">' + sub + '</div></div>' + leadTel(l) + '<button class="btn xs" data-a="modal" data-v="lead" data-id="' + l.id + '">기록</button></div>';
  return '<section class="card hl"><h2>🔎 진단·상담</h2>' +
    t.soon.map(l => row(l, (l.date === TODAY ? '<b>오늘</b> ' : '내일 ') + (l.time || '') + ' 정밀진단 예약 · ' + esc(l.src || ''))).join('') +
    t.late.map(l => '<div class="row" style="flex-wrap:wrap;gap:6px"><div class="grow"><b>' + esc(l.name) + '</b> <span class="sub">' + esc(l.grade || '') + ' ' + esc(l.school || '') + '</span><div class="sub">' + fmtD(l.date) + ' 진단 · <b style="color:var(--warn)">결과를 아직 안 적었어요</b> · 안 왔으면 [노쇼]</div></div>' + leadTel(l) + quickBtn(l, 'xs') + noshowBtn(l) + '<button class="btn xs ghost" data-a="modal" data-v="lead" data-id="' + l.id + '">기록</button></div>').join('') +
    (t.fresh || []).map(l => row(l, '<b style="color:var(--pri)">📅 학부모님이 진단을 신청했어요</b>' + (l.date ? ' · 희망 ' + fmtD(l.date) + ' ' + (l.time || '') : '') + ' · 날짜 확정 후 [기록]에서 저장')).join('') +
    t.remote.map(l => row(l, '<b style="color:var(--pri)">📝 비대면 입학신청서가 들어왔어요</b> · [진단·상담]에서 확인 후 등록 처리')).join('') +
    pay.map(l => payRow(l, true)).join('') +
    t.call.map(l => row(l, '<b style="color:var(--acc)">연락할 날 ' + fmtD(l.next) + '</b> · ' + (l.react ? esc(l.react) + ' · ' : '') + esc((l.memo || l.rec || '').slice(0, 40)))).join('') + '</section>';
}
// 진단 기록 → 학생 등록 (입학신청서 내용으로 학생·앱 연결 번호·학생명부·이번 달 정산 줄). paid면 정산 원비 납부 체크까지
async function enrollLead(l, paid) {
  const r = await enrollFromLead(db, l, formOf(l), { members: D.members, today: TODAY, paid });
  if (V.finEdit && V.finEdit.ym === TODAY.slice(0, 7) && !V.finDirty) { V.finEdit = null; V.ym = null; } // 정산을 다시 열 때 새 줄이 보이게
  return r;
}
// 👥 같이 진단 본 형제·쌍둥이 이름 (양쪽 카드에 서로 보여요)
const sibOf = l => { const ns = D.leads.filter(x => x.id !== l.id && (x.id === l.sib || x.sib === l.id || (l.sib && x.sib === l.sib))).map(x => x.name); return ns.length ? ' <span class="sub">· 👥 ' + esc(ns.join(', ')) + '</span>' : ''; };
function pLeads() {
  const all = D.leads; const t = V.leadT || 'open';
  const groups = { open: all.filter(l => l.st === 'booked' || l.st === 'done'), enrolled: all.filter(l => l.st === 'enrolled'), lost: all.filter(l => l.st === 'lost'), all };
  const ord = l => l.st === 'booked' ? '0' + (l.date || '9') : l.st === 'done' ? '1' + (l.next || '9') : '2' + String(9e15 - (l.ts || 0));
  const list = groups[t].slice().sort((a, b) => ord(a).localeCompare(ord(b)));
  const ym = TODAY.slice(0, 7); const mon = all.filter(l => (l.date || '').startsWith(ym) && l.st !== 'booked' && !l.noshow); const monE = mon.filter(l => l.st === 'enrolled').length;
  const nsN = all.filter(l => l.noshow && (l.date || '').startsWith(ym)).length;
  const tot = all.filter(l => l.st === 'enrolled' || (l.st === 'lost' && !l.noshow)); const totE = tot.filter(l => l.st === 'enrolled').length;
  const old = all.filter(leadExpired);
  const stc = { booked: 'pri', done: 'warn', enrolled: 'ok', lost: '' };
  const tabs = '<div class="seg">' + ['open', 'enrolled', 'lost', 'all'].map(k => '<button class="' + (t === k ? 'on' : '') + '" data-a="leadT" data-v="' + k + '">' + { open: '진행 중', enrolled: '등록함', lost: '등록 안 함·노쇼', all: '전체' }[k] + ' <b>' + groups[k].length + '</b></button>').join('') + '</div>';
  // 한 학생 = 카드 한 장: 위(누구·언제) / 단계 한 줄(✓ 한 것 · 파란 칸 = 지금) / 👉 지금 할 일 하나 / 나머지는 [⋯ 더보기]
  const card = l => {
    const f = formOf(l); const live = l.st === 'booked' || l.st === 'done'; const remote = !!(f && f.st === 'remote');
    const hasTest = ['pts', 'score', 'course', 'mins'].some(k => l[k] !== undefined && l[k] !== null && l[k] !== '') || (l.logic || []).length > 0 || !!l.stuck;
    const ans = [f && f.student && '학생', f && f.parent && '학부모'].filter(Boolean);
    const met = leadHasResult(l) || !!l.talk || ans.length > 0 || l.st === 'done' || l.st === 'enrolled';
    const how = [hasTest && '테스트', ans.length && '설문', l.talk && '대화'].filter(Boolean).join('+');
    const pb = live && billOf(l);
    const steps = [
      ['예약', true],
      ['상담' + (how ? '(' + how + ')' : ''), remote ? 'skip' : met],
      ['결과 보냄', remote ? 'skip' : !!l.share],
      ['입학신청서', !!(f && f.apply)],
      ['청구서', !!l.billSent || l.st === 'enrolled'],
      ['등록', l.st === 'enrolled']];
    let cur = live ? steps.findIndex(s => !s[1]) : -1;
    const stepsH = '<div class="lsteps">' + steps.map(([t, s], i) => '<span class="stp' + (s === 'skip' ? ' skip' : s ? ' ok' : i === cur ? ' now' : '') + '">' + (s === true ? '✓ ' : i === cur ? '● ' : '') + esc(t) + '</span>').join('<span class="sep">›</span>') + '</div>';
    const nx = (t, b) => '<div class="lnext"><div class="t">👉 ' + t + '</div>' + b + '</div>';
    let next = '';
    if (live) {
      if (cur === 1) next = nx(l.st === 'booked' && l.date && l.date > TODAY ? '<b>' + fmtD(l.date) + (l.time ? ' ' + esc(l.time) : '') + ' 상담 예정</b> · 상담하고 결과를 적어요' : '<b>오늘 상담 결과를 적어 주세요</b> · 테스트, 설문, 대화 중 한 것만 있어도 돼요',
        quickBtn(l, 'sm') + (f && !ans.length && l.st === 'booked' ? ' <a class="btn sm ghost" target="_blank" href="' + esc(formUrl(l.tok)) + '">📋 태블릿 설문</a>' : ''));
      else if (cur === 2) next = nx('<b>분석 결과를 학부모님께 보내 주세요</b> · 맨 아래에 입학신청서가 같이 가요', sendLink(l, 'sm') + (leadHasResult(l) || l.talk ? '' : ' ' + quickBtn(l, 'sm ghost')));
      else if (cur === 3) next = nx('<b>학부모님 입학신청서 기다리는 중</b>' + (l.share ? ' · 결과 보냄 ' + esc(l.shareAt || '') : '') + (l.next ? ' · <span' + (l.next <= TODAY ? ' style="color:var(--acc);font-weight:700"' : '') + '>연락할 날 ' + fmtD(l.next) + '</span>' : ''),
        (l.tok && (l.pMother || l.pFather) ? '<button type="button" class="btn sm ghost" data-a="formSms" data-w="apply" data-id="' + l.id + '">📝 신청서 다시 안내</button>' : ''));
      else if (pb) next = payRow(l);
    }
    const res = [l.level && '수준 ' + l.level, l.weak && '약점 ' + l.weak, l.rec && '추천 ' + l.rec].filter(Boolean).join(' · ');
    const info = [l.react && '반응 ' + esc(l.react), res && esc(res)].filter(Boolean).join(' · ');
    // ⋯ 더보기: 자주 안 쓰는 버튼 전부
    const more = [];
    if (live && !remote && !next.includes('leadQ')) more.push(quickBtn(l, 'xs'));
    if (live && !remote && !next.includes('send=1') && (leadHasResult(l) || l.talk || leadHasAns(l))) more.push(sendLink(l, 'xs ghost'));
    if (live && !f) more.push('<button class="btn xs ghost" data-a="formNew" data-id="' + l.id + '" title="학생·학부모 설문을 태블릿이나 문자로 받을 때">📋 설문 받기 (서류 링크)</button>');
    if (live && f && !remote) more.push('<a class="btn xs ghost" target="_blank" href="' + esc(formUrl(l.tok)) + '">📋 태블릿 설문</a>');
    if (f && f.apply) more.push('<a class="btn xs ghost" target="_blank" href="./brief.html?id=' + l.id + '&doc=apply">🖨 입학신청서 보기</a>');
    if (live && !remote) more.push(smsBtns(l, 'xs'));
    if (!live && f) more.push(docLinks(l, 'xs'));
    if (live) more.push('<button class="btn xs ghost" data-a="leadSib" data-id="' + l.id + '" title="쌍둥이·형제가 같이 진단 봤을 때 · 번호·날짜를 그대로 채워요">👥 형제 추가</button>');
    if (live && isOwnerMe()) more.push('<button class="btn xs ghost" data-a="leadEnroll" data-id="' + l.id + '" title="현금 등 결제선생 밖에서 받았거나 신청서 없이 등록할 때">' + (pb ? '결제 없이 등록' : '✓ 바로 등록 처리') + '</button>');
    if (l.st === 'booked') more.push(noshowBtn(l));
    if (live) more.push('<button class="btn xs ghost" data-a="leadLost" data-id="' + l.id + '">등록 안 함</button>');
    if (l.st === 'lost') more.push('<button class="btn xs ghost" data-a="leadReopen" data-id="' + l.id + '">다시 진행</button>');
    more.push(leadDelBtn(l, 'xs'));
    const open = V.leadMore === l.id;
    const st = (!live || l.noshow ? chip(leadStLabel(l), l.noshow ? 'bad' : stc[l.st]) : '') + (l.fresh ? ' ' + chip('새 신청', 'warn') : '') + (remote ? ' ' + chip('비대면 신청', 'pri') : '');
    return '<div class="lc' + (l.fresh ? ' fresh' : '') + '"><div class="lh"><div><b class="nm">' + esc(l.name) + '</b> <span class="sub">' + esc([l.grade, l.school].filter(Boolean).join(' · ')) + '</span>' + sibOf(l) + '</div>' +
      '<div class="lm">📅 ' + leadDays(l) + (l.src ? ' <span class="sub">· ' + esc(l.src) + '</span>' : '') + '</div><div class="ls">' + st + '</div><div class="lt">' + leadTel(l) + '</div></div>' +
      stepsH + next + (info ? '<div class="linfo">' + info + '</div>' : '') +
      '<div class="lfoot"><button class="btn xs ghost" data-a="modal" data-v="lead" data-id="' + l.id + '">✏️ 기록</button><button class="btn xs ghost" data-a="leadMore" data-id="' + l.id + '">' + (open ? '접기 ▴' : '⋯ 더보기') + '</button></div>' +
      (open ? '<div class="lmore">' + more.filter(Boolean).join(' ') + '</div>' : '') + '</div>';
  };
  return '<h1>진단·상담' + tip('무료 정밀진단 예약 → 진단 결과·상담 기록 → 등록하면 학생으로 바로 넘어가요') + '</h1>' +
    '<div class="bar"><button class="btn" data-a="modal" data-v="lead">+ 진단 직접 입력</button><span class="grp"><span class="sub">예약 신청 링크</span><a class="btn sm ghost" href="' + esc(bookSms()) + '" title="어머님께 진단 예약 신청 링크를 문자로 보내요">💬 문자로 보내기</a><button class="btn sm ghost" data-a="bookCopy" title="카톡·블로그 등에 붙여넣기">🔗 복사</button></span><button class="btn sm ghost" data-a="guidePrint">🖨 교습소 안내문 인쇄</button></div>' +
    '<div class="bar">' + tabs + '<span style="flex:1"></span><span class="sub">이번 달 진단 ' + mon.length + '건 · 등록 ' + monE + '건' + (tot.length ? ' · 누적 등록률 ' + Math.round(totE / tot.length * 100) + '%' : '') + (nsN ? ' · 노쇼·취소 ' + nsN + '건' : '') + '</span></div>' +
    (list.length ? list.map(card).join('') : '<section class="card"><p class="empty">' + (t === 'open' ? '진행 중인 진단이 없어요. 위 [💬 문자로 보내기]로 어머님께 예약 신청 링크를 보내거나 [+ 진단 직접 입력]을 쓰세요' : '없어요') + '</p></section>') +
    (old.length && isOwnerMe() ? '<p class="sub">등록하지 않고 1년이 지난 진단 기록 ' + old.length + '건이 있어요 (개인정보 처리방침: 1년 후 파기) <button class="btn xs ghost danger" data-a="leadClean">정리하기</button></p>' : '');
}
// 미납: 학부모 총 납부액이 있는데 납부 체크가 안 된 줄
const unpaidOf = (m, set) => { const bm = billMeals(m), bb = billBooks(m); const l = ((m && m.rows) || []).filter(r => r.name).map(r => ({ r, u: unpaidParts(r, calcRow(r, bm, set, bb)) })).filter(x => x.u.length); return { n: l.length, amt: l.reduce((a, x) => a + x.u.reduce((b, y) => b + y.amt, 0), 0), names: l.map(x => x.r.name + '(' + x.u.map(y => y.l).join('·') + ')') }; };
const PAYSSAM_URL = 'https://manager.payssam.kr/dashboard';
function pFin() {
  if (!isOwnerMe()) return '<h1>정산</h1><section class="card"><p class="empty">원장님만 볼 수 있어요</p></section>';
  const ms = finMonths(); const set = finSet();
  if (!V.ym || (!D.fin[V.ym] && !finCur())) { if (ms.length) finOpen(ms.includes(ymOf(TODAY)) ? ymOf(TODAY) : ms[0]); }
  const m = finCur(); if (m) { const filled = finFill(m), synced = finSync(m); if (filled || synced) finTouch(); finHealPrev(m); }
  const head = '<h1>정산' + tip('원비 = 정가 − 할인 (교습소 수입) · 식대는 별도 사업자 청구 · 학부모 총 납부액 = 이번 달 원비(선불) + 전월 식대(후불)') + '</h1>' +
    '<div class="bar">' + ms.map(ym => '<button class="btn sm ' + (ym === V.ym ? '' : 'ghost') + '" data-a="finYm" data-v="' + ym + '">' + ymLabel(ym) + '</button>').join(' ') +
    ' <button class="btn sm" data-a="finNew">+ 새 달 만들기</button><span style="flex:1"></span><a class="btn sm" href="' + PAYSSAM_URL + '" target="_blank" rel="noopener" style="background:#007a5c;border-color:#007a5c">💳 결제선생 열기</a> <label class="btn sm ghost" style="cursor:pointer">엑셀 불러오기<input type="file" id="xlIn" accept=".xlsx" hidden></label> <button class="btn sm ghost" data-a="xlOut">엑셀로 내보내기</button></div>';
  if (!m && !D.finLoaded) return head + '<section class="card"><p class="empty">정산을 불러오는 중이에요…</p></section>';
  if (!m) return head + '<section class="card"><p class="empty">아직 정산 자료가 없어요. [엑셀 불러오기]로 기존 파일을 가져오거나 [+ 새 달 만들기]를 누르세요.</p></section>' + finSummary() + finSettings(set);
  const C = calcMonth(m, set); const ym = m.ym; const P = 'fn_' + ym.replace('-', '') + '_';
  const studs = D.students.filter(s => !s.left).map(s => s.name);
  const rows = (m.rows || []).map((r, i) => {
    const c = calcRow(r, billMeals(m), set, billBooks(m)); const s = rowStu(r);
    return '<tr><td>' + (i + 1) + '</td><td><b>' + esc(r.name || '') + '</b>' + (s && !s.left && famSids(s.id).length > 1 ? ' <span class="chip" style="font-size:11px;padding:1px 6px" title="형제 재원">형제</span>' : '') + (s && s.left ? ' <span class="sub">퇴원</span>' : !s ? ' <span class="sub">앱에 없음</span>' : '') + '</td>' +
      '<td class="paycell">' + (r.name ? PAYK.filter(([, , a]) => (+c[a] || 0) > 0).map(([k, l]) => { const pd = paidK(r, k); return '<label class="pay' + (pd ? ' on' : '') + '" title="' + l + (pd ? ' 납부 ' + pd : ' 미납') + '"><input type="checkbox" data-fi="' + i + '" data-k="' + k + '"' + (pd ? ' checked' : '') + '>' + l + (pd ? '<small>' + esc(pd.slice(5).replace('-', '/')) + '</small>' : '') + '</label>'; }).join('') : '') + '</td>' +
      '<td class="sub">' + esc(s ? (s.school || '') : (r.name ? '명부에 없음' : '')) + '</td><td class="sub">' + esc(s ? s.grade : '') + '</td>' +
      '<td><input id="' + P + i + '_course" data-fi="' + i + '" data-k="course" value="' + esc(r.course ?? '') + '" style="width:44px"></td>' +
      DAYS6.map((_, k) => '<td class="cen"><input type="checkbox" id="' + P + i + '_d' + k + '" data-fi="' + i + '" data-k="d" data-day="' + k + '"' + ((r.d || [])[k] ? ' checked' : '') + '></td>').join('') +
      '<td class="cen"><b>' + (r.name ? c.wk : '') + '</b></td>' +
      '<td><input id="' + P + i + '_price" data-fi="' + i + '" data-k="price" inputmode="numeric" value="' + finN(r.price) + '" style="width:80px;text-align:right"></td>' +
      '<td class="cen"><input type="checkbox" data-fi="' + i + '" id="' + P + i + '_sib" data-k="sib"' + (r.sib ? ' checked' : '') + ' title="형제 할인"></td><td class="cen"><input type="checkbox" data-fi="' + i + '" id="' + P + i + '_lng" data-k="lng"' + (isLong(r) ? ' checked' : '') + ' title="장기수강 할인"></td>' +
      '<td><input id="' + P + i + '_disc" data-fi="' + i + '" data-k="disc" inputmode="numeric" value="' + finN(r.disc) + '" style="width:66px;text-align:right"></td>' +
      '<td class="r"><b>' + won(c.fee) + '</b></td>' +
      '<td><input id="' + P + i + '_bookAmt" data-fi="' + i + '" data-k="bookAmt" inputmode="numeric" value="' + finN(r.bookAmt) + '" style="width:70px;text-align:right"></td>' +
      '<td class="cen">' + (r.name ? c.mealN : '') + '</td><td class="r">' + (r.name ? won(c.mealAmt) : '') + '</td><td class="r">' + (r.name && c.bookPrev ? won(c.bookPrev) : '') + '</td><td class="r"><b>' + (r.name ? won(c.total) : '') + '</b></td>' +
      '<td><input id="' + P + i + '_memo" data-fi="' + i + '" data-k="memo" value="' + esc(r.memo || '') + '" style="width:120px"></td>' +
      '<td>' + (!s || s.left ? '<button class="btn xs ghost" data-a="finDel" data-v="' + i + '" title="이 달에서 빼기">✕</button>' : '') + '</td></tr>';
  }).join('');
  const over = k => C.perDay[k] > set.cap1;
  const table = '<section class="card scroll"><h2>① 원비 · 수강 정보 <span class="sub">' + ymLabel(ym) + ' · 학생 ' + C.n + '명</span> ' + saveBadge() + '</h2>' +
    '<table class="fin"><thead><tr><th>No</th><th>이름</th><th>납부 <small class="sub">낸 것 체크</small></th><th>학교</th><th>학년</th><th>과정</th>' + DAYS6.map(d => '<th class="cen">' + d + '</th>').join('') + '<th>주 횟수</th><th>정가</th><th class="cen">형제<br><small class="sub">' + finSet().sibPct + '%</small></th><th class="cen">장기<br><small class="sub">' + (finSet().longAmt / 10000) + '만</small></th><th>할인</th><th>원비 (교습소)</th><th>교재비 <small class="sub">이번 달 발생</small></th><th>전월 식대 횟수<br><small class="sub">' + monL(prevYm(ym)) + '분</small></th><th>전월 식대 (별도)</th><th>전월 교재비<br><small class="sub">' + monL(prevYm(ym)) + '분</small></th><th>학부모 총 납부액</th><th>메모</th><th></th></tr></thead><tbody>' +
    (rows || '<tr><td colspan="25" class="empty">학생 줄이 없어요</td></tr>') +
    '<tr class="tot"><td></td><td><b>합계</b></td><td style="white-space:nowrap">' + (() => { const u = unpaidOf(m, set); return u.n ? '<b style="color:var(--bad)">미납 ' + u.n + '명</b>' : '<b style="color:var(--ok)">모두 납부</b>'; })() + '</td><td colspan="3">' + C.n + '명</td>' + C.perDay.map((n, k) => '<td class="cen"' + (over(k) ? ' style="color:var(--bad);font-weight:700"' : '') + '>' + n + '</td>').join('') + '<td class="cen"><b>' + C.wk + '</b></td><td class="r">' + won(C.price) + '</td><td class="cen">' + (m.rows || []).filter(r => r.sib).length + '</td><td class="cen">' + (m.rows || []).filter(isLong).length + '</td><td class="r">' + won(C.disc) + '</td><td class="r"><b>' + won(C.fee) + '</b></td><td class="r">' + (C.bookNow ? won(C.bookNow) : '') + '</td><td class="cen">' + C.mealN + '</td><td class="r">' + won(C.meal) + '</td><td class="r">' + won(C.book) + '</td><td class="r"><b>' + won(C.total) + '</b></td><td colspan="2"></td></tr>' +
    '<tr class="sub"><td></td><td>1층 정원</td><td colspan="4">하루 최대 ' + set.cap1 + '명</td>' + DAYS6.map((_, k) => '<td class="cen">' + (over(k) ? '<b style="color:var(--bad)">초과</b>' : set.cap1 - C.perDay[k]) + '</td>').join('') + '<td colspan="13"></td></tr>' +
    '</tbody></table><div class="bar" style="margin-top:10px"><span class="sub">학생은 [학생명부]의 첫 등록일이 속한 달부터 정산에 자동으로 들어와요 · 여기서는 과정·요일·원비·교재비·메모만 입력 · 퇴원생 줄만 ✕로 뺄 수 있어요</span><span style="flex:1"></span>' + (ym > ymOf(TODAY) ? '<button class="btn sm ghost" data-a="finPull" title="미리 만든 달에 지난달에 바꾼 요일·원비를 다시 가져와요">지난달 요일·원비 다시 가져오기</button> ' : '') + '<button class="btn sm ghost danger" data-a="finDelMonth">이 달 삭제</button></div></section>';
  const wkCap1 = set.cap1 * 6, wkCap2 = set.cap2 * 6;
  const sumCard = '<div class="grid2"><section class="card"><h2>② 이번 달 요약</h2><table class="kv"><tbody>' +
    // 수입(위) → 빼는 것(아래, 빨간 −) → 입금 총액
    (() => { const plus = [['원비 정가 합계', C.price], ['식대 청구 (' + monL(prevYm(ym)) + '분 · 별도 사업자)', C.meal], ['교재비 청구 (' + monL(prevYm(ym)) + '분)', C.book]], minus = [['할인 합계 (형제·장기수강)', C.disc]];
      const net = plus.reduce((a, x) => a + (+x[1] || 0), 0) - minus.reduce((a, x) => a + (+x[1] || 0), 0);
      return plus.map(([l, v]) => '<tr><td>' + l + '</td><td class="r"><b>' + won(v) + '원</b></td></tr>').join('') +
        minus.map(([l, v]) => '<tr><td style="color:var(--bad,#e5484d)">' + l + '</td><td class="r" style="color:var(--bad,#e5484d)"><b>' + (+v ? '-' : '') + won(v) + '원</b></td></tr>').join('') +
        '<tr style="border-top:2px solid var(--ink,#222)"><td><b>입금 총액</b><div class="sub">학부모님 납부 합계 (원비 ' + won(C.fee) + ' + 식대 ' + won(C.meal) + (C.book ? ' + 교재비 ' + won(C.book) : '') + ')</div></td><td class="r" style="font-size:1.15em"><b>' + won(net) + '원</b></td></tr>' +
        (() => { const u = unpaidOf(m, set); return '<tr><td>' + (u.n ? '<b style="color:var(--bad)">미납 ' + u.n + '명</b><div class="sub">' + u.names.map(esc).join(', ') + '</div>' : '<b style="color:var(--ok)">✓ 모두 납부</b>') + '</td><td class="r">' + (u.n ? '<b style="color:var(--bad)">' + won(u.amt) + '원</b>' : '') + '</td></tr>'; })() +
        '<tr><td class="sub">참고 · 원장 · 부원장 식대 (' + monL(prevYm(ym)) + '분) <small>계산에 안 들어가요</small></td><td class="r sub">' + won(C.staff) + '원</td></tr>'; })() + '</tbody></table></section>' +
    '<section class="card"><h2>③ 주간 정원 <span class="sub">Unit = 학생 1명이 하루 등원</span></h2><table class="kv"><tbody><tr><td>1층 교습소</td><td class="r">' + wkCap1 + ' Unit</td><td class="sub">평일 ' + set.cap1 * 5 + ' / 토 ' + set.cap1 + '</td></tr><tr><td>2층 공부방</td><td class="r">' + wkCap2 + ' Unit</td><td class="sub">평일 ' + set.cap2 * 5 + ' / 토 ' + set.cap2 + '</td></tr><tr><td>합계</td><td class="r">' + (wkCap1 + wkCap2) + ' Unit</td><td></td></tr><tr><td>1층 현재 주간 등원</td><td class="r"><b>' + C.wk + ' Unit</b></td><td class="sub">학생 ' + C.n + '명</td></tr><tr><td>1층 남은 자리 (주간)</td><td class="r"><b' + (wkCap1 - C.wk < 0 ? ' style="color:var(--bad)"' : '') + '>' + (wkCap1 - C.wk) + ' Unit</b></td><td></td></tr></tbody></table></section></div>';
  return head + table + sumCard + finMeals(m, set) + finSummary() + finSettings(set);
}
function finMeals(m, set) {
  // 가로형: 사람이 줄, 날짜가 칸 (한 달이 한 화면에)
  const ym = m.ym; const n = daysIn(ym); const people = ['원장', '부원장', ...(m.rows || []).map(r => r.name).filter(Boolean)];
  const has = (k, d) => ((m.meals || {})[k] || []).includes(d);
  const cnt = p => ((m.meals || {})[p] || []).length;
  const days = Array.from({ length: n }, (_, i) => { const d = i + 1; return { d, w: new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1, d).getDay() }; });
  const wc = w => w === 0 ? ' sun' : w === 6 ? ' sat' : '';
  const head = '<tr><th class="nm">이름</th>' + days.map(x => '<th class="cen' + wc(x.w) + '">' + x.d + '<br><small>' + WD[x.w] + '</small></th>').join('') + '<th class="cen">횟수</th><th class="r">금액</th></tr>';
  const body = people.map((p, i) => '<tr' + (i === 2 ? ' class="gap"' : '') + '><td class="nm"><b>' + esc(p) + '</b></td>' + days.map(x => '<td class="cen meal' + wc(x.w) + (has(p, x.d) ? ' on' : '') + '" data-a="meal" data-v="' + esc(p) + '|' + x.d + '">' + (has(p, x.d) ? '1' : '') + '</td>').join('') + '<td class="cen"><b>' + cnt(p) + '</b></td><td class="r">' + won(cnt(p) * set.meal) + '</td></tr>').join('');
  const dayTot = '<tr class="tot"><td class="nm"><b>그날 합계</b></td>' + days.map(x => { const k = people.filter(p => has(p, x.d)).length; return '<td class="cen' + wc(x.w) + '">' + (k || '') + '</td>'; }).join('') + '<td class="cen"><b>' + people.reduce((a, p) => a + cnt(p), 0) + '</b></td><td class="r"><b>' + won(people.reduce((a, p) => a + cnt(p), 0) * set.meal) + '</b></td></tr>';
  return '<section class="card scroll"><h2>④ 식대 출석표 <span class="sub">이번 달 먹은 날 → 다음 달 정산에 청구 · 칸을 누르면 1 ↔ 빈칸 · 1회 ' + won(set.meal) + '원</span></h2><div class="bar"><button class="btn sm ghost" data-a="mealAtt">등원 기록으로 채우기</button><span class="sub">앱 출결에서 그날 등원한 학생 칸에 1을 넣어요 (이미 있는 1은 그대로)</span></div>' +
    '<table class="mealt mealh"><thead>' + head + '</thead><tbody>' + body + dayTot + '</tbody></table></section>';
}
function finSummary() {
  const ms = finMonths().slice().reverse(); if (!ms.length) return '';
  const set = finSet(); const cs = ms.map(ym => [ym, calcMonth(D.fin[ym], set)]);
  const t = k => cs.reduce((a, [, c]) => a + c[k], 0);
  return '<section class="card"><h2>월별 요약</h2><table><thead><tr><th>월</th><th class="r">학생 수</th><th class="r">교습소 원비 수입</th><th class="r">할인</th><th class="r">식대 청구 (전월분)</th><th class="r">학부모 총 납부액</th><th class="r">원장단 식대 (전월분)</th></tr></thead><tbody>' +
    cs.map(([ym, c]) => '<tr><td><a href="#" data-a="finYm" data-v="' + ym + '">' + ymLabel(ym) + '</a></td><td class="r">' + c.n + '</td><td class="r">' + won(c.fee) + '</td><td class="r">' + won(c.disc) + '</td><td class="r">' + won(c.meal) + '</td><td class="r">' + won(c.total) + '</td><td class="r">' + won(c.staff) + '</td></tr>').join('') +
    '<tr class="tot"><td><b>합계</b></td><td></td><td class="r"><b>' + won(t('fee')) + '</b></td><td class="r"><b>' + won(t('disc')) + '</b></td><td class="r"><b>' + won(t('meal')) + '</b></td><td class="r"><b>' + won(t('total')) + '</b></td><td class="r"><b>' + won(t('staff')) + '</b></td></tr></tbody></table></section>';
}
function finSettings(set) {
  return '<section class="card"><h2>설정</h2><form id="finSetF" class="form"><div class="row2" style="grid-template-columns:repeat(3,minmax(0,1fr))"><label>식대 단가 (1회, 원)<input id="fsMeal" inputmode="numeric" value="' + set.meal + '"></label><label>1층 교습소 하루 최대 인원<input id="fsCap1" inputmode="numeric" value="' + set.cap1 + '"></label><label>2층 공부방 하루 최대 인원<input id="fsCap2" inputmode="numeric" value="' + set.cap2 + '"></label></div><div class="row2"><label>형제 할인 (정가의 %)<input id="fsSib" inputmode="numeric" value="' + set.sibPct + '"></label><label>장기수강 할인 (원)<input id="fsLong" inputmode="numeric" value="' + set.longAmt + '"></label></div><button class="btn" type="submit">설정 저장</button><p class="sub">식대 단가를 바꾸면 모든 달의 식대 금액이 새 단가로 다시 계산돼요 (기존 엑셀과 같은 방식).</p></form></section>';
}
// 학부모 납부 안내: 안내할 달(말일이면 다음 달)의 학생별 원비·식대·교재비와 납부 여부를 bills에 올려요 (원장님 기기만)
// 그 달 정산을 아직 안 만들었으면 '새 달 만들기'와 같은 방식(지난달 원비 복사)으로 계산만 해서 보여 줘요
let billT = null; const billSoon = () => { if (billT) return; billT = setTimeout(() => { billT = null; syncBills().catch(e => console.warn('bills', e)); }, 3000); };
async function syncBills() {
  if (!isOwnerMe() || !D.bills || !D.students.length || !finMonths().length) return;
  const ym = billYm(new Date());
  await writeBills({ setDoc, doc }, db, computeBills({ fin: D.fin, settings: D.finSet, students: D.students, ym }), D.bills);
}
function finNewMonth() {
  const ms = finMonths(); let ym;
  if (!ms.length) ym = ymOf(TODAY); else { const [y, mo] = ms[0].split('-').map(Number); ym = mo === 12 ? (y + 1) + '-01' : y + '-' + pad(mo + 1); }
  const pk = ms.find(k => ((D.fin[k] || {}).rows || []).length); const prev = pk ? D.fin[pk] : null; // 줄이 있는 가장 최근 달에서 복사 (식대만 먼저 저장된 빈 달은 건너뜀)
  // 지난달 학생·원비는 복사하되 납부 표시는 넘기지 않아요 (새 달은 미납으로 시작)
  const rows = prev ? clone(prev.rows).filter(r => { const s = r.sid ? stu(r.sid) : D.students.find(x => x.name === r.name); return !s || !s.left; }).map(unpaidRow) : D.students.filter(s => !s.left).slice(0, FIN_MAX).map(s => ({ name: s.name, sid: s.id, course: '', d: [0, 0, 0, 0, 0, 0], price: '', disc: '', extra: '', book: '', memo: '' }));
  return { ym, rows, meals: {} };
}


export { BOOK_URL, DAYS6, FIN_MAX, LOGIC, PAYK, STUCK, adoptRemote, autoDisc, billBooks, billOf, billSoon, blankRow, bookOf, bookText, byJoin, calcMonth, clone, dateOf, daysIn, enrollLead, finCur, finMonths, finNewMonth, finOpen, finSet, finT, finTouch, formBox, formOf, formSmsText, formUrl, isLong, leadDash, leadDelBtn, leadDelWhen, leadExpired, newTok, numOr, pFin, pLeads, won, ymLabel, ymOf };
