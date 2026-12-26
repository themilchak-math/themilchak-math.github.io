// 더밀착수학 출결 태블릿 (kiosk.html)
// - 교습소 입구 태블릿에 띄워 두고, 학생이 자기 이름을 눌러 등원·하원
// - 이 기기만의 전용 계정으로 로그인 → 원장님이 관리자(설정 › 출결 태블릿)에서 연결 승인해야 쓸 수 있어요
// - 전용 계정은 출결 기록과 학생 이름·수업 일정 읽기만 할 수 있어요 (firestore.rules isKiosk)
// - 원장님 폰 앱·관리자 로그인과 섞이지 않게 Firebase 앱 이름을 따로 씀
export const KIOSK_VERSION = '1.7.0';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signOut } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getFirestore, initializeFirestore, persistentLocalCache, doc, getDoc, setDoc, updateDoc, addDoc, collection, query, where, onSnapshot, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { firebaseConfig } from './firebase-config.js';
import { sendPush } from './push.js';
import { plannedOn } from './sched.js';
import { lessonSummary } from './subjects.js';
import { testsNotice } from './tests.js';
import { runAlerts } from './alerts.js';

window.__kioskUp = true; // 파일을 모두 받아 실행이 시작됨 (kiosk.html의 '불러오는 중' 감시가 다시 열지 않게)
const app = initializeApp(firebaseConfig, 'kiosk');
const auth = getAuth(app);
// 인터넷이 끊겨도 누른 기록을 태블릿에 저장해 두었다가 연결되면 자동으로 올라가게 (Firestore 로컬 저장)
let db; try { db = initializeFirestore(app, { localCache: persistentLocalCache() }); } catch (e) { db = getFirestore(app); }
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

const D = { cfg: null, students: [], att: {}, sched: {}, exams: [], reqs: {}, logs: [], kreq: null, day: off(0) };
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
  unsub.push(onSnapshot(doc(db, 'config', 'main'), d => { const was = paired(); D.cfg = d.exists() ? d.data() : {}; if (paired() && !was) { subscribe(); setTimeout(flushQueue, 5000); } if (!paired()) { unsubData(); if ((D.cfg.kiosks || []).length) { D.kreq = null; D.blocked = true; render(); } else { D.blocked = false; ensureReq(u).then(render).catch(e => { if (e && e.code === 'permission-denied') { D.blocked = true; render(); } else render('연결 요청 실패: ' + (e.code || e.message)); }); } } render(); }, e => render('설정을 읽지 못했어요: ' + (e.code || e.message))));
});

let dataUnsub = [];
function unsubData() { dataUnsub.forEach(f => f()); dataUnsub = []; }
function subscribe() {
  unsubData(); D.day = off(0);
  const er = e => { console.warn(e); if (e && e.code === 'permission-denied') render(); };
  dataUnsub.push(onSnapshot(collection(db, 'students'), s => { D.students = s.docs.map(d => Object.assign({ id: d.id }, d.data())).filter(x => !x.left); render(); }, er));
  dataUnsub.push(onSnapshot(query(collection(db, 'att'), where('date', '==', D.day)), s => { D.att = {}; s.docs.forEach(d => { const x = d.data(); D.att[x.sid] = x; }); render(); }, er));
  dataUnsub.push(onSnapshot(query(collection(db, 'reqs'), where('date', '==', D.day)), s => { D.reqs = {}; s.docs.forEach(d => { const x = d.data(); if (x.st === 'pending') D.reqs[x.sid] = Object.assign({ id: d.id }, x); }); render(); }, er));
  // 하원 알림에 붙일 오늘 수업 내용 (학부모님께 공유된 기록만 읽을 수 있어요)
  dataUnsub.push(onSnapshot(query(collection(db, 'logs'), where('date', '==', D.day), where('sh', '==', true)), s => { D.logs = s.docs.map(d => d.data()); }, er));
  // 하원 때 따로 보낼 오늘 평가·문제 결과
  dataUnsub.push(onSnapshot(query(collection(db, 'tests'), where('date', '==', D.day)), s => { D.tests = s.docs.map(d => Object.assign({ id: d.id }, d.data())); }, er));
  dataUnsub.push(onSnapshot(collection(db, 'sched'), s => { D.sched = {}; s.docs.forEach(d => { D.sched[d.id] = d.data(); }); render(); }, er));
  dataUnsub.push(onSnapshot(collection(db, 'exams'), s => { D.exams = s.docs.map(d => d.data()); render(); }, er));
  // 등원 지연 안심 알림에서 빼야 하는 오늘 미등원 일정·결석 통보
  D.absSids = null; dataUnsub.push(onSnapshot(query(collection(db, 'abs'), where('date', '==', D.day)), s => { D.absSids = new Set(s.docs.map(d => d.data().sid)); }, er));
}
// 등원 지연 안심 알림(학부모)·밤 10시 반 하원 누락 알림(원장님): 1분마다 확인 (PC·원장님 앱과 겹쳐도 한 번만)
setInterval(() => { if (!paired() || !navigator.onLine || !D.absSids || !D.students.length) return;
  runAlerts(db, { day: D.day, nowHm: hm(), students: D.students, att: D.att, sched: D.sched, absSids: D.absSids, offDay: offDay(D.day), cfg: D.cfg }, 'kiosk', {
    late: async (s, u, tx) => { pushOrQueue([s.id + '|parent'], tx, { prune: false }); await msgP(s.id, tx).catch(e => console.warn('msg', e)); },
    noout: async (l, tx) => { pushOrQueue(['teacher'], tx, { tag: 'noout' }); } }); }, 60000);
// 새벽 3시가 지나면 다음 날로
setInterval(() => { const t = $('clk'); if (t) t.textContent = hm(); if (paired() && D.day !== off(0)) subscribe(); }, 5000);

/* ---------- 화면 ---------- */
const offDay = day => D.exams.some(e => (e.kind || 'exam') === 'off' && e.start <= day && (e.end || e.start) >= day);
function stateOf(s) {
  const r = D.att[s.id]; const p = plannedOn(D.sched[s.id], D.day, offDay(D.day));
  if (r && r.st === '결석') return { k: 'abs', st: '결석', p };
  if (r && r.out) return { k: 'out', st: '하원 ' + lateLabel(r.out), p };
  if (r) return { k: 'in', st: '등원 ' + r.at + (r.logged ? ' · 기록 완료' : ''), p };
  if (D.reqs[s.id]) return { k: 'req', st: '승인 대기 ' + D.reqs[s.id].at, p };
  return { k: p ? 'exp' : 'none', st: p ? '아직 안 왔어요' : '', p };
}
const mini = (s, x) => '<div class="m ' + x.k + '"><b>' + esc(s.name) + (x.p === 'extra' ? ' <i>보충</i>' : '') + '</b><span>' + esc(x.st) + '</span></div>';

function render(errMsg) {
  const el = $('app'); if (!el) return;
  if (!errMsg && V.ov && (V.ov.t === 'pin' || V.ov.t === 'conf') && V.ov === V.lastOv && document.querySelector('.box.pin')) { V.dirty = true; return; } // 번호 입력 중·이름 확인 3초 동안엔 뒤 화면을 다시 그리지 않음(진행 막대가 0으로 돌아가지 않게)
  V.dirty = false; queueMicrotask(() => { V.lastOv = V.ov; });
  if (!auth.currentUser || !D.cfg) { el.innerHTML = '<div class="pair"><div class="box"><p>' + esc(errMsg || '연결 중…') + '</p></div></div>'; return; }
  if (!paired() && D.blocked) {
    el.innerHTML = '<div class="pair"><div class="box"><div style="font-size:52px">🔒</div><p><b>이미 다른 출결 태블릿이 연결돼 있어요</b></p><p>출결 태블릿은 1대만 쓸 수 있어요.<br>이 기기로 바꾸려면 원장님이 관리자에서<br>지금 태블릿의 <b>연결 해제</b>를 먼저 눌러 주세요.</p><small>해제되면 이 화면에 연결 번호가 나와요 · v' + KIOSK_VERSION + '</small></div></div>';
    return;
  }
  if (!paired()) {
    el.innerHTML = '<div class="pair"><div class="box"><div style="font-size:52px">📲</div><p><b>출결 태블릿 연결이 필요해요</b></p>' +
      '<div class="code">' + esc((D.kreq && D.kreq.code) || '······') + '</div>' +
      '<p>원장님 PC 관리자 → <b>설정</b> → <b>출결 태블릿</b>에서<br>이 번호가 보이면 <b>연결</b>을 눌러 주세요.</p>' +
      (errMsg ? '<p style="color:#ff8b8e">' + esc(errMsg) + '</p>' : '') + '<small>승인되면 이 화면이 자동으로 바뀌어요 · v' + KIOSK_VERSION + '</small></div></div>';
    return;
  }
  const d = new Date(D.day + 'T00:00');
  const list = D.students.map(s => ({ s, x: stateOf(s) }));
  const order = { req: 0, in: 1, exp: 2, out: 3, abs: 4, none: 5 };
  const today = list.filter(o => o.x.p || D.att[o.s.id] || D.reqs[o.s.id]).sort((a, b) => order[a.x.k] - order[b.x.k] || a.s.name.localeCompare(b.s.name, 'ko'));
  const nIn = list.filter(o => o.x.k === 'in').length;
  el.innerHTML = '<header><div class="brand">더밀착수학<small>출결</small></div><div class="clock"><b id="clk">' + hm() + '</b><span>' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + WD[d.getDay()] + '요일</span></div></header>' +
    '<div class="big"><button class="bin" data-a="start" data-v="in"><em>👋</em>등원<small>올 때 누르기</small></button><button class="bout" data-a="start" data-v="out"><em>🏠</em>하원<small>갈 때 누르기</small></button></div>' +
    '<div class="hint">누른 다음 <b>내 휴대폰 번호 뒤 4자리</b>를 입력하면 부모님께 알림이 가요</div>' +
    '<section class="board"><h2>오늘 수업 <span>지금 수업중 ' + nIn + '명</span></h2>' + (offDay(D.day) ? '<div class="empty">오늘은 교습소 휴무일이에요</div>' : '') +
    (today.length ? '<div class="mgrid">' + today.map(o => mini(o.s, o.x)).join('') + '</div>' : '<div class="empty">오늘 예정된 학생이 없어요</div>') + '</section>' +
    '<footer><button data-a="fs">전체화면</button><span>v' + KIOSK_VERSION + '</span><button data-a="reload">⟳ 새로고침</button></footer>' +
    ovHtml() + (V.online ? '' : '<div class="off">인터넷 연결이 끊겼어요 · 원장님께 말해 주세요</div>');
}
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'x'];
function ovHtml() {
  const o = V.ov; if (!o) return '';
  if (o.t === 'pin') return '<div class="ov' + fadeCls() + '"><div class="box pin ' + (o.out ? 'o' : 'i') + '"><div class="ttl">' + (o.out ? '🏠 하원' : '👋 등원') + '</div><div class="q">내 휴대폰 번호 <b>뒤 4자리</b></div>' +
    '<div class="dots' + (o.shake ? ' shake' : '') + '">' + [0, 1, 2, 3].map(i => '<span class="' + (i < o.code.length ? 'on' : '') + '">' + (o.code[i] || '') + '</span>').join('') + '</div>' +
    (o.msg ? '<div class="pmsg">' + esc(o.msg) + '</div>' : '<div class="pmsg"> </div>') +
    '<div class="pad">' + KEYS.map(k => k === 'del' ? '<button data-a="k" data-v="del" class="fn">지우기</button>' : k === 'x' ? '<button data-a="cancel" class="fn">취소</button>' : '<button data-a="k" data-v="' + k + '">' + k + '</button>').join('') + '</div></div></div>';
  if (o.t === 'conf') return '<div class="ov' + fadeCls() + '"><div class="box pin ' + (o.out ? 'o' : 'i') + '"><div class="ttl">' + (o.out ? '🏠 하원' : '👋 등원') + '</div><div class="n" style="margin-top:14px">' + esc(o.name) + ' <small style="font-size:.4em;color:var(--sub);font-weight:500;letter-spacing:0">' + esc(o.grade) + '</small></div><div class="q">잠시 후 ' + (o.out ? '하원' : '등원') + '돼요</div>' +
    '<button class="no" data-a="confno" style="width:100%;font-size:26px;padding:24px 0">잘못 눌렀어요</button>' +
    '<div class="cbar"><i id="cfbar"></i></div><div class="cd" id="cfcd"></div></div></div>';
  if (o.t === 'pick') return '<div class="ov' + fadeCls() + '"><div class="box pin ' + (o.out ? 'o' : 'i') + '"><div class="ttl">' + (o.out ? '🏠 하원' : '👋 등원') + '</div><div class="q">누구인가요?</div><div class="pick">' + o.list.map(s => '<button data-a="pick" data-id="' + esc(s.id) + '">' + esc(s.name) + '<small>' + esc(s.grade || '') + '</small></button>').join('') + '</div><button class="no" data-a="cancel" style="width:100%;margin-top:14px">취소</button></div></div>';
  if (o.t === 'done') return '<div class="ov' + fadeCls() + '" data-a="cancel"><div class="box ok' + (o.out ? ' bye' : '') + '"><div class="bigi">' + (o.out ? '👋' : '✅') + '</div><div class="n">' + esc(o.name) + '</div><div class="q">' + esc(o.msg) + '</div></div></div>';
  if (o.t === 'info') return '<div class="ov' + fadeCls() + '" data-a="cancel"><div class="box"><div class="n" style="font-size:40px">' + esc(o.name || '') + '</div><div class="q" style="margin-bottom:0">' + esc(o.msg) + '</div></div></div>';
  if (o.t === 'err') return '<div class="ov' + fadeCls() + '" data-a="cancel"><div class="box err"><div class="q" style="margin:0">' + esc(o.msg) + '</div></div></div>';
  return '';
}
// 새로 열 때만 나타나기 효과 (숫자 누를 때·데이터 갱신 때 다시 그려져도 깜빡이지 않게)
function fadeCls() { const f = V.ov && V.ov !== V.lastOv; return f ? ' fade' : ''; }
function closeIn(ms) { clearTimeout(V.timer); V.timer = setTimeout(() => { V.ov = null; render(); }, ms); }
// 입력 중 20초 동안 아무것도 안 누르면 처음 화면으로
function idle() { clearTimeout(V.timer); V.timer = setTimeout(() => { V.ov = null; render(); }, 20000); }

/* ---------- 소리 ---------- */
let ac = null;
function beep(out) {
  try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); const t0 = ac.currentTime; (out ? [660, 520] : [520, 780]).forEach((f, i) => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; o.type = 'sine'; g.gain.setValueAtTime(0.0001, t0 + i * 0.16); g.gain.exponentialRampToValueAtTime(0.35, t0 + i * 0.16 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.16 + 0.15); o.connect(g).connect(ac.destination); o.start(t0 + i * 0.16); o.stop(t0 + i * 0.16 + 0.16); }); } catch (e) { }
}

/* ---------- 알림 ---------- */
const msgP = (sid, t) => Promise.all(PREL.map(r => addDoc(collection(db, 'msgs'), { th: sid + '|' + r, sid, f: 's', t, at: ds(new Date()) + ' ' + hm(), ts: Date.now(), r: false })));
// 알림: 인터넷이 끊겨 있으면 태블릿에 모아 뒀다가 연결되면 보내요 (메시지 기록은 Firestore가 알아서 나중에 올려요)
const KQ = 'tmm-kiosk-push';
const kqGet = () => { try { return JSON.parse(localStorage.getItem(KQ) || '[]'); } catch (e) { return []; } };
const kqSet = l => { try { localStorage.setItem(KQ, JSON.stringify(l.slice(-60))); } catch (e) { } };
const kqAdd = (targets, text, opts) => kqSet(kqGet().concat([{ targets, text, opts, at: Date.now() }]));
// 와이파이는 붙어 있는데 바깥 인터넷만 끊긴 경우: 브라우저는 '온라인'이라고 하므로, 보내기 전에 우리 사이트의 작은 파일을 받아 보고 확인해요
// (?t= 가 붙은 요청은 서비스워커가 저장하지 않아서 진짜 연결될 때만 성공. 방금 확인됐으면 20초 동안은 다시 묻지 않음)
let netOkAt = 0;
const netDown = () => { V.netBad = true; netOkAt = 0; };
async function netOk() {
  if (!navigator.onLine) return false;
  if (Date.now() - netOkAt < 20000) return true;
  let tm = null;
  try { const c = new AbortController(); tm = setTimeout(() => c.abort(), 4000); await fetch('./version.json?t=' + Date.now(), { cache: 'no-store', signal: c.signal }); netOkAt = Date.now(); V.netBad = false; return true; }
  catch (e) { return false; } finally { clearTimeout(tm); }
}
// 인터넷이 안 되면(또는 방금 저장이 밀렸으면) 버리지 않고 대기열에 넣었다가 연결되면 보내요
function pushOrQueue(targets, text, opts) {
  if (!navigator.onLine || V.netBad) return kqAdd(targets, text, opts);
  netOk().then(ok => { if (ok) sendPush(db, auth, targets, text, opts); else { netDown(); kqAdd(targets, text, opts); } });
}
let flushing = false;
async function flushQueue() {
  if (flushing || !navigator.onLine || !auth.currentUser || !paired()) return; if (!kqGet().length && !V.netBad) return;
  flushing = true;
  try {
    if (!(await netOk())) return; // 아직 인터넷이 안 되면 그대로 두고 다음에 (방금 서버 저장이 확인됐으면 바로 보냄)
    const l = kqGet(); if (!l.length) return; kqSet([]);
    for (const x of l) { if (Date.now() - x.at > 6 * 36e5) continue; await sendPush(db, auth, x.targets, x.text + ' (인터넷 연결 지연)', x.opts); }
  } finally { flushing = false; }
}
window.addEventListener('online', () => setTimeout(flushQueue, 3000));
// 밀린 알림이 있거나 인터넷이 안 되던 중이면 30초마다 다시 확인
setInterval(() => { if (V.netBad || kqGet().length) flushQueue(); }, 30000);
function notify(s, t, teacherText) {
  pushOrQueue(['teacher'], teacherText, { tag: 'att' });
  if (D.cfg && D.cfg.autoNotify === false) return;
  pushOrQueue([s.id + '|parent'], t, { prune: false });
  msgP(s.id, t).catch(e => console.warn('msg', e));
}
// 저장: 인터넷이 있으면 서버 확인까지 기다리고(6초 넘으면 저장 대기로 보고), 없으면 태블릿에 저장만 하고 넘어가요
// 나중에 올라간 기록이 서버에서 거부되면(예: 그사이 결석 처리) 원장님께 알려요
const lateFail = label => e => { console.warn('나중 저장 실패', e); pushOrQueue(['teacher'], '[출결 태블릿] 인터넷이 끊겼을 때 누른 기록이 저장되지 않았어요: ' + label + ' (' + ((e && e.code) || '오류') + ') · 확인해 주세요', { tag: 'kfail' }); };
async function commit(p, label) {
  if (!navigator.onLine) { p.catch(lateFail(label)); V.queued = true; return; }
  // 방금도 저장이 밀렸으면(인터넷만 끊긴 상태) 6초씩 세워 두지 않고 2.5초만 기다려요. 기록은 태블릿에 저장돼 있다가 연결되면 올라가요
  const r = await Promise.race([p.then(() => 'ok'), new Promise(z => setTimeout(() => z('slow'), V.netBad ? 2500 : 6000))]);
  if (r === 'slow') { V.queued = true; netDown(); p.catch(lateFail(label)); } // 알림도 대기열로 (pushOrQueue)
  else { netOkAt = Date.now(); V.netBad = false; if (kqGet().length) setTimeout(flushQueue, 1500); } // 서버가 받았으니 인터넷이 되는 것 → 밀린 알림 보내기
}
// 저장이 0.8초 넘게 걸리면 '저장 중…'을 보여 줘요 (그동안 버튼은 안 눌림)
function savingSoon(s) { clearTimeout(V.timer); return setTimeout(() => { if (!V.busy) return; V.ov = { t: 'info', name: s.name, msg: '저장 중…\n잠시만 기다려 주세요' }; render(); }, 800); }
// 평가 결과 알림: PC·폰과 같은 문구가 되게, 다른 날 본 시험의 '오답 다시 풀기'는 원래 시험을 한 건씩 읽어 날짜를 붙여요 (2초 안에 못 읽으면 예전처럼 날짜 없이)
// 등원하기 전에 넣은 평가는 저장할 때 이미 알림이 갔어요 → 하원 때는 '그날 등원 시각 뒤에 저장된(ts) 평가'만 보내요 (PC·폰과 같은 규칙)
// 등원 시각 at은 "HH:MM", 새벽 3시 전이면 영업일 다음 날 새벽으로 봐요. 시각을 알 수 없으면 null
function inMs(day, at) {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day || ''), m = /^(\d{1,2}):(\d{2})$/.exec(at || ''); if (!d || !m) return null;
  return new Date(+d[1], +d[2] - 1, +d[3] + (+m[1] < DAY_CUT ? 1 : 0), +m[1], +m[2]).getTime();
}
async function testsOut(s, day, at) {
  const today = (D.tests || []).filter(x => x.sid === s.id && x.date === day);
  const t0 = inMs(day, at);
  // 등원 시각이나 저장 시각을 모르는 예외는 빠뜨리지 않게 예전처럼 보냄
  const mine = t0 == null ? today : today.filter(x => typeof x.ts !== 'number' || x.ts >= t0); if (!mine.length) return;
  const have = new Set(today.map(x => x.id)); const need = [...new Set(mine.map(x => x.of).filter(id => id && !have.has(id)))].slice(0, 10);
  let all = today; // 원래 시험 찾기용: 오늘 등원 전에 넣은 것도 포함
  if (need.length) {
    try {
      const got = await Promise.race([Promise.all(need.map(id => getDoc(doc(db, 'tests', id)).then(d => d.exists() ? Object.assign({ id: d.id }, d.data()) : null).catch(() => null))), new Promise(z => setTimeout(() => z([]), 2000))]);
      all = today.concat(got.filter(x => x && x.sid === s.id));
    } catch (e) { console.warn('tests', e); }
  }
  const tn = testsNotice(mine, s.name, all);
  if (tn) { pushOrQueue([s.id + '|parent'], tn, { prune: false }); msgP(s.id, tn).catch(e => console.warn('msg', e)); }
}

/* ---------- 등원·하원 ---------- */
async function doIn(s) {
  const t = hm(); const day = D.day;
  await commit(setDoc(doc(db, 'att', day + '_' + s.id), { sid: s.id, date: day, st: '출석', at: t, by: 'kiosk', logged: false, ts: serverTimestamp() }), s.name + ' 등원 ' + t);
  notify(s, '[등원 알림] ' + s.name + ' 학생이 ' + t + '에 등원했습니다.', '[등원] ' + s.name + ' 학생 ' + t + ' 등원 (출결 태블릿)');
  return t;
}
async function doOut(s) {
  const t = hm(); const day = D.day; const at0 = (D.att[s.id] || {}).at; // 오늘 등원 시각 (평가 결과 알림 거르기용)
  await commit(updateDoc(doc(db, 'att', day + '_' + s.id), { out: t }), s.name + ' 하원 ' + t);
  const sm = lessonSummary(D.logs.filter(l => l.sid === s.id && l.date === day && l.sh));
  notify(s, '[하원 알림] ' + s.name + ' 학생이 ' + lateLabel(t) + '에 하원했습니다.' + (sm ? '\n' + sm : ''), '[하원] ' + s.name + ' 학생 ' + lateLabel(t) + ' 하원 (출결 태블릿)');
  if (!(D.cfg && D.cfg.autoNotify === false)) testsOut(s, day, at0).catch(e => console.warn('tests', e));
  return t;
}

// 번호 뒤 4자리로 학생 찾기: 학생 본인 번호, 학생 번호가 없으면 부모님 번호 (관리자가 students.p4에 맞춰 둠)
function findBy(code) { return D.students.filter(s => (s.p4 || []).includes(code)); }
async function record(s, out) {
  const r = D.att[s.id];
  if (!out && r) { V.ov = r.st === '결석' ? { t: 'info', name: s.name, msg: '오늘 결석으로 처리돼 있어요. 원장님께 말해 주세요.' } : { t: 'info', name: s.name, msg: '이미 ' + r.at + '에 등원했어요.' + (r.out ? '' : ' 갈 때는 하원을 눌러 주세요.') }; render(); return closeIn(4000); }
  // 정규 요일·보충이 아닌 날은 원장님 승인 요청 (일정 정보가 없으면 그대로 허용)
  if (!out && !r && plannedOn(D.sched[s.id], D.day, offDay(D.day)) === false) {
    if (D.reqs[s.id]) { V.ov = { t: 'info', name: s.name, msg: '이미 ' + D.reqs[s.id].at + '에 등원 승인을 요청했어요.\n원장님이 승인하면 등원돼요.' }; render(); return closeIn(4500); }
    V.busy = true; const sv0 = savingSoon(s);
    try {
      const t = hm(); await commit(addDoc(collection(db, 'reqs'), { sid: s.id, uid: auth.currentUser.uid, at: t, date: D.day, st: 'pending', ts: Date.now(), by: 'kiosk' }), s.name + ' 등원 승인 요청 ' + t);
      pushOrQueue(['teacher'], '[등원 요청] ' + s.name + ' 학생 ' + t + ' 등원 · 오늘 수업 예정 아님 (출결 태블릿) · 승인해 주세요', { tag: 'req' });
      V.ov = { t: 'info', name: s.name, msg: '오늘은 수업 예정일이 아니에요.\n원장님께 등원 승인을 요청했어요.\n승인되면 등원으로 기록돼요.' };
    } catch (x) { V.ov = { t: 'err', msg: '요청하지 못했어요 (' + (x.code || x.message) + '). 원장님께 말해 주세요.' }; }
    clearTimeout(sv0); V.busy = false; render(); return closeIn(5000);
  }
  if (out && !r) { V.ov = { t: 'info', name: s.name, msg: '오늘 등원 기록이 없어요. 원장님께 말해 주세요.' }; render(); return closeIn(4500); }
  if (out && r.st === '결석') { V.ov = { t: 'info', name: s.name, msg: '오늘 결석으로 처리돼 있어요. 원장님께 말해 주세요.' }; render(); return closeIn(4000); }
  if (out && r.out) { V.ov = { t: 'info', name: s.name, msg: '이미 ' + lateLabel(r.out) + '에 하원했어요.' }; render(); return closeIn(3500); }
  // 학생 앱과 같은 규칙: 오늘 학습 기록이 저장돼야 하원할 수 있어요
  if (out && !r.logged) { V.ov = { t: 'info', name: s.name, msg: '아직 오늘 학습 기록이 없어서 하원할 수 없어요.\n원장님께 학습 기록을 부탁드려요.' }; render(); return closeIn(5000); }
  V.busy = true;
  V.queued = false; const sv = savingSoon(s);
  try { const t = out ? await doOut(s) : await doIn(s); beep(out); V.ov = { t: 'done', name: s.name, out, msg: (out ? lateLabel(t) + ' 하원 · 오늘도 수고했어요!' : t + ' 등원 · 오늘도 화이팅!') + (V.queued ? '\n(인터넷이 끊겨 있어요 · 연결되면 자동으로 기록돼요)' : '') }; }
  catch (x) { V.ov = { t: 'err', msg: '기록하지 못했어요 (' + (x.code || x.message) + '). 다시 해 보거나 원장님께 말해 주세요.' }; }
  clearTimeout(sv); V.busy = false; render(); closeIn(V.ov.t === 'err' ? 5000 : 2800);
}
function pinPaint() {
  const o = V.ov; const box = document.querySelector('.box.pin'); if (!o || o.t !== 'pin' || !box) return render();
  box.querySelectorAll('.dots span').forEach((sp, i) => { sp.className = i < o.code.length ? 'on' : ''; sp.textContent = o.code[i] || ''; });
  const dt = box.querySelector('.dots'); if (dt) dt.classList.toggle('shake', !!o.shake);
  const m = box.querySelector('.pmsg'); if (m) m.textContent = o.msg || ' ';
}
// 한 명만 맞으면: 이름을 크게 보여 주고 3초 뒤 자동 확인 (다른 사람이면 '아니에요')
function confirmOne(s, out) {
  V.ov = { t: 'conf', sid: s.id, name: s.name, grade: s.grade || '', out, n: 3 }; render();
  const o = V.ov; clearTimeout(V.timer);
  const tick = () => { if (V.ov !== o) return; const c = $('cfcd'); if (o.n <= 0) return record(s, out); if (c) c.textContent = o.n + '초 뒤 ' + (out ? '하원' : '등원') + ' · 내가 아니면 \'잘못 눌렀어요\''; const b = $('cfbar'); if (b) b.style.width = ((3 - o.n + 1) / 3 * 100) + '%'; o.n--; V.timer = setTimeout(tick, 1000); };
  tick();
}
function submit() {
  const o = V.ov; const hits = findBy(o.code);
  if (!hits.length) { o.msg = '등록된 번호가 없어요. 다시 입력해 주세요'; o.code = ''; o.shake = true; pinPaint(); setTimeout(() => { if (V.ov === o) { o.shake = false; pinPaint(); } }, 500); return idle(); }
  // 형제 등 같은 번호가 여러 명이면: 지금 할 수 있는 학생(등원이면 아직 안 온, 하원이면 수업중)을 먼저 보고, 그래도 여럿이면 고르기
  const can = hits.filter(s => { const r = D.att[s.id]; return o.out ? (r && r.st !== '결석' && !r.out && r.logged) : (!r && !D.reqs[s.id]); });
  const pool = can.length ? can : hits;
  if (can.length === 1) return confirmOne(can[0], o.out); // 처리할 수 있는 학생이면 이름 확인
  if (pool.length === 1) return record(pool[0], o.out); // 이미 등원·하원했거나 기록 전이면 바로 안내
  V.ov = { t: 'pick', out: o.out, list: pool.sort((a, b) => a.name.localeCompare(b.name, 'ko')) }; render(); idle();
}
document.addEventListener('click', async e => {
  const el = e.target.closest('[data-a]'); if (!el || V.busy) return;
  const a = el.dataset.a;
  if (a === 'fs') { try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); } catch (x) { } return; }
  if (a === 'cancel') { clearTimeout(V.timer); V.ov = null; return render(); }
  if (a === 'reload') { el.textContent = '불러오는 중…'; return hardReload(); }
  if (a === 'start') { V.ov = { t: 'pin', out: el.dataset.v === 'out', code: '' }; render(); return idle(); }
  if (a === 'k' && V.ov && V.ov.t === 'pin') {
    const o = V.ov; o.msg = '';
    if (el.dataset.v === 'del') o.code = o.code.slice(0, -1); else if (o.code.length < 4) o.code += el.dataset.v;
    pinPaint(); idle(); if (o.code.length === 4) setTimeout(() => { if (V.ov === o && o.code.length === 4) submit(); }, 150); return;
  }
  if (a === 'confok' && V.ov && V.ov.t === 'conf') { clearTimeout(V.timer); const s = D.students.find(x => x.id === V.ov.sid); if (s) return record(s, V.ov.out); }
  if (a === 'confno' && V.ov && V.ov.t === 'conf') { clearTimeout(V.timer); V.ov = { t: 'pin', out: V.ov.out, code: '', msg: '번호를 다시 입력해 주세요' }; render(); return idle(); }
  if (a === 'pick' && V.ov && V.ov.t === 'pick') { const s = D.students.find(x => x.id === el.dataset.id); if (s) return record(s, V.ov.out); }
});

/* ---------- 화면 꺼짐 방지·연결 상태 ---------- */
let lock = null;
async function keepAwake() { try { if ('wakeLock' in navigator && document.visibilityState === 'visible' && !lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } } catch (e) { } }
document.addEventListener('visibilitychange', keepAwake); document.addEventListener('click', keepAwake, { once: true }); keepAwake();
window.addEventListener('online', () => { V.online = true; render(); });
window.addEventListener('offline', () => { V.online = false; render(); });
// 새 버전 확인: 서버의 kiosk.js 버전이 지금과 다르면 최신 파일로 다시 열기 (3분마다, 입력 중이 아닐 때)
async function serverVer() { try { const t = await fetch('./kiosk.js?t=' + Date.now(), { cache: 'no-store' }).then(r => r.text()); const m = /KIOSK_VERSION = '([^']+)'/.exec(t); return m && m[1]; } catch (e) { return null; } }
async function hardReload() {
  try { const r = await navigator.serviceWorker?.getRegistration('./kiosk.html'); await r?.update(); } catch (x) { }
  // 브라우저에 저장된 예전 파일을 건너뛰도록 모듈 파일들을 한 번 새로 받아 둔 뒤 다시 열기
  try { await Promise.all(['./kiosk.js', './push.js', './sched.js', './firebase-config.js', './kiosk.html'].map(f => fetch(f, { cache: 'reload' }))); } catch (x) { }
  location.reload();
}
// 같은 새 버전으로는 30분에 한 번만 다시 열어요 (서버 쪽 파일이 늦게 바뀌어 계속 새로고침되는 것 방지)
function tryUpdate(v) {
  if (!v || v === KIOSK_VERSION || V.ov) return;
  let last = {}; try { last = JSON.parse(localStorage.getItem('tmm-kiosk-upd') || '{}'); } catch (e) { }
  if (last.v === v && Date.now() - last.at < 30 * 6e4) return;
  try { localStorage.setItem('tmm-kiosk-upd', JSON.stringify({ v, at: Date.now() })); } catch (e) { }
  hardReload();
}
setInterval(async () => { if (V.ov || document.visibilityState !== 'visible') return; tryUpdate(await serverVer()); }, 180000);
setTimeout(async () => tryUpdate(await serverVer()), 4000);
// 혹시 몰라 하루 한 번(새벽 4시쯤) 새로고침 → 새 버전 반영
setInterval(() => { const d = new Date(); if (d.getHours() === 4 && d.getMinutes() < 5 && !V.ov && navigator.onLine) location.reload(); }, 240000);
try { if ('serviceWorker' in navigator) navigator.serviceWorker.register('./kiosk-sw.js', { scope: './kiosk.html' }).catch(() => { }); } catch (e) { }
window.__kiosk = { D, V, signOut: () => signOut(auth) };
