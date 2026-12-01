// 평가·문제 결과 — 단원평가, 시험범위평가, 모의고사, 그날 푼 문제 등 "몇 문제 중 몇 개 틀림"을 원장님이 입력
// 저장: tests/<자동id> { sid, date, kind, subj, course, units[], title, total, wrong, memo, by, ts }
// 과목·진도 과정·단원은 수업 기록과 같은 목록(subjects.js)에서 눌러서 골라요 (단원은 여러 개 가능, 안 고르면 전 범위) · 학부모·학생 앱 학습기록 탭에 보여요
export const TEST_KINDS = ['단원평가', '시험범위평가', '모의고사', '오늘 푼 문제', '기타'];
export const scoreOf = t => { const n = +t.total || 0, w = Math.min(n, +t.wrong || 0); return { n, w, ok: n - w, pct: n ? Math.round((n - w) / n * 100) : 0 }; };
export const testScope = t => [t.subj, (t.units || []).join(', ') || (t.course && t.course !== t.subj ? t.course : ''), t.title].filter(Boolean).join(' · ');
export const testText = (t, name) => { const s = scoreOf(t); const sc = testScope(t); return (name ? name + ' · ' : '') + t.kind + (sc ? '(' + sc + ')' : '') + ' ' + s.n + '문제 중 ' + s.w + '개 틀렸어요 · 정답률 ' + s.pct + '%'; };
const col = p => p >= 90 ? '#1a7f4b' : p >= 70 ? '#2b54d6' : p >= 50 ? '#b26a00' : '#c62828';

// 입력값 확인 → 저장할 데이터 (틀린 값이면 Error)
export function testData(f) {
  const total = Math.floor(+f.total), wrong = Math.floor(+f.wrong || 0);
  if (!f.sid) throw new Error('학생을 골라 주세요');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date || '')) throw new Error('날짜를 골라 주세요');
  if (!TEST_KINDS.includes(f.kind)) throw new Error('종류를 골라 주세요');
  if (!(total >= 1 && total <= 500)) throw new Error('전체 문제 수를 1~500으로 적어 주세요');
  if (!(wrong >= 0 && wrong <= total)) throw new Error('틀린 문제 수는 0~' + total + ' 사이로 적어 주세요');
  const units = (Array.isArray(f.units) ? f.units : []).map(u => String(u).slice(0, 40)).filter(Boolean).slice(0, 10);
  return { sid: f.sid, date: f.date, kind: f.kind, subj: String(f.subj || '').slice(0, 10), course: String(f.course || '').slice(0, 30), units, title: String(f.title || '').trim().slice(0, 40), total, wrong, memo: String(f.memo || '').trim().slice(0, 200), by: f.by || '', ts: Date.now() };
}

// 목록 html · o: { esc, fmtD, del(삭제 버튼 속성 이름: 'data-a'|'data-act'), arm(삭제 확인 중인 id), name(sid→이름, 여러 학생일 때) }
export function testsHtml(list, o) {
  // 날짜는 최근 날짜가 위로, 같은 날은 입력한 시간 순서대로(먼저 본 시험이 위) ①②③ 번호와 입력 시각을 붙여요
  const l = [...(list || [])].sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : (a.ts || 0) - (b.ts || 0));
  const nOf = {}; l.forEach(t => { nOf[t.date] = (nOf[t.date] || 0) + 1; }); const seq = {}; const NUM = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮';
  const hhmm = ts => { if (!ts) return ''; const d = new Date(ts); const h = d.getHours(), m = d.getMinutes(); return (h < 12 ? '오전 ' : '오후 ') + ((h % 12) || 12) + ':' + String(m).padStart(2, '0'); };
  if (!l.length) return '<p class="empty" style="margin:0">아직 입력한 결과가 없어요</p>';
  return l.map(t => {
    const s = scoreOf(t), c = col(s.pct); seq[t.date] = (seq[t.date] || 0) + 1; const no = nOf[t.date] > 1 ? '<b style="color:var(--acc,#2b54d6)">' + (NUM[seq[t.date] - 1] || seq[t.date] + '.') + '</b>' : '';
    return '<div style="padding:10px 0;border-top:1px solid var(--line,#e6e8ef)"><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">' +
      no + '<b style="font-size:14px">' + o.fmtD(t.date) + '</b>' + (t.ts ? '<span class="sub" style="font-size:12px">' + hhmm(t.ts) + '</span>' : '') + '<span class="chip">' + o.esc(t.kind) + '</span>' + (o.name ? '<b>' + o.esc(o.name(t.sid)) + '</b>' : '') + (t.subj ? '<span class="sub" style="font-size:13px">' + o.esc(t.subj + (t.course && t.course !== t.subj ? ' · ' + t.course : '')) + '</span>' : '') + ((t.units || []).length || t.title ? '<span>' + o.esc([(t.units || []).join(', '), t.title].filter(Boolean).join(' · ')) + '</span>' : '') +
      '<span style="margin-left:auto;font-weight:800;color:' + c + '">' + s.pct + '%</span>' +
      (o.del ? '<button class="btn sm ghost" ' + o.del + '="testDel" data-id="' + t.id + '">' + (o.arm === t.id ? '한 번 더 누르면 삭제' : '삭제') + '</button>' : '') + '</div>' +
      '<div style="display:flex;align-items:center;gap:10px;margin-top:6px"><div style="flex:1;height:8px;border-radius:4px;background:#eceef4;overflow:hidden"><div style="height:100%;width:' + s.pct + '%;background:' + c + '"></div></div>' +
      '<span style="font-size:13px;white-space:nowrap">' + s.n + '문제 중 <b style="color:' + (s.w ? '#c62828' : '#1a7f4b') + '">' + s.w + '개 틀림</b> (맞음 ' + s.ok + ')</span></div>' +
      (t.memo ? '<div class="sub" style="margin-top:4px;font-size:13px">' + o.esc(t.memo) + '</div>' : '') + '</div>';
  }).join('');
}

// 하원 때 수업 내용과 별도로 한 번에 보내는 '오늘 평가 결과' 알림 (없으면 '')
export function testsNotice(list, name) {
  const l = [...(list || [])].sort((a, b) => (a.ts || 0) - (b.ts || 0)); if (!l.length) return '';
  return '[평가 결과] ' + name + ' 학생 오늘 평가 결과예요' + l.map(t => { const s = scoreOf(t); const sc = testScope(t); return '\n· ' + t.kind + (sc ? '(' + sc + ')' : '') + ' ' + s.n + '문제 중 ' + s.w + '개 틀림 · 정답률 ' + s.pct + '%' + (t.memo ? ' · ' + t.memo : ''); }).join('');
}
