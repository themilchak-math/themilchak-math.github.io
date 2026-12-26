// 평가·문제 결과 — 단원평가, 시험범위평가, 모의고사, 그날 푼 문제 등 "몇 문제 중 몇 개 틀림"을 원장님이 입력
// 저장: tests/<자동id> { sid, date, kind, subj, course, units[], title, total, wrong, memo, by, ts, (다시 풀기면) of, round, pk }
// 과목·진도 과정·단원은 수업 기록과 같은 목록(subjects.js)에서 눌러서 골라요 (단원은 여러 개 가능, 안 고르면 전 범위) · 학부모·학생 앱 학습기록 탭에 보여요
export const TEST_KINDS = ['단원평가', '시험범위평가', '모의고사', '오늘 푼 문제', '클리닉문제', '기타'];
// 예전 이름으로 저장된 기록도 새 이름으로 보여요
export const kindName = k => k === '숙제 클리닉' ? '클리닉문제' : (k || '');
export const scoreOf = t => { const n = +t.total || 0, w = Math.min(n, +t.wrong || 0); return { n, w, ok: n - w, pct: n ? Math.round((n - w) / n * 100) : 0 }; };
// 단원 대신(또는 같이) 고를 수 있는 시험 범위
export const RANGE_TAGS = ['중간고사 범위', '기말고사 범위'];
export const testScope = t => [t.subj, (t.units || []).join(', ') || (t.course && t.course !== t.subj ? t.course : ''), t.title].filter(Boolean).join(' · ');
export const testText = (t, name) => { const s = scoreOf(t); const sc = testScope(t); return (name ? name + ' · ' : '') + kindName(t.kind) + (sc ? '(' + sc + ')' : '') + ' ' + s.n + '문제 중 ' + s.w + '개 틀렸어요 · 정답률 ' + s.pct + '%'; };
const col = p => p >= 90 ? 'light-dark(#1a7f4b,#3ccf7d)' : p >= 70 ? 'light-dark(#2b54d6,#8496ff)' : p >= 50 ? 'light-dark(#b26a00,#f0b440)' : 'light-dark(#c62828,#ff7a5c)';

// 오답 다시 풀기: 이미 입력한 시험(of)에서 틀린 문제를 다시 풀어 본 결과 (여러 번 가능, round 2차·3차…)
export const RE_KIND = '오답 다시 풀기';
// 그 시험의 다시 풀기 기록들 (입력 순서)
export const retriesOf = (all, id) => (all || []).filter(x => x.of === id).sort((a, b) => (a.ts || 0) - (b.ts || 0));
// 다음 다시 풀기 때 기본 문제 수 = 마지막 시도에서 아직 틀린 수
export const nextReTotal = (all, p) => { const r = retriesOf(all, p.id); return +((r.length ? r[r.length - 1] : p).wrong) || 0; };

// 입력값 확인 → 저장할 데이터 (틀린 값이면 Error)
export function testData(f) {
  const total = Math.floor(+f.total), wrong = Math.floor(+f.wrong || 0);
  if (!f.sid) throw new Error('학생을 골라 주세요');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date || '')) throw new Error('날짜를 골라 주세요');
  if (!(f.of ? f.kind === RE_KIND : TEST_KINDS.includes(f.kind))) throw new Error('종류를 골라 주세요');
  if (!(total >= 1 && total <= 500)) throw new Error(f.of ? '다시 푼 문제 수를 1 이상으로 적어 주세요' : '전체 문제 수를 1~500으로 적어 주세요');
  if (!(wrong >= 0 && wrong <= total)) throw new Error((f.of ? '아직 틀린' : '틀린') + ' 문제 수는 0~' + total + ' 사이로 적어 주세요');
  const units = (Array.isArray(f.units) ? f.units : []).map(u => String(u).slice(0, 40)).filter(Boolean).slice(0, 10);
  const d = { sid: f.sid, date: f.date, kind: f.kind, subj: String(f.subj || '').slice(0, 10), course: String(f.course || '').slice(0, 30), units, title: String(f.title || '').trim().slice(0, 40), total, wrong, memo: String(f.memo || '').trim().slice(0, 200), by: f.by || '', ts: Date.now() };
  if (f.of) Object.assign(d, { of: String(f.of), round: Math.max(1, Math.min(20, Math.floor(+f.round) || 1)), pk: String(f.pk || '').slice(0, 20) });
  return d;
}
// 다시 풀기 저장 데이터: 원래 시험(p)의 과목·단원을 그대로 물려받아요
export function reData(p, all, f) {
  const r = retriesOf(all, p.id);
  return testData({ sid: p.sid, date: f.date, kind: RE_KIND, subj: p.subj, course: p.course, units: p.units, title: p.title, total: f.total, wrong: f.wrong, memo: f.memo, by: f.by, of: p.id, round: r.length + 1, pk: p.kind });
}

const hhmm = ts => { if (!ts) return ''; const d = new Date(ts); const h = d.getHours(), m = d.getMinutes(); return (h < 12 ? '오전 ' : '오후 ') + ((h % 12) || 12) + ':' + String(m).padStart(2, '0'); };
const bar = (s, c) => '<div style="flex:1;height:8px;border-radius:4px;background:#eceef4;overflow:hidden"><div style="height:100%;width:' + s.pct + '%;background:' + c + '"></div></div>';

// 목록 html · o: { esc, fmtD, del(버튼 속성 이름: 'data-a'|'data-act' · 있으면 원장님 화면), arm(삭제 확인 중인 id), name(sid→이름), all(다시 풀기 기본값 계산용 전체 목록), reOpen(다시 풀기 입력 중인 시험 id), today }
// 문제 수 고르기: 마우스로 1~50(틀림은 0~50), 그보다 많으면 [51 이상…]에서 직접 입력
// 전체(link=틀림 칸 id)를 고르면 틀림 칸은 0 ~ 전체 수까지만 나와요
if (typeof window !== 'undefined') window.__numPick = (el, link) => {
  if (el.value === 'more') { const n = parseInt(prompt('몇 개인가요? (51~500)'), 10); if (n > 50 && n <= 500) { const op = document.createElement('option'); op.value = op.textContent = n; el.insertBefore(op, el.lastChild); el.value = String(n); } else el.value = ''; }
  const w = link && document.getElementById(link); if (!w) return;
  const max = +el.value || 50; const cur = w.value; const keep = cur !== '' && +cur <= max ? cur : '';
  let h = '<option value="">선택</option>'; for (let i = 0; i <= max; i++) h += '<option>' + i + '</option>'; if (!el.value) h += '<option value="more">51 이상…</option>';
  w.innerHTML = h; w.value = keep;
};
export function numPick(id, min, val, link, max) {
  const v = val === '' || val == null ? '' : String(val); const top = Math.min(50, max || 50);
  let h = '<select id="' + id + '" style="width:auto;min-width:76px" onchange="__numPick(this' + (link ? ',\'' + link + '\'' : '') + ')"><option value="">선택</option>';
  for (let i = min; i <= top; i++) h += '<option' + (String(i) === v ? ' selected' : '') + '>' + i + '</option>';
  if (+v > top) h += '<option selected>' + v + '</option>';
  return h + (top >= 50 ? '<option value="more">51 이상…</option>' : '') + '</select>';
}
export function testsHtml(list, o) {
  const all = list || [];
  const ids = new Set(all.map(t => t.id));
  // 날짜는 최근 날짜가 위로, 같은 날은 입력한 시간 순서대로(먼저 본 시험이 위) ①②③ 번호와 입력 시각을 붙여요
  // 다시 풀기는 원래 시험 바로 아래에 ↳ 로 (원래 시험이 목록에 없으면 따로 한 줄)
  const l = all.filter(t => !(t.of && ids.has(t.of))).sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : (a.ts || 0) - (b.ts || 0));
  const nOf = {}; l.forEach(t => { nOf[t.date] = (nOf[t.date] || 0) + 1; }); const seq = {}; const NUM = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮';
  const noOf = {}; l.forEach(t => { seq[t.date] = (seq[t.date] || 0) + 1; noOf[t.id] = seq[t.date]; }); // 번호는 입력한 순서(① 먼저 본 시험)
  if (o.order === 'pct') l.sort((a, b) => scoreOf(a).pct - scoreOf(b).pct || (b.ts || 0) - (a.ts || 0)); // 점수 낮은 순 (다시 볼 것부터)
  else if (o.newFirst) l.sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : (b.ts || 0) - (a.ts || 0)); // 선생님 화면: 방금 넣은 결과가 맨 위
  if (!l.length) return '<p class="empty" style="margin:0">아직 입력한 결과가 없어요</p>';
  const A = o.del;
  // 문제 수 고치기 (o.edit): [수정] → 그 줄에서 전체·틀린 개수·메모를 바로 고쳐 저장
  const edBtn = t => A && o.edit && o.edOpen !== t.id ? '<button class="btn sm ghost" ' + A + '="testEd" data-id="' + t.id + '">수정</button>' : '';
  const edForm = t => A && o.edit && o.edOpen === t.id ? '<div style="margin:8px 0 0 14px;padding:10px;border:1.5px dashed #d0731b;border-radius:10px;display:flex;gap:8px;flex-wrap:wrap;align-items:center;font-size:13px;background:#fffaf3">' +
    '<b>✏️ 고치기</b><label style="display:flex;align-items:center;gap:4px">' + (t.of ? '다시 푼 문제' : '전체') + numPick('eN', 1, String(t.total), 'eW') + '개</label>' +
    '<label style="display:flex;align-items:center;gap:4px;color:#c62828">' + (t.of ? '아직 틀림' : '틀림') + numPick('eW', 0, String(t.wrong), '', +t.total || 50) + '개</label>' +
    '<input id="eM" maxlength="200" value="' + o.esc(t.memo || '') + '" placeholder="메모 (선택)" style="flex:1;min-width:140px"><button class="btn sm" ' + A + '="testEdSave" data-id="' + t.id + '">저장</button><button class="btn sm ghost" ' + A + '="testEd" data-id="">취소</button></div>' : '';
  const delBtn = t => A ? '<button class="btn sm ghost" ' + A + '="testDel" data-id="' + t.id + '">' + (o.arm === t.id ? '한 번 더 누르면 삭제' : '삭제') + '</button>' : '';
  const reRow = r => { const s = scoreOf(r), fixed = s.ok; const c = col(s.pct);
    return '<div style="margin:8px 0 0 14px;padding:8px 10px;border-left:3px solid ' + c + ';background:rgba(0,0,0,.025);border-radius:0 8px 8px 0"><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:13.5px">' +
      '<b>↳ ' + (r.round > 1 ? r.round + '차 ' : '') + '오답 다시 풀기</b><span class="sub" style="font-size:12px">' + o.fmtD(r.date) + (r.ts ? ' ' + hhmm(r.ts) : '') + '</span>' +
      '<span style="margin-left:auto;white-space:nowrap">' + s.n + '문제 중 <b style="color:#1a7f4b">' + fixed + '개 고침</b>' + (s.w ? ' · <b style="color:#c62828">' + s.w + '개 아직 틀림</b>' : ' · <b style="color:#1a7f4b">모두 해결 ✓</b>') + '</span>' + edBtn(r) + delBtn(r) + '</div>' +
      (r.memo ? '<div class="sub" style="margin-top:3px;font-size:12.5px">' + o.esc(r.memo) + '</div>' : '') + edForm(r) + '</div>'; };
  return l.map(t => {
    if (t.of) return '<div style="padding:6px 0;border-top:1px solid var(--line,#e6e8ef)"><span class="sub" style="font-size:12px">' + o.esc(t.pk || '') + ' ' + o.esc(testScope(t)) + (o.name ? ' · ' + o.esc(o.name(t.sid)) : '') + '</span>' + reRow(t) + '</div>';
    const s = scoreOf(t), c = col(s.pct); const k = noOf[t.id]; const no = nOf[t.date] > 1 ? '<b style="color:var(--acc,#2b54d6)">' + (NUM[k - 1] || k + '.') + '</b>' : '';
    const rs = retriesOf(all, t.id); const last = rs.length ? rs[rs.length - 1] : t; const left = +last.wrong || 0;
    const reForm = A && o.reOpen === t.id ? '<div style="margin:8px 0 0 14px;padding:10px;border:1.5px dashed var(--acc,#2b54d6);border-radius:10px;display:flex;gap:8px;flex-wrap:wrap;align-items:center;font-size:13px">' +
      '<b>' + (rs.length + 1 > 1 ? (rs.length + 1) + '차 ' : '') + '오답 다시 풀기</b><label style="display:flex;align-items:center;gap:4px">다시 푼 문제' + (o.pick ? numPick('rN', 1, nextReTotal(all, t) || '', 'rW') : '<input id="rN" type="number" inputmode="numeric" min="1" max="500" value="' + (nextReTotal(all, t) || '') + '" style="width:70px">') + '개</label>' +
      '<label style="display:flex;align-items:center;gap:4px;color:#c62828">그중 아직 틀림' + (o.pick ? numPick('rW', 0, '0', '', nextReTotal(all, t) || 50) : '<input id="rW" type="number" inputmode="numeric" min="0" max="500" placeholder="0" style="width:70px">') + '개</label>' +
      '<input id="rM" maxlength="200" placeholder="메모 (선택)" style="flex:1;min-width:140px"><button class="btn sm" ' + A + '="testReSave" data-id="' + t.id + '">저장</button><button class="btn sm ghost" ' + A + '="testRe" data-id="">취소</button></div>' : '';
    return '<div style="padding:10px 0;border-top:1px solid var(--line,#e6e8ef)"><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">' +
      no + '<b style="font-size:14px">' + o.fmtD(t.date) + '</b>' + (t.ts ? '<span class="sub" style="font-size:12px">' + hhmm(t.ts) + '</span>' : '') + '<span class="chip">' + o.esc(kindName(t.kind)) + '</span>' + (o.name ? '<b>' + o.esc(o.name(t.sid)) + '</b>' : '') + (t.subj ? '<span class="sub" style="font-size:13px">' + o.esc(t.subj + (t.course && t.course !== t.subj ? ' · ' + t.course : '')) + '</span>' : '') + ((t.units || []).length || t.title ? '<span>' + o.esc([(t.units || []).join(', '), t.title].filter(Boolean).join(' · ')) + '</span>' : '') +
      '<span style="margin-left:auto;font-weight:800;color:' + c + '">' + s.pct + '%</span>' +
      (A && left > 0 && o.reOpen !== t.id ? '<button class="btn sm" ' + A + '="testRe" data-id="' + t.id + '">↳ 다시 푼 결과</button>' : '') + edBtn(t) + delBtn(t) + '</div>' +
      '<div style="display:flex;align-items:center;gap:10px;margin-top:6px">' + bar(s, c) +
      '<span style="font-size:13px;white-space:nowrap">' + s.n + '문제 중 <b style="color:' + (s.w ? '#c62828' : '#1a7f4b') + '">' + s.w + '개 틀림</b> (맞음 ' + s.ok + ')</span></div>' +
      (t.memo ? '<div class="sub" style="margin-top:4px;font-size:13px">' + o.esc(t.memo) + '</div>' : '') + edForm(t) + rs.map(reRow).join('') + reForm + '</div>';
  }).join('');
}

// 하원 때 수업 내용과 별도로 한 번에 보내는 '오늘 평가 결과' 알림 (없으면 '') · all: 원래 시험 찾기용
// 시험은 입력 순서대로 ①②③, 오답 다시 풀기는 입력 순서와 상관없이 해당 시험 바로 밑에 ↳ 1차·2차 순서로 붙여요
export function testsNotice(list, name, all) {
  const l = [...(list || [])].sort((a, b) => (a.ts || 0) - (b.ts || 0)); if (!l.length) return '';
  const byId = {}; (all || []).concat(l).forEach(x => { if (x.id) byId[x.id] = x; });
  const inL = new Set(l.map(x => x.id));
  const tops = l.filter(t => !(t.of && inL.has(t.of))); // 다시 풀기인데 원래 시험이 오늘 목록에 없으면(다른 날 시험) 따로 한 줄
  const NUM = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮'; let n = 0;
  const reLine = (r, indent) => { const s = scoreOf(r); return '\n' + indent + '↳ ' + (r.round > 1 ? r.round + '차 ' : '') + '다시 풀기: ' + s.n + '문제 중 ' + s.ok + '개 고침' + (s.w ? ', ' + s.w + '개 아직 틀림' : ', 모두 해결') + (r.memo ? ' · ' + r.memo : ''); };
  return '[평가 결과] ' + name + ' 학생 오늘 평가 결과예요' + tops.map(t => {
    const sc = testScope(t); const s = scoreOf(t); const no = NUM[n++] || n + '.';
    if (t.of) { const p = byId[t.of]; return '\n' + no + ' ' + (p && p.date ? p.date.slice(5).replace('-', '/') + ' ' : '') + (t.pk || '') + (sc ? '(' + sc + ')' : '') + reLine(t, '   '); }
    const kids = l.filter(x => x.of === t.id).sort((a, b) => (a.round || 0) - (b.round || 0) || (a.ts || 0) - (b.ts || 0));
    return '\n' + no + ' ' + kindName(t.kind) + (sc ? '(' + sc + ')' : '') + ' ' + s.n + '문제 중 ' + s.w + '개 틀림 · 정답률 ' + s.pct + '%' + (t.memo ? ' · ' + t.memo : '') + kids.map(r => reLine(r, '   ')).join('');
  }).join('');
}
