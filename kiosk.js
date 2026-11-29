// 더밀착수학 출결 태블릿 (kiosk.html)
// - 교습소 입구 태블릿에 띄워 두고, 학생이 자기 이름을 눌러 등원·하원
// - 이 기기만의 전용 계정으로 로그인 → 원장님이 관리자(학생 관리 › 출결 태블릿)에서 연결 승인해야 쓸 수 있어요
// - 전용 계정은 출결 기록과 학생 이름·수업 일정 읽기만 할 수 있어요 (firestore.rules isKiosk)
// - 원장님 폰 앱·관리자 로그인과 섞이지 않게 Firebase 앱 이름을 따로 씀
export const KIOSK_VERSION = '1.0.0';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signOut } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getFirestore, doc, getDoc, setDoc, updateDoc, addDoc, collection, query, where, onSnapshot, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { firebaseConfig } from './firebase-config.js';
import { sendPush } from './push.js';
import { plannedOn } from './sched.js';

const app = initializeApp(firebaseConfig, 'kiosk');
const auth = getAuth(app); const db = getFirestore(app);
const MAIL = '@themilchak-math.app';
const DAY_CUT = 3;
const PREL = ['father', 'mother'];
const WD = ['일', '월', '화', '수', '목', '금', '토'];
const pad = n => String(n).padStart(2, '0');
const ds = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const off = k => { const d = new Date(Date.now() - DAY_CUT * 36e5); d.setDate(d.getDate() + k); return ds(d); };
const hm = () => { const d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const lateLabel = t => t && t < '0' + DAY_CUT + ':00' ? '새벽 ' + t : t;
const $ = id => document.getElementById(id);

const D = { cfg: null, students: [], att: {}, sched: {}, exams: [], kreq: null, day: off(0) };
const V = { ov: null, busy: false, online: navigator.onLine, timer: null };
let unsub = [];

/* ---------- 연결 (전용 계정) ---------- */
const rnd = n => { const a = new Uint32Array(n); crypto.getRandomValues(a); return [...a].map(x => (x % 36).toString(36)).join(''); };
async function makeAccount() {
  const email = 'kiosk-' + rnd(10) + MAIL; const pw = rnd(24);
  await createUserWithEmailAndPassword(auth, email, pw);
}
async function ensureReq(u) {
  const r = doc(db, 'kiosk', u.uid); const d = await getDoc(r).catch(() => null);
  if (d && d.exists()) { D.kreq = d.data(); return; }
  const code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
  const ua = (navigator.userAgent || '').slice(0, 280);
  await setDoc(r, { code, ts: Date.now(), ua }); D.kreq = { code };
}
const paired = () => !!(D.cfg && auth.currentUser && (D.cfg.kiosks || []).includes(auth.currentUser.uid));

onAuthStateChanged(auth, async u => {
  unsub.forEach(f => f()); unsub = [];
  if (!u) { try { await makeAccount(); } catch (e) { render('연결 계정을 만들지 못했어요: ' + (e.code || e.message)); } return; }
  // 설정(연결 승인 여부)은 로그인한 계정이면 누구나 읽을 수 있어요
  unsub.push(onSnapshot(doc(db, 'config', 'main'), d => { const was = paired(); D.cfg = d.exists() ? d.data() : {}; if (paired() && !was) subscribe(); if (!paired()) { unsubData(); ensureReq(u).then(render).catch(e => render('연결 요청 실패: ' + (e.code || e.message))); } render(); }, e => render('설정을 읽지 못했어요: ' + (e.code || e.message))));
});

let dataUnsub = [];
function unsubData() { dataUnsub.forEach(f => f()); dataUnsub = []; }
function subscribe() {
  unsubData(); D.day = off(0);
  const er = e => { console.warn(e); if (e && e.code === 'permission-denied') render(); };
  dataUnsub.push(onSnapshot(collection(db, 'students'), s => { D.students = s.docs.map(d => Object.assign({ id: d.id }, d.data())).filter(x => !x.left); render(); }, er));
  dataUnsub.push(onSnapshot(query(collection(db, 'att'), where('date', '==', D.day)), s => { D.att = {}; s.docs.forEach(d => { const x = d.data(); D.att[x.sid] = x; }); render(); }, er));
  dataUnsub.push(onSnapshot(collection(db, 'sched'), s => { D.sched = {}; s.docs.forEach(d => { D.sched[d.id] = d.data(); }); render(); }, er));
  dataUnsub.push(onSnapshot(collection(db, 'exams'), s => { D.exams = s.docs.map(d => d.data()); render(); }, er));
}
// 새벽 3시가 지나면 다음 날로
setInterval(() => { const t = $('clk'); if (t) t.textContent = hm(); if (paired() && D.day !== off(0)) subscribe(); }, 5000);

/* ---------- 화면 ---------- */
const offDay = day => D.exams.some(e => (e.kind || 'exam') === 'off' && e.start <= day && (e.end || e.start) >= day);
function stateOf(s) {
  const r = D.att[s.id]; const p = plannedOn(D.sched[s.id], D.day, offDay(D.day));
  if (r && r.st === '결석') return { k: 'abs', st: '결석', p };
  if (r && r.out) return { k: 'out', st: '하원 ' + lateLabel(r.out), p };
  if (r) return { k: 'in', st: '등원 ' + r.at, act: '누르면 하원', p };
  return { k: p ? 'exp' : 'none', st: '누르면 등원', p };
}
const card = (s, x) => '<button class="s ' + x.k + '" data-a="tap" data-id="' + esc(s.id) + '">' + (x.p === 'extra' ? '<span class="tag">보충</span>' : '') + '<div><div class="n">' + esc(s.name) + '</div><div class="g">' + esc(s.grade || '') + '</div></div><div class="st">' + esc(x.st) + (x.act ? '<small style="display:block;font-weight:500;opacity:.8;margin-top:2px">' + esc(x.act) + '</small>' : '') + '</div></button>';

function render(errMsg) {
  const el = $('app'); if (!el) return;
  if (!auth.currentUser || !D.cfg) { el.innerHTML = '<div class="pair"><div class="box"><p>' + esc(errMsg || '연결 중…') + '</p></div></div>'; return; }
  if (!paired()) {
    el.innerHTML = '<div class="pair"><div class="box"><div style="font-size:52px">📲</div><p><b>출결 태블릿 연결이 필요해요</b></p>' +
      '<div class="code">' + esc((D.kreq && D.kreq.code) || '······') + '</div>' +
      '<p>원장님 PC 관리자 → <b>학생 관리</b> → <b>출결 태블릿</b>에서<br>이 번호가 보이면 <b>연결</b>을 눌러 주세요.</p>' +
      (errMsg ? '<p style="color:#ff8b8e">' + esc(errMsg) + '</p>' : '') + '<small>승인되면 이 화면이 자동으로 바뀌어요 · v' + KIOSK_VERSION + '</small></div></div>';
    return;
  }
  const d = new Date(D.day + 'T00:00');
  const list = D.students.map(s => ({ s, x: stateOf(s) }));
  const byName = (a, b) => a.s.name.localeCompare(b.s.name, 'ko');
  const today = list.filter(o => o.x.p || D.att[o.s.id]).sort(byName);
  const rest = list.filter(o => !(o.x.p || D.att[o.s.id])).sort(byName);
  const nIn = list.filter(o => o.x.k === 'in').length;
  el.innerHTML = '<header><div class="brand">더밀착수학 출결<small>' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + WD[d.getDay()] + ') · 지금 수업중 ' + nIn + '명</small></div>' +
    '<div class="tools"><button data-a="fs">전체화면</button></div>' +
    '<div class="clock"><b id="clk">' + hm() + '</b><span>v' + KIOSK_VERSION + '</span></div></header>' +
    '<div class="hint"><b>올 때, 갈 때 내 이름을 꼭 눌러 주세요.</b> 부모님께 등원·하원 알림이 가요.</div>' +
    '<main>' + (offDay(D.day) ? '<div class="empty">오늘은 교습소 휴무일이에요</div>' : '') +
    '<h2>오늘 수업</h2>' + (today.length ? '<div class="grid">' + today.map(o => card(o.s, o.x)).join('') + '</div>' : '<div class="empty">오늘 예정된 학생이 없어요. 아래에서 이름을 찾아 눌러 주세요.</div>') +
    (rest.length ? '<div class="others"><h2>그 밖의 학생</h2><div class="grid">' + rest.map(o => card(o.s, o.x)).join('') + '</div></div>' : '') +
    '</main>' + ovHtml() + (V.online ? '' : '<div class="off">인터넷 연결이 끊겼어요 · 원장님께 말해 주세요</div>');
}
function ovHtml() {
  const o = V.ov; if (!o) return '';
  if (o.t === 'ask') return '<div class="ov" data-a="cancel"><div class="box" data-stop="1"><div class="n">' + esc(o.name) + '</div><div class="q">' + (o.out ? '지금 <b>하원</b>할까요?' : '지금 <b>등원</b>할까요?') + '</div><div class="row"><button class="no" data-a="cancel">아니요</button><button class="go' + (o.out ? ' out' : '') + '" data-a="ok">' + (o.out ? '하원' : '등원') + '</button></div><div class="cd" id="cd"></div></div></div>';
  if (o.t === 'done') return '<div class="ov" data-a="cancel"><div class="box ok' + (o.out ? ' bye' : '') + '"><div class="big">' + (o.out ? '👋' : '✅') + '</div><div class="n" style="margin-top:12px">' + esc(o.name) + '</div><div class="q">' + esc(o.msg) + '</div></div></div>';
  if (o.t === 'info') return '<div class="ov" data-a="cancel"><div class="box"><div class="n" style="font-size:40px">' + esc(o.name) + '</div><div class="q" style="margin-bottom:0">' + esc(o.msg) + '</div></div></div>';
  if (o.t === 'err') return '<div class="ov" data-a="cancel"><div class="box err"><div class="q" style="margin:0">' + esc(o.msg) + '</div></div></div>';
  return '';
}
function closeIn(ms) { clearTimeout(V.timer); V.timer = setTimeout(() => { V.ov = null; render(); }, ms); }
function askCountdown() {
  let n = 8; const tick = () => { const c = $('cd'); if (!V.ov || V.ov.t !== 'ask') return; if (n <= 0) { V.ov = null; return render(); } if (c) c.textContent = n + '초 뒤 자동으로 닫혀요'; n--; V.timer = setTimeout(tick, 1000); };
  clearTimeout(V.timer); tick();
}

/* ---------- 소리 ---------- */
let ac = null;
function beep(out) {
  try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); const t0 = ac.currentTime; (out ? [660, 520] : [520, 780]).forEach((f, i) => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; o.type = 'sine'; g.gain.setValueAtTime(0.0001, t0 + i * 0.16); g.gain.exponentialRampToValueAtTime(0.35, t0 + i * 0.16 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.16 + 0.15); o.connect(g).connect(ac.destination); o.start(t0 + i * 0.16); o.stop(t0 + i * 0.16 + 0.16); }); } catch (e) { }
}

/* ---------- 알림 ---------- */
const msgP = (sid, t) => Promise.all(PREL.map(r => addDoc(collection(db, 'msgs'), { th: sid + '|' + r, sid, f: 's', t, at: ds(new Date()) + ' ' + hm(), ts: Date.now(), r: false })));
function notify(s, t, teacherText) {
  sendPush(db, auth, ['teacher'], teacherText, { tag: 'att' });
  if (D.cfg && D.cfg.autoNotify === false) return;
  sendPush(db, auth, [s.id + '|parent'], t, { prune: false });
  msgP(s.id, t).catch(e => console.warn('msg', e));
}

/* ---------- 등원·하원 ---------- */
async function doIn(s) {
  const t = hm(); const day = D.day;
  await setDoc(doc(db, 'att', day + '_' + s.id), { sid: s.id, date: day, st: '출석', at: t, by: 'kiosk', logged: false, ts: serverTimestamp() });
  notify(s, '[등원 알림] ' + s.name + ' 학생이 ' + t + '에 등원했습니다.', '[등원] ' + s.name + ' 학생 ' + t + ' 등원 (출결 태블릿)');
  return t;
}
async function doOut(s) {
  const t = hm(); const day = D.day;
  await updateDoc(doc(db, 'att', day + '_' + s.id), { out: t });
  notify(s, '[하원 알림] ' + s.name + ' 학생이 ' + lateLabel(t) + '에 하원했습니다.', '[하원] ' + s.name + ' 학생 ' + lateLabel(t) + ' 하원 (출결 태블릿)');
  return t;
}

document.addEventListener('click', async e => {
  const el = e.target.closest('[data-a]'); if (!el) return;
  if (e.target.closest('[data-stop]') && el.dataset.a === 'cancel' && !e.target.closest('button')) return;
  const a = el.dataset.a;
  if (a === 'fs') { try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); } catch (x) { } return; }
  if (a === 'cancel') { clearTimeout(V.timer); V.ov = null; return render(); }
  if (a === 'tap') {
    const s = D.students.find(x => x.id === el.dataset.id); if (!s) return; const r = D.att[s.id];
    if (r && r.st === '결석') { V.ov = { t: 'info', name: s.name, msg: '오늘 결석으로 처리돼 있어요. 원장님께 말해 주세요.' }; render(); return closeIn(4000); }
    if (r && r.out) { V.ov = { t: 'info', name: s.name, msg: '오늘 ' + lateLabel(r.out) + '에 이미 하원했어요.' }; render(); return closeIn(3500); }
    V.ov = { t: 'ask', sid: s.id, name: s.name, out: !!r }; render(); return askCountdown();
  }
  if (a === 'ok') {
    if (V.busy || !V.ov) return; const o = V.ov; const s = D.students.find(x => x.id === o.sid); if (!s) return;
    V.busy = true; clearTimeout(V.timer);
    try {
      const fresh = D.att[s.id];
      if (!o.out && fresh) { V.ov = { t: 'info', name: s.name, msg: '이미 ' + fresh.at + '에 등원했어요.' }; }
      else if (o.out && fresh && fresh.out) { V.ov = { t: 'info', name: s.name, msg: '이미 하원했어요.' }; }
      else { const t = o.out ? await doOut(s) : await doIn(s); beep(o.out); V.ov = { t: 'done', name: s.name, out: o.out, msg: o.out ? lateLabel(t) + ' 하원 · 오늘도 수고했어요!' : t + ' 등원 · 오늘도 화이팅!' }; }
    } catch (x) { V.ov = { t: 'err', msg: '기록하지 못했어요 (' + (x.code || x.message) + '). 다시 눌러 주거나 원장님께 말해 주세요.' }; }
    V.busy = false; render(); closeIn(V.ov && V.ov.t === 'err' ? 5000 : 2600);
  }
});

/* ---------- 화면 꺼짐 방지·연결 상태 ---------- */
let lock = null;
async function keepAwake() { try { if ('wakeLock' in navigator && document.visibilityState === 'visible' && !lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } } catch (e) { } }
document.addEventListener('visibilitychange', keepAwake); document.addEventListener('click', keepAwake, { once: true }); keepAwake();
window.addEventListener('online', () => { V.online = true; render(); });
window.addEventListener('offline', () => { V.online = false; render(); });
// 혹시 몰라 하루 한 번(새벽 4시쯤) 새로고침 → 새 버전 반영
setInterval(() => { const d = new Date(); if (d.getHours() === 4 && d.getMinutes() < 5 && !V.ov) location.reload(); }, 240000);
window.__kiosk = { D, V, signOut: () => signOut(auth) };
