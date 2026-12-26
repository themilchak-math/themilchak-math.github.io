// 문제 출제·채점·학생별 취약 공략 (PC 관리자, 원장님 전용)
// ① 시험지(매쓰프로 등 PDF: 문제·정답·해설)를 올리면 브라우저에서 바로 문항별로 잘라 문제은행 형식으로 저장하고 출제
//    HWP 시험지(모의고사 등)는 업로드함에 올려 매시간 처리 후 출제 목록에 문항이 채워져요 (sets/<세트>.json)
// ② 학생용 시험지 인쇄(우리 양식) · 정답·해설은 PC에서만
// ③ 학생별 채점(틀린 번호 누르기) → 수업 기록의 '평가·문제 결과'에 저장(학부모 알림 포함)
// ④ 틀린 문제가 쌓이면 학생별 학기·단원·유형·난이도 취약점 → 취약 유형 위주 맞춤 문제를 문제은행에서 골라 출제
// 저장: 문항·그림 → 비공개 저장소 math-bank(main)의 data/·images/·index.json (Git Data API로 한 번에 커밋)
//       출제 기록 fin/dr_set_<id>, 채점 결과 fin/dr_res_<세트id>_<학생id> (fin은 원장님만 읽고 쓰기 — 보안 규칙 그대로)
//       문항 단원·유형은 처음엔 고른 단원으로 두고(cls_pending) 매시간 Claude가 글자만 보고 세분류해요
const REPO = 'themilchak-math/math-bank';
const GH = 'https://api.github.com/repos/' + REPO;
const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
const KATEX = 'https://cdnjs.cloudflare.com/ajax/libs/KaTeX/0.16.9/';
const CIRC = '①②③④⑤';
const SEMC = { 'M1-1': '중1-1', 'M1-2': '중1-2', 'M2-1': '중2-1', 'M2-2': '중2-2', 'M3-1': '중3-1', 'M3-2': '중3-2' };
const semLabel = s => SEMC[s] || String(s || '').replace(/^H-/, '');

const S = { badQ: new Set(), exAns: {}, tab: 'list', f: null, busy: '', err: '', prog: '', ex: null, sets: null, res: null, idx: null, tax: null, open: '', grade: null, ans: '', stu: '', pick: null, n: 20, cache: {} };
let X = null, rr = () => {};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = () => X.today();
const isHwp = f => !!f && (/\.hwpx?$/i.test(f.name) || f.inbox);
const stamp = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()); };
const fileB64 = f => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(f); });

/* ---------- GitHub (문제은행 저장소) ---------- */
const tok = () => X.bankTok();
// 오류를 쉬운 말로: 키 만료(401)·인터넷 끊김
const errText = e => (e && e.status === 401) ? '문제은행 접근 키가 맞지 않거나 만료됐어요. 접근 키를 다시 설정해 주세요 → [문제은행] 메뉴 맨 아래 [접근 키 다시 설정]'
  : (e instanceof TypeError && /fetch|network|load failed/i.test(e.message || '')) ? '문제은행(GitHub)에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요'
  : String((e && e.message) || e || '알 수 없는 오류');
async function ghf(path, opt = {}, raw) {
  const r = await fetch(path.startsWith('http') ? path : GH + path, { cache: 'no-store', ...opt, headers: { Authorization: 'Bearer ' + tok(), Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(opt.headers || {}) } });
  if (r.status === 404 && (!opt.method || opt.method === 'GET')) return null;
  if (!r.ok) { let m = ''; try { m = (await r.json()).message || ''; } catch (e) { } const er = new Error('GitHub 오류 ' + r.status + (m ? ' · ' + m : '')); er.status = r.status; throw er; }
  return raw === 'blob' ? r.blob() : raw ? r.text() : r.json();
}
const rawText = p => ghf('/contents/' + p.split('/').map(encodeURIComponent).join('/') + '?ref=main', {}, true);
const rawBlob = p => ghf('/contents/' + p.split('/').map(encodeURIComponent).join('/') + '?ref=main', {}, 'blob');
// 여러 파일을 커밋 하나로: files [{path, b64}|{path, text}], mk(): 최신 index.json 등 다시 만들 때(충돌 시 재시도)
async function commit(files, message, mk) {
  for (let k = 0; k < 3; k++) {
    const ref = await ghf('/git/ref/heads/main'); const base = ref.object.sha;
    const cm = await ghf('/git/commits/' + base);
    const extra = mk ? await mk() : [];
    const all = files.concat(extra), tree = [];
    for (const f of all) {
      const b = await ghf('/git/blobs', { method: 'POST', body: JSON.stringify(f.b64 != null ? { content: f.b64, encoding: 'base64' } : { content: f.text, encoding: 'utf-8' }) });
      tree.push({ path: f.path, mode: '100644', type: 'blob', sha: b.sha });
    }
    const t = await ghf('/git/trees', { method: 'POST', body: JSON.stringify({ base_tree: cm.tree.sha, tree }) });
    const c = await ghf('/git/commits', { method: 'POST', body: JSON.stringify({ message, tree: t.sha, parents: [base] }) });
    try { await ghf('/git/refs/heads/main', { method: 'PATCH', body: JSON.stringify({ sha: c.sha }) }); return; }
    catch (e) { if (e.status !== 422 || k === 2) throw e; } // 그사이 다른 커밋(매시간 처리 등)이 들어오면 다시
  }
}
async function loadBank(force) {
  if (S.idx && !force) return;
  const [i, t] = await Promise.all([rawText('index.json'), S.tax ? null : rawText('taxonomy.json')]);
  if (i == null) { S.idxBad = true; throw new Error('문제은행 목록을 불러오지 못했어요. 연결 키를 확인하거나 잠시 후 다시 열어 주세요'); }
  S.idxBad = false; S.idx = JSON.parse(i || '[]'); if (t) S.tax = JSON.parse(t);
}
// 원장님이 시험지 미리보기에서 [이상해요]로 신고하고 아직 고쳐지지 않은 문항(req/bad_<시각>_<문항id>.json)
async function loadBad() {
  try { const L = await ghf('/contents/req?ref=main'); S.badQ = new Set((Array.isArray(L) ? L : []).map(f => f.name).filter(n => /^bad_\d{8}-\d{6}_.+\.json$/.test(n)).map(n => n.replace(/^bad_\d{8}-\d{6}_/, '').replace(/\.json$/, ''))); }
  catch (e) { console.warn('신고 목록', e); }
}
// 문제은행 저장소(GitHub)로 나가는 글에는 세트 제목을 쓰지 않아요(취약 공략 제목에는 학생 이름이 들어 있음) → 종류·과정·날짜만. 세트 번호는 따로 감
const ghTitle = st => st ? [st.src, st.course, st.date].filter(Boolean).join(' ') : '';
// 신고 저장: 미리보기 창(window.opener.__drBad)에서 부름 → math-bank main의 req/에 남기면 매시간 처리가 원인을 찾아 고치고 오류 장부에 적음
async function reportBad(r) {
  const qid = String(r.qid || ''); if (!qid) throw new Error('문항 번호가 없어요');
  const rec = { qid, reason: String(r.reason || '기타').slice(0, 40), note: String(r.note || '').slice(0, 500), where: r.where === '정답' ? '정답·해설' : '문제', set: r.set || '', title: ghTitle((S.sets || []).find(x => x.id === r.set)), no: r.no || null, at: new Date().toISOString() };
  await commit([{ path: 'req/bad_' + stamp() + '_' + qid + '.json', text: JSON.stringify(rec, null, 1) }], '신고: ' + qid + ' · ' + rec.reason);
  S.badQ.add(qid);
}
async function srcData(src) {
  if (!S.cache[src]) S.cache[src] = JSON.parse((await rawText('data/' + src + '.json')) || '{"questions":[]}');
  return S.cache[src];
}
const imgCache = {};
async function imgURL(name) {
  if (!imgCache[name]) { const b = await rawBlob('images/' + name); imgCache[name] = b ? await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(b); }) : ''; }
  return imgCache[name];
}

/* ---------- Firestore (fin/dr_*) ---------- */
async function loadFS(force) {
  if (S.sets && !force) return;
  const s = await X.getDocs(X.query(X.collection(X.db, 'fin'), X.where('k', 'in', ['drset', 'drres'])));
  S.sets = []; S.res = [];
  s.docs.forEach(d => { const v = Object.assign({ id: d.id }, d.data()); (v.k === 'drset' ? S.sets : S.res).push(v); });
  S.sets.sort((a, b) => (b.ts || 0) - (a.ts || 0));
}

/* ---------- PDF → 문항 그림 (브라우저 pdf.js) ---------- */
let pdfjsP = null;
function pdfjs() {
  if (!pdfjsP) pdfjsP = new Promise((ok, no) => { const s = document.createElement('script'); s.src = PDFJS + 'pdf.min.js'; s.onload = () => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js'; ok(window.pdfjsLib); }; s.onerror = () => no(new Error('PDF 도구를 불러오지 못했어요')); document.head.appendChild(s); });
  return pdfjsP;
}
const NUM = /^\s*0?(\d{1,2})\s*[.)]?\s*$/, NUMT = /^\s*0?(\d{1,2})\s*[.)]\s*\S/;
async function readPdf(file) {
  const lib = await pdfjs(); const doc = await lib.getDocument({ data: await file.arrayBuffer() }).promise; const pages = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const pg = await doc.getPage(p); const vp = pg.getViewport({ scale: 1 }); const tc = await pg.getTextContent();
    const items = tc.items.filter(i => i.str && i.str.trim()).map(i => { const h = Math.hypot(i.transform[2], i.transform[3]) || i.height || 10; return { s: i.str, x: i.transform[4], y: vp.height - i.transform[5] - h, w: i.width, h }; });
    const lines = []; items.sort((a, b) => a.y - b.y || a.x - b.x);
    for (const it of items) { const L = lines.find(l => Math.abs(l.y - it.y) < Math.max(3, it.h * 0.45) && Math.abs(l.cx - (it.x < vp.width / 2 ? 0 : 1)) < 1 && (it.x - l.x1) < 40 && it.x >= l.x0 - 2); if (L) { L.parts.push(it); L.x1 = Math.max(L.x1, it.x + it.w); } else lines.push({ y: it.y, x0: it.x, x1: it.x + it.w, cx: it.x < vp.width / 2 ? 0 : 1, parts: [it] }); }
    lines.forEach(l => { l.parts.sort((a, b) => a.x - b.x); l.t = l.parts.map(p => p.s).join('').replace(/[\x00-\x08]/g, ' '); l.x0 = Math.min(...l.parts.map(p => p.x)); });
    pages.push({ pg, W: vp.width, H: vp.height, lines: lines.sort((a, b) => a.y - b.y) });
  }
  return pages;
}
function findChain(pages, from = 0, preferFirst, ansOK) {
  const cands = [];
  for (let pi = from; pi < pages.length; pi++) {
    const P = pages[pi]; const c = [];
    P.lines.forEach(l => { if (!ansOK && ANSL.test(l.t)) return; const m = NUM.exec(l.parts[0].s) || NUMT.exec(l.t); const es = /^\s*\[?\s*(서술형|논술형|서답형)\s*\d+\s*\]?/.test(l.t); if (m || es) c.push({ n: m ? +m[1] : null, pi, col: l.x0 < P.W / 2 ? 0 : 1, y: l.y, x: l.x0 }); });
    const left = {}; c.forEach(k => { left[k.col] = Math.min(left[k.col] ?? 1e9, k.x); });
    c.filter(k => k.x <= left[k.col] + 30).sort((a, b) => a.col - b.col || a.y - b.y).forEach(k => cands.push(k));
  }
  let best = [];
  cands.forEach((c, i) => { if (c.n !== 1) return; const run = []; let e = 1; for (const k of cands.slice(i)) { if (k.n === e || (k.n === e + 1 && run.length) || (k.n === null && run.length)) { const nn = k.n === null ? e : k.n; run.push(Object.assign({}, k, { n: nn })); e = nn + 1; } } if (preferFirst ? run.length > best.length : run.length >= best.length) best = run; });
  return best;
}
const ANSL = /^\s*0?\d{1,2}\s*(정답|해설|풀이)/; // '1 정답 ②' 같은 정답·해설 칸의 번호 줄
const isAnsPage = P => { const t = P.lines.map(l => l.t).join('\n'); return (t.match(/(?:^|\s)0?\d{1,2}\s*[.)]?\s*[①②③④⑤]/g) || []).length >= 8 || P.lines.filter(l => ANSL.test(l.t)).length >= 3 || /빠른\s*정답|정답\s*및\s*해설|정\s*답\s*표/.test(t); };
async function cropPages(P, rect, scale = 2.4) {
  const vp = P.pg.getViewport({ scale }); const cv = document.createElement('canvas'); cv.width = Math.ceil(rect.w * scale); cv.height = Math.ceil(rect.h * scale);
  const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height);
  await P.pg.render({ canvasContext: cx, viewport: vp, transform: [1, 0, 0, 1, -rect.x * scale, -rect.y * scale] }).promise;
  return trim(cv);
}
function trim(cv) {
  const cx = cv.getContext('2d'), { width: w, height: h } = cv, d = cx.getImageData(0, 0, w, h).data;
  const dark = (x, y) => { const i = (y * w + x) * 4; return (d[i] + d[i + 1] + d[i + 2]) / 3 < 215; };
  // 끝까지 이어진 테두리·구분선은 지움
  for (const x of [...Array(Math.min(20, w)).keys(), ...Array.from({ length: Math.min(20, w) }, (_, i) => w - 1 - i)]) { let n = 0; for (let y = 0; y < h; y++) n += dark(x, y); if (n > h * 0.8) { cx.fillStyle = '#fff'; cx.fillRect(x, 0, 1, h); } }
  // 위·아래 끝의 가로 구분선(빈칸 너머 한 줄짜리)도 지움
  { const dd = cx.getImageData(0, 0, w, h).data; const rowDark = y => { let n = 0; for (let x = 0; x < w; x += 2) { const i = (y * w + x) * 4; if ((dd[i] + dd[i + 1] + dd[i + 2]) / 3 < 215) n++; } return n / (w / 2); };
    for (const dir of [1, -1]) { let y = dir > 0 ? 0 : h - 1; while (y >= 0 && y < h) { const r = rowDark(y); if (r === 0) { y += dir; continue; } if (r > 0.8) { let k = 0; while (k < 5 && y + dir * k >= 0 && y + dir * k < h && rowDark(y + dir * k) > 0.3) k++; if (k <= 4) { cx.fillStyle = '#fff'; cx.fillRect(0, dir > 0 ? y : y - k + 1, w, k); y += dir * k; continue; } } break; } } }
  const d2 = cx.getImageData(0, 0, w, h).data; const ink = (x, y) => { const i = (y * w + x) * 4; return (d2[i] + d2[i + 1] + d2[i + 2]) / 3 < 200; };
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (ink(x, y)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return null;
  const p = 10; x0 = Math.max(0, x0 - p); y0 = Math.max(0, y0 - p); x1 = Math.min(w, x1 + p); y1 = Math.min(h, y1 + p);
  const o = document.createElement('canvas'); o.width = x1 - x0; o.height = y1 - y0; o.getContext('2d').drawImage(cv, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
  return o;
}
function stack(cvs) {
  cvs = cvs.filter(Boolean); if (!cvs.length) return null;
  const W = Math.max(...cvs.map(c => c.width)), H = cvs.reduce((a, c) => a + c.height, 0) + 12 * (cvs.length - 1);
  const o = document.createElement('canvas'); o.width = W; o.height = H; const cx = o.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, W, H);
  let y = 0; cvs.forEach(c => { cx.drawImage(c, 0, y); y += c.height + 12; }); return o;
}
const header = (pages) => { // 여러 페이지에 같은 높이로 반복되는 머리말·꼬리말 줄
  const cnt = {}; pages.forEach(P => new Set(P.lines.map(l => l.t.trim() + '|' + Math.round(l.y / 8))).forEach(k => { cnt[k] = (cnt[k] || 0) + 1; }));
  return k => (cnt[k] || 0) >= Math.max(2, pages.length / 2);
};
// 번호 체인 → 문항별 영역 그림 (두 단·다음 단/페이지로 이어짐 처리)
async function cutAll(pages, chain, endPage, onProg) {
  const rep = header(pages);
  const cols = pi => { const P = pages[pi]; const two = chain.some(c => c.pi === pi && c.col === 1) || P.lines.filter(l => l.x0 > P.W / 2 + 10).length > 5; return two ? [[0, P.W / 2], [P.W / 2, P.W]] : [[0, P.W]]; };
  const yb = pi => { const P = pages[pi]; let top = P.H * 0.04, bot = P.H * 0.96; P.lines.forEach(l => { if (rep(l.t.trim() + '|' + Math.round(l.y / 8))) { if (l.y < P.H * 0.2) top = Math.max(top, l.y + 14); else if (l.y > P.H * 0.8) bot = Math.min(bot, l.y - 2); } }); return [top, bot]; };
  const slots = []; for (let pi = chain[0].pi; pi < endPage; pi++) cols(pi).forEach((_, ci) => slots.push([pi, ci]));
  const colOf = c => Math.min(c.col, cols(c.pi).length - 1);
  const out = [];
  for (let k = 0; k < chain.length; k++) {
    const s = chain[k], nx = chain[k + 1]; let si = slots.findIndex(([p, c]) => p === s.pi && c === colOf(s)); let y0 = s.y - 4; const parts = []; let txt = '';
    while (si >= 0 && si < slots.length) {
      const [pi, ci] = slots[si]; const [c0, c1] = cols(pi)[ci]; const [top, bot] = yb(pi); const P = pages[pi];
      let y1 = bot; if (nx && nx.pi === pi && colOf(nx) === ci && nx.y > y0) y1 = nx.y - 4;
      const ls = P.lines.filter(l => l.x0 >= c0 - 2 && l.x0 < c1 && l.y >= Math.max(y0, top) - 1 && l.y < y1);
      // 보기 ⑤ 아래 큰 빈칸 뒤 다른 내용(이름 칸 등)은 자름
      const f5 = ls.filter(l => l.t.includes('⑤')); if (f5.length) { const yf = Math.max(...f5.map(l => l.y)); const after = ls.filter(l => l.y > yf + 2); if (after.length && after[0].y - yf > 55) y1 = yf + 26; else if (!after.length) y1 = Math.min(y1, yf + 40); }
      txt += ' ' + ls.filter(l => l.y < y1).map(l => l.t).join(' ');
      if (y1 - Math.max(y0, top) > 8) parts.push(await cropPages(P, { x: c0 + 2, y: Math.max(y0, top), w: c1 - c0 - 4, h: y1 - Math.max(y0, top) }));
      if (y1 < bot - 1 || /⑤/.test(txt)) break;
      si++; if (si >= slots.length) break;
      const [np, nc] = slots[si]; if (nx && nx.pi === np && colOf(nx) === nc && nx.y < yb(np)[0] + 40) break;
      const nt = pages[np].lines.filter(l => l.x0 >= cols(np)[nc][0] - 2 && l.x0 < cols(np)[nc][1] && l.y < (nx && nx.pi === np && colOf(nx) === nc ? nx.y : 1e9)).map(l => l.t).join(' ');
      if (/이름|성명|점수|수험번호/.test(nt)) break;
      y0 = yb(np)[0];
    }
    out.push({ n: s.n, cv: stack(parts), text: txt.replace(/\s+/g, ' ').trim() });
    onProg && onProg(k + 1, chain.length);
  }
  return out;
}
function parseAnswers(pages, from, n) {
  const t = pages.slice(from).map(P => P.lines.map(l => l.t).join('\n')).join('\n');
  const a = {}; let m; const re = /(?<![\d-])0?(\d{1,2})\s*[.)번]?\s*(?:정답\s*)?((?:[①②③④⑤][ \t]*,?[ \t]*)+)/g;
  while ((m = re.exec(t))) { const k = +m[1]; if (k >= 1 && k <= n && !a[k]) a[k] = (m[2].match(/[①②③④⑤]/g) || []).join(','); }
  return a;
}
async function extract(f) {
  S.busy = 'PDF 읽는 중…'; S.err = ''; rr();
  const qp = await readPdf(f.q);
  if (qp.reduce((a, P) => a + P.lines.length, 0) < qp.length * 5) throw new Error('글자가 없는 스캔 PDF예요. 이런 PDF는 [문제은행] 메뉴로 올려 주세요(매시간 처리).');
  // 문제 PDF 안에 정답·해설이 같이 있으면 그 앞까지만 문제로
  let qEnd = qp.length; for (let i = 1; i < qp.length; i++) if (isAnsPage(qp[i])) { qEnd = i; break; }
  const chain = findChain(qp.slice(0, qEnd));
  // 앞쪽 여러 페이지에 글자가 거의 없고(문제가 그림) 뒤쪽 정답·해설에만 번호가 있으면 정답 칸을 문제로 오인하지 않게
  if (chain.length >= 2 && qp.slice(0, chain[0].pi).filter(P => P.lines.length < 3).length >= 2) chain.length = 0;
  if (chain.length < 2) { const e = new Error('이 PDF는 문제 번호가 그림으로 되어 있어 바로 자를 수 없어요. [업로드함으로 보내고 출제]를 누르면 매시간 처리(글자 인식)로 문제은행에 저장되고 출제 문항이 채워져요.'); e.inbox = true; throw e; }
  S.busy = '문항 자르는 중…'; rr();
  const qs = await cutAll(qp, chain, Math.min(qEnd, qp.length), (i, n) => { S.busy = '문항 자르는 중… ' + i + '/' + n; rr(); });
  const N = qs.length;
  // 정답: 정답 PDF → 없으면 문제 PDF 뒤쪽 · 해설: 해설 PDF → 없으면 정답 PDF/문제 PDF 뒤쪽의 번호 체인
  let ans = {}, sols = {};
  const ap = f.a ? await readPdf(f.a) : null, sp = f.s ? await readPdf(f.s) : null;
  if (ap) ans = parseAnswers(ap, 0, N); if (Object.keys(ans).length < N / 2 && qEnd < qp.length) ans = Object.assign(parseAnswers(qp, qEnd, N), ans);
  if (sp && Object.keys(ans).length < N / 2) ans = Object.assign(parseAnswers(sp, 0, N), ans);
  const solSrc = sp || (ap && ap.length > 1 ? ap : null) || (qEnd < qp.length ? qp : null);
  if (solSrc) {
    const from = solSrc === qp ? qEnd : 0; const ch = findChain(solSrc.slice(from), 0, false, true).map(c => Object.assign(c, { pi: c.pi + from }));
    if (ch.length >= N / 2) { S.busy = '해설 자르는 중…'; rr(); (await cutAll(solSrc, ch, solSrc.length)).forEach(x => { if (x.cv && x.n <= N && x.cv.height > 120) sols[x.n] = x.cv; }); }
  }
  return { qs, ans, sols };
}
const b64png = cv => cv.toDataURL('image/png').split(',')[1];

/* ---------- PDF 시험지 세트 저장 ---------- */
function unitFor(course, units) {
  // 고른 단원(대단원 이름) → 문제은행 단원 코드 (하나만 골랐을 때 그 대단원의 첫 중단원, 나중에 Claude가 세분류)
  if (!S.tax || units.length !== 1) return '';
  const e = Object.entries(S.tax.units).find(([k, v]) => semLabel(v.sem) === course && v.big === units[0]); return e ? e[0] : '';
}
async function saveMP() {
  const f = S.f, ex = S.ex; S.busy = '문제은행에 저장하는 중…'; rr();
  await loadBank();
  const id = 'MP-' + today().replace(/-/g, '') + '-' + Date.now().toString(36).slice(-4);
  const files = [], recs = [];
  ex.qs.forEach((q, i) => {
    if (!q.cv) return;
    const no = i + 1, qid = id + '-' + String(no).padStart(2, '0'), figs = [qid + '-fig1.png'];
    files.push({ path: 'images/' + figs[0], b64: b64png(q.cv) });
    let sol = '', solsrc = '';
    if (ex.sols[q.n]) { const sn = qid + '-sol1.png'; files.push({ path: 'images/' + sn, b64: b64png(ex.sols[q.n]) }); figs.push(sn); sol = '[해설그림:' + sn + ']'; solsrc = '원본'; }
    const a = (S.exAns[q.n] || '').trim();
    recs.push({ id: qid, subject: f.subj, source: id, no, unit: unitFor(f.course, f.units), type: '', level: 3, points: null, format: /^[①②③④⑤,]+$/.test(a) || /[①⑤]/.test(q.text) ? '선택형' : '서술형',
      stem: '[그림1]', choices: /[①⑤]/.test(q.text) || /^[①②③④⑤,]+$/.test(a) ? CIRC.split('') : [], answer: a, solution: sol, solution_source: solsrc, reviewed: false, figures: figs,
      fp_exact: 'MP' + qid, fp_template: 'MP' + qid, similar_to: [], also_in: [], image_only: true, to_text: true, orig_img: figs[0], pdf_text: q.text.slice(0, 1500), cls_pending: true,
      unit_hint: f.course + ' ' + f.units.join(', '), status: a ? '정상' : '정답 미확인', flags: a ? [] : ['정답 없음(정답 미확인)'], fixes: [] });
  });
  f.title = f.title || f.q.name.replace(/\.[^.]+$/, '');
  const src = { id, title: f.title, kind: '출제 PDF', subject: f.subj, course: f.course, units: f.units, date: f.date };
  files.push({ path: 'data/' + id + '.json', text: JSON.stringify({ source: src, questions: recs }, null, 1) + '\n' });
  await commit(files, '시험지 출제: ' + f.title + ' (' + recs.length + '문항)', async () => {
    const idx = JSON.parse((await rawText('index.json')) || '[]').filter(r => r.source !== id);
    recs.forEach(r => idx.push({ id: r.id, subject: r.subject, source: r.source, no: r.no, unit: r.unit, type: r.type, level: r.level, format: r.format, answer: r.answer, solution_source: r.solution_source, reviewed: false, status: r.status, flags: r.flags, fp_exact: r.fp_exact, fp_template: r.fp_template, similar_to: [], also_in: [], image_only: true }));
    S.idx = idx; return [{ path: 'index.json', text: JSON.stringify(idx, null, 1) + '\n' }];
  });
  S.cache[id] = { source: src, questions: recs };
  await saveSet({ src: '시험지', title: f.title, date: f.date, subj: f.subj, course: f.course, units: f.units, qids: recs.map(r => r.id), sids: f.sids });
}
// HWP 시험지: 업로드함(inbox 브랜치)에 SET-<세트> 표시를 붙여 올리고, 처리되면 sets/<세트>.json 에 문항 id 순서가 생겨요
// 이미 문제은행에 있는 시험지면(같은 파일 지문 또는 같은 원래 파일 이름) 업로드함을 거치지 않고 바로 출제
async function blobSha(f) {
  const buf = new Uint8Array(await f.arrayBuffer()); const head = new TextEncoder().encode('blob ' + buf.length + '\0');
  const all = new Uint8Array(head.length + buf.length); all.set(head); all.set(buf, head.length);
  return [...new Uint8Array(await crypto.subtle.digest('SHA-1', all))].map(b => b.toString(16).padStart(2, '0')).join('');
}
async function knownExam(file) {
  try {
    const pj = JSON.parse(await rawText('processed.json') || '{}').files || {}; const sha = await blobSha(file);
    let hit = pj[sha]; if (!hit) hit = Object.values(pj).find(v => v.name === file.name && v.source && !/^MP-/.test(v.source));
    if (!hit || !hit.source) return null; await loadBank(true); const src = hit.source, m = new Map();
    S.idx.forEach(q => { if (q.source === src) m.set(+q.no, q.id); (q.also_in || []).forEach(a => { if (a.startsWith(src + '-')) { const n = +a.slice(src.length + 1); if (n && !m.has(n)) m.set(n, q.dup_of || q.id); } }); });
    const qids = [...m.keys()].sort((a, b) => a - b).map(n => m.get(n)); return qids.length ? { src, qids } : null;
  } catch (e) { console.warn('기존 시험지 확인', e); return null; }
}
async function saveHwpSet() {
  const f = S.f; S.busy = '문제은행에 있는 시험지인지 확인 중…'; rr();
  const k = await knownExam(f.q);
  if (k) { const id = await saveSet({ src: '시험지', title: f.title || f.q.name.replace(/\.[^.]+$/, ''), date: f.date, subj: f.subj, course: f.course, units: f.units, qids: k.qids, sids: f.sids, file: f.q.name, from: k.src }); S.sets.find(x => x.id === id).instant = true; return id; } S.busy = '업로드함에 올리는 중…'; rr();
  const key = Date.now().toString(36); const id = 'dr_set_' + key;
  const name = stamp() + '_' + f.subj + '_SET-' + key + '_' + f.q.name.replace(/[\\/:*?"<>|#%]/g, '_');
  await ghf('/contents/inbox/' + encodeURIComponent(name), { method: 'PUT', body: JSON.stringify({ message: '출제용 시험지: ' + f.q.name, content: await fileB64(f.q), branch: 'inbox' }) });
  const v = { k: 'drset', ts: Date.now(), src: '시험지', title: f.title || f.q.name.replace(/\.[^.]+$/, ''), date: f.date, subj: f.subj, course: f.course, units: f.units, qids: [], sids: f.sids, pending: key, file: f.q.name };
  await X.setDoc(X.doc(X.db, 'fin', id), v); S.sets.unshift(Object.assign({ id }, v)); return id;
}
// 처리 대기 세트: sets/<key>.json 이 생겼으면 문항 id를 채움
async function fillPending() {
  for (const st of (S.sets || []).filter(x => x.pending)) {
    try { const t = await rawText('sets/' + st.pending + '.json'); if (!t) continue; const j = JSON.parse(t); if (!j.qids || !j.qids.length) continue;
      await X.setDoc(X.doc(X.db, 'fin', st.id), { qids: j.qids, pending: '' }, { merge: true }); st.qids = j.qids; st.pending = ''; st.fresh = true; } catch (e) { }
  }
}
// 문제은행에서 문항이 모두 지워진 출제 기록(잘못 잘려 지운 것 등)은 채점 전이면 자동으로 정리
async function pruneSets() {
  if (!S.idx || !S.sets || S.idxBad || S.idx.length < 50) return; const have = new Set(S.idx.map(q => q.id));
  for (const st of S.sets.filter(x => !x.pending && !x.fresh && x.qids.length && !x.qids.some(id => have.has(id)) && !S.res.some(r => r.set === x.id))) {
    try { await X.deleteDoc(X.doc(X.db, 'fin', st.id)); S.sets = S.sets.filter(x => x.id !== st.id); } catch (e) { }
  }
}
// 서술형(보기 없는 문항)은 항상 맨 뒤에 — 선택형 순서는 그대로
const isEssay = id => { const q = (S.idx || []).find(x => x.id === id); return !!q && q.format === '서술형'; };
const essayLast = qids => qids.filter(id => !isEssay(id)).concat(qids.filter(isEssay));
async function saveSet(o) {
  if (o.qids && o.qids.length) o = Object.assign({}, o, { qids: essayLast(o.qids) });
  const id = 'dr_set_' + Date.now().toString(36);
  const v = Object.assign({ k: 'drset', ts: Date.now() }, o);
  await X.setDoc(X.doc(X.db, 'fin', id), v); S.sets.unshift(Object.assign({ id }, v));
  if (v.qids && v.qids.length) putReq('sol_' + id.slice(7), { qids: v.qids, title: ghTitle(v) }); // ③ 해설 준비 요청
  return id;
}
// 매시간 처리(Claude)에게 일을 맡기는 요청 파일: math-bank main의 req/<이름>.json (처리하면 지워져요)
async function putReq(name, obj) {
  try { await ghf('/contents/req/' + name + '.json', { method: 'PUT', body: JSON.stringify({ message: '요청: ' + name, content: btoa(unescape(encodeURIComponent(JSON.stringify(Object.assign({ at: new Date().toISOString() }, obj))))), branch: 'main' }) }); } catch (e) { console.warn('요청 파일', e); }
}
// ⑤ 문항별 실제 오답률(채점 3회 이상)을 stats/qstats.json 으로 → 매시간 처리에서 난이도 보정·정답 오류 의심 표시
async function syncStats() {
  try {
    const m = {}; S.res.forEach(r => { const st = S.sets.find(x => x.id === r.set); if (!st) return; st.qids.forEach((q, i) => { const o = m[q] || (m[q] = { n: 0, w: 0 }); o.n++; if (r.wrong.includes(i + 1)) o.w++; }); });
    const out = {}; Object.entries(m).forEach(([k, v]) => { if (v.n >= 3) out[k] = v; }); if (!Object.keys(out).length) return;
    const body = JSON.stringify(out); if (S.statsSent === body) return;
    const cur = await ghf('/contents/stats/qstats.json?ref=main'); if (cur && cur.content && decodeURIComponent(escape(atob(cur.content.replace(/\s/g, '')))) === body) { S.statsSent = body; return; }
    await ghf('/contents/stats/qstats.json', { method: 'PUT', body: JSON.stringify({ message: '문항별 채점 통계', content: btoa(unescape(encodeURIComponent(body))), sha: cur ? cur.sha : undefined, branch: 'main' }) });
    S.statsSent = body;
  } catch (e) { console.warn('통계', e); }
}

/* ---------- 채점 → 평가·문제 결과 ---------- */
async function saveGrade(setId, sid) {
  const st = S.sets.find(x => x.id === setId); const g = S.grade; const n = st.qids.length;
  const wrong = [...g.w].sort((a, b) => a - b);
  const rid = 'dr_res_' + setId.slice(7) + '_' + sid; const old = S.res.find(r => r.id === rid);
  const memo = (wrong.length ? '틀린 번호: ' + wrong.join(', ') : '모두 맞음') + (st.src === '취약공략' ? ' · 취약 유형 맞춤 문제' : st.src === '오답 다시' ? ' · 오답 다시 풀기' : '');
  let testId = old && old.testId;
  const parent = st.of ? X.D().tests.find(t => t.id === st.of) : null;
  if (testId && X.D().tests.some(t => t.id === testId)) await X.updateDoc(X.doc(X.db, 'tests', testId), { total: n, wrong: wrong.length, memo });
  else if (parent) { const r = await X.saveTest(X.reData(parent, X.D().tests, { date: g.date || today(), total: n, wrong: wrong.length, memo, by: X.TNAME() })); testId = r.id; }
  else {
    const t = X.testData({ sid, date: g.date || today(), kind: st.src === '취약공략' ? '클리닉문제' : '오늘 푼 문제', subj: st.subj || '수학', course: st.course || '', units: st.units || [], title: st.title, total: n, wrong: wrong.length, memo, by: X.TNAME() });
    const r = await X.saveTest(t); testId = r.id;
  }
  const v = { k: 'drres', set: setId, sid, wrong, total: n, date: g.date || today(), testId: testId || '', ts: Date.now() };
  await X.setDoc(X.doc(X.db, 'fin', rid), v);
  S.res = S.res.filter(r => r.id !== rid).concat([Object.assign({ id: rid }, v)]);
  if (wrong.length) putReq('var_' + setId.slice(7) + '_' + sid, { qids: wrong.map(i => st.qids[i - 1]) }); // ④ 틀린 문제 → 숫자 바꾼 유사문항 요청
  syncStats();
}

/* ---------- 문제은행에서 고르기 (①·②·⑥ 공통) ---------- */
const seenBy = sids => { const s = new Set(); S.res.filter(r => sids.includes(r.sid)).forEach(r => { const st = S.sets.find(x => x.id === r.set); if (st) st.qids.forEach(q => s.add(q)); }); S.sets.filter(st => st.sids.some(x => sids.includes(x))).forEach(st => st.qids.forEach(q => s.add(q))); return s; };
const shuf = a => a.map(x => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map(x => x[1]);
const uOf = q => (S.tax && S.tax.units[q.unit]) || null;
const schoolOf = sids => [...new Set(sids.map(id => ((X.stu(id) || {}).school || '').replace(/학교$/, '')).filter(Boolean))];
// 조건(과정·대단원·유형·난이도)에 맞는 문제를 그룹(유형 또는 대단원)별로 고루, 학교 기출 먼저, 이미 푼 문제·숫자만 바꾼 쌍둥이는 빼고
function pickBank(o) {
  const seen = seenBy(o.sids); const schools = o.schoolFirst ? schoolOf(o.sids) : [];
  const pool = (S.idx || []).filter(q => !q.dup_of && q.status === '정상' && (o.solOnly === false || q.solution_source) && (q.subject || '수학') === '수학' && !seen.has(q.id) && !(q.similar_to || []).some(x => seen.has(x)) && (() => { const u = uOf(q); return u && semLabel(u.sem) === o.course && (!o.units.length || o.units.includes(u.big)) && (!o.types.length || o.types.includes(q.type)) && (!o.levels.length || o.levels.includes(q.level || 3)); })());
  const key = q => o.types.length ? q.type : uOf(q).big;
  const groups = {}; pool.forEach(q => (groups[key(q)] = groups[key(q)] || []).push(q));
  const sch = q => schools.some(sc => q.source.includes(sc)) ? 0 : 1;
  const rank = q => sch(q) * 2 + (q.solution_source ? 0 : 1); // 학교 기출 → 해설 있는 문항 먼저
  Object.keys(groups).forEach(k => { groups[k] = shuf(groups[k]).sort((a, b) => rank(a) - rank(b)); });
  const out = [], used = new Set(), twin = new Set(); const ks = shuf(Object.keys(groups));
  for (let round = 0; out.length < o.n && ks.some(k => groups[k].length); round++) {
    for (const k of ks) { if (out.length >= o.n) break; while (groups[k].length) { const q = groups[k].shift(); if (used.has(q.id) || twin.has(q.id)) continue; used.add(q.id); (q.similar_to || []).forEach(x => twin.add(x)); out.push({ id: q.id, why: (sch(q) === 0 ? '학교 기출 · ' : '') + (uOf(q).name) + ' · ' + (q.type || '') }); break; } }
  }
  // 단원 순서대로 정렬(쉬운 것 먼저)
  const ord = q => Object.keys(S.tax.units).indexOf(q.unit) * 10 + (q.level || 3);
  out.sort((a, b) => ord(S.idx.find(x => x.id === a.id)) - ord(S.idx.find(x => x.id === b.id)));
  return { out, pool: pool.length };
}
// ② 오답 다시 풀기 세트: 틀린 문제 + 문제마다 같은 유형·비슷한 난이도의 안 푼 문제 하나
function retryPick(st, r) {
  const seen = seenBy([r.sid]); const out = [], used = new Set();
  r.wrong.forEach(i => { const qid = st.qids[i - 1]; out.push(qid); used.add(qid); });
  r.wrong.forEach(i => {
    const q = S.idx.find(x => x.id === st.qids[i - 1]); if (!q || !q.unit) return;
    const c = shuf(S.idx.filter(x => !x.dup_of && x.status === '정상' && !seen.has(x.id) && !used.has(x.id) && x.unit === q.unit && (!q.type || x.type === q.type) && Math.abs((x.level || 3) - (q.level || 3)) <= 1))
      .sort((a, b) => (((q.similar_to || []).includes(b.id) ? 2 : 0) + (b.solution_source ? 1 : 0)) - (((q.similar_to || []).includes(a.id) ? 2 : 0) + (a.solution_source ? 1 : 0)));
    if (c[0]) { out.push(c[0].id); used.add(c[0].id); }
  });
  return out;
}

/* ---------- 취약점 ---------- */
function weakStats(sid) {
  const byId = new Map((S.idx || []).map(q => [q.id, q])); const rows = {}; const lv = {}; const seen = new Set(); let tot = 0, bad = 0;
  S.res.filter(r => r.sid === sid).forEach(r => {
    const st = S.sets.find(x => x.id === r.set); if (!st) return;
    st.qids.forEach((qid, i) => {
      const q = byId.get(qid) || {}; const u = S.tax && S.tax.units[q.unit]; const w = r.wrong.includes(i + 1); seen.add(qid);
      const course = u ? semLabel(u.sem) : (st.course || '기타'), big = u ? u.big : ((st.units || []).join('·') || '(분류 대기)'), mid = u ? u.name : '', type = q.type || '(유형 분류 대기)';
      const key = [course, big, mid, type].join('|'); const R = rows[key] || (rows[key] = { course, big, mid, type, unit: q.unit || '', n: 0, w: 0, lv: [], wq: [] });
      R.n++; if (w) { R.w++; R.lv.push(q.level || 3); R.wq.push(qid); bad++; } tot++;
      const L = lv[q.level || 3] || (lv[q.level || 3] = { n: 0, w: 0 }); L.n++; if (w) L.w++;
    });
  });
  const list = Object.values(rows).sort((a, b) => (b.w / b.n) - (a.w / a.n) || b.w - a.w);
  return { list, lv, tot, bad, seen };
}
// 취약 유형 위주로 문제은행에서 고르기: 60% 틀린 유형·비슷한 난이도, 25% 같은 단원 다른 유형(기본기), 15% 예전에 틀린 문제 그대로
function pickFor(sid, N) {
  const W = weakStats(sid); const weak = W.list.filter(r => r.w > 0);
  const pool = (S.idx || []).filter(q => !q.dup_of && q.status === '정상' && (q.subject || '수학') === '수학' && !W.seen.has(q.id) && q.unit);
  const used = new Set(), out = [];
  const take = (arr, k, why) => { for (const q of arr) { if (out.length >= N || k <= 0) break; if (used.has(q.id)) continue; used.add(q.id); out.push({ id: q.id, why }); k--; } };
  const shuffle = a => a.map(x => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map(x => x[1]);
  const nWeak = Math.round(N * 0.6), nSib = Math.round(N * 0.25), nOld = N - nWeak - nSib;
  if (!weak.length) return { out: [], W };
  const tw = weak.reduce((a, r) => a + r.w / r.n * r.w, 0);
  weak.forEach(r => {
    const k = Math.max(1, Math.round(nWeak * (r.w / r.n * r.w) / tw)); const avg = r.lv.reduce((a, b) => a + b, 0) / r.lv.length;
    const cand = pool.filter(q => { if (r.unit) return q.unit === r.unit && (r.type && !r.type.includes('대기') ? q.type === r.type : true); const u = S.tax.units[q.unit]; return u && semLabel(u.sem) === r.course && r.big.split('·').includes(u.big); });
    take(shuffle(cand).sort((a, b) => Math.abs((a.level || 3) - avg) - Math.abs((b.level || 3) - avg)), k, '틀린 유형: ' + r.type);
  });
  weak.forEach(r => { if (!r.unit) return; const cand = pool.filter(q => q.unit === r.unit && q.type !== r.type && (q.level || 3) <= 3); take(shuffle(cand), Math.ceil(nSib / weak.length), '같은 단원 기본: ' + r.mid); });
  take(shuffle(weak.flatMap(r => r.wq.map(id => ({ id })))), nOld, '예전에 틀린 문제');
  if (out.length < N) weak.forEach(r => take(shuffle(pool.filter(q => r.unit && q.unit.split('.').slice(0, 2).join('.') === r.unit.split('.').slice(0, 2).join('.'))), N - out.length, '같은 대단원'));
  return { out: out.slice(0, N), W };
}

/* ---------- 인쇄 (학생용 시험지 · 정답·해설) ---------- */
// 인쇄 전 문항 글 정리: 서술형은 개요 → 그림 → (1) → (2) 순서, <보기> ㄱ·ㄴ·ㄷ 목록은 상자로
function prep(t) {
  let L = (t || '').split('\n');
  const fig = x => /^\s*(\[그림\d+\]\s*)+$/.test(x);
  const i1 = L.findIndex(x => /^\s*\(\s*1\s*\)/.test(x));
  if (i1 > 0) { const mv = L.filter((x, i) => i > i1 && fig(x)); if (mv.length) { L = L.filter((x, i) => !(i > i1 && fig(x))); L.splice(i1, 0, ...mv); } }
  const iB = L.findIndex(x => /^\s*[<〈]\s*보\s*기\s*[>〉]\s*$/.test(x));
  const inBox = iB >= 0 && L.slice(0, iB).join('\n').split('[박스]').length > L.slice(0, iB).join('\n').split('[/박스]').length;
  if (iB >= 0 && !inBox) {
    let end = L.length; while (end > iB + 1 && (fig(L[end - 1]) || !L[end - 1].trim())) end--;
    const body = L.slice(iB + 1, end);
    if (body.some(x => /^\s*[ㄱ-ㅎ㉠-㉭]\s*[.)]?/.test(x))) {
      const items = []; body.forEach(x => { if (items.length && /^\s*[ㄱ-ㅎ㉠-㉭]\s*[.)]?\s*$/.test(items[items.length - 1])) items[items.length - 1] += ' ' + x.trim(); else items.push(x); });
      L = L.slice(0, iB).concat(['[박스]', '<보기>'], items, ['[/박스]'], L.slice(end));
    }
  }
  return L.join('\n');
}
function mdHtml(t, figs) {
  let h = esc(prep((t || '').replace(/\s*\[\s*(총\s*)?\d+(\.\d+)?\s*점\s*\]/g, '').replace(/\[\s*서술형\s*\.?\s*\d+\s*번?\s*\]\s*/g, '').replace(/^\s*\(x\)\s*/, '')));
  h = h.replace(/\[박스\]\n?([\s\S]*?)\n?\[\/박스\]/g, (m, x) => { const hd = /^\s*(&lt;|〈)\s*(보\s*기|조\s*건)\s*(&gt;|〉)\s*\n?/.exec(x); return '<div class="bx' + (hd ? ' bxt' : '') + '">' + (hd ? '<span class="bxh">&lt;' + hd[2].replace(/\s/g, ' ') + '&gt;</span>' + x.slice(hd[0].length) : x) + '</div>'; });
  // 표: | a | b |, 가로로 합친 칸은 '<' (esc 뒤라 '&lt;')
  h = h.replace(/((?:^\|.*\|\s*$\n?)+)/gm, tb => '<table class="tb">' + tb.trim().split('\n').filter(r => !/^\|\s*-/.test(r)).map(r => { const cs = []; r.replace(/^\||\|$/g, '').split('|').forEach(c => { c = c.trim(); if (c === '&lt;' && cs.length) cs[cs.length - 1].n++; else cs.push({ t: c, n: 1 }); }); return '<tr>' + cs.map(c => '<td' + (c.n > 1 ? ' colspan="' + c.n + '"' : '') + '>' + c.t + '</td>').join('') + '</tr>'; }).join('') + '</table>');
  // 한 줄에 그림이 여러 개면 나란히(작게), 앞에 (가)·(나) 같은 표시가 있으면 그림 왼쪽 위에
  h = h.replace(/^[ \t]*((?:(?:\([가-하]\)|[㉠-㉭]|[ㄱ-ㅎ]\.)?\s*\[그림\d+\]\s*){2,})$/gm, (m, row) => '<div class="frow">' + [...row.matchAll(/(\([가-하]\)|[㉠-㉭]|[ㄱ-ㅎ]\.)?\s*\[그림(\d+)\]/g)].map(x => figs[+x[2] - 1] ? '<figure>' + (x[1] ? '<span class="fl">' + x[1] + '</span>' : '') + '<img src="' + figs[+x[2] - 1] + '"></figure>' : '').join('') + '</div>');
  h = h.replace(/\[그림(\d+)\]/g, (m, k) => figs[+k - 1] ? '<img src="' + figs[+k - 1] + '">' : '');
  return h.replace(/\n/g, '<br>').replace(/(<div class="bx[^"]*">)<br>/g, '$1').replace(/(<br>)+(<div class="bx)/g, '$2').replace(/(<br>)+(<img|<div class="frow)/g, '$2').replace(/(<\/div>)<br>/g, '$1').replace(/<br>(<\/div>)/g, '$1');
}
// 보기 배치: 짧으면 3칸(①②③/④⑤), 중간이면 2칸, 길면 1칸 — 매쓰프로처럼
function choiceCols(ch) {
  // 보기 한 칸 폭(한글 1, 숫자·기호 0.55, 분수는 조금 넓게) — 반 쪽 칸에 한 줄로 들어가는 길이만 나란히
  const W = c => { const t = c.replace(/\[그림\d+\]/g, ''.padEnd(14, '가')).replace(/\$([^$]*)\$/g, (m, x) => x.replace(/\\frac\{+([^}]*)\}+\{+([^}]*)\}+/g, '$1$2').replace(/\\[a-zA-Z]+|[{}^_\\]/g, '')); let w = 0; for (const k of t) w += /[가-힣ㄱ-ㅎ]/.test(k) ? 1 : /\s/.test(k) ? 0.3 : /[,.]/.test(k) ? 0.45 : 0.75; return w; };
  const L = Math.max(...ch.map(W));
  return /\[그림\d+\]/.test(ch.join('')) ? 2 : L <= 6 ? 3 : L <= 8.5 ? 2 : 1;
}
async function qBlock(qid, no) {
  const q = (S.idx || []).find(x => x.id === qid); if (!q) return { q: '<div class="q"><div class="qn">' + no + '</div><div class="qb">(문항을 찾지 못했어요)</div></div>', a: '', ans: '' };
  const d = await srcData(q.source); const t = d.questions.find(x => x.id === qid) || {};
  const figs = await Promise.all((t.figures || []).filter(f => !/-sol\d/.test(f) && (t.image_only || f !== t.orig_img)).map(imgURL));
  const sel = t.choices && t.choices.length;
  let h = '<div class="q' + (sel || t.image_only ? '' : ' ess') + '" data-qid="' + esc(qid) + '" data-no="' + no + '"><div class="qn">' + no + '</div><div class="qb">';
  if (t.image_only) h += '<img class="qi" src="' + figs[0] + '">';
  else {
    h += '<div class="st">' + mdHtml(t.stem, figs) + '</div>';
    if (sel) h += '<div class="ch c' + choiceCols(t.choices) + '">' + t.choices.map((c, i) => '<span>' + CIRC[i] + ' ' + mdHtml(c, figs) + '</span>').join('') + '</div>';
  }
  h += '</div></div>';
  const ans = (t.answer || '').trim();
  const aw = ans.replace(/\$([^$]*)\$/g, (m, x) => x.replace(/\\[a-zA-Z]+|[{}^_\\ ]/g, '')).length > 14 || /\(2\)/.test(ans); // 긴 답·소문항 답은 해설 위에 한 줄로
  let a = '<div class="ar' + (aw ? ' wide' : '') + '" data-qid="' + esc(qid) + '" data-no="' + no + '"><div class="qn">' + no + '</div><div class="ac"><span class="tg">정답</span><div class="av">' + (ans ? mdHtml(ans, []) : '<span class="mu">미확인</span>') + '</div></div><div class="sc"><span class="tg">해설</span><div class="sv">';
  const sf = (t.figures || []).filter(f => /-sol\d/.test(f)); for (const f of sf) a += '<img src="' + await imgURL(f) + '">';
  const sol = (t.solution || '').replace(/\[해설그림:[^\]]+\]/g, '').trim();
  a += sol ? mdHtml(sol, []) : (sf.length ? '' : '<span class="mu">해설 준비 중</span>');
  a += '</div></div></div>';
  return { q: h, a, ans, aw, ess: !sel && !t.image_only };
}
// 출제 뒤에 '확인 필요'(잘린 문제·깨진 보기 등)로 바뀐 문항은, 아직 아무도 채점하지 않은 세트라면 같은 단원·유형·난이도의 다른 문항으로 바꿔 저장
async function swapBroken(st) {
  if (S.res.some(r => r.set === st.id)) return 0;
  const by = id => S.idx.find(x => x.id === id); const seen = seenBy(st.sids); let n = 0; const qids = st.qids.slice();
  qids.forEach((id, i) => {
    const q = by(id); if (q && q.status === '정상' && !q.dup_of && !S.badQ.has(id)) return; // 원장님이 [이상해요]로 신고한 문항도 고쳐지기 전까지는 바꿔 인쇄
    const base = q || {}; const used = new Set(qids);
    const fit = x => q ? x.unit === base.unit : (() => { const u = uOf(x); return u && semLabel(u.sem) === st.course && (!(st.units || []).length || st.units.includes(u.big)); })(); // 지워진 문항이면 세트의 과정·단원 안에서
    const c = S.idx.filter(x => !x.dup_of && x.status === '정상' && !S.badQ.has(x.id) && !used.has(x.id) && !seen.has(x.id) && fit(x) && (x.subject || '수학') === (base.subject || '수학'))
      .map(x => ({ x, s: (x.type === base.type ? 0 : 2) + Math.abs((x.level || 3) - (base.level || 3)) + (x.solution_source ? 0 : 0.5) + Math.random() * 0.3 }))
      .sort((a, b) => a.s - b.s);
    if (c.length) { qids[i] = c[0].x.id; n++; }
  });
  if (n) { st.qids = qids; try { await X.setDoc(X.doc(X.db, 'fin', st.id), { qids }, { merge: true }); } catch (e) { console.warn('세트 저장', e); } }
  return n;
}
// 미리보기 창 안에서 도는 코드(문자열로 넣음): 문항마다 [⚑ 이상해요] → 이유 고르기 → 관리자 창(window.opener.__drBad)이 문제은행에 신고 저장
function rpInit() {
  var M = window.RPMETA || {}, RS = ['그림이 빠지거나 깨짐', '수식이 이상함', '문제가 잘리거나 다른 문제와 섞임', '보기가 이상함', '표가 깨짐', '정답이 틀림', '해설이 틀리거나 이상함', '배치·인쇄 모양', '기타'];
  var st = document.createElement('style');
  st.textContent = '.rp{position:absolute;top:-2px;right:0;z-index:3;border:1px solid #e0a3a3;background:#fff5f5;color:#c62828;border-radius:6px;font:600 11px sans-serif;padding:2px 7px;cursor:pointer;opacity:.55}.rp:hover{opacity:1}.q,.ar{position:relative}.rpd{outline:2px solid #e53935;outline-offset:3px}.rpd>.rp{opacity:1;background:#e53935;color:#fff;border-color:#e53935}' +
    '#rpbox{position:fixed;inset:0;background:rgba(0,0,0,.35);z-index:20;display:flex;align-items:center;justify-content:center;font:14px "Pretendard",sans-serif}#rpbox .w{background:#fff;border-radius:12px;padding:18px;width:380px;box-shadow:0 8px 30px rgba(0,0,0,.3)}#rpbox h3{margin:0 0 10px;font-size:16px}#rpbox label{display:block;padding:6px 8px;border-radius:8px;cursor:pointer}#rpbox label:hover{background:#f3f5f9}#rpbox textarea{width:100%;height:60px;margin-top:8px;border:1px solid #ccc;border-radius:8px;padding:6px;font:inherit}#rpbox .b{display:flex;gap:8px;justify-content:flex-end;margin-top:10px}#rpbox button{border:0;border-radius:8px;padding:8px 14px;font:inherit;font-weight:700;cursor:pointer}#rpbox .ok{background:#e53935;color:#fff}#rpbox .no{background:#eee}#rpbox .msg{color:#c62828;font-size:12px;margin-top:6px}' +
    '@media print{.rp,#rpbox{display:none!important}.rpd{outline:0!important}}';
  document.head.appendChild(st);
  [].slice.call(document.querySelectorAll('#pages [data-qid]')).forEach(function (el) {
    var b = document.createElement('button'); b.className = 'rp'; b.textContent = '⚑ 이상해요'; b.title = '이 문항에 문제가 있으면 눌러 주세요(Claude가 원인을 찾아 고쳐요)';
    if ((M.bad || []).indexOf(el.getAttribute('data-qid')) >= 0) { el.classList.add('rpd'); b.textContent = '⚑ 신고됨'; }
    b.onclick = function () { open(el, b); }; el.appendChild(b);
  });
  function open(el, b) {
    var no = el.getAttribute('data-no'), isA = el.classList.contains('ar');
    var d = document.createElement('div'); d.id = 'rpbox';
    d.innerHTML = '<div class="w"><h3>' + no + '번 ' + (isA ? '정답·해설' : '문제') + '에 어떤 문제가 있나요?</h3>' + RS.map(function (r, i) { return '<label><input type="radio" name="rr" value="' + r + '"' + (i === (isA ? 5 : 0) ? ' checked' : '') + '> ' + r + '</label>'; }).join('') +
      '<textarea placeholder="(선택) 짧게 적어 주세요. 예: 그림에 점 P가 없어요 / 정답은 ③이에요"></textarea><div class="msg"></div><div class="b"><button class="no">취소</button><button class="ok">신고하기</button></div></div>';
    document.body.appendChild(d);
    var ms = d.querySelector('.msg');
    d.querySelector('.no').onclick = function () { d.remove(); };
    d.onclick = function (e) { if (e.target === d) d.remove(); };
    d.querySelector('.ok').onclick = function () {
      var op = window.opener; if (!op || op.closed || !op.__drBad) { ms.textContent = '관리자 화면이 닫혀 있어서 보낼 수 없어요. 관리자 [문제 출제]에서 미리보기를 다시 열어 주세요.'; return; }
      var bt = this; bt.disabled = true; bt.textContent = '보내는 중…';
      op.__drBad({ qid: el.getAttribute('data-qid'), no: +no, where: isA ? '정답' : '문제', reason: d.querySelector('input[name=rr]:checked').value, note: d.querySelector('textarea').value, set: M.set, title: M.title })
        .then(function () { d.remove(); el.classList.add('rpd'); b.textContent = '⚑ 신고됨'; })
        .catch(function (e) { bt.disabled = false; bt.textContent = '신고하기'; ms.textContent = '보내지 못했어요: ' + (e && e.message || e); });
    };
  }
}
const WD = '일월화수목금토';
async function printSet(setId, withAns, sid) {
  const st = S.sets.find(x => x.id === setId); const w = window.open('', '_blank'); if (!w) return X.toast('팝업이 막혀 있어요. 주소창 오른쪽에서 팝업을 허용해 주세요');
  w.document.write('<p style="font:16px sans-serif;padding:20px">시험지를 만드는 중…</p>');
  // 만드는 중에 문제은행 읽기가 실패하면 새 창이 '만드는 중…'에 멈추지 않게 그 창 안에 알려요
  try { await printBody(w, st, setId, withAns, sid); }
  catch (e) {
    console.error(e);
    try { w.document.open(); w.document.write('<!doctype html><meta charset="utf-8"><title>시험지를 불러오지 못했어요</title><div style="font:16px sans-serif;padding:28px;line-height:1.7"><b style="font-size:19px">시험지를 불러오지 못했어요.</b><br>창을 닫고 다시 눌러 주세요.<br><span style="color:#777;font-size:13px">' + esc(errText(e)) + '</span><br><button onclick="window.close()" style="margin-top:14px;font:inherit;padding:9px 18px;border:0;border-radius:8px;background:#1f2a44;color:#fff;cursor:pointer">창 닫기</button></div>'); w.document.close(); } catch (x) { }
    X.toast('시험지를 불러오지 못했어요. 다시 눌러 주세요');
  }
}
async function printBody(w, st, setId, withAns, sid) {
  S.cache = {}; Object.keys(imgCache).forEach(k => delete imgCache[k]); await loadBank(true); await loadBad(); // 인쇄할 때마다 최신 문제은행(그사이 채워진 해설·고친 문항 반영)·신고 목록
  const swapped = await swapBroken(st);
  if (!S.res.some(r => r.set === st.id)) { const o2 = essayLast(st.qids); if (o2.join() !== st.qids.join()) { st.qids = o2; try { await X.setDoc(X.doc(X.db, 'fin', st.id), { qids: o2 }, { merge: true }); } catch (e) { console.warn('세트 순서 저장', e); } } }
  const B = []; for (let i = 0; i < st.qids.length; i++) B.push(await qBlock(st.qids[i], i + 1));
  if (swapped) X.toast('문제가 있는 문항 ' + swapped + '개를 같은 유형의 다른 문항으로 바꿔 인쇄했어요');
  const stu = sid ? X.stu(sid) || {} : {}; const nm = stu.name || '';
  const dt = st.date ? new Date(st.date + 'T00:00') : new Date();
  const dstr = String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0') + '(' + WD[dt.getDay()] + ')';
  const no = 'No. ' + setId.replace(/^dr_set_/, '').toUpperCase();
  const lvl = /^고/.test(st.course || '') ? '고등부' : /^초/.test(st.course || '') ? '초등부' : '중등부';
  const sub = (st.units || []).join(' · ') || st.course || '';
  const css = '@page{size:A4;margin:0}' +
    '*{box-sizing:border-box}body{font-family:"Pretendard","Noto Sans KR","Malgun Gothic",sans-serif;font-size:10.6pt;color:#222;margin:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
    '.top{display:flex;justify-content:space-between;font-size:8.5pt;color:#444;margin-bottom:8px}' +
    '.hd{display:grid;grid-template-columns:130px 1fr 215px;align-items:center;gap:12px;padding-bottom:14px;border-bottom:1.2pt solid #333;margin-bottom:16px}' +
    '.logo b{display:block;font-size:17pt;font-weight:800;letter-spacing:-.5px;color:#1f2a44}.logo small{font-size:8pt;color:#666}' +
    '.tt{text-align:center}.tt h1{font-size:'+(st.title.length>16?'14.5pt':st.title.length>11?'16.5pt':'19pt')+';white-space:nowrap;margin:0 0 6px;font-weight:800;letter-spacing:-.5px}.tt div{font-size:9.5pt;color:#444}' +
    '.box{border:1px solid #ddd;border-radius:8px;overflow:hidden;font-size:9pt}.box div{display:grid;grid-template-columns:78px 1fr;border-top:1px solid #e5e5e5}.box div:first-child{border-top:0}.box b{background:#f4f5f7;padding:6px 8px;text-align:center;font-weight:600}.box span{padding:6px 10px}' +
    '.cols{column-count:2;column-gap:34px;column-rule:.6pt solid #ccc;column-fill:auto}' +
    '.q{break-inside:avoid;display:flex;gap:10px;margin-bottom:84px}.q.ess{margin-bottom:170px}.qn{font-weight:700;color:#1e88e5;font-size:15pt;min-width:24px;line-height:1.15}' +
    '.qb{flex:1;min-width:0;line-height:1.85;word-break:keep-all}.qi{max-width:100%;display:block}.frow{display:flex;gap:10px;justify-content:center;align-items:flex-start;margin:8px 0}.frow figure{margin:0;flex:1;max-width:48%;position:relative;padding-top:16px}.frow figure img{max-width:100%!important;max-height:32mm!important;display:block;margin:0 auto!important}.fl{position:absolute;top:0;left:0;font-size:10pt}.st img{max-width:72%;max-height:46mm;width:auto;height:auto;object-fit:contain;display:block;margin:8px auto}' +
    '.ch{display:grid;gap:1px 8px;margin-top:4px;text-align:left}.ch span{word-break:keep-all}.ch.c3{grid-template-columns:repeat(3,1fr)}.ch.c2{grid-template-columns:repeat(2,1fr)}.ch.c1{grid-template-columns:1fr}.ch img{max-width:90%;max-height:24mm;vertical-align:top}' +
    '.bx{border:1px solid #999;border-radius:4px;padding:6px 12px;margin:8px 0}.bx.bxt{position:relative;padding:14px 12px 8px;margin-top:14px}.bxh{position:absolute;top:-10px;left:50%;transform:translateX(-50%);background:#fff;padding:0 8px;font-size:9.5pt;letter-spacing:2px}.tb{border-collapse:collapse;margin:8px auto}.tb td{border:1px solid #888;padding:3px 8px;text-align:center;min-width:34px;height:26px}' +
    '.ansp{break-before:page}.ah{font-size:15pt;font-weight:800;margin:0 0 10px}.quick{display:grid;grid-template-columns:repeat(5,1fr);border:1px solid #ccc;border-radius:6px;overflow:hidden;margin-bottom:18px;font-size:9.5pt}.quick span{padding:5px 8px;border-right:1px solid #eee;border-bottom:1px solid #eee}.quick b{color:#1e88e5;margin-right:6px}.qg{break-inside:avoid}.q.sech{display:block;margin:0 0 12px;font-weight:800;color:#1565c0;border-bottom:1.5px solid #1e88e5;padding-bottom:3px;font-size:11pt}.esa{border:1.5px solid #1e88e5;border-radius:8px;margin:0 0 18px;overflow:hidden}.esh{background:#eaf3fd;color:#1565c0;font-weight:800;padding:6px 12px;font-size:10.5pt}.esr{display:grid;grid-template-columns:34px 1fr;gap:8px;padding:10px 12px;border-top:1px solid #d6e6f8;line-height:1.8;min-height:48px}.esr b{color:#1e88e5;font-size:12pt}' +
    '.ar.wide{grid-template-columns:34px 1fr}.ar.wide .sc{grid-column:2}.ar>div{min-width:0}.av{overflow-wrap:anywhere}.ar{display:grid;grid-template-columns:34px 150px 1fr;gap:10px;padding:12px 0;border-bottom:1px dashed #bbb;break-inside:avoid}.ar .qn{font-size:14pt}.tg{display:inline-block;border:1px solid #888;border-radius:4px;font-size:8pt;padding:0 6px;margin-bottom:5px;color:#333}.av{padding-left:8px;line-height:1.7;font-size:11.5pt}.sv{line-height:1.85}.sv img{max-width:80%;max-height:60mm;display:block;margin:4px 0}.mu{color:#999;font-size:9pt}';
  const head = '<div class="top"><span>' + no + '&nbsp;&nbsp;' + dstr + '</span><span></span></div>' +
    '<div class="hd"><div class="logo"><b>더밀착수학</b><small>The.Milchak.Math</small></div><div class="tt"><h1>' + esc(st.title) + (withAns ? ' <span style="color:#1e88e5">정답·해설</span>' : '') + '</h1><div>' + esc(sub) + '</div></div>' +
    '<div class="box"><div><b>반명</b><span>' + lvl + '</span></div><div><b>학년 · 이름</b><span>' + esc([stu.grade, nm].filter(Boolean).join(' · ')) + '</span></div><div><b>점수</b><span></span></div></div></div>';
  const E = B.map((b, i) => [b, i + 1]).filter(x => x[0].ess);
  const ansHtml = withAns ? '<div><div class="ah">빠른 정답</div><div class="quick">' + B.map((b, i) => b.ess ? '' : '<span><b>' + (i + 1) + '</b>' + (b.ans ? (b.aw ? '<small style="color:#888">아래 해설 참고</small>' : mdHtml(b.ans, [])) : '-') + '</span>').join('') + '</div>' +
    (E.length ? '<div class="esa"><div class="esh">서술형 정답</div>' + E.map(([b, n]) => '<div class="esr"><b>' + n + '</b><div>' + (b.ans ? mdHtml(b.ans.replace(/\s*\((\d)\)\s*/g, (m, k, o) => (o ? '\n' : '') + '(' + k + ') '), []) : '<span style="color:#999">정답 미확인</span>') + '</div></div>').join('') + '</div>' : '') +
    B.map(b => b.a).join('') + '</div>' : '';
  const html = '<!doctype html><html><head><meta charset="utf-8"><title>' + esc(st.title) + (nm ? ' - ' + esc(nm) : '') + '</title><link rel="stylesheet" href="' + KATEX + 'katex.min.css"><link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard/dist/web/static/pretendard.css"><style>' + css + '.page{width:210mm;height:297mm;padding:14mm 13mm 14mm;position:relative;overflow:hidden;background:#fff;display:flex;flex-direction:column}.rh{display:flex;justify-content:space-between;font-size:8.5pt;color:#555;border-bottom:.6pt solid #bbb;padding-bottom:4pt;margin-bottom:7mm;flex:none}.pg{flex:1;display:flex;min-height:0}.pg .col{flex:1;min-width:0;overflow:hidden}.pg.two{gap:0}.pg.two .col:first-child{padding-right:17px}.pg.two .col+.col{border-left:.6pt solid #ccc;padding-left:17px}.pf{position:absolute;bottom:6mm;left:0;right:0;text-align:center;font-size:10pt;color:#333}#src{position:absolute;left:-10000px;top:0;visibility:hidden}#src .qs{width:calc((184mm - 34px) / 2)}#src .as{width:184mm}@media screen{html{background:#e6e8ee}body{padding:64px 0 30px}.page{margin:0 auto 18px;box-shadow:0 2px 14px rgba(0,0,0,.18)}.tbar{position:fixed;top:0;left:0;right:0;height:52px;background:#1f2a44;color:#fff;display:flex;align-items:center;gap:12px;padding:0 18px;z-index:9;font-size:14px}.tbar b{flex:1;font-weight:600}.tbar button{border:0;border-radius:8px;padding:9px 16px;font:inherit;font-weight:700;cursor:pointer}.tbar .pr{background:#1e88e5;color:#fff}.tbar .cl{background:#3a4566;color:#fff}}@media print{.tbar{display:none}.page{break-after:page}.page:last-child{break-after:auto}}' + '</style></head><body>' + '<div class="tbar"><b>' + esc(st.title) + (withAns ? ' · 정답·해설' : '') + (nm ? ' · ' + esc(nm) : '') + ' — 미리보기</b><button class="pr" onclick="print()">🖨 인쇄 · PDF 저장</button><button class="cl" onclick="window.close();setTimeout(function(){if(!window.closed){if(window.opener){window.opener.focus()}document.querySelector(\x27.tbar b\x27).textContent=\x27이 탭은 브라우저 위쪽 탭의 × 로 닫아 주세요\x27}},300)">닫기</button></div>' +
    '<div id="src"><div class="hd0">' + head + '</div><div class="qs">' + (withAns ? '' : B.map((b, i) => (b.ess && (i === 0 || !B[i - 1].ess) ? '<div class="q sech">서술형</div>' : '') + b.q).join('')) + '</div><div class="as">' + ansHtml + '</div></div><div id="pages"></div>' +
    '<script>var RH=' + JSON.stringify({rl: st.title + (withAns ? ' 정답·해설' : '') + '  |  ' + no, rr: '더밀착수학  |  ' + nm}).replace(/</g, '\\u003c') + ';' +
    'function pag(){var P=document.getElementById("pages"),src=document.getElementById("src"),pages=[];' +
    '[].slice.call(src.querySelectorAll(".st img")).forEach(function(i){if(i.naturalHeight&&i.naturalWidth/i.naturalHeight>1.8)i.style.maxWidth="100%"});' +
    '[].slice.call(src.querySelectorAll("table.tb")).forEach(function(t){var W=t.parentNode.clientWidth;if(W&&t.offsetWidth>W){[].slice.call(t.querySelectorAll("td")).forEach(function(c){c.style.padding="2px 4px";c.style.minWidth="0"});if(t.offsetWidth>W)t.style.zoom=W/t.offsetWidth}});' +
    '[].slice.call(src.querySelectorAll(".frow")).forEach(function(r){var w=[].slice.call(r.querySelectorAll("img")).some(function(i){return i.naturalHeight&&i.naturalWidth/i.naturalHeight>1.6});if(w){r.style.flexDirection="column";r.style.alignItems="center";[].slice.call(r.children).forEach(function(f){f.style.maxWidth="100%";var im=f.querySelector("img");if(im)im.style.setProperty("max-height","46mm","important")})}});' +
    'function mk(two){var p=document.createElement("div");p.className="page";if(!pages.length){p.appendChild(src.querySelector(".hd0"))}else{var r=document.createElement("div");r.className="rh";r.innerHTML="<span></span><span></span>";r.children[0].textContent=RH.rl;r.children[1].textContent=RH.rr;p.appendChild(r)}' +
    'var g=document.createElement("div");g.className="pg"+(two?" two":"");for(var i=0;i<(two?2:1);i++){var c=document.createElement("div");c.className="col";g.appendChild(c)}p.appendChild(g);P.appendChild(p);pages.push(p);return g}' +
    'function fill(items,two){if(!items.length)return;var g=mk(two),ci=0;items.forEach(function(it){var col=g.children[ci];col.appendChild(it);var H=g.clientHeight;' +
    'if(it.offsetTop-col.offsetTop+it.offsetHeight>H&&col.children.length>1){col.removeChild(it);ci++;if(ci>=g.children.length){g=mk(two);ci=0}g.children[ci].appendChild(it)}if(it.offsetHeight>H){it.style.zoom=Math.max(.5,(H-6)/it.offsetHeight)}})}' +
    '[].slice.call(src.querySelectorAll(".qs > .q.sech")).forEach(function(h){var n=h.nextElementSibling;if(n){var w=document.createElement("div");w.className="qg";h.parentNode.insertBefore(w,h);w.appendChild(h);w.appendChild(n)}});' +
    'fill([].slice.call(src.querySelectorAll(".qs > .q, .qs > .qg")),true);var A=src.querySelector(".as > div");if(A){fill([].slice.call(A.children),false)}' +
    'if(!pages.length)mk(true);pages.forEach(function(p,i){var f=document.createElement("div");f.className="pf";f.textContent=(i+1)+" / "+pages.length;p.appendChild(f)});src.remove()}' +
    '</script>' +
    '<script>window.RPMETA=' + JSON.stringify({ set: setId, title: st.title, bad: st.qids.filter(id => S.badQ.has(id)) }).replace(/</g, '\\u003c') + ';window.rpInit=' + rpInit.toString() + '</script>' +
    '<script src="' + KATEX + 'katex.min.js"></script><script src="' + KATEX + 'contrib/auto-render.min.js"></script><script>window.onload=function(){try{renderMathInElement(document.getElementById("src"),{delimiters:[{left:"$",right:"$",display:false}],throwOnError:false})}catch(e){};var go=function(){pag();try{rpInit()}catch(e){console.warn(e)}document.title=document.title};(document.fonts&&document.fonts.ready?document.fonts.ready:Promise.resolve()).then(function(){setTimeout(go,60)})}</script></body></html>';
  w.document.open(); w.document.write(html); w.document.close();
}

/* ---------- 화면 ---------- */
const chip = (on, a, v, t, extra) => '<button class="tsb' + (on ? ' on' : '') + '" data-dr="' + a + '" data-v="' + esc(v) + '"' + (extra || '') + '>' + t + '</button>';
function formHtml() {
  const f = S.f || (S.f = { title: '', date: today(), subj: '수학', course: '', units: [], sids: [], q: null, a: null, s: null });
  const courses = Object.keys(X.BY_SUBJ.수학 || {});
  if (!f.course) f.course = courses[2] || courses[0];
  const units = X.CUR[f.course] || [];
  const studs = X.active();
  return '<section class="card"><h2>시험지로 출제 <span class="sub">매쓰프로 같은 PDF는 바로 문항별로 잘라 저장하고, HWP 시험지(모의고사 등)는 업로드함으로 보내 매시간 처리 후 출제돼요</span></h2><div class="tform">' +
    '<div class="tstep"><div class="tsn ok">1</div><div class="tsl">PDF</div><div class="tsc">' +
    ['q', 'a', 's'].filter(k => k === 'q' || !isHwp(f.q)).map(k => '<label class="tsb' + (f[k] ? ' on' : '') + '" style="cursor:pointer">' + { q: '시험지(PDF·HWP)', a: '정답 PDF', s: '해설 PDF' }[k] + (f[k] ? ' ✓ <small>' + esc(f[k].name.slice(0, 22)) + '</small>' : k === 'q' ? ' <small>(필수)</small>' : ' <small>(있으면)</small>') + '<input type="file" accept="' + (k === 'q' ? '.pdf,.hwp,.hwpx' : '.pdf') + '" hidden data-drf="' + k + '"></label>').join('') +
    '<div class="sub">' + (isHwp(f.q) ? '업로드함으로 보내면 매시간 처리 후 [출제·채점]에 문항이 채워져요(보통 1시간 안)' : '한 PDF에 문제·정답·해설이 다 들어 있으면 그 파일만 골라도 돼요') + '</div></div></div>' +
    '<div class="tstep"><div class="tsn ok">2</div><div class="tsl">제목·날짜</div><div class="tsc"><input id="drT" value="' + esc(f.title) + '" placeholder="' + esc(f.q ? f.q.name.replace(/\.[^.]+$/, '') : '비우면 파일 이름') + '" style="flex-basis:260px;flex-grow:1"><input id="drD" type="date" value="' + esc(f.date) + '" style="flex-basis:150px"></div></div>' +
    '<div class="tstep"><div class="tsn ok">3</div><div class="tsl">과정</div><div class="tsc">' + courses.map(c => chip(f.course === c, 'course', c, esc(c))).join('') + '</div></div>' +
    '<div class="tstep"><div class="tsn' + (f.units.length ? ' ok' : '') + '">4</div><div class="tsl">단원<small>' + (f.units.length ? '' : '골라 주세요') + '</small></div><div class="tsc">' + units.map(u => chip(f.units.includes(u), 'unit', u, esc(u))).join('') + '</div></div>' +
    '<div class="tstep"><div class="tsn' + (f.sids.length ? ' ok' : '') + '">5</div><div class="tsl">학생</div><div class="tsc">' + studs.map(s => chip(f.sids.includes(s.id), 'sid', s.id, esc(s.name) + ' <small>' + esc(s.grade || '') + '</small>')).join('') + '</div></div>' +
    '<div class="tsave"><span class="sub">' + (S.busy ? '⏳ ' + esc(S.busy) : '문항 그림·정답을 먼저 보여 드리고, 확인 후 저장해요') + '</span>' + (isHwp(f.q) ? '<button class="btn" data-dr="hwpSet"' + (!f.units.length || S.busy ? ' disabled' : '') + '>업로드함으로 보내고 출제</button>' : '<button class="btn" data-dr="extract"' + (!f.q || !f.units.length || S.busy ? ' disabled' : '') + '>문항 뽑기</button>') + '</div></div>' +
    (S.err ? '<p class="err">' + esc(S.err) + '</p>' : '') + '</section>' + (S.ex ? previewHtml() : '');
}
function previewHtml() {
  const ex = S.ex, n = ex.qs.length, got = ex.qs.filter(q => (S.exAns[q.n] || '').trim()).length;
  return '<section class="card"><h2>뽑은 문항 ' + n + '개 <span class="sub">정답 ' + got + '/' + n + ' · 해설 ' + Object.keys(ex.sols).length + '개 · 정답 칸은 고칠 수 있어요</span></h2>' +
    '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:12px">' + ex.qs.map(q => '<div style="border:1px solid var(--line);border-radius:12px;padding:8px"><div style="display:flex;align-items:center;gap:6px;margin-bottom:6px"><b>' + q.n + '번</b><span class="sub">정답</span><input data-dra="' + q.n + '" value="' + esc(S.exAns[q.n] || '') + '" placeholder="예: ③" style="width:90px;min-height:30px;padding:2px 8px">' + (ex.sols[q.n] ? '<span class="chip ok">해설</span>' : '') + '</div>' + (q.cv ? '<img src="' + q.cv.toDataURL('image/png') + '" style="width:100%;border:1px solid #eee">' : '<span class="err">그림 없음</span>') + '</div>').join('') + '</div>' +
    '<div class="tsave"><span class="sub">잘못 잘린 문항이 많으면 [문제은행] 메뉴로 올려 주세요(Claude가 처리)</span><button class="btn ghost" data-dr="exCancel">취소</button><button class="btn" data-dr="saveMP"' + (S.busy ? ' disabled' : '') + '>문제은행에 저장하고 출제</button></div></section>';
}
function listHtml() {
  if (!S.sets) return S.loadErr ? '' : '<section class="card"><p class="sub">불러오는 중…</p></section>';
  if (!S.sets.length) return '<section class="card"><p class="sub">아직 출제한 문제가 없어요. [시험지로 출제] 또는 [취약점·맞춤 문제]에서 만들어 주세요.</p></section>';
  return S.sets.map(st => {
    const rs = S.res.filter(r => r.set === st.id); const on = S.open === st.id;
    if (st.pending) return '<section class="card"><div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><b style="font-size:15.5px">' + esc(st.title) + '</b><span class="chip warn">처리 대기</span><span class="sub">' + esc(st.file || '') + ' · 매시간 문제은행 처리 후 문항이 채워져요 · 학생 ' + st.sids.length + '명</span><span style="margin-left:auto;display:flex;gap:6px"><button class="btn xs ghost" data-dr="refresh">다시 확인</button><button class="btn xs ghost" data-dr="delSet" data-v="' + st.id + '">✕</button></span></div></section>';
    return '<section class="card"><div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><b style="font-size:15.5px">' + esc(st.title) + '</b><span class="chip ' + (st.src === '취약공략' ? 'warn' : 'pri') + '">' + esc(st.src) + '</span><span class="sub">' + esc(st.date || '') + ' · ' + st.qids.length + '문항 · ' + esc([st.course, (st.units || []).join(', ')].filter(Boolean).join(' ')) + ' · 채점 ' + rs.length + '/' + st.sids.length + '명' + (() => { if (!S.idx) return ''; const qs = st.qids.map(id => S.idx.find(x => x.id === id)).filter(Boolean); const ok = qs.filter(q => q.solution_source).length; const bad = qs.filter(q => (q.flags || []).some(f => f.startsWith('정답 불일치'))).length; return ' · 해설 ' + ok + '/' + st.qids.length + (ok < st.qids.length ? '(매시간 준비 중)' : ' ✓') + (bad ? ' · <b style="color:#c62828">정답 확인 필요 ' + bad + '</b>' : ''); })() + '</span>' +
      '<span style="margin-left:auto;display:flex;gap:6px;flex-wrap:wrap"><button class="btn xs" data-dr="print" data-v="' + st.id + '">학생용 시험지</button><button class="btn xs ghost" data-dr="printAns" data-v="' + st.id + '">정답·해설</button><button class="btn xs ' + (on ? '' : 'ghost') + '" data-dr="open" data-v="' + st.id + '">채점</button><button class="btn xs ghost" data-dr="delSet" data-v="' + st.id + '" title="출제 기록만 지워요(문제은행 문항·평가 결과는 남아요)">✕</button></span></div>' +
      (on ? gradeHtml(st, rs) : '') + '</section>';
  }).join('');
}
function gradeHtml(st, rs) {
  const n = st.qids.length;
  return '<div style="margin-top:10px">' + st.sids.map(sid => {
    const s = X.stu(sid) || { name: '(퇴원)' }; const r = rs.find(x => x.sid === sid); const act = S.grade && S.grade.set === st.id && S.grade.sid === sid;
    if (!act) return '<div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-top:1px dashed var(--line)"><b style="min-width:70px">' + esc(s.name) + '</b>' + (r ? '<span class="chip ' + (r.wrong.length ? 'bad' : 'ok') + '">' + (n - r.wrong.length) + '/' + n + '</span><span class="sub">' + (r.wrong.length ? '틀림 ' + r.wrong.join(', ') : '모두 맞음') + ' · ' + esc(r.date) + '</span>' : '<span class="sub">아직 채점 안 함</span>') + (r && r.wrong.length ? '<button class="btn xs" style="margin-left:auto;background:#7a3fd1" data-dr="retry" data-v="' + sid + '" data-s="' + st.id + '" title="틀린 문제 + 같은 유형 새 문제로 다시 풀기 시험지"' + (S.busy ? ' disabled' : '') + '>오답 다시 풀기 세트</button>' : '') + '<button class="btn xs ' + (r ? 'ghost' : '') + '" style="' + (r && r.wrong.length ? '' : 'margin-left:auto') + '" data-dr="gOpen" data-v="' + sid + '" data-s="' + st.id + '">' + (r ? '고치기' : '채점') + '</button><button class="btn xs ghost" data-dr="printFor" data-v="' + sid + '" data-s="' + st.id + '">이름 넣어 인쇄</button></div>';
    const g = S.grade;
    return '<div style="padding:10px;border:1.5px solid var(--pri);border-radius:12px;margin:8px 0"><div style="display:flex;align-items:center;gap:10px;margin-bottom:8px"><b>' + esc(s.name) + '</b><span class="sub">틀린 번호를 누르세요 (빨강 = 틀림)</span><input id="drGD" type="date" value="' + esc(g.date) + '" style="margin-left:auto;width:150px"></div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:6px">' + Array.from({ length: n }, (_, i) => '<button data-dr="gT" data-v="' + (i + 1) + '" style="width:44px;height:40px;border-radius:9px;font-weight:800;font-size:15px;cursor:pointer;border:1.5px solid ' + (g.w.has(i + 1) ? '#c62828;background:#fde6e0;color:#c62828' : 'var(--line);background:#fff;color:inherit') + '">' + (i + 1) + '</button>').join('') + '</div>' +
      '<div class="tsave"><span class="sub">' + (n - g.w.size) + '/' + n + ' 맞음 · 저장하면 수업 기록의 [평가·문제 결과]에 들어가고 학부모님께 알림이 가요</span><button class="btn ghost" data-dr="gCancel">취소</button><button class="btn" data-dr="gSave"' + (S.busy ? ' disabled' : '') + '>저장</button></div></div>';
  }).join('') + '</div>';
}
function bankHtml() {
  if (!S.idx || !S.sets || !S.tax) return S.loadErr ? '' : '<section class="card"><p class="sub">불러오는 중…</p></section>';
  const b = S.b || (S.b = { sids: [], course: '', units: [], types: [], levels: [2, 3, 4], n: 20, schoolFirst: true, title: '' });
  const courses = Object.keys(X.BY_SUBJ.수학 || {}).filter(c => Object.values(S.tax.units).some(u => semLabel(u.sem) === c));
  if (!b.course) { const s0 = X.stu(b.sids[0]); b.course = (s0 && X.curOf(s0)) || courses[2] || courses[0]; if (!courses.includes(b.course)) b.course = courses[0]; }
  const bigs = [...new Set(Object.values(S.tax.units).filter(u => semLabel(u.sem) === b.course).map(u => u.big))];
  const types = [...new Set(Object.values(S.tax.units).filter(u => semLabel(u.sem) === b.course && (!b.units.length || b.units.includes(u.big))).flatMap(u => u.types))];
  const cnt = k => S.idx.filter(q => { const u = uOf(q); return u && !q.dup_of && q.status === '정상' && semLabel(u.sem) === b.course && k(q, u); }).length;
  // ⑥ 다가오는 학교 시험 (35일 안)
  const ex = (X.D().exams || []).filter(e => X.evKind(e) === 'exam' && e.start >= today() && (new Date(e.start) - new Date(today())) / 864e5 <= 35).sort((a, b) => a.start.localeCompare(b.start));
  const exBtns = ex.map(e => { const st = X.active().filter(s => (s.school || '').replace(/학교$/, '') && (e.school || '').includes((s.school || '').replace(/학교$/, ''))); if (!st.length) return ''; const dd = Math.round((new Date(e.start) - new Date(today())) / 864e5); return '<button class="tsb" data-dr="exPick" data-v="' + esc(e.id) + '">' + esc(e.school) + ' ' + esc(e.title || '시험') + ' <small>D-' + dd + ' · ' + st.map(s => esc(s.name)).join(', ') + '</small></button>'; }).filter(Boolean);
  const P = S.bp;
  return (exBtns.length ? '<section class="card"><h2>📅 다가오는 학교 시험 <span class="sub">누르면 그 학교 학생·현재 과정·학교 기출 우선으로 채워져요 (단원만 시험 범위로 고르세요)</span></h2><div class="tsc">' + exBtns.join('') + '</div></section>' : '') +
    '<section class="card"><h2>문제은행에서 출제 <span class="sub">단원·유형·난이도를 고르면 학생이 안 푼 문제로 고루 골라요</span></h2><div class="tform">' +
    '<div class="tstep"><div class="tsn' + (b.sids.length ? ' ok' : '') + '">1</div><div class="tsl">학생</div><div class="tsc">' + X.active().map(s => chip(b.sids.includes(s.id), 'bSid', s.id, esc(s.name) + ' <small>' + esc(s.grade || '') + '</small>')).join('') + '</div></div>' +
    '<div class="tstep"><div class="tsn ok">2</div><div class="tsl">과정</div><div class="tsc">' + courses.map(c => chip(b.course === c, 'bCourse', c, esc(c))).join('') + '</div></div>' +
    '<div class="tstep"><div class="tsn ok">3</div><div class="tsl">단원<small>' + (b.units.length ? '' : '안 고르면 전체') + '</small></div><div class="tsc">' + bigs.map(u => chip(b.units.includes(u), 'bUnit', u, esc(u) + ' <small>' + cnt((q, x) => x.big === u) + '</small>')).join('') + '</div></div>' +
    '<div class="tstep"><div class="tsn ok">4</div><div class="tsl">유형<small>' + (b.types.length ? '' : '안 고르면 고루') + '</small></div><div class="tsc">' + types.map(t => chip(b.types.includes(t), 'bType', t, esc(t) + ' <small>' + cnt(q => q.type === t) + '</small>')).join('') + '</div></div>' +
    '<div class="tstep"><div class="tsn ok">5</div><div class="tsl">난이도·수</div><div class="tsc">' + [1, 2, 3, 4, 5].map(l => chip(b.levels.includes(l), 'bLv', l, '난이도 ' + l)).join('') + '<span style="width:14px"></span>' + [10, 15, 20, 25, 30].map(k => chip(b.n === k, 'bN', k, k + '문항')).join('') + chip(b.schoolFirst, 'bSchool', '1', '학교 기출 먼저') + chip(b.solOnly !== false, 'bSol', '1', '해설 있는 문항만') + '</div></div>' +
    '<div class="tsave"><span class="sub">이미 낸 문제·채점한 문제와 숫자만 바꾼 쌍둥이 문제는 빼요</span><button class="btn" data-dr="bPick"' + (b.sids.length ? '' : ' disabled') + '>문제 고르기</button></div></div></section>' +
    (P ? '<section class="card"><h2>고른 문제 ' + P.out.length + '개 <span class="sub">조건에 맞는 안 푼 문제 ' + P.pool + '개 중' + (P.out.length < b.n && b.solOnly !== false ? ' · <b style="color:#b26a00">해설 있는 문항이 아직 부족해요 — [해설 있는 문항만]을 끄면 더 고를 수 있어요(해설은 매시간 채워져요)</b>' : '') + '</span></h2>' + (P.out.length ? '<table><thead><tr><th>#</th><th>단원·유형</th><th>난이도</th><th>출처</th></tr></thead><tbody>' + P.out.map((o, i) => { const q = S.idx.find(x => x.id === o.id) || {}; return '<tr><td>' + (i + 1) + '</td><td>' + esc(o.why) + '</td><td>' + (q.level || '') + '</td><td class="sub">' + esc(q.source || '') + '</td></tr>'; }).join('') + '</tbody></table>' +
      '<div class="tsave"><input id="drBT" placeholder="제목 (비우면 자동)" value="' + esc(b.title) + '" style="flex:1;min-width:200px"><button class="btn ghost" data-dr="bPick">다시 고르기</button><button class="btn" data-dr="bSave"' + (S.busy ? ' disabled' : '') + '>출제하고 시험지 인쇄</button></div>' : '<p class="sub">조건에 맞는 안 푼 문제가 없어요. 단원·난이도를 넓혀 보세요.</p>') + '</section>' : '');
}
function weakHtml() {
  if (!S.idx || !S.sets || !S.tax) return S.loadErr ? '' : '<section class="card"><p class="sub">불러오는 중…</p></section>';
  const studs = X.active(); const sid = S.stu;
  let h = '<section class="card"><h2>학생별 취약점 <span class="sub">채점한 문제가 쌓일수록 정확해져요 · 학기·단원·유형·난이도별 오답률</span></h2><div class="tsc">' + studs.map(s => { const k = S.res.filter(r => r.sid === s.id).length; return chip(sid === s.id, 'stu', s.id, esc(s.name) + (k ? ' <i>' + k + '</i>' : '')); }).join('') + '</div></section>';
  if (!sid) return h;
  const W = weakStats(sid);
  if (!W.tot) return h + '<section class="card"><p class="sub">아직 채점한 문제가 없어요. 출제 후 채점하면 여기에 취약점이 쌓여요.</p></section>';
  const pct = (w, n) => n ? Math.round(w / n * 100) : 0; const col = p => p >= 50 ? '#c62828' : p >= 25 ? '#b26a00' : '#1a7f4b';
  h += '<section class="card"><h2>' + esc((X.stu(sid) || {}).name) + ' <span class="sub">푼 문제 ' + W.tot + ' · 틀림 ' + W.bad + ' · 오답률 ' + pct(W.bad, W.tot) + '%</span></h2>' +
    '<div style="display:flex;gap:8px;flex-wrap:wrap;margin:6px 0 12px">' + [1, 2, 3, 4, 5].map(l => { const L = W.lv[l]; return '<div style="background:var(--soft);border-radius:10px;padding:8px 12px;min-width:92px"><div class="sub">난이도 ' + l + '</div><b style="color:' + (L ? col(pct(L.w, L.n)) : '#999') + '">' + (L ? pct(L.w, L.n) + '%' : '-') + '</b> <small class="sub">' + (L ? L.w + '/' + L.n : '') + '</small></div>'; }).join('') + '</div>' +
    '<table><thead><tr><th>학기</th><th>단원</th><th>중단원</th><th>유형</th><th class="r">푼 문제</th><th class="r">틀림</th><th class="r">오답률</th></tr></thead><tbody>' +
    W.list.slice(0, 40).map(r => { const p = pct(r.w, r.n); return '<tr><td>' + esc(r.course) + '</td><td>' + esc(r.big) + '</td><td class="sub">' + esc(r.mid) + '</td><td>' + esc(r.type) + '</td><td class="r">' + r.n + '</td><td class="r">' + r.w + '</td><td class="r"><b style="color:' + col(p) + '">' + p + '%</b></td></tr>'; }).join('') + '</tbody></table></section>';
  const P = S.pick && S.pick.sid === sid ? S.pick : null;
  h += '<section class="card"><h2>취약 공략 맞춤 문제 <span class="sub">틀린 유형 60% · 같은 단원 기본 25% · 예전에 틀린 문제 15% · 이미 푼 문제는 빼요</span></h2><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">' +
    [10, 15, 20, 30].map(k => chip(S.n === k, 'n', k, k + '문항')).join('') + '<button class="btn" data-dr="pick">문제 고르기</button></div>' +
    (P ? (P.out.length ? '<table style="margin-top:10px"><thead><tr><th>#</th><th>단원</th><th>유형</th><th>난이도</th><th>고른 이유</th></tr></thead><tbody>' + P.out.map((o, i) => { const q = S.idx.find(x => x.id === o.id) || {}; const u = S.tax && S.tax.units[q.unit]; return '<tr><td>' + (i + 1) + '</td><td>' + esc(u ? u.name : '') + '</td><td>' + esc(q.type || '') + '</td><td>' + (q.level || '') + '</td><td class="sub">' + esc(o.why) + '</td></tr>'; }).join('') + '</tbody></table>' +
      '<div class="tsave"><span class="sub">' + P.out.length + '문항</span><button class="btn" data-dr="pickSave"' + (S.busy ? ' disabled' : '') + '>출제하고 시험지 인쇄</button></div>' : '<p class="sub">고를 문제가 없어요. 문제은행에 그 유형 문제가 더 쌓이면 나와요.</p>') : '') + '</section>';
  return h;
}
// 처음 불러오기 (출제 기록 + 문제은행 목록·분류표). 실패하면 S.loadErr에 이유를 두고 화면에 [다시 시도]
function boot() {
  S.loading = true; S.loadErr = '';
  Promise.all([loadFS(), loadBank()]).then(() => { if (!S.tax) throw new Error('문제은행 분류표를 불러오지 못했어요. 잠시 후 다시 시도해 주세요'); }).then(() => fillPending()).then(() => pruneSets()).then(() => syncStats())
    .catch(e => { console.warn(e); S.loadErr = errText(e); }).finally(() => { S.loading = false; rr(); });
}
export function pDrill() {
  if (!X.bankTok()) { X.bankLoadKey(); return '<h1>문제 출제·채점</h1><section class="card"><p class="sub">문제은행 접근 키를 불러오는 중이에요. 처음이면 [문제은행] 메뉴에서 접근 키를 먼저 설정해 주세요.</p></section>'; }
  if ((!S.sets || !S.idx || !S.tax) && !S.loading && !S.loadErr) boot(); // 실패하면 저절로 되풀이하지 않고 [다시 시도] 버튼으로
  const tabs = [['list', '출제·채점'], ['bank', '문제은행에서 출제'], ['mp', '시험지로 출제'], ['weak', '취약점·맞춤 문제']];
  return '<h1>문제 출제·채점<span class="sub">시험지(PDF·HWP) 출제 → 학생별 채점 → 평가·문제 결과 · 학생별 취약 유형 맞춤 문제</span></h1>' +
    '<div class="seg" style="margin-bottom:12px">' + tabs.map(([k, l]) => '<button data-dr="tab" data-v="' + k + '" class="' + (S.tab === k ? 'on' : '') + '">' + l + '</button>').join('') + '</div>' +
    (S.loadErr ? '<section class="card"><p class="err" style="margin:0 0 10px">불러오지 못했어요. ' + esc(S.loadErr) + '</p><button class="btn" data-dr="reload">다시 시도</button></section>' : '') +
    (S.err && S.tab !== 'mp' ? '<p class="err">' + esc(S.err) + '</p>' : '') +
    (S.tab === 'mp' ? formHtml() : S.tab === 'weak' ? weakHtml() : S.tab === 'bank' ? bankHtml() : listHtml());
}
export function drillInit(fn, ctx) {
  rr = fn; X = ctx;
  window.__drBad = r => reportBad(r); // 시험지 미리보기 창의 [⚑ 이상해요]가 부름
  document.addEventListener('change', e => {
    const k = e.target.dataset && e.target.dataset.drf; if (k && e.target.files[0]) { S.f[k] = e.target.files[0]; S.ex = null; S.err = ''; rr(); }
  });
  document.addEventListener('input', e => {
    const t = e.target; if (t.dataset && t.dataset.dra) S.exAns[t.dataset.dra] = t.value;
    if (t.id === 'drT' && S.f) S.f.title = t.value; if (t.id === 'drBT' && S.b) S.b.title = t.value; if (t.id === 'drD' && S.f) S.f.date = t.value; if (t.id === 'drGD' && S.grade) { S.grade.date = t.value; S.grade.touched = true; }
  });
  document.addEventListener('click', async e => {
    const b = e.target.closest && e.target.closest('[data-dr]'); if (!b) return; const a = b.dataset.dr, v = b.dataset.v;
    if (S.busy && ['retry', 'bSave', 'pickSave', 'gSave', 'saveMP', 'hwpSet'].includes(a)) return; // 처리 중에는 한 번 더 눌려도 무시(세트가 2개 생기지 않게)
    try {
      if (a === 'tab') { S.tab = v; S.err = ''; }
      else if (a === 'reload') { if (!S.loading) boot(); }
      else if (a === 'course') { S.f.course = v; S.f.units = []; }
      else if (a === 'unit') { const u = S.f.units; S.f.units = u.includes(v) ? u.filter(x => x !== v) : u.concat([v]); }
      else if (a === 'sid') { const u = S.f.sids; S.f.sids = u.includes(v) ? u.filter(x => x !== v) : u.concat([v]); }
      else if (a === 'extract') { S.err = ''; S.ex = null; try { S.ex = await extract(S.f); S.exAns = Object.assign({}, S.ex.ans); } catch (er) { S.err = er.message; if (er.inbox) S.f.q.inbox = true; } S.busy = ''; }
      else if (a === 'exCancel') { S.ex = null; }
      else if (a === 'hwpSet') { S.err = ''; await loadFS(); await saveHwpSet(); S.busy = ''; const t = S.sets[0].title; S.f = null; S.tab = 'list'; X.toast(S.sets[0].instant ? t + ' — 문제은행에 있는 시험지라 바로 출제했어요 (' + S.sets[0].qids.length + '문항)' : t + ' 업로드함에 올렸어요 · 처리되면 출제 목록에 문항이 채워져요'); }
      else if (a === 'refresh') { S.busy = '확인 중'; rr(); await loadFS(true); await fillPending(); await loadBank(true); S.busy = ''; }
      else if (a === 'saveMP') { if (!S.f.sids.length && !confirm('학생을 고르지 않았어요. 출제 학생 없이 문제은행에만 저장할까요?')) return; await loadFS(); await saveMP(); S.busy = ''; S.ex = null; const t = S.f.title; S.f = null; S.tab = 'list'; S.open = S.sets[0].id; X.toast(t + ' 저장했어요 · [학생용 시험지]로 인쇄하세요'); }
      else if (a === 'print') return printSet(v, false);
      else if (a === 'printAns') return printSet(v, true);
      else if (a === 'printFor') return printSet(b.dataset.s, false, v);
      else if (a === 'open') { if (S.grade && S.grade.touched && !confirm('채점하던 번호 표시가 아직 저장되지 않았어요.\n저장하지 않고 닫을까요?')) return; S.open = S.open === v ? '' : v; S.grade = null; }
      else if (a === 'gOpen') { if (S.grade && S.grade.touched && !(S.grade.set === b.dataset.s && S.grade.sid === v) && !confirm('채점하던 번호 표시가 아직 저장되지 않았어요.\n저장하지 않고 다른 학생으로 넘어갈까요?')) return; const r = S.res.find(x => x.set === b.dataset.s && x.sid === v); S.grade = { set: b.dataset.s, sid: v, w: new Set(r ? r.wrong : []), date: r ? r.date : today() }; }
      else if (a === 'gT') { const k = +v; S.grade.w.has(k) ? S.grade.w.delete(k) : S.grade.w.add(k); S.grade.touched = true; }
      else if (a === 'gCancel') { S.grade = null; }
      else if (a === 'gSave') { S.busy = '저장 중'; rr(); const nm = (X.stu(S.grade.sid) || {}).name; await saveGrade(S.grade.set, S.grade.sid); S.grade = null; S.busy = ''; X.toast(nm + ' 채점 저장 · 평가·문제 결과에 들어갔어요'); }
      else if (a === 'delSet') { const st = S.sets.find(x => x.id === v); if (!confirm('"' + st.title + '" 출제 기록을 지울까요? (문제은행 문항과 이미 저장한 평가 결과는 남아요)')) return; await X.deleteDoc(X.doc(X.db, 'fin', v)); for (const r of S.res.filter(r => r.set === v)) await X.deleteDoc(X.doc(X.db, 'fin', r.id)); S.sets = S.sets.filter(x => x.id !== v); S.res = S.res.filter(r => r.set !== v); }
      else if (a === 'stu') { S.stu = v; S.pick = null; }
      else if (a === 'n') { S.n = +v; S.pick = null; }
      else if (a === 'pick') { const p = pickFor(S.stu, S.n); S.pick = { sid: S.stu, out: p.out }; }
      else if (a === 'bSid') { const u = S.b.sids; S.b.sids = u.includes(v) ? u.filter(x => x !== v) : u.concat([v]); S.bp = null; }
      else if (a === 'bCourse') { S.b.course = v; S.b.units = []; S.b.types = []; S.bp = null; }
      else if (a === 'bUnit') { const u = S.b.units; S.b.units = u.includes(v) ? u.filter(x => x !== v) : u.concat([v]); S.b.types = []; S.bp = null; }
      else if (a === 'bType') { const u = S.b.types; S.b.types = u.includes(v) ? u.filter(x => x !== v) : u.concat([v]); S.bp = null; }
      else if (a === 'bLv') { const l = +v, u = S.b.levels; S.b.levels = u.includes(l) ? u.filter(x => x !== l) : u.concat([l]).sort(); S.bp = null; }
      else if (a === 'bN') { S.b.n = +v; S.bp = null; }
      else if (a === 'bSchool') { S.b.schoolFirst = !S.b.schoolFirst; S.bp = null; }
      else if (a === 'bSol') { S.b.solOnly = S.b.solOnly === false; S.bp = null; }
      else if (a === 'bPick') { S.bp = pickBank(S.b); }
      else if (a === 'exPick') { const e = (X.D().exams || []).find(x => x.id === v); const st = X.active().filter(s => (s.school || '').replace(/학교$/, '') && (e.school || '').includes((s.school || '').replace(/학교$/, ''))); S.b = { sids: st.map(s => s.id), course: X.curOf(st[0]) || '', units: [], types: [], levels: [2, 3, 4, 5], n: 25, schoolFirst: true, title: e.school + ' ' + (e.title || '시험') + ' 대비' }; S.bp = null; S.tab = 'bank'; X.toast('시험 범위 단원을 고른 뒤 [문제 고르기]를 누르세요'); }
      else if (a === 'bSave') {
        const b = S.b; S.busy = '저장 중'; rr(); const qs = S.bp.out.map(o => S.idx.find(x => x.id === o.id)).filter(Boolean);
        const us = [...new Set(qs.map(q => uOf(q) && uOf(q).big).filter(Boolean))];
        const ttl = (document.getElementById('drBT') || {}).value || b.title || (b.course + ' ' + (us.length <= 2 ? us.join('·') : us.length + '개 단원') + ' ' + today().slice(5).replace('-', '/'));
        const id = await saveSet({ src: '문제은행', title: ttl, date: today(), subj: '수학', course: b.course, units: us.slice(0, 6), qids: qs.map(q => q.id), sids: b.sids });
        S.busy = ''; S.bp = null; S.b = null; S.tab = 'list'; S.open = id; rr(); return printSet(id, false);
      }
      else if (a === 'retry') {
        const st = S.sets.find(x => x.id === b.dataset.s); const r = S.res.find(x => x.set === st.id && x.sid === v); const qids = retryPick(st, r); const s = X.stu(v) || {};
        S.busy = '저장 중'; rr();
        const id = await saveSet({ src: '오답 다시', title: st.title + ' 오답 다시', date: today(), subj: st.subj || '수학', course: st.course || '', units: st.units || [], qids, sids: [v], of: r.testId || '', parent: st.id });
        S.busy = ''; S.open = id; X.toast(s.name + ' 오답 ' + r.wrong.length + '문제 + 같은 유형 새 문제 ' + (qids.length - r.wrong.length) + '문제로 만들었어요'); rr(); return printSet(id, false, v);
      }
      else if (a === 'pickSave') {
        S.busy = '저장 중'; rr(); const s = X.stu(S.stu); const qs = S.pick.out.map(o => S.idx.find(x => x.id === o.id)).filter(Boolean);
        const cs = [...new Set(qs.map(q => S.tax.units[q.unit] && semLabel(S.tax.units[q.unit].sem)).filter(Boolean))], us = [...new Set(qs.map(q => S.tax.units[q.unit] && S.tax.units[q.unit].big).filter(Boolean))];
        const id = await saveSet({ src: '취약공략', title: s.name + ' 취약 공략 ' + today().slice(5).replace('-', '/'), date: today(), subj: '수학', course: cs.length === 1 ? cs[0] : '', units: us.slice(0, 6), qids: qs.map(q => q.id), sids: [S.stu] });
        S.busy = ''; S.pick = null; S.tab = 'list'; S.open = id; rr(); return printSet(id, false, s.id);
      }
    } catch (er) { console.error(er); S.busy = ''; S.err = errText(er); }
    rr();
  });
}
// 문제은행 화면 검사(math-bank tools/audit)가 인쇄와 똑같이 그려 보도록 인쇄용 변환만 내보냄
export const _print = { mdHtml, choiceCols, prep, CIRC };
