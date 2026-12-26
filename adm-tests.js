// 더밀착수학 관리자 — 평가 결과·학교별 시험기간·재학 학교 (admin.js에서 나눔, 공통 상태·도우미는 admin.js에서 가져옴)
import { BY_SUBJ, CUR, GROUPS, defCourse, isAct, subjOf } from './subjects.js';
import { HW_GRADES, hwPhotosHtml, hwStats, hwStatsHtml, resHtml } from './hwphoto.js';
import { RANGE_TAGS, TEST_KINDS, numPick, retriesOf, scoreOf, testsHtml, testsNotice } from './tests.js';
import { addDoc, collection } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { buildItems, calHtml } from './calendar.js';
import { D, TODAY, TSUBJS, V, active, chip, courseOpts, db, esc, fmtD, hwChip, isOwnerMe, off, push, render, sortLogs, stu, sysP, tip, unitsOf } from './admin.js';
import { defaultsFor, opt } from './adm-abs.js';

/* ---------- 평가·문제 결과 (단원평가·시험범위평가·모의고사·오늘 푼 문제) → 학부모·학생 앱 학습기록에 보여요 ---------- */
// 평가 결과 저장 + 학부모 알림: 하원할 때 수업 내용과 따로 한 번에. 이미 하원했거나 지난 날짜면 지금 보내요
async function saveTest(t) {
  const ref = await addDoc(collection(db, 'tests'), t); const nm = (stu(t.sid) || {}).name || '';
  const r0 = (D.att[t.date] || {})[t.sid]; const later = t.date === off(0) && !!r0 && r0.st !== '결석' && !r0.out; // 오늘 와 있고 아직 하원 전일 때만 하원까지 보류
  if (!later && D.cfg && D.cfg.autoNotify !== false) { const tx = testsNotice([Object.assign({ id: ref.id }, t)], nm, D.tests).replace(' 오늘 평가 결과예요', ' ' + fmtD(t.date) + ' 평가 결과예요'); push([t.sid + '|parent'], tx); await sysP(t.sid, tx).catch(() => { }); }
  return { nm, later, id: ref.id };
}

// 입력 상태: V.tf = { sid, subj, course, units[], kind, v{} } · 학생을 버튼으로 고르면 그 학생이 배우는 과목만 버튼으로 나와요
// 과목이 여러 개인 학생은 오늘 수업 기록이 있을 때만 그 과목으로 미리 골라 두고, 아니면 직접 고르게 해요 (잘못 들어가는 것 방지)
function tfState() {
  const f = V.tf || (V.tf = { sid: '', subj: '', course: '', units: [], kind: '', v: {} });
  if (!f.v) f.v = {};
  if (!f.subj) { f.course = ''; return f; }
  if (!f.course || !CUR[f.course] || !Object.keys(BY_SUBJ[f.subj] || {}).includes(f.course)) { const s = stu(f.sid); let c = s ? defaultsFor(s, f.subj).course : null; if (!c || !CUR[c] || !Object.keys(BY_SUBJ[f.subj] || {}).includes(c)) c = s ? defCourse(s.grade, f.subj) : null; if (!c || !CUR[c]) c = (GROUPS[f.subj] || GROUPS.수학)[0][1][0]; f.course = c; f.units = []; }
  return f;
}
// 그 학생이 실제로 배우는 과목 (수업 기록·평가 기록에 나온 과목, 많이 한 순)
function subjsOfStu(sid) {
  const n = {}; D.logs.forEach(l => { if (l.sid === sid && !isAct(l)) { const j = subjOf(l); if (TSUBJS.includes(j)) n[j] = (n[j] || 0) + 1; } });
  D.tests.forEach(t => { if (t.sid === sid && TSUBJS.includes(t.subj)) n[t.subj] = (n[t.subj] || 0) + 1; });
  const l = Object.keys(n).sort((a, b) => n[b] - n[a]); return l.length ? l : ['수학'];
}
// 칸에 적어 둔 값(날짜·문제 수·범위·메모)은 버튼을 눌러 화면이 다시 그려져도 남아 있게
// 1→2→3→4 순서대로 빠짐없이: 아직 안 한 것 (앞 단계가 비어 있으면 뒤 단계는 묻지 않아요)
// g: 칸 값 읽기 (화면을 그릴 땐 저장해 둔 값, 그 뒤엔 실제 입력칸)
function tfMissing(g) {
  const f = tfState(); const m = [];
  if (!f.sid) return ['① 학생'];
  if (!f.subj) return ['② 과목'];
  if (!f.kind) m.push('③ 종류'); if (!f.units.length && !String(g('tT') || '').trim()) m.push('③ 단원(또는 범위 직접 입력)');
  if (m.length) return m;
  if (!g('tN')) m.push('④ 전체 문제 수'); if (String(g('tW') ?? '') === '') m.push('④ 틀린 개수');
  return m;
}
const tfDom = x => (document.getElementById(x) || {}).value || '';
// 범위 직접 입력·문제 수를 고를 때마다 4단계 잠금과 저장 버튼을 바로 바꿔요
function tfLive() {
  if (!document.getElementById('tN')) return; const m = tfMissing(tfDom); const s4 = document.querySelector('.tstep[data-n="4"]'); const lock4 = m.some(x => /^[①②③]/.test(x));
  if (s4) { s4.classList.toggle('lock', lock4); const n = s4.querySelector('.tsn'); if (n) { n.classList.toggle('ok', !m.length); n.textContent = m.length ? '4' : '✓'; } }
  const s3 = document.querySelector('.tstep[data-n="3"] .tsn'); if (s3 && !m.some(x => /^[①②]/.test(x))) { const ok = !m.some(x => /^③/.test(x)); s3.classList.toggle('ok', ok); s3.textContent = ok ? '✓' : '3'; }
  const b = document.querySelector('[data-a=testSave]'); if (b) b.disabled = !!m.length; const w = document.getElementById('tMiss'); if (w) { w.textContent = m.length ? '아직 안 한 것: ' + m.join(' · ') : ''; }
}
function tfKeep() { const f = tfState(); ['tD', 'tN', 'tW', 'tT', 'tM'].forEach(x => { const el = document.getElementById(x); if (el) f.v[x] = el.value; }); }
function tfPickStu(sid, day) {
  const f = tfState(); f.sid = sid; f.units = []; f.course = '';
  const ss = subjsOfStu(sid); const today = D.logs.filter(l => l.sid === sid && l.date === day && !isAct(l)).map(subjOf).filter(j => TSUBJS.includes(j));
  f.subj = ss.length === 1 ? ss[0] : (today.length === 1 ? today[0] : ''); tfState();
}
function testCard(day) {
  const f = tfState(); const att = D.att[day] || {}; const st = active(); const came = st.filter(x => att[x.id] && att[x.id].st !== '결석');
  const s = stu(f.sid); const fv = f.v || {};
  const doneN = sid => D.tests.filter(t => t.sid === sid && t.date === (fv.tD || day) && !t.of).length;
  const stuBtn = x => { const on = x.id === f.sid, n = doneN(x.id); return '<button class="tsb' + (on ? ' on' : '') + '" data-a="tfS" data-id="' + x.id + '">' + esc(x.name) + '<small>' + esc(x.grade || '') + '</small>' + (n ? '<i>✓' + n + '</i>' : '') + '</button>'; };
  const others = st.filter(x => !came.includes(x));
  const stuRow = (came.length ? came.map(stuBtn).join('') : '<span class="sub" style="font-size:13px">' + (day === TODAY ? '오늘' : '이 날') + ' 등원한 학생이 없어요</span>') +
    '<select data-tfo style="width:auto;font-size:13px"><option value="">' + (came.length ? '다른 학생…' : '학생 고르기…') + '</option>' + others.map(x => '<option value="' + x.id + '"' + (x.id === f.sid ? ' selected' : '') + '>' + esc(x.name) + ' (' + esc(x.grade) + ')</option>').join('') + '</select>';
  const ss = s ? subjsOfStu(s.id) : [];
  const subjRow = !s ? '<span class="sub" style="font-size:13px">먼저 학생을 골라 주세요</span>' :
    ss.map(j => '<button class="tsb' + (j === f.subj ? ' on' : '') + '" data-a="tfJ" data-v="' + esc(j) + '">' + esc(j) + '</button>').join('') +
    '<select data-tfk="J" style="width:auto;font-size:13px"><option value="">다른 과목…</option>' + TSUBJS.filter(j => !ss.includes(j)).map(j => opt(j, f.subj)).join('') + '</select>' +
    (f.subj ? '<select data-tfk="C" style="width:auto">' + courseOpts(f.subj, f.course) + '</select>' : '<b style="color:#c62828;font-size:13px">← 과목을 골라 주세요</b>');
  const us = f.subj ? (f.sid ? unitsOf(f.sid, f.course) : (CUR[f.course] || [])) : [];
  const unitRow = !f.subj ? '<span class="sub" style="font-size:13px">과목을 고르면 단원이 나와요</span>' :
    RANGE_TAGS.map(u => { const on = f.units.includes(u); return '<button class="btn xs" style="' + (on ? 'background:#7a3fd1' : 'background:#f3edff;color:#7a3fd1') + '" data-a="tfU" data-v="' + esc(u) + '">' + (on ? '✓ ' : '📝 ') + esc(u) + '</button>'; }).join('') + '<span style="width:1px;background:var(--line);margin:0 2px"></span>' +
    us.map(u => { const on = f.units.includes(u); return '<button class="btn xs ' + (on ? '' : 'ghost') + '" data-a="tfU" data-v="' + esc(u) + '">' + (on ? '✓ ' : '') + esc(u) + '</button>'; }).join('');
  const kindRow = '<div class="seg">' + TEST_KINDS.map(k => '<button class="' + (k === f.kind ? 'on' : '') + '" data-a="tfK" data-v="' + esc(k) + '">' + esc(k) + '</button>').join('') + '</div>';
  const lbl = 'display:flex;align-items:center;gap:4px;font-size:13px;font-weight:600';
  const miss = tfMissing(x => fv[x]); const has = re => miss.some(x => re.test(x));
  const step = (n, t, body, ok, lock) => '<div class="tstep' + (lock ? ' lock' : '') + '" data-n="' + n + '"><div class="tsn' + (ok ? ' ok' : '') + '">' + (ok ? '✓' : n) + '</div><div class="tsl">' + t + (lock ? '<small>' + (n - 1) + '번 먼저</small>' : '') + '</div><div class="tsc">' + body + '</div></div>';
  // 저장 전 확인 줄: 누구·무슨 과목인지 크게
  const who = s ? '<b style="font-size:16px">' + esc(s.name) + '</b> <span class="sub">' + esc(s.grade || '') + '</span>' + (f.subj ? ' · <b style="color:var(--pri)">' + esc(f.subj) + '</b>' + (f.course && f.course !== f.subj ? ' <span class="sub">' + esc(f.course) + '</span>' : '') : ' · <b style="color:#c62828">과목 미선택</b>') + (f.kind ? ' · ' + esc(f.kind) : '') + (f.units.length ? ' · ' + esc(f.units.join(', ')) : '') : '<b style="color:#c62828">학생을 골라 주세요</b>';
  // 아래 목록: 기본은 그날 결과 · 보기 방식(최신순/학생별/과목별/점수 낮은 순)
  const recent = V.testPast ? D.tests.filter(t => t.date >= off(-30)) : D.tests.filter(t => t.date === day);
  const sort = V.testSort || 'new'; const nm = sid => (stu(sid) || { name: '?' }).name;
  const ho = { esc, fmtD, del: 'data-a', arm: V.testArm, reOpen: V.reOpen, edit: true, edOpen: V.testEd, newFirst: true, pick: true, name: nm };
  let listHtml = '';
  if (recent.length) {
    if (sort === 'stu' || sort === 'subj') {
      const key = t => { const top = t.of ? (recent.find(x => x.id === t.of) || t) : t; return sort === 'stu' ? nm(top.sid) : (top.subj || '수학'); };
      const g = {}; recent.forEach(t => (g[key(t)] = g[key(t)] || []).push(t));
      // 묶음 제목만 보이고, 눌러야 펼쳐져요 (V.testOpen) · 제목에 건수·평균 정답률·가장 낮은 점수·남은 오답
      const op = V.testOpen || (V.testOpen = {});
      listHtml = Object.keys(g).sort((a, b) => a.localeCompare(b, 'ko')).map(k => {
        const main = g[k].filter(t => !t.of); const sc = main.map(scoreOf); const avg = sc.length ? Math.round(sc.reduce((a, x) => a + x.pct, 0) / sc.length) : 0; const low = sc.length ? Math.min(...sc.map(x => x.pct)) : 0;
        const left = main.reduce((a, t) => { const rs = retriesOf(g[k], t.id); const last = rs.length ? rs[rs.length - 1] : t; return a + (+last.wrong || 0); }, 0); const on = !!op[sort + k];
        const cl = avg >= 90 ? '#1a7f4b' : avg >= 75 ? '#2b54d6' : avg >= 60 ? '#b06d00' : '#c62828';
        return '<button class="tgh tgb' + (on ? ' on' : '') + '" data-a="testGrp" data-v="' + esc(sort + k) + '"><span class="tga">' + (on ? '▾' : '▸') + '</span><b>' + esc(k) + '</b><span class="sub">' + main.length + '건</span>' +
          '<span class="tgs">평균 <b style="color:' + cl + '">' + avg + '%</b>' + (main.length > 1 ? ' · 최저 ' + low + '%' : '') + ' · ' + (left ? '<b style="color:#c62828">남은 오답 ' + left + '개</b>' : '<b style="color:#1a7f4b">오답 다 해결 ✓</b>') + '</span></button>' +
          (on ? '<div class="tgbody">' + testsHtml(g[k], Object.assign({}, ho, sort === 'stu' ? { name: null } : {})) + '</div>' : '');
      }).join('') + '<div style="margin-top:6px"><button class="btn xs ghost" data-a="testGrpAll" data-v="1">모두 펼치기</button> <button class="btn xs ghost" data-a="testGrpAll" data-v="">모두 접기</button></div>';
    } else listHtml = testsHtml(recent, Object.assign({}, ho, sort === 'low' ? { order: 'pct' } : {}));
  }
  const sortSeg = '<div class="seg" style="margin-left:auto">' + [['new', '최신순'], ['stu', '학생별'], ['subj', '과목별'], ['low', '점수 낮은 순']].map(([k, t]) => '<button class="' + (k === sort ? 'on' : '') + '" data-a="testSort" data-v="' + k + '">' + t + '</button>').join('') + '</div>';
  return '<section class="card"><h2>평가·문제 결과' + tip('① 학생 → ② 과목 → ③ 종류·단원 → ④ 문제 수 순서로 고르고 저장해요. 학생은 그날 등원한 학생이 버튼으로 나오고(✓숫자는 이미 넣은 결과 수), 과목은 그 학생이 배우는 과목만 나와요. 저장하면 학생 선택이 풀려서 다음 학생을 새로 고르게 돼요. 학부모님께 알림이 가고 앱 학습기록에 보여요.') + '</h2>' +
    '<div class="tform">' +
    step(1, '학생', stuRow, !!s) +
    step(2, '과목', subjRow, !!(s && f.subj), !s) +
    step(3, '종류·단원', kindRow + '<div class="ck" style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px">' + unitRow + '</div><input id="tT" maxlength="40" value="' + esc(fv.tT || '') + '" placeholder="단원을 안 골랐으면 범위를 직접 적어 주세요 예: 2학기 중간고사 범위, 3월 모의고사" style="margin-top:8px">', !has(/^[①②③]/), !(s && f.subj)) +
    step(4, '결과', '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><label style="' + lbl + '">전체' + numPick('tN', 1, fv.tN || '', 'tW') + '문제</label><label style="' + lbl + ';color:#c62828">틀림' + numPick('tW', 0, fv.tW || '', '', +fv.tN || 50) + '개</label><label style="' + lbl + '">날짜<input type="date" id="tD" value="' + esc(fv.tD || day) + '" style="width:auto"></label></div><input id="tM" maxlength="200" value="' + esc(fv.tM || '') + '" placeholder="메모 (선택 · 학부모님도 봐요) 예: 서술형 감점, 계산 실수 주의" style="margin-top:8px">', !miss.length, has(/^[①②③]/)) +
    '<div class="tsave"><div>' + who + '<div id="tMiss" style="color:#c62828;font-size:13px;font-weight:600;margin-top:3px">' + (miss.length && s && f.subj ? '아직 안 한 것: ' + esc(miss.join(' · ')) : '') + '</div></div><button class="btn" data-a="testSave"' + (miss.length ? ' disabled' : '') + '>저장</button></div></div>' +
    '<div style="display:flex;align-items:center;gap:8px;margin:14px 0 0;flex-wrap:wrap"><p class="sub" style="margin:0">' + (V.testPast ? '최근 30일' : (day === off(0) ? '오늘' : fmtD(day)) + ' 입력한 결과') + (recent.filter(t => !t.of).length ? ' ' + recent.filter(t => !t.of).length + '건' : '') + '</p><button class="btn xs ghost" data-a="testPast">' + (V.testPast ? '오늘 것만 보기' : '지난 30일 보기') + '</button>' + (recent.length ? sortSeg : '') + '</div>' +
    (recent.length ? listHtml : '<p class="empty" style="margin:6px 0 0">' + (V.testPast ? '최근 30일' : day === off(0) ? '오늘' : '이 날') + ' 입력한 결과가 없어요</p>') + '</section>';
}

function recentLogs() {
  const l = sortLogs(D.logs).reverse().slice(0, 30);
  if (!l.length) return '<p class="empty">기록이 없어요</p>';
  return '<table><thead><tr><th>날짜</th><th>학생</th><th>과목</th><th>과정</th><th>단원</th><th>개념</th><th>문제</th><th>메모</th><th>공유</th><th></th></tr></thead><tbody>' + l.map(x => { const s = stu(x.sid); return '<tr><td>' + fmtD(x.date) + '</td><td>' + esc(s ? s.name : '?') + '</td><td>' + esc(subjOf(x)) + '</td><td>' + esc(x.course) + '</td><td>' + esc(x.unit) + (x.w && x.w < 100 ? ' <span class="sub">(' + x.w + '%)</span>' : '') + '</td><td>' + x.c + '%</td><td>' + x.p + '%</td><td>' + esc(x.cm || '') + '</td><td><button class="btn xs ghost" data-a="togSh" data-id="' + x.id + '">' + (x.sh ? '공유 중' : '비공개') + '</button></td><td class="r"><button class="btn xs ghost danger" data-a="delLog" data-id="' + x.id + '">삭제</button></td></tr>'; }).join('') + '</tbody></table>';
}

function hwTable(list) {
  if (!list.length) return '<p class="empty">숙제가 없어요</p>';
  return '<table><thead><tr><th>학생</th><th>숙제</th><th>범위</th><th>마감</th><th>상태</th><th>학생 메모 · 제출 사진</th><th></th></tr></thead><tbody>' + list.map(h => { const s = stu(h.sid); return '<tr><td><b>' + esc(s ? s.name : '?') + '</b></td><td>' + esc(h.title) + '</td><td>' + esc(h.range) + '</td><td>' + fmtD(h.due) + '</td><td>' + hwChip(h) + (h.redoN ? ' <span class="sub">' + (h.redoN + 1) + '번째</span>' : '') + '</td><td>' + esc(h.note || '') + (h.redo && h.st === 'todo' ? '<div class="sub" style="color:var(--bad)">↩ ' + esc(h.redo.c || '다시 제출 요청') + '</div>' : '') + (h.st === 'done' ? hwPhotosHtml(h, esc) : '') + resHtml(h, esc) +
    (V.hwChk === h.id ? '<div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap;align-items:center">' + HW_GRADES.map(([k, l, e]) => '<button class="btn xs' + ((V.hwG || 'good') === k ? '' : ' ghost') + '" data-a="hwG" data-v="' + k + '">' + e + ' ' + l + '</button>').join('') + '<input id="hwW" type="number" min="0" max="99" placeholder="틀린 수" style="width:80px"><input id="hwC" placeholder="한 줄 코멘트 (선택)" style="flex:1;min-width:160px"><button class="btn xs" data-a="hwCheck" data-id="' + h.id + '">확인 완료</button><button class="btn xs ghost" data-a="hwChkX">취소</button></div>' : '') +
    (V.hwRedo === h.id ? '<div style="display:flex;gap:6px;margin-top:6px"><input id="hwRc" placeholder="학생에게 남길 말 (예: 3, 7번 풀이 과정 써서)" style="flex:1"><button class="btn xs" data-a="hwRedoGo" data-id="' + h.id + '">요청</button><button class="btn xs ghost" data-a="hwRedoX">취소</button></div>' : '') +
    '</td><td class="r">' + (h.st === 'done' ? '<button class="btn xs" data-a="hwChk" data-id="' + h.id + '">확인</button> <button class="btn xs ghost" data-a="hwRedo" data-id="' + h.id + '">다시 제출</button> ' : h.st === 'todo' ? '<button class="btn xs ghost" data-a="hwChk" data-id="' + h.id + '" title="사진 없이 공책·프린트를 직접 받았을 때">직접 받음 · 확인</button> ' : '') + '<button class="btn xs ghost danger" data-a="hwDel" data-id="' + h.id + '">삭제</button></td></tr>'; }).join('') + '</tbody></table>';
}
function pHw() {
  // 확인 완료(checked)된 숙제는 [완료된 숙제 보기]를 눌러야 보여요
  const f = V.hwF; const all = D.hw.filter(h => f === 'all' || h.sid === f); const doneN = all.filter(h => h.st === 'checked').length; const list = all.filter(h => V.hwShowDone || h.st !== 'checked').sort((a, b) => (a.st === 'checked') - (b.st === 'checked') || (a.due > b.due ? 1 : -1));
  return '<h1>숙제</h1><section class="card"><h2>숙제 내기</h2><form id="hwF" class="form"><div class="ck">' + active().map(s => '<label><input type="checkbox" name="hwS" value="' + s.id + '"> ' + esc(s.name) + '</label>').join('') + '</div><div class="row3"><input id="hwT" placeholder="숙제 제목 (예: 쎈 B단계 유형 3)"><input id="hwR" placeholder="범위 (예: p.40~45 짝수)"><input type="date" id="hwD" value="' + off(2) + '"><button class="btn" type="submit">숙제 내기</button></div></form></section>' +
    '<section class="card"><div class="bar"><b>숙제 목록</b><select id="hwFilter">' + opt('all', f, '전체 학생') + active().map(s => opt(s.id, f, s.name)).join('') + '</select>' + (isOwnerMe() ? '<label class="sw" style="margin-left:auto"><input type="checkbox" id="hwLateN"' + (D.cfg && D.cfg.hwLate === false ? '' : ' checked') + '> 기한 지나면 학부모님께 알림</label>' : '') + '</div>' + (list.length ? hwTable(list) : '<p class="empty">' + (doneN ? '확인할 숙제가 없어요' : '숙제가 없어요') + '</p>') + (doneN ? '<div style="text-align:center;margin-top:10px"><button class="btn sm ghost" data-a="hwShowDone">' + (V.hwShowDone ? '완료된 숙제 숨기기' : '완료된 숙제 ' + doneN + '개 보기') + '</button></div>' : '') +
    '<p class="sub" style="margin:10px 0 0">📚 기한 전날 저녁 8시 반에 학생에게 "내일까지 숙제" 알림이 가요.' + (D.cfg && D.cfg.hwLate === false ? '' : ' 기한이 지나도 안 내면 다음 날 저녁 학부모님께도 한 번 알려요.') + '</p></section>' +
    (() => { const ym = V.hwStM || TODAY.slice(0, 7); const [y, m] = ym.split('-').map(Number); return '<section class="card"><div class="bar"><b>숙제 성실도</b><button class="btn xs ghost" data-a="hwStM" data-v="-1">‹</button><b class="mon">' + y + '년 ' + m + '월</b><button class="btn xs ghost" data-a="hwStM" data-v="1">›</button><span class="sub">마감일 기준 · 기한 내 제출은 사진 제출 기능 이후 숙제만 계산돼요</span></div>' + hwStatsHtml(hwStats(D.hw, D.students, ym), esc) + '</section>'; })();
}

/* ---------- 학교별 시험기간 ---------- */
const EXAM_T = ['1학기 중간고사', '1학기 기말고사', '2학기 중간고사', '2학기 기말고사'];
const schools = () => [...new Set(D.students.filter(s => !s.left).map(s => (s.school || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ko'));
const examLive = e => (e.end || e.start) >= TODAY;
const dday = e => { if (e.start <= TODAY) return evKind(e) === 'exam' ? '시험 중' : evKind(e) === 'off' ? '휴무 중' : '오늘'; return 'D-' + Math.round((new Date(e.start + 'T00:00') - new Date(TODAY + 'T00:00')) / 864e5); };
const KIND = { exam: '시험기간', off: '교습소 휴무', event: '특수 일정' };
const evKind = e => e.kind || 'exam';
const kindChip = e => { const k = evKind(e); return chip(KIND[k], k === 'off' ? 'bad' : k === 'event' ? 'pri' : 'warn'); };
const KIND_T = { exam: EXAM_T, off: ['교습소 휴무', '명절 연휴 휴무', '원장님 연수 휴무', '여름 휴가', '겨울 휴가'], event: ['소풍', '체험학습', '수학여행', '학교 축제', '개교기념일', '방학식', '개학식'] };
const onDay = (e, d) => e.start <= d && (e.end || e.start) >= d;
function pExam() {
  const sc = schools(); const noSc = active().filter(s => !s.school); const k = V.exK || 'exam';
  const all = [...D.exams].sort((a, b) => (examLive(b) - examLive(a)) || (a.start < b.start ? -1 : 1));
  const bySchool = sc.map(x => [x, active().filter(s => (s.school || '').trim() === x)]);
  const tgt = e => evKind(e) === 'off' ? '교습소 전체' : (e.school || '전체');
  const ym = V.schM || TODAY.slice(0, 7); const [yy, mm] = ym.split('-').map(Number);
  const items = buildItems(ym, { exams: D.exams, students: active(), birthOf: s => (D.sinfo[s.id] || {}).birth, onReady: () => render() });
  return '<h1>일정 등록' + tip('시험기간·교습소 휴무·소풍 같은 특수 일정을 등록하면 해당 학생·학부모 앱 홈에 보이고 알림이 가요') + '</h1>' +
    '<section class="card"><h2>' + yy + '년 ' + mm + '월 <span class="sub">공휴일 · 등록한 일정 · 학생 생일</span></h2><div class="bar"><button class="btn sm ghost" data-a="schM" data-v="-1">‹ 이전 달</button><button class="btn sm ghost" data-a="schM" data-v="0">이번 달</button><button class="btn sm ghost" data-a="schM" data-v="1">다음 달 ›</button></div>' + calHtml(ym, items, TODAY) + '</section><div class="grid2"><section class="card"><h2>일정 등록</h2>' +
    '<div class="bar" style="margin-bottom:10px">' + Object.entries(KIND).map(([kk, l]) => '<button class="btn sm ' + (k === kk ? '' : 'ghost') + '" data-a="exK" data-v="' + kk + '">' + l + '</button>').join(' ') + '</div><form id="examF" class="form">' +
    (k === 'off' ? '<p class="sub" style="margin:0 0 8px">교습소 전체가 쉬는 날이에요. 모든 가족에게 알림이 가고, 그날은 대시보드 예정 인원이 0명이 돼요.</p>' :
      '<label>' + (k === 'exam' ? '학교' : '대상 학교 <span class="sub">비우면 전체 학생</span>') + '<input id="exS" list="exSL" placeholder="예: 동탄중" autocomplete="off"><datalist id="exSL">' + sc.map(x => '<option value="' + esc(x) + '">').join('') + '</datalist></label>') +
    '<label>' + (k === 'exam' ? '시험' : '일정 이름') + '<input id="exT" list="exTL" placeholder="' + (k === 'exam' ? '예: 2학기 기말고사' : k === 'off' ? '예: 추석 연휴 휴무' : '예: 소풍') + '" autocomplete="off"><datalist id="exTL">' + KIND_T[k].map(x => '<option value="' + x + '">').join('') + '</datalist></label>' +
    '<div class="row2"><label>시작일<input type="date" id="exA"></label><label>끝나는 날<input type="date" id="exB"></label></div><label>메모 (선택)<input id="exM" placeholder="' + (k === 'exam' ? '예: 수학 12/3(수) 2교시' : k === 'off' ? '예: 보충은 따로 안내드려요' : '예: 그날은 오후 6시 등원') + '"></label><button class="btn" type="submit">등록하고 알림 보내기</button></form>' +
    (k === 'exam' && noSc.length ? '<p class="sub">학교 미입력: ' + noSc.map(s => esc(s.name)).join(', ') + ' → 학생 관리 › 재학 학교에서 넣어 주세요.</p>' : '') + '</section>' +
    '<section class="card"><h2>학교별 학생</h2>' + (bySchool.length ? '<table><tbody>' + bySchool.map(([x, l]) => { const nx = D.exams.filter(e => evKind(e) === 'exam' && e.school === x && examLive(e)).sort((a, b) => a.start < b.start ? -1 : 1)[0]; return '<tr><td><b>' + esc(x) + '</b></td><td>' + l.map(s => esc(s.name)).join(', ') + '</td><td class="r">' + (nx ? chip(esc(nx.title) + ' ' + dday(nx), 'warn') : '<span class="sub">시험 일정 없음</span>') + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="empty">학교가 입력된 학생이 없어요</p>') + '</section></div>' +
    '<section class="card"><h2>등록된 일정 <span class="sub">' + all.length + '건</span></h2>' + (all.length ? '<table><thead><tr><th>종류</th><th>대상</th><th>일정</th><th>기간</th><th>메모</th><th>상태</th><th></th></tr></thead><tbody>' + all.map(e => '<tr><td>' + kindChip(e) + '</td><td><b>' + esc(tgt(e)) + '</b></td><td>' + esc(e.title) + '</td><td>' + fmtD(e.start) + (e.end && e.end !== e.start ? ' ~ ' + fmtD(e.end) : '') + '</td><td>' + esc(e.memo || '') + '</td><td>' + (examLive(e) ? chip(dday(e), 'warn') : chip('끝남')) + '</td><td class="r"><button class="btn xs ghost danger" data-a="exDel" data-id="' + e.id + '">삭제</button></td></tr>').join('') + '</tbody></table>' : '<p class="empty">아직 등록된 일정이 없어요</p>') + '</section>';
}
/* ---------- 재학 학교 일괄 등록 ---------- */
function pSchool() {
  const st = active(); const sc = schools(); const no = st.filter(s => !s.school);
  const f = V.schF || 'all'; const list = f === 'none' ? no : f === 'all' ? st : st.filter(s => (s.school || '') === f);
  const dl = '<datalist id="scAll">' + sc.map(x => '<option value="' + esc(x) + '">').join('') + '</datalist>';
  return '<p class="sub" style="margin:0 0 10px">학생별 학교를 넣고 [저장] · 여러 명을 골라 한 번에 넣을 수도 있어요</p>' + dl +
    '<div class="grid2"><section class="card"><h2>학교별 인원</h2><table><tbody>' + sc.map(x => '<tr><td><b>' + esc(x) + '</b></td><td>' + st.filter(s => s.school === x).length + '명</td><td class="sub">' + st.filter(s => s.school === x).map(s => esc(s.name)).join(', ') + '</td></tr>').join('') + '<tr><td><b>미입력</b></td><td>' + no.length + '명</td><td class="sub">' + no.map(s => esc(s.name)).join(', ') + '</td></tr></tbody></table></section>' +
    '<section class="card"><h2>선택한 학생에게 한 번에 넣기</h2><form id="schBulkF" class="form"><label>학교 이름<input id="schBulk" list="scAll" placeholder="예: 동탄중" autocomplete="off"></label><p class="sub">아래 표에서 학생을 체크한 뒤 [선택 학생에게 적용]을 누르세요.</p><button class="btn" type="submit">선택 학생에게 적용</button></form></section></div>' +
    '<section class="card"><div class="bar" style="margin-bottom:10px"><b>보기</b> ' + [['all', '전체 ' + st.length], ['none', '미입력 ' + no.length]].concat(sc.map(x => [x, x])).map(([k, l]) => '<button class="btn xs ' + (f === k ? '' : 'ghost') + '" data-a="schF" data-v="' + esc(k) + '">' + esc(l) + '</button>').join(' ') + '</div>' +
    '<form id="schF"><table><thead><tr><th style="width:36px"><input type="checkbox" id="schAllCk" title="모두 선택"></th><th>이름</th><th>학년</th><th>학교</th></tr></thead><tbody>' +
    (list.length ? list.map(s => '<tr><td><input type="checkbox" name="schCk" value="' + s.id + '"></td><td><b>' + esc(s.name) + '</b></td><td>' + esc(s.grade) + '</td><td><input id="sc_' + s.id + '" data-sid="' + s.id + '" list="scAll" value="' + esc(s.school || '') + '" placeholder="학교 이름" autocomplete="off" style="max-width:260px"></td></tr>').join('') : '<tr><td colspan="4" class="empty">해당하는 학생이 없어요</td></tr>') +
    '</tbody></table><div class="mf"><span style="flex:1"></span><button class="btn" type="submit">변경 내용 저장</button></div></form></section>';
}

export { evKind, hwTable, kindChip, onDay, pExam, pHw, pSchool, recentLogs, saveTest, schools, testCard, tfDom, tfKeep, tfLive, tfMissing, tfPickStu, tfState };
