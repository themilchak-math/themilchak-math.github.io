// 문제은행 업로드함 (PC 관리자 전용) · 수학·과학
// 시험지(HWP·PDF·사진)를 비공개 GitHub 저장소 themilchak-math/math-bank 의 inbox 브랜치 inbox/ 폴더에 올려요.
// (문제은행 본체 main과 분리 — 처리 후 원본은 드라이브로 옮기고 inbox 브랜치는 이력째 비워서 저장소가 무거워지지 않게)
// 올린 파일은 Claude에게 "업로드함 처리해"라고 하면 단원·유형 분류 → 중복 판별 → 문제은행 저장 후 originals/로 옮겨져요.
// 접근 키(GitHub 토큰)는 원장님 계정에 저장돼요: Firestore fin/bankKey (기존 보안 규칙상 원장님만 읽고 쓰기, 백업에서는 빠짐).
// 그래서 어느 PC·브라우저든 관리자 로그인만 하면 바로 올릴 수 있어요. 코드(GitHub Pages)에는 없음.
const REPO = 'themilchak-math/math-bank';
const API = 'https://api.github.com/repos/' + REPO + '/contents/';
const BR = 'inbox';
const TK = 'mathBankToken'; // 예전 버전(브라우저 저장) 키 → 계정으로 옮기고 지움
const MAX = 25 * 1024 * 1024; // 파일 하나 최대 25MB
const OK_EXT = /\.(hwp|hwpx|pdf|jpg|jpeg|png|heic|webp|zip)$/i;

const S = { idx: [], tax: null, goal: 60, goalLv: 5, flagged: [], noAns: 0, done: {}, key: undefined, subj: '', loading: false, list: null, total: null, bySubj: null, busy: false, items: [], err: '', delAsk: '', tokErr: '', tokBusy: false };
let rerender = () => {}; let FS = null;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const tok = () => S.key || '';
const keyRef = () => FS.doc(FS.db, 'fin', 'bankKey');
async function loadKey() {
  if (S.key !== undefined || S.keyLoading) return;
  S.keyLoading = true;
  try {
    const d = await FS.getDoc(keyRef());
    S.key = d.exists() ? (d.data().t || '') : '';
    if (d.exists() && d.data().goal) { S.goal = +d.data().goal.n || 60; S.goalLv = +d.data().goal.lv || 5; }
    let old = ''; try { old = localStorage.getItem(TK) || ''; } catch (e) {}
    if (old) { if (!S.key) { await FS.setDoc(keyRef(), { t: old, at: Date.now() }); S.key = old; } try { localStorage.removeItem(TK); } catch (e) {} }
  } catch (e) { S.key = ''; S.tokErr = '접근 키를 불러오지 못했어요: ' + (e.code || e.message); }
  S.keyLoading = false; rerender();
}
const enc = p => p.split('/').map(encodeURIComponent).join('/');
const size = n => n >= 1048576 ? (n / 1048576).toFixed(1) + 'MB' : Math.max(1, Math.round(n / 1024)) + 'KB';
const hdr = (t, raw) => ({ Authorization: 'Bearer ' + t, Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' });

async function gh(path, opt = {}, raw) {
  const [p0, q0] = path.split('?'); const r = await fetch(API + enc(p0) + (q0 ? '?' + q0 : ''), { ...opt, headers: { ...hdr(tok(), raw), ...(opt.headers || {}) } });
  if (r.status === 401) throw new Error('접근 키가 맞지 않거나 만료됐어요. 아래 [접근 키 다시 설정]을 눌러 주세요');
  if (r.status === 404 && opt.method !== 'PUT') return null;
  if (!r.ok) { let m = ''; try { m = (await r.json()).message || ''; } catch (e) {} throw new Error('GitHub 오류 ' + r.status + (m ? ' · ' + m : '')); }
  return raw ? r.text() : r.json();
}

async function refresh() {
  if (!tok() || S.loading) return;
  S.loading = true; S.err = '';
  try {
    const [l, idx, pj, tx] = await Promise.all([gh('inbox?ref=' + BR), gh('index.json', {}, true), gh('processed.json', {}, true), gh('taxonomy.json', {}, true)]);
    try { S.tax = tx ? JSON.parse(tx) : null; } catch (e) { S.tax = null; }
    try { S.done = pj ? (JSON.parse(pj).files || {}) : {}; } catch (e) { S.done = {}; }
    S.list = Array.isArray(l) ? l.filter(f => f.type === 'file' && f.name !== '.gitkeep').sort((a, b) => b.name.localeCompare(a.name)) : [];
    try { const a = idx ? JSON.parse(idx) : []; S.idx = a; S.total = a.length; S.flagged = a.filter(q => q.status === '확인 필요'); S.noAns = a.filter(q => q.status === '정답 미확인').length; S.bySubj = {}; a.forEach(q => { const k = q.subject || '수학'; S.bySubj[k] = (S.bySubj[k] || 0) + 1; }); } catch (e) { S.total = null; }
  } catch (e) { S.err = e.message; }
  S.loading = false; rerender();
}

// GitHub가 쓰는 파일 지문(git blob SHA-1)과 같은 값 → 업로드함·처리 완료 목록과 비교해 같은 파일이면 안 올림
async function blobSha(f) {
  const buf = new Uint8Array(await f.arrayBuffer());
  const head = new TextEncoder().encode('blob ' + buf.length + '\0');
  const all = new Uint8Array(head.length + buf.length); all.set(head); all.set(buf, head.length);
  return [...new Uint8Array(await crypto.subtle.digest('SHA-1', all))].map(b => b.toString(16).padStart(2, '0')).join('');
}
const b64 = f => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = () => no(new Error('파일을 읽지 못했어요')); r.readAsDataURL(f); });
const stamp = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()); };
const safeName = n => n.replace(/[\\/:*?"<>|#%]/g, '_').replace(/\s+/g, ' ').trim();

async function upload(files) {
  files = [...files];
  if (!files.length || S.busy) return;
  S.busy = true; S.err = '';
  S.items = files.map(f => ({ name: f.name, st: !OK_EXT.test(f.name) ? 'skip' : f.size > MAX ? 'big' : 'wait' }));
  rerender();
  await refresh(); // 다른 PC에서 방금 올린 것까지 반영한 최신 목록으로 비교
  const inInbox = new Map((S.list || []).map(f => [f.sha, f.name])); const seen = new Set();
  const st = stamp();
  for (let i = 0; i < files.length; i++) {
    const it = S.items[i]; if (it.st !== 'wait') continue;
    it.st = 'chk'; rerender();
    let sha = ''; try { sha = await blobSha(files[i]); } catch (e) {}
    if (sha && (inInbox.has(sha) || seen.has(sha))) { it.st = 'dupIn'; it.msg = inInbox.has(sha) ? '업로드함에 이미 있어요: ' + inInbox.get(sha).replace(/^\d{8}-\d{6}_/, '') : '같은 파일을 두 번 골랐어요'; rerender(); continue; }
    if (sha && S.done[sha]) { it.st = 'dupDone'; it.msg = '이미 문제은행에 들어간 시험지예요 (' + (S.done[sha].at || '') + ' 처리)'; rerender(); continue; }
    if (sha) seen.add(sha);
    it.st = 'up'; rerender();
    try {
      const content = await b64(files[i]);
      await gh('inbox/' + st + '_' + (S.subj ? S.subj + '_' : '') + safeName(files[i].name), { method: 'PUT', body: JSON.stringify({ message: '업로드함: ' + (S.subj ? '[' + S.subj + '] ' : '') + files[i].name, content, branch: BR }) });
      it.st = 'ok';
    } catch (e) { it.st = 'fail'; it.msg = e.message; }
    rerender();
  }
  S.busy = false;
  await refresh();
}

async function del(name) {
  const f = (S.list || []).find(x => x.name === name); if (!f) return;
  S.delAsk = ''; S.busy = true; rerender();
  try { await gh('inbox/' + name, { method: 'DELETE', body: JSON.stringify({ message: '업로드함에서 뺌: ' + name, sha: f.sha, branch: BR }) }); }
  catch (e) { S.err = e.message; }
  S.busy = false; await refresh();
}

async function saveTok(v) {
  v = (v || '').trim(); if (!v) return;
  S.tokBusy = true; S.tokErr = ''; rerender();
  try {
    const r = await fetch('https://api.github.com/repos/' + REPO, { headers: hdr(v) });
    if (!r.ok) throw new Error(r.status === 401 ? '접근 키가 맞지 않아요' : r.status === 404 ? '이 키로는 math-bank 저장소가 안 보여요 (저장소 선택을 확인해 주세요)' : 'GitHub 오류 ' + r.status);
    const j = await r.json();
    if (!j.permissions || !j.permissions.push) throw new Error('이 키는 읽기만 돼요. Contents 권한을 Read and write로 만들어 주세요');
    await FS.setDoc(keyRef(), { t: v, at: Date.now() }, { merge: true });
    S.key = v; S.list = null;
  } catch (e) { S.tokErr = e.message; }
  S.tokBusy = false; rerender();
  if (tok()) refresh();
}

const ST = { chk: ['확인 중…', '#6b6f86'], dupIn: ['중복 · 안 올림', '#b26a00'], dupDone: ['처리 완료된 파일 · 안 올림', '#b26a00'], wait: ['대기', '#6b6f86'], up: ['올리는 중…', '#2b54d6'], ok: ['완료', '#1a7f4b'], fail: ['실패', '#c62828'], skip: ['지원 안 하는 형식', '#b26a00'], big: ['25MB 초과', '#b26a00'] };

export function bankInit(fn, fs) {
  rerender = fn; FS = fs;
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-bk]'); if (!b) return;
    const a = b.dataset.bk, v = b.dataset.v; if (b.tagName === 'A') e.preventDefault();
    if (a === 'pick') document.getElementById('bkFile') && document.getElementById('bkFile').click();
    else if (a === 'refresh') { S.list = null; rerender(); refresh(); }
    else if (a === 'delAsk') { S.delAsk = v; rerender(); }
    else if (a === 'delNo') { S.delAsk = ''; rerender(); }
    else if (a === 'delYes') del(v);
    else if (a === 'tokSave') saveTok((document.getElementById('bkTok') || {}).value);
    else if (a === 'tokReset') { FS.deleteDoc(keyRef()).catch(() => {}); S.key = ''; S.list = null; S.items = []; rerender(); }
    else if (a === 'subj') { S.subj = v; rerender(); }
    else if (a === 'goalSave') { const n = Math.max(10, +(document.getElementById('bkGoal') || {}).value || 60), lv = Math.max(0, +(document.getElementById('bkGoalLv') || {}).value || 0); S.goal = n; S.goalLv = lv; FS.setDoc(keyRef(), { goal: { n, lv } }, { merge: true }).catch(() => {}); rerender(); }
    else if (a === 'clearDone') { S.items = []; rerender(); }
  });
  document.addEventListener('change', e => { if (e.target && e.target.id === 'bkFile') { upload(e.target.files); e.target.value = ''; } });
  document.addEventListener('dragover', e => { const z = e.target.closest && e.target.closest('#bkDrop'); if (z) { e.preventDefault(); z.classList.add('on'); } });
  document.addEventListener('dragleave', e => { const z = e.target.closest && e.target.closest('#bkDrop'); if (z) z.classList.remove('on'); });
  document.addEventListener('drop', e => { const z = e.target.closest && e.target.closest('#bkDrop'); if (z) { e.preventDefault(); z.classList.remove('on'); upload(e.dataTransfer.files); } });
  const onBank = () => !!document.getElementById('bkDrop');
  setInterval(() => { if (onBank() && document.visibilityState === 'visible' && !S.busy) refresh(); }, 60000);
  window.addEventListener('focus', () => { if (onBank() && !S.busy) refresh(); });
  const st = document.createElement('style');
  st.textContent = '#bkDrop{border:2px dashed var(--line);border-radius:16px;padding:34px 16px;text-align:center;background:#fbfcff;cursor:pointer;transition:.15s}#bkDrop.on,#bkDrop:hover{border-color:var(--pri);background:#eef2ff}#bkDrop b{display:block;font-size:17px;margin-bottom:6px}.bksj{display:inline-block;font-size:11.5px;font-weight:700;border-radius:6px;padding:1px 6px;background:#e6eaff;color:#2b54d6}.bksj.sc{background:#e6f4ec;color:#1a7f4b}.bksj.au{background:var(--soft);color:#6b6f86}.bkrow{display:flex;align-items:center;gap:10px;padding:8px 0;border-top:1px solid var(--line);font-size:14px}.bkrow:first-child{border-top:0}.bkrow .nm{flex:1;min-width:0;overflow-wrap:anywhere}.bkst{font-weight:700;font-size:13px;white-space:nowrap}.bksteps{margin:6px 0 0 18px;line-height:1.9;font-size:14px}.bksteps code{background:var(--soft);padding:1px 6px;border-radius:6px}';
  document.head.appendChild(st);
}

// ── 문제은행 현황: 과목 › 학기 › 단원 × 난이도(1~5) ──
// '단독 사용 가능' 기준: 단원마다 쓸 수 있는 문항(확인 필요 제외)이 목표 수 이상이고, 난이도 1~5 각각 최소 개수 이상
function semOf(code) {
  const sc = code.startsWith('SC.'), c = sc ? code.slice(3) : code;
  const m = /^M(\d)(?:-(\d))?/.exec(c); if (m) return { subj: sc ? '과학' : '수학', sem: '중' + m[1] + (m[2] ? '-' + m[2] : ''), ord: +m[1] * 10 + (+m[2] || 0) };
  const h = /^H-([^.]+)/.exec(c); return { subj: sc ? '과학' : '수학', sem: h ? '고 ' + h[1] : c.split('.')[0], ord: 100 };
}
function kpiHtml() {
  if (S.total == null) return '<div class="kpis"><div><b>…</b><span>문제은행 불러오는 중</span></div></div>';
  const rows = {}; S.idx.forEach(q => { if (q.status === '확인 필요') return; const r = rows[q.unit] || (rows[q.unit] = { n: 0, lv: [0, 0, 0, 0, 0] }); r.n++; r.lv[Math.min(5, Math.max(1, +q.level || 3)) - 1]++; });
  const us = Object.values(rows); const rd = us.filter(r => r.n >= S.goal && r.lv.every(x => x >= S.goalLv)).length;
  const t = (n, l, sub, col) => '<div><b' + (col ? ' style="color:' + col + '"' : '') + '>' + n + (sub ? '<small style="font-size:14px;font-weight:600;color:var(--sub);margin-left:6px">' + sub + '</small>' : '') + '</b><span>' + l + '</span></div>';
  return '<div class="kpis" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr))">' +
    t(S.total, '전체 문항') + t((S.bySubj || {})['수학'] || 0, '수학') + t((S.bySubj || {})['과학'] || 0, '과학') +
    t(rd, '단독 사용 가능 단원', '/ ' + us.length) + t(S.list ? S.list.length : '…', '처리 대기 파일') + t(S.flagged.length, '오류 확인 필요', '', S.flagged.length ? '#c62828' : '') + '</div>';
}
function statsHtml() {
  const units = (S.tax && S.tax.units) || {}; const rows = {};
  S.idx.forEach(q => { const u = q.unit || '?'; const r = rows[u] || (rows[u] = { lv: [0, 0, 0, 0, 0], n: 0, bad: 0 }); if (q.status === '확인 필요') { r.bad++; return; } r.n++; const l = Math.min(5, Math.max(1, +q.level || 3)); r.lv[l - 1]++; });
  const tree = {};
  Object.keys(rows).forEach(u => { const g = semOf(u); ((tree[g.subj] || (tree[g.subj] = {}))[g.sem] || (tree[g.subj][g.sem] = { ord: g.ord, us: [] })).us.push(u); });
  const ready = r => r.n >= S.goal && r.lv.every(x => x >= S.goalLv);
  const cell = (x, lo) => '<td style="text-align:center' + (x < lo ? ';color:#c62828;font-weight:700' : '') + '">' + x + '</td>';
  const th = '<tr><th style="text-align:left">단원</th>' + [1, 2, 3, 4, 5].map(i => '<th title="' + esc(((S.tax || {}).difficulty || {})[i] || '') + '">' + i + '</th>').join('') + '<th>합계</th><th>단독 사용</th></tr>';
  let out = '';
  ['수학', '과학'].forEach(sj => {
    const sems = tree[sj] || {}; const keys = Object.keys(sems).sort((a, b) => sems[a].ord - sems[b].ord || a.localeCompare(b));
    const tot = keys.reduce((k, s) => k + sems[s].us.reduce((a, u) => a + rows[u].n, 0), 0);
    out += '<h3 style="margin:14px 0 6px;font-size:15px"><span class="bksj' + (sj === '과학' ? ' sc' : '') + '">' + sj + '</span> ' + tot + '문항</h3>';
    if (!keys.length) { out += '<p class="sub">아직 없어요</p>'; return; }
    keys.forEach(sem => {
      const ord = Object.keys(units); const us = sems[sem].us.sort((a, b) => ((ord.indexOf(a) + 1) || 999) - ((ord.indexOf(b) + 1) || 999) || a.localeCompare(b)); const rd = us.filter(u => ready(rows[u])).length; const n = us.reduce((a, u) => a + rows[u].n, 0);
      out += '<div style="overflow-x:auto;margin-bottom:10px"><table class="kv" style="width:100%;font-size:13px;border-collapse:collapse"><caption style="text-align:left;font-weight:700;padding:4px 0">' + esc(sem) + ' · ' + n + '문항 · 단원 ' + us.length + '개 중 ' + rd + '개 준비됨</caption>' + th +
        us.map(u => { const r = rows[u]; const nm = (units[u] || {}).name || u; const pct = Math.min(100, Math.round(r.n / S.goal * 100));
          return '<tr><td>' + esc(nm) + (r.bad ? ' <small class="err">확인 필요 ' + r.bad + '</small>' : '') + '</td>' + r.lv.map(x => cell(x, S.goalLv)).join('') + '<td style="text-align:center;font-weight:700">' + r.n + '</td><td style="min-width:120px">' + (ready(r) ? '<b style="color:#1a7f4b">✓ 가능</b>' : '<div style="background:var(--soft);border-radius:6px;height:8px;overflow:hidden"><div style="width:' + pct + '%;height:8px;background:var(--pri)"></div></div><small class="sub">' + r.n + '/' + S.goal + '</small>') + '</td></tr>'; }).join('') + '</table></div>';
    });
  });
  return '<section class="card"><h2>문제은행 현황 <span class="sub">과목 › 학기 › 단원별, 난이도 1(기초)~5(최상) · 확인 필요 문항은 빼고 셈</span></h2>' +
    '<p class="sub" style="margin:4px 0 8px">단독 사용 기준: 단원마다 <input id="bkGoal" type="number" min="10" max="2000" value="' + S.goal + '" style="width:70px;min-height:30px;padding:2px 6px"> 문항 이상, 난이도마다 <input id="bkGoalLv" type="number" min="0" max="200" value="' + S.goalLv + '" style="width:56px;min-height:30px;padding:2px 6px"> 문항 이상 <button class="btn xs ghost" data-bk="goalSave">기준 저장</button> · 빨간 숫자 = 그 난이도가 부족</p>' + out + '</section>';
}

export function pBank() {
  if (S.key === undefined) { loadKey(); return '<h1>문제은행 업로드</h1><section class="card"><p class="sub">불러오는 중…</p></section>'; }
  if (!tok()) return '<h1>문제은행 업로드<span class="sub">수학·과학 시험지를 올리면 Claude가 단원·유형별로 분류해 문제은행에 쌓아요</span></h1>' +
    '<div class="kpis"><div><b>🔒</b><span>접근 키를 넣으면 문제은행 현황(과목·학기·단원·난이도별)이 여기에 보여요</span></div></div><section class="card"><h2>처음 한 번만: 접근 키 설정</h2><p class="sub">비공개 문제은행 저장소(math-bank)에 파일을 올리려면 GitHub 접근 키가 필요해요. 한 번 넣으면 원장님 계정에 저장돼서, 어느 PC에서든 관리자 로그인만 하면 바로 쓸 수 있어요.</p>' +
    '<ol class="bksteps"><li><a href="https://github.com/settings/personal-access-tokens/new" target="_blank">GitHub 접근 키 만들기</a> 열기 (themilchak-math 로그인)</li><li>Token name: <code>문제은행 업로드</code> · Expiration: 1년</li><li>Repository access: <b>Only select repositories</b> → <code>math-bank</code>만 선택</li><li>Permissions → Repository → <b>Contents: Read and write</b></li><li>[Generate token] → 나온 키(github_pat_…)를 복사해 아래에 붙여넣기</li></ol>' +
    '<div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap"><input id="bkTok" type="password" placeholder="github_pat_로 시작하는 키 붙여넣기" autocomplete="off" style="flex:1;min-width:260px"><button class="btn" data-bk="tokSave"' + (S.tokBusy ? ' disabled' : '') + '>' + (S.tokBusy ? '확인 중…' : '저장') + '</button></div>' +
    (S.tokErr ? '<p class="err">' + esc(S.tokErr) + '</p>' : '') + '</section>';
  if (S.list === null && !S.err) setTimeout(refresh, 0);
  const items = S.items.length ? '<section class="card"><h2>방금 올린 파일 <button class="btn xs ghost" data-bk="clearDone" style="float:right"' + (S.busy ? ' disabled' : '') + '>지우기</button></h2>' +
    S.items.map(it => '<div class="bkrow"><span class="nm">' + esc(it.name) + (it.msg ? '<br><small class="err">' + esc(it.msg) + '</small>' : '') + '</span><span class="bkst" style="color:' + ST[it.st][1] + '">' + ST[it.st][0] + '</span></div>').join('') + '</section>' : '';
  const list = S.list === null ? '<p class="sub">불러오는 중…</p>' : !S.list.length ? '<p class="empty">업로드함이 비어 있어요. 처리된 시험지는 문제은행에 저장되고, 원본은 드라이브 originals 폴더에 보관돼요.</p>' :
    S.list.map(f => { const m = /^\d{8}-\d{6}_(?:(수학|과학)_)?(.*)$/.exec(f.name) || [0, '', f.name]; return '<div class="bkrow"><span class="nm">' + (m[1] ? '<span class="bksj ' + (m[1] === '과학' ? 'sc' : '') + '">' + m[1] + '</span> ' : '<span class="bksj au">자동</span> ') + esc(m[2]) + ' <small class="sub">' + size(f.size) + ' · ' + esc(f.name.slice(0, 4) + '-' + f.name.slice(4, 6) + '-' + f.name.slice(6, 8)) + '</small></span>' +
      (S.delAsk === f.name ? '<span class="sub">업로드함에서 뺄까요?</span><button class="btn xs" data-bk="delYes" data-v="' + esc(f.name) + '">빼기</button><button class="btn xs ghost" data-bk="delNo">취소</button>' : '<button class="btn xs ghost" data-bk="delAsk" data-v="' + esc(f.name) + '"' + (S.busy ? ' disabled' : '') + '>빼기</button>') + '</div>'; }).join('');
  return '<h1>문제은행 업로드<span class="sub">수학·과학 시험지를 올려 두고 Claude에게 "업로드함 처리해"라고 하면 분류·중복 확인·저장까지 해요' + (S.total != null ? ' · 현재 문제은행 <b>' + ['수학', '과학'].map(k => k + ' ' + ((S.bySubj || {})[k] || 0)).join(' · ') + '문항</b>' : '') + '</span></h1>' +
    kpiHtml() +
    '<section class="card"><input id="bkFile" type="file" multiple accept=".hwp,.hwpx,.pdf,.jpg,.jpeg,.png,.heic,.webp,.zip" hidden>' +
    '<div style="display:flex;align-items:center;gap:10px;margin-bottom:10px;flex-wrap:wrap"><b style="font-size:14px">과목</b><div class="seg">' + [['', '자동 판단'], ['수학', '수학'], ['과학', '과학']].map(([k, l]) => '<button data-bk="subj" data-v="' + k + '" class="' + (S.subj === k ? 'on' : '') + '">' + l + '</button>').join('') + '</div><span class="sub">고르지 않으면 Claude가 내용을 보고 정해요</span></div>' +
    '<div id="bkDrop" data-bk="pick"><b>' + (S.busy ? '올리는 중…' : (S.subj ? S.subj + ' ' : '') + '시험지 파일을 여기에 끌어다 놓거나 눌러서 고르세요') + '</b><span class="sub">HWP·PDF·사진 · 여러 개 한 번에 · 문제만 있는 파일도 괜찮아요 · HWP가 있으면 HWP가 가장 정확해요</span></div>' +
    (S.err ? '<p class="err">' + esc(S.err) + '</p>' : '') + '</section>' + items +
    (S.total != null ? statsHtml() : '') +

    '<section class="card"><h2>업로드함 <span class="sub">처리 대기 ' + (S.list ? S.list.length : '…') + '개 · 어느 PC에서 올린 것이든 같이 보여요 · 매시간 자동 처리</span><button class="btn xs ghost" data-bk="refresh" style="float:right">새로고침</button></h2>' + list + '</section>' +
    (S.total != null ? '<section class="card"><h2>오류 확인 <span class="sub">' + (S.flagged.length ? '확인 필요 ' + S.flagged.length + '문항 · 출제에서 빠져 있어요' : '오류 의심 문항 없음') + (S.noAns ? ' · 정답 미확인 ' + S.noAns + '문항' : '') + '</span></h2>' +
      (S.flagged.length ? S.flagged.slice(0, 50).map(q => '<div class="bkrow"><span class="nm"><span class="bksj' + (q.subject === '과학' ? ' sc' : '') + '">' + esc(q.subject || '수학') + '</span> ' + esc(q.source) + ' ' + esc(q.no) + '번<br><small class="err">' + esc((q.flags || []).join(' / ')) + '</small></span></div>').join('') + (S.flagged.length > 50 ? '<p class="sub">외 ' + (S.flagged.length - 50) + '문항</p>' : '') :
        '<p class="sub">시험지를 넣을 때마다 보기 개수·정답 형식·수식 깨짐·그림 누락 같은 오류를 자동으로 검사하고, 문제를 처음 낼 때 풀이와 정답이 맞는지 한 번 더 확인해요.</p>') + '</section>' : '') +
    '<p class="sub" style="margin-top:8px">접근 키는 원장님 계정에 저장돼 있어요 · <a href="#" data-bk="tokReset">접근 키 다시 설정</a></p>';
}
