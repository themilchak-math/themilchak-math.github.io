// 평가·문제 결과 — 단원평가, 시험범위평가, 모의고사, 그날 푼 문제 등 "몇 문제 중 몇 개 틀림"을 원장님이 입력
// 저장: tests/<자동id> { sid, date, kind, title, total, wrong, memo, by, ts } · 학부모·학생 앱 학습기록 탭에 보여요
export const TEST_KINDS = ['단원평가', '시험범위평가', '모의고사', '오늘 푼 문제', '기타'];
export const scoreOf = t => { const n = +t.total || 0, w = Math.min(n, +t.wrong || 0); return { n, w, ok: n - w, pct: n ? Math.round((n - w) / n * 100) : 0 }; };
export const testText = (t, name) => { const s = scoreOf(t); return (name ? name + ' · ' : '') + t.kind + (t.title ? '(' + t.title + ')' : '') + ' ' + s.n + '문제 중 ' + s.w + '개 틀렸어요 · 정답률 ' + s.pct + '%'; };
const col = p => p >= 90 ? '#1a7f4b' : p >= 70 ? '#2b54d6' : p >= 50 ? '#b26a00' : '#c62828';

// 입력값 확인 → 저장할 데이터 (틀린 값이면 Error)
export function testData(f) {
  const total = Math.floor(+f.total), wrong = Math.floor(+f.wrong || 0);
  if (!f.sid) throw new Error('학생을 골라 주세요');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date || '')) throw new Error('날짜를 골라 주세요');
  if (!TEST_KINDS.includes(f.kind)) throw new Error('종류를 골라 주세요');
  if (!(total >= 1 && total <= 500)) throw new Error('전체 문제 수를 1~500으로 적어 주세요');
  if (!(wrong >= 0 && wrong <= total)) throw new Error('틀린 문제 수는 0~' + total + ' 사이로 적어 주세요');
  return { sid: f.sid, date: f.date, kind: f.kind, title: String(f.title || '').trim().slice(0, 40), total, wrong, memo: String(f.memo || '').trim().slice(0, 200), by: f.by || '', ts: Date.now() };
}

// 목록 html · o: { esc, fmtD, del(삭제 버튼 속성 이름: 'data-a'|'data-act'), arm(삭제 확인 중인 id), name(sid→이름, 여러 학생일 때) }
export function testsHtml(list, o) {
  const l = [...(list || [])].sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : (b.ts || 0) - (a.ts || 0));
  if (!l.length) return '<p class="empty" style="margin:0">아직 입력한 결과가 없어요</p>';
  return l.map(t => {
    const s = scoreOf(t), c = col(s.pct);
    return '<div style="padding:10px 0;border-top:1px solid var(--line,#e6e8ef)"><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">' +
      '<b style="font-size:14px">' + o.fmtD(t.date) + '</b><span class="chip">' + o.esc(t.kind) + '</span>' + (o.name ? '<b>' + o.esc(o.name(t.sid)) + '</b>' : '') + (t.title ? '<span>' + o.esc(t.title) + '</span>' : '') +
      '<span style="margin-left:auto;font-weight:800;color:' + c + '">' + s.pct + '%</span>' +
      (o.del ? '<button class="btn sm ghost" ' + o.del + '="testDel" data-id="' + t.id + '">' + (o.arm === t.id ? '한 번 더 누르면 삭제' : '삭제') + '</button>' : '') + '</div>' +
      '<div style="display:flex;align-items:center;gap:10px;margin-top:6px"><div style="flex:1;height:8px;border-radius:4px;background:#eceef4;overflow:hidden"><div style="height:100%;width:' + s.pct + '%;background:' + c + '"></div></div>' +
      '<span style="font-size:13px;white-space:nowrap">' + s.n + '문제 중 <b style="color:' + (s.w ? '#c62828' : '#1a7f4b') + '">' + s.w + '개 틀림</b> (맞음 ' + s.ok + ')</span></div>' +
      (t.memo ? '<div class="sub" style="margin-top:4px;font-size:13px">' + o.esc(t.memo) + '</div>' : '') + '</div>';
  }).join('');
}

// 입력 폼 html (ids: tS 학생, tD 날짜, tK 종류, tT 제목·범위, tN 전체, tW 틀림, tM 메모)
export function testFormHtml(o) {
  return (o.students ? '<label class="f"><span>학생</span><select id="tS"><option value="">학생 선택</option>' + o.students.map(x => '<option value="' + x.id + '"' + (x.id === o.sid ? ' selected' : '') + '>' + o.esc(x.name) + (x.grade ? ' (' + o.esc(x.grade) + ')' : '') + '</option>').join('') + '</select></label>' : '') +
    '<label class="f"><span>날짜</span><input type="date" id="tD" value="' + o.date + '"></label>' +
    '<label class="f"><span>종류</span><select id="tK">' + TEST_KINDS.map(k => '<option>' + k + '</option>').join('') + '</select></label>' +
    '<label class="f"><span>단원·범위 (선택)</span><input id="tT" maxlength="40" placeholder="예: 도형의 닮음, 2학기 중간고사 범위, 3월 모의고사"></label>' +
    '<div style="display:flex;gap:10px"><label class="f" style="flex:1"><span>전체 문제 수</span><input id="tN" type="number" inputmode="numeric" min="1" max="500" placeholder="20"></label><label class="f" style="flex:1"><span>틀린 문제 수</span><input id="tW" type="number" inputmode="numeric" min="0" max="500" placeholder="3"></label></div>' +
    '<label class="f"><span>메모 (선택 · 학부모님도 봐요)</span><input id="tM" maxlength="200" placeholder="예: 서술형 2문제 감점, 계산 실수 주의"></label>';
}
