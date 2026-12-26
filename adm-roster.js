// 더밀착수학 관리자 — 학생명부·엑셀 (admin.js에서 나눔, 공통 상태·도우미는 admin.js에서 가져옴)
import { collection, doc, getDocs, query, where, writeBatch } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { download, readXlsx, writeXlsx, xlDate } from './xlsx.js';
import { D, DEF_COURSE, GRADES, TODAY, V, WD, addMember, db, digits, esc, fail, fmtD, fmtP, memberOf, now, pad, render, stu, toast } from './admin.js';
import { opt } from './adm-abs.js';
import { schools } from './adm-tests.js';
import { FIN_MAX, billBooks, bookOf, byJoin, calcMonth, dateOf, daysIn, finMonths, finSet, numOr, won, ymLabel } from './adm-lead.js';

/* ---------- 학생명부 ---------- */
const kindOf = g => /^고/.test(g || '') ? '고등' : /^중/.test(g || '') ? '중등' : /^초/.test(g || '') ? '초등' : '';
const phoneOf = (s, rel) => { const m = memberOf(s.id, rel); if (m && m.phone) return m.phone; const si = D.sinfo[s.id] || {}; return ((si.phones || {})[rel]) || ''; };
function pRoster() {
  const list = [...D.students].sort((a, b) => (!!a.left - !!b.left) || byJoin(a, b));
  const sc = schools();
  return '<p class="sub" style="margin:0 0 10px">재원·퇴원 학생 상세 정보(생년월일·첫 등록일·메모·학교·학년·재원 상태) · 연락처도 여기서 바로 추가·수정 (🔒 = 앱 가입 완료된 로그인 번호라 못 바꿈)</p>' +
    '<datalist id="rsSc">' + sc.map(x => '<option value="' + esc(x) + '">').join('') + '</datalist>' +
    '<section class="card scroll"><form id="rosterF"><table class="fin"><thead><tr><th>No</th><th>이름</th><th>생년월일</th><th>학생 연락처</th><th>모 연락처</th><th>부 연락처</th><th>학교</th><th>학년</th><th>구분</th><th>첫 등록일</th><th>상태</th><th>메모</th></tr></thead><tbody>' +
    (list.length ? list.map((s, i) => { const si = D.sinfo[s.id] || {}; const P = 'rs_' + s.id + '_';
      const nL = list.filter(x => x.left).length; const sep = s.left && (i === 0 || !list[i - 1].left) ? '<tr class="lefthd"><td colspan="12"><button type="button" class="btn sm ghost" data-a="showLeft">' + (V.showLeft ? '▾ 퇴원생 ' + nL + '명 접기' : '▸ 퇴원생 ' + nL + '명 펼치기') + '</button></td></tr>' : '';
      return sep + '<tr' + (s.left ? ' class="left"' + (V.showLeft ? '' : ' style="display:none"') : '') + '><td>' + (s.left ? '' : i + 1) + '</td><td><b>' + esc(s.name) + '</b></td><td><input type="date" id="' + P + 'birth" data-rs="' + s.id + '" value="' + esc(si.birth || '') + '"></td>' +
        ['student', 'mother', 'father'].map(rel => { const m = memberOf(s.id, rel); return m && m.st !== 'none' ? '<td class="sub" title="앱 가입 완료 · 로그인 번호라 여기서 못 바꿔요">' + esc(fmtP(m.phone)) + ' 🔒</td>' : '<td><input id="' + P + 'p_' + rel + '" data-rs="' + s.id + '" inputmode="numeric" placeholder="010-" value="' + esc(fmtP(phoneOf(s, rel))) + '" style="width:118px"></td>'; }).join('') +
        '<td><input id="' + P + 'school" data-rs="' + s.id + '" list="rsSc" value="' + esc(s.school || '') + '" style="width:90px"></td><td><select id="' + P + 'grade" data-rs="' + s.id + '">' + GRADES.map(g => opt(g, s.grade)).join('') + '</select></td><td class="sub">' + kindOf(s.grade) + '</td>' +
        '<td><input type="date" id="' + P + 'joined" data-rs="' + s.id + '" value="' + esc(si.joined || '') + '"></td><td><select id="' + P + 'st" data-rs="' + s.id + '">' + opt('재원', s.left ? '퇴원' : '재원') + opt('퇴원', s.left ? '퇴원' : '재원') + '</select></td>' +
        '<td><input id="' + P + 'memo" data-rs="' + s.id + '" value="' + esc(si.memo || '') + '" style="width:160px"></td></tr>'; }).join('') : '<tr><td colspan="12" class="empty">학생이 없어요</td></tr>') +
    '</tbody></table><div class="mf"><span class="sub">퇴원으로 바꾸면 앱 목록·정산 새 달에서 빠져요 (기록은 남아요)</span><span style="flex:1"></span><button class="btn" type="submit">변경 내용 저장</button></div></form></section>';
}

/* ---------- 엑셀 불러오기 / 내보내기 ---------- */
const truthy = v => v !== null && v !== undefined && v !== '' && v !== 0 && v !== '0';
function parseWorkbook(wb) {
  const S = wb.sheets; const out = { settings: null, roster: [], months: [] };
  if (S['설정']) out.settings = { meal: +S['설정'].C4 || 8000, cap1: +S['설정'].C5 || 6, cap2: +S['설정'].C6 || 9 };
  const R = S['학생명부'];
  if (R) for (let r = 5; r < 400; r++) { const name = R['B' + r]; if (!name) continue;
    const g = R['H' + r], kind = R['I' + r] || '';
    const grade = typeof g === 'string' && /^[초중고]\d$/.test(g) ? g : g ? ((/고/.test(kind) ? '고' : /초/.test(kind) ? '초' : '중') + g) : '';
    out.roster.push({ name: String(name).trim(), birth: xlDate(R['C' + r]), phones: { student: digits(R['D' + r]), mother: digits(R['E' + r]), father: digits(R['F' + r]) }, school: R['G' + r] ? String(R['G' + r]).trim() : '', grade, kind, joined: xlDate(R['J' + r]), status: R['K' + r] || '재원', memo: R['L' + r] ? String(R['L' + r]) : '' }); }
  for (const name of wb.order) { const mm = /^(\d{4})\.(\d{1,2})$/.exec(name); if (!mm) continue;
    const M = S[name]; const ym = mm[1] + '-' + mm[2].padStart(2, '0'); const rows = [], idx = {};
    for (let r = 5; r <= 24; r++) { const nm = M['C' + r] ? String(M['C' + r]).trim() : ''; const price = M['N' + r];
      if (!nm && price == null) continue; idx[r - 5] = nm;
      rows.push({ name: nm, course: M['F' + r] != null ? String(M['F' + r]) : '', d: 'GHIJKL'.split('').map(c => truthy(M[c + r]) ? 1 : 0), price: numOr(price), disc: numOr(M['O' + r]), bookAmt: typeof M['Q' + r] === 'number' ? M['Q' + r] : numOr(M['Q' + r]), memo: M['V' + r] ? String(M['V' + r]) : '' }); }
    const meals = {}; const nd = daysIn(ym);
    for (let r = 37; r < 37 + nd; r++) { const d = r - 36;
      if (truthy(M['D' + r])) (meals['원장'] || (meals['원장'] = [])).push(d);
      if (truthy(M['E' + r])) (meals['부원장'] || (meals['부원장'] = [])).push(d);
      for (let k = 0; k < 20; k++) { const nm = idx[k]; if (nm && truthy(M[colL(5 + k) + r])) (meals[nm] || (meals[nm] = [])).push(d); } }
    out.months.push({ ym, rows, meals }); }
  return out;
}
const colL = n => String.fromCharCode(65 + n); // 0→A (A~Z 범위만)
// 매쓰프로 출결 현황(월별, .xls로 저장된 HTML 표) → 앱 출결(att). 이름이 같은 학생만, 앱에 이미 있는 날은 건드리지 않아요
async function importMathpro(files) {
  try {
    const recs = []; const unknown = new Set(); const months = [];
    for (const f of files) {
      const h = await f.text(); const doc0 = new DOMParser().parseFromString(h, 'text/html');
      const mm = /(\d{4})년\s*(\d{1,2})월/.exec(doc0.body.textContent || ''); if (!mm) continue; const ym = mm[1] + '-' + pad(+mm[2]); months.push(ym);
      const rows = [...doc0.querySelectorAll('tr')].map(tr => [...tr.querySelectorAll('td,th')].map(c => c.textContent.trim()));
      const hd = rows.find(r => r.includes('이름')); if (!hd) continue; const ni = hd.indexOf('이름'), d1 = hd.indexOf('1');
      for (const r of rows) { if (r === hd || !r[ni]) continue; const s = D.students.find(x => x.name === r[ni]); if (!s) { unknown.add(r[ni]); continue; }
        for (let k = d1; k < r.length; k++) { const day = +hd[k]; if (!day) continue; const v = r[k]; const date = ym + '-' + pad(day); if (!v || v === '-') continue;
          const fix = t => { const [a, b] = t.split(':').map(Number); return pad(a >= 24 ? a - 24 : a) + ':' + pad(b); };
          if (v === '결') recs.push({ id: date + '_' + s.id, d: { date, sid: s.id, st: '결석', by: 'mathpro' } });
          else { const m2 = /^(\d{1,2}:\d\d)(?:~(\d{1,2}:\d\d))?$/.exec(v); if (!m2) continue; recs.push({ id: date + '_' + s.id, d: Object.assign({ date, sid: s.id, st: '출석', at: fix(m2[1]), by: 'mathpro', logged: true }, m2[2] ? { out: fix(m2[2]) } : {}) }); } } }
    }
    if (!recs.length) return toast('불러올 출결을 찾지 못했어요. 매쓰프로 [출결 현황]에서 받은 엑셀 파일인지 확인해 주세요');
    // 이미 앱에 있는 기록은 그대로 두려고 해당 달 기록을 먼저 읽어요
    const have = new Set(); for (const ym of [...new Set(months)]) { const s = await getDocs(query(collection(db, 'att'), where('date', '>=', ym + '-01'), where('date', '<=', ym + '-31'))); s.docs.forEach(d => have.add(d.id)); }
    const todo = recs.filter(r => !have.has(r.id));
    if (!confirm('매쓰프로 출결 ' + [...new Set(months)].sort().map(ymLabel).join(', ') + '\n새로 넣을 기록 ' + todo.length + '건 (이미 앱에 있는 ' + (recs.length - todo.length) + '건은 그대로)' + (unknown.size ? '\n앱에 없는 학생은 건너뛰어요: ' + [...unknown].join(', ') : '') + '\n\n가져올까요? (학부모님께 알림은 가지 않아요)')) return;
    for (let i = 0; i < todo.length; i += 400) { const b = writeBatch(db); todo.slice(i, i + 400).forEach(r => b.set(doc(db, 'att', r.id), r.d)); await b.commit(); }
    toast('출결 ' + todo.length + '건을 가져왔어요');
  } catch (e) { fail(e, '매쓰프로 파일을 읽지 못했어요: ' + e.message); }
}
async function importXlsx(file) {
  try { const wb = await readXlsx(file); const p = parseWorkbook(wb);
    if (!p.roster.length && !p.months.length) return toast('학생명부나 월별(예: 2026.12) 시트를 찾지 못했어요');
    V.xl = p; V.xlName = file.name; V.modal = 'xl'; render(); }
  catch (e) { fail(e, '엑셀을 읽지 못했어요: ' + e.message); }
}
function xlModal() {
  const p = V.xl; const byName = n => D.students.find(s => s.name === n);
  const newOnes = p.roster.filter(r => !byName(r.name));
  const set = p.settings || finSet();
  return '<div class="mbg" data-a="close"><div class="modal wide"><h2>엑셀 불러오기 <span class="sub">' + esc(V.xlName || '') + '</span></h2>' +
    '<table><tbody><tr><td>설정</td><td>' + (p.settings ? '식대 ' + won(p.settings.meal) + '원 · 1층 ' + p.settings.cap1 + '명 · 2층 ' + p.settings.cap2 + '명' : '<span class="sub">없음</span>') + '</td></tr>' +
    '<tr><td>학생명부</td><td><label style="display:inline-flex;flex-direction:row;gap:6px;align-items:center;font-weight:700;margin:0 0 4px"><input type="checkbox" id="xlR" style="width:auto;min-height:0"' + (D.students.length ? '' : ' checked') + '> 학생명부도 가져오기</label>' + (D.students.length ? '<div class="sub" style="color:var(--acc)">앱에 학생이 이미 있어요. 예전 엑셀의 재원/퇴원 상태로 덮어쓰지 않게 기본은 꺼 뒀어요.</div>' : '') + p.roster.length + '명 (앱에 이미 있는 학생 ' + (p.roster.length - newOnes.length) + '명은 정보 갱신, 새로 추가 ' + newOnes.length + '명' + (newOnes.length ? ': ' + newOnes.map(r => esc(r.name) + (r.status === '퇴원' ? '(퇴원)' : '')).join(', ') : '') + ')</td></tr>' +
    '<tr><td>월별 정산</td><td>' + (p.months.length ? p.months.map(m => { const c = calcMonth(m, set); return '<div><label style="display:inline-flex;flex-direction:row;gap:6px;align-items:center;font-weight:400;margin:0"><input type="checkbox" class="xlM" value="' + m.ym + '" style="width:auto;min-height:0"' + (D.fin[m.ym] ? '' : ' checked') + '> <b>' + ymLabel(m.ym) + '</b></label> · ' + c.n + '명 · 원비 ' + won(c.fee) + ' · 식대 출석표 ' + Object.values(m.meals || {}).reduce((x, l) => x + l.length, 0) + '회' + (D.fin[m.ym] ? ' <span class="chip warn">앱에 이미 있어요 · 체크하면 덮어써요</span>' : ' <span class="chip ok">앱에 없는 달</span>') + '</div>'; }).join('') + '<label style="display:inline-flex;flex-direction:row;gap:6px;align-items:center;font-weight:400;margin:8px 0 0"><input type="checkbox" id="xlPaid" checked style="width:auto;min-height:0"> 이번 달 전까지는 원비·식대·교재비 <b>모두 납부 완료</b>로 표시</label>' : '<span class="sub">없음</span>') + '</td></tr></tbody></table>' +
    '<p class="sub">새로 추가되는 재원 학생은 학생·학부모 번호도 함께 등록돼요(가입 안내 문자는 따로 보내세요). 위 금액이 기존 엑셀의 월별요약과 같은지 확인한 뒤 [가져오기]를 누르세요.</p>' +
    '<div class="mf"><span style="flex:1"></span><button type="button" class="btn ghost" data-a="close">취소</button><button class="btn" data-a="xlGo">가져오기</button></div></div></div>';
}
async function xlCommit() {
  const p = V.xl; if (!p) return; const b = writeBatch(db); let ops = 0; const nameToSid = {};
  D.students.forEach(s => { nameToSid[s.name] = s.id; });
  if (p.settings && !Object.keys(D.fin || {}).length) { b.set(doc(db, 'fin', 'settings'), p.settings); ops++; } // 앱에서 이미 쓰고 있으면 설정은 그대로 둬요
  const withRoster = !!(document.getElementById('xlR') || {}).checked; const pick = new Set([...document.querySelectorAll('.xlM')].filter(x => x.checked).map(x => x.value)); const paidOld = !!(document.getElementById('xlPaid') || {}).checked;
  if (!withRoster && !pick.size) return toast('가져올 달을 골라 주세요');
  for (const r of withRoster ? p.roster : []) {
    let sid = nameToSid[r.name]; const left = r.status === '퇴원'; const grade = r.grade || (stu(sid) || {}).grade || '중2';
    if (!sid) { const ref = doc(collection(db, 'students')); sid = ref.id; nameToSid[r.name] = sid;
      b.set(ref, Object.assign({ name: r.name, grade, school: r.school, course: DEF_COURSE[grade] || '중2-2', left, ts: now() }, left ? { leftAt: TODAY } : {})); ops++;
      if (!left) for (const rel of ['student', 'mother', 'father']) { const ph = r.phones[rel]; if (ph && ph.length >= 10) { addMember(b, sid, rel, ph, r.name, grade); ops += 2; } } }
    else { const upd = { left }; if (left && !(stu(sid) || {}).left) upd.leftAt = TODAY; if (r.school) upd.school = r.school; if (r.grade) upd.grade = r.grade; b.update(doc(db, 'students', sid), upd); ops++; }
    b.set(doc(db, 'sinfo', sid), { birth: r.birth, joined: r.joined, kind: r.kind, memo: r.memo, phones: r.phones }, { merge: true }); ops++;
  }
  const curYm = TODAY.slice(0, 7); const done = [];
  for (const m of p.months) { if (!pick.has(m.ym)) continue; m.rows.forEach(r => { if (r.name && nameToSid[r.name]) r.sid = nameToSid[r.name]; { const o = ((D.fin[m.ym] || {}).rows || []).find(z => z.name === r.name); if (o) ['paid', 'paidFee', 'paidMeal', 'paidBook'].forEach(k => { if (o[k] && !r[k]) r[k] = o[k]; }); } if (paidOld && m.ym < curYm && r.name) { const d = m.ym + '-01'; r.paidFee = r.paidMeal = r.paidBook = d; } }); { const o = D.fin[m.ym]; if (o && o.mealOk && !m.mealOk) m.mealOk = o.mealOk; } b.set(doc(db, 'fin', 'm_' + m.ym), m); ops++; done.push(m.ym); }
  if (ops > 480) return toast('한 번에 가져오기엔 내용이 너무 많아요. 시트를 나눠서 가져와 주세요.');
  await b.commit(); V.xl = null; V.modal = null; V.ym = null; V.finEdit = null;
  toast('엑셀을 가져왔어요 · ' + (withRoster ? '학생 ' + p.roster.length + '명 · ' : '') + done.length + '개월 (' + done.map(ymLabel).join(', ') + ')');
}
function exportXlsx() {
  const set = finSet(); const sheets = []; const ms = finMonths();
  sheets.push({ name: '사용법', cols: [2, 110], cells: { B1: { v: '더(The)밀착수학교습소  원비 · 식대 통합 관리', s: 5 }, B3: '관리자 페이지(themilchak-math.github.io/admin.html)에서 내려받은 파일이에요. ' + fmtD(TODAY) + ' 기준.', B4: '파란 글씨 = 입력값 / 검정 = 자동 계산. 이 파일을 고쳐서 관리자 페이지 [엑셀 불러오기]로 다시 올리면 앱에 반영돼요.', B5: '시트: 설정 · 월별요약 · 학생명부 · 달마다 시트 1장 (위 = 원비·수강 정보, 아래 = 식대 출석표)' } });
  sheets.push({ name: '설정', cols: [2, 28, 12, 50], cells: { B2: { v: '설정', s: 5 }, B4: '식대 단가 (1회)', C4: { v: set.meal, s: 2 }, B5: '1층 교습소 하루 최대 인원', C5: set.cap1, B6: '2층 공부방 하루 최대 인원', C6: set.cap2 } });
  const sum = { B1: { v: '월별 요약', s: 5 } }; ['월 (시트 이름)', '학생 수', '교습소 원비 수입', '장기수강 할인', '식대 청구 (별도 사업자)', '학부모 총 납부액 (교재비 포함)', '원장단 식대'].forEach((h, i) => { sum[colL(1 + i) + '4'] = { v: h, s: 6 }; });
  ms.slice().reverse().forEach((ym, i) => { const r = 5 + i, sh = "'" + ymLabel(ym) + "'!"; sum['B' + r] = ymLabel(ym); sum['C' + r] = { f: 'COUNTA(' + sh + 'C5:C24)' }; sum['D' + r] = { f: sh + 'P25', s: 2 }; sum['E' + r] = { f: sh + 'O25', s: 2 }; sum['F' + r] = { f: sh + 'T25', s: 2 }; sum['G' + r] = { f: sh + 'U25', s: 2 }; sum['H' + r] = { f: sh + 'E33', s: 2 }; });
  const lr = 5 + ms.length; sum['B' + lr] = { v: '합계', s: 1 }; 'DEFGH'.split('').forEach(c => { sum[c + lr] = { f: 'SUM(' + c + '5:' + c + (lr - 1) + ')', s: 4 }; });
  sheets.push({ name: '월별요약', cols: [2, 16, 9, 16, 14, 20, 18, 14], cells: sum });
  const ro = { B1: { v: '학생명부', s: 5 } }; ['No', '이름', '생년월일', '학생 연락처', '모 연락처', '부 연락처', '학교', '학년', '구분', '첫 등록일', '상태', '메모'].forEach((h, i) => { ro[colL(i) + '4'] = { v: h, s: 6 }; });
  [...D.students].sort((a, b) => (!!a.left - !!b.left) || a.name.localeCompare(b.name, 'ko')).forEach((s, i) => { const r = 5 + i, si = D.sinfo[s.id] || {};
    Object.assign(ro, { ['A' + r]: i + 1, ['B' + r]: { v: s.name, s: 7 }, ['C' + r]: si.birth ? { v: si.birth, date: true } : null, ['D' + r]: fmtP(phoneOf(s, 'student')), ['E' + r]: fmtP(phoneOf(s, 'mother')), ['F' + r]: fmtP(phoneOf(s, 'father')), ['G' + r]: s.school || '', ['H' + r]: +String(s.grade || '').slice(1) || s.grade, ['I' + r]: kindOf(s.grade), ['J' + r]: si.joined ? { v: si.joined, date: true } : null, ['K' + r]: s.left ? '퇴원' : '재원', ['L' + r]: si.memo || '' }); });
  sheets.push({ name: '학생명부', cols: [5, 10, 12, 15, 15, 15, 10, 6, 6, 12, 6, 24], cells: ro });
  for (const ym of ms) sheets.push(monthSheet(D.fin[ym], set));
  download(writeXlsx(sheets), '더밀착수학_원비식대_' + TODAY.replace(/-/g, '') + '.xlsx');
  toast('엑셀 파일을 내려받았어요');
}
function monthSheet(m, set) {
  const c = {}; const ym = m.ym; const [y, mo] = ym.split('-').map(Number);
  c.B1 = { v: y + '년 ' + mo + '월  원비 · 식대 정산', s: 5 }; c.B2 = '기준월'; c.C2 = { v: ym + '-01', date: true }; c.B3 = { v: '① 원비 · 수강 정보', s: 1 };
  ['No', '이름', '학교', '학년', 'Course', '월', '화', '수', '목', '금', '토', '주 횟수', '정가', '할인', '원비 (교습소)', '교재비 발생 (다음 달 청구)', '교재비 청구 (지난달분)', '전월 식대 횟수', '전월 식대 (별도 사업자)', '학부모 총 납부액', '메모'].forEach((h, i) => { c[colL(1 + i) + '4'] = { v: h, s: 6 }; });
  const rows = (m.rows || []).slice(0, FIN_MAX); const books = billBooks(m);
  const pYm = mo === 1 ? (y - 1) + '-12' : y + '-' + String(mo - 1).padStart(2, '0'); const pMeals = (D.fin[pYm] || {}).meals || {};
  for (let i = 0; i < FIN_MAX; i++) { const r = 5 + i, x = rows[i]; c['B' + r] = i + 1; const mc = colL(5 + i);
    c['M' + r] = { f: 'IF(C' + r + '="","",SUM(G' + r + ':L' + r + '))' }; c['P' + r] = { f: 'IF(AND(N' + r + '="",O' + r + '=""),"",N(N' + r + ')-N(O' + r + '))', s: 2 };
    c['S' + r] = x && x.name ? ((pMeals[x.name] || []).length) : { f: 'IF(C' + r + '="","",0)' }; c['T' + r] = { f: 'IF(C' + r + '="","",S' + r + '*설정!$C$4)', s: 2 }; c['U' + r] = { f: 'IF(C' + r + '="","",N(P' + r + ')+N(T' + r + ')+N(R' + r + '))', s: 2 };
    if (!x) continue; const s = x.sid ? stu(x.sid) : D.students.find(z => z.name === x.name);
    c['C' + r] = { v: x.name, s: 7 }; c['D' + r] = s ? s.school || '' : ''; c['E' + r] = s ? (+String(s.grade).slice(1) || s.grade) : '';
    if (x.course !== '' && x.course != null) c['F' + r] = isNaN(+x.course) ? x.course : +x.course;
    (x.d || []).forEach((v, k) => { if (v) c[colL(6 + k) + r] = 1; });
    if (x.price !== '' && x.price != null) c['N' + r] = { v: +x.price, s: 2 }; if (x.disc !== '' && x.disc != null) c['O' + r] = { v: +x.disc, s: 2 };
    if (+x.bookAmt) c['Q' + r] = { v: +x.bookAmt, s: 2 }; { const bp = x.name ? bookOf(x, books) : 0; if (bp) c['R' + r] = { v: bp, s: 2 }; } if (x.memo) c['V' + r] = x.memo; }
  c.B25 = { v: '합계', s: 1 }; c.C25 = { f: 'COUNTA(C5:C24)&"명"', str: true }; 'GHIJKLMNOPQRSTU'.split('').forEach(k => { c[k + '25'] = { f: 'SUM(' + k + '5:' + k + '24)', s: 4 }; });
  c.B27 = { v: '② 이번 달 요약', s: 1 }; [['교습소 원비 수입', 'P25'], ['장기수강 할인 합계', 'O25'], ['식대 청구 (별도 사업자)', 'T25'], ['교재비 청구 (지난달분)', 'R25'], ['학부모 총 납부액 (원비+식대+교재비)', 'U25'], ['원장 · 부원장 식대', '(D68+E68)*설정!$C$4']].forEach(([l, f], i) => { c['B' + (28 + i)] = l; c['E' + (28 + i)] = { f, s: 4 }; });
  c.B34 = { v: '③ 식대 출석표', s: 1 }; c.D34 = '먹은 날 1 입력 · 학생 순서는 ① 표와 같음';
  c.B36 = { v: '날짜', s: 6 }; c.C36 = { v: '요일', s: 6 }; c.D36 = { v: '원장', s: 6 }; c.E36 = { v: '부원장', s: 6 };
  rows.forEach((x, i) => { c[colL(5 + i) + '36'] = { v: x.name || '', s: 6 }; });
  const nd = daysIn(ym); const has = (k, d) => ((m.meals || {})[k] || []).includes(d);
  for (let d = 1; d <= nd; d++) { const r = 36 + d; c['B' + r] = { v: dateOf(ym, d), date: true }; c['C' + r] = WD[new Date(y, mo - 1, d).getDay()];
    if (has('원장', d)) c['D' + r] = 1; if (has('부원장', d)) c['E' + r] = 1; rows.forEach((x, i) => { if (x.name && has(x.name, d)) c[colL(5 + i) + r] = 1; }); }
  c.B68 = { v: '횟수', s: 1 }; c.B69 = { v: '금액', s: 1 };
  for (let k = 3; k < 25; k++) { const L2 = colL(k); c[L2 + '68'] = { f: 'SUM(' + L2 + '37:' + L2 + '67)' }; c[L2 + '69'] = { f: L2 + '68*설정!$C$4', s: 2 }; }
  return { name: ymLabel(ym), cols: [2, 6, 9, 9, 5, 7, 4, 4, 4, 4, 4, 4, 7, 10, 9, 12, 20, 14, 8, 12, 14, 18], cells: c };
}


export { exportXlsx, importMathpro, importXlsx, kindOf, pRoster, phoneOf, xlCommit, xlModal };
