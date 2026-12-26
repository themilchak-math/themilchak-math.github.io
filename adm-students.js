// 더밀착수학 관리자 — 학생 관리(연락처·앱 연결·신규 신청) (admin.js에서 나눔, 공통 상태·도우미는 admin.js에서 가져옴)
import { arrayRemove, collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where, writeBatch } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { download } from './xlsx.js';
import { isMealDay, mealAte, mealCardHtml, mealDone, mealPeople } from './meal.js';
import { ADMIN_VERSION, D, DAY_CUT, DEF_COURSE, GRADES, TODAY, V, active, addMember, chip, db, esc, fmtD, fmtP, hm, isOwnerMe, joinRows, mPending, memCell, needsInvite, now, off, pushOn, render, thsOf } from './admin.js';
import { pSchool } from './adm-tests.js';
import { DAYS6, blankRow, byJoin, formOf } from './adm-lead.js';
import { pRoster } from './adm-roster.js';

/* ---------- 학생 관리 (연락처·앱 연결 / 학생명부 / 재학 학교 통합) ---------- */
/* ---------- 신규 등록 신청 (join.html) ---------- */
const JOIN_URL = 'https://themilchak-math.github.io/join.html';
const joinText = () => { const tn = (D.cfg && D.cfg.teacher) || '';
  return '[더밀착수학교습소] 입학 등록 안내\n\n안녕하세요, 더밀착수학교습소' + (tn ? ' 원장 ' + tn : '') + '입니다.\n저희 교습소와 함께해 주셔서 감사합니다.\n\n'
    + '아래 링크에서 입학신청서를 작성해 주세요. (약 3분)\n▶ ' + JOIN_URL + '\n\n'
    + '📝 적어 주실 내용\n· 학생 이름, 학교, 학년, 생년월일, 주소\n· 보호자 성함과 휴대폰\n· 수강 과정과 희망 요일\n· 운영 원칙·개인정보 동의 및 손가락 서명\n\n'
    + '신청서를 확인하고 등록이 완료되면, 출결·수업 기록·숙제를 확인하실 수 있는 교습소 앱 설치 안내를 보내 드릴게요.\n'
    + '궁금하신 점은 언제든 편하게 연락 주세요. 감사합니다.'; };
function applyCard(withLink) {
  const l = D.apply; if (!l.length && !withLink) return '';
  const dd = a => (a.days || []).map((x, i) => x ? DAYS6[i] : '').filter(Boolean).join('·') || '-';
  return '<section class="card' + (l.length ? ' hl' : '') + '"><h2>비대면 입학신청서 <span class="sub">' + (l.length ? l.length + '건 · [승인]을 누르면 학생 등록·앱 연결 번호·학생명부·정산 줄이 한 번에 만들어져요' : '교습소에 오지 않고 신청하실 때 보내는 링크예요 · 들어온 신청서는 [진단·상담]에 쌓이고 거기서 등록 처리해요') + '</span></h2>' +
    (l.length ? '<table><thead><tr><th>학생</th><th>학교·학년</th><th>생년월일</th><th>연락처</th><th>희망 요일</th><th>남긴 말</th><th></th></tr></thead><tbody>' + l.map(a => '<tr><td><b>' + esc(a.name) + '</b>' + (D.students.some(s => s.name === a.name) ? ' ' + chip('같은 이름 있음', 'warn') : '') + '</td><td>' + esc(a.school) + ' ' + esc(a.grade) + '</td><td>' + esc(a.birth || '-') + '</td><td class="sub">' + [['모', a.pMother], ['부', a.pFather], ['학생', a.pStudent]].filter(x => x[1]).map(x => x[0] + ' ' + fmtP(x[1])).join('<br>') + '</td><td>' + dd(a) + '</td><td class="sub" style="max-width:260px;white-space:normal">' + esc(a.memo || '') + '</td><td class="r" style="white-space:nowrap"><button class="btn sm" data-a="apOk" data-id="' + a.id + '">승인</button> <button class="btn sm ghost danger" data-a="apDel" data-id="' + a.id + '">삭제</button></td></tr>').join('') + '</tbody></table>' : '') +
    (withLink ? '<div class="bar" style="margin-top:8px"><input readonly value="' + JOIN_URL + '" style="flex:1;min-width:0"><button class="btn sm ghost" data-a="apCopy">안내 문구 복사</button></div><details style="margin-top:6px"><summary class="sub">복사되는 안내 문구 미리보기</summary><pre style="white-space:pre-wrap;font:inherit;background:var(--soft);padding:10px;border-radius:10px;margin:6px 0 0">' + esc(joinText()) + '</pre></details>' : '') + '</section>';
}
async function approveApply(a) {
  const ph = { student: a.pStudent || '', father: a.pFather || '', mother: a.pMother || '' };
  const b = writeBatch(db); const ref = doc(collection(db, 'students')); const sid = ref.id; const grade = GRADES.includes(a.grade) ? a.grade : '중1';
  b.set(ref, { name: a.name, grade, school: a.school || '', course: DEF_COURSE[grade], ts: now() });
  let auto = false; Object.entries(ph).forEach(([rel, p]) => { if (p) auto = addMember(b, sid, rel, p, a.name, grade) || auto; });
  const phones = {}; Object.entries(ph).forEach(([rel, p]) => { if (p) phones[rel] = p; });
  b.set(doc(db, 'sinfo', sid), { birth: a.birth || '', joined: TODAY, memo: a.memo ? (a._lead ? a.memo : '신청서: ' + a.memo) : '', phones, ...(a.extraInfo || {}) }, { merge: true });
  if (a._lead) { b.update(doc(db, 'leads', a._lead), { st: 'enrolled', sid, up: TODAY }); if (a._tok) b.update(doc(db, 'forms', a._tok), { st: 'closed', sid, up: Date.now() }); } else b.update(doc(db, 'apply', a.id), { st: 'ok', sid });
  await b.commit();
  // 이번 달 정산에 희망 요일로 줄 추가
  const ym = TODAY.slice(0, 7); const m = D.fin[ym];
  if (m && !(m.rows || []).some(r => r.sid === sid)) { const rows = [...(m.rows || []), { ...blankRow({ id: sid, name: a.name }), d: (a.days || [0, 0, 0, 0, 0, 0]).map(x => x ? 1 : 0), price: a.price ? String(a.price) : '', ...(a.paidFee ? { paidFee: a.paidFee } : {}) }]; await updateDoc(doc(db, 'fin', 'm_' + ym), { rows }); if (V.finEdit && V.finEdit.ym === ym) V.finEdit.rows = rows; }
  return { sid, auto };
}
function pPeople() {
  const v = V.stuV || 'list'; const noSc = active().filter(s => !s.school).length;
  const tabs = [['list', '연락처·앱 연결'], ['roster', '학생명부 (상세)'], ['school', '재학 학교' + (noSc ? ' · 미입력 ' + noSc : '')]];
  return '<h1>학생 관리 <span class="sub">재원 ' + active().length + '명' + (D.students.length - active().length ? ' · 퇴원 ' + (D.students.length - active().length) + '명' : '') + '</span></h1>' +
    '<div class="bar"><button class="btn" data-a="modal" data-v="stu">+ 학생 등록</button><button class="btn ghost" data-a="modal" data-v="bulk">여러 명 붙여넣기</button><span style="flex:1"></span><label class="btn ghost" style="cursor:pointer">엑셀 불러오기<input type="file" id="xlIn" accept=".xlsx" hidden></label> <button class="btn ghost" data-a="xlOut">엑셀로 내보내기</button></div>' +
    applyCard(false) + (mPending().length ? '<section class="card hl"><h2>가입 승인 대기</h2>' + joinRows() + '</section>' : '') +
    '<div class="bar" style="margin:4px 0 12px">' + tabs.map(([k, l]) => '<button class="btn sm ' + (v === k ? '' : 'ghost') + '" data-a="stuV" data-v="' + k + '">' + l + '</button>').join(' ') + '</div>' +
    (v === 'roster' ? pRoster() : v === 'school' ? pSchool() : pStudents());
}
// 퇴원 후 1년 지난 학생 = 개인정보 파기 대상
const ymdDot = d => d.replace(/-/g, '.');
const addYear = d => { const [y, m, dd] = d.split('-'); return (+y + 1) + '-' + m + '-' + dd; };
const isDue = s => !!(s.left && s.leftAt && addYear(s.leftAt) <= TODAY);
const dueList = () => D.students.filter(isDue);
const purgeAlert = () => isOwnerMe() && dueList().length ? '<section class="card hl"><h2>개인정보 파기 대상 ' + dueList().length + '명</h2><p class="sub" style="margin:0 0 8px">퇴원 후 1년이 지났어요: ' + dueList().map(s => esc(s.name)).join(', ') + ' · 학생 관리 → 퇴원한 학생에서 [정보 삭제]를 눌러 주세요.</p><button class="btn sm" data-a="goPurge">학생 관리로 가기</button></section>' : '';
// 백업 알림: 마지막 백업이 30일 넘으면 대시보드에 한 줄
const bkAlert = () => { if (!isOwnerMe()) return ''; const lb = (D.cfg && D.cfg.lastBackup) || ''; if (lb && lb >= off(-30)) return ''; return '<section class="card" style="padding:10px 16px;display:flex;align-items:center;gap:10px;flex-wrap:wrap"><b>💾 백업할 때예요</b><span class="sub" style="flex:1 1 180px">' + (lb ? '한 달에 한 번은 백업해 두세요' : '아직 한 번도 백업하지 않았어요') + '</span>' + bkBtn('지금 백업하기') + '</section>'; };
// 저녁 식대 확인 카드 (원장님 · 월~금). 오늘은 저녁 7시부터, 지난 날짜는 대시보드에서 날짜를 바꾸면 언제든 고칠 수 있어요
function mealCardAdm(day) {
  if (!isOwnerMe() || !isMealDay(day)) return ''; const isT = day === off(0); const h = hm();
  // 오늘만, 저녁 7시가 지나고, 그날 식대가 한 명도 입력 안 됐을 때만 (정산을 다 불러온 뒤에 판단 → 새로고침 때 깜빡이지 않게)
  if (!isT || !(h >= '19:00' || h < '0' + DAY_CUT + ':00') || !D.finLoaded || !D.attLoaded) return '';
  const people = mealPeople(D.students, D.att[day] || {}); const fin = D.fin[day.slice(0, 7)]; const done = mealDone(fin, day);
  if (done) return ''; // 저장했거나 식대 출석표에 입력된 날은 다시 안 띄움 (고칠 땐 정산 › 식대 출석표에서)
  if (people.length <= 2) return ''; // 학생이 아무도 안 온 날
  if (V.mealDay !== day) { V.mealDay = day; V.mealNo = new Set(done ? people.filter(p => !mealAte(fin, day, p.key)).map(p => p.key) : []); }
  return mealCardHtml({ day, people, no: V.mealNo, done, fin, attr: 'data-a', esc, fmtD, busy: V.mealBusy }).replace('<div class="card', '<section class="card').replace(/<\/div>$/, '</section>');
}
const BK_COLS = ['leads', 'calls', 'config', 'students', 'sinfo', 'members', 'users', 'staff', 'att', 'abs', 'reqs', 'extra', 'logs', 'hw', 'exams', 'notices', 'msgs', 'fin', 'apply', 'forms', 'push', 'sched', 'kiosk'];
// 출결 태블릿 연결: 태블릿(kiosk.html)이 연결 코드를 올리면 원장님이 승인 → config/main.kiosks에 계정 추가
const kDev = ua => { ua = ua || ''; const m = /;\s*([^;)]+?)\s+Build\//.exec(ua) || /\(([^;)]+);/.exec(ua); return (m ? m[1] : '기기') + (/Android/.test(ua) ? ' · 안드로이드' : /iPad|iPhone/.test(ua) ? ' · iOS' : /Windows/.test(ua) ? ' · 윈도우' : ''); };
function kioskCard() {
  if (!isOwnerMe()) return ''; const on = (D.cfg && D.cfg.kiosks) || []; const ks = D.kiosk || [];
  const live = ks.filter(k => on.includes(k.id)), wait = on.length ? [] : ks.filter(k => !on.includes(k.id) && Date.now() - (k.ts || 0) < 7 * 864e5);
  return '<section class="card"><h2>출결 태블릿 <span class="sub">입구 태블릿에서 등원·하원 누르고 휴대폰 뒤 4자리 입력</span></h2>' +
    '<p class="sub" style="margin:0 0 10px">' + (on.length ? '출결 태블릿은 <b>1대만</b> 연결돼요. 다른 기기로 바꾸려면 아래에서 <b>연결 해제</b>를 먼저 누르세요.' : '태블릿 크롬에서 <b>themilchak-math.github.io/kiosk.html</b> 을 열면 6자리 번호가 나와요. 그 번호가 아래에 보이면 <b>연결</b>을 누르세요. 출결 태블릿은 1대만 연결돼요.') + ' 태블릿 전용 계정은 출결 기록과 학생 이름·수업 일정만 볼 수 있어요.</p>' +
    (wait.length ? wait.map(k => '<div style="display:flex;align-items:center;gap:10px;padding:8px 12px;border:1.5px solid var(--pri);border-radius:10px;margin-bottom:6px"><b style="font-size:20px;letter-spacing:3px">' + esc(k.code) + '</b><span class="sub" style="flex:1">' + esc(kDev(k.ua)) + ' · ' + esc(new Date(k.ts).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })) + ' 요청</span><button class="btn sm" data-a="kOk" data-id="' + esc(k.id) + '">연결</button><button class="btn xs ghost" data-a="kDel" data-id="' + esc(k.id) + '">지우기</button></div>').join('') : '') +
    (live.length ? live.map(k => '<div style="display:flex;align-items:center;gap:10px;padding:8px 12px;border:1px solid var(--line);border-radius:10px;margin-bottom:6px">' + chip('연결됨', 'ok') + '<span style="flex:1">' + esc(kDev(k.ua)) + '</span><button class="btn xs ghost" data-a="kOff" data-id="' + esc(k.id) + '">' + (V.kOff === k.id ? '한 번 더 누르면 해제' : '연결 해제') + '</button></div>').join('') : (wait.length ? '' : '<p class="sub" style="margin:0">연결된 태블릿이 없어요</p>')) +
    '</section>';
}
// 백업: Firestore backups 컬렉션에 저장 (문서 1MB 제한 → 25만 자씩 나눠 저장), 최근 6개만 보관
const BK_KEEP = 6, BK_CHUNK = 250000;
async function backupAll() {
  const out = { app: '더밀착수학', ver: ADMIN_VERSION, at: new Date().toISOString(), data: {} };
  for (const c of BK_COLS) {
    V.bkBusy = '저장 중… ' + c; render();
    if (c === 'config') { out.data.config = {}; for (const id of ['main', 'hid', 'qr']) { const d = await getDoc(doc(db, 'config', id)); if (d.exists()) out.data.config[id] = d.data(); } continue; }
    try { const s = await getDocs(collection(db, c)); out.data[c] = Object.fromEntries(s.docs.filter(d => !(c === 'fin' && d.id === 'bankKey')).map(d => [d.id, d.data()])); } // 문제은행 접근 키(fin/bankKey)는 백업에 넣지 않아요
    catch (e) { throw new Error(c + ' 읽기 실패 (' + (e.code || e.message) + ')'); }
  }
  const n = Object.values(out.data).reduce((k, o) => k + Object.keys(o).length, 0);
  const txt = JSON.stringify(out); const parts = Math.ceil(txt.length / BK_CHUNK) || 1;
  const id = 'b_' + out.at.replace(/[-:]/g, '').slice(0, 15);
  V.bkBusy = '저장 중… 업로드'; render();
  for (let i = 0; i < parts; i++) await setDoc(doc(db, 'backups', id + '_p' + i), { s: txt.slice(i * BK_CHUNK, (i + 1) * BK_CHUNK) });
  await setDoc(doc(db, 'backups', id), { at: out.at, day: TODAY, n, parts, size: txt.length, ver: ADMIN_VERSION, head: true });
  const at = out.at;
  await setDoc(doc(db, 'config', 'main'), { lastBackup: TODAY, lastBackupAt: at }, { merge: true });
  if (D.cfg) { D.cfg.lastBackup = TODAY; D.cfg.lastBackupAt = at; }
  // 오래된 백업 정리
  try {
    const all = await getDocs(collection(db, 'backups')); const heads = all.docs.filter(d => d.data().head).map(d => d.id).sort().reverse();
    const drop = new Set(heads.slice(BK_KEEP));
    for (const d of all.docs) { const base = d.id.replace(/_p\d+$/, ''); if (drop.has(base)) await deleteDoc(doc(db, 'backups', d.id)); }
  } catch (e) {}
  return n;
}
// 저장된 최신 백업을 파일로 내려받기
async function backupDownload() {
  const all = await getDocs(collection(db, 'backups')); const heads = all.docs.filter(d => d.data().head).sort((a, b) => b.id.localeCompare(a.id));
  if (!heads.length) throw new Error('저장된 백업이 없어요');
  const h = heads[0], m = h.data(); let txt = '';
  for (let i = 0; i < m.parts; i++) { const p = all.docs.find(d => d.id === h.id + '_p' + i); if (!p) throw new Error('백업 조각이 빠졌어요'); txt += p.data().s; }
  download(new Blob([txt], { type: 'application/json' }), '더밀착수학_백업_' + m.day + '.json');
}
const bkWhen = () => { const c = D.cfg || {}; if (c.lastBackupAt) { const d = new Date(c.lastBackupAt); const ymd = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); return fmtD(ymd) + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); } return c.lastBackup ? fmtD(c.lastBackup) : ''; };
const bkBtn = (label) => '<span style="display:inline-flex;align-items:center;gap:8px;flex-wrap:wrap"><button class="btn' + (label ? ' sm' : '') + '" data-a="backup"' + (V.bkBusy ? ' disabled' : '') + '>' + (V.bkBusy ? esc(V.bkBusy) : (label || '💾 지금 백업하기')) + '</button><small class="sub" style="font-size:11.5px">' + (bkWhen() ? '최근 백업 ' + esc(bkWhen()) : '백업 기록 없음') + '</small></span>';
// 퇴원생 개인정보 영구 삭제 (정산 기록은 남김)
async function purgeStudent(sid) {
  const refs = [];
  for (const c of ['att', 'abs', 'logs', 'hw', 'reqs', 'msgs', 'members', 'calls', 'leads', 'forms']) { const s = await getDocs(query(collection(db, c), where('sid', '==', sid))); s.docs.forEach(d => { refs.push(doc(db, c, d.id)); if (c === 'leads' && d.data().share) refs.push(doc(db, 'shares', d.data().share)); if (c === 'leads' && d.data().sharePend && d.data().sharePend !== d.data().share) refs.push(doc(db, 'shares', d.data().sharePend)); }); }
  ['student', 'parent', 'father', 'mother'].forEach(r => refs.push(doc(db, 'push', sid + '|' + r)));
  refs.push(doc(db, 'sinfo', sid), doc(db, 'sched', sid)); ['student', 'parent', 'father', 'mother'].forEach(r => refs.push(doc(db, 'typing', sid + '|' + r)));
  const ms = D.members.filter(m => m.sid === sid && m.uid);
  for (let i = 0; i < refs.length; i += 400) { const b = writeBatch(db); refs.slice(i, i + 400).forEach(r => b.delete(r)); await b.commit(); }
  const b = writeBatch(db);
  ms.forEach(m => b.set(doc(db, 'users', m.uid), { sids: arrayRemove(sid), ths: arrayRemove(...thsOf(sid, m.rel)) }, { merge: true }));
  Object.entries(D.extra).forEach(([d, x]) => { if ((x.sids || []).includes(sid)) b.set(doc(db, 'extra', d), { sids: arrayRemove(sid) }, { merge: true }); });
  b.delete(doc(db, 'students', sid)); await b.commit();
  return refs.length;
}
// 등록한 학생의 상담 서류(학생·학부모 설문, 입학신청서, 결과 브리핑)를 언제든 다시 보기
const leadOfStu = sid => (D.leads || []).filter(l => l.sid === sid && l.tok).sort((a, b) => (b.up || '').localeCompare(a.up || ''))[0];
const docLinks = (l, cls) => { const f = formOf(l); if (!f) return ''; const b = (q, t) => '<a class="btn ' + cls + ' ghost" target="_blank" href="./brief.html?id=' + l.id + q + '">' + t + '</a>';
  return [(f.student || f.parent) && f.st !== 'remote' ? b('', '📊 결과 브리핑') : '', f.student || f.parent ? b('&doc=all', '📝 설문 답변') : '', f.apply ? b('&doc=apply', '🖨 입학신청서') : ''].filter(Boolean).join(' '); };
const docsBtn = sid => { const l = leadOfStu(sid); return l && formOf(l) ? '<a class="btn xs ghost" target="_blank" href="./brief.html?id=' + l.id + (formOf(l).apply ? '&doc=apply' : '') + '" title="입학 서류·설문·결과 브리핑 다시 보기">📁 서류</a> ' : ''; };
function pStudents() {
  const left = D.students.filter(s => s.left);
  const offs = D.push ? D.members.filter(m => pushOn(m) === false && active().some(s => s.id === m.sid)) : [];
  return '' +
    (offs.length ? '<p class="sub" style="margin:-4px 0 10px;color:var(--warn)">🔕 가입은 했지만 알림을 안 켠 사람 ' + new Set(offs.map(m => m.phone)).size + '명 · 앱 첫 화면의 [알림 받기]를 한 번 눌러 달라고 안내해 주세요</p>' : '') +
    '<section class="card"><table class="stu"><thead><tr><th>이름</th><th>학년</th><th>학교</th><th>현재 과정</th><th>학생</th><th>아버님</th><th>어머님</th><th></th></tr></thead><tbody>' +
    (active().length ? [...active()].sort(byJoin).map(s => '<tr><td><b>' + esc(s.name) + '</b></td><td>' + esc(s.grade) + '</td><td>' + (s.school ? esc(s.school) : '<span class="sub">-</span>') + '</td><td>' + esc(s.course) + '</td><td>' + memCell(s, 'student') + '</td><td>' + memCell(s, 'father') + '</td><td>' + memCell(s, 'mother') + '</td><td class="r">' + (D.members.some(m => m.sid === s.id && needsInvite(m)) ? '<button class="btn xs" data-a="invite" data-id="' + s.id + '">안내 문자</button> ' : '') + docsBtn(s.id) + '<button class="btn xs ghost" data-a="modal" data-v="stu" data-id="' + s.id + '">수정</button></td></tr>').join('') : '<tr><td colspan="8" class="empty">아직 등록된 학생이 없어요</td></tr>') +
    '</tbody></table></section>' +
    (left.length ? '<details class="card"' + (V.openLeft ? ' open' : '') + '><summary>퇴원한 학생 ' + left.length + '명' + (dueList().length ? ' · <b style="color:var(--acc)">정보 파기 대상 ' + dueList().length + '명</b>' : '') + '</summary><p class="sub" style="margin:8px 0">개인정보 처리방침에 따라 <b>퇴원 후 1년</b>이 지나면 정보를 지워요. 정산 기록(교습비)은 세금 신고용으로 남아요.</p><table><tbody>' + left.map(s => { const due = isDue(s); return '<tr><td><b>' + esc(s.name) + '</b></td><td>' + esc(s.grade) + '</td><td>' + (s.leftAt ? '퇴원 ' + ymdDot(s.leftAt) : '<span class="sub">퇴원일 기록 없음</span>') + (due ? ' ' + chip('파기 대상', 'bad') : s.leftAt ? ' <span class="sub">(' + ymdDot(addYear(s.leftAt)) + '부터 파기)</span>' : '') + '</td><td class="r" style="white-space:nowrap"><button class="btn xs ghost" data-a="rejoin" data-id="' + s.id + '">복귀</button> <button class="btn xs ghost danger" data-a="purge" data-id="' + s.id + '">' + (V.confirmPurge === s.id ? '한 번 더 누르면 영구 삭제' : '정보 삭제') + '</button></td></tr>'; }).join('') + '</tbody></table></details>' : '') +
    '';
}


export { addYear, applyCard, approveApply, backupAll, backupDownload, bkAlert, bkBtn, bkWhen, docLinks, joinText, kioskCard, mealCardAdm, pPeople, purgeAlert, purgeStudent };
