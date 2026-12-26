// 더밀착수학 관리자 — 미등원 일정 (admin.js에서 나눔, 공통 상태·도우미는 admin.js에서 가져옴)
import { ACT, BY_SUBJ, CUR, SUBJS, defCourse, subjOf } from './subjects.js';
import { doc, updateDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { nvGroups } from './absplan.js';
import { D, TODAY, TSUBJS, V, WD, absOf, active, attChip, chip, clsChip, courseOpts, curDay, dayBar, db, ds, esc, expectedToday, fmtD, isIn, isOwnerMe, lastOf, lateLabel, latest, latestIn, off, pad, pending, reqRows, sortLogs, stu, tip, toast, unitPick, unitsOf } from './admin.js';
import { evKind, recentLogs, testCard } from './adm-tests.js';

/* ---------- 미등원 일정 (원장님·부원장이 기간·사유 등록 → 그 기간 등원 예정·식사 인원에서 빠짐) ---------- */
function nvCard() {
  const gs = nvGroups(D.abs, TODAY); const own = isOwnerMe(); // 교습소 전체 휴무 등록·삭제는 원장님만 (부원장에게는 숨김)
  const fr = r => fmtD(r.from) + (r.to !== r.from ? ' ~ ' + fmtD(r.to) + ' <span class="sub">(' + r.ids.length + '일)</span>' : '');
  // 교습소 전체 휴무(일정 kind 'off') — 오늘 이후 것만 위에 함께 보여요
  const offs = D.exams.filter(e => evKind(e) === 'off' && (e.end || e.start) >= TODAY).sort((x, y) => x.start < y.start ? -1 : 1);
  const offRows = offs.map(e => '<tr style="background:#fff4f4"><td style="width:110px;white-space:nowrap"><b>🏫 교습소 휴무</b></td><td>' + fmtD(e.start) + (e.end && e.end !== e.start ? ' ~ ' + fmtD(e.end) : '') + (e.start <= TODAY ? ' ' + chip('진행 중', 'bad') : '') + '</td><td>' + esc(e.title || '') + (e.memo ? ' <span class="sub">' + esc(e.memo) + '</span>' : '') + '</td><td class="sub">전체 학생</td><td class="r">' + (own ? '<button class="btn sm ghost danger" data-a="exDel" data-id="' + e.id + '">삭제</button>' : '') + '</td></tr>').join('');
  return '<section class="card"><h2>미등원 일정' + tip('여행·병원·시험 준비처럼 미리 정해진 미등원을 학생별로 등록해요. 그 기간엔 등원 예정 인원에서 빠지고, 오지 않으니 저녁 식사 명단에도 안 들어가요. 학부모님이 앱에서 알린 결석도 여기 함께 보여요.' + (own ? ' 맨 위 [🏫 교습소 전체 휴무]를 고르면 교습소 임시 휴무로 등록돼요: 모든 가족에게 휴무 안내 알림이 가고, 그날은 등원 예정·식사·늦음 알림에서 빠지며 와이파이 자동 등원 대신 승인 요청으로 바뀌어요.' : ' 교습소 전체 휴무는 원장님이 등록해요.')) + '</h2>' +
    '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px"><select id="nvS" style="width:auto"><option value="">학생</option>' + (own ? '<option value="__off">🏫 교습소 전체 휴무</option>' : '') + active().map(x => '<option value="' + x.id + '">' + esc(x.name) + ' (' + esc(x.grade) + ')</option>').join('') + '</select>' +
    '<input type="date" id="nvA" value="' + TODAY + '" style="width:auto"> ~ <input type="date" id="nvB" value="' + TODAY + '" style="width:auto">' +
    '<input id="nvR" placeholder="사유 (예: 가족 여행, 입원, 시험 공부)" maxlength="60" style="flex:1;min-width:200px"><button class="btn sm" data-a="nvAdd">등록</button></div>' +
    (gs.length || offs.length ? '<table><tbody>' + offRows + gs.map(g => { const st = stu(g.sid) || { name: '?' };
      if (V.nvEdit === g.key) return '<tr style="background:var(--soft)"><td style="width:110px"><b>' + esc(st.name) + '</b></td><td colspan="3"><div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">' +
        (g.from < TODAY ? '<span class="sub">' + fmtD(g.from) + '부터 (지난 날짜는 그대로)</span><input type="hidden" id="nvEA" value="' + g.from + '">' : '<input type="date" id="nvEA" value="' + g.from + '" min="' + TODAY + '" style="width:auto">') +
        ' ~ <input type="date" id="nvEB" value="' + g.to + '" min="' + TODAY + '" style="width:auto"><input id="nvER" value="' + esc(g.reason) + '" maxlength="60" placeholder="사유" style="flex:1;min-width:160px"></div></td>' +
        '<td class="r"><button class="btn sm" data-a="nvSave" data-id="' + esc(g.key) + '">저장</button> <button class="btn sm ghost" data-a="nvEdit" data-id="">취소</button></td></tr>';
      return '<tr><td style="width:110px"><b>' + esc(st.name) + '</b></td><td>' + fr(g) + (g.from <= TODAY ? ' ' + chip('진행 중', 'bad') : '') + '</td><td>' + esc(g.reason) + '</td><td class="sub">' + (g.mine ? '미등원 일정' : '학부모 결석 통보') + (g.who ? ' · ' + esc(g.who) : '') + '</td><td class="r">' + (!g.ok ? '<button class="btn sm" data-a="absOk" data-id="' + g.ids[0] + '">확인</button> ' : '') + '<button class="btn sm ghost" data-a="nvEdit" data-id="' + esc(g.key) + '">수정</button> <button class="btn sm ghost danger" data-a="nvDel" data-id="' + esc(g.key) + '">' + (V.nvArm === g.key ? '한 번 더 누르면 삭제' : '삭제') + '</button></td></tr>'; }).join('') + '</tbody></table>' : '<p class="empty">등록된 미등원 일정이 없어요</p>') + '</section>';
}

function pAtt() {
  const day = curDay(); const isT = day === off(0) || day === ds(new Date()); const dayLbl = isT ? '오늘' : fmtD(day);
  const [y, m] = V.calM.split('-').map(Number); const nd = new Date(y, m, 0).getDate();
  const days = Array.from({ length: nd }, (_, i) => y + '-' + pad(m) + '-' + pad(i + 1));
  const head = days.map(d => { const w = new Date(d + 'T00:00').getDay(); return '<th class="' + (w === 0 ? 'sun' : w === 6 ? 'sat' : '') + (d === TODAY ? ' tdy' : '') + (d === day && d !== TODAY ? ' tdy' : '') + '">' + (+d.slice(8)) + '<br><small>' + WD[w] + '</small></th>'; }).join('');
  const today = D.att[day] || {};
  const exB = expectedToday(day), st = active(); const ex = ((D.extra[day] || {}).sids || []).filter(id => st.some(x => x.id === id) && !(exB || []).includes(id)); const exSet = new Set(ex); const regSet = new Set(exB || []);
  const absD = new Set(D.abs.filter(x => x.date === day).map(x => x.sid));
  const rk = x => regSet.has(x.id) && !(absD.has(x.id) && !today[x.id]) ? 3 : exSet.has(x.id) ? 2 : absD.has(x.id) ? 1 : 0;
  // 하원함 → 등원함(수업 중) → 등원 예정 → 나머지(결석·결석 통보·예정 없음) — 폰 앱과 같은 순서, 아래 월 표도 이 순서
  const grp = s => { const r = today[s.id]; return r && r.st !== '결석' ? (r.out ? 0 : 1) : !r && rk(s) >= 2 ? 2 : 3; };
  const ord = [...st].sort((x, y) => (grp(x) - grp(y)) || (rk(y) - rk(x)) || (exSet.has(x.id) && exSet.has(y.id) ? ex.indexOf(x.id) - ex.indexOf(y.id) : x.name.localeCompare(y.name, 'ko')));
  const rows = ord.map(s => {
    const c = [0, 0];
    const cells = days.map(d => {
      const r = (D.att[d] || {})[s.id]; if (r) c[isIn(r) ? 0 : 1]++;
      const ab = !r && absOf(s.id, d);
      const k = !r ? (ab ? 'bad' : '') : !isIn(r) ? 'bad' : (r.out || d === TODAY ? 'ok' : 'warn');
      const t = !r && ab ? (ab.grp ? '미등원 일정: ' : '결석 통보: ') + ab.reason + (ab.ok ? '' : ' (확인 전)') + ' · 눌러서 등·하원 입력' : r ? (isIn(r) ? '등원 ' + (r.at || '') + (r.out ? ' / 하원 ' + lateLabel(r.out) : ' / 하원 기록 없음') : '결석') + ' · 눌러서 수정' : '눌러서 등·하원 입력';
      return '<td class="c ' + k + (d === TODAY ? ' tdy' : '') + (d === day && d !== TODAY ? ' tdy' : '') + '" title="' + esc(t) + '" data-a="attEdit" data-id="' + s.id + '" data-v="' + d + '">' + (r ? (isIn(r) ? '●' : '결') : ab ? '통' : '') + '</td>';
    }).join('');
    return '<tr><th class="nm">' + esc(s.name) + '</th>' + cells + '<td class="sum">' + c[0] + '</td><td class="sum">' + c[1] + '</td></tr>';
  }).join('');
  const plan = exB || ex.length;
  const tag = s => { const r = today[s.id]; if (exSet.has(s.id)) return !r ? chip('보충 예정', 'pri') : r.st === '결석' ? chip('결석', 'bad') : r.out ? chip('완료', 'pri') : chip('수업중', 'ok'); const e = regSet.has(s.id); const ab = !r && absD.has(s.id); return clsChip(r, e, ab); };
  let prevG = null;
  const todayRows = ord.map(s => { const r = today[s.id]; const ab = !r && absOf(s.id, day); const g = grp(s); const dim = plan && rk(s) === 0 && !r;
    const sep = g !== prevG ? '<tr><td colspan="4" class="sub" style="padding-top:10px;font-weight:700">' + ['하원', '수업 중', '등원 예정', '그 외 학생'][g] + '</td></tr>' : ''; prevG = g;
    return sep + '<tr' + (dim ? ' style="opacity:.5"' : '') + '><td><b>' + esc(s.name) + '</b></td>' + (plan ? '<td>' + tag(s) + '</td>' : '') + '<td>' + (ab ? chip(ab.grp ? '미등원 일정' : '결석 통보', 'bad') + ' <span class="sub">' + esc(ab.reason) + '</span>' : attChip(r)) + '</td><td class="r">' + (day === off(0) ? (!r ? '<button class="btn xs" data-a="fIn" data-id="' + s.id + '" title="지금 시각으로 등원 처리하고 등원 알림만 보내요">등원 처리</button> ' : r.st !== '결석' && !r.out ? (D.logs.some(g => g.sid === s.id && g.date === day) ? '<button class="btn xs" data-a="fOut" data-id="' + s.id + '" title="하원 알림과 함께 오늘 수업 내용·평가 결과를 보내요">하원 처리</button> ' : '<button class="btn xs" data-a="fOut" data-id="' + s.id + '" title="수업 기록이 없는 학생(자습): 하원 알림만 보내고 수업 기록 목록에서 빠져요">자습 하원</button> ') : '') : '') + '<button class="btn xs ghost" data-a="attEdit" data-id="' + s.id + '" data-v="' + day + '">' + (r ? '수정' : '입력') + '</button></td></tr>'; }).join('');
  return '<h1>출결' + tip('달력 칸이나 [수정]을 누르면 등원·하원 시각을 직접 입력·수정·삭제할 수 있어요. 학부모 자동 알림·와이파이 자동 등원·출결 태블릿은 [설정]에 있어요.') + '</h1>' + dayBar(day, isT) +
    (pending().length ? '<section class="card hl"><h2>등원 승인 대기 ' + pending().length + '</h2>' + reqRows() + '</section>' : '') +
    '<section class="card"><h2>' + dayLbl + ' 등·하원 <span class="sub">' + fmtD(day) + '</span></h2><table><tbody>' + (todayRows || '<tr><td class="empty">학생이 없어요</td></tr>') + '</tbody></table></section>' + nvCard() +
    '<div class="bar"><button class="btn sm ghost" data-a="calM" data-v="-1">‹ 이전 달</button><b class="mon">' + y + '년 ' + m + '월</b><button class="btn sm ghost" data-a="calM" data-v="1">다음 달 ›</button></div>' +
    '<section class="card scroll"><table class="att"><thead><tr><th class="nm">학생</th>' + head + '<th>등원</th><th>결석</th></tr></thead><tbody>' + (rows || '<tr><td class="empty">학생이 없어요</td></tr>') + '</tbody></table><p class="sub legend">' + chip('● 등원·하원', 'ok') + ' ' + chip('● 하원 기록 없음', 'warn') + ' ' + chip('결 결석', 'bad') + ' ' + chip('통 결석 통보', 'bad') + ' 칸에 마우스를 올리면 시각이 보여요.</p></section>';
}
async function myIp() {
  const t = (u, ms) => Promise.race([fetch(u, { cache: 'no-store' }), new Promise((_, j) => setTimeout(() => j(new Error('timeout')), ms))]);
  try { const r = await t('https://api.ipify.org?format=json', 5000); const j = await r.json(); if (j && j.ip) return j.ip; } catch (e) { }
  try { const r = await t('https://ipv4.icanhazip.com', 5000); return (await r.text()).trim(); } catch (e) { }
  return '';
}
const isAcademyPc = () => { try { return localStorage.getItem('tmm-academy-pc') === '1'; } catch (e) { return false; } };
let wifiSyncAt = 0;
async function wifiAutoSync(force) {
  if (!isOwnerMe() || !isAcademyPc() || !D.cfg || D.cfg.wifiAuto === false && (D.cfg.wifiIps || []).length) return;
  if (!force && Date.now() - wifiSyncAt < 10 * 60 * 1000) return; wifiSyncAt = Date.now();
  const ip = await myIp(); if (!ip) return; const cur = D.cfg.wifiIps || []; if (cur.includes(ip) && D.cfg.wifiAuto) return;
  const l = cur.filter(x => x !== ip).concat(ip).slice(-6);
  try { await updateDoc(doc(db, 'config', 'main'), { wifiIps: l, wifiAuto: true }); toast('교습소 인터넷 주소를 자동으로 갱신했어요 (' + ip + ')'); } catch (e) { console.warn('wifiAutoSync', e); }
}

function wifiSection() {
  if (!isOwnerMe()) return ''; const c = D.cfg || {}; const ips = c.wifiIps || []; const on = !!(c.wifiAuto && ips.length);
  return '<section class="card"><h2>와이파이 자동 등원 ' + (on ? chip('켜짐', 'ok') : chip('꺼짐')) + '</h2><p class="sub">학생이 교습소 와이파이에 연결된 상태로 앱을 열면 승인 없이 바로 등원돼요 (원장님께 알림). 와이파이가 아니면 지금처럼 [등원하기] → 승인. 하원은 기존 방식 그대로예요.</p>' +
    (ips.length ? '<p>등록된 교습소 인터넷 주소: <b>' + ips.map(esc).join(', ') + '</b></p>' : '') +
    '<div class="bar"><button class="btn sm" data-a="wifiReg">이 PC가 연결된 인터넷을 교습소로 등록</button>' + (ips.length ? '<button class="btn sm ghost" data-a="wifiTog">' + (c.wifiAuto ? '끄기' : '켜기') + '</button><button class="btn sm ghost" data-a="wifiClr">등록 지우기</button>' : '') + '</div>' +
    '<label class="sw" style="justify-content:flex-start;gap:8px;margin-top:6px;flex-wrap:wrap"><input type="checkbox" id="wifiPc"' + (isAcademyPc() ? ' checked' : '') + '> <b>이 PC는 교습소 PC</b> — 관리자 페이지를 열어 두면 교습소 인터넷 주소를 자동으로 갱신해요</label>' +
    '<p class="sub">교습소 PC마다 한 번씩 체크해 두세요 (여러 대 가능, 1층·2층 인터넷이 달라도 모두 등록돼요). 집 PC에서는 체크하지 마세요. 최근 주소 6개까지 기억해요.</p></section>';
}
function attModal() {
  const s = stu(V.attSid) || {}; const d = V.attDate; const r = (D.att[d] || {})[V.attSid];
  const st = r ? (isIn(r) ? 'in' : 'abs') : 'in';
  return '<div class="mbg" data-a="close"><form class="modal" id="attF"><h2>' + esc(s.name || '') + ' · ' + fmtD(d) + '</h2>' +
    '<label>상태<select id="atSt">' + opt('in', st, '등원') + opt('abs', st, '결석') + '</select></label>' +
    '<div class="row2"><label>등원 시각<input type="time" id="atIn" value="' + esc(r && r.at ? r.at : ((D.req || []).find(x => x.sid === V.attSid && x.st === 'pending' && x.date === V.attDate) || {}).at || '') + '"></label><label>하원 시각<input type="time" id="atOut" value="' + esc(r && r.out ? r.out : '') + '"></label></div>' +
    '<label class="sw" style="justify-content:flex-start;gap:8px;margin:4px 0 8px"><input type="checkbox" id="atNoti"' + (d === TODAY ? ' checked' : '') + '> 학부모님께 알림 보내기</label>' +
    '<p class="sub">하원이 자정을 넘기면 그대로 01:30처럼 넣으세요 (새벽 3시까지는 이 날 하원으로 기록). 하원 시각을 비우면 하원 전 상태로 남아요. 알림을 끄고 저장하면 기록만 조용히 고쳐져요.</p>' +
    '<div class="mf">' + (r ? '<button type="button" class="btn ghost danger" data-a="attDel">기록 삭제</button>' : '') + '<span style="flex:1"></span><button type="button" class="btn ghost" data-a="close">취소</button><button class="btn" type="submit">저장</button></div></form></div>';
}

const ratioOf = l => { const c = +l.c || 0, p = +l.p || 0, t = c + p; return t ? Math.round(c / t * 100) : 50; };
function defaultsFor(s, sj) {
  if (!sj) { const l0 = latest(s.id); sj = l0 ? subjOf(l0) : '수학'; }
  const l = sortLogs(D.logs.filter(x => x.sid === s.id && subjOf(x) === sj && x.unit)).pop() || latestIn(s.id, sj); const course = l ? l.course : (sj === '수학' ? s.course : defCourse(s.grade, sj));
  const unit = (l && l.unit) || (unitsOf(s.id, course)[0] || null); const c = l ? Math.round(ratioOf(l) / 10) * 10 : 50;
  return { subj: sj, course, unit, c, pp: 100 - c };
}
const opt = (v, cur, label) => '<option value="' + esc(v) + '"' + (v === cur ? ' selected' : '') + '>' + esc(label ?? v) + '</option>';
const realSid = k => String(k).split('-')[0];
// 평가·문제 결과 → 수업 기록 미리 채우기: 그날 아직 수업 기록을 저장 안 한 학생이면, 그날 넣은 평가 결과의 과목·과정·단원으로 줄을 미리 만들어 둬요
// (저장은 원장님이 확인하고 직접 눌러야 해요. 단원 없이 범위만 적은 평가는 그 범위를 메모로)
function logPre(sid, day) {
  day = day || curDay(); if (D.logs.some(l => l.sid === sid && l.date === day)) return [];
  const out = [], seen = new Set();
  D.tests.filter(t => t.sid === sid && t.date === day && !t.of).sort((a, b) => (a.ts || 0) - (b.ts || 0)).forEach(t => {
    const subj = TSUBJS.includes(t.subj) ? t.subj : '수학'; const course = t.course && CUR[t.course] !== undefined && Object.keys(BY_SUBJ[subj] || {}).includes(t.course) ? t.course : null; if (!course) return;
    const pick = unitPick(sid, course); const us = (t.units || []).filter(u => pick.includes(u));
    const items = us.length ? us.map(u => ({ unit: u, memo: '' })) : [{ unit: '', memo: String(t.title || (t.units || []).join(', ') || t.kind || '').slice(0, 60) }];
    items.forEach(it => { const k = subj + '|' + course + '|' + it.unit + '|' + it.memo; if (seen.has(k)) return; seen.add(k); out.push(Object.assign({ subj, course, kind: t.kind }, it)); });
  });
  return out.slice(0, 6);
}
const logCount = sid => (V.logN && V.logN[sid]) || logPre(sid).length || 1;
const logKeys = sid => Array.from({ length: logCount(sid) }, (_, k) => k ? sid + '-' + k : sid);
// 개념 ↔ 문제풀이 한 줄 슬라이더 (10% 단위). 저장은 lpc(개념)·lpp(문제, 숨김) 값으로
function cpSlider(key, c, off) {
  c = +c || 0; return '<div class="cps' + (off ? ' off' : '') + '" style="--v:' + c + '%"><span class="cpl">개념 <b>' + c + '</b>%</span>' +
    '<input type="range" class="cpr" id="lpc_' + key + '" min="0" max="100" step="10" value="' + c + '"' + (off ? ' disabled' : '') + '>' +
    '<span class="cpp">문제 <b>' + (100 - c) + '</b>%</span><input type="hidden" id="lpp_' + key + '" value="' + (100 - c) + '"' + (off ? ' disabled' : '') + '></div>';
}
function cpPaint(el) { const w = el.closest('.cps'); if (!w) return; const c = +el.value || 0; w.style.setProperty('--v', c + '%'); w.querySelector('.cpl b').textContent = c; w.querySelector('.cpp b').textContent = 100 - c; const h = document.getElementById(el.id.replace('lpc_', 'lpp_')); if (h) h.value = String(100 - c); }
// 항목 비중: 한 막대를 줄 수만큼 나누고, 경계를 끌어서 5% 단위로 조정 (값은 각 줄의 숨김 lw_ 칸에)
// 처음엔 똑같이 나눔: 2줄 50·50, 4줄 25씩. 딱 안 나뉘면(3줄 등) 남는 1%씩 앞줄부터 (34·33·33)
const evenW = (n, k) => Math.floor(100 / n) + (k < 100 % n ? 1 : 0);
const CIRC = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧'];
function wBar(sid, n) { return '<div class="wbar" data-sid="' + sid + '">' + Array.from({ length: n }, (_, i) => '<div class="wseg w' + (i % 4) + '"><b>' + CIRC[i] + '</b> <span class="wnm"></span> <i></i></div>').join('') + Array.from({ length: n - 1 }, (_, i) => '<div class="wh" data-i="' + i + '"></div>').join('') + '</div>'; }
function wVals(sid) { return logKeys(sid).map(k => +(document.getElementById('lw_' + k) || {}).value || 0); }
function wPaint(bar) {
  const sid = bar.dataset.sid; const ks = logKeys(sid); const v = wVals(sid); let acc = 0;
  bar.querySelectorAll('.wseg').forEach((sg, i) => { sg.style.left = acc + '%'; sg.style.width = v[i] + '%'; const u = document.getElementById('lu_' + ks[i]); const m = document.getElementById('lm_' + ks[i]); sg.querySelector('.wnm').textContent = (u && u.value) || (m && m.value) || ''; sg.querySelector('i').textContent = v[i] + '%'; sg.title = CIRC[i] + ' ' + v[i] + '%'; acc += v[i]; });
  let a2 = 0; bar.querySelectorAll('.wh').forEach((h, i) => { a2 += v[i]; h.style.left = a2 + '%'; });
}
// 화면을 다시 그릴 때 줄 수가 바뀌었는데(평가 결과로 채운 줄이 늘거나 줄어듦 등) 예전 비중 값이 남아 합이 100이 아니면 → 고르게 다시 나눔
function wFix(bar) {
  const ks = logKeys(bar.dataset.sid); const v = wVals(bar.dataset.sid); if (v.reduce((a, b) => a + b, 0) === 100 && v.every(x => x >= 10)) return;
  const n = ks.length; ks.forEach((k, i) => { const el = document.getElementById('lw_' + k); if (el) el.value = String(evenW(n, i)); });
}
function logPaint() { document.querySelectorAll('.cpr').forEach(cpPaint); document.querySelectorAll('.wbar').forEach(b => { wFix(b); wPaint(b); }); }


function pLog() {
  const day = curDay(); const isT = day === off(0) || day === ds(new Date());
  const a = D.att[day] || {};
  // 수업 기록 없이 하원한 학생(자습 하원)은 목록에서 빼요
  const inT = s => (a[s.id] && a[s.id].st !== '결석' && !(a[s.id].out && !D.logs.some(l => l.sid === s.id && l.date === day))) || D.logs.some(l => l.sid === s.id && l.date === day);
  const saved = active().filter(s => D.logs.some(l => l.sid === s.id && l.date === day));
  const shown = active().filter(s => (V.logAll || inT(s)) && (V.logDone || !saved.includes(s))); const hidden = active().length - active().filter(inT).length;
  const rows = shown.map(s => {
    const done = D.logs.filter(l => l.sid === s.id && l.date === day); const came = a[s.id] && a[s.id].st !== '결석'; const keys = logKeys(s.id);
    const nK = keys.length;
    return keys.map((key, k) => {
      const wDef = evenW(nK, k);
      const kv = id => V.keep && V.keep[id + key] && V.keep[id + key].v;
      const pre = !done.length ? logPre(s.id, day)[k] : null;
      // 평가 결과가 새로 들어온(바뀐) 줄은 화면에 남아 있던 예전 과목·과정·단원 칸 값을 버리고 평가 내용으로 채워요 — 한 번만. 그 뒤 직접 고친 값은 그대로 (메모는 건드리지 않음)
      { const ps = V.logPreSig || (V.logPreSig = {}); const sig = pre ? [day, pre.subj, pre.course, pre.unit, pre.memo].join('|') : '';
        if (sig && ps[key] !== sig && V.keep) ['lj_', 'lc_', 'lu_', 'lpc_', 'lpp_'].forEach(p => { delete V.keep[p + key]; });
        if (sig) ps[key] = sig; else delete ps[key]; }
      const kj = kv('lj_') || (pre && pre.subj); const d = defaultsFor(s, SUBJS.includes(kj) ? kj : null);
      if (pre && !kv('lc_') && !kv('lu_')) { d.course = pre.course; d.unit = pre.unit; d.c = 30; d.pp = 70; } const kc = kv('lc_'); if (kc && CUR[kc] !== undefined && kc !== d.course && Object.keys(BY_SUBJ[d.subj]).includes(kc)) { d.course = kc; d.unit = null; }
      const first = k === 0;
      return '<tr class="' + (came ? 'came' : '') + (first ? '' : ' sub2') + '"><td>' + (first ? '<input type="checkbox" id="lk_' + s.id + '" ' + (came && !done.length ? 'checked' : '') + '>' : '') + '</td><td>' + (first ? '<b>' + esc(s.name) + '</b><div class="sub">' + esc(s.grade) + ' · ' + (a[s.id] ? (a[s.id].st === '결석' ? '결석' : '등원') : '미등원') + '</div>' + (!done.length && logPre(s.id, day).length ? '<div style="font-size:11.5px;color:#7a3fd1;font-weight:700;margin-top:3px">📝 평가 결과로 채움 · 확인 후 저장</div>' : '') + '<button class="btn xs ghost" style="margin-top:4px" data-a="logAdd" data-id="' + s.id + '">+ 단원·과목</button>' : '<span class="sub">↳ ' + (k + 1) + '번째</span>' + (k === keys.length - 1 ? ' <button class="btn xs ghost" data-a="logDelRow" data-id="' + s.id + '" title="이 줄 빼기">✕</button>' : '')) + '</td>' +
        '<td><select id="lj_' + key + '" data-sid="' + key + '" class="lj" style="min-width:78px">' + SUBJS.map(x => opt(x, d.subj)).join('') + '</select></td>' +
        '<td><select id="lc_' + key + '" data-sid="' + key + '" class="lc">' + courseOpts(d.subj, d.course) + '</select></td>' +
        '<td><select id="lu_' + key + '" data-sid="' + key + '" class="lu">' + unitPick(s.id, d.course).map(u => { const x = lastOf(s.id, d.course, u); return opt(u, d.unit, (x ? '• ' : '') + u); }).join('') + opt('', d.unit === '' ? '' : null, '단원 없이 (메모 필수)') + '</select></td>' +
        '<td>' + cpSlider(key, d.c, d.subj === ACT) + (nK > 1 ? '<input type="hidden" class="lw" id="lw_' + key + '" data-sid="' + key + '" value="' + wDef + '">' : '') + '</td>' +
        '<td><input id="lm_' + key + '" value="' + esc(pre && pre.memo && !kv('lm_') ? pre.memo : '') + '" placeholder="' + (first ? '특별한 일만 (단원 없이 기록하면 필수)' : '이 줄 메모 (단원 없이 기록하면 필수)') + '"></td>' +
        '<td>' + (first && done.length ? chip('오늘 ' + done.length + '건 저장됨', 'ok') : '') + '</td>' +
        '<td class="r">' + (first ? '<button class="btn xs" data-a="saveLog" data-id="' + s.id + '">저장</button>' : '') + '</td></tr>';
    }).join('') + (nK > 1 ? '<tr class="sub2 wrow"><td></td><td><span class="sub" style="font-weight:700">항목 비중</span><div class="sub" style="font-size:11px">경계를 끌어서 조정</div></td><td colspan="6">' + wBar(s.id, nK) + '</td><td></td></tr>' : '');
  }).join('');
  return '<h1>수업 기록' + tip((isT ? '오늘' : '그날') + ' 등원한 학생만 보여요. 두 단원·과목 이상 했으면 [+ 단원·과목]. 개념 비중을 고르면 문제풀이는 자동(합 100%). 저장하면 하원 버튼이 열리고 학부모·학생에게 공유돼요. 숨길 기록은 아래 최근 기록에서 [비공개].') + '</h1>' + dayBar(day, isT) +
    '<div class="bar"><button class="btn" data-a="saveChecked">체크한 학생 한꺼번에 저장</button><button class="btn ghost" data-a="modal" data-v="act">🎬 다 같이 특별활동</button>' + (hidden ? '<button class="btn sm ghost" style="margin-left:auto" data-a="logAll">' + (V.logAll ? '오늘 등원한 학생만 보기' : '등원 안 한 학생도 보기 (' + hidden + '명)') + '</button>' : '') + '</div>' +
    (saved.length ? '<p class="sub" style="margin:0 0 8px">✅ 저장 완료 ' + saved.length + '명: ' + saved.map(x => esc(x.name)).join(', ') + ' <button class="btn xs ghost" data-a="logDone">' + (V.logDone ? '저장한 학생 숨기기' : '저장한 학생도 보기 (기록 추가)') + '</button></p>' : '') +
    '<section class="card scroll"><table class="log"><thead><tr><th></th><th>학생</th><th>과목</th><th>진도 과정</th><th>단원</th><th>개념 ↔ 문제풀이</th><th>특별 메모</th><th></th><th></th></tr></thead><tbody>' + (rows || '<tr><td colspan="9" class="empty">' + (saved.length ? '등원한 학생 기록을 모두 저장했어요 👍' : '아직 오늘 등원한 학생이 없어요') + '</td></tr>') + '</tbody></table></section>' +
    testCard(day) + '<section class="card"><h2>최근 기록</h2>' + recentLogs() + '</section>';
}

export { attModal, cpPaint, defaultsFor, logCount, logKeys, logPaint, myIp, opt, pAtt, pLog, realSid, wPaint, wVals, wifiAutoSync, wifiSection };
