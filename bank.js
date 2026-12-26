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

const S = { idx: [], tax: null, seed: 2, sem: '', openU: '', flagged: [], noAns: 0, done: {}, key: undefined, subj: '', loading: false, list: null, total: null, bySubj: null, busy: false, items: [], err: '', delAsk: '', qDelAsk: '', qOpen: '', qCache: {}, noAnsList: [], tokErr: '', tokBusy: false };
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
    if (d.exists() && d.data().goal && d.data().goal.seed) S.seed = +d.data().goal.seed || 2;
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
    const [l, idx, pj, tx] = await Promise.all([gh('inbox?ref=' + BR), gh('index.json', { cache: 'no-store' }, true), gh('processed.json', {}, true), gh('taxonomy.json', {}, true)]);
    try { S.tax = tx ? JSON.parse(tx) : null; } catch (e) { S.tax = null; }
    try { S.done = pj ? (JSON.parse(pj).files || {}) : {}; } catch (e) { S.done = {}; }
    S.list = Array.isArray(l) ? l.filter(f => f.type === 'file' && f.name !== '.gitkeep').sort((a, b) => b.name.localeCompare(a.name)) : [];
    try { const a = (idx ? JSON.parse(idx) : []).filter(q => !q.dup_of && !(S.gone && S.gone.has(q.id))); S.idx = a; S.total = a.length; S.flagged = a.filter(q => q.status === '확인 필요'); S.unfix = S.flagged.filter(q => q.unfixable); S.noAnsList = a.filter(q => q.status === '정답 미확인'); S.noAns = S.noAnsList.length; S.bySubj = {}; a.forEach(q => { const k = q.subject || '수학'; S.bySubj[k] = (S.bySubj[k] || 0) + 1; }); } catch (e) { S.total = null; }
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

// 올리는 중에는: 다른 메뉴로 가도 계속 올라감(같은 페이지 안), 창 닫기·새로고침 때는 경고, 어느 화면에서든 진행 표시
function badge() {
  let b = document.getElementById('bkBadge');
  const onBank = !!document.getElementById('bkDrop');
  if (!S.busy || onBank) { if (b) b.remove(); return; }
  if (!b) { b = document.createElement('div'); b.id = 'bkBadge'; b.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:9999;background:#1f2a5c;color:#fff;border-radius:12px;padding:10px 14px;font-size:13.5px;font-weight:600;box-shadow:0 6px 20px rgba(0,0,0,.25)'; document.body.appendChild(b); }
  const done = S.items.filter(i => !['wait', 'chk', 'up'].includes(i.st)).length;
  b.textContent = '문제은행 업로드 중 ' + done + '/' + S.items.length + ' · 창을 닫거나 새로고침하지 마세요';
}
window.addEventListener('beforeunload', e => { if (S.busy) { e.preventDefault(); e.returnValue = ''; } });

async function upload(files) {
  files = [...files];
  if (!files.length || S.busy) return;
  S.busy = true; window.__bankBusy = true; S.err = ''; clearInterval(S.badgeT); S.badgeT = setInterval(badge, 500);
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
  S.busy = false; window.__bankBusy = false; clearInterval(S.badgeT); badge();
  await refresh();
}

async function del(name) {
  const f = (S.list || []).find(x => x.name === name); if (!f) return;
  S.delAsk = ''; S.busy = true; rerender();
  try { await gh('inbox/' + name, { method: 'DELETE', body: JSON.stringify({ message: '업로드함에서 뺌: ' + name, sha: f.sha, branch: BR }) }); }
  catch (e) { S.err = e.message; }
  S.busy = false; await refresh();
}

// ── 오류 확인: 문항 내용 보기·삭제 (main 브랜치의 data/<출처>.json · index.json · index.csv · images/ 를 직접 고침) ──
const MAIN = 'main';
const b64d = c => new TextDecoder().decode(Uint8Array.from(atob(c.replace(/\s/g, '')), x => x.charCodeAt(0)));
const b64e = str => { const u = new TextEncoder().encode(str); let b = ''; for (let i = 0; i < u.length; i += 0x8000) b += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(b); };
async function getText(path) {
  const m = await gh(path + '?ref=' + MAIN); if (!m) return null;
  // 1MB 넘으면 raw로 — 같은 주소의 메타데이터(JSON) 응답이 브라우저 캐시에서 다시 나오지 않게 주소를 바꾸고 캐시를 끔
  const text = m.encoding === 'base64' && m.content ? b64d(m.content) : await gh(path + '?ref=' + MAIN + '&raw=' + Date.now(), { cache: 'no-store' }, true);
  return { sha: m.sha, text };
}
const putText = (path, text, sha, message) => gh(path, { method: 'PUT', body: JSON.stringify({ message, content: b64e(text), sha, branch: MAIN }) });
const csvCell = v => { v = String(v ?? ''); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
function indexCsv(idx) { // math-bank tools/ingest_csv.py 와 같은 열
  const units = (S.tax && S.tax.units) || {};
  const rows = [['문항ID', '과목', '출처', '번호', '단원코드', '단원', '유형', '난이도(1~5)', '형식', '정답', '해설', '상태', '오류 의심', '검수', '유사문항', '중복출처']];
  idx.forEach(r => rows.push([r.id, r.subject || '수학', r.source, r.no, r.unit, (units[r.unit] || {}).name || '', r.type, r.level ?? '', r.format, r.answer, r.solution_source, r.status || '', (r.flags || []).join(' / '), r.reviewed ? 'O' : '', (r.similar_to || []).join(', '), (r.also_in || []).join(', ')]));
  return '﻿' + rows.map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
async function openQ(q) {
  S.qOpen = S.qOpen === q.id ? '' : q.id; rerender();
  if (!S.qOpen || S.qCache[q.source]) return;
  try { const f = await getText('data/' + q.source + '.json'); S.qCache[q.source] = f ? JSON.parse(f.text) : { questions: [] }; } catch (e) { S.err = e.message; }
  rerender();
}
function qView(q) {
  const d = S.qCache[q.source]; if (!d) return '<div class="bkq sub">불러오는 중…</div>';
  const t = (d.questions || []).find(x => x.id === q.id); if (!t) return '<div class="bkq sub">문항을 찾지 못했어요</div>';
  return '<div class="bkq">' + esc(t.stem) + (t.choices && t.choices.length ? '\n' + t.choices.map((c, i) => '①②③④⑤'[i] + ' ' + c).map(esc).join('\n') : '') +
    '\n<b>정답</b> ' + esc(t.answer || '(없음)') + (t.figures && t.figures.length ? '\n<small class="sub">그림 ' + t.figures.length + '개</small>' : '') + '</div>';
}
async function delQ(id) {
  const q = S.idx.find(x => x.id === id); if (!q) return;
  S.qDelAsk = ''; S.busy = true; S.err = ''; rerender();
  const message = '문제은행: ' + id + ' 삭제 (관리자 오류 확인)';
  let figs = null;
  try {
    for (let k = 0; k < 2; k++) {
      try {
        const dp = 'data/' + q.source + '.json', df = await getText(dp);
        if (df) {
          const d = JSON.parse(df.text), t = d.questions.find(x => x.id === id);
          if (t) { figs = t.figures || []; d.questions = d.questions.filter(x => x.id !== id); await putText(dp, JSON.stringify(d, null, 1) + '\n', df.sha, message); }
        }
        const xf = await getText('index.json'); const idx = JSON.parse(xf.text).filter(x => x.id !== id);
        idx.forEach(x => { x.similar_to = (x.similar_to || []).filter(v => v !== id); x.also_in = (x.also_in || []).filter(v => v !== id); });
        await putText('index.json', JSON.stringify(idx, null, 1), xf.sha, message);
        const cf = await getText('index.csv'); if (cf) await putText('index.csv', indexCsv(idx), cf.sha, message);
        break;
      } catch (e) { if (k || !/ 409| 422/.test(e.message)) throw e; await new Promise(r => setTimeout(r, 1500)); } // 다른 곳에서 동시에 고쳤으면 한 번 더
    }
    for (const f of figs || []) { const m = await gh('images/' + f + '?ref=' + MAIN); if (m && m.sha) await gh('images/' + f, { method: 'DELETE', body: JSON.stringify({ message, sha: m.sha, branch: MAIN }) }); }
    delete S.qCache[q.source];
  } catch (e) { S.err = '삭제하지 못했어요: ' + e.message; }
  S.busy = false; await refresh();
}

// 고칠 수 없는 문항 한꺼번에 지우기 — 한 번의 커밋(Git Data API): data/*.json에서 빼고, 남은 문항이 안 쓰는 그림 삭제, index.json·index.csv 갱신
const GIT = 'https://api.github.com/repos/' + REPO + '/git/';
async function git(path, opt = {}) {
  const r = await fetch(GIT + path, { ...opt, headers: { ...hdr(tok()), 'Content-Type': 'application/json', ...(opt.headers || {}) } });
  if (!r.ok) { let m = ''; try { m = (await r.json()).message || ''; } catch (e) {} const er = new Error('GitHub 오류 ' + r.status + (m ? ' · ' + m : '')); er.status = r.status; throw er; }
  return r.json();
}
async function delMany(ids) {
  if (!ids.length) return; S.busy = true; S.bulkErr = ''; S.bulkAsk = false; S.bulkMsg = ids.length + '문항 지우는 중… (1분 정도 걸려요)'; rerender();
  const set = new Set(ids); const bySrc = {};
  ids.forEach(id => { const q = S.idx.find(x => x.id === id); if (q) (bySrc[q.source] = bySrc[q.source] || []).push(id); });
  try {
    for (let k = 0; k < 3; k++) {
      try {
        const ref = await git('ref/heads/' + MAIN); const head = ref.object.sha; const base = (await git('commits/' + head)).tree.sha;
        const files = [], dels = [];
        for (const src of Object.keys(bySrc)) {
          const dp = 'data/' + src + '.json'; const df = await getText(dp); if (!df) continue;
          const d = JSON.parse(df.text); const gone = d.questions.filter(x => set.has(x.id)); d.questions = d.questions.filter(x => !set.has(x.id));
          const keep = new Set(d.questions.flatMap(x => (x.figures || []).concat(x.orig_img ? [x.orig_img] : [])));
          gone.forEach(x => (x.figures || []).concat(x.orig_img ? [x.orig_img] : []).forEach(f => { if (!keep.has(f) && !dels.includes('images/' + f)) dels.push('images/' + f); }));
          files.push([dp, JSON.stringify(d, null, 1) + '\n']);
        }
        const xf = await getText('index.json'); let idx = JSON.parse(xf.text);
        if (!Array.isArray(idx)) throw new Error('문제 목록(index.json)을 제대로 못 읽었어요. 잠시 뒤 다시 눌러 주세요');
        idx = idx.filter(x => !set.has(x.id));
        idx.forEach(x => { x.similar_to = (x.similar_to || []).filter(v => !set.has(v)); x.also_in = (x.also_in || []).filter(v => !set.has(v)); });
        files.push(['index.json', JSON.stringify(idx, null, 1)]); files.push(['index.csv', indexCsv(idx)]);
        const tree = [];
        for (const [path, content] of files) { const b = await git('blobs', { method: 'POST', body: JSON.stringify({ content, encoding: 'utf-8' }) }); tree.push({ path, mode: '100644', type: 'blob', sha: b.sha }); }
        for (const path of dels) { const m = await gh(path + '?ref=' + MAIN); if (m && m.sha) tree.push({ path, mode: '100644', type: 'blob', sha: null }); }
        const t = await git('trees', { method: 'POST', body: JSON.stringify({ base_tree: base, tree }) });
        const c = await git('commits', { method: 'POST', body: JSON.stringify({ message: '문제은행: 고칠 수 없는 ' + ids.length + '문항 삭제 (관리자)', tree: t.sha, parents: [head] }) });
        await git('refs/heads/' + MAIN, { method: 'PATCH', body: JSON.stringify({ sha: c.sha }) });
        S.bulkMsg = '지웠는지 확인하는 중…'; rerender();
        const chk = await gh('index.json?ref=' + c.sha + '&raw=' + Date.now(), { cache: 'no-store' }, true); // 새 커밋의 index.json에 정말 빠졌는지 확인
        let ca = null; try { ca = JSON.parse(chk); } catch (e) {}
        const left = Array.isArray(ca) ? ca.filter(x => set.has(x.id)).length : -1;
        if (left) throw new Error(left < 0 ? '확인용 목록을 못 읽었어요' : left + '문항이 아직 남아 있어요');
        break;
      } catch (e) { if (k === 2 || e.status !== 422) throw e; await new Promise(r => setTimeout(r, 1500)); } // 그사이 매시간 처리가 커밋했으면 다시
    }
    S.qCache = {}; S.bulkMsg = '✓ ' + ids.length + '문항을 지웠어요 (문제은행에서 확인 완료)';
    S.gone = new Set([...(S.gone || []), ...ids]); // 바로 목록에서 빼고, GitHub 캐시가 옛 목록을 줘도 다시 안 보이게
    S.idx = S.idx.filter(q => !set.has(q.id)); S.total = S.idx.length; S.flagged = (S.flagged || []).filter(q => !set.has(q.id)); S.unfix = (S.unfix || []).filter(q => !set.has(q.id));
  } catch (e) { S.bulkErr = '삭제하지 못했어요: ' + e.message; S.bulkMsg = ''; }
  S.busy = false; rerender(); refresh();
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

// 문제 출제(drill.js)에서 같은 접근 키를 씀
export const bankTok = () => tok();
export const bankLoadKey = () => loadKey();

export function bankInit(fn, fs) {
  rerender = () => { fn(); badge(); }; FS = fs;
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-bk]'); if (!b) return;
    const a = b.dataset.bk, v = b.dataset.v; if (b.tagName === 'A') e.preventDefault();
    if (a === 'pick') document.getElementById('bkFile') && document.getElementById('bkFile').click();
    else if (a === 'refresh') { S.list = null; rerender(); refresh(); }
    else if (a === 'delAsk') { S.delAsk = v; rerender(); }
    else if (a === 'delNo') { S.delAsk = ''; rerender(); }
    else if (a === 'delYes') del(v);
    else if (a === 'qOpen') { const q = S.idx.find(x => x.id === v); if (q) openQ(q); }
    else if (a === 'qDelAsk') { S.qDelAsk = v; rerender(); }
    else if (a === 'qDelNo') { S.qDelAsk = ''; rerender(); }
    else if (a === 'qDelYes') delQ(v);
    else if (a === 'bulkAsk') { S.bulkAsk = true; rerender(); }
    else if (a === 'bulkNo') { S.bulkAsk = false; rerender(); }
    else if (a === 'bulkYes') delMany((S.unfix || []).map(q => q.id));
    else if (a === 'unfixOpen') { S.unfixOpen = S.unfixOpen === false; rerender(); }
    else if (a === 'tokSave') saveTok((document.getElementById('bkTok') || {}).value);
    else if (a === 'tokReset') { if (!confirm('접근 키를 지울까요?\n\n지우면 문제은행과 문제 출제가 멈춰요. 다시 쓰려면 GitHub에서 새 키를 만들어 넣어야 하고, 단독 사용 기준 값도 같이 지워져요.')) return; FS.deleteDoc(keyRef()).catch(() => {}); S.key = ''; S.list = null; S.items = []; rerender(); }
    else if (a === 'subj') { S.subj = v; rerender(); }
    else if (a === 'goalSave') { const n = Math.max(1, Math.min(50, +(document.getElementById('bkSeed') || {}).value || 2)); S.seed = n; FS.setDoc(keyRef(), { goal: { seed: n } }, { merge: true }).catch(() => {}); rerender(); }
    else if (a === 'sem') { S.sem = v; S.openU = ''; rerender(); }
    else if (a === 'unit') { S.openU = S.openU === v ? '' : v; rerender(); }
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
  st.textContent = '#bkDrop{border:2px dashed var(--line);border-radius:16px;padding:34px 16px;text-align:center;background:#fbfcff;cursor:pointer;transition:.15s}#bkDrop.on,#bkDrop:hover{border-color:var(--pri);background:#eef2ff}#bkDrop b{display:block;font-size:17px;margin-bottom:6px}.bksj{display:inline-block;font-size:11.5px;font-weight:700;border-radius:6px;padding:1px 6px;background:#e6eaff;color:#2b54d6}.bksj.sc{background:#e6f4ec;color:#1a7f4b}.bksj.au{background:var(--soft);color:#6b6f86}.bkrow{display:flex;align-items:center;gap:10px;padding:8px 0;border-top:1px solid var(--line);font-size:14px}.bkrow:first-child{border-top:0}.bkrow .nm{flex:1;min-width:0;overflow-wrap:anywhere}.bkst{font-weight:700;font-size:13px;white-space:nowrap}.bksteps{margin:6px 0 0 18px;line-height:1.9;font-size:14px}.bkq{white-space:pre-wrap;font-size:13px;background:var(--soft);border-radius:8px;padding:8px 10px;margin:4px 0 6px;overflow-wrap:anywhere}.bksteps code{background:var(--soft);padding:1px 6px;border-radius:6px}';
  document.head.appendChild(st);
}

// ── 문제은행 현황: 전체 단원(문제 0개 포함) × 유형 커버리지 × 난이도 1~5 ──
// 유사문항으로 연습량을 채우므로 '단독 사용 가능' = 그 단원의 모든 유형에 씨앗 문항이 기준 개수 이상
const SEM_ORDER = ['M1-1', 'M1-2', 'M1', 'M2-1', 'M2-2', 'M2', 'M3-1', 'M3-2', 'M3', 'H-통합과학1', 'H-통합과학2', 'H-공통수학1', 'H-공통수학2', 'H-대수', 'H-미적분I', 'H-확률과통계', 'H-미적분II', 'H-기하'];
const semName = s => s.startsWith('M') ? '중' + s.slice(1) : s.startsWith('H-') ? '고 ' + s.slice(2) : s;
const semOfCode = code => { const c = code.startsWith('SC.') ? code.slice(3) : code; return c.split('.')[0]; };
function bankModel() {
  const units = (S.tax && S.tax.units) || {}; const M = {};
  const ensure = (code) => { if (M[code]) return M[code]; const u = units[code] || { name: code, types: [] }; const subj = code.startsWith('SC.') ? '과학' : '수학';
    return (M[code] = { code, subj, sem: u.sem || semOfCode(code), big: u.big || '', name: u.name, types: Object.fromEntries((u.types || []).map(t => [t, { n: 0, qs: [] }])), lv: [0, 0, 0, 0, 0], n: 0, bad: 0 }); };
  Object.keys(units).forEach(ensure);
  S.idx.forEach(q => { const m = ensure(q.unit || '?'); if (q.status === '확인 필요') { m.bad++; return; } m.n++; m.lv[Math.min(5, Math.max(1, +q.level || 3)) - 1]++; const t = m.types[q.type] || (m.types[q.type] = { n: 0, qs: [] }); t.n++; t.qs.push(q); });
  Object.values(M).forEach(m => { const ts = Object.values(m.types); m.tTot = ts.length; m.tHave = ts.filter(t => t.n > 0).length; m.ready = m.tTot > 0 && ts.every(t => t.n >= S.seed); });
  return M;
}
function kpiHtml() {
  if (S.total == null) return '<div class="kpis"><div><b>…</b><span>문제은행 불러오는 중</span></div></div>';
  const all = Object.values(bankModel()); const M = all.filter(m => m.subj === '수학'), SC = all.filter(m => m.subj === '과학');
  const cov = arr => [arr.reduce((a, m) => a + m.tHave, 0), arr.reduce((a, m) => a + m.tTot, 0)];
  const [tH, tT] = cov(M), [sH, sT] = cov(SC), rd = all.filter(m => m.ready).length;
  const t = (n, l, sub, col) => '<div><b' + (col ? ' style="color:' + col + '"' : '') + '>' + n + (sub ? '<small style="font-size:14px;font-weight:600;color:var(--sub);margin-left:6px">' + sub + '</small>' : '') + '</b><span>' + l + '</span></div>';
  return '<div class="kpis" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr))">' +
    t(S.total, '전체 문항') + t((S.bySubj || {})['수학'] || 0, '수학') + t((S.bySubj || {})['과학'] || 0, '과학') +
    t(tH, '수학 유형 커버', '/ ' + tT) + t(sH, '과학 유형 커버', '/ ' + sT) + t(rd, '단독 사용 가능 단원', '/ ' + all.length) + t(S.list ? S.list.length : '…', '처리 대기 파일') + t((S.unfix || []).length, '살릴 수 없는 문항', '', S.flagged.length ? '#c62828' : '') + '</div>';
}
function statsHtml() {
  const M = bankModel(); const all = Object.values(M);
  const sems = [...new Set(all.map(m => m.subj + '|' + m.sem))].sort((a, b) => { const [sa, xa] = a.split('|'), [sb, xb] = b.split('|'); return (sa === sb ? 0 : sa === '수학' ? -1 : 1) || (((SEM_ORDER.indexOf(xa) + 1) || 99) - ((SEM_ORDER.indexOf(xb) + 1) || 99)) || xa.localeCompare(xb); });
  if (!S.sem || !sems.includes(S.sem)) { const best = sems.map(k => [k, all.filter(m => m.subj + '|' + m.sem === k).reduce((a, m) => a + m.n, 0)]).sort((a, b) => b[1] - a[1])[0]; S.sem = best ? best[0] : sems[0]; }
  const semStat = k => { const us = all.filter(m => m.subj + '|' + m.sem === k); const tT = us.reduce((a, m) => a + m.tTot, 0), tH = us.reduce((a, m) => a + m.tHave, 0); return { us, n: us.reduce((a, m) => a + m.n, 0), pct: tT ? Math.round(tH / tT * 100) : 0, tT, tH, rd: us.filter(m => m.ready).length }; };
  const tabs = '<div style="display:flex;flex-wrap:wrap;gap:6px;margin:8px 0 12px">' + sems.map(k => { const st = semStat(k); const [sj, sm] = k.split('|');
    return '<button class="tsb' + (S.sem === k ? ' on' : '') + '" data-bk="sem" data-v="' + esc(k) + '">' + (sj === '과학' ? '과학 ' : '') + esc(semName(sm)) + ' <small>' + st.n + '문항 · 유형 ' + st.pct + '%</small></button>'; }).join('') + '</div>';
  const cur = semStat(S.sem); const [sj] = S.sem.split('|');
  const lvc = (x) => '<td style="text-align:center;color:' + (x ? 'inherit' : '#b8bccb') + '">' + x + '</td>';
  let body = '';
  
  let lastBig = null;
  cur.us.forEach(m => {
    if (m.big !== lastBig && m.big !== m.name) { body += '<tr><td colspan="9" style="background:var(--soft);font-weight:800;padding:6px 8px">' + esc(m.big || '기타') + '</td></tr>'; lastBig = m.big; }
    const open = S.openU === m.code; const pct = m.tTot ? Math.round(m.tHave / m.tTot * 100) : 0;
    body += '<tr data-bk="unit" data-v="' + esc(m.code) + '" style="cursor:pointer' + (open ? ';background:#f5f7ff' : '') + '"><td>' + (open ? '▾ ' : '▸ ') + esc(m.name) + (m.bad ? ' <small class="err">확인 필요 ' + m.bad + '</small>' : '') + '</td>' +
      '<td style="text-align:center;white-space:nowrap">' + m.tHave + '/' + m.tTot + '</td>' + m.lv.map(lvc).join('') + '<td style="text-align:center;font-weight:700">' + m.n + '</td>' +
      '<td style="min-width:110px">' + (m.ready ? '<b style="color:#1a7f4b">✓ 가능</b>' : '<div style="background:var(--soft);border-radius:6px;height:8px;overflow:hidden"><div style="width:' + pct + '%;height:8px;background:var(--pri)"></div></div><small class="sub">유형 ' + pct + '%</small>') + '</td></tr>';
    if (open) {
      body += '<tr><td colspan="9" style="padding:8px 8px 12px 22px;background:#fbfcff">' + Object.entries(m.types).map(([tn, t]) =>
        '<div style="display:flex;gap:8px;align-items:baseline;padding:3px 0;border-bottom:1px dashed var(--line)"><span style="flex:1">' + esc(tn) + '</span><b style="color:' + (t.n >= S.seed ? '#1a7f4b' : t.n ? '#b26a00' : '#c62828') + '">' + t.n + '</b>' +
        (t.qs.length ? '<small class="sub" style="flex:2">' + t.qs.map(q => esc(q.source) + ' ' + q.no + '번 · Lv' + (q.level || '?')).join(' / ') + '</small>' : '<small class="sub" style="flex:2">아직 없음 — 이 유형이 있는 시험지가 필요해요</small>') + '</div>').join('') + '</td></tr>';
    }
  });
  return '<section class="card"><h2>문제은행 현황 <span class="sub">전체 단원 · 유형 커버리지 · 난이도 1(기초)~5(최상) · 단원을 누르면 유형별 문제가 보여요</span></h2>' +
    '<p class="sub" style="margin:4px 0 0">단독 사용 기준: 단원의 <b>모든 유형</b>에 원본(씨앗) 문항이 <input id="bkSeed" type="number" min="1" max="50" value="' + S.seed + '" style="width:56px;min-height:30px;padding:2px 6px"> 개 이상 — 연습량은 유사문항으로 채워요 <button class="btn xs ghost" data-bk="goalSave">기준 저장</button></p>' + tabs +
    '<div style="font-weight:700;margin-bottom:6px">' + (sj === '과학' ? '과학 ' : '') + esc(semName(S.sem.split('|')[1])) + ' · ' + cur.n + '문항 · 유형 ' + cur.tH + '/' + cur.tT + ' (' + cur.pct + '%) · 단원 ' + cur.us.length + '개 중 ' + cur.rd + '개 준비됨</div>' +
    '<div style="overflow-x:auto"><table class="kv" style="width:100%;font-size:13px;border-collapse:collapse"><tr><th style="text-align:left">단원</th><th>유형</th><th>1</th><th>2</th><th>3</th><th>4</th><th>5</th><th>합계</th><th>단독 사용</th></tr>' + body + '</table></div></section>';
}

function qRow(q) {
  const why = q.status === '정답 미확인' ? '정답 미확인 · 원본에 정답이 없어요' : q.unfixable ? '고칠 수 없음 · ' + q.unfixable : (q.flags || []).join(' / ');
  return '<div class="bkrow" style="flex-wrap:wrap"><span class="nm"><span class="bksj' + (q.subject === '과학' ? ' sc' : '') + '">' + esc(q.subject || '수학') + '</span> ' + esc(q.source) + ' ' + esc(q.no) + '번<br><small class="' + (q.status === '정답 미확인' ? 'sub' : 'err') + '">' + esc(why) + '</small></span>' +
    '<button class="btn xs ghost" data-bk="qOpen" data-v="' + esc(q.id) + '">' + (S.qOpen === q.id ? '닫기' : '내용') + '</button>' +
    (S.qDelAsk === q.id ? '<span class="sub">문제은행에서 지울까요?</span><button class="btn xs" data-bk="qDelYes" data-v="' + esc(q.id) + '">지우기</button><button class="btn xs ghost" data-bk="qDelNo">취소</button>'
      : '<button class="btn xs ghost" data-bk="qDelAsk" data-v="' + esc(q.id) + '"' + (S.busy ? ' disabled' : '') + '>삭제</button>') +
    (S.qOpen === q.id ? '<div style="flex-basis:100%">' + qView(q) + '</div>' : '') + '</div>';
}

export function pBank() {
  if (S.key === undefined) { loadKey(); return '<h1>문제은행 업로드</h1><section class="card"><p class="sub">불러오는 중…</p></section>'; }
  if (!tok()) return '<h1>문제은행 업로드<span class="sub">수학·과학 시험지를 올리면 Claude가 단원·유형별로 분류해 문제은행에 쌓아요</span></h1>' +
    '<div class="kpis"><div><b>🔒</b><span>접근 키를 넣으면 문제은행 현황(과목·학기·단원·난이도별)이 여기에 보여요</span></div></div><section class="card"><h2>처음 한 번만: 접근 키 설정</h2><p class="sub">비공개 문제은행 저장소(math-bank)에 파일을 올리려면 GitHub 접근 키가 필요해요. 한 번 넣으면 원장님 계정에 저장돼서, 어느 PC에서든 관리자 로그인만 하면 바로 쓸 수 있어요.</p>' +
    '<ol class="bksteps"><li><a href="https://github.com/settings/personal-access-tokens/new" target="_blank">GitHub 접근 키 만들기</a> 열기 (themilchak-math 로그인)</li><li>Token name: <code>문제은행 업로드</code> · Expiration: 1년</li><li>Repository access: <b>Only select repositories</b> → <code>math-bank</code>만 선택</li><li>Permissions → Repository → <b>Contents: Read and write</b></li><li>[Generate token] → 나온 키(github_pat_…)를 복사해 아래에 붙여넣기</li></ol>' +
    '<div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap"><input id="bkTok" type="password" placeholder="github_pat_로 시작하는 키 붙여넣기" autocomplete="off" style="flex:1;min-width:260px"><button class="btn" data-bk="tokSave"' + (S.tokBusy ? ' disabled' : '') + '>' + (S.tokBusy ? '확인 중…' : '저장') + '</button></div>' +
    (S.tokErr ? '<p class="err">' + esc(S.tokErr) + '</p>' : '') + '</section>';
  if (S.list === null && !S.err) setTimeout(refresh, 0);
  // 방금 올린 파일: 이름 없이 진행 막대 + 퍼센트 + 결과 개수만
  const it = S.items, nAll = it.length;
  const cnt = k => it.filter(x => k.includes(x.st)).length;
  const nOk = cnt(['ok']), nDup = cnt(['dupIn', 'dupDone']), nBad = cnt(['fail', 'skip', 'big']), nDone = nOk + nDup + nBad;
  const pct = nAll ? Math.round(nDone / nAll * 100) : 0;
  const items = nAll ? '<section class="card"><h2>' + (S.busy ? '올리는 중' : '올리기 완료') + ' <span class="sub">파일 ' + nAll + '개</span>' + (S.busy ? '' : '<button class="btn xs ghost" data-bk="clearDone" style="float:right">닫기</button>') + '</h2>' +
    '<div style="display:flex;align-items:center;gap:12px;margin-top:8px"><div style="flex:1;background:var(--soft);border-radius:10px;height:18px;overflow:hidden"><div style="width:' + pct + '%;height:18px;background:' + (S.busy ? 'var(--pri)' : '#1a7f4b') + ';transition:width .3s"></div></div><b style="font-size:20px;min-width:56px;text-align:right">' + pct + '%</b></div>' +
    '<p class="sub" style="margin:8px 0 0">' + [nOk ? '올림 ' + nOk + '개' : '', nDup ? '중복이라 건너뜀 ' + nDup + '개' : '', nBad ? '<span class="err">못 올림 ' + nBad + '개</span>' : '', S.busy ? '남은 파일 ' + (nAll - nDone) + '개' : ''].filter(Boolean).join(' · ') + '</p></section>' : '';
  return '<h1>문제은행 업로드<span class="sub">수학·과학 시험지를 올려 두고 Claude에게 "업로드함 처리해"라고 하면 분류·중복 확인·저장까지 해요' + (S.total != null ? ' · 현재 문제은행 <b>' + ['수학', '과학'].map(k => k + ' ' + ((S.bySubj || {})[k] || 0)).join(' · ') + '문항</b>' : '') + '</span></h1>' +
    kpiHtml() +
    '<section class="card"><input id="bkFile" type="file" multiple accept=".hwp,.hwpx,.pdf,.jpg,.jpeg,.png,.heic,.webp,.zip" hidden>' +
    '<div style="display:flex;align-items:center;gap:10px;margin-bottom:10px;flex-wrap:wrap"><b style="font-size:14px">과목</b><div class="seg">' + [['', '자동 판단'], ['수학', '수학'], ['과학', '과학']].map(([k, l]) => '<button data-bk="subj" data-v="' + k + '" class="' + (S.subj === k ? 'on' : '') + '">' + l + '</button>').join('') + '</div><span class="sub">고르지 않으면 Claude가 내용을 보고 정해요</span></div>' +
    '<div id="bkDrop" data-bk="pick"><b>' + (S.busy ? '올리는 중…' : (S.subj ? S.subj + ' ' : '') + '시험지 파일을 여기에 끌어다 놓거나 눌러서 고르세요') + '</b><span class="sub">HWP·PDF·사진 · 여러 개 한 번에 · 문제만 있는 파일도 괜찮아요 · HWP가 있으면 HWP가 가장 정확해요</span></div>' +
    (S.err ? '<p class="err">' + esc(S.err) + '</p>' : '') + '</section>' + items +
    (S.total != null ? statsHtml() : '') +

    '<section class="card"><h2>업로드함 <span class="sub">어느 PC에서 올린 것이든 함께 세어요 · 매시간 자동 처리</span><button class="btn xs ghost" data-bk="refresh" style="float:right">새로고침</button></h2>' +
      '<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:6px">' +
      '<div style="background:var(--soft);border-radius:12px;padding:14px 16px"><div style="font-size:30px;font-weight:800;line-height:1.1">' + (S.list ? S.list.length : '…') + '<small style="font-size:15px;font-weight:700;margin-left:3px">개</small></div><div class="sub" style="margin-top:4px">처리 대기 중인 시험지</div></div>' +
      '<div style="background:#e6f4ec;border-radius:12px;padding:14px 16px"><div style="font-size:30px;font-weight:800;line-height:1.1;color:#1a7f4b">' + (S.total != null ? Object.keys(S.done || {}).length : '…') + '<small style="font-size:15px;font-weight:700;margin-left:3px">개</small></div><div class="sub" style="margin-top:4px">지금까지 처리한 시험지</div></div>' +
      '</div></section>' +
    (S.total != null ? '<section class="card"' + ((S.unfix || []).length ? ' style="border:1.5px solid #f3c1c1"' : '') + '><h2>오류 확인 <span class="sub">' + ((S.unfix || []).length ? '살릴 수 없는 문항 ' + S.unfix.length + '개 · 원본에 그림·글이 없거나 잘려서 Claude가 보완할 수 없어요 · 출제에는 이미 빠져 있어요' : '살릴 수 없는 문항 없음 · 고칠 수 있는 오류는 Claude가 매시간 자동으로 고쳐요') + '</span></h2>' +
      (S.bulkMsg ? '<p style="color:#1a7f4b;font-weight:700">' + esc(S.bulkMsg) + '</p>' : '') +
      (S.bulkErr ? '<p class="err" style="font-weight:700">' + esc(S.bulkErr) + '</p>' : '') +
      ((S.unfix || []).length ? '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:6px 0 10px">' +
        (S.bulkAsk ? '<b class="err">' + S.unfix.length + '문항과 그 그림을 문제은행에서 지울까요? 되돌릴 수 없어요.</b><button class="btn" style="background:#c62828" data-bk="bulkYes"' + (S.busy ? ' disabled' : '') + '>모두 지우기</button><button class="btn ghost" data-bk="bulkNo">취소</button>'
          : '<button class="btn" style="background:#c62828" data-bk="bulkAsk"' + (S.busy ? ' disabled' : '') + '>한 번에 모두 삭제</button><button class="btn ghost" data-bk="unfixOpen">' + (S.unfixOpen !== false ? '목록 닫기' : '목록 보기') + '</button>') +
        '<span class="sub">하나씩 확인하려면 [목록 보기] → [내용]</span></div>' +
        (S.unfixOpen !== false ? (() => { const g = {}; S.unfix.forEach(q => (g[q.unfixable] = g[q.unfixable] || []).push(q)); return Object.entries(g).sort((a, b) => b[1].length - a[1].length).map(([k, qs]) => '<div style="margin:8px 0 4px;font-weight:700">' + esc(k) + ' <small class="sub">' + qs.length + '문항</small></div>' + qs.map(qRow).join('')).join(''); })() : '') : '') +
      '</section>' : '') +
    '<p class="sub" style="margin-top:8px">접근 키는 원장님 계정에 저장돼 있어요 · <a href="#" data-bk="tokReset">접근 키 다시 설정</a></p>';
}
