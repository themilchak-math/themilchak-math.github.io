// 더밀착수학 PC 관리자 페이지 (원장님 전용) - 폰 앱(app.js)과 같은 Firebase 데이터를 씀
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getFirestore, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, addDoc, collection, query, where, onSnapshot, writeBatch, arrayUnion, arrayRemove, deleteField } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { firebaseConfig } from './firebase-config.js';
import { SUBJS, CUR, BY_SUBJ, GROUPS, subjOf, defCourse, courseLabel, lessonSummary, ACT, ACT_UNITS, isAct } from './subjects.js';
import { pushState, enablePush, sendPush, pushErrorText, announceUpdate, syncTeacherSubs, remindLater, remindCancel, syncOwnerSub } from './push.js';
import { syncSched } from './sched.js';
import { createTyping, TYPING_CSS, typingHtml } from './typing.js';
import { isMealDay, mealPeople, mealDone, mealAte, saveMeal, mealCardHtml } from './meal.js';
import { CLASSES } from './forms.js';
import { enrollLead as enrollFromLead, adoptForms } from './enroll.js';
import { LEAD_SRC, LEAD_ST, LEAD_REACT, stLabel, leadPhone, leadTodo, leadSummary } from './leads.js';
import { callOpen, hh, callsHtml, scheduleRemind, cancelRemind } from './calls.js';
import { nvGroups, addNv, delNv, editNv, NV_MAX } from './absplan.js';
import { nextWeekdays, syncDinner } from './dinner.js';
import { runAlerts } from './alerts.js';
import { TEST_KINDS, RANGE_TAGS, testData, testsHtml, testText, testsNotice, reData, retriesOf, numPick, scoreOf } from './tests.js';
const TSUBJS = SUBJS.filter(x => x !== ACT);
import { readXlsx, writeXlsx, xlDate, download } from './xlsx.js';
import { buildItems, calHtml } from './calendar.js';
import { CATS, catOf, catLabel, catPush, freshToken, uploadFile, deleteFiles, storageUsage, fmtSize, filesHtml, lightbox, toLabel, TO_OPTS, parseTo, pushKeys, okLink, BOARD_CSS, MSG_MAX_FILES, msgAutoText, msgQueueHtml, msgFilesHtml, MSG_FILE_CSS } from './board.js';
import { billYm, ymPrev, computeBills, writeBills } from './bills.js';
import { bankInit, pBank, bankTok, bankLoadKey } from './bank.js';
import { drillInit, pDrill } from './drill.js';
import { clearHwPhotos, hwPhotosHtml, syncHwReminders, cleanHwOrphans, HW_GRADES, resText, resHtml, hwStats, hwStatsHtml } from './hwphoto.js';
{ const st = document.createElement('style'); st.textContent = BOARD_CSS + MSG_FILE_CSS + TYPING_CSS + '.msg.deld,.m.deld{border:1.5px dashed #f0a3a5!important;background:#fff7f7!important;color:#6b6f86!important}.delt{display:block;font-size:11px;color:#e5484d;font-weight:700;margin-bottom:3px}' + '#bF .bq{list-style:none;padding:0;margin:6px 0;display:flex;flex-direction:column;gap:4px}#bF .bq li{display:flex;gap:6px;align-items:center;padding:6px 10px;border:1px solid var(--line);border-radius:8px}#bF .bq li span.n{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#bF.drag{outline:3px dashed var(--pri);outline-offset:6px}.notice p{white-space:pre-wrap}'; document.head.appendChild(st); }

const ADMIN_VERSION = '2.81.2';
const fb = initializeApp(firebaseConfig);
const auth = getAuth(fb);
const db = getFirestore(fb);
const MAIL = '@themilchak-math.app';

/* ---------- 도우미 ---------- */
const pad = n => String(n).padStart(2, '0');
const ds = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
// 하루의 경계 = 새벽 3시 (새벽 3시 전 하원은 전날 등원에 대한 하원)
const DAY_CUT = 3;
const off = k => { const d = new Date(Date.now() - DAY_CUT * 36e5); d.setDate(d.getDate() + k); return ds(d); };
const lateLabel = t => t && t < '0' + DAY_CUT + ':00' ? '새벽 ' + t : t;
const tMin = t => { if (!t) return 0; const [h, m] = t.split(':').map(Number); return (h < DAY_CUT ? h + 24 : h) * 60 + m; };
const TODAY = off(0);
const WD = '일월화수목금토';
const fmtD = s => { const d = new Date(s + 'T00:00'); return (d.getMonth() + 1) + '/' + d.getDate() + ' (' + WD[d.getDay()] + ')'; };
const hm = () => { const d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
const stamp = () => ds(new Date()) + ' ' + hm();
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const digits = x => String(x || '').replace(/\D/g, '');
const fmtP = d => d && d.length === 11 ? d.slice(0, 3) + '-' + d.slice(3, 7) + '-' + d.slice(7) : d && d.length === 10 ? d.slice(0, 3) + '-' + d.slice(3, 6) + '-' + d.slice(6) : (d || '');
const hyP = v => { const d = String(v || '').replace(/\D/g, '').slice(0, 11); return d.length < 4 ? d : d.length < 8 ? d.slice(0, 3) + '-' + d.slice(3) : d.length < 11 ? d.slice(0, 3) + '-' + d.slice(3, 7) + '-' + d.slice(7) : fmtP(d); };
const isTelInput = t => t && t.tagName === 'INPUT' && /^(p_|lP$|sfP$)|_p_/.test(t.id || '');
const now = () => Date.now();
const ST = ['출석', '지각', '결석'];
const REL = { student: '학생', father: '아버님', mother: '어머님' };
const GRADES = ['초4', '초5', '초6', '중1', '중2', '중3', '고1', '고2', '고3'];
const DEF_COURSE = { 초4: '중1-1', 초5: '중1-1', 초6: '중1-1', 중1: '중1-2', 중2: '중2-2', 중3: '중3-2', 고1: '공통수학2', 고2: '대수', 고3: '미적분Ⅰ' };
const COURSES = Object.keys(BY_SUBJ['수학']);
const PCT = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];

/* ---------- 상태 ---------- */
const D = { tests: [], leads: [], sched: null, calls: [], students: [], att: {}, threads: {}, hw: [], logs: [], notices: [], req: [], members: [], exams: [], staff: [], abs: [], extra: {}, apply: [], forms: {}, fin: {}, finSet: null, sinfo: {}, cfg: null };
const V = { screen: 'loading', page: 'dash', msg: '', busy: false, calM: TODAY.slice(0, 7), chat: null, hwF: 'all', modal: null, bulk: null, toast: '' };
const app = document.getElementById('app');
const docs = s => s.docs.map(d => ({ id: d.id, ...d.data() }));
const stu = id => D.students.find(s => s.id === id);
const active = () => D.students.filter(s => !s.left);
const thread = k => D.threads[k] || [];
// 형제: 같은 학부모 번호로 연결된 학생들 → 학부모 대화는 하나로 묶어 "홍길동/길순 학부모님"
const famSids = sid => { const ph = new Set(D.members.filter(m => m.sid === sid && m.rel !== 'student' && m.phone).map(m => m.phone)); const l = [...new Set([sid, ...D.members.filter(m => m.rel !== 'student' && ph.has(m.phone)).map(m => m.sid)])].filter(x => stu(x)); return l.sort((a, b) => stu(a).name.localeCompare(stu(b).name, 'ko')); };
const famLabel = (sid, suf) => { suf = ' ' + (suf || '학부모님'); const l = famSids(sid).map(x => stu(x).name); if (l.length < 2) return (l[0] || (stu(sid) || {}).name || '') + suf; return l[0] + '/' + l.slice(1).map(n => n[0] === l[0][0] ? n.slice(1) : n).join('/') + suf; };
// 대화: 아버님·어머님 각자 따로(|father, |mother). |parent 는 자동 알림 공용함 → 두 분 대화에 모두 보여요
const PREL = ['father', 'mother'];
const famKeys = k => { const [sid, r] = k.split('|'); return PREL.includes(r) ? famSids(sid).flatMap(x => [x + '|' + r, x + '|parent']) : r === 'parent' ? famSids(sid).map(x => x + '|parent') : [k]; };
// 대화방은 앱에 가입(승인 대기 포함)한 사람만. 미가입·차단은 목록에서 빼요
const joined = m => m && m.uid && (m.st === 'ok' || m.st === 'pending');
const parKeys = sid => { const f = famSids(sid); return PREL.filter(r => D.members.some(m => f.includes(m.sid) && m.rel === r && joined(m))).map(r => sid + '|' + r); };
const stuKey = sid => joined(D.members.find(m => m.sid === sid && m.rel === 'student')) ? [sid + '|student'] : [];
const fthread = k => famKeys(k).flatMap(x => thread(x)).sort((a, b) => (a.ts || 0) - (b.ts || 0));
const mPending = () => D.members.filter(m => m.st === 'pending');
const pending = () => D.req.filter(q => q.st === 'pending' && q.date === TODAY);
const mLabel = m => { const s = stu(m.sid); return (s ? s.name : (m.name || '')) + ' ' + REL[m.rel]; };
const memberOf = (sid, rel) => D.members.find(m => m.sid === sid && m.rel === rel);
const sortLogs = l => [...l].sort((a, b) => (a.date + (a.ts || 0)) < (b.date + (b.ts || 0)) ? -1 : 1);
const lastOf = (sid, course, unit) => sortLogs(D.logs.filter(l => l.sid === sid && l.course === course && l.unit === unit)).pop();
const latest = sid => sortLogs(D.logs.filter(l => l.sid === sid && !isAct(l))).pop();
const latestIn = (sid, sj) => sortLogs(D.logs.filter(l => l.sid === sid && subjOf(l) === sj)).pop();
const courseOpts = (sj, cur) => GROUPS[sj].map(([g, cs]) => '<optgroup label="' + g + '">' + cs.map(c => opt(c, cur)).join('') + '</optgroup>').join('');
const unitsOf = (sid, course) => { const base = CUR[course] || []; const extra = [...new Set(D.logs.filter(l => l.sid === sid && l.course === course && !base.includes(l.unit) && !RANGE_TAGS.includes(l.unit)).map(l => l.unit).filter(Boolean))]; return base.concat(extra); };
// 고르는 목록용: 맨 앞에 중간고사·기말고사 범위 (진도율 계산엔 안 넣어요)
const unitPick = (sid, course) => course === ACT ? unitsOf(sid, course) : RANGE_TAGS.concat(unitsOf(sid, course));
const unreadAll = () => Object.values(D.threads).reduce((a, t) => a + t.filter(m => m.f === 'o' && !m.r).length, 0);
const TNAME = () => V.staff && V.staff.name ? V.staff.name + ' 부원장님' : ((D.cfg && D.cfg.teacher) ? D.cfg.teacher + ' 원장님' : '원장님');
const isOwnerMe = () => !!(D.cfg && auth.currentUser && D.cfg.owner === auth.currentUser.uid);
const APP_URL = 'https://themilchak-math.github.io';
const isIOSdev = () => /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
// 안내가 필요한 사람: 아직 가입 안 함(가입 안내) 또는 가입했지만 알림을 안 켬(알림 안내)
const needsInvite = m => m && m.phone && (m.st === 'none' || pushOn(m) === false);
function pushText(m) {
  const s = stu(m.sid); const nm = s ? s.name : (m.name || '');
  const who = m.rel === 'student' ? nm + ' 학생' : nm + ' ' + REL[m.rel];
  const tn = (D.cfg && D.cfg.teacher) || '';
  return '[더밀착수학] 안녕하세요, ' + who + '. ' + (tn ? '더밀착수학 ' + tn + ' 원장' : '더밀착수학') + '입니다.\n앱 가입은 잘 되어 있는데 아직 알림이 꺼져 있어요. ' + (m.rel === 'student' ? '숙제·공지' : '등원·하원, 수업 기록, 공지') + ' 소식을 바로 받으시려면 알림을 켜 주세요.\n\n'
    + '1) 더밀착수학 앱을 열고 첫 화면의 [알림 받기]를 눌러 주세요.\n2) "알림을 허용할까요?" 창이 뜨면 [허용]을 눌러 주세요.\n\n'
    + '앱이 안 보이시면 설치 안내를 다시 봐 주세요 → ' + APP_URL + '/install.html';
}
function inviteText(m) {
  if (m.st === 'ok') return pushText(m);
  const s = stu(m.sid); const nm = s ? s.name : (m.name || '');
  const who = m.rel === 'student' ? nm + ' 학생' : nm + ' ' + REL[m.rel];
  const tn = (D.cfg && D.cfg.teacher) || '';
  return '[더밀착수학] 안녕하세요, ' + who + '. ' + (tn ? '더밀착수학 ' + tn + ' 원장' : '더밀착수학') + '입니다.\n' + (m.rel === 'student' ? '출결·숙제·수업 기록' : '출결·수업 기록·숙제·공지') + '을 확인하는 교습소 앱 안내드려요.\n\n'
    + '▶ 설치 안내 (아이폰·갤럭시 따로 정리돼 있어요)\n' + APP_URL + '/install.html\n\n'
    + '가입할 때 이 번호(' + fmtP(m.phone) + ')와 원하는 비밀번호를 넣고, 문자로 오는 인증번호 6자리를 입력해 주세요. 인증하면 바로 이용할 수 있어요.\n'
    + '설치 후 앱에서 [알림 받기]를 꼭 눌러 주세요.';
}
const shortInvite = m => '[더밀착수학] ' + mLabel(m) + ' 앱 안내\n설치: https://themilchak-math.github.io/install.html\n가입 번호: ' + fmtP(m.phone) + ' (가입할 때 문자 인증 · 비밀번호는 원하는 걸로)';
const KAKAO_JS_KEY = '1a4da179bbea2afbb606a5d77bf4caf4';
function kakaoReady() {
  if (window.Kakao && Kakao.isInitialized && Kakao.isInitialized()) return Promise.resolve(true);
  return new Promise(res => {
    const go = () => { try { if (!Kakao.isInitialized()) Kakao.init(KAKAO_JS_KEY); res(true); } catch (e) { res(false); } };
    if (window.Kakao) return go();
    const sc = document.createElement('script'); sc.src = 'https://t1.kakaocdn.net/kakao_js_sdk/2.7.4/kakao.min.js'; sc.crossOrigin = 'anonymous';
    sc.onload = go; sc.onerror = () => res(false); document.head.appendChild(sc);
  });
}
async function kakaoInvite(m) {
  if (!(await kakaoReady())) return toast('카카오톡 공유를 불러오지 못했어요. [문구 복사]를 써 주세요');
  const inst = APP_URL + '/install.html';
  if (m.st === 'ok') try {
    return Kakao.Share.sendDefault({ objectType: 'feed',
      content: { title: '[더밀착수학] ' + mLabel(m) + ' 알림을 켜 주세요', description: '앱 첫 화면의 [알림 받기]를 누르고 [허용]을 눌러 주세요. 등원·하원·공지 소식을 바로 받을 수 있어요.',
        imageUrl: APP_URL + '/icon-512.png?v=2', imageWidth: 512, imageHeight: 512, link: { mobileWebUrl: APP_URL + '/', webUrl: APP_URL + '/' } },
      buttons: [{ title: '앱 열기', link: { mobileWebUrl: APP_URL + '/', webUrl: APP_URL + '/' } }] });
  } catch (e) { return toast('카카오톡 공유를 열지 못했어요: ' + (e.message || e)); }
  try {
    Kakao.Share.sendDefault({ objectType: 'feed',
      content: { title: '[더밀착수학] ' + mLabel(m) + ' 앱 설치 안내', description: '가입 번호: ' + fmtP(m.phone) + ' (비밀번호는 원하는 걸로, 가입할 때 문자 인증) · 설치 후 [알림 받기]를 꼭 눌러 주세요',
        imageUrl: APP_URL + '/icon-512.png?v=2', imageWidth: 512, imageHeight: 512, link: { mobileWebUrl: inst, webUrl: inst } },
      buttons: [{ title: '설치 안내 보기', link: { mobileWebUrl: inst, webUrl: inst } }] });
  } catch (e) { toast('카카오톡 공유를 열지 못했어요: ' + (e.message || e)); }
}
const smsHref = (m) => 'sms:' + m.phone + (isIOSdev() ? '&' : '?') + 'body=' + encodeURIComponent(inviteText(m));
const thOf = (sid, rel) => sid + '|' + (rel === 'student' ? 'student' : 'parent');
const thsOf = (sid, rel) => rel === 'student' ? [sid + '|student'] : [sid + '|parent', sid + '|' + rel];

/* ---------- 화면 조각 ---------- */
// 미등원 안내: 오늘 이미 보냈으면 보낸 시각
const noshowAt = sid => { const m = [sid + '|parent', sid + '|mother', sid + '|father'].flatMap(k => thread(k)).sort((a, b) => (a.ts || 0) - (b.ts || 0)).filter(x => /^\[미등원 안내\]/.test(x.t || '') && (x.at || '').startsWith(TODAY)).pop(); return m ? (m.at || '').slice(11, 16) : ''; };
const noshowTxt = s => '[미등원 안내] ' + s.name + ' 학생이 아직 등원하지 않았어요. 혹시 늦거나 못 오게 되면 원장님께 알려 주세요.';
const noshowBtn = (x, day) => day !== TODAY ? '' : (noshowAt(x.id) ? ' <span class="chip ok" title="부모님께 미등원 안내를 보냈어요">안내 ' + noshowAt(x.id) + '</span>' : ' <button class="btn xs ghost" data-a="noshow" data-id="' + x.id + '">미등원 안내</button>');
const chip = (t, c) => '<span class="chip ' + (c || '') + '">' + esc(t) + '</span>';
const isIn = r => !!r && r.st !== '결석';
const attChip = a => !a ? chip('미등원') : a.st === '결석' ? chip('결석', 'bad') : chip('등원' + (a.at ? ' ' + a.at : ''), 'ok') + (a.out ? ' ' + chip('하원 ' + lateLabel(a.out), 'pri') : '') + (a.self ? ' ' + chip('자습') : '');
// 알림 켬 여부: push/{학생id|관계}에 기기가 있으면 켬. 아버님·어머님 방이 나뉘기 전 '학생id|parent'에만 등록된 기기도 켬으로 봐요
const pushOn = m => {
  if (!D.push || !m || m.st !== 'ok' || !m.sid) return null;
  if ((D.push[m.sid + '|' + m.rel] || []).length) return true;
  if (m.rel === 'student') return false;
  const known = new Set([...(D.push[m.sid + '|father'] || []), ...(D.push[m.sid + '|mother'] || [])]);
  return (D.push[m.sid + '|parent'] || []).some(e => !known.has(e));
};
const pushMark = m => { const o = pushOn(m); return o === true ? ' <span title="알림 켜짐">🔔</span>' : o === false ? ' ' + chip('🔕 알림 꺼짐', 'warn') : ''; };
const memChip = m => !m ? '<span class="sub">번호 없음</span>' : m.st === 'ok' ? chip('연결됨', 'ok') + pushMark(m) : m.st === 'pending' ? chip('승인 대기', 'warn') : m.st === 'block' ? chip('차단', 'bad') : chip('미가입');
const hwChip = h => h.st === 'checked' ? chip('확인 완료' + (h.direct ? ' · 직접 제출' : ''), 'ok') : h.st === 'done' ? chip('확인 중' + ((h.photos || []).length ? ' · 사진 ' + h.photos.length + '장' : ''), 'pri') : h.redo ? chip('다시 제출', 'bad') : h.due < TODAY ? chip('기한 지남', 'bad') : chip('진행 중', 'warn');

const absOf = (sid, d) => D.abs.find(x => x.sid === sid && x.date === d);
const clsChip = (r, e, ab) => r && r.st === '결석' ? chip('결석', 'bad') : r && r.out ? chip('완료', 'pri') : r ? chip('수업중', 'ok') : ab ? chip(ab.grp ? '미등원 일정' : '결석 통보', 'bad') : e ? chip('예정', 'warn') : chip('없음');

const NAV0 = [['dash', '대시보드'], ['att', '출결'], ['log', '수업 기록'], ['hw', '숙제'], ['msg', '메시지'], ['students', '학생 관리'], ['lead', '진단·상담'], ['fin', '정산'], ['exam', '일정 등록'], ['notice', '소식'], ['staff', '부원장'], ['drill', '문제 출제'], ['bank', '문제은행'], ['set', '설정']];
const NAV_DAILY = ['dash', 'att', 'log', 'hw', 'msg']; // 매일 쓰는 메뉴 · 나머지는 '관리'
const tip = t => ' <span class="tip" title="' + esc(t) + '">i</span>';
const bkDue = () => { const lb = (D.cfg && D.cfg.lastBackup) || ''; return !(lb && lb >= off(-30)); };
const STAFF_PAGES = ['dash', 'att', 'log', 'hw', 'lead', 'notice', 'msg']; // 부원장이 쓸 수 있는 메뉴
const navList = () => NAV0.filter(([k]) => isOwnerMe() || STAFF_PAGES.includes(k));
// 폰으로 열었을 때: 위에는 지금 화면 이름 + [☰ 전체 메뉴], 아래에는 자주 쓰는 4개 탭 (PC 화면에선 안 보여요)
const ICO = { dash: '🏠', att: '✅', log: '📝', hw: '📚', msg: '💬', students: '👥', lead: '🔎', fin: '💳', exam: '📅', notice: '📢', staff: '🧑‍🏫', drill: '✏️', bank: '🗂️', set: '⚙️' };
function mobileBars() {
  const L = navList(); const nm = (L.find(([k]) => k === V.page) || ['', '대시보드'])[1];
  const bot = (isOwnerMe() ? ['dash', 'att', 'lead', 'fin'] : ['dash', 'att', 'lead', 'msg']).filter(k => L.some(([x]) => x === k));
  const lab = k => ({ dash: '홈', att: '출결', lead: '진단', fin: '정산', msg: '메시지' }[k]);
  const menu = V.mMenu ? '<div class="mmenu" data-a="mMenu"><div class="mm" data-a="noop"><div class="mmh"><b>전체 메뉴</b><button data-a="mMenu">닫기 ✕</button></div>' +
    [['매일', L.filter(([k]) => NAV_DAILY.includes(k))], ['관리', L.filter(([k]) => !NAV_DAILY.includes(k))]].map(([g, arr]) => '<div class="mmg">' + g + '</div><div class="mmgrid">' + arr.map(([k, l]) => '<button data-a="go" data-v="' + k + '" class="' + (V.page === k ? 'on' : '') + '"><span>' + (ICO[k] || '•') + '</span>' + l + navBadge(k) + '</button>').join('') + '</div>').join('') +
    '<div class="mmf"><button data-a="appUpd">⟳ ' + (V.newVer ? '새 버전 v' + esc(V.newVer) : '업데이트') + '</button><a href="./" target="_blank">📱 폰 앱</a><button data-a="logout">로그아웃</button><span>관리자 v' + ADMIN_VERSION + '</span></div></div></div>' : '';
  return '<div class="mtop"><b>' + esc(nm) + '</b><button data-a="mMenu" class="mmb">☰ 전체 메뉴' + (V.newVer ? ' <i class="nb">N</i>' : '') + '</button></div>' +
    '<nav class="mbot">' + bot.map(k => '<button data-a="go" data-v="' + k + '" class="' + (V.page === k ? 'on' : '') + '"><span>' + ICO[k] + '</span>' + lab(k) + navBadge(k) + '</button>').join('') + '<button data-a="mMenu" class="' + (V.mMenu ? 'on' : '') + '"><span>☰</span>전체</button></nav>' + menu;
}
function navBadge(k) {
  const n = k === 'dash' ? mPending().length + pending().length + D.apply.length : k === 'students' ? mPending().length + D.apply.length : k === 'msg' ? unreadAll() : k === 'hw' ? D.hw.filter(h => h.st === 'done').length : k === 'staff' ? D.staff.filter(x => x.st === 'pending').length : k === 'lead' ? leadTodo(D.leads, TODAY, off(1)).n : k === 'school' ? active().filter(s => !s.school).length : k === 'set' ? (isOwnerMe() && bkDue() ? 1 : 0) : 0;
  return n ? '<span class="badge">' + n + '</span>' : '';
}

function joinRows() {
  const l = mPending(); if (!l.length) return '<p class="empty">가입 승인 대기가 없어요</p>';
  return '<table><tbody>' + l.map(m => '<tr><td><b>' + esc(mLabel(m)) + '</b></td><td>' + esc(fmtP(m.phone)) + '</td><td class="sub">' + esc(m.at || '') + ' 요청</td><td class="r"><button class="btn sm ghost" data-a="mRej" data-id="' + m.id + '">거절</button> <button class="btn sm" data-a="mOk" data-id="' + m.id + '">승인</button></td></tr>').join('') + '</tbody></table>';
}
function reqRows() {
  const l = pending(); if (!l.length) return '<p class="empty">승인 대기 중인 등원 요청이 없어요</p>';
  return '<table><tbody>' + l.map(q => { const s = stu(q.sid) || { name: '?' }; return '<tr><td><b>' + esc(s.name) + '</b></td><td>' + esc(q.at) + ' 등원 요청' + (q.by === 'kiosk' ? ' <span class="sub">· 출결 태블릿 · 수업 예정 아닌 날</span>' : '') + '</td><td class="r"><button class="btn sm ghost" data-a="rej" data-id="' + q.id + '">거절</button> <button class="btn sm" data-a="ok" data-id="' + q.id + '">승인</button></td></tr>'; }).join('') + '</tbody></table>';
}

// 정산 메뉴의 등원 요일(이번 달)로 오늘 올 학생 계산. 정산 자료가 없으면 null
// 저녁 식사 시간 알림용: 앞으로 2주 월~금 중 등원 예정 학생이 있는 날과 인원 (정산 요일 − 미등원·결석 통보 + 보충)
function dinnerDays() {
  const months = Object.keys(D.fin || {}).filter(k => ((D.fin[k] || {}).rows || []).length).sort(); const map = {};
  nextWeekdays(TODAY, 14).forEach(d => {
    let reg = expectedToday(d);
    if (reg === null && months.length) { const m = D.fin[months[months.length - 1]]; const w = new Date(d + 'T00:00').getDay(); reg = D.exams.some(e => evKind(e) === 'off' && onDay(e, d)) ? [] : active().filter(s => (m.rows || []).some(r => (r.sid === s.id || (!r.sid && r.name === s.name)) && (r.d || [])[w - 1])).map(s => s.id); }
    const ids = new Set([...(reg || []), ...(((D.extra[d] || {}).sids) || []).filter(id => stu(id))]);
    D.abs.filter(x => x.date === d).forEach(x => ids.delete(x.sid));
    if (ids.size) map[d] = ids.size;
  });
  return map;
}

function expectedToday(day) {
  day = day || TODAY;
  if (D.exams.some(e => evKind(e) === 'off' && onDay(e, day))) return [];
  const w = new Date(day + 'T00:00').getDay(); const m = (D.fin || {})[ymOf(day)]; if (!m || !(m.rows || []).length) return null;
  if (w === 0) return [];
  return active().filter(s => (m.rows || []).some(r => (r.sid === s.id || (!r.sid && r.name === s.name)) && (r.d || [])[w - 1])).map(s => s.id);
}
function absSection() {
  const l = D.abs.filter(x => x.date >= TODAY && !x.ok).sort((x, y) => x.date < y.date ? -1 : x.date > y.date ? 1 : 0); if (!l.length) return '';
  const n = l.filter(x => !x.ok).length;
  return '<section class="card' + (n ? ' hl' : '') + '"><h2>결석 통보 <span class="sub">학부모님이 미리 알린 결석' + (n ? ' · 확인 안 한 ' + n + '건' : '') + '</span></h2><table><tbody>' + l.map(x => { const s = stu(x.sid) || { name: '?' }; return '<tr><td><b>' + esc(s.name) + '</b></td><td>' + fmtD(x.date) + (x.date === TODAY ? ' ' + chip('오늘', 'bad') : '') + '</td><td>' + esc(x.reason) + '</td><td class="sub">' + esc(x.who || '') + '</td><td class="r">' + (x.ok ? chip('확인함', 'ok') : '<button class="btn sm" data-a="absOk" data-id="' + x.id + '">확인</button>') + '</td></tr>'; }).join('') + '</tbody></table></section>';
}
// 대시보드 기본 날짜: 영업일(새벽 3시 기준). 단, 자정이 지났고 그날 등원한 학생이 모두 하원했으면 달력상 오늘로
function dashDefault() {
  const biz = off(0), cal = ds(new Date()); if (cal === biz) return biz;
  const rs = Object.values(D.att[biz] || {}).filter(r => r.st !== '결석');
  return rs.every(r => r.out) ? cal : biz;
}
const curDay = () => V.dashD || dashDefault();
function dayBar(day, isT) {
  return '<div class="bar"><button class="btn sm ghost" data-a="dashM" data-v="-1">‹ 전날</button><input type="date" id="dashD" value="' + day + '" style="width:auto"><button class="btn sm ghost" data-a="dashM" data-v="1">다음날 ›</button>' + (V.dashD ? '<button class="btn sm" data-a="dashT">오늘로</button>' : '') + (!V.dashD && day !== off(0) ? '<span class="sub">모두 하원해서 다음 날로 넘어왔어요</span>' : !isT ? '<span class="sub">' + (day < off(0) ? '지난 날짜' : '앞 날짜') + '를 보고 있어요</span>' : '') + '</div>';
}
// 할 일 제목 옆 요약: 각 항목 제목(첫 h2/h3)을 모아 한 줄로 · 예) 아직 안 온 학생 4명 · 확인할 숙제 2
const todoSum = l => l.map(h => { const m = /<h[23][^>]*>([\s\S]*?)<\/h[23]>/.exec(h) || /<b>([^<]*)<\/b>/.exec(h); if (!m) return ''; const t = m[1].replace(/<span class="sub">[\s\S]*?<\/span>|<small[^>]*>/g, x => x.startsWith('<small') ? ' ' : '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(); return t.replace(/^[^\p{L}\p{N}]+/u, ''); }).filter(Boolean).join(' · ');
function pDash() {
  let exAddHtml = '';
  const day = curDay(); const isT = day === off(0) || day === ds(new Date()); const dayLbl = isT ? '오늘' : fmtD(day);
  const a = D.att[day] || {}; const st = active(); const exB = expectedToday(day); const ex = ((D.extra[day] || {}).sids || []).filter(id => st.some(x => x.id === id) && !(exB || []).includes(id)); const exSet = new Set(ex); const exp0 = exB || ex.length ? [...(exB || []), ...ex] : null; const absT = new Set(D.abs.filter(x => x.date === day).map(x => x.sid));
  const exp = exp0 ? exp0.filter(id => !absT.has(id) || a[id]) : null; const expSet = new Set(exp || []); const absN = exp0 ? exp0.filter(id => absT.has(id) && !a[id]).length : 0;
  const isIn = s => a[s.id] && a[s.id].st !== '결석';
  const present = st.filter(isIn).length; const expIn = exp ? st.filter(s => expSet.has(s.id) && isIn(s)).length : 0;
  const notYet = exp ? [...st.filter(s => expSet.has(s.id) && !exSet.has(s.id) && !a[s.id]), ...ex.map(id => stu(id)).filter(s => s && expSet.has(s.id) && !a[s.id])] : [];
  const toCheck = D.hw.filter(h => h.st === 'done');
  // 미완료: 기한과 상관없이 아직 안 낸 숙제 (재원생만)
  const hwOpen = D.hw.filter(h => h.st === 'todo' && stu(h.sid) && !stu(h.sid).left), hwLate = hwOpen.filter(h => h.due < TODAY).length;
  const noOut = st.filter(isIn).filter(s => !a[s.id].out).length; const past = day < off(0);
  const allOut = present > 0 && !notYet.length && (!noOut || past);
  const noClass = exp && !exp.length && !present; const offDay = D.exams.some(e => evKind(e) === 'off' && onDay(e, day));
  const kpi = !D.attLoaded ? '<div><b style="color:#8a8fa3">…</b><span>출결 불러오는 중</span></div>' : noClass ? '<div><b style="color:#8a8fa3">' + (offDay ? '🏖 휴무일' : '😴 수업 없는 날') + '</b><span>' + dayLbl + (offDay ? ' 교습소 전체 휴무' : ' 예정된 수업이 없어요') + '</span></div>' : allOut ? '<div><b style="color:#1a7f4b">✅ ' + dayLbl + ' 수업 종료</b><span>' + (noOut ? '등원 ' + present + '명 · <b style="display:inline;font:inherit;color:#e5484d">하원 기록 없음 ' + noOut + '명</b>' : '등원한 ' + present + '명 모두 하원했어요') + (absN ? ' · 결석 통보 ' + absN + '명' : '') + '</span></div>' : exp ? '<div><b>' + present + '/' + (exp.length + Math.max(0, present - expIn)) + '</b><span>' + dayLbl + ' 등원' + tip(WD[new Date(day + 'T00:00').getDay()] + '요일 예정 ' + exp.length + '명' + (ex.length ? ' · 보충 ' + ex.length + '명 포함' : '') + (absN ? ' · 결석 통보 ' + absN + '명 제외' : '') + (present > expIn ? ' · 예정 외 ' + (present - expIn) + '명 추가' : '')) + '</span></div>' : '<div><b>' + present + '/' + (st.length - st.filter(x => absT.has(x.id) && !a[x.id]).length) + '</b><span>' + dayLbl + ' 등원' + tip('정산에 등원 요일을 넣으면 예정 인원 기준으로 보여요' + (st.some(x => absT.has(x.id) && !a[x.id]) ? ' · 미등원·결석 통보 ' + st.filter(x => absT.has(x.id) && !a[x.id]).length + '명 제외' : '')) + '</span></div>';
  const rk = x => exSet.has(x.id) ? 2 : expSet.has(x.id) ? 3 : absT.has(x.id) ? 1 : 0; const order = exp ? [...st].sort((x, y) => (rk(y) - rk(x)) || (exSet.has(x.id) && exSet.has(y.id) ? ex.indexOf(x.id) - ex.indexOf(y.id) : x.name.localeCompare(y.name, 'ko'))) : st;
  const exAddSel = () => { const cand = st.filter(x => !expSet.has(x.id) && !(exB || []).includes(x.id) && !(a[x.id] && a[x.id].st !== '결석')); return cand.length ? '<span style="display:inline-flex;gap:6px;align-items:center;margin-left:10px;vertical-align:middle"><select id="exSel" style="width:auto;font-size:13px;padding:4px 8px"><option value="">보충 올 학생</option>' + cand.map(x => '<option value="' + x.id + '">' + esc(x.name) + ' (' + esc(x.grade) + ')</option>').join('') + '</select><button class="btn xs" data-a="exAdd">+ 보충 추가</button></span>' : ''; };
  // ① 할 일: 지금 처리할 것만 한 상자에 (없으면 한 줄)
  const todo = [purgeAlert(), leadDash(), (D.calls.filter(callOpen).length ? '<section class="card hl"><h2>📞 전화 상담 요청 ' + D.calls.filter(callOpen).length + '</h2>' + callsHtml(D.calls.filter(callOpen), { attr: 'data-a', sm: 'xs', esc, fmtD, fmtP }) + '</section>' : ''), (() => { const cand = st.filter(x => !expSet.has(x.id) && !(exB || []).includes(x.id) && !(a[x.id] && a[x.id].st !== '결석'));
      exAddHtml = cand.length ? '<span style="display:inline-flex;gap:6px;align-items:center;margin-left:10px;vertical-align:middle"><select id="exSel" style="width:auto;font-size:13px;padding:4px 8px"><option value="">보충 올 학생</option>' + cand.map(x => '<option value="' + x.id + '">' + esc(x.name) + ' (' + esc(x.grade) + ')</option>').join('') + '</select><button class="btn xs" data-a="exAdd">+ 보충 추가</button></span>' : '';
      if (!notYet.length) return ''; // 예정된 학생이 다 오면 숨김 (보충 추가는 아래 출결 제목 옆으로)
      exAddHtml = '';
      return '<section class="card' + (notYet.length ? ' hl' : '') + '"><h2>' + (day < off(0) ? '오지 않은 학생' : '아직 안 온 학생') + (notYet.length ? ' ' + notYet.length + '명' : '') + ' <span class="sub">' + dayLbl + ' 수업 예정' + (ex.length ? ' · 보충 ' + ex.length + '명' : '') + '</span></h2>' +
        '<p>' + (notYet.length ? (() => { const rg = notYet.filter(x => !exSet.has(x.id)), sp = notYet.filter(x => exSet.has(x.id)); return rg.map(x => '<b>' + esc(x.name) + '</b>' + noshowBtn(x, day)).join(' · ') + (sp.length ? (rg.length ? '<span style="margin:0 10px"></span>' : '') + chip('보충', 'pri') + ' ' + sp.map(x => '<b>' + esc(x.name) + '</b>' + noshowBtn(x, day) + ' <button class="btn xs ghost" data-a="exDel" data-id="' + x.id + '" title="보충 취소">×</button>').join(' · ') : ''); })() : '<span class="sub">' + (exp ? (D.exams.some(e => evKind(e) === 'off' && onDay(e, day)) ? '교습소 휴무일이에요' : '예정된 학생이 모두 왔어요') : '정산 메뉴에 등원 요일을 넣으면 예정 학생이 보여요') + '</span>') + '</p>' +
        (cand.length ? '<div class="bar" style="margin:10px 0 0"><select id="exSel" style="width:auto"><option value="">보충 올 학생 선택</option>' + cand.map(x => '<option value="' + x.id + '">' + esc(x.name) + ' (' + esc(x.grade) + ')</option>').join('') + '</select><button class="btn sm" data-a="exAdd">+ 보충 학생 추가</button></div>' : '') + '</section>'; })(), (isOwnerMe() && D.staff.some(x => x.st === 'pending') ? '<section class="card hl"><h2>부원장 가입 승인</h2><table><tbody>' + D.staff.filter(x => x.st === 'pending').map(x => '<tr><td><b>' + esc(x.name || '') + ' 부원장</b></td><td>' + esc(fmtP(x.phone)) + '</td><td class="r"><button class="btn sm ghost" data-a="stRej" data-id="' + x.id + '">거절</button> <button class="btn sm" data-a="stOk" data-id="' + x.id + '">승인</button></td></tr>').join('') + '</tbody></table></section>' : ''), (pending().length || mPending().length ? '<div class="grid2">' + (pending().length ? '<section class="card hl"><h2>등원 승인 대기</h2>' + reqRows() + '</section>' : '') + (mPending().length ? '<section class="card hl"><h2>가입 승인 대기</h2>' + joinRows() + '</section>' : '') + '</div>' : ''), (() => { const l = st.filter(s => a[s.id] && a[s.id].st !== '결석' && !a[s.id].out && D.logs.some(g => g.sid === s.id && g.date === day));
      // 수업 기록을 아직 안 올린 학생도 밤 9시가 넘으면(지난 날짜는 항상) 여기 같이 보여요 — 하원 처리 전에 수업 기록부터 (평가 결과가 있으면 수업 기록 칸에 미리 채워져 있어요)
      const late = day < off(0) || new Date().getHours() >= 21 || new Date().getHours() < 3;
      const l2 = late ? st.filter(s => a[s.id] && a[s.id].st !== '결석' && !a[s.id].out && !D.logs.some(g => g.sid === s.id && g.date === day)) : [];
      if (!l.length && !l2.length) return '';
      return '<section class="card hl"><h2>하원 체크 안 한 학생 ' + (l.length + l2.length) + '명</h2>' +
        (l.length ? '<p style="margin:0"><span class="sub">학습 기록 올림 →</span> ' + l.map(s => '<b>' + esc(s.name) + '</b> <span class="sub">등원 ' + esc(a[s.id].at || '') + '</span> <button class="btn xs" data-a="outNow" data-id="' + s.id + '" data-v="' + day + '">하원 처리</button>').join('<span style="margin:0 10px"></span>') + '</p>' : '') +
        (l2.length ? '<p style="margin:' + (l.length ? '10px' : '0') + ' 0 0"><span class="sub">수업 기록 아직 →</span> ' + l2.map(s => { const n = D.tests.filter(t => t.sid === s.id && t.date === day && !t.of).length; return '<b>' + esc(s.name) + '</b> <span class="sub">등원 ' + esc(a[s.id].at || '') + (n ? ' · 평가 ' + n + '건 입력됨' : '') + '</span>' + (day === off(0) ? ' <button class="btn xs ghost" data-a="fOut" data-id="' + s.id + '" title="자습만 하고 가는 학생: 하원 알림만 보내요">자습 하원</button>' : ''); }).join('<span style="margin:0 10px"></span>') + ' <button class="btn xs" data-a="go" data-v="log">수업 기록 쓰러 가기</button> <span class="sub">(저장하면 하원 처리 버튼이 생겨요 · 자습만 했으면 [자습 하원])</span></p>' : '') + '</section>'; })(),
    mealCardAdm(day), absSection(), applyCard(false),
    toCheck.length ? '<section class="card"><h2>확인할 숙제 ' + toCheck.length + '</h2>' + hwTable(toCheck) + '</section>' : '',
    bkAlert()].filter(Boolean);
  // ② 현황: 숫자 4칸 + 학생별 출결 한눈에 (자세한 수정은 출결 메뉴)
  const stTag = s => { const r = a[s.id], e = expSet.has(s.id), ab = absT.has(s.id) && !r ? absOf(s.id, day) : null; if (ab) return chip(ab.grp ? '미등원 일정' : '결석 통보', 'bad'); if (exSet.has(s.id) && !r) return chip('보충 예정', 'pri'); if (!r) return exp && !e ? '' : chip('미등원'); return attChip(r); };
  const stLog = s => D.logs.some(l => l.sid === s.id && l.date === day) ? '<span class="lgok" title="수업 기록 저장됨">기록 ✓</span>' : '';
  const board = order.filter(s => !exp || expSet.has(s.id) || a[s.id] || absT.has(s.id)).map(s => '<div class="sb1"><b>' + esc(s.name) + '</b>' + stTag(s) + stLog(s) + '</div>').join('');
  const rest = exp ? order.filter(s => !expSet.has(s.id) && !a[s.id] && !absT.has(s.id)).length : 0;
  return '<h1>' + esc(TNAME()) + '</h1>' + dayBar(day, isT) + (() => { const l = D.exams.filter(e => onDay(e, day)); return l.length ? '<section class="card' + (l.some(e => evKind(e) === 'off') ? ' hl' : '') + '"><h2>' + dayLbl + ' 일정</h2><p>' + l.map(e => kindChip(e) + ' <b>' + esc((evKind(e) !== 'off' && e.school ? e.school + ' ' : '') + e.title) + '</b>' + (e.memo ? ' <span class="sub">' + esc(e.memo) + '</span>' : '')).join(' &nbsp; ') + '</p></section>' : ''; })() +
    (todo.length ? '<section class="todo"><h2>할 일 <span class="cnt">' + todo.length + '</span><span class="tsum">' + esc(todoSum(todo)) + '</span></h2>' + todo.join('') + '</section>' : (D.attLoaded ? '<p class="todo0">✅ 지금 처리할 일이 없어요</p>' : '')) +
    '<div class="kpis">' + kpi + '<div><b>' + (mPending().length + pending().length) + '</b><span>승인 대기</span></div><div data-a="go" data-v="hw" style="cursor:pointer"><b>' + toCheck.length + '<small style="font-size:15px;font-weight:600;color:var(--sub);margin-left:8px">미완료 ' + hwOpen.length + '</small></b><span>확인할 숙제' + (hwLate ? ' · <b style="display:inline;font:inherit;color:var(--bad)">기한 지남 ' + hwLate + '</b>' : '') + '</span></div><div><b>' + unreadAll() + '</b><span>새 메시지</span></div></div>' +
    '<section class="card"><h2>' + dayLbl + ' 출결 <span class="sub">' + fmtD(day) + '</span>' + (notYet.length ? '' : exAddSel()) + '</h2><div class="sboard">' + (board || '<p class="empty">' + (exp ? '예정된 학생이 없어요' : '학생이 없어요') + '</p>') + '</div>' + (rest ? '<p class="sub" style="margin:8px 0 0">그 외 ' + rest + '명은 오늘 수업 예정이 아니에요</p>' : '') + '<div style="text-align:right;margin-top:10px"><button class="btn xs ghost" data-a="go" data-v="att">출결에서 자세히 ›</button></div></section>';
}

function memCell(s, rel) {
  const m = memberOf(s.id, rel);
  if (!m) return '<span class="sub">-</span>';
  let act = '';
  if (m.st === 'pending') act = '<button class="btn xs" data-a="mOk" data-id="' + m.id + '">승인</button>';
  else if (m.st === 'ok') { const cf = k => V.confirmM === k + m.id; act = '<button class="btn xs ghost" data-a="mReset" data-id="' + m.id + '" title="가입을 풀어서 처음부터 다시 가입하게 해요"' + (cf('mReset') ? ' style="background:var(--acc);color:#fff"' : '') + '>' + (cf('mReset') ? '한 번 더 누르면 가입 해제' : '가입 해제') + '</button><button class="btn xs ghost" data-a="mBlock" data-id="' + m.id + '"' + (cf('mBlock') ? ' style="background:var(--acc);color:#fff"' : '') + '>' + (cf('mBlock') ? '한 번 더 누르면 차단' : '차단') + '</button>'; }
  else if (m.st === 'block') act = '<button class="btn xs ghost" data-a="mUnblock" data-id="' + m.id + '">해제</button>';
  return '<div class="mem"><div class="ph">' + esc(fmtP(m.phone)) + '</div><div class="st">' + memChip(m) + (act ? '<span class="acts">' + act + '</span>' : '') + '</div></div>';
}
/* ---------- 학생 관리 (연락처·앱 연결 / 학생명부 / 재학 학교 통합) ---------- */
/* ---------- 신규 등록 신청 (join.html) ---------- */
const JOIN_URL = 'https://themilchak-math.github.io/join.html';
const joinText = () => { const tn = (D.cfg && D.cfg.teacher) || '';
  return '[더밀착수학교습소] 입학 등록 안내\n\n안녕하세요, 더밀착수학교습소' + (tn ? ' 원장 ' + tn : '') + '입니다.\n저희 교습소와 함께해 주셔서 감사합니다.\n\n'
    + '아래 링크에서 입학신청서를 작성해 주세요. (약 3분)\n▶ ' + JOIN_URL + '\n\n'
    + '📝 적어 주실 내용\n· 학생 이름, 학교, 학년, 생년월일, 주소\n· 보호자 성함과 휴대폰\n· 수강 과정과 희망 요일\n· 운영 원칙·개인정보 동의 및 손가락 서명\n\n'
    + '신청서를 확인하고 등록이 완료되면, 출결·수업 기록·숙제를 확인하실 수 있는 교습소 앱 설치 안내를 보내 드릴게요.\n'
    + '궁금하신 점은 언제든 편하게 연락 주세요. 감사합니다.'; };
function applyCard(withLink) {
  const l = D.apply; if (!l.length && !withLink) return '';
  const dd = a => (a.days || []).map((x, i) => x ? DAYS6[i] : '').filter(Boolean).join('·') || '-';
  return '<section class="card' + (l.length ? ' hl' : '') + '"><h2>비대면 입학신청서 <span class="sub">' + (l.length ? l.length + '건 · [승인]을 누르면 학생 등록·앱 연결 번호·학생명부·정산 줄이 한 번에 만들어져요' : '교습소에 오지 않고 신청하실 때 보내는 링크예요 · 들어온 신청서는 [진단·상담]에 쌓이고 거기서 등록 처리해요') + '</span></h2>' +
    (l.length ? '<table><thead><tr><th>학생</th><th>학교·학년</th><th>생년월일</th><th>연락처</th><th>희망 요일</th><th>남긴 말</th><th></th></tr></thead><tbody>' + l.map(a => '<tr><td><b>' + esc(a.name) + '</b>' + (D.students.some(s => s.name === a.name) ? ' ' + chip('같은 이름 있음', 'warn') : '') + '</td><td>' + esc(a.school) + ' ' + esc(a.grade) + '</td><td>' + esc(a.birth || '-') + '</td><td class="sub">' + [['모', a.pMother], ['부', a.pFather], ['학생', a.pStudent]].filter(x => x[1]).map(x => x[0] + ' ' + fmtP(x[1])).join('<br>') + '</td><td>' + dd(a) + '</td><td class="sub" style="max-width:260px;white-space:normal">' + esc(a.memo || '') + '</td><td class="r" style="white-space:nowrap"><button class="btn sm" data-a="apOk" data-id="' + a.id + '">승인</button> <button class="btn xs ghost" data-a="apDel" data-id="' + a.id + '">삭제</button></td></tr>').join('') + '</tbody></table>' : '') +
    (withLink ? '<div class="bar" style="margin-top:8px"><input readonly value="' + JOIN_URL + '" style="flex:1;min-width:0"><button class="btn sm ghost" data-a="apCopy">안내 문구 복사</button></div><details style="margin-top:6px"><summary class="sub">복사되는 안내 문구 미리보기</summary><pre style="white-space:pre-wrap;font:inherit;background:var(--soft);padding:10px;border-radius:10px;margin:6px 0 0">' + esc(joinText()) + '</pre></details>' : '') + '</section>';
}
async function approveApply(a) {
  const ph = { student: a.pStudent || '', father: a.pFather || '', mother: a.pMother || '' };
  const b = writeBatch(db); const ref = doc(collection(db, 'students')); const sid = ref.id; const grade = GRADES.includes(a.grade) ? a.grade : '중1';
  b.set(ref, { name: a.name, grade, school: a.school || '', course: DEF_COURSE[grade], ts: now() });
  let auto = false; Object.entries(ph).forEach(([rel, p]) => { if (p) auto = addMember(b, sid, rel, p, a.name, grade) || auto; });
  const phones = {}; Object.entries(ph).forEach(([rel, p]) => { if (p) phones[rel] = p; });
  b.set(doc(db, 'sinfo', sid), { birth: a.birth || '', joined: TODAY, memo: a.memo ? (a._lead ? a.memo : '신청서: ' + a.memo) : '', phones, ...(a.extraInfo || {}) }, { merge: true });
  if (a._lead) { b.update(doc(db, 'leads', a._lead), { st: 'enrolled', sid, up: TODAY }); if (a._tok) b.update(doc(db, 'forms', a._tok), { st: 'closed', sid, up: Date.now() }); } else b.update(doc(db, 'apply', a.id), { st: 'ok', sid });
  await b.commit();
  // 이번 달 정산에 희망 요일로 줄 추가
  const ym = TODAY.slice(0, 7); const m = D.fin[ym];
  if (m && !(m.rows || []).some(r => r.sid === sid)) { const rows = [...(m.rows || []), { ...blankRow({ id: sid, name: a.name }), d: (a.days || [0, 0, 0, 0, 0, 0]).map(x => x ? 1 : 0), price: a.price ? String(a.price) : '', ...(a.paidFee ? { paidFee: a.paidFee } : {}) }]; await updateDoc(doc(db, 'fin', 'm_' + ym), { rows }); if (V.finEdit && V.finEdit.ym === ym) V.finEdit.rows = rows; }
  return { sid, auto };
}
function pPeople() {
  const v = V.stuV || 'list'; const noSc = active().filter(s => !s.school).length;
  const tabs = [['list', '연락처·앱 연결'], ['roster', '학생명부 (상세)'], ['school', '재학 학교' + (noSc ? ' · 미입력 ' + noSc : '')]];
  return '<h1>학생 관리 <span class="sub">재원 ' + active().length + '명' + (D.students.length - active().length ? ' · 퇴원 ' + (D.students.length - active().length) + '명' : '') + '</span></h1>' +
    '<div class="bar"><button class="btn" data-a="modal" data-v="stu">+ 학생 등록</button><button class="btn ghost" data-a="modal" data-v="bulk">여러 명 붙여넣기</button><span style="flex:1"></span><label class="btn ghost" style="cursor:pointer">엑셀 불러오기<input type="file" id="xlIn" accept=".xlsx" hidden></label> <button class="btn ghost" data-a="xlOut">엑셀로 내보내기</button></div>' +
    applyCard(false) + (mPending().length ? '<section class="card hl"><h2>가입 승인 대기</h2>' + joinRows() + '</section>' : '') +
    '<div class="bar" style="margin:4px 0 12px">' + tabs.map(([k, l]) => '<button class="btn sm ' + (v === k ? '' : 'ghost') + '" data-a="stuV" data-v="' + k + '">' + l + '</button>').join(' ') + '</div>' +
    (v === 'roster' ? pRoster() : v === 'school' ? pSchool() : pStudents());
}
// 퇴원 후 1년 지난 학생 = 개인정보 파기 대상
const ymdDot = d => d.replace(/-/g, '.');
const addYear = d => { const [y, m, dd] = d.split('-'); return (+y + 1) + '-' + m + '-' + dd; };
const isDue = s => !!(s.left && s.leftAt && addYear(s.leftAt) <= TODAY);
const dueList = () => D.students.filter(isDue);
const purgeAlert = () => isOwnerMe() && dueList().length ? '<section class="card hl"><h2>개인정보 파기 대상 ' + dueList().length + '명</h2><p class="sub" style="margin:0 0 8px">퇴원 후 1년이 지났어요: ' + dueList().map(s => esc(s.name)).join(', ') + ' · 학생 관리 → 퇴원한 학생에서 [정보 삭제]를 눌러 주세요.</p><button class="btn sm" data-a="goPurge">학생 관리로 가기</button></section>' : '';
// 백업 알림: 마지막 백업이 30일 넘으면 대시보드에 한 줄
const bkAlert = () => { if (!isOwnerMe()) return ''; const lb = (D.cfg && D.cfg.lastBackup) || ''; if (lb && lb >= off(-30)) return ''; return '<section class="card" style="padding:10px 16px;display:flex;align-items:center;gap:10px;flex-wrap:wrap"><b>💾 백업할 때예요</b><span class="sub" style="flex:1">' + (lb ? '한 달에 한 번은 백업해 두세요' : '아직 한 번도 백업하지 않았어요') + '</span>' + bkBtn('지금 백업하기') + '</section>'; };
// 저녁 식대 확인 카드 (원장님 · 월~금). 오늘은 저녁 7시부터, 지난 날짜는 대시보드에서 날짜를 바꾸면 언제든 고칠 수 있어요
function mealCardAdm(day) {
  if (!isOwnerMe() || !isMealDay(day)) return ''; const isT = day === off(0); const h = hm();
  // 오늘만, 저녁 7시가 지나고, 그날 식대가 한 명도 입력 안 됐을 때만 (정산을 다 불러온 뒤에 판단 → 새로고침 때 깜빡이지 않게)
  if (!isT || !(h >= '19:00' || h < '0' + DAY_CUT + ':00') || !D.finLoaded || !D.attLoaded) return '';
  const people = mealPeople(D.students, D.att[day] || {}); const fin = D.fin[day.slice(0, 7)]; const done = mealDone(fin, day);
  if (done) return ''; // 저장했거나 식대 출석표에 입력된 날은 다시 안 띄움 (고칠 땐 정산 › 식대 출석표에서)
  if (people.length <= 2) return ''; // 학생이 아무도 안 온 날
  if (V.mealDay !== day) { V.mealDay = day; V.mealNo = new Set(done ? people.filter(p => !mealAte(fin, day, p.key)).map(p => p.key) : []); }
  return mealCardHtml({ day, people, no: V.mealNo, done, fin, attr: 'data-a', esc, fmtD, busy: V.mealBusy }).replace('<div class="card', '<section class="card').replace(/<\/div>$/, '</section>');
}
const BK_COLS = ['leads', 'calls', 'config', 'students', 'sinfo', 'members', 'users', 'staff', 'att', 'abs', 'reqs', 'extra', 'logs', 'hw', 'exams', 'notices', 'msgs', 'fin', 'apply', 'forms', 'push', 'sched', 'kiosk'];
// 출결 태블릿 연결: 태블릿(kiosk.html)이 연결 코드를 올리면 원장님이 승인 → config/main.kiosks에 계정 추가
const kDev = ua => { ua = ua || ''; const m = /;\s*([^;)]+?)\s+Build\//.exec(ua) || /\(([^;)]+);/.exec(ua); return (m ? m[1] : '기기') + (/Android/.test(ua) ? ' · 안드로이드' : /iPad|iPhone/.test(ua) ? ' · iOS' : /Windows/.test(ua) ? ' · 윈도우' : ''); };
function kioskCard() {
  if (!isOwnerMe()) return ''; const on = (D.cfg && D.cfg.kiosks) || []; const ks = D.kiosk || [];
  const live = ks.filter(k => on.includes(k.id)), wait = on.length ? [] : ks.filter(k => !on.includes(k.id) && Date.now() - (k.ts || 0) < 7 * 864e5);
  return '<section class="card"><h2>출결 태블릿 <span class="sub">입구 태블릿에서 등원·하원 누르고 휴대폰 뒤 4자리 입력</span></h2>' +
    '<p class="sub" style="margin:0 0 10px">' + (on.length ? '출결 태블릿은 <b>1대만</b> 연결돼요. 다른 기기로 바꾸려면 아래에서 <b>연결 해제</b>를 먼저 누르세요.' : '태블릿 크롬에서 <b>themilchak-math.github.io/kiosk.html</b> 을 열면 6자리 번호가 나와요. 그 번호가 아래에 보이면 <b>연결</b>을 누르세요. 출결 태블릿은 1대만 연결돼요.') + ' 태블릿 전용 계정은 출결 기록과 학생 이름·수업 일정만 볼 수 있어요.</p>' +
    (wait.length ? wait.map(k => '<div style="display:flex;align-items:center;gap:10px;padding:8px 12px;border:1.5px solid var(--pri);border-radius:10px;margin-bottom:6px"><b style="font-size:20px;letter-spacing:3px">' + esc(k.code) + '</b><span class="sub" style="flex:1">' + esc(kDev(k.ua)) + ' · ' + esc(new Date(k.ts).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })) + ' 요청</span><button class="btn sm" data-a="kOk" data-id="' + esc(k.id) + '">연결</button><button class="btn xs ghost" data-a="kDel" data-id="' + esc(k.id) + '">지우기</button></div>').join('') : '') +
    (live.length ? live.map(k => '<div style="display:flex;align-items:center;gap:10px;padding:8px 12px;border:1px solid var(--line);border-radius:10px;margin-bottom:6px">' + chip('연결됨', 'ok') + '<span style="flex:1">' + esc(kDev(k.ua)) + '</span><button class="btn xs ghost" data-a="kOff" data-id="' + esc(k.id) + '">' + (V.kOff === k.id ? '한 번 더 누르면 해제' : '연결 해제') + '</button></div>').join('') : (wait.length ? '' : '<p class="sub" style="margin:0">연결된 태블릿이 없어요</p>')) +
    '</section>';
}
// 백업: Firestore backups 컬렉션에 저장 (문서 1MB 제한 → 25만 자씩 나눠 저장), 최근 6개만 보관
const BK_KEEP = 6, BK_CHUNK = 250000;
async function backupAll() {
  const out = { app: '더밀착수학', ver: ADMIN_VERSION, at: new Date().toISOString(), data: {} };
  for (const c of BK_COLS) {
    V.bkBusy = '저장 중… ' + c; render();
    if (c === 'config') { out.data.config = {}; for (const id of ['main', 'hid', 'qr']) { const d = await getDoc(doc(db, 'config', id)); if (d.exists()) out.data.config[id] = d.data(); } continue; }
    try { const s = await getDocs(collection(db, c)); out.data[c] = Object.fromEntries(s.docs.filter(d => !(c === 'fin' && d.id === 'bankKey')).map(d => [d.id, d.data()])); } // 문제은행 접근 키(fin/bankKey)는 백업에 넣지 않아요
    catch (e) { throw new Error(c + ' 읽기 실패 (' + (e.code || e.message) + ')'); }
  }
  const n = Object.values(out.data).reduce((k, o) => k + Object.keys(o).length, 0);
  const txt = JSON.stringify(out); const parts = Math.ceil(txt.length / BK_CHUNK) || 1;
  const id = 'b_' + out.at.replace(/[-:]/g, '').slice(0, 15);
  V.bkBusy = '저장 중… 업로드'; render();
  for (let i = 0; i < parts; i++) await setDoc(doc(db, 'backups', id + '_p' + i), { s: txt.slice(i * BK_CHUNK, (i + 1) * BK_CHUNK) });
  await setDoc(doc(db, 'backups', id), { at: out.at, day: TODAY, n, parts, size: txt.length, ver: ADMIN_VERSION, head: true });
  const at = out.at;
  await setDoc(doc(db, 'config', 'main'), { lastBackup: TODAY, lastBackupAt: at }, { merge: true });
  if (D.cfg) { D.cfg.lastBackup = TODAY; D.cfg.lastBackupAt = at; }
  // 오래된 백업 정리
  try {
    const all = await getDocs(collection(db, 'backups')); const heads = all.docs.filter(d => d.data().head).map(d => d.id).sort().reverse();
    const drop = new Set(heads.slice(BK_KEEP));
    for (const d of all.docs) { const base = d.id.replace(/_p\d+$/, ''); if (drop.has(base)) await deleteDoc(doc(db, 'backups', d.id)); }
  } catch (e) {}
  return n;
}
// 저장된 최신 백업을 파일로 내려받기
async function backupDownload() {
  const all = await getDocs(collection(db, 'backups')); const heads = all.docs.filter(d => d.data().head).sort((a, b) => b.id.localeCompare(a.id));
  if (!heads.length) throw new Error('저장된 백업이 없어요');
  const h = heads[0], m = h.data(); let txt = '';
  for (let i = 0; i < m.parts; i++) { const p = all.docs.find(d => d.id === h.id + '_p' + i); if (!p) throw new Error('백업 조각이 빠졌어요'); txt += p.data().s; }
  download(new Blob([txt], { type: 'application/json' }), '더밀착수학_백업_' + m.day + '.json');
}
const bkWhen = () => { const c = D.cfg || {}; if (c.lastBackupAt) { const d = new Date(c.lastBackupAt); const ymd = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); return fmtD(ymd) + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); } return c.lastBackup ? fmtD(c.lastBackup) : ''; };
const bkBtn = (label) => '<span style="display:inline-flex;align-items:center;gap:8px;flex-wrap:wrap"><button class="btn' + (label ? ' sm' : '') + '" data-a="backup"' + (V.bkBusy ? ' disabled' : '') + '>' + (V.bkBusy ? esc(V.bkBusy) : (label || '💾 지금 백업하기')) + '</button><small class="sub" style="font-size:11.5px">' + (bkWhen() ? '최근 백업 ' + esc(bkWhen()) : '백업 기록 없음') + '</small></span>';
// 퇴원생 개인정보 영구 삭제 (정산 기록은 남김)
async function purgeStudent(sid) {
  const refs = [];
  for (const c of ['att', 'abs', 'logs', 'hw', 'reqs', 'msgs', 'members', 'calls', 'leads', 'forms']) { const s = await getDocs(query(collection(db, c), where('sid', '==', sid))); s.docs.forEach(d => { refs.push(doc(db, c, d.id)); if (c === 'leads' && d.data().share) refs.push(doc(db, 'shares', d.data().share)); }); }
  ['student', 'parent', 'father', 'mother'].forEach(r => refs.push(doc(db, 'push', sid + '|' + r)));
  refs.push(doc(db, 'sinfo', sid), doc(db, 'sched', sid)); ['student', 'parent', 'father', 'mother'].forEach(r => refs.push(doc(db, 'typing', sid + '|' + r)));
  const ms = D.members.filter(m => m.sid === sid && m.uid);
  for (let i = 0; i < refs.length; i += 400) { const b = writeBatch(db); refs.slice(i, i + 400).forEach(r => b.delete(r)); await b.commit(); }
  const b = writeBatch(db);
  ms.forEach(m => b.set(doc(db, 'users', m.uid), { sids: arrayRemove(sid), ths: arrayRemove(...thsOf(sid, m.rel)) }, { merge: true }));
  Object.entries(D.extra).forEach(([d, x]) => { if ((x.sids || []).includes(sid)) b.set(doc(db, 'extra', d), { sids: arrayRemove(sid) }, { merge: true }); });
  b.delete(doc(db, 'students', sid)); await b.commit();
  return refs.length;
}
// 등록한 학생의 상담 서류(학생·학부모 설문, 입학신청서, 결과 브리핑)를 언제든 다시 보기
const leadOfStu = sid => (D.leads || []).filter(l => l.sid === sid && l.tok).sort((a, b) => (b.up || '').localeCompare(a.up || ''))[0];
const docLinks = (l, cls) => { const f = formOf(l); if (!f) return ''; const b = (q, t) => '<a class="btn ' + cls + ' ghost" target="_blank" href="./brief.html?id=' + l.id + q + '">' + t + '</a>';
  return [(f.student || f.parent) && f.st !== 'remote' ? b('', '📊 결과 브리핑') : '', f.student || f.parent ? b('&doc=all', '📝 설문 답변') : '', f.apply ? b('&doc=apply', '🖨 입학신청서') : ''].filter(Boolean).join(' '); };
const docsBtn = sid => { const l = leadOfStu(sid); return l && formOf(l) ? '<a class="btn xs ghost" target="_blank" href="./brief.html?id=' + l.id + (formOf(l).apply ? '&doc=apply' : '') + '" title="입학 서류·설문·결과 브리핑 다시 보기">📁 서류</a> ' : ''; };
function pStudents() {
  const left = D.students.filter(s => s.left);
  const offs = D.push ? D.members.filter(m => pushOn(m) === false && active().some(s => s.id === m.sid)) : [];
  return '' +
    (offs.length ? '<p class="sub" style="margin:-4px 0 10px;color:var(--warn)">🔕 가입은 했지만 알림을 안 켠 사람 ' + new Set(offs.map(m => m.phone)).size + '명 · 앱 첫 화면의 [알림 받기]를 한 번 눌러 달라고 안내해 주세요</p>' : '') +
    '<section class="card"><table class="stu"><thead><tr><th>이름</th><th>학년</th><th>학교</th><th>현재 과정</th><th>학생</th><th>아버님</th><th>어머님</th><th></th></tr></thead><tbody>' +
    (active().length ? [...active()].sort(byJoin).map(s => '<tr><td><b>' + esc(s.name) + '</b></td><td>' + esc(s.grade) + '</td><td>' + (s.school ? esc(s.school) : '<span class="sub">-</span>') + '</td><td>' + esc(s.course) + '</td><td>' + memCell(s, 'student') + '</td><td>' + memCell(s, 'father') + '</td><td>' + memCell(s, 'mother') + '</td><td class="r">' + (D.members.some(m => m.sid === s.id && needsInvite(m)) ? '<button class="btn xs" data-a="invite" data-id="' + s.id + '">안내 문자</button> ' : '') + docsBtn(s.id) + '<button class="btn xs ghost" data-a="modal" data-v="stu" data-id="' + s.id + '">수정</button></td></tr>').join('') : '<tr><td colspan="9" class="empty">아직 등록된 학생이 없어요</td></tr>') +
    '</tbody></table></section>' +
    (left.length ? '<details class="card"' + (V.openLeft ? ' open' : '') + '><summary>퇴원한 학생 ' + left.length + '명' + (dueList().length ? ' · <b style="color:var(--acc)">정보 파기 대상 ' + dueList().length + '명</b>' : '') + '</summary><p class="sub" style="margin:8px 0">개인정보 처리방침에 따라 <b>퇴원 후 1년</b>이 지나면 정보를 지워요. 정산 기록(교습비)은 세금 신고용으로 남아요.</p><table><tbody>' + left.map(s => { const due = isDue(s); return '<tr><td><b>' + esc(s.name) + '</b></td><td>' + esc(s.grade) + '</td><td>' + (s.leftAt ? '퇴원 ' + ymdDot(s.leftAt) : '<span class="sub">퇴원일 기록 없음</span>') + (due ? ' ' + chip('파기 대상', 'bad') : s.leftAt ? ' <span class="sub">(' + ymdDot(addYear(s.leftAt)) + '부터 파기)</span>' : '') + '</td><td class="r" style="white-space:nowrap"><button class="btn xs ghost" data-a="rejoin" data-id="' + s.id + '">복귀</button> <button class="btn xs ghost danger" data-a="purge" data-id="' + s.id + '">' + (V.confirmPurge === s.id ? '한 번 더 누르면 영구 삭제' : '정보 삭제') + '</button></td></tr>'; }).join('') + '</tbody></table></details>' : '') +
    '';
}

/* ---------- 설정 (가끔 쓰는 것 모음: 백업·알림·와이파이 자동 등원·출결 태블릿) ---------- */
function pSet() {
  if (!isOwnerMe()) return '<h1>설정</h1><section class="card"><p class="empty">원장님만 볼 수 있어요</p></section>';
  const ps = pushState(auth.currentUser && auth.currentUser.uid);
  const pcN = ps === 'on' ? chip('켜짐', 'ok') + ' <span class="sub">이 PC에서 알림을 받고 있어요</span>' : ps === 'denied' ? chip('차단됨', 'bad') + ' <span class="sub">주소창 왼쪽 자물쇠 → 사이트 설정 → 알림 → 허용으로 바꿔 주세요</span>' : ps === 'unsupported' ? '<span class="sub">이 브라우저는 알림을 지원하지 않아요 (크롬·엣지에서 열어 주세요)</span>' : chip('꺼짐') + ' <button class="btn sm" data-a="pushOn" style="margin-left:6px">이 PC에서 알림 받기</button>';
  return '<h1>설정</h1>' + '<section class="card"><h2>데이터 백업</h2><p class="sub" style="margin:0 0 10px">학생·출결·수업 기록·숙제·메시지·정산 등 앱의 모든 기록을 Firebase 서버에 따로 저장해요. 최근 6번의 백업이 보관되고, 그보다 오래된 건 자동으로 지워져요. (게시판 첨부 사진·파일은 포함되지 않아요)</p>' + bkBtn() + (bkWhen() ? ' <button class="btn ghost sm" data-a="bkDl" style="margin-left:6px">⬇ 최근 백업 파일로 받기</button>' : '') + '</section>' +
    '<section class="card"><h2>알림</h2><table class="kv"><tbody>' +
    '<tr><td style="width:180px"><b>이 PC 알림</b>' + tip('등원·가입 요청, 숙제 완료, 학생·학부모 메시지가 오면 이 PC에도 알림이 떠요. 폰 앱 알림은 폰에서 따로 켜요.') + '</td><td>' + pcN + '</td></tr>' +
    '<tr><td><b>학부모 등·하원 알림</b></td><td><label class="sw" style="justify-content:flex-start;gap:8px"><input type="checkbox" id="autoN" ' + (D.cfg && D.cfg.autoNotify !== false ? 'checked' : '') + '> 등·하원 시 학부모님께 알림 자동 발송</label></td></tr>' +
    '<tr><td><b>등원 지연 안심 알림</b>' + tip('수업 예정일에 평소 등원 시각(최근 8주 같은 요일 가운데 값)보다 30분 넘게 등원 기록이 없으면 학부모님께 한 번 알려요. 미등원 일정·결석 통보가 있는 날, 휴무일, 밤 9시 이후에는 안 보내요. 밤 10시 반에 하원을 안 누른 학생이 있으면 원장님께도 알려요.') + '</td><td><label class="sw" style="justify-content:flex-start;gap:8px"><input type="checkbox" id="lateN" ' + (D.cfg && D.cfg.lateAlert === false ? '' : 'checked') + '> 평소보다 30분 넘게 안 오면 학부모님께 알림</label></td></tr>' +
    '</tbody></table></section>' + wifiSection() + kioskCard();
}

/* ---------- 미등원 일정 (원장님·부원장이 기간·사유 등록 → 그 기간 등원 예정·식사 인원에서 빠짐) ---------- */
function nvCard() {
  const gs = nvGroups(D.abs, TODAY);
  const fr = r => fmtD(r.from) + (r.to !== r.from ? ' ~ ' + fmtD(r.to) + ' <span class="sub">(' + r.ids.length + '일)</span>' : '');
  return '<section class="card"><h2>미등원 일정' + tip('여행·병원·시험 준비처럼 미리 정해진 미등원을 학생별로 등록해요. 그 기간엔 등원 예정 인원에서 빠지고, 오지 않으니 저녁 식사 명단에도 안 들어가요. 학부모님이 앱에서 알린 결석도 여기 함께 보여요.') + '</h2>' +
    '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px"><select id="nvS" style="width:auto"><option value="">학생</option>' + active().map(x => '<option value="' + x.id + '">' + esc(x.name) + ' (' + esc(x.grade) + ')</option>').join('') + '</select>' +
    '<input type="date" id="nvA" value="' + TODAY + '" style="width:auto"> ~ <input type="date" id="nvB" value="' + TODAY + '" style="width:auto">' +
    '<input id="nvR" placeholder="사유 (예: 가족 여행, 입원, 시험 공부)" maxlength="60" style="flex:1;min-width:200px"><button class="btn sm" data-a="nvAdd">등록</button></div>' +
    (gs.length ? '<table><tbody>' + gs.map(g => { const st = stu(g.sid) || { name: '?' };
      if (V.nvEdit === g.key) return '<tr style="background:var(--soft)"><td style="width:110px"><b>' + esc(st.name) + '</b></td><td colspan="3"><div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">' +
        (g.from < TODAY ? '<span class="sub">' + fmtD(g.from) + '부터 (지난 날짜는 그대로)</span><input type="hidden" id="nvEA" value="' + g.from + '">' : '<input type="date" id="nvEA" value="' + g.from + '" min="' + TODAY + '" style="width:auto">') +
        ' ~ <input type="date" id="nvEB" value="' + g.to + '" min="' + TODAY + '" style="width:auto"><input id="nvER" value="' + esc(g.reason) + '" maxlength="60" placeholder="사유" style="flex:1;min-width:160px"></div></td>' +
        '<td class="r"><button class="btn sm" data-a="nvSave" data-id="' + esc(g.key) + '">저장</button> <button class="btn sm ghost" data-a="nvEdit" data-id="">취소</button></td></tr>';
      return '<tr><td style="width:110px"><b>' + esc(st.name) + '</b></td><td>' + fr(g) + (g.from <= TODAY ? ' ' + chip('진행 중', 'bad') : '') + '</td><td>' + esc(g.reason) + '</td><td class="sub">' + (g.mine ? '미등원 일정' : '학부모 결석 통보') + (g.who ? ' · ' + esc(g.who) : '') + '</td><td class="r">' + (!g.ok ? '<button class="btn sm" data-a="absOk" data-id="' + g.ids[0] + '">확인</button> ' : '') + '<button class="btn sm ghost" data-a="nvEdit" data-id="' + esc(g.key) + '">수정</button> <button class="btn sm ghost" data-a="nvDel" data-id="' + esc(g.key) + '">' + (V.nvArm === g.key ? '한 번 더 누르면 삭제' : '삭제') + '</button></td></tr>'; }).join('') + '</tbody></table>' : '<p class="empty">등록된 미등원 일정이 없어요</p>') + '</section>';
}

function pAtt() {
  const day = curDay(); const isT = day === off(0) || day === ds(new Date()); const dayLbl = isT ? '오늘' : fmtD(day);
  const [y, m] = V.calM.split('-').map(Number); const nd = new Date(y, m, 0).getDate();
  const days = Array.from({ length: nd }, (_, i) => y + '-' + pad(m) + '-' + pad(i + 1));
  const head = days.map(d => { const w = new Date(d + 'T00:00').getDay(); return '<th class="' + (w === 0 ? 'sun' : w === 6 ? 'sat' : '') + (d === TODAY ? ' tdy' : '') + (d === day && d !== TODAY ? ' tdy' : '') + '">' + (+d.slice(8)) + '<br><small>' + WD[w] + '</small></th>'; }).join('');
  const rows = active().map(s => {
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
  const today = D.att[day] || {};
  const exB = expectedToday(day), st = active(); const ex = ((D.extra[day] || {}).sids || []).filter(id => st.some(x => x.id === id) && !(exB || []).includes(id)); const exSet = new Set(ex); const regSet = new Set(exB || []);
  const absD = new Set(D.abs.filter(x => x.date === day).map(x => x.sid));
  const rk = x => regSet.has(x.id) && !(absD.has(x.id) && !today[x.id]) ? 3 : exSet.has(x.id) ? 2 : absD.has(x.id) ? 1 : 0;
  const ord = [...st].sort((x, y) => (rk(y) - rk(x)) || (exSet.has(x.id) && exSet.has(y.id) ? ex.indexOf(x.id) - ex.indexOf(y.id) : x.name.localeCompare(y.name, 'ko')));
  const plan = exB || ex.length;
  const tag = s => { const r = today[s.id]; if (exSet.has(s.id)) return !r ? chip('보충 예정', 'pri') : r.st === '결석' ? chip('결석', 'bad') : r.out ? chip('완료', 'pri') : chip('수업중', 'ok'); const e = regSet.has(s.id); const ab = !r && absD.has(s.id); return clsChip(r, e, ab); };
  let prevG = null;
  const todayRows = ord.map(s => { const r = today[s.id]; const ab = !r && absOf(s.id, day); const g = rk(s); const dim = plan && g === 0 && !r;
    const sep = plan && g !== prevG && (g === 2 || (g === 0 && prevG !== null)) ? '<tr><td colspan="4" class="sub" style="padding-top:10px;font-weight:700">' + (g === 2 ? '보충' : '그 외 학생') + '</td></tr>' : ''; prevG = g;
    return sep + '<tr' + (dim ? ' style="opacity:.5"' : '') + '><td><b>' + esc(s.name) + '</b></td>' + (plan ? '<td>' + tag(s) + '</td>' : '') + '<td>' + (ab ? chip(ab.grp ? '미등원 일정' : '결석 통보', 'bad') + ' <span class="sub">' + esc(ab.reason) + '</span>' : attChip(r)) + '</td><td class="r">' + (day === off(0) ? (!r ? '<button class="btn xs" data-a="fIn" data-id="' + s.id + '" title="지금 시각으로 등원 처리하고 등원 알림만 보내요">강제 등원</button> ' : r.st !== '결석' && !r.out ? '<button class="btn xs" data-a="fOut" data-id="' + s.id + '" title="수업 기록이 없으면(자습) 하원 알림만 보내고 수업 기록 목록에서 빠져요">강제 하원</button> ' : '') : '') + '<button class="btn xs ghost" data-a="attEdit" data-id="' + s.id + '" data-v="' + day + '">' + (r ? '수정' : '입력') + '</button></td></tr>'; }).join('');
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
setInterval(() => wifiAutoSync(false), 15 * 60 * 1000);
function wifiSection() {
  if (!isOwnerMe()) return ''; const c = D.cfg || {}; const ips = c.wifiIps || []; const on = !!(c.wifiAuto && ips.length);
  return '<section class="card"><h2>와이파이 자동 등원 ' + (on ? chip('켜짐', 'ok') : chip('꺼짐')) + '</h2><p class="sub">학생이 교습소 와이파이에 연결된 상태로 앱을 열면 승인 없이 바로 등원돼요 (원장님께 알림). 와이파이가 아니면 지금처럼 [등원하기] → 승인. 하원은 기존 방식 그대로예요.</p>' +
    (ips.length ? '<p>등록된 교습소 인터넷 주소: <b>' + ips.map(esc).join(', ') + '</b></p>' : '') +
    '<div class="bar"><button class="btn sm" data-a="wifiReg">이 PC가 연결된 인터넷을 교습소로 등록</button>' + (ips.length ? '<button class="btn sm ghost" data-a="wifiTog">' + (c.wifiAuto ? '끄기' : '켜기') + '</button><button class="btn sm ghost" data-a="wifiClr">등록 지우기</button>' : '') + '</div>' +
    '<label class="sw" style="justify-content:flex-start;gap:8px;margin-top:6px"><input type="checkbox" id="wifiPc"' + (isAcademyPc() ? ' checked' : '') + '> <b>이 PC는 교습소 PC</b> — 관리자 페이지를 열어 두면 교습소 인터넷 주소를 자동으로 갱신해요</label>' +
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
// 항목 비중: 한 막대를 줄 수만큼 나누고, 경계를 끌어서 10% 단위로 조정 (값은 각 줄의 숨김 lw_ 칸에)
const CIRC = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧'];
function wBar(sid, n) { return '<div class="wbar" data-sid="' + sid + '">' + Array.from({ length: n }, (_, i) => '<div class="wseg w' + (i % 4) + '"><b>' + CIRC[i] + '</b> <span class="wnm"></span> <i></i></div>').join('') + Array.from({ length: n - 1 }, (_, i) => '<div class="wh" data-i="' + i + '"></div>').join('') + '</div>'; }
function wVals(sid) { return logKeys(sid).map(k => +(document.getElementById('lw_' + k) || {}).value || 0); }
function wPaint(bar) {
  const sid = bar.dataset.sid; const ks = logKeys(sid); const v = wVals(sid); let acc = 0;
  bar.querySelectorAll('.wseg').forEach((sg, i) => { sg.style.left = acc + '%'; sg.style.width = v[i] + '%'; const u = document.getElementById('lu_' + ks[i]); const m = document.getElementById('lm_' + ks[i]); sg.querySelector('.wnm').textContent = (u && u.value) || (m && m.value) || ''; sg.querySelector('i').textContent = v[i] + '%'; sg.title = CIRC[i] + ' ' + v[i] + '%'; acc += v[i]; });
  let a2 = 0; bar.querySelectorAll('.wh').forEach((h, i) => { a2 += v[i]; h.style.left = a2 + '%'; });
}
function logPaint() { document.querySelectorAll('.cpr').forEach(cpPaint); document.querySelectorAll('.wbar').forEach(wPaint); }
document.addEventListener('input', e => { if (e.target && e.target.classList && e.target.classList.contains('cpr')) { cpPaint(e.target); const ck = document.getElementById('lk_' + realSid(e.target.id.slice(4))); if (ck) ck.checked = true; } });
document.addEventListener('pointerdown', e => {
  const h = e.target.closest && e.target.closest('.wh'); if (!h) return; e.preventDefault(); const bar = h.parentNode; const sid = bar.dataset.sid; const i = +h.dataset.i; const ks = logKeys(sid);
  h.setPointerCapture && h.setPointerCapture(e.pointerId); bar.classList.add('drag');
  const mv = ev => {
    const r = bar.getBoundingClientRect(); const v = wVals(sid); const lo = v.slice(0, i).reduce((a, b) => a + b, 0); const hi = lo + v[i] + v[i + 1];
    let x = Math.round(((ev.clientX - r.left) / r.width) * 10) * 10; x = Math.max(lo + 10, Math.min(hi - 10, x));
    document.getElementById('lw_' + ks[i]).value = String(x - lo); document.getElementById('lw_' + ks[i + 1]).value = String(hi - x); wPaint(bar);
  };
  const up = () => { document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); bar.classList.remove('drag'); const ck = document.getElementById('lk_' + sid); if (ck) ck.checked = true; };
  document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up);
});
function pLog() {
  const day = curDay(); const isT = day === off(0) || day === ds(new Date());
  const a = D.att[day] || {};
  // 수업 기록 없이 하원한 학생(자습 후 강제 하원)은 목록에서 빼요
  const inT = s => (a[s.id] && a[s.id].st !== '결석' && !(a[s.id].out && !D.logs.some(l => l.sid === s.id && l.date === day))) || D.logs.some(l => l.sid === s.id && l.date === day);
  const saved = active().filter(s => D.logs.some(l => l.sid === s.id && l.date === day));
  const shown = active().filter(s => (V.logAll || inT(s)) && (V.logDone || !saved.includes(s))); const hidden = active().length - active().filter(inT).length;
  const rows = shown.map(s => {
    const done = D.logs.filter(l => l.sid === s.id && l.date === day); const came = a[s.id] && a[s.id].st !== '결석'; const keys = logKeys(s.id);
    const nK = keys.length, wb = Math.floor(100 / nK / 10) * 10;
    return keys.map((key, k) => {
      const wDef = wb + (k < (100 - wb * nK) / 10 ? 10 : 0); // 고르게 나누고 남는 10%는 앞줄부터
      const kv = id => V.keep && V.keep[id + key] && V.keep[id + key].v;
      const pre = !done.length ? logPre(s.id, day)[k] : null; const kj = kv('lj_') || (pre && pre.subj); const d = defaultsFor(s, SUBJS.includes(kj) ? kj : null);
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
    }).join('') + (nK > 1 ? '<tr class="sub2 wrow"><td></td><td><span class="sub" style="font-weight:700">항목 비중</span><div class="sub" style="font-size:11px">경계를 끌어서 조정</div></td><td colspan="6">' + wBar(s.id, nK) + '</td><td colspan="2"></td></tr>' : '');
  }).join('');
  return '<h1>수업 기록' + tip((isT ? '오늘' : '그날') + ' 등원한 학생만 보여요. 두 단원·과목 이상 했으면 [+ 단원·과목]. 개념 비중을 고르면 문제풀이는 자동(합 100%). 저장하면 하원 버튼이 열리고 학부모·학생에게 공유돼요. 숨길 기록은 아래 최근 기록에서 [비공개].') + '</h1>' + dayBar(day, isT) +
    '<div class="bar"><button class="btn" data-a="saveChecked">체크한 학생 한꺼번에 저장</button><button class="btn ghost" data-a="modal" data-v="act">🎬 다 같이 특별활동</button>' + (hidden ? '<button class="btn sm ghost" style="margin-left:auto" data-a="logAll">' + (V.logAll ? '오늘 등원한 학생만 보기' : '등원 안 한 학생도 보기 (' + hidden + '명)') + '</button>' : '') + '</div>' +
    (saved.length ? '<p class="sub" style="margin:0 0 8px">✅ 저장 완료 ' + saved.length + '명: ' + saved.map(x => esc(x.name)).join(', ') + ' <button class="btn xs ghost" data-a="logDone">' + (V.logDone ? '저장한 학생 숨기기' : '저장한 학생도 보기 (기록 추가)') + '</button></p>' : '') +
    '<section class="card scroll"><table class="log"><thead><tr><th></th><th>학생</th><th>과목</th><th>진도 과정</th><th>단원</th><th>개념 ↔ 문제풀이</th><th>특별 메모</th><th></th><th></th></tr></thead><tbody>' + (rows || '<tr><td colspan="9" class="empty">' + (saved.length ? '등원한 학생 기록을 모두 저장했어요 👍' : '아직 오늘 등원한 학생이 없어요') + '</td></tr>') + '</tbody></table></section>' +
    testCard(day) + '<section class="card"><h2>최근 기록</h2>' + recentLogs() + '</section>';
}
/* ---------- 평가·문제 결과 (단원평가·시험범위평가·모의고사·오늘 푼 문제) → 학부모·학생 앱 학습기록에 보여요 ---------- */
// 평가 결과 저장 + 학부모 알림: 하원할 때 수업 내용과 따로 한 번에. 이미 하원했거나 지난 날짜면 지금 보내요
async function saveTest(t) {
  const ref = await addDoc(collection(db, 'tests'), t); const nm = (stu(t.sid) || {}).name || '';
  const r0 = (D.att[t.date] || {})[t.sid]; const later = t.date === off(0) && !!r0 && r0.st !== '결석' && !r0.out; // 오늘 와 있고 아직 하원 전일 때만 하원까지 보류
  if (!later && D.cfg && D.cfg.autoNotify !== false) { const tx = testsNotice([Object.assign({ id: ref.id }, t)], nm, D.tests).replace(' 오늘 평가 결과예요', ' ' + fmtD(t.date) + ' 평가 결과예요'); push([t.sid + '|parent'], tx); await sysP(t.sid, tx).catch(() => { }); }
  return { nm, later, id: ref.id };
}

// 입력 상태: V.tf = { sid, subj, course, units[], kind, v{} } · 학생을 버튼으로 고르면 그 학생이 배우는 과목만 버튼으로 나와요
// 과목이 여러 개인 학생은 오늘 수업 기록이 있을 때만 그 과목으로 미리 골라 두고, 아니면 직접 고르게 해요 (잘못 들어가는 것 방지)
function tfState() {
  const f = V.tf || (V.tf = { sid: '', subj: '', course: '', units: [], kind: '', v: {} });
  if (!f.v) f.v = {};
  if (!f.subj) { f.course = ''; return f; }
  if (!f.course || !CUR[f.course] || !Object.keys(BY_SUBJ[f.subj] || {}).includes(f.course)) { const s = stu(f.sid); let c = s ? defaultsFor(s, f.subj).course : null; if (!c || !CUR[c] || !Object.keys(BY_SUBJ[f.subj] || {}).includes(c)) c = s ? defCourse(s.grade, f.subj) : null; if (!c || !CUR[c]) c = (GROUPS[f.subj] || GROUPS.수학)[0][1][0]; f.course = c; f.units = []; }
  return f;
}
// 그 학생이 실제로 배우는 과목 (수업 기록·평가 기록에 나온 과목, 많이 한 순)
function subjsOfStu(sid) {
  const n = {}; D.logs.forEach(l => { if (l.sid === sid && !isAct(l)) { const j = subjOf(l); if (TSUBJS.includes(j)) n[j] = (n[j] || 0) + 1; } });
  D.tests.forEach(t => { if (t.sid === sid && TSUBJS.includes(t.subj)) n[t.subj] = (n[t.subj] || 0) + 1; });
  const l = Object.keys(n).sort((a, b) => n[b] - n[a]); return l.length ? l : ['수학'];
}
// 칸에 적어 둔 값(날짜·문제 수·범위·메모)은 버튼을 눌러 화면이 다시 그려져도 남아 있게
// 1→2→3→4 순서대로 빠짐없이: 아직 안 한 것 (앞 단계가 비어 있으면 뒤 단계는 묻지 않아요)
// g: 칸 값 읽기 (화면을 그릴 땐 저장해 둔 값, 그 뒤엔 실제 입력칸)
function tfMissing(g) {
  const f = tfState(); const m = [];
  if (!f.sid) return ['① 학생'];
  if (!f.subj) return ['② 과목'];
  if (!f.kind) m.push('③ 종류'); if (!f.units.length && !String(g('tT') || '').trim()) m.push('③ 단원(또는 범위 직접 입력)');
  if (m.length) return m;
  if (!g('tN')) m.push('④ 전체 문제 수'); if (String(g('tW') ?? '') === '') m.push('④ 틀린 개수');
  return m;
}
const tfDom = x => (document.getElementById(x) || {}).value || '';
// 범위 직접 입력·문제 수를 고를 때마다 4단계 잠금과 저장 버튼을 바로 바꿔요
function tfLive() {
  if (!document.getElementById('tN')) return; const m = tfMissing(tfDom); const s4 = document.querySelector('.tstep[data-n="4"]'); const lock4 = m.some(x => /^[①②③]/.test(x));
  if (s4) { s4.classList.toggle('lock', lock4); const n = s4.querySelector('.tsn'); if (n) { n.classList.toggle('ok', !m.length); n.textContent = m.length ? '4' : '✓'; } }
  const s3 = document.querySelector('.tstep[data-n="3"] .tsn'); if (s3 && !m.some(x => /^[①②]/.test(x))) { const ok = !m.some(x => /^③/.test(x)); s3.classList.toggle('ok', ok); s3.textContent = ok ? '✓' : '3'; }
  const b = document.querySelector('[data-a=testSave]'); if (b) b.disabled = !!m.length; const w = document.getElementById('tMiss'); if (w) { w.textContent = m.length ? '아직 안 한 것: ' + m.join(' · ') : ''; }
}
function tfKeep() { const f = tfState(); ['tD', 'tN', 'tW', 'tT', 'tM'].forEach(x => { const el = document.getElementById(x); if (el) f.v[x] = el.value; }); }
function tfPickStu(sid, day) {
  const f = tfState(); f.sid = sid; f.units = []; f.course = '';
  const ss = subjsOfStu(sid); const today = D.logs.filter(l => l.sid === sid && l.date === day && !isAct(l)).map(subjOf).filter(j => TSUBJS.includes(j));
  f.subj = ss.length === 1 ? ss[0] : (today.length === 1 ? today[0] : ''); tfState();
}
function testCard(day) {
  const f = tfState(); const att = D.att[day] || {}; const st = active(); const came = st.filter(x => att[x.id] && att[x.id].st !== '결석');
  const s = stu(f.sid); const fv = f.v || {};
  const doneN = sid => D.tests.filter(t => t.sid === sid && t.date === (fv.tD || day) && !t.of).length;
  const stuBtn = x => { const on = x.id === f.sid, n = doneN(x.id); return '<button class="tsb' + (on ? ' on' : '') + '" data-a="tfS" data-id="' + x.id + '">' + esc(x.name) + '<small>' + esc(x.grade || '') + '</small>' + (n ? '<i>✓' + n + '</i>' : '') + '</button>'; };
  const others = st.filter(x => !came.includes(x));
  const stuRow = (came.length ? came.map(stuBtn).join('') : '<span class="sub" style="font-size:13px">' + (day === TODAY ? '오늘' : '이 날') + ' 등원한 학생이 없어요</span>') +
    '<select data-tfo style="width:auto;font-size:13px"><option value="">' + (came.length ? '다른 학생…' : '학생 고르기…') + '</option>' + others.map(x => '<option value="' + x.id + '"' + (x.id === f.sid ? ' selected' : '') + '>' + esc(x.name) + ' (' + esc(x.grade) + ')</option>').join('') + '</select>';
  const ss = s ? subjsOfStu(s.id) : [];
  const subjRow = !s ? '<span class="sub" style="font-size:13px">먼저 학생을 골라 주세요</span>' :
    ss.map(j => '<button class="tsb' + (j === f.subj ? ' on' : '') + '" data-a="tfJ" data-v="' + esc(j) + '">' + esc(j) + '</button>').join('') +
    '<select data-tfk="J" style="width:auto;font-size:13px"><option value="">다른 과목…</option>' + TSUBJS.filter(j => !ss.includes(j)).map(j => opt(j, f.subj)).join('') + '</select>' +
    (f.subj ? '<select data-tfk="C" style="width:auto">' + courseOpts(f.subj, f.course) + '</select>' : '<b style="color:#c62828;font-size:13px">← 과목을 골라 주세요</b>');
  const us = f.subj ? (f.sid ? unitsOf(f.sid, f.course) : (CUR[f.course] || [])) : [];
  const unitRow = !f.subj ? '<span class="sub" style="font-size:13px">과목을 고르면 단원이 나와요</span>' :
    RANGE_TAGS.map(u => { const on = f.units.includes(u); return '<button class="btn xs" style="' + (on ? 'background:#7a3fd1' : 'background:#f3edff;color:#7a3fd1') + '" data-a="tfU" data-v="' + esc(u) + '">' + (on ? '✓ ' : '📝 ') + esc(u) + '</button>'; }).join('') + '<span style="width:1px;background:var(--line);margin:0 2px"></span>' +
    us.map(u => { const on = f.units.includes(u); return '<button class="btn xs ' + (on ? '' : 'ghost') + '" data-a="tfU" data-v="' + esc(u) + '">' + (on ? '✓ ' : '') + esc(u) + '</button>'; }).join('');
  const kindRow = '<div class="seg">' + TEST_KINDS.map(k => '<button class="' + (k === f.kind ? 'on' : '') + '" data-a="tfK" data-v="' + esc(k) + '">' + esc(k) + '</button>').join('') + '</div>';
  const lbl = 'display:flex;align-items:center;gap:4px;font-size:13px;font-weight:600';
  const miss = tfMissing(x => fv[x]); const has = re => miss.some(x => re.test(x));
  const step = (n, t, body, ok, lock) => '<div class="tstep' + (lock ? ' lock' : '') + '" data-n="' + n + '"><div class="tsn' + (ok ? ' ok' : '') + '">' + (ok ? '✓' : n) + '</div><div class="tsl">' + t + (lock ? '<small>' + (n - 1) + '번 먼저</small>' : '') + '</div><div class="tsc">' + body + '</div></div>';
  // 저장 전 확인 줄: 누구·무슨 과목인지 크게
  const who = s ? '<b style="font-size:16px">' + esc(s.name) + '</b> <span class="sub">' + esc(s.grade || '') + '</span>' + (f.subj ? ' · <b style="color:var(--pri)">' + esc(f.subj) + '</b>' + (f.course && f.course !== f.subj ? ' <span class="sub">' + esc(f.course) + '</span>' : '') : ' · <b style="color:#c62828">과목 미선택</b>') + (f.kind ? ' · ' + esc(f.kind) : '') + (f.units.length ? ' · ' + esc(f.units.join(', ')) : '') : '<b style="color:#c62828">학생을 골라 주세요</b>';
  // 아래 목록: 기본은 그날 결과 · 보기 방식(최신순/학생별/과목별/점수 낮은 순)
  const recent = V.testPast ? D.tests.filter(t => t.date >= off(-30)) : D.tests.filter(t => t.date === day);
  const sort = V.testSort || 'new'; const nm = sid => (stu(sid) || { name: '?' }).name;
  const ho = { esc, fmtD, del: 'data-a', arm: V.testArm, reOpen: V.reOpen, edit: true, edOpen: V.testEd, newFirst: true, pick: true, name: nm };
  let listHtml = '';
  if (recent.length) {
    if (sort === 'stu' || sort === 'subj') {
      const key = t => { const top = t.of ? (recent.find(x => x.id === t.of) || t) : t; return sort === 'stu' ? nm(top.sid) : (top.subj || '수학'); };
      const g = {}; recent.forEach(t => (g[key(t)] = g[key(t)] || []).push(t));
      // 묶음 제목만 보이고, 눌러야 펼쳐져요 (V.testOpen) · 제목에 건수·평균 정답률·가장 낮은 점수·남은 오답
      const op = V.testOpen || (V.testOpen = {});
      listHtml = Object.keys(g).sort((a, b) => a.localeCompare(b, 'ko')).map(k => {
        const main = g[k].filter(t => !t.of); const sc = main.map(scoreOf); const avg = sc.length ? Math.round(sc.reduce((a, x) => a + x.pct, 0) / sc.length) : 0; const low = sc.length ? Math.min(...sc.map(x => x.pct)) : 0;
        const left = main.reduce((a, t) => { const rs = retriesOf(g[k], t.id); const last = rs.length ? rs[rs.length - 1] : t; return a + (+last.wrong || 0); }, 0); const on = !!op[sort + k];
        const cl = avg >= 90 ? '#1a7f4b' : avg >= 75 ? '#2b54d6' : avg >= 60 ? '#b06d00' : '#c62828';
        return '<button class="tgh tgb' + (on ? ' on' : '') + '" data-a="testGrp" data-v="' + esc(sort + k) + '"><span class="tga">' + (on ? '▾' : '▸') + '</span><b>' + esc(k) + '</b><span class="sub">' + main.length + '건</span>' +
          '<span class="tgs">평균 <b style="color:' + cl + '">' + avg + '%</b>' + (main.length > 1 ? ' · 최저 ' + low + '%' : '') + ' · ' + (left ? '<b style="color:#c62828">남은 오답 ' + left + '개</b>' : '<b style="color:#1a7f4b">오답 다 해결 ✓</b>') + '</span></button>' +
          (on ? '<div class="tgbody">' + testsHtml(g[k], Object.assign({}, ho, sort === 'stu' ? { name: null } : {})) + '</div>' : '');
      }).join('') + '<div style="margin-top:6px"><button class="btn xs ghost" data-a="testGrpAll" data-v="1">모두 펼치기</button> <button class="btn xs ghost" data-a="testGrpAll" data-v="">모두 접기</button></div>';
    } else listHtml = testsHtml(recent, Object.assign({}, ho, sort === 'low' ? { order: 'pct' } : {}));
  }
  const sortSeg = '<div class="seg" style="margin-left:auto">' + [['new', '최신순'], ['stu', '학생별'], ['subj', '과목별'], ['low', '점수 낮은 순']].map(([k, t]) => '<button class="' + (k === sort ? 'on' : '') + '" data-a="testSort" data-v="' + k + '">' + t + '</button>').join('') + '</div>';
  return '<section class="card"><h2>평가·문제 결과' + tip('① 학생 → ② 과목 → ③ 종류·단원 → ④ 문제 수 순서로 고르고 저장해요. 학생은 그날 등원한 학생이 버튼으로 나오고(✓숫자는 이미 넣은 결과 수), 과목은 그 학생이 배우는 과목만 나와요. 저장하면 학생 선택이 풀려서 다음 학생을 새로 고르게 돼요. 학부모님께 알림이 가고 앱 학습기록에 보여요.') + '</h2>' +
    '<div class="tform">' +
    step(1, '학생', stuRow, !!s) +
    step(2, '과목', subjRow, !!(s && f.subj), !s) +
    step(3, '종류·단원', kindRow + '<div class="ck" style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px">' + unitRow + '</div><input id="tT" maxlength="40" value="' + esc(fv.tT || '') + '" placeholder="단원을 안 골랐으면 범위를 직접 적어 주세요 예: 2학기 중간고사 범위, 3월 모의고사" style="margin-top:8px">', !has(/^[①②③]/), !(s && f.subj)) +
    step(4, '결과', '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><label style="' + lbl + '">전체' + numPick('tN', 1, fv.tN || '', 'tW') + '문제</label><label style="' + lbl + ';color:#c62828">틀림' + numPick('tW', 0, fv.tW || '', '', +fv.tN || 50) + '개</label><label style="' + lbl + '">날짜<input type="date" id="tD" value="' + esc(fv.tD || day) + '" style="width:auto"></label></div><input id="tM" maxlength="200" value="' + esc(fv.tM || '') + '" placeholder="메모 (선택 · 학부모님도 봐요) 예: 서술형 감점, 계산 실수 주의" style="margin-top:8px">', !miss.length, has(/^[①②③]/)) +
    '<div class="tsave"><div>' + who + '<div id="tMiss" style="color:#c62828;font-size:13px;font-weight:600;margin-top:3px">' + (miss.length && s && f.subj ? '아직 안 한 것: ' + esc(miss.join(' · ')) : '') + '</div></div><button class="btn" data-a="testSave"' + (miss.length ? ' disabled' : '') + '>저장</button></div></div>' +
    '<div style="display:flex;align-items:center;gap:8px;margin:14px 0 0;flex-wrap:wrap"><p class="sub" style="margin:0">' + (V.testPast ? '최근 30일' : (day === off(0) ? '오늘' : fmtD(day)) + ' 입력한 결과') + (recent.filter(t => !t.of).length ? ' ' + recent.filter(t => !t.of).length + '건' : '') + '</p><button class="btn xs ghost" data-a="testPast">' + (V.testPast ? '오늘 것만 보기' : '지난 30일 보기') + '</button>' + (recent.length ? sortSeg : '') + '</div>' +
    (recent.length ? listHtml : '<p class="empty" style="margin:6px 0 0">' + (V.testPast ? '최근 30일' : day === off(0) ? '오늘' : '이 날') + ' 입력한 결과가 없어요</p>') + '</section>';
}

function recentLogs() {
  const l = sortLogs(D.logs).reverse().slice(0, 30);
  if (!l.length) return '<p class="empty">기록이 없어요</p>';
  return '<table><thead><tr><th>날짜</th><th>학생</th><th>과목</th><th>과정</th><th>단원</th><th>개념</th><th>문제</th><th>메모</th><th>공유</th><th></th></tr></thead><tbody>' + l.map(x => { const s = stu(x.sid); return '<tr><td>' + fmtD(x.date) + '</td><td>' + esc(s ? s.name : '?') + '</td><td>' + esc(subjOf(x)) + '</td><td>' + esc(x.course) + '</td><td>' + esc(x.unit) + (x.w && x.w < 100 ? ' <span class="sub">(' + x.w + '%)</span>' : '') + '</td><td>' + x.c + '%</td><td>' + x.p + '%</td><td>' + esc(x.cm || '') + '</td><td><button class="btn xs ghost" data-a="togSh" data-id="' + x.id + '">' + (x.sh ? '공유 중' : '비공개') + '</button></td><td class="r"><button class="btn xs ghost" data-a="delLog" data-id="' + x.id + '">삭제</button></td></tr>'; }).join('') + '</tbody></table>';
}

function hwTable(list) {
  if (!list.length) return '<p class="empty">숙제가 없어요</p>';
  return '<table><thead><tr><th>학생</th><th>숙제</th><th>범위</th><th>마감</th><th>상태</th><th>학생 메모 · 제출 사진</th><th></th></tr></thead><tbody>' + list.map(h => { const s = stu(h.sid); return '<tr><td><b>' + esc(s ? s.name : '?') + '</b></td><td>' + esc(h.title) + '</td><td>' + esc(h.range) + '</td><td>' + fmtD(h.due) + '</td><td>' + hwChip(h) + (h.redoN ? ' <span class="sub">' + (h.redoN + 1) + '번째</span>' : '') + '</td><td>' + esc(h.note || '') + (h.redo && h.st === 'todo' ? '<div class="sub" style="color:var(--bad)">↩ ' + esc(h.redo.c || '다시 제출 요청') + '</div>' : '') + (h.st === 'done' ? hwPhotosHtml(h, esc) : '') + resHtml(h, esc) +
    (V.hwChk === h.id ? '<div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap;align-items:center">' + HW_GRADES.map(([k, l, e]) => '<button class="btn xs' + ((V.hwG || 'good') === k ? '' : ' ghost') + '" data-a="hwG" data-v="' + k + '">' + e + ' ' + l + '</button>').join('') + '<input id="hwW" type="number" min="0" max="99" placeholder="틀린 수" style="width:80px"><input id="hwC" placeholder="한 줄 코멘트 (선택)" style="flex:1;min-width:160px"><button class="btn xs" data-a="hwCheck" data-id="' + h.id + '">확인 완료</button><button class="btn xs ghost" data-a="hwChkX">취소</button></div>' : '') +
    (V.hwRedo === h.id ? '<div style="display:flex;gap:6px;margin-top:6px"><input id="hwRc" placeholder="학생에게 남길 말 (예: 3, 7번 풀이 과정 써서)" style="flex:1"><button class="btn xs" data-a="hwRedoGo" data-id="' + h.id + '">요청</button><button class="btn xs ghost" data-a="hwRedoX">취소</button></div>' : '') +
    '</td><td class="r">' + (h.st === 'done' ? '<button class="btn xs" data-a="hwChk" data-id="' + h.id + '">확인</button> <button class="btn xs ghost" data-a="hwRedo" data-id="' + h.id + '">다시 제출</button> ' : h.st === 'todo' ? '<button class="btn xs ghost" data-a="hwChk" data-id="' + h.id + '" title="사진 없이 공책·프린트를 직접 받았을 때">직접 받음 · 확인</button> ' : '') + '<button class="btn xs ghost" data-a="hwDel" data-id="' + h.id + '">삭제</button></td></tr>'; }).join('') + '</tbody></table>';
}
function pHw() {
  // 확인 완료(checked)된 숙제는 [완료된 숙제 보기]를 눌러야 보여요
  const f = V.hwF; const all = D.hw.filter(h => f === 'all' || h.sid === f); const doneN = all.filter(h => h.st === 'checked').length; const list = all.filter(h => V.hwShowDone || h.st !== 'checked').sort((a, b) => (a.st === 'checked') - (b.st === 'checked') || (a.due > b.due ? 1 : -1));
  return '<h1>숙제</h1><section class="card"><h2>숙제 내기</h2><form id="hwF" class="form"><div class="ck">' + active().map(s => '<label><input type="checkbox" name="hwS" value="' + s.id + '"> ' + esc(s.name) + '</label>').join('') + '</div><div class="row3"><input id="hwT" placeholder="숙제 제목 (예: 쎈 B단계 유형 3)"><input id="hwR" placeholder="범위 (예: p.40~45 짝수)"><input type="date" id="hwD" value="' + off(2) + '"><button class="btn" type="submit">숙제 내기</button></div></form></section>' +
    '<section class="card"><div class="bar"><b>숙제 목록</b><select id="hwFilter">' + opt('all', f, '전체 학생') + active().map(s => opt(s.id, f, s.name)).join('') + '</select>' + (isOwnerMe() ? '<label class="sw" style="margin-left:auto"><input type="checkbox" id="hwLateN"' + (D.cfg && D.cfg.hwLate === false ? '' : ' checked') + '> 기한 지나면 학부모님께 알림</label>' : '') + '</div>' + (list.length ? hwTable(list) : '<p class="empty">' + (doneN ? '확인할 숙제가 없어요' : '숙제가 없어요') + '</p>') + (doneN ? '<div style="text-align:center;margin-top:10px"><button class="btn sm ghost" data-a="hwShowDone">' + (V.hwShowDone ? '완료된 숙제 숨기기' : '완료된 숙제 ' + doneN + '개 보기') + '</button></div>' : '') +
    '<p class="sub" style="margin:10px 0 0">📚 기한 전날 저녁 8시 반에 학생에게 "내일까지 숙제" 알림이 가요.' + (D.cfg && D.cfg.hwLate === false ? '' : ' 기한이 지나도 안 내면 다음 날 저녁 학부모님께도 한 번 알려요.') + '</p></section>' +
    (() => { const ym = V.hwStM || TODAY.slice(0, 7); const [y, m] = ym.split('-').map(Number); return '<section class="card"><div class="bar"><b>숙제 성실도</b><button class="btn xs ghost" data-a="hwStM" data-v="-1">‹</button><b class="mon">' + y + '년 ' + m + '월</b><button class="btn xs ghost" data-a="hwStM" data-v="1">›</button><span class="sub">마감일 기준 · 기한 내 제출은 사진 제출 기능 이후 숙제만 계산돼요</span></div>' + hwStatsHtml(hwStats(D.hw, D.students, ym), esc) + '</section>'; })();
}

/* ---------- 학교별 시험기간 ---------- */
const EXAM_T = ['1학기 중간고사', '1학기 기말고사', '2학기 중간고사', '2학기 기말고사'];
const schools = () => [...new Set(D.students.filter(s => !s.left).map(s => (s.school || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ko'));
const examLive = e => (e.end || e.start) >= TODAY;
const dday = e => { if (e.start <= TODAY) return evKind(e) === 'exam' ? '시험 중' : evKind(e) === 'off' ? '휴무 중' : '오늘'; return 'D-' + Math.round((new Date(e.start + 'T00:00') - new Date(TODAY + 'T00:00')) / 864e5); };
const KIND = { exam: '시험기간', off: '교습소 휴무', event: '특수 일정' };
const evKind = e => e.kind || 'exam';
const kindChip = e => { const k = evKind(e); return chip(KIND[k], k === 'off' ? 'bad' : k === 'event' ? 'pri' : 'warn'); };
const KIND_T = { exam: EXAM_T, off: ['교습소 휴무', '명절 연휴 휴무', '원장님 연수 휴무', '여름 휴가', '겨울 휴가'], event: ['소풍', '체험학습', '수학여행', '학교 축제', '개교기념일', '방학식', '개학식'] };
const onDay = (e, d) => e.start <= d && (e.end || e.start) >= d;
function pExam() {
  const sc = schools(); const noSc = active().filter(s => !s.school); const k = V.exK || 'exam';
  const all = [...D.exams].sort((a, b) => (examLive(b) - examLive(a)) || (a.start < b.start ? -1 : 1));
  const bySchool = sc.map(x => [x, active().filter(s => (s.school || '').trim() === x)]);
  const tgt = e => evKind(e) === 'off' ? '교습소 전체' : (e.school || '전체');
  const ym = V.schM || TODAY.slice(0, 7); const [yy, mm] = ym.split('-').map(Number);
  const items = buildItems(ym, { exams: D.exams, students: active(), birthOf: s => (D.sinfo[s.id] || {}).birth, onReady: () => render() });
  return '<h1>일정 등록' + tip('시험기간·교습소 휴무·소풍 같은 특수 일정을 등록하면 해당 학생·학부모 앱 홈에 보이고 알림이 가요') + '</h1>' +
    '<section class="card"><h2>' + yy + '년 ' + mm + '월 <span class="sub">공휴일 · 등록한 일정 · 학생 생일</span></h2><div class="bar"><button class="btn sm ghost" data-a="schM" data-v="-1">‹ 이전 달</button><button class="btn sm ghost" data-a="schM" data-v="0">이번 달</button><button class="btn sm ghost" data-a="schM" data-v="1">다음 달 ›</button></div>' + calHtml(ym, items, TODAY) + '</section><div class="grid2"><section class="card"><h2>일정 등록</h2>' +
    '<div class="bar" style="margin-bottom:10px">' + Object.entries(KIND).map(([kk, l]) => '<button class="btn sm ' + (k === kk ? '' : 'ghost') + '" data-a="exK" data-v="' + kk + '">' + l + '</button>').join(' ') + '</div><form id="examF" class="form">' +
    (k === 'off' ? '<p class="sub" style="margin:0 0 8px">교습소 전체가 쉬는 날이에요. 모든 가족에게 알림이 가고, 그날은 대시보드 예정 인원이 0명이 돼요.</p>' :
      '<label>' + (k === 'exam' ? '학교' : '대상 학교 <span class="sub">비우면 전체 학생</span>') + '<input id="exS" list="exSL" placeholder="예: 동탄중" autocomplete="off"><datalist id="exSL">' + sc.map(x => '<option value="' + esc(x) + '">').join('') + '</datalist></label>') +
    '<label>' + (k === 'exam' ? '시험' : '일정 이름') + '<input id="exT" list="exTL" placeholder="' + (k === 'exam' ? '예: 2학기 기말고사' : k === 'off' ? '예: 추석 연휴 휴무' : '예: 소풍') + '" autocomplete="off"><datalist id="exTL">' + KIND_T[k].map(x => '<option value="' + x + '">').join('') + '</datalist></label>' +
    '<div class="row2"><label>시작일<input type="date" id="exA"></label><label>끝나는 날<input type="date" id="exB"></label></div><label>메모 (선택)<input id="exM" placeholder="' + (k === 'exam' ? '예: 수학 12/3(수) 2교시' : k === 'off' ? '예: 보충은 따로 안내드려요' : '예: 그날은 오후 6시 등원') + '"></label><button class="btn" type="submit">등록하고 알림 보내기</button></form>' +
    (k === 'exam' && noSc.length ? '<p class="sub">학교 미입력: ' + noSc.map(s => esc(s.name)).join(', ') + ' → 학생 관리 › 재학 학교에서 넣어 주세요.</p>' : '') + '</section>' +
    '<section class="card"><h2>학교별 학생</h2>' + (bySchool.length ? '<table><tbody>' + bySchool.map(([x, l]) => { const nx = D.exams.filter(e => evKind(e) === 'exam' && e.school === x && examLive(e)).sort((a, b) => a.start < b.start ? -1 : 1)[0]; return '<tr><td><b>' + esc(x) + '</b></td><td>' + l.map(s => esc(s.name)).join(', ') + '</td><td class="r">' + (nx ? chip(esc(nx.title) + ' ' + dday(nx), 'warn') : '<span class="sub">시험 일정 없음</span>') + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="empty">학교가 입력된 학생이 없어요</p>') + '</section></div>' +
    '<section class="card"><h2>등록된 일정 <span class="sub">' + all.length + '건</span></h2>' + (all.length ? '<table><thead><tr><th>종류</th><th>대상</th><th>일정</th><th>기간</th><th>메모</th><th>상태</th><th></th></tr></thead><tbody>' + all.map(e => '<tr><td>' + kindChip(e) + '</td><td><b>' + esc(tgt(e)) + '</b></td><td>' + esc(e.title) + '</td><td>' + fmtD(e.start) + (e.end && e.end !== e.start ? ' ~ ' + fmtD(e.end) : '') + '</td><td>' + esc(e.memo || '') + '</td><td>' + (examLive(e) ? chip(dday(e), 'warn') : chip('끝남')) + '</td><td class="r"><button class="btn xs ghost" data-a="exDel" data-id="' + e.id + '">삭제</button></td></tr>').join('') + '</tbody></table>' : '<p class="empty">아직 등록된 일정이 없어요</p>') + '</section>';
}
/* ---------- 재학 학교 일괄 등록 ---------- */
function pSchool() {
  const st = active(); const sc = schools(); const no = st.filter(s => !s.school);
  const f = V.schF || 'all'; const list = f === 'none' ? no : f === 'all' ? st : st.filter(s => (s.school || '') === f);
  const dl = '<datalist id="scAll">' + sc.map(x => '<option value="' + esc(x) + '">').join('') + '</datalist>';
  return '<p class="sub" style="margin:0 0 10px">학생별 학교를 넣고 [저장] · 여러 명을 골라 한 번에 넣을 수도 있어요</p>' + dl +
    '<div class="grid2"><section class="card"><h2>학교별 인원</h2><table><tbody>' + sc.map(x => '<tr><td><b>' + esc(x) + '</b></td><td>' + st.filter(s => s.school === x).length + '명</td><td class="sub">' + st.filter(s => s.school === x).map(s => esc(s.name)).join(', ') + '</td></tr>').join('') + '<tr><td><b>미입력</b></td><td>' + no.length + '명</td><td class="sub">' + no.map(s => esc(s.name)).join(', ') + '</td></tr></tbody></table></section>' +
    '<section class="card"><h2>선택한 학생에게 한 번에 넣기</h2><form id="schBulkF" class="form"><label>학교 이름<input id="schBulk" list="scAll" placeholder="예: 동탄중" autocomplete="off"></label><p class="sub">아래 표에서 학생을 체크한 뒤 [선택 학생에게 적용]을 누르세요.</p><button class="btn" type="submit">선택 학생에게 적용</button></form></section></div>' +
    '<section class="card"><div class="bar" style="margin-bottom:10px"><b>보기</b> ' + [['all', '전체 ' + st.length], ['none', '미입력 ' + no.length]].concat(sc.map(x => [x, x])).map(([k, l]) => '<button class="btn xs ' + (f === k ? '' : 'ghost') + '" data-a="schF" data-v="' + esc(k) + '">' + esc(l) + '</button>').join(' ') + '</div>' +
    '<form id="schF"><table><thead><tr><th style="width:36px"><input type="checkbox" id="schAllCk" title="모두 선택"></th><th>이름</th><th>학년</th><th>학교</th></tr></thead><tbody>' +
    (list.length ? list.map(s => '<tr><td><input type="checkbox" name="schCk" value="' + s.id + '"></td><td><b>' + esc(s.name) + '</b></td><td>' + esc(s.grade) + '</td><td><input id="sc_' + s.id + '" data-sid="' + s.id + '" list="scAll" value="' + esc(s.school || '') + '" placeholder="학교 이름" autocomplete="off" style="max-width:260px"></td></tr>').join('') : '<tr><td colspan="4" class="empty">해당하는 학생이 없어요</td></tr>') +
    '</tbody></table><div class="mf"><span style="flex:1"></span><button class="btn" type="submit">변경 내용 저장</button></div></form></section>';
}
/* ---------- 정산 (원장님만) : 월별 원비 · 식대 ---------- */
const DAYS6 = ['월', '화', '수', '목', '금', '토'];
const FIN_MAX = 20; // 기존 엑셀과 같은 한 달 최대 학생 줄 수
const won = n => (n === '' || n == null) ? '' : Number(n).toLocaleString('ko-KR');
const finSet = () => Object.assign({ meal: 8000, cap1: 6, cap2: 9, sibPct: 10, longAmt: 40000 }, D.finSet || {});
// 할인: 형제(정가의 %) + 장기수강(정액). 체크하면 할인 칸이 자동으로 채워져요 (직접 고쳐 써도 돼요)
const isLong = r => r.lng != null ? !!r.lng : +r.disc === finSet().longAmt;
const autoDisc = r => { const set = finSet(); const v = (r.sib ? Math.round((+r.price || 0) * set.sibPct / 100) : 0) + (isLong(r) ? set.longAmt : 0); r.disc = v ? v : ''; };
const ymOf = d => d.slice(0, 7);
const ymLabel = ym => ym.replace('-', '.');
const daysIn = ym => new Date(+ym.slice(0, 4), +ym.slice(5, 7), 0).getDate();
const dateOf = (ym, d) => ym + '-' + pad(d);
const finMonths = () => Object.keys(D.fin || {}).sort().reverse();
const clone = o => JSON.parse(JSON.stringify(o || {}));
const numOr = v => (v === '' || v == null || isNaN(+v)) ? '' : +v;
function calcRow(r, meals, set, books) {
  const wk = (r.d || []).filter(Boolean).length;
  const fee = (r.price === '' || r.price == null) && (r.disc === '' || r.disc == null) ? '' : (+r.price || 0) - (+r.disc || 0);
  const mealN = r.name ? ((meals || {})[r.name] || []).length : 0;
  const bookPrev = r.name ? bookOf(r, books) : 0;
  const mealAmt = mealN * set.meal; return { wk, fee, mealN, mealAmt, bookPrev, total: (+fee || 0) + mealAmt + bookPrev };
}
// 교재비도 후불: ○월에 발생한 교재비(bookAmt)는 다음 달 정산에 청구
const billBooks = m => { const o = {}; const p = m && m.ym && D.fin[prevYm(m.ym)]; ((p && p.rows) || []).forEach(r => { const v = +r.bookAmt || 0; if (v && r.name) { const k = r.sid || 'n:' + r.name; o[k] = (o[k] || 0) + v; } }); return o; };
const bookOf = (r, b) => (b && ((r.sid && b[r.sid]) || b['n:' + r.name])) || 0;
// 납부: 원비·식대·교재비 따로 체크 (예전 paid 하나는 셋 다 낸 것으로)
const PAYK = [['paidFee', '원비', 'fee'], ['paidMeal', '식대', 'mealAmt'], ['paidBook', '교재비', 'bookPrev']];
const paidK = (r, k) => r[k] || r.paid || '';
const unpaidParts = (r, c) => PAYK.filter(([k, , a]) => (+c[a] || 0) > 0 && !paidK(r, k)).map(([k, l, a]) => ({ k, l, amt: +c[a] }));
// 식대는 후불: ○월 정산에는 전월(○-1월) 식대 출석표의 횟수가 청구돼요 (원비는 선불로 그달 것)
const prevYm = ym => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 2, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
const billMeals = m => (m && m.ym && D.fin[prevYm(m.ym)] && D.fin[prevYm(m.ym)].meals) || {};
const monL = ym => +ym.slice(5) + '월';
function calcMonth(m, set) {
  set = set || finSet(); const rows = (m.rows || []).filter(r => r.name || r.price);
  const bm = billMeals(m); const bb = billBooks(m); const cs = rows.map(r => calcRow(r, bm, set, bb));
  const sum = k => cs.reduce((a, c) => a + (+c[k] || 0), 0);
  const staff = ((bm['원장'] || []).length + (bm['부원장'] || []).length) * set.meal;
  const perDay = DAYS6.map((_, k) => rows.filter(r => (r.d || [])[k]).length);
  return { n: rows.filter(r => r.name).length, fee: sum('fee'), disc: rows.reduce((a, r) => a + (+r.disc || 0), 0), price: rows.reduce((a, r) => a + (+r.price || 0), 0), meal: sum('mealAmt'), mealN: sum('mealN'), book: sum('bookPrev'), bookNow: rows.reduce((a, r) => a + (+r.bookAmt || 0), 0), total: sum('total'), staff, wk: sum('wk'), perDay };
}
const finCur = () => V.finEdit && V.finEdit.ym === V.ym ? V.finEdit : null;
function finOpen(ym) { V.ym = ym; V.finEdit = D.fin[ym] ? clone(D.fin[ym]) : null; V.finDirty = false; }
let finT = null;
function finTouch() {
  V.finDirty = true; V.finSaving = 'pending'; clearTimeout(finT);
  finT = setTimeout(async () => {
    const m = V.finEdit; if (!m) return; V.finSaving = 'saving'; sr();
    try { await setDoc(doc(db, 'fin', 'm_' + m.ym), m); V.finDirty = false; V.finSaving = 'saved'; } catch (e) { V.finSaving = 'error'; fail(e, '정산을 저장하지 못했어요. 인터넷 연결을 확인해 주세요.'); }
    sr();
  }, 700);
}
const saveBadge = () => V.finSaving === 'saving' || V.finSaving === 'pending' ? chip('저장 중...', 'warn') : V.finSaving === 'error' ? chip('저장 실패', 'bad') : chip('자동 저장됨', 'ok');
const rowStu = r => r.sid ? stu(r.sid) : D.students.find(x => x.name === r.name);
const blankRow = s => ({ name: s.name, sid: s.id, course: '', d: [0, 0, 0, 0, 0, 0], price: '', disc: '', extra: '', book: '', memo: '' });
// 이번 달·다음 달 정산에는 재원생이 자동으로 들어가요 (학생은 학생명부에서만 추가)
// 정산 줄 자동 맞춤: 학생명부의 첫 등록일이 그달 말일 이전인 재원생만 들어와요 (다음 달 1일 시작이면 그 달부터)
const joinedOf = s => (D.sinfo[s.id] || {}).joined || '';
// 등록 순서: 학생명부의 첫 등록일이 빠른 순 (없는 학생은 맨 뒤, 같은 날이면 이름순)
const byJoin = (a, b) => (joinedOf(a) || '9999') .localeCompare(joinedOf(b) || '9999') || a.name.localeCompare(b.name, 'ko');
const inMonth = (s, ym) => { const j = joinedOf(s); return !j || j.slice(0, 7) <= ym; };
const blankFinRow = r => !r.price && !r.disc && !r.extra && !r.book && !r.bookAmt && !r.memo && !(r.d || []).some(Boolean);
function finSync(m) {
  if (!m || m.ym < ymOf(TODAY)) return false; m.rows = m.rows || []; let ch = false;
  for (const s of active()) { const r = m.rows.find(x => x.sid === s.id || (!x.sid && x.name === s.name));
    if (!inMonth(s, m.ym)) { if (r && blankFinRow(r) && !((m.meals || {})[r.name] || []).length) { m.rows.splice(m.rows.indexOf(r), 1); ch = true; } continue; }
    if (!r) { if (m.rows.length < FIN_MAX) { m.rows.push(blankRow(s)); ch = true; } } else if (!r.sid || r.name !== s.name) { if (r.name !== s.name && m.meals && m.meals[r.name]) { m.meals[s.name] = m.meals[r.name]; delete m.meals[r.name]; } r.sid = s.id; r.name = s.name; ch = true; } }
  return ch;
}
/* ---------- 진단·상담 (무료 정밀진단 → 등록) ---------- */
const CONSULT = 'https://themilchak-math.github.io/consult.html';
const formOf = l => (l && l.tok && D.forms[l.tok]) || null;
const formUrl = (tok, w) => CONSULT + '?t=' + tok + (w ? '&w=' + w : '');
const formChips = f => !f ? '' : f.st === 'remote' ? chip('📝 비대면 입학신청서 ✓', 'ok') : [['student', '학생 설문'], ['parent', '학부모 설문'], ['apply', '입학신청서']].map(([k, t]) => chip(t + (f[k] ? ' ✓' : ''), f[k] ? 'ok' : '')).join(' ') + (f.st !== 'open' ? ' ' + chip('링크 닫힘', '') : '');
// 진단 추가 창: 이름·어머님 번호·학생 번호가 다 맞아야 저장 버튼이 켜져요
window.__leadV = f => { const ph = x => /^01\d{8,9}$/.test(String(x && x.value || '').replace(/\D/g, '')); const ok = !!(f.ldN && f.ldN.value.trim()) && ph(f.p_ldM) && ph(f.p_ldP); f.querySelectorAll('[type=submit]').forEach(b => { b.disabled = !ok; }); };
const BOOK_URL = CONSULT + '?book=1';
const bookText = () => '[더밀착수학교습소] 무료 정밀진단 예약 안내\n\n안녕하세요, 더밀착수학교습소입니다.\n아래 링크에서 학생 정보와 희망 일정을 적어 주시면 확인 후 진단 날짜를 확정해 연락드릴게요. (1분)\n▶ ' + BOOK_URL + '\n\n진단 테스트(약 1시간) 후 1:1 결과 브리핑으로 아이의 실력과 공부 습관을 정확히 짚어 드려요.';
const bookSms = () => 'sms:' + (isIOSdev() ? '&' : '?') + 'body=' + encodeURIComponent(bookText());
const formSmsText = (l, w) => w === 'apply' ? '[더밀착수학교습소] ' + l.name + ' 학생 학부모님, 안녕하세요.\n아래 링크에서 입학신청서를 작성해 주세요. (약 5분)\n반·희망 요일·등원 시각을 고르고 서명하시면 접수돼요.\n접수되면 교습비 결제 안내(결제선생 청구서)를 보내 드려요.\n▶ ' + formUrl(l.tok, 'apply') : w === 'student' ? '[더밀착수학교습소] ' + l.name + ' 학생, 반가워요!\n진단 테스트 전에 학생 설문을 작성해 주세요. (5분, 시험 아니에요)\n▶ ' + formUrl(l.tok, 'student') : '[더밀착수학교습소] ' + l.name + ' 학생 학부모님, 안녕하세요.\n정밀진단 상담 전에 학부모 사전 진단 설문을 작성해 주세요. (약 10분)\n작성해 주신 내용은 1:1 결과 브리핑과 맞춤 처방에 그대로 반영해요.\n▶ ' + formUrl(l.tok, 'parent');
const smsBtns = (l, cls) => (l.pMother || l.pFather) && !(formOf(l) && formOf(l).apply) && l.st !== 'enrolled' ? '<button type="button" class="btn ' + cls + ' ghost" data-a="formSms" data-w="apply" data-id="' + l.id + '">📝 입학신청서 문자</button> ' + smsBtns0(l, cls) : smsBtns0(l, cls);
const smsBtns0 = (l, cls) => (l.pMother || l.pFather ? '<button type="button" class="btn ' + cls + ' ghost" data-a="formSms" data-w="parent" data-id="' + l.id + '">💬 학부모 설문 문자</button>' : '') + (l.pStudent ? ' <button type="button" class="btn ' + cls + ' ghost" data-a="formSms" data-w="student" data-id="' + l.id + '">💬 학생 설문 문자</button>' : '');
const LOGIC = ['체계적', '식 생략 많음', '개념 적용 흔들림', '속도 느림'], STUCK = ['', '끝까지 시도', '조건 해석 부족', '포기·찍기'];
const newTok = () => Array.from(crypto.getRandomValues(new Uint8Array(18)), b => b.toString(36).padStart(2, '0')).join('').slice(0, 28);
const DAYS_IDX = { 월: 0, 화: 1, 수: 2, 목: 3, 금: 4, 토: 5 };
function formBox(l) {
  const f = formOf(l);
  if (f && f.st === 'remote') return '<div class="card" style="background:var(--soft);border:0;margin:10px 0"><b>📝 비대면 입학신청서</b> ' + formChips(f) + '<div class="bar" style="margin-top:8px"><a class="btn sm" target="_blank" href="./brief.html?id=' + l.id + '&doc=apply">🖨 입학신청서 보기</a><span class="sub">확인 후 목록에서 [등록 처리]를 누르면 신청서 내용이 학생명부·정산으로 넘어가요</span></div></div>';
  if (!f) return '<div class="card" style="background:var(--soft);border:0;margin:10px 0"><b>📋 상담 서류 (태블릿 · 학부모님 폰)</b><p class="sub" style="margin:4px 0 8px">학생 설문 · 학부모 사전 진단 설문 · 입학신청서를 종이 대신 화면으로 받아요. 적은 내용이 결과 브리핑과 등록 처리에 바로 이어져요.</p><button type="button" class="btn sm" data-a="formNew" data-id="' + l.id + '">상담 시작 · 서류 링크 만들기</button></div>';
  return '<div class="card" style="background:var(--soft);border:0;margin:10px 0"><b>📋 상담 서류</b> ' + formChips(f) +
    '<div class="bar" style="margin-top:8px;flex-wrap:wrap"><a class="btn sm" target="_blank" href="' + esc(formUrl(l.tok)) + '">태블릿에서 열기</a><button type="button" class="btn sm ghost" data-a="formQR" data-id="' + l.id + '">' + (V.formQR === l.id ? 'QR 닫기' : '학부모님 폰 QR') + '</button><button type="button" class="btn sm ghost" data-a="formCopy" data-id="' + l.id + '">링크 복사</button>' + smsBtns(l, 'sm') +
    '<a class="btn sm ghost" target="_blank" href="./brief.html?id=' + l.id + '">📊 결과 브리핑</a>' + (f.apply ? '<a class="btn sm ghost" target="_blank" href="./brief.html?id=' + l.id + '&doc=apply">🖨 입학신청서</a>' : '') +
    (f.st === 'open' ? '<button type="button" class="btn sm ghost" data-a="formClose" data-id="' + l.id + '">링크 닫기</button>' : '<button type="button" class="btn sm ghost" data-a="formOpen" data-id="' + l.id + '">링크 다시 열기</button>') + '</div>' +
    (V.formQR === l.id ? '<div style="text-align:center;margin-top:10px"><div id="formQRBox" style="display:inline-block;padding:12px;background:#fff;border-radius:14px"></div><p class="sub">학부모님 폰 카메라로 찍으면 설문이 바로 열려요</p></div>' : '') + '</div>';
}
// 비대면 입학신청서(join.html → consult.html?remote=1)가 들어오면 진단·상담 목록에 한 줄로 만들어요 (id가 고정이라 여러 기기에서 열려 있어도 한 번만)
const adoptRemote = () => adoptForms(db, { forms: D.forms, leads: D.leads, today: TODAY });
// 등록하지 않은 진단 기록의 마지막 활동일(수정일·진단일·만든 날 중 가장 늦은 날)이 1년 지났으면 파기 대상 — 예약만 하고 안 온 기록·비대면 신청서도 포함
const leadLastDay = l => [l.up, l.date, l.ts ? ds(new Date(l.ts)) : ''].filter(x => typeof x === 'string' && /^\d{4}-\d\d-\d\d$/.test(x)).sort().pop() || '';
const leadExpired = l => l.st !== 'enrolled' && leadLastDay(l) && leadLastDay(l) < off(-365);
// 개인정보 처리방침: 등록 안 한 진단 기록은 마지막 상담 후 1년 지나야 삭제 · 등록한 학생 기록은 퇴원 후 1년에 학생 정보와 같이 파기 (그 전엔 강제 삭제 없음)
const leadDelWhen = l => { if (l.st === 'enrolled') return '등록한 학생 기록은 학생이 퇴원하고 1년 뒤 [학생 › 정보 파기]에서 같이 지워져요'; const d = leadLastDay(l); if (!d) return '마지막 상담 날짜가 없어서 아직 지울 수 없어요'; const due = addYear(d); return due <= TODAY ? '' : due.replace(/-/g, '.') + '부터 삭제할 수 있어요 (마지막 상담 후 1년 · 개인정보 처리방침)'; };
const leadDelBtn = (l, cls) => { if (!isOwnerMe()) return ''; const why = leadDelWhen(l); if (why) return '<button type="button" class="btn ' + cls + ' ghost" data-a="leadDel" data-id="' + l.id + '" title="' + esc(why) + '" style="opacity:.5">🔒 삭제</button>'; // 누르면 언제부터 지울 수 있는지 알려 줘요
  return '<button type="button" class="btn ' + cls + ' ghost danger" data-a="leadDel" data-id="' + l.id + '"' + (V.confirmLeadDel === l.id ? ' style="background:var(--acc);color:#fff"' : '') + ' title="보관 기간(1년)이 지나 삭제할 수 있어요">' + (V.confirmLeadDel === l.id ? '한 번 더 누르면 영구 삭제' : '삭제 (보관 기간 지남)') + '</button>'; };
const leadDays = l => l.date ? fmtD(l.date) + (l.time ? ' ' + l.time : '') : '<span class="sub">' + (l.remote ? '비대면 신청' : '날짜 미정') + '</span>';
const leadTel = l => leadPhone(l) ? '<a class="btn xs ghost" href="tel:' + esc(leadPhone(l)) + '">📞 ' + esc(fmtP(leadPhone(l))) + '</a>' : '';
// 입학신청서가 들어온 진행 중 기록 = 결제 받을 차례: 청구서 보내기 → 납부 완료 누르면 자동 등록
const billOf = l => { const ap = formOf(l) && formOf(l).apply; if (!ap) return null; const cl = CLASSES.find(c => c.k === ap.cls); return { amt: +ap.price || 0, cls: cl ? cl.label : '', phone: digits(ap.gPhone) || l.pMother || l.pFather || '' }; };
const payLeads = () => D.leads.filter(l => (l.st === 'booked' || l.st === 'done') && billOf(l));
function payRow(l, dash) {
  const b = billOf(l); const own = isOwnerMe();
  const info = esc([b.cls, b.amt ? won(b.amt) + '원' : '', b.phone && '보호자 ' + fmtP(b.phone)].filter(Boolean).join(' · '));
  const msg = !l.billSent ? '<b style="color:#00a37a">💳 입학신청서 접수 · 결제선생 청구서를 보내 주세요</b>' : '<b style="color:var(--warn)">⏳ 청구서 보냄(' + esc(l.billSent.slice(5).replace('-', '/')) + ') · 납부 기다리는 중</b>';
  const btns = !own ? '' : (!l.billSent ? (b.amt ? '<button class="btn xs ghost" data-a="billCopy" data-id="' + l.id + '">금액 복사</button>' : '') + '<a class="btn xs" style="background:#00c896" href="' + PAYSSAM_URL + '" target="_blank" rel="noopener">💳 결제선생 열기</a><button class="btn xs ghost" data-a="billSent" data-id="' + l.id + '">청구서 보냈어요</button>' : '') +
    '<button class="btn ' + (l.billSent ? 'sm' : 'xs ghost') + '" style="' + (l.billSent ? 'background:var(--ok)' : '') + '" data-a="leadPaid" data-id="' + l.id + '">✓ 납부 완료 → 학생 등록</button>';
  if (dash) return '<div class="row" style="flex-wrap:wrap;gap:6px"><div class="grow"><b>' + esc(l.name) + '</b> <span class="sub">' + esc(l.grade || '') + '</span><div class="sub">' + msg + ' · ' + info + '</div></div>' + btns + '</div>';
  return '<div class="payx"><div class="sub">' + msg + ' · ' + info + '</div><div class="bar" style="margin:6px 0 0">' + btns + '</div></div>';
}
function leadDash() {
  const t = leadTodo(D.leads, TODAY, off(1)); const pay = payLeads(); t.remote = t.remote.filter(l => !pay.includes(l)); if (!t.n && !pay.length) return '';
  const row = (l, sub) => '<div class="row" style="flex-wrap:wrap;gap:6px"><div class="grow"><b>' + esc(l.name) + '</b> <span class="sub">' + esc(l.grade || '') + ' ' + esc(l.school || '') + '</span><div class="sub">' + sub + '</div></div>' + leadTel(l) + '<button class="btn xs" data-a="modal" data-v="lead" data-id="' + l.id + '">기록</button></div>';
  return '<section class="card hl"><h2>🔎 진단·상담</h2>' +
    t.soon.map(l => row(l, (l.date === TODAY ? '<b>오늘</b> ' : '내일 ') + (l.time || '') + ' 정밀진단 예약 · ' + esc(l.src || ''))).join('') +
    t.late.map(l => row(l, fmtD(l.date) + ' 진단 · <b style="color:var(--warn)">결과를 아직 안 적었어요</b>')).join('') +
    (t.fresh || []).map(l => row(l, '<b style="color:var(--pri)">📅 학부모님이 진단을 신청했어요</b>' + (l.date ? ' · 희망 ' + fmtD(l.date) + ' ' + (l.time || '') : '') + ' · 날짜 확정 후 [기록]에서 저장')).join('') +
    t.remote.map(l => row(l, '<b style="color:var(--pri)">📝 비대면 입학신청서가 들어왔어요</b> · [진단·상담]에서 확인 후 등록 처리')).join('') +
    pay.map(l => payRow(l, true)).join('') +
    t.call.map(l => row(l, '<b style="color:var(--acc)">연락할 날 ' + fmtD(l.next) + '</b> · ' + (l.react ? esc(l.react) + ' · ' : '') + esc((l.memo || l.rec || '').slice(0, 40)))).join('') + '</section>';
}
// 진단 기록 → 학생 등록 (입학신청서 내용으로 학생·앱 연결 번호·학생명부·이번 달 정산 줄). paid면 정산 원비 납부 체크까지
async function enrollLead(l, paid) {
  const r = await enrollFromLead(db, l, formOf(l), { members: D.members, today: TODAY, paid });
  if (V.finEdit && V.finEdit.ym === TODAY.slice(0, 7) && !V.finDirty) { V.finEdit = null; V.ym = null; } // 정산을 다시 열 때 새 줄이 보이게
  return r;
}
function pLeads() {
  const all = D.leads; const t = V.leadT || 'open';
  const groups = { open: all.filter(l => l.st === 'booked' || l.st === 'done'), enrolled: all.filter(l => l.st === 'enrolled'), lost: all.filter(l => l.st === 'lost'), all };
  const ord = l => l.st === 'booked' ? '0' + (l.date || '9') : l.st === 'done' ? '1' + (l.next || '9') : '2' + String(9e15 - (l.ts || 0));
  const list = groups[t].slice().sort((a, b) => ord(a).localeCompare(ord(b)));
  const ym = TODAY.slice(0, 7); const mon = all.filter(l => (l.date || '').startsWith(ym) && l.st !== 'booked'); const monE = mon.filter(l => l.st === 'enrolled').length;
  const tot = all.filter(l => l.st === 'enrolled' || l.st === 'lost'); const totE = tot.filter(l => l.st === 'enrolled').length;
  const old = all.filter(leadExpired);
  const stc = { booked: 'pri', done: 'warn', enrolled: 'ok', lost: '' };
  const tabs = '<div class="seg">' + ['open', 'enrolled', 'lost', 'all'].map(k => '<button class="' + (t === k ? 'on' : '') + '" data-a="leadT" data-v="' + k + '">' + { open: '진행 중', enrolled: '등록함', lost: '등록 안 함', all: '전체' }[k] + ' <b>' + groups[k].length + '</b></button>').join('') + '</div>';
  // 한 학생 = 카드 한 장: 위(누구·언제·상태) / 가운데(진단 결과) / 아래(지금 할 일 버튼 하나 + 나머지는 작게)
  const card = l => {
    const f = formOf(l); const live = l.st === 'booked' || l.st === 'done';
    const st = chip(l.remote && l.st === 'booked' ? '신청서 접수' : l.selfBook && l.st === 'booked' ? (l.date ? '희망 ' : '') + '예약 신청' : stLabel(l.st), stc[l.st]) + (l.fresh ? ' ' + chip('새 신청', 'warn') : '');
    const res = [l.level && '수준 ' + l.level, l.weak && '약점 ' + l.weak, l.rec && '추천 ' + l.rec].filter(Boolean).join(' · ');
    // 지금 할 일(파란 버튼 하나)
    let main = '';
    if (live) {
      if (f && f.st === 'remote') main = '<a class="btn sm" target="_blank" href="./brief.html?id=' + l.id + '&doc=apply">🖨 입학신청서 보기</a>';
      else if (!f) main = '<button class="btn sm" data-a="formNew" data-id="' + l.id + '">📋 상담 시작 (서류 링크 만들기)</button>';
      else if (l.st === 'booked') main = '<a class="btn sm" target="_blank" href="' + esc(formUrl(l.tok)) + '">📋 태블릿에서 서류 열기</a>';
      else main = '<button class="btn sm" data-a="modal" data-v="lead" data-id="' + l.id + '">✏️ 상담 기록 적기</button>';
    }
    const sub = [];
    if (live && f && f.st !== 'remote') { if (l.st !== 'booked') sub.push('<a class="btn xs ghost" target="_blank" href="' + esc(formUrl(l.tok)) + '">📋 태블릿</a>'); sub.push('<a class="btn xs ghost" target="_blank" href="./brief.html?id=' + l.id + '" title="브리핑 화면에서 문자·링크로 학부모님께 보낼 수 있어요">📊 결과 브리핑 · 보내기</a>' + (l.share ? ' ' + chip('브리핑 보냄' + (l.shareAt ? ' ' + l.shareAt : ''), 'ok') : '')); if (f.apply) sub.push('<a class="btn xs ghost" target="_blank" href="./brief.html?id=' + l.id + '&doc=apply">🖨 신청서</a>'); }
    if (live && !(f && f.st === 'remote')) sub.push(smsBtns(l, 'xs'));
    if (!live && f) sub.push(docLinks(l, 'xs'));
    if (!main.includes('상담 기록')) sub.push('<button class="btn xs ghost" data-a="modal" data-v="lead" data-id="' + l.id + '">✏️ 기록</button>');
    const end = [];
    const pb = live && billOf(l);
    if (live && isOwnerMe()) end.push(pb ? '<button class="btn xs ghost" data-a="leadEnroll" data-id="' + l.id + '" title="현금 등 결제선생 밖에서 받은 경우">결제 없이 등록</button>' : l.st === 'done' ? '<button class="btn sm" style="background:var(--ok)" data-a="leadEnroll" data-id="' + l.id + '">✓ 등록 처리</button>' : '<button class="btn xs ghost" data-a="leadEnroll" data-id="' + l.id + '">등록 처리</button>');
    if (live) end.push('<button class="btn xs ghost" data-a="leadLost" data-id="' + l.id + '">등록 안 함</button>');
    if (l.st === 'lost') end.push('<button class="btn xs ghost" data-a="leadReopen" data-id="' + l.id + '">다시 진행</button>');
    end.push(leadDelBtn(l, 'xs'));
    return '<div class="lc' + (l.fresh ? ' fresh' : '') + '"><div class="lh"><div><b class="nm">' + esc(l.name) + '</b> <span class="sub">' + esc([l.grade, l.school].filter(Boolean).join(' · ')) + '</span></div>' +
      '<div class="lm">📅 ' + leadDays(l) + (l.src ? ' <span class="sub">· ' + esc(l.src) + '</span>' : '') + '</div><div class="ls">' + st + '</div><div class="lt">' + leadTel(l) + '</div></div>' +
      ((f && f.st !== 'remote') || l.react || (l.st === 'done' && l.next) ? '<div class="lf">' + (f && f.st !== 'remote' ? '<span class="sub">서류</span> ' + formChips(f) : '') + (l.react ? ' <span class="sub">· 반응</span> ' + esc(l.react) : '') + (l.st === 'done' && l.next ? ' <span' + (l.next <= TODAY ? ' style="color:var(--acc);font-weight:700"' : ' class="sub"') + '>· 연락할 날 ' + fmtD(l.next) + '</span>' : '') + '</div>' : '') +
      (res || l.memo ? '<div class="lr">' + (res ? '<div>' + esc(res) + '</div>' : '') + (l.memo ? '<div class="sub">' + esc(l.memo) + '</div>' : '') + '</div>' : '') +
      (pb ? payRow(l) : '') + '<div class="la">' + main + sub.join(' ') + '<span style="flex:1"></span>' + end.join(' ') + '</div></div>';
  };
  return '<h1>진단·상담' + tip('무료 정밀진단 예약 → 진단 결과·상담 기록 → 등록하면 학생으로 바로 넘어가요') + '</h1>' +
    '<div class="bar"><button class="btn" data-a="modal" data-v="lead">+ 진단 직접 입력</button><span class="grp"><span class="sub">예약 신청 링크</span><a class="btn sm ghost" href="' + esc(bookSms()) + '" title="어머님께 진단 예약 신청 링크를 문자로 보내요">💬 문자로 보내기</a><button class="btn sm ghost" data-a="bookCopy" title="카톡·블로그 등에 붙여넣기">🔗 복사</button></span><button class="btn sm ghost" data-a="guidePrint">🖨 교습소 안내문 인쇄</button></div>' +
    '<div class="bar">' + tabs + '<span style="flex:1"></span><span class="sub">이번 달 진단 ' + mon.length + '건 · 등록 ' + monE + '건' + (tot.length ? ' · 누적 등록률 ' + Math.round(totE / tot.length * 100) + '%' : '') + '</span></div>' +
    (list.length ? list.map(card).join('') : '<section class="card"><p class="empty">' + (t === 'open' ? '진행 중인 진단이 없어요. 위 [💬 문자로 보내기]로 어머님께 예약 신청 링크를 보내거나 [+ 진단 직접 입력]을 쓰세요' : '없어요') + '</p></section>') +
    (old.length && isOwnerMe() ? '<p class="sub">등록하지 않고 1년이 지난 진단 기록 ' + old.length + '건이 있어요 (개인정보 처리방침: 1년 후 파기) <button class="btn xs ghost danger" data-a="leadClean">정리하기</button></p>' : '');
}
// 미납: 학부모 총 납부액이 있는데 납부 체크가 안 된 줄
const unpaidOf = (m, set) => { const bm = billMeals(m), bb = billBooks(m); const l = ((m && m.rows) || []).filter(r => r.name).map(r => ({ r, u: unpaidParts(r, calcRow(r, bm, set, bb)) })).filter(x => x.u.length); return { n: l.length, amt: l.reduce((a, x) => a + x.u.reduce((b, y) => b + y.amt, 0), 0), names: l.map(x => x.r.name + '(' + x.u.map(y => y.l).join('·') + ')') }; };
const PAYSSAM_URL = 'https://manager.payssam.kr/dashboard';
function pFin() {
  if (!isOwnerMe()) return '<h1>정산</h1><section class="card"><p class="empty">원장님만 볼 수 있어요</p></section>';
  const ms = finMonths(); const set = finSet();
  if (!V.ym || (!D.fin[V.ym] && !finCur())) { if (ms.length) finOpen(ms.includes(ymOf(TODAY)) ? ymOf(TODAY) : ms[0]); }
  const m = finCur(); if (m && finSync(m)) finTouch();
  const head = '<h1>정산' + tip('원비 = 정가 − 할인 (교습소 수입) · 식대는 별도 사업자 청구 · 학부모 총 납부액 = 이번 달 원비(선불) + 전월 식대(후불)') + '</h1>' +
    '<div class="bar">' + ms.map(ym => '<button class="btn sm ' + (ym === V.ym ? '' : 'ghost') + '" data-a="finYm" data-v="' + ym + '">' + ymLabel(ym) + '</button>').join(' ') +
    ' <button class="btn sm" data-a="finNew">+ 새 달 만들기</button><span style="flex:1"></span><a class="btn sm" href="' + PAYSSAM_URL + '" target="_blank" rel="noopener" style="background:#00c896;border-color:#00c896">💳 결제선생 열기</a> <label class="btn sm ghost" style="cursor:pointer">엑셀 불러오기<input type="file" id="xlIn" accept=".xlsx" hidden></label> <button class="btn sm ghost" data-a="xlOut">엑셀로 내보내기</button></div>';
  if (!m) return head + '<section class="card"><p class="empty">아직 정산 자료가 없어요. [엑셀 불러오기]로 기존 파일을 가져오거나 [+ 새 달 만들기]를 누르세요.</p></section>' + finSummary() + finSettings(set);
  const C = calcMonth(m, set); const ym = m.ym; const P = 'fn_' + ym.replace('-', '') + '_';
  const studs = D.students.filter(s => !s.left).map(s => s.name);
  const rows = (m.rows || []).map((r, i) => {
    const c = calcRow(r, billMeals(m), set, billBooks(m)); const s = rowStu(r);
    return '<tr><td>' + (i + 1) + '</td><td><b>' + esc(r.name || '') + '</b>' + (s && !s.left && famSids(s.id).length > 1 ? ' <span class="chip" style="font-size:11px;padding:1px 6px" title="형제 재원">형제</span>' : '') + (s && s.left ? ' <span class="sub">퇴원</span>' : !s ? ' <span class="sub">앱에 없음</span>' : '') + '</td>' +
      '<td class="paycell">' + (r.name ? PAYK.filter(([, , a]) => (+c[a] || 0) > 0).map(([k, l]) => { const pd = paidK(r, k); return '<label class="pay' + (pd ? ' on' : '') + '" title="' + l + (pd ? ' 납부 ' + pd : ' 미납') + '"><input type="checkbox" data-fi="' + i + '" data-k="' + k + '"' + (pd ? ' checked' : '') + '>' + l + (pd ? '<small>' + esc(pd.slice(5).replace('-', '/')) + '</small>' : '') + '</label>'; }).join('') : '') + '</td>' +
      '<td class="sub">' + esc(s ? (s.school || '') : (r.name ? '명부에 없음' : '')) + '</td><td class="sub">' + esc(s ? s.grade : '') + '</td>' +
      '<td><input id="' + P + i + '_course" data-fi="' + i + '" data-k="course" value="' + esc(r.course ?? '') + '" style="width:44px"></td>' +
      DAYS6.map((_, k) => '<td class="cen"><input type="checkbox" id="' + P + i + '_d' + k + '" data-fi="' + i + '" data-k="d" data-day="' + k + '"' + ((r.d || [])[k] ? ' checked' : '') + '></td>').join('') +
      '<td class="cen"><b>' + (r.name ? c.wk : '') + '</b></td>' +
      '<td><input id="' + P + i + '_price" data-fi="' + i + '" data-k="price" inputmode="numeric" value="' + esc(r.price ?? '') + '" style="width:80px;text-align:right"></td>' +
      '<td class="cen"><input type="checkbox" data-fi="' + i + '" data-k="sib"' + (r.sib ? ' checked' : '') + ' title="형제 할인"></td><td class="cen"><input type="checkbox" data-fi="' + i + '" data-k="lng"' + (isLong(r) ? ' checked' : '') + ' title="장기수강 할인"></td>' +
      '<td><input id="' + P + i + '_disc" data-fi="' + i + '" data-k="disc" inputmode="numeric" value="' + esc(r.disc ?? '') + '" style="width:66px;text-align:right"></td>' +
      '<td class="r"><b>' + won(c.fee) + '</b></td>' +
      '<td><input id="' + P + i + '_bookAmt" data-fi="' + i + '" data-k="bookAmt" inputmode="numeric" value="' + esc(r.bookAmt ?? '') + '" style="width:70px;text-align:right"></td>' +
      '<td class="cen">' + (r.name ? c.mealN : '') + '</td><td class="r">' + (r.name ? won(c.mealAmt) : '') + '</td><td class="r">' + (r.name && c.bookPrev ? won(c.bookPrev) : '') + '</td><td class="r"><b>' + (r.name ? won(c.total) : '') + '</b></td>' +
      '<td><input id="' + P + i + '_memo" data-fi="' + i + '" data-k="memo" value="' + esc(r.memo || '') + '" style="width:120px"></td>' +
      '<td>' + (!s || s.left ? '<button class="btn xs ghost" data-a="finDel" data-v="' + i + '" title="이 달에서 빼기">✕</button>' : '') + '</td></tr>';
  }).join('');
  const over = k => C.perDay[k] > set.cap1;
  const table = '<section class="card scroll"><h2>① 원비 · 수강 정보 <span class="sub">' + ymLabel(ym) + ' · 학생 ' + C.n + '명</span> ' + saveBadge() + '</h2>' +
    '<table class="fin"><thead><tr><th>No</th><th>이름</th><th>납부 <small class="sub">낸 것 체크</small></th><th>학교</th><th>학년</th><th>Course</th>' + DAYS6.map(d => '<th class="cen">' + d + '</th>').join('') + '<th>주 횟수</th><th>정가</th><th class="cen">형제<br><small class="sub">' + finSet().sibPct + '%</small></th><th class="cen">장기<br><small class="sub">' + (finSet().longAmt / 10000) + '만</small></th><th>할인</th><th>원비 (교습소)</th><th>교재비 <small class="sub">이번 달 발생</small></th><th>전월 식대 횟수<br><small class="sub">' + monL(prevYm(ym)) + '분</small></th><th>전월 식대 (별도)</th><th>전월 교재비<br><small class="sub">' + monL(prevYm(ym)) + '분</small></th><th>학부모 총 납부액</th><th>메모</th><th></th></tr></thead><tbody>' +
    (rows || '<tr><td colspan="25" class="empty">학생 줄이 없어요</td></tr>') +
    '<tr class="tot"><td></td><td><b>합계</b></td><td style="white-space:nowrap">' + (() => { const u = unpaidOf(m, set); return u.n ? '<b style="color:var(--bad)">미납 ' + u.n + '명</b>' : '<b style="color:var(--ok)">모두 납부</b>'; })() + '</td><td colspan="3">' + C.n + '명</td>' + C.perDay.map((n, k) => '<td class="cen"' + (over(k) ? ' style="color:var(--bad);font-weight:700"' : '') + '>' + n + '</td>').join('') + '<td class="cen"><b>' + C.wk + '</b></td><td class="r">' + won(C.price) + '</td><td class="cen">' + (m.rows || []).filter(r => r.sib).length + '</td><td class="cen">' + (m.rows || []).filter(isLong).length + '</td><td class="r">' + won(C.disc) + '</td><td class="r"><b>' + won(C.fee) + '</b></td><td class="r">' + (C.bookNow ? won(C.bookNow) : '') + '</td><td class="cen">' + C.mealN + '</td><td class="r">' + won(C.meal) + '</td><td class="r">' + won(C.book) + '</td><td class="r"><b>' + won(C.total) + '</b></td><td colspan="2"></td></tr>' +
    '<tr class="sub"><td></td><td>1층 정원</td><td colspan="3">하루 최대 ' + set.cap1 + '명</td>' + DAYS6.map((_, k) => '<td class="cen">' + (over(k) ? '<b style="color:var(--bad)">초과</b>' : set.cap1 - C.perDay[k]) + '</td>').join('') + '<td colspan="12"></td></tr>' +
    '</tbody></table><div class="bar" style="margin-top:10px"><span class="sub">학생은 [학생명부]의 첫 등록일이 속한 달부터 정산에 자동으로 들어와요 · 여기서는 Course·요일·원비·교재비·메모만 입력 · 퇴원생 줄만 ✕로 뺄 수 있어요</span><span style="flex:1"></span><button class="btn sm ghost danger" data-a="finDelMonth">이 달 삭제</button></div></section>';
  const wkCap1 = set.cap1 * 6, wkCap2 = set.cap2 * 6;
  const sumCard = '<div class="grid2"><section class="card"><h2>② 이번 달 요약</h2><table class="kv"><tbody>' +
    // 수입(위) → 빼는 것(아래, 빨간 −) → 입금 총액
    (() => { const plus = [['원비 정가 합계', C.price], ['식대 청구 (' + monL(prevYm(ym)) + '분 · 별도 사업자)', C.meal], ['교재비 청구 (' + monL(prevYm(ym)) + '분)', C.book]], minus = [['할인 합계 (형제·장기수강)', C.disc]];
      const net = plus.reduce((a, x) => a + (+x[1] || 0), 0) - minus.reduce((a, x) => a + (+x[1] || 0), 0);
      return plus.map(([l, v]) => '<tr><td>' + l + '</td><td class="r"><b>' + won(v) + '원</b></td></tr>').join('') +
        minus.map(([l, v]) => '<tr><td style="color:var(--bad,#e5484d)">' + l + '</td><td class="r" style="color:var(--bad,#e5484d)"><b>' + (+v ? '-' : '') + won(v) + '원</b></td></tr>').join('') +
        '<tr style="border-top:2px solid var(--ink,#222)"><td><b>입금 총액</b><div class="sub">학부모님 납부 합계 (원비 ' + won(C.fee) + ' + 식대 ' + won(C.meal) + (C.book ? ' + 교재비 ' + won(C.book) : '') + ')</div></td><td class="r" style="font-size:1.15em"><b>' + won(net) + '원</b></td></tr>' +
        (() => { const u = unpaidOf(m, set); return '<tr><td>' + (u.n ? '<b style="color:var(--bad)">미납 ' + u.n + '명</b><div class="sub">' + u.names.map(esc).join(', ') + '</div>' : '<b style="color:var(--ok)">✓ 모두 납부</b>') + '</td><td class="r">' + (u.n ? '<b style="color:var(--bad)">' + won(u.amt) + '원</b>' : '') + '</td></tr>'; })() +
        '<tr><td class="sub">참고 · 원장 · 부원장 식대 (' + monL(prevYm(ym)) + '분) <small>계산에 안 들어가요</small></td><td class="r sub">' + won(C.staff) + '원</td></tr>'; })() + '</tbody></table></section>' +
    '<section class="card"><h2>③ 주간 정원 <span class="sub">Unit = 학생 1명이 하루 등원</span></h2><table class="kv"><tbody><tr><td>1층 교습소</td><td class="r">' + wkCap1 + ' Unit</td><td class="sub">평일 ' + set.cap1 * 5 + ' / 토 ' + set.cap1 + '</td></tr><tr><td>2층 공부방</td><td class="r">' + wkCap2 + ' Unit</td><td class="sub">평일 ' + set.cap2 * 5 + ' / 토 ' + set.cap2 + '</td></tr><tr><td>합계</td><td class="r">' + (wkCap1 + wkCap2) + ' Unit</td><td></td></tr><tr><td>1층 현재 주간 등원</td><td class="r"><b>' + C.wk + ' Unit</b></td><td class="sub">학생 ' + C.n + '명</td></tr><tr><td>1층 남은 자리 (주간)</td><td class="r"><b' + (wkCap1 - C.wk < 0 ? ' style="color:var(--bad)"' : '') + '>' + (wkCap1 - C.wk) + ' Unit</b></td><td></td></tr></tbody></table></section></div>';
  return head + table + sumCard + finMeals(m, set) + finSummary() + finSettings(set);
}
function finMeals(m, set) {
  // 가로형: 사람이 줄, 날짜가 칸 (한 달이 한 화면에)
  const ym = m.ym; const n = daysIn(ym); const people = ['원장', '부원장', ...(m.rows || []).map(r => r.name).filter(Boolean)];
  const has = (k, d) => ((m.meals || {})[k] || []).includes(d);
  const cnt = p => ((m.meals || {})[p] || []).length;
  const days = Array.from({ length: n }, (_, i) => { const d = i + 1; return { d, w: new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1, d).getDay() }; });
  const wc = w => w === 0 ? ' sun' : w === 6 ? ' sat' : '';
  const head = '<tr><th class="nm">이름</th>' + days.map(x => '<th class="cen' + wc(x.w) + '">' + x.d + '<br><small>' + WD[x.w] + '</small></th>').join('') + '<th class="cen">횟수</th><th class="r">금액</th></tr>';
  const body = people.map((p, i) => '<tr' + (i === 2 ? ' class="gap"' : '') + '><td class="nm"><b>' + esc(p) + '</b></td>' + days.map(x => '<td class="cen meal' + wc(x.w) + (has(p, x.d) ? ' on' : '') + '" data-a="meal" data-v="' + esc(p) + '|' + x.d + '">' + (has(p, x.d) ? '1' : '') + '</td>').join('') + '<td class="cen"><b>' + cnt(p) + '</b></td><td class="r">' + won(cnt(p) * set.meal) + '</td></tr>').join('');
  const dayTot = '<tr class="tot"><td class="nm"><b>그날 합계</b></td>' + days.map(x => { const k = people.filter(p => has(p, x.d)).length; return '<td class="cen' + wc(x.w) + '">' + (k || '') + '</td>'; }).join('') + '<td class="cen"><b>' + people.reduce((a, p) => a + cnt(p), 0) + '</b></td><td class="r"><b>' + won(people.reduce((a, p) => a + cnt(p), 0) * set.meal) + '</b></td></tr>';
  return '<section class="card scroll"><h2>④ 식대 출석표 <span class="sub">이번 달 먹은 날 → 다음 달 정산에 청구 · 칸을 누르면 1 ↔ 빈칸 · 1회 ' + won(set.meal) + '원</span></h2><div class="bar"><button class="btn sm ghost" data-a="mealAtt">등원 기록으로 채우기</button><span class="sub">앱 출결에서 그날 등원한 학생 칸에 1을 넣어요 (이미 있는 1은 그대로)</span></div>' +
    '<table class="mealt mealh"><thead>' + head + '</thead><tbody>' + body + dayTot + '</tbody></table></section>';
}
function finSummary() {
  const ms = finMonths().slice().reverse(); if (!ms.length) return '';
  const set = finSet(); const cs = ms.map(ym => [ym, calcMonth(D.fin[ym], set)]);
  const t = k => cs.reduce((a, [, c]) => a + c[k], 0);
  return '<section class="card"><h2>월별 요약</h2><table><thead><tr><th>월</th><th class="r">학생 수</th><th class="r">교습소 원비 수입</th><th class="r">할인</th><th class="r">식대 청구 (전월분)</th><th class="r">학부모 총 납부액</th><th class="r">원장단 식대 (전월분)</th></tr></thead><tbody>' +
    cs.map(([ym, c]) => '<tr><td><a href="#" data-a="finYm" data-v="' + ym + '">' + ymLabel(ym) + '</a></td><td class="r">' + c.n + '</td><td class="r">' + won(c.fee) + '</td><td class="r">' + won(c.disc) + '</td><td class="r">' + won(c.meal) + '</td><td class="r">' + won(c.total) + '</td><td class="r">' + won(c.staff) + '</td></tr>').join('') +
    '<tr class="tot"><td><b>합계</b></td><td></td><td class="r"><b>' + won(t('fee')) + '</b></td><td class="r"><b>' + won(t('disc')) + '</b></td><td class="r"><b>' + won(t('meal')) + '</b></td><td class="r"><b>' + won(t('total')) + '</b></td><td class="r"><b>' + won(t('staff')) + '</b></td></tr></tbody></table></section>';
}
function finSettings(set) {
  return '<section class="card"><h2>설정</h2><form id="finSetF" class="form"><div class="row2" style="grid-template-columns:repeat(3,minmax(0,1fr))"><label>식대 단가 (1회, 원)<input id="fsMeal" inputmode="numeric" value="' + set.meal + '"></label><label>1층 교습소 하루 최대 인원<input id="fsCap1" inputmode="numeric" value="' + set.cap1 + '"></label><label>2층 공부방 하루 최대 인원<input id="fsCap2" inputmode="numeric" value="' + set.cap2 + '"></label></div><div class="row2"><label>형제 할인 (정가의 %)<input id="fsSib" inputmode="numeric" value="' + set.sibPct + '"></label><label>장기수강 할인 (원)<input id="fsLong" inputmode="numeric" value="' + set.longAmt + '"></label></div><button class="btn" type="submit">설정 저장</button><p class="sub">식대 단가를 바꾸면 모든 달의 식대 금액이 새 단가로 다시 계산돼요 (기존 엑셀과 같은 방식).</p></form></section>';
}
// 학부모 납부 안내: 안내할 달(말일이면 다음 달)의 학생별 원비·식대·교재비와 납부 여부를 bills에 올려요 (원장님 기기만)
// 그 달 정산을 아직 안 만들었으면 '새 달 만들기'와 같은 방식(지난달 원비 복사)으로 계산만 해서 보여 줘요
let billT = null; const billSoon = () => { if (billT) return; billT = setTimeout(() => { billT = null; syncBills().catch(e => console.warn('bills', e)); }, 3000); };
async function syncBills() {
  if (!isOwnerMe() || !D.bills || !D.students.length || !finMonths().length) return;
  const ym = billYm(new Date());
  await writeBills({ setDoc, doc }, db, computeBills({ fin: D.fin, settings: D.finSet, students: D.students, ym }), D.bills);
}
function finNewMonth() {
  const ms = finMonths(); let ym;
  if (!ms.length) ym = ymOf(TODAY); else { const [y, mo] = ms[0].split('-').map(Number); ym = mo === 12 ? (y + 1) + '-01' : y + '-' + pad(mo + 1); }
  const prev = ms.length ? D.fin[ms[0]] : null;
  const rows = prev ? clone(prev.rows).filter(r => { const s = r.sid ? stu(r.sid) : D.students.find(x => x.name === r.name); return !s || !s.left; }) : D.students.filter(s => !s.left).slice(0, FIN_MAX).map(s => ({ name: s.name, sid: s.id, course: '', d: [0, 0, 0, 0, 0, 0], price: '', disc: '', extra: '', book: '', memo: '' }));
  return { ym, rows, meals: {} };
}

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
  for (const m of p.months) { if (!pick.has(m.ym)) continue; m.rows.forEach(r => { if (r.name && nameToSid[r.name]) r.sid = nameToSid[r.name]; if (paidOld && m.ym < curYm && r.name) { const d = m.ym + '-01'; r.paidFee = r.paidMeal = r.paidBook = d; } }); b.set(doc(db, 'fin', 'm_' + m.ym), m); ops++; done.push(m.ym); }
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
  ['No', '이름', '학교', '학년', 'Course', '월', '화', '수', '목', '금', '토', '주 횟수', '정가', '할인', '원비 (교습소)', '교재비 발생 (다음 달 청구)', '교재비 청구 (지난달분)', '식대 횟수', '식대 (별도 사업자)', '학부모 총 납부액', '메모'].forEach((h, i) => { c[colL(1 + i) + '4'] = { v: h, s: 6 }; });
  const rows = (m.rows || []).slice(0, FIN_MAX); const books = billBooks(m);
  for (let i = 0; i < FIN_MAX; i++) { const r = 5 + i, x = rows[i]; c['B' + r] = i + 1; const mc = colL(5 + i);
    c['M' + r] = { f: 'IF(C' + r + '="","",SUM(G' + r + ':L' + r + '))' }; c['P' + r] = { f: 'IF(AND(N' + r + '="",O' + r + '=""),"",N(N' + r + ')-N(O' + r + '))', s: 2 };
    c['S' + r] = { f: 'IF(C' + r + '="","",' + mc + '68)' }; c['T' + r] = { f: 'IF(C' + r + '="","",S' + r + '*설정!$C$4)', s: 2 }; c['U' + r] = { f: 'IF(C' + r + '="","",N(P' + r + ')+N(T' + r + ')+N(R' + r + '))', s: 2 };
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

/* ---------- 부원장 (원장님만) ---------- */
const staffInvite = x => '[더밀착수학] ' + (x.name || '') + ' 선생님, 더밀착수학 관리 앱 부원장 계정 안내드려요.\n\n▶ 설치 안내: https://themilchak-math.github.io/install.html\n가입할 때 이 번호(' + fmtP(x.phone) + ')와 원하는 비밀번호 입력 → 원장님 승인 후 이용\nPC 관리자 페이지: https://themilchak-math.github.io/admin.html';
function pStaff() {
  if (!isOwnerMe()) return '<h1>부원장</h1><section class="card"><p class="empty">원장님만 볼 수 있어요</p></section>';
  const l = D.staff;
  return '<h1>부원장 관리' + tip('승인된 부원장은 출결·숙제·수업 기록·진단·상담·소식·메시지를 써요 (진단 학생 등록 처리·삭제, 부원장 등록·앱 설정은 원장님만)') + '</h1><div class="grid2"><section class="card"><h2>부원장 등록</h2><form id="staffF" class="form"><label>이름<input id="sfN" placeholder="예: 홍길동" autocomplete="off"></label><label>휴대폰 (로그인 아이디)<input id="sfP" inputmode="numeric" placeholder="010-0000-0000"></label><button class="btn" type="submit">등록</button></form><p class="sub">등록 → [문자 앱 열기]로 안내 → 부원장님이 이 번호로 가입 → 여기서 [승인]</p></section>' +
    '<section class="card"><h2>부원장 목록</h2>' + (l.length ? '<table><tbody>' + l.map(x => '<tr><td><b>' + esc(x.name || '') + '</b><div class="sub">' + esc(fmtP(x.phone)) + '</div></td><td>' + (x.st === 'ok' ? chip('사용 중', 'ok') : x.st === 'pending' ? chip('승인 대기', 'warn') : chip('미가입')) + '</td><td class="r">' + (x.st === 'pending' ? '<button class="btn xs ghost" data-a="stRej" data-id="' + x.id + '">거절</button> <button class="btn xs" data-a="stOk" data-id="' + x.id + '">승인</button> ' : '') + (x.st === 'none' ? '<a class="btn xs" href="' + esc('sms:' + x.phone + (isIOSdev() ? '&' : '?') + 'body=' + encodeURIComponent(staffInvite(x))) + '">문자 앱 열기</a> <button class="btn xs ghost" data-a="stCopy" data-id="' + x.id + '">문구 복사</button> ' : '') + '<button class="btn xs ghost danger" data-a="stDel" data-id="' + x.id + '">삭제</button></td></tr>').join('') + '</tbody></table>' : '<p class="empty">등록된 부원장이 없어요</p>') + '</section></div>';
}
function pNotice() {
  const own = isOwnerMe(); const cats = own ? CATS : CATS.filter(c => c[0] !== 'notice'); const f = V.bcat || 'all';
  const list = [...D.notices].filter(n => f === 'all' || catOf(n) === f).sort((a, b) => (!!b.pin - !!a.pin) || ((b.at || '') > (a.at || '') ? 1 : (b.at || '') < (a.at || '') ? -1 : 0) || ((b.ts || 0) - (a.ts || 0)));
  const canDel = n => own || catOf(n) !== 'notice';
  if (!V.usage && !V.usageLoad) { V.usageLoad = 1; storageUsage(auth).then(u => { V.usage = u; render(); }).catch(() => { V.usage = { err: 1 }; render(); }); }
  const us = V.usage && !V.usage.err && typeof V.usage.bytes === 'number' ? '<p class="sub" style="margin-top:10px">저장소 ' + fmtSize(V.usage.bytes) + ' / 무료 10GB 사용 중 (' + V.usage.n + '개 파일)</p>' : V.usage ? '<p class="sub" style="margin-top:10px;color:var(--acc)">파일 저장소에 연결하지 못했어요 (사진·파일 첨부 불가, 드라이브 링크는 가능)</p>' : '';
  const gs = GRADES.filter(g => active().some(x => x.grade === g));
  const toOpts = TO_OPTS.map(o => '<option value="' + o[0] + '">' + o[1] + '</option>').join('');
  const q = V.bf || [], ql = V.bl || [];
  const ed = V.bEdit && D.notices.find(n => n.id === V.bEdit); const qk = ed ? (V.bKeep || []) : [];
  const form = '<section class="card' + (ed ? ' hl' : '') + '"><h2>' + (ed ? '✏️ 글 수정 <button type="button" class="btn xs ghost" data-a="bEditX">수정 취소</button>' : '글쓰기') + ' <span class="sub">' + (ed ? '' : own ? '원장님·부원장만 쓸 수 있어요' : '공지는 원장님만 · 자료실·앨범·가정통신문은 부원장도') + '</span></h2><form id="bF" class="form">' +
    '<div class="row2"><label>말머리<select id="bCat">' + cats.map(c => '<option value="' + c[0] + '">' + c[1] + '</option>').join('') + '</select></label><label>보는 사람<select id="bTo">' + toOpts + '</select></label></div>' +
    '<label>날짜 <span class="sub">비워 두면 오늘(' + fmtD(TODAY) + ')</span><input type="date" id="bD"></label><input id="bT" placeholder="제목"><textarea id="bB" rows="6" placeholder="내용"></textarea>' +
    '<div class="bar" style="margin:0"><label class="btn ghost sm" style="cursor:pointer">📎 사진·파일 추가<input type="file" id="bFile" multiple hidden></label><span class="sub">여기로 끌어다 놓아도 돼요 · 사진은 자동으로 줄여서 올려요 · 파일 하나 50MB까지</span></div>' +
    (qk.length ? '<ul class="bq">' + qk.map((x, i) => '<li>' + (x.img ? '🖼️' : '📎') + ' <span class="n">' + esc(x.name) + '</span><span class="sub">' + fmtSize(x.size || 0) + ' · 올린 파일</span><button type="button" class="btn xs ghost" data-a="bkDel" data-id="' + i + '" title="이 첨부 빼기">×</button></li>').join('') + '</ul>' : '') +
    (q.length ? '<ul class="bq">' + q.map((x, i) => '<li>' + (/^image\//.test(x.type) ? '🖼️' : '📎') + ' <span class="n">' + esc(x.name) + '</span><span class="sub">' + fmtSize(x.size) + '</span><button type="button" class="btn xs ghost" data-a="bfDel" data-id="' + i + '">×</button></li>').join('') + '</ul>' : '') +
    '<div class="bar" style="margin:0"><input id="bLn" placeholder="링크 이름 (예: 2학기 기출 모음)" style="flex:1;min-width:0"><input id="bLu" placeholder="구글 드라이브 링크 붙여넣기" style="flex:2;min-width:0"><button type="button" class="btn sm ghost" data-a="blAdd">+ 링크</button></div>' +
    '<p class="sub" style="margin:0">드라이브 파일 → 공유 → 일반 액세스를 <b>링크가 있는 모든 사용자</b>로 → 링크 복사 (큰 파일·동영상은 이렇게)</p>' +
    (ql.length ? '<ul class="bq">' + ql.map((x, i) => '<li>🔗 <span class="n">' + esc(x.name) + '</span><button type="button" class="btn xs ghost" data-a="blDel" data-id="' + i + '">×</button></li>').join('') + '</ul>' : '') +
    '<div class="bar" style="margin:0;gap:16px"><label class="sw"><input type="checkbox" id="bNoti" checked> 🔔 알림 보내기</label>' + (own ? '<label class="sw"><input type="checkbox" id="bPin"> 상단 고정</label>' : '') + '</div>' +
    '<button class="btn" type="submit"' + (V.bBusy ? ' disabled' : '') + '>' + esc(V.bBusy || (ed ? '수정 저장' : '올리기')) + '</button></form>' + us + '</section>';
  const pills = '<div class="bar" style="margin:0 0 10px">' + [['all', '전체']].concat(CATS).map(c => '<button class="btn sm ' + (f === c[0] ? '' : 'ghost') + '" data-a="bcat" data-v="' + c[0] + '">' + c[1] + '</button>').join('') + '</div>';
  const items = list.map(n => '<div class="notice"><div><span class="bcat">' + catLabel(catOf(n)) + '</span>' + (n.pin ? chip('고정', 'bad') + ' ' : '') + '<b>' + esc(n.title) + '</b> <span class="sub">' + fmtD(n.at) + (n.byName ? ' · ' + esc(n.byName) : '') + ' · ' + esc(toLabel(n, x => (stu(x) || {}).name)) + ' · 읽음 ' + (n.reads || []).length + '명</span></div>' + (n.body ? '<p>' + esc(n.body) + '</p>' : '') + filesHtml(n, esc) + (canDel(n) ? '<button class="btn xs ghost" data-a="editN" data-id="' + n.id + '">수정</button> <button class="btn xs ghost" data-a="delN" data-id="' + n.id + '">삭제</button>' : '') + '</div>').join('');
  return '<h1>소식' + tip('공지·자료실·앨범·가정통신문 · 학생·학부모 앱의 소식 탭에 보여요') + '</h1><div class="grid2">' + form + '<section class="card"><h2>올린 글</h2>' + pills + (items || '<p class="empty">아직 글이 없어요</p>') + '</section></div>';
}

// 시스템 자동 알림 말풍선 (원장님이 직접 보낸 메시지와 구분)
// 읽음/안 읽음: 파란 말풍선 안에서도 잘 보이게 흰 바탕 작은 딱지로
const rdTag = m => ' <span style="display:inline-block;margin-left:4px;padding:1px 7px;border-radius:9px;background:#fff;border:1px solid ' + (m.r ? '#bfe5cc;color:#1f9d55' : '#f5c2c3;color:#e5484d') + ';font-weight:700;font-size:11px;line-height:1.5">' + (m.r ? '읽음' : '안 읽음') + '</span>';
function sysHtml(m) { const x = /^\[([^\]]+)\]\s*/.exec(m.t || ''); const ttl = x ? x[1] : '알림'; const body = x ? m.t.slice(x[0].length) : (m.t || '');
  return '<div class="m sys"><span class="sl">🔔 더밀착수학 자동 알림</span><b>' + esc(ttl) + '</b>' + esc(body) + '<small>' + esc((m.at || '').slice(5)) + rdTag(m) + '</small></div>'; }
// 아직 안 읽은 내 메시지: 원장님(부원장)이 직접 보낸 것 중 상대가 아직 안 읽은 것 (자동 알림 제외)
const agoTxt = ts => { const m = Math.max(0, Math.round((now() - (ts || 0)) / 6e4)); return m < 1 ? '방금' : m < 60 ? m + '분 전' : m < 1440 ? Math.round(m / 60) + '시간 전' : Math.round(m / 1440) + '일 전'; };
function unreadMine() {
  const by = {}; Object.values(D.threads || {}).forEach(t => t.forEach(m => { if (m.f !== 't' || m.r || m.del) return; const [sid, r] = (m.th || '').split('|'); const s = stu(sid); if (!s || s.left) return; (by[m.th] || (by[m.th] = { k: m.th, sid, r, l: [] })).l.push(m); }));
  return Object.values(by).map(g => (g.l.sort((a, b) => (a.ts || 0) - (b.ts || 0)), g)).sort((a, b) => (a.l[0].ts || 0) - (b.l[0].ts || 0));
}
function unreadCard() {
  const l = unreadMine(); if (!l.length) return '';
  const n = l.reduce((a, g) => a + g.l.length, 0); const open = V.urOpen !== false;
  return '<section class="card" style="margin-bottom:12px"><h2 style="display:flex;align-items:center;gap:8px;margin:0' + (open ? ' 0 8px' : '') + '">📭 아직 안 읽은 내 메시지 <span class="badge" style="position:static">' + n + '</span><span class="sub" style="font-weight:400">' + l.length + '곳 · 오래된 순</span><button class="btn xs ghost" style="margin-left:auto" data-a="urTg">' + (open ? '접기' : '펼치기') + '</button></h2>' +
    (open ? '<table><tbody>' + l.map(g => { const m = g.l[g.l.length - 1], f = g.l[0]; return '<tr data-a="open" data-v="' + esc(g.k) + '" style="cursor:pointer"><td style="white-space:nowrap"><b>' + esc(g.r !== 'student' ? famLabel(g.sid, REL[g.r]) : stu(g.sid).name + ' 학생') + '</b></td><td class="ell" style="max-width:520px">' + esc(String(m.t || '').replace(/\n/g, ' ').slice(0, 80)) + (g.l.length > 1 ? ' <span class="sub">외 ' + (g.l.length - 1) + '개</span>' : '') + '</td><td style="white-space:nowrap" class="sub">' + agoTxt(f.ts) + (now() - (f.ts || 0) > 864e5 ? ' <b style="color:var(--bad)">· 하루 넘음</b>' : '') + '</td><td class="r"><button class="btn xs ghost" data-a="open" data-v="' + esc(g.k) + '">대화 열기</button></td></tr>'; }).join('') + '</tbody></table><p class="sub" style="margin:6px 0 0">30분 간격으로 두 번까지 다시 알림이 가요. 그래도 안 읽으면 전화로 연락해 보세요.</p>' : '') + '</section>';
}
function pMsg() {
  const keys = []; active().forEach(s => { keys.push(...stuKey(s.id)); if (famSids(s.id)[0] === s.id) keys.push(...parKeys(s.id)); });
  const items = keys.map(k => { const t = fthread(k); const last = t[t.length - 1]; return { k, last, un: t.filter(m => m.f === 'o' && !m.r).length }; }).sort((a, b) => ((b.last ? b.last.ts : 0) - (a.last ? a.last.ts : 0)));
  const nameK = k => { const [sd, rr] = k.split('|'); return rr !== 'student' ? famLabel(sd, REL[rr]) : stu(sd).name + ' 학생'; };
  // 닫은 대화: 목록에서만 숨김(내용 그대로). [+ 새 대화 시작]에서 다시 열거나, 상대가 새 메시지를 보내면 다시 나타나요
  const hidT = k => (D.hid || {})[k] || 0; const isHid = i => hidT(i.k) && i.k !== V.chat && !fthread(i.k).some(m => m.f === 'o' && (m.ts || 0) > hidT(i.k));
  const empty = items.filter(i => (!i.last || isHid(i)) && i.k !== V.chat);
  const isP = i => i.k.split('|')[1] !== 'student'; const og = (lab, l) => l.length ? '<optgroup label="' + lab + '">' + l.map(i => '<option value="' + esc(i.k) + '">' + esc(nameK(i.k)) + '</option>').join('') + '</optgroup>' : '';
  const newSel = empty.length ? '<select id="newChat" style="width:100%;margin-bottom:6px"><option value="">+ 새 대화 시작…</option>' + og('학부모', empty.filter(isP)) + og('학생', empty.filter(i => !isP(i))) + '</select>' : '';
  // 학부모 / 학생 나눠 보기 (전체에서는 두 묶음으로)
  const mf = V.mf || 'all'; const shownAll = items.filter(i => (i.last && !isHid(i)) || i.k === V.chat); const unOf = l => l.reduce((a, i) => a + i.un, 0);
  const pL = shownAll.filter(isP), sL = shownAll.filter(i => !isP(i));
  const pill = (v, lab, l) => '<button class="btn sm ' + (mf === v ? '' : 'ghost') + '" data-a="mf" data-v="' + v + '">' + lab + ' ' + l.length + (unOf(l) ? ' <span class="badge" style="position:static;margin-left:2px">' + unOf(l) + '</span>' : '') + '</button>';
  const pills = '<div class="bar" style="margin:0 0 8px;gap:4px;flex-wrap:nowrap">' + pill('all', '전체', shownAll) + pill('parent', '학부모', pL) + pill('student', '학생', sL) + '</div>';
  const row = i => { const [sid, r] = i.k.split('|'); const s = stu(sid); return '<button class="th' + (V.chat === i.k ? ' on' : '') + '" data-a="open" data-v="' + esc(i.k) + '"><b>' + esc(r !== 'student' ? famLabel(sid, REL[r]) : s.name + ' 학생') + '</b>' + (i.un ? '<span class="badge">' + i.un + '</span>' : '') + '<span class="sub ell">' + (i.last ? esc((i.last.del ? '(삭제됨) ' : '') + i.last.t) : '새 대화') + '</span><span class="thx" data-a="hideTh" data-v="' + esc(i.k) + '" title="목록에서 닫기 (대화 내용은 남아요)">×</span></button>'; };
  const hd = (lab, l) => '<div class="sub" style="font-weight:700;margin:10px 4px 4px">' + lab + ' · ' + l.length + '</div>';
  const list = pills + (mf === 'parent' ? (pL.map(row).join('') || '<p class="empty">학부모 대화가 없어요</p>') : mf === 'student' ? (sL.map(row).join('') || '<p class="empty">학생 대화가 없어요</p>') : (pL.length ? hd('👪 학부모', pL) + pL.map(row).join('') : '') + (sL.length ? hd('🎒 학생', sL) + sL.map(row).join('') : ''));
  let chat = '<p class="empty">왼쪽에서 대화를 고르세요</p>';
  if (V.chat) {
    const [sid, r] = V.chat.split('|'); const s = stu(sid); const t = fthread(V.chat);
    const mx = m => m.id ? '<button class="mx" data-a="msgDel" data-id="' + m.id + '" title="이 메시지 삭제 (상대방 화면에서도 사라져요)">×</button>' : '';
    chat = '<h2 style="display:flex;align-items:center;gap:8px">' + esc(r !== 'student' ? famLabel(sid, REL[r]) : (s ? s.name : '') + ' 학생') + (t.length ? '<button class="btn xs ghost" style="margin-left:auto" data-a="chatDel">대화 삭제</button>' : '') + '</h2><div class="chat" id="chatBody">' + (t.length ? t.map(m => m.f === 's' ? sysHtml(m).replace('<div class="m sys">', '<div class="m sys">' + mx(m)) : '<div class="m ' + (m.f === 't' ? 'me' : 'you') + (m.del ? ' deld' : '') + '">' + mx(m) + (m.del ? '<span class="delt">🗑 보낸 사람이 삭제한 메시지' + (m.delAt ? ' · ' + new Date(m.delAt).toTimeString().slice(0, 5) + ' 삭제' : '') + '</span>' : '') + (m.fa ? '' : esc(m.t)) + msgFilesHtml(m, esc) + '<small>' + esc((m.at || '').slice(5)) + (m.f === 't' ? rdTag(m) : '') + '</small></div>').join('') : '<p class="empty">첫 메시지를 보내보세요</p>') + typingHtml('m') + '</div><div id="msgFq">' + msgQueueHtml(V.mFiles, esc) + '</div><form id="sendF" class="send"><label class="mattach" title="사진·파일 첨부 (최대 ' + MSG_MAX_FILES + '개, 사진은 붙여넣기도 돼요)">📎<input type="file" id="msgF" multiple hidden></label><input id="msgIn" placeholder="메시지 입력 후 Enter · 사진은 Ctrl+V로 붙여넣기" autocomplete="off"><button class="btn" type="submit"' + (V.mBusy ? ' disabled' : '') + '>' + (V.mBusy ? esc(V.mBusy) : '전송') + '</button></form>';
  }
  return '<h1>메시지</h1>' + unreadCard() + '<div class="msgs"><section class="card tl">' + newSel + (shownAll.length ? list : '<p class="empty">아직 대화가 없어요</p>') + '</section><section class="card cv">' + chat + '</section></div>';
}

function modalHtml() {
  if (V.modal === 'xl' && V.xl) return xlModal();
  if (V.modal === 'att') return attModal();
  if (V.modal === 'stu') {
    const s = V.editId ? stu(V.editId) : null;
    const ph = rel => { const m = s && memberOf(s.id, rel); const lock = m && m.st !== 'none'; return '<label>' + REL[rel] + ' 휴대폰' + (lock ? ' <span class="sub">(' + (m.st === 'ok' ? '연결됨' : m.st === 'pending' ? '승인 대기' : '차단') + ' · 바꾸려면 차단 후 새로 등록)</span>' : '') + '<input id="p_' + rel + '" inputmode="numeric" placeholder="없으면 비워두세요" value="' + esc(m ? fmtP(m.phone) : '') + '"' + (lock ? ' disabled' : '') + '></label>'; };
    return '<div class="mbg" data-a="close"><form class="modal" id="stuF"><h2>' + (s ? esc(s.name) + ' 정보 수정' : '학생 등록') + '</h2><label>학생 이름<input id="sN" value="' + esc(s ? s.name : '') + '"></label><div class="row2"><label>학년<select id="sG">' + GRADES.map(g => opt(g, s ? s.grade : '중2')).join('') + '</select></label></div><label>학교 (선택)<input id="sSc" list="sScL" value="' + esc(s ? (s.school || '') : '') + '" placeholder="예: 동탄중" autocomplete="off"><datalist id="sScL">' + schools().map(x => '<option value="' + esc(x) + '">').join('') + '</datalist></label>' + (s ? '<label>현재 과정<select id="sC">' + COURSES.map(c => opt(c, s.course)).join('') + '</select></label>' : '') + ph('student') + ph('father') + ph('mother') +
      '<p class="sub">가족이 이 번호로 가입하면 승인 요청이 와요. 형제는 같은 부모 번호로 등록하면 이미 가입한 부모님 계정에 자동 연결돼요.</p><div class="mf">' + (s ? '<button type="button" class="btn ghost danger" data-a="leave" data-id="' + s.id + '">퇴원 처리</button>' : '') + '<span style="flex:1"></span><button type="button" class="btn ghost" data-a="close">취소</button><button class="btn" type="submit">저장</button></div></form></div>';
  }
  if (V.modal === 'act') {
    const day = curDay(); const at = D.att[day] || {}; const came = x => at[x.id] && at[x.id].st !== '결석'; const l = [...active()].sort((x, y) => (came(y) - came(x)) || x.name.localeCompare(y.name, 'ko'));
    return '<div class="mbg" data-a="close"><div class="modal"><h2>🎬 다 같이 특별활동 <span class="sub">' + fmtD(day) + '</span></h2><p class="sub">영화 관람·소풍처럼 수업 대신 한 날, 고른 학생 모두에게 한 번에 기록해요. 진도·비중은 따로 안 적어요.</p>' +
      '<label>오늘 한 활동<select id="actU">' + ACT_UNITS.map(u => opt(u, ACT_UNITS[0])).join('') + opt('__x', null, '직접 입력…') + '</select></label><input id="actX" placeholder="직접 입력할 때만 (예: 과학관 견학)" style="margin-top:6px">' +
      '<label>메모 (선택)<input id="actM" placeholder="예: 시험 끝나고 다 같이 영화 \'위키드\' 봤어요"></label>' +
      '<div style="margin:8px 0"><b>학생</b> <span class="sub">오늘 등원한 학생이 미리 체크돼 있어요</span><div style="display:flex;flex-wrap:wrap;gap:6px 14px;margin-top:6px">' + l.map(x => '<label class="sw" style="gap:6px;margin:0"><input type="checkbox" name="actS" value="' + x.id + '"' + (came(x) ? ' checked' : '') + '>' + esc(x.name) + '</label>').join('') + '</div></div>' +
      '<label class="sw" style="justify-content:flex-start;gap:8px"><input type="checkbox" id="actSh" checked> 학부모·학생에게 공유 (하원 알림에 함께 가요)</label>' +
      '<div class="mf"><span style="flex:1"></span><button type="button" class="btn ghost" data-a="close">닫기</button><button type="button" class="btn" data-a="actSave">기록 저장</button></div></div></div>';
  }
  if (V.modal === 'invite') {
    const list = D.members.filter(m => (V.inviteSids || []).includes(m.sid) && needsInvite(m)).sort((a, b) => (V.inviteSids.indexOf(a.sid) - V.inviteSids.indexOf(b.sid)) || ['student', 'father', 'mother'].indexOf(a.rel) - ['student', 'father', 'mother'].indexOf(b.rel));
    const pv = [list.find(m => m.st === 'none'), list.find(m => m.st === 'ok')].filter(Boolean);
    return '<div class="mbg" data-a="close"><div class="modal wide"><h2>가입·알림 안내 보내기</h2><p class="sub">아직 가입 안 한 사람에게는 <b>가입 안내</b>, 가입했지만 알림이 꺼진 사람에게는 <b>알림 켜기 안내</b>가 가요. 이미 다 된 사람은 목록에 안 나와요.<br><b>[카톡으로 보내기]</b>를 누르면 카카오톡 공유 창이 열려요 → 받을 사람(친구·채팅방)을 고르고 보내기. 처음 한 번은 카카오 계정 로그인이 필요해요. 문자로 보내려면 [QR]을 폰 카메라로 찍거나, 폰에서 [문자 앱 열기]를 누르세요.</p>' +
      (list.length ? '<table><tbody>' + list.map(m => '<tr><td><b>' + esc(mLabel(m)) + '</b><div class="sub">' + esc(fmtP(m.phone)) + '</div></td><td>' + memChip(m) + '<div class="sub" style="margin-top:3px">' + (m.st === 'ok' ? '→ 알림 켜기 안내' : '→ 가입 안내') + '</div></td><td class="r" style="white-space:nowrap"><button class="btn xs" data-a="invKakao" data-id="' + m.id + '" style="background:#FEE500;color:#191919;border-color:#FEE500">카톡으로 보내기</button> <a class="btn xs ghost" href="' + esc(smsHref(m)) + '">문자 앱 열기</a> <button class="btn xs ghost" data-a="invQR" data-id="' + m.id + '">' + (V.invQR === m.id ? 'QR 닫기' : 'QR') + '</button> <button class="btn xs ghost" data-a="invCopy" data-id="' + m.id + '">문구 복사</button></td></tr>' + (V.invQR === m.id ? '<tr><td colspan="3" style="text-align:center"><div id="invQRBox" style="display:inline-block;padding:14px;background:#fff;border:1px solid var(--line);border-radius:14px"></div><p class="sub">폰 기본 카메라로 찍으세요 → 뜨는 알림을 누르면 문자 화면이 열려요</p></td></tr>' : '')).join('') + '</tbody></table>' : '<p class="empty">보낼 번호가 없어요</p>') +
      pv.map(m => '<details style="margin-top:8px"><summary class="sub">' + (m.st === 'ok' ? '알림 켜기 안내' : '가입 안내') + ' 문구 미리보기</summary><pre style="white-space:pre-wrap;font:inherit;background:var(--soft);padding:10px;border-radius:10px">' + esc(inviteText(m)) + '</pre></details>').join('') + '<div class="mf"><span style="flex:1"></span><button type="button" class="btn" data-a="close">닫기</button></div></div></div>';
  }
  if (V.modal === 'smsqr' && V.smsQR) return '<div class="mbg" data-a="close"><div class="modal"><h2>💬 ' + esc(V.smsQR.who) + '께 ' + esc(V.smsQR.what || '') + '문자 보내기</h2><p class="sub">PC에서는 문자를 바로 보낼 수 없어요. <b>폰 기본 카메라로 아래 QR을 찍으면</b> 번호(' + esc(fmtP(V.smsQR.ph)) + ')와 링크가 채워진 문자 화면이 열려요 → [보내기]. 관리자 페이지를 폰에서 열면 버튼 한 번에 문자 화면으로 바로 가요.</p><div style="text-align:center"><div id="smsQRBox" style="display:inline-block;padding:12px;background:#fff;border:1px solid var(--line);border-radius:14px"></div></div><details style="margin-top:8px"><summary class="sub">보내는 문구</summary><pre style="white-space:pre-wrap;font:inherit;background:var(--soft);padding:10px;border-radius:10px">' + esc(V.smsQR.txt) + '</pre></details><div class="mf"><span style="flex:1"></span><button type="button" class="btn ghost" data-a="smsCopy">문구 복사</button><button type="button" class="btn" data-a="close">닫기</button></div></div></div>';
  if (V.modal === 'lead') {
    const l = D.leads.find(x => x.id === V.editId) || { st: 'booked', date: '', src: LEAD_SRC[0], grade: '중1' };
    const inp = (id, v, ph, ex) => '<input id="' + id + '" value="' + esc(v || '') + '"' + (ph ? ' placeholder="' + esc(ph) + '"' : '') + (ex || '') + '>';
    if (!V.editId) return '<div class="mbg" data-a="close"><form class="modal" id="leadF" oninput="__leadV(this)"><h2>진단 예약 · 방문 상담</h2>' +
      '<div class="row2"><label><span>학생 이름 <i style="color:var(--acc);font-style:normal">*</i></span>' + inp('ldN', '', '예: 홍길동', ' autocomplete="off"') + '</label><label><span>학년 <i style="color:var(--acc);font-style:normal">*</i></span><select id="ldG">' + GRADES.map(g => opt(g, '중1')).join('') + '</select></label></div>' +
      '<div class="row2"><label><span>어머님 번호 <i style="color:var(--acc);font-style:normal">*</i></span>' + inp('p_ldM', '', '010-0000-0000', ' inputmode="numeric" name="p_ldM"') + '</label><label><span>학생 번호 <i style="color:var(--acc);font-style:normal">*</i></span>' + inp('p_ldP', '', '010-0000-0000', ' inputmode="numeric" name="p_ldP"') + '</label></div>' +
      '<label>어떻게 알고 왔나요<select id="ldSrc">' + LEAD_SRC.map(x => opt(x, LEAD_SRC[0])).join('') + '</select></label>' +
      '<div class="row2"><label>진단 날짜<input type="date" id="ldD" value="' + TODAY + '"></label><label>시간 (선택)<input type="time" id="ldT" step="1800"></label></div>' +
      '<p class="sub" style="margin:6px 0 0"><i style="color:var(--acc);font-style:normal">*</i> 필수 · 어머님·학생 번호로 설문 링크를 문자로 바로 보내요. 학교·연락처·주소·생년월일은 상담 날 학부모님이 태블릿 입학신청서에 직접 적으시고, [등록 처리] 때 학생명부로 넘어가요.</p>' +
      '<div class="mf"><span style="flex:1"></span><button type="button" class="btn ghost" data-a="close">닫기</button><button class="btn ghost" type="submit" disabled>예약만 저장</button><button class="btn" type="submit" data-go="1" disabled>저장하고 바로 상담 시작 →</button></div></form></div>';
    return '<div class="mbg" data-a="close"><form class="modal wide" id="leadF"><h2>🔎 ' + esc(l.name) + ' 진단 기록</h2>' +
      '<div class="row2"><label>학생 이름' + inp('ldN', l.name, '예: 홍길동') + '</label><label>학년<select id="ldG">' + GRADES.map(g => opt(g, l.grade)).join('') + '</select></label></div>' +
      '<div class="row2"><label>학교' + inp('ldS', l.school, '예: 치동중') + '</label><label>어떻게 알고 왔나요<select id="ldSrc">' + LEAD_SRC.map(x => opt(x, l.src)).join('') + '</select></label></div>' +
      '<div class="row2"><label>어머님 번호' + inp('p_ldM', fmtP(l.pMother || ''), '010-0000-0000', ' inputmode="numeric"') + '</label><label>아버님 번호' + inp('p_ldF', fmtP(l.pFather || ''), '010-0000-0000', ' inputmode="numeric"') + '</label></div>' +
      '<div class="row2"><label>학생 번호 (선택)' + inp('p_ldP', fmtP(l.pStudent || ''), '010-0000-0000', ' inputmode="numeric"') + '</label><label>상태<select id="ldSt">' + LEAD_ST.filter(x => x[0] !== 'enrolled' || l.st === 'enrolled').map(([v, t]) => opt(v, l.st, t)).join('') + '</select></label></div>' +
      '<div class="row2"><label>진단 날짜<input type="date" id="ldD" value="' + esc(l.date || '') + '"></label><label>시간<input type="time" id="ldT" step="1800" value="' + esc(l.time || '') + '"></label></div>' +
      (V.editId ? formBox(l) : '') +
      '<h3 style="margin:14px 0 6px">진단 테스트 결과 <span class="sub" style="font-weight:400">(원장 기재 · 결과 브리핑에 그대로 나와요)</span></h3>' +
      '<div class="row2"><label>응시 과정' + inp('ldCo', l.course, '예: 중2-1 전 범위') + '</label><label>현재 수준·진도' + inp('ldLv', l.level, '예: 중2-1 마무리, 연산 실수 잦음') + '</label></div>' +
      '<div class="row3" style="grid-template-columns:1fr 1fr 1fr"><label>득점 / 문항' + inp('ldSc', l.score, '예: 18/25') + '</label><label>점수' + inp('ldPts', l.pts, '예: 72', ' inputmode="numeric"') + '</label><label>소요 시간 (분 / 60)' + inp('ldMin', l.mins, '예: 55', ' inputmode="numeric"') + '</label></div>' +
      '<label>풀이 논리</label><div class="bar" style="flex-wrap:wrap;margin:-2px 0 8px">' + LOGIC.map((x, i) => '<label style="display:inline-flex;gap:5px;align-items:center;font-weight:400;margin:0 12px 0 0;white-space:nowrap"><input type="checkbox" style="width:auto;min-height:0;margin:0" id="ldLg' + i + '"' + ((l.logic || []).includes(x) ? ' checked' : '') + '> ' + esc(x) + '</label>').join('') + '</div>' +
      '<label>막힐 때<select id="ldStk">' + STUCK.map(x => opt(x, l.stuck || '', x || '-')).join('') + '</select></label>' +
      '<div class="row2"><label>강점' + inp('ldStr', l.strong, '예: 개념 이해 빠름') + '</label><label>보완 우선' + inp('ldWk', l.weak, '예: 일차함수 그래프, 서술형 풀이 과정') + '</label></div>' +
      '<label>종합 소견<textarea id="ldSum" rows="2" placeholder="브리핑에서 어머님께 드릴 한두 문장">' + esc(l.sum || '') + '</textarea></label>' +
      '<div class="row3" style="grid-template-columns:1fr 1fr 1fr"><label>추천 반·요일' + inp('ldRec', l.rec, '예: B반 · 월수금') + '</label><label>배정 교재' + inp('ldBk', l.book, '예: 개념원리 중2-2') + '</label><label>보충 포인트' + inp('ldFix', l.fix, '예: 중1 일차방정식') + '</label></div>' +
      '<label>상담 메모<textarea id="ldM" rows="3" placeholder="학부모님 고민, 다니는 학원, 원하는 점, 비용 이야기 등">' + esc(l.memo || '') + '</textarea></label>' +
      '<div class="row2"><label>학부모 반응<select id="ldRe">' + LEAD_REACT.map(x => opt(x, l.react || '', x || '-')).join('') + '</select></label><label>다음 연락할 날<input type="date" id="ldNx" value="' + esc(l.next || '') + '"></label></div>' +
      '<p class="sub" style="margin:6px 0 0">진단을 마치고 결과를 적으면 상태가 자동으로 "진단 완료"가 돼요. 다음 연락할 날이 되면 대시보드에 떠요.</p>' +
      '<div class="mf">' + (V.editId ? leadDelBtn(l, '') : '') + '<span style="flex:1"></span><button type="button" class="btn ghost" data-a="close">닫기</button><button class="btn" type="submit">저장</button></div></form></div>';
  }
  if (V.modal === 'bulk') {
    const b = V.bulk;
    return '<div class="mbg" data-a="close"><form class="modal wide" id="bulkF"><h2>엑셀에서 여러 명 붙여넣기</h2><p class="sub">엑셀에서 아래 순서로 열을 맞춰 복사(Ctrl+C)한 뒤 아래 칸에 붙여넣기(Ctrl+V) 하세요. 첫 줄이 제목이면 자동으로 건너뛰어요.<br><b>이름 · 학년(초4~고3) · 학생 번호 · 아버님 번호 · 어머님 번호 · 학교(선택)</b></p><textarea id="bulkIn" rows="7" placeholder="홍길동	중2	010-1111-2222	010-3333-4444	010-5555-6666"></textarea><button type="button" class="btn ghost" data-a="bulkCheck">미리보기</button>' +
      (b ? '<table><thead><tr><th>이름</th><th>학년</th><th>학생</th><th>아버님</th><th>어머님</th><th>학교</th><th>확인</th></tr></thead><tbody>' + b.map(r => '<tr><td>' + esc(r.name) + '</td><td>' + esc(r.grade) + '</td><td>' + esc(fmtP(r.student)) + '</td><td>' + esc(fmtP(r.father)) + '</td><td>' + esc(fmtP(r.mother)) + '</td><td>' + esc(r.school || '') + '</td><td>' + (r.err ? chip(r.err, 'bad') : chip('등록 가능', 'ok')) + '</td></tr>').join('') + '</tbody></table>' : '') +
      '<div class="mf"><span style="flex:1"></span><button type="button" class="btn ghost" data-a="close">취소</button><button class="btn" type="submit"' + (b && b.some(r => !r.err) ? '' : ' disabled') + '>' + (b ? b.filter(r => !r.err).length + '명 등록' : '등록') + '</button></div></form></div>';
  }
  return '';
}

/* ---------- 그리기 ---------- */
function loginView() {
  return '<div class="login"><form id="loginF" class="card"><h1>더밀착수학 관리자</h1><p class="sub">원장님 계정(폰 앱과 같은 번호·비밀번호)으로 로그인하세요</p>' + (V.msg ? '<p class="err">' + esc(V.msg) + '</p>' : '') + '<label>휴대폰번호<input id="lP" inputmode="numeric" autocomplete="username"></label><label>비밀번호<input id="lW" type="password" autocomplete="current-password"></label><button class="btn" type="submit"' + (V.busy ? ' disabled' : '') + '>로그인</button><p class="sub">관리자 v' + ADMIN_VERSION + ' · <a href="./">폰 앱으로 가기</a></p></form></div>';
}
bankInit(() => render(), { db, doc, getDoc, setDoc, deleteDoc });
drillInit(() => render(), { db, doc, setDoc, updateDoc, deleteDoc, getDocs, collection, query, where, D: () => D, stu, active, TNAME, testData, saveTest: t => saveTest(t), reData, curOf: s => (s ? defaultsFor(s, '수학').course : ''), evKind: e => evKind(e), today: () => off(0), CUR, BY_SUBJ, bankTok, bankLoadKey, toast: m => toast(m) });
function render() {
  const keep = {}; let focusId = null;
  app.querySelectorAll('input[id],textarea[id],select[id]').forEach(el => { keep[el.id] = el.type === 'checkbox' ? { c: el.checked } : { v: el.value }; });
  const hw = {}; app.querySelectorAll('input[name=hwS],input[name=schCk]').forEach(el => hw[el.value] = el.checked);
  V.keep = keep;
  const ae = document.activeElement; if (ae && ae.id && app.contains(ae)) focusId = ae.id;
  const main = app.querySelector('main'); const sc = main ? main.scrollTop : 0;
  let html;
  if (V.screen === 'loading') html = '<div class="login"><div class="card"><h1>더밀착수학 관리자</h1><p class="sub">불러오는 중...</p></div></div>';
  else if (V.screen === 'login') html = loginView();
  else {
    let page = '';
    if (!isOwnerMe() && !STAFF_PAGES.includes(V.page)) V.page = 'dash';
    try { page = ({ dash: pDash, qr: pAtt, students: pPeople, att: pAtt, log: pLog, hw: pHw, exam: pExam, school: pPeople, fin: pFin, lead: pLeads, roster: pPeople, notice: pNotice, msg: pMsg, staff: pStaff, drill: pDrill, bank: pBank, set: pSet }[V.page] || pDash)(); }
    catch (e) { console.error(e); page = '<section class="card"><p class="err">화면 오류: ' + esc(e.message) + '</p></section>'; }
    html = '<aside><div class="brand">더밀착수학<span style="font:500 12px \'Noto Sans KR\',sans-serif;opacity:.7;margin-left:6px;vertical-align:2px">v' + ADMIN_VERSION + '</span><small style="display:flex;align-items:center;gap:8px">관리자 <button data-a="appUpd" title="최신 버전으로 다시 불러오기" style="font:600 11px \'Noto Sans KR\',sans-serif;color:#fff;background:' + (V.newVer ? '#ff5a5f' : 'rgba(255,255,255,.18)') + ';border:0;border-radius:999px;padding:2px 8px;line-height:1.5;cursor:pointer">' + (V.updBusy ? '불러오는 중…' : V.newVer ? '⟳ 새 버전 v' + esc(V.newVer) : '⟳ 업데이트') + '</button></small></div><nav>' + navList().map(([k, l], i, arr) => (i === 0 ? '<div class="ng">매일</div>' : NAV_DAILY.includes(arr[i - 1][0]) && !NAV_DAILY.includes(k) ? '<div class="ng">관리</div>' : '') + '<button data-a="go" data-v="' + k + '" class="' + (V.page === k ? 'on' : '') + '">' + l + navBadge(k) + '</button>').join('') + '</nav><div class="foot"><a href="./" target="_blank">폰 앱 열기</a><a href="./install.html" target="_blank">설치 안내 페이지</a><a href="./privacy.html" target="_blank">개인정보 처리방침</a><button data-a="logout">로그아웃</button></div></aside>' + mobileBars() + '<main>' + page + '</main>' + modalHtml();
  }
  if (V.toast) html += '<div class="toast">' + esc(V.toast) + '</div>';
  const same = app.dataset.p === V.page + V.screen;
  app.innerHTML = html; app.dataset.p = V.page + V.screen;
  Object.entries(keep).forEach(([id, k]) => { const el = document.getElementById(id); if (!el || el.disabled || id.startsWith('fn_') || id === 'dashD' || id === 'exSel') return; if ('c' in k) { if (id !== 'autoN' && id !== 'hwLateN' && id !== 'lateN') el.checked = k.c; } else { el.value = k.v; if (el.tagName === 'SELECT' && el.selectedIndex < 0 && el.options.length) el.selectedIndex = 0; } });
  if (document.querySelector('.cps,.wbar')) logPaint();
  app.querySelectorAll('input[name=hwS],input[name=schCk]').forEach(el => { if (el.value in hw) el.checked = hw[el.value]; });
  { const lf = document.getElementById('leadF'); if (lf && V.modal === 'lead' && !V.editId) window.__leadV(lf); }
  if (focusId) { const el = document.getElementById(focusId); if (el) el.focus(); }
  TY.sync(V.page === 'msg' && V.chat ? V.chat : null);
  const nm = app.querySelector('main'); if (nm && same) nm.scrollTop = sc;
  const cb = document.getElementById('chatBody'); if (cb) cb.scrollTop = cb.scrollHeight;
  if (window.innerWidth <= 800 && V.navSeen !== V.page) { const on = document.querySelector('nav button.on'); if (on) { V.navSeen = V.page; const nv = on.parentElement; nv.scrollLeft = (on.offsetLeft - nv.offsetLeft) - (nv.clientWidth - on.offsetWidth) / 2; } }
  if (V.modal === 'lead' && V.formQR) { const box = document.getElementById('formQRBox'); const l = D.leads.find(x => x.id === V.formQR); if (box && l && l.tok && window.qrcode) { const q = window.qrcode(0, 'M'); q.addData(formUrl(l.tok, 'parent')); q.make(); box.innerHTML = q.createImgTag(5, 4); } }
  if (V.page === 'lead' && V.bookQR) { const box = document.getElementById('bookQRBox'); if (box && window.qrcode) { const q = window.qrcode(0, 'M'); q.addData(BOOK_URL); q.make(); box.innerHTML = q.createImgTag(5, 4); } }
  if (V.modal === 'smsqr' && V.smsQR) { const box = document.getElementById('smsQRBox'); if (box && window.qrcode && window.qrcode.stringToBytesFuncs) { window.qrcode.stringToBytes = window.qrcode.stringToBytesFuncs['UTF-8']; try { const q = window.qrcode(0, 'L'); q.addData('SMSTO:' + V.smsQR.ph + ':' + V.smsQR.txt, 'Byte'); q.make(); box.innerHTML = q.createImgTag(Math.max(2, Math.floor(340 / (q.getModuleCount() + 8))), 4); } catch (e) { box.innerHTML = '<p class="sub">QR을 만들 수 없어요. [문구 복사]를 써 주세요.</p>'; } } }
  if (V.modal === 'invite' && V.invQR) { const box = document.getElementById('invQRBox'); const m = D.members.find(x => x.id === V.invQR); if (box && m && window.QRCode) { const mk = t => { const txt = 'SMSTO:' + m.phone + ':' + t; box.innerHTML = '';
      if (window.qrcode && window.qrcode.stringToBytesFuncs) { // 한글(UTF-8)을 정확히 계산하는 QR 라이브러리
        window.qrcode.stringToBytes = window.qrcode.stringToBytesFuncs['UTF-8']; const q = window.qrcode(0, 'L'); q.addData(txt, 'Byte'); q.make();
        const n = q.getModuleCount(); box.innerHTML = q.createImgTag(Math.max(2, Math.floor(340 / (n + 8))), 4); return; }
      new window.QRCode(box, { text: txt, width: 300, height: 300, correctLevel: window.QRCode.CorrectLevel.L }); };
    // 한글이 많으면 QR 용량을 넘어요 → 넘으면 짧은 안내문으로
    try { mk(inviteText(m)); } catch (e) { try { mk(shortInvite(m)); } catch (e2) { box.innerHTML = '<p class="sub">QR을 만들 수 없어요. [문구 복사]를 써 주세요.</p>'; } } } }
}
let rT = null; const sr = () => { if (rT) return; rT = requestAnimationFrame(() => { rT = null; render(); }); };
let tt; const toast = m => { V.toast = m; clearTimeout(tt); tt = setTimeout(() => { V.toast = ''; render(); }, 3000); render(); };
const fail = (e, m) => { console.error(e); toast(m || '저장하지 못했어요. 인터넷 연결을 확인해 주세요.'); };
// 버튼 처리 중 실패를 아무도 안 잡으면(조용히 묻힘) 화면에 알려요 — 저장·권한·연결 오류만, 5초에 한 번
let lastErrToast = 0;
const errMsg = e => { const c = (e && e.code) || ''; return c.includes('permission-denied') ? '권한이 없어 저장하지 못했어요. 다시 로그인해 보세요.' : c.includes('unavailable') || c.includes('network') || (e && e.name === 'TypeError' && /fetch/i.test(e.message || '')) ? '인터넷 연결이 불안정해 처리하지 못했어요. 다시 해 주세요.' : c ? '처리하지 못했어요 (' + c + '). 다시 해 주세요.' : ''; };
addEventListener('unhandledrejection', ev => { const m = errMsg(ev.reason); if (m && Date.now() - lastErrToast > 5000) { lastErrToast = Date.now(); toast(m); } });

/* ---------- 데이터 ---------- */
let unsubs = [];
// 등원 지연 안심 알림·하원 누락 알림: 1분마다 확인 (태블릿·폰과 겹쳐도 한 번만 가요)
setInterval(() => { if (!D.attLoaded || !D.students.length || !D.sched) return; const day = off(0);
  runAlerts(db, { day, nowHm: hm(), students: active(), att: D.att[day] || {}, sched: D.sched, absSids: new Set(D.abs.filter(x => x.date === day).map(x => x.sid)), offDay: D.exams.some(e => evKind(e) === 'off' && onDay(e, day)), cfg: D.cfg }, 'pc', {
    late: async (s, u, tx) => { push([s.id + '|parent'], tx, { tag: 'late' }); await sysP(s.id, tx).catch(() => { }); },
    noout: async (l, tx) => { push(['teacher'], tx, { tag: 'noout' }); } }); }, 60000);
// 저녁 식사 알림 날짜 동기화: 30초마다 확인, 바뀌었을 때만 서버로 (원장님 화면)
setInterval(() => { if (isOwnerMe() && D.finLoaded && D.students.length) syncDinner(db, auth, dinnerDays(), nextWeekdays(TODAY, 14)); }, 30000);
let schedT = null; const schedSoon = () => { clearTimeout(schedT); schedT = setTimeout(() => syncSched(db, { students: D.students, fin: isOwnerMe() ? D.fin : null, extra: D.extra, sched: D.sched, owner: isOwnerMe() && !!D.finLoaded, today: TODAY, att: D.attLoaded ? D.att : null }), 1500); };
// 출결 태블릿 번호 입력용: 학생별 휴대폰 뒤 4자리(학생 번호, 없으면 부모님 번호)를 students.p4에 맞춰 둠 (원장님 기기만)
let p4T = null; const p4Soon = () => { if (!isOwnerMe()) return; clearTimeout(p4T); p4T = setTimeout(syncP4, 2000); };
const p4Of = sid => { const ms = (D.members || []).filter(m => m.sid === sid && m.phone); const st = ms.filter(m => m.rel === 'student'); const use = st.length ? st : ms.filter(m => m.rel === 'mother' || m.rel === 'father'); return [...new Set(use.map(m => String(m.phone).replace(/\D/g, '').slice(-4)).filter(x => x.length === 4))].sort(); };
async function syncP4() {
  if (!isOwnerMe() || !D.students.length || !D.membersLoaded) return;
  for (const st of D.students) { if (st.left) continue; const want = p4Of(st.id); if (JSON.stringify(want) !== JSON.stringify(st.p4 || [])) await updateDoc(doc(db, 'students', st.id), { p4: want }).catch(e => console.warn('p4', e)); }
}
// 숙제 기한 알림 목록 맞추기 + 하루 한 번 주인 없는 숙제 사진 정리
let hwT = null; const hwSoon = () => { clearTimeout(hwT); hwT = setTimeout(() => { if (!D.hwLoaded || !D.students.length) return; syncHwReminders(auth, D.hw, D.students, !(D.cfg && D.cfg.hwLate === false)).catch(() => { }); cleanHwOrphans(auth, D.hw).catch(() => { }); }, 4000); };
const L = (q, fn) => unsubs.push(onSnapshot(q, fn, e => console.warn('구독 오류', e.code)));
function subscribe() {
  L(doc(db, 'config', 'main'), d => { D.cfg = d.exists() ? d.data() : null; sr(); });
  L(doc(db, 'config', 'hid'), d => { D.hid = d.exists() ? d.data() : {}; sr(); });
  setTimeout(() => { syncTeacherSubs(db, auth); if (isOwnerMe()) syncOwnerSub(auth); }, 4000);
  L(collection(db, 'students'), s => { D.students = docs(s).sort((a, b) => a.name.localeCompare(b.name, 'ko')); p4Soon(); billSoon(); if (isOwnerMe()) { const nl = D.students.filter(x => x.left && !x.leftAt); if (nl.length) { const b = writeBatch(db); nl.forEach(x => b.update(doc(db, 'students', x.id), { leftAt: TODAY })); b.commit().catch(e => console.warn(e)); } } sr(); });
  L(query(collection(db, 'att'), where('date', '>=', off(-400))), s => { D.att = {}; docs(s).forEach(x => { (D.att[x.date] || (D.att[x.date] = {}))[x.sid] = x; }); if (!D.attLoaded) setTimeout(schedSoon, 3000); D.attLoaded = true; sr(); });
  L(query(collection(db, 'msgs'), where('ts', '>=', now() - 150 * 864e5)), s => { D.threads = {}; docs(s).forEach(m => (D.threads[m.th] || (D.threads[m.th] = [])).push(m)); Object.values(D.threads).forEach(t => t.sort((a, b) => (a.ts || 0) - (b.ts || 0))); if (V.chat && V.page === 'msg') markRead(V.chat); sr(); });
  L(collection(db, 'hw'), s => { D.hw = docs(s); D.hwLoaded = true; sr(); hwSoon(); });
  L(collection(db, 'logs'), s => { D.logs = docs(s); sr(); });
  L(query(collection(db, 'tests'), where('date', '>=', off(-400))), s => { D.tests = docs(s); sr(); });
  L(collection(db, 'notices'), s => { D.notices = docs(s); sr(); });
  L(query(collection(db, 'reqs'), where('st', '==', 'pending')), s => { D.req = docs(s); sr(); });
  L(collection(db, 'push'), s => { D.push = Object.fromEntries(s.docs.map(d => [d.id, (d.data().subs || []).map(x => x.endpoint)])); sr(); });
  L(collection(db, 'members'), s => { D.members = docs(s); D.membersLoaded = true; sr(); p4Soon(); });
  L(collection(db, 'exams'), s => { D.exams = docs(s); sr(); });
  L(collection(db, 'staff'), s => { D.staff = docs(s); sr(); });
  L(query(collection(db, 'abs'), where('date', '>=', off(-400))), s => { D.abs = docs(s); sr(); });
  L(query(collection(db, 'calls'), where('st', 'in', ['new', 'ok'])), s => { D.calls = docs(s); sr(); });
  L(collection(db, 'sched'), s => { D.sched = Object.fromEntries(s.docs.map(d => [d.id, d.data()])); schedSoon(); });
  L(query(collection(db, 'extra'), where('date', '>=', off(-400))), s => { D.extra = {}; s.docs.forEach(d => { D.extra[d.id] = d.data(); }); schedSoon(); sr(); });
  L(collection(db, 'leads'), s => { D.leads = docs(s); sr(); });
  if (isOwnerMe()) L(collection(db, 'kiosk'), s => { D.kiosk = docs(s).sort((a, b) => (b.ts || 0) - (a.ts || 0)); sr(); });
  L(collection(db, 'forms'), s => { D.forms = {}; s.docs.forEach(d => { D.forms[d.id] = d.data(); }); sr(); adoptRemote(); });
  if (isOwnerMe()) L(collection(db, 'apply'), s => { D.apply = docs(s).filter(x => x.st === 'new').sort((a, b) => ((a.ts && a.ts.seconds) || 0) - ((b.ts && b.ts.seconds) || 0)); sr(); });
  if (isOwnerMe()) L(collection(db, 'sinfo'), s => { D.sinfo = {}; s.docs.forEach(d => { D.sinfo[d.id] = d.data(); }); sr(); });
  if (isOwnerMe()) L(collection(db, 'bills'), s => { D.bills = {}; s.docs.forEach(d => { D.bills[d.id] = d.data(); }); billSoon(); });
  if (isOwnerMe()) L(collection(db, 'fin'), s => { D.fin = {}; D.finSet = null; s.docs.forEach(d => { if (d.id === 'settings') D.finSet = d.data(); else if (d.id.startsWith('m_')) D.fin[d.id.slice(2)] = d.data(); }); if (V.ym && !V.finDirty) V.finEdit = D.fin[V.ym] ? clone(D.fin[V.ym]) : (V.finEdit && V.finEdit.ym === V.ym ? V.finEdit : null); D.finLoaded = true; schedSoon(); sr();  billSoon(); });
}
app.addEventListener('dragover', e => { const f = e.target.closest && e.target.closest('#bF'); if (f) { e.preventDefault(); f.classList.add('drag'); } });
app.addEventListener('dragleave', e => { const f = e.target.closest && e.target.closest('#bF'); if (f) f.classList.remove('drag'); });
app.addEventListener('drop', e => { const f = e.target.closest && e.target.closest('#bF'); if (!f) return; e.preventDefault(); f.classList.remove('drag'); if (e.dataTransfer && e.dataTransfer.files.length) { (V.bf = V.bf || []).push(...e.dataTransfer.files); render(); } });
document.addEventListener('click', e => { const im = e.target.closest && e.target.closest('[data-lb]'); if (im) lightbox(im.dataset.lb, (im.dataset.g || '').split(',').filter(Boolean)); });
setInterval(() => { if (auth.currentUser) freshToken(auth, true).then(render).catch(() => { }); }, 40 * 60e3);
onAuthStateChanged(auth, user => {
  if (user) freshToken(auth).then(render).catch(() => { });
  unsubs.forEach(f => f()); unsubs = [];
  if (!user) { V.screen = 'login'; render(); return; }
  V.screen = 'loading'; render();
  const u = onSnapshot(doc(db, 'config', 'main'), async d => {
    u();
    if (!d.exists()) { V.msg = '원장님 계정만 관리자 페이지를 쓸 수 있어요.'; signOut(auth); return; }
    V.staff = null;
    if (d.data().owner !== user.uid) {
      const ph = (user.email || '').split('@')[0];
      try { const sd = await getDoc(doc(db, 'staff', ph)); const x = sd.exists() ? sd.data() : null; if (!x || x.st !== 'ok' || x.uid !== user.uid) throw 0; V.staff = x; }
      catch (e) { V.msg = '원장님·승인된 부원장만 관리자 페이지를 쓸 수 있어요.'; signOut(auth); return; }
    }
    D.cfg = d.data(); V.screen = 'app'; V.msg = ''; subscribe(); render(); setTimeout(() => wifiAutoSync(true), 1500);
    if (!V.staff) announceUpdate(db, auth);
    try { if ('Notification' in window && Notification.permission === 'granted') enablePush(db, user.uid, ['teacher']).catch(e => console.warn('autoPush', e)); } catch (e) { }
  }, () => { V.msg = '원장님 계정만 관리자 페이지를 쓸 수 있어요.'; signOut(auth); });
});

/* ---------- 쓰기 ---------- */
// 원장님이 직접 보낸 메시지만 30분 안에 안 읽으면 다시 알림(최대 2번) — 자동 알림은 다시 알리지 않아요
const msg = (th, sid, f, t, x) => addDoc(collection(db, 'msgs'), Object.assign({ th, sid, f, t, at: stamp(), ts: now(), r: false }, x || {})).then(ref => { if (f === 't') remindLater(auth, ref.id); return ref; });
const push = (targets, text, opts) => { sendPush(db, auth, targets, text, Object.assign({ prune: true }, opts || {})); };
// 자동 알림은 어머님·아버님 대화방에 각각 따로 → 읽음도 각자. 푸시는 '학생id|parent'로 한 번(두 분 기기 모두 받음)
const PTH = sid => PREL.map(r => sid + '|' + r);
const sysP = (sid, t) => Promise.all(PTH(sid).map(th => msg(th, sid, 's', t)));
// 입력 중 표시 (상대 화면에 ● ● ●): 학부모 대화는 형제 방 이름으로도 같이 써요
const TY = createTyping({ db, doc, setDoc, onSnapshot, myF: () => 't', writeKeys: k => { const [sid, r] = k.split('|'); return r === 'student' ? [k] : famSids(sid).map(x => x + '|' + r); } });
document.addEventListener('input', e => { if (e.target && e.target.id === 'tT') tfLive(); });
document.addEventListener('change', e => { if (e.target && ['tN', 'tW', 'tT'].includes(e.target.id)) tfLive(); });
// 메시지 첨부: 📎로 고르기 · 붙여넣기(Ctrl+V) · 끌어다 놓기 → 보낼 목록(V.mFiles)에 모아 두고 전송 때 올려요
function mqAdd(list) { const a = [...(V.mFiles || []), ...list].slice(0, MSG_MAX_FILES); if ((V.mFiles || []).length + list.length > MSG_MAX_FILES) toast('한 번에 ' + MSG_MAX_FILES + '개까지 보낼 수 있어요'); V.mFiles = a; const el = document.getElementById('msgFq'); if (el) el.innerHTML = msgQueueHtml(V.mFiles, esc); }
document.addEventListener('change', e => { if (e.target && e.target.id === 'msgF') { mqAdd([...e.target.files]); e.target.value = ''; } });
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-mq]'); if (b) { e.preventDefault(); V.mFiles = (V.mFiles || []).filter((_, i) => i !== +b.dataset.mq); const el = document.getElementById('msgFq'); if (el) el.innerHTML = msgQueueHtml(V.mFiles, esc); } });
document.addEventListener('paste', e => { if (!e.target || e.target.id !== 'msgIn') return; const fs = [...((e.clipboardData && e.clipboardData.files) || [])]; if (fs.length) { e.preventDefault(); mqAdd(fs); } });
document.addEventListener('dragover', e => { if (e.target.closest && e.target.closest('#chatBody,#sendF')) e.preventDefault(); });
document.addEventListener('drop', e => { if (!(e.target.closest && e.target.closest('#chatBody,#sendF')) || !e.dataTransfer || !e.dataTransfer.files.length) return; e.preventDefault(); mqAdd([...e.dataTransfer.files]); });
document.addEventListener('input', e => { if (e.target && e.target.id === 'msgIn') { if (e.target.value.trim()) TY.ping(); else TY.stop(); } });
document.addEventListener('focusout', e => { if (e.target && e.target.id === 'msgIn') setTimeout(() => { const x = document.activeElement; if (!x || x.id !== 'msgIn') TY.stop(); }, 300); });
const notifyParent = (sid, t) => { if (D.cfg && D.cfg.autoNotify === false) return Promise.resolve(); push([sid + '|parent'], t); return sysP(sid, t).catch(e => console.warn(e)); };
function pushCard() {
  const st = pushState(auth.currentUser && auth.currentUser.uid); let hid = 0; try { hid = +localStorage.getItem('tmm-adm-pushhide') || 0; } catch (e) { } if (st === 'off' || st === 'on' || V.pushHide || Date.now() < hid) return '';
  const inner = st === 'denied' ? '<p class="sub">이 PC 브라우저에서 알림이 차단돼 있어요. 주소창 왼쪽 자물쇠 → 사이트 설정 → 알림 → 허용으로 바꿔 주세요.</p>' : st === 'unsupported' ? '<p class="sub">이 브라우저는 알림을 지원하지 않아요. 크롬이나 엣지에서 열어 주세요.</p>' : '<p class="sub">등원·가입 요청, 숙제 완료, 학생·학부모 메시지가 오면 이 PC에도 알림이 떠요. (폰 앱에서도 따로 켜 주세요)</p><button class="btn" data-a="pushOn">이 PC에서 알림 받기</button>';
  return '<section class="card" style="padding:10px 16px;display:flex;align-items:center;gap:10px;flex-wrap:wrap"><b style="white-space:nowrap">🔔 이 PC 알림</b><div style="flex:1;min-width:240px">' + inner.replace(/<p class="sub">/, '<p class="sub" style="margin:0">').replace('<button class="btn" data-a="pushOn">', '</div><button class="btn sm" data-a="pushOn">') + '<button class="btn xs ghost" data-a="pushHide">2주간 숨기기</button></section>';
}
function markRead(k) { if (document.visibilityState !== 'visible') return; const l = fthread(k).filter(m => m.f === 'o' && !m.r); if (!l.length) return; const b = writeBatch(db); l.forEach(m => { m.r = true; b.update(doc(db, 'msgs', m.id), { r: true }); }); b.commit().catch(e => console.warn(e)); }
function linkUser(b, m) {
  b.update(doc(db, 'members', m.id), { st: 'ok' });
  b.set(doc(db, 'users', m.uid), { phone: m.phone, sids: arrayUnion(m.sid), rels: { [m.sid]: m.rel }, ths: arrayUnion(...thsOf(m.sid, m.rel)) }, { merge: true });
  if (m.rel !== 'student') { const kid = memberOf(m.sid, 'student'); if (kid) b.update(doc(db, 'members', kid.id), { guardianOk: true }); }
}
function addMember(b, sid, rel, phone, name, grade) {
  const ex = rel !== 'student' && D.members.find(m => m.phone === phone && m.st === 'ok' && m.uid);
  const m = { sid, rel, phone, st: ex ? 'ok' : 'none', name, grade, guardianOk: false };
  if (ex) { m.uid = ex.uid; b.set(doc(db, 'users', ex.uid), { sids: arrayUnion(sid), rels: { [sid]: rel }, ths: arrayUnion(...thsOf(sid, rel)) }, { merge: true }); }
  b.set(doc(collection(db, 'members')), m); return !!ex;
}
async function saveLogFor(sid, b, ovr) {
  const day = curDay();
  const s = stu(sid); const g = id => (document.getElementById(id) || {}).value || '';
  const sh = ovr ? ovr.sh : true; const items = [];
  if (ovr) items.push({ subj: ACT, course: ACT, unit: ovr.unit, c: null, p: null, w: 100, cm: ovr.cm || '' });
  else { const ks = logKeys(sid); ks.forEach(key => { const subj = g('lj_' + key) || '수학', course = g('lc_' + key), unit = g('lu_' + key), act = subj === ACT, c = act ? null : +g('lpc_' + key), p = act ? null : 100 - (+g('lpc_' + key) || 0), w = ks.length > 1 ? +g('lw_' + key) : 100, cm = g('lm_' + key).trim(); items.push({ subj, course, unit, c, p, w, cm }); }); }
  items.forEach((it, k) => { if (!it.unit && !it.cm) throw new Error(s.name + (items.length > 1 ? ' ' + (k + 1) + '번째 줄' : '') + ': 단원을 고르지 않았으면 그 줄 메모에 오늘 한 내용을 꼭 적어 주세요'); });
  if (items.length > 1 && items.reduce((a, it) => a + it.w, 0) !== 100) throw new Error(s.name + ': 항목 비중 합이 100%가 되게 맞춰 주세요');
  const r = (D.att[day] || {})[sid]; const open = r && r.st !== '결석' && !r.out && day === off(0); const ts = now();
  items.forEach((it, k) => b.set(doc(collection(db, 'logs')), { sid, date: day, subj: it.subj, course: it.course, unit: it.unit, c: it.c, p: it.p, w: it.w, cm: it.cm, sh, ts: ts + k }));
  const math = items.filter(it => it.subj === '수학').pop(); if (math && s.course !== math.course) b.update(doc(db, 'students', sid), { course: math.course });
  if (r) b.update(doc(db, 'att', day + '_' + sid), { logged: true });
  // 학습 기록을 올려도 학생에게는 알림·메시지를 보내지 않아요 (원장님 요청)
  // 학부모님께는 수업 중간에 보내지 않고, 하원 알림에 수업 내용을 함께 보내요. 이미 하원한 뒤에 기록을 올린 경우에만 따로 보내요.
  const late = sh && r && r.out && r.st !== '결석' && !(D.cfg && D.cfg.autoNotify === false);
  const sumTxt = late ? '[수업 내용] ' + s.name + ' 학생 ' + fmtD(day) + '\n' + lessonSummary(items.map(it => ({ ...it, sh: true }))) : '';
  if (late) PTH(sid).forEach(th => b.set(doc(collection(db, 'msgs')), { th, sid, f: 's', t: sumTxt, at: stamp(), ts: now(), r: false }));
  pendingPush.push(() => { if (late) push([sid + '|parent'], sumTxt); });
  if (V.logN) delete V.logN[sid];
  return s.name + (items.length > 1 ? '(' + items.length + ')' : '');
}
let pendingPush = [];
const flushPush = () => { const l = pendingPush; pendingPush = []; l.forEach(f => f()); };
function parseBulk(txt) {
  const rows = txt.split(/\r?\n/).map(l => l.split(/\t|,/).map(x => x.trim())).filter(r => r.some(x => x));
  if (rows.length && !GRADES.includes(rows[0][1]) && /이름|학생/.test(rows[0][0])) rows.shift();
  const seen = new Set(active().map(s => s.name));
  return rows.map(r => {
    const o = { name: r[0] || '', grade: r[1] || '', student: digits(r[2]), father: digits(r[3]), mother: digits(r[4]), school: (r[5] || '').trim() };
    o.err = !o.name ? '이름 없음' : !GRADES.includes(o.grade) ? '학년은 초4~고3' : [o.student, o.father, o.mother].some(p => p && (p.length < 10 || p.length > 11)) ? '번호 확인' : ![o.student, o.father, o.mother].some(p => p) ? '번호 없음' : seen.has(o.name) ? '이미 있는 이름' : '';
    seen.add(o.name); return o;
  });
}

/* ---------- 이벤트 ---------- */
app.addEventListener('click', async e => {
  const el = e.target.closest('[data-a]'); if (!el) return;
  if (el.dataset.a === 'close' && e.target !== el) return;
  let a = el.dataset.a; const id = el.dataset.id, v = el.dataset.v;
  try {
    if (a === 'mMenu') { V.mMenu = !V.mMenu; return render(); }
    if (a === 'go') { V.mMenu = false; if (window.innerWidth <= 800) window.scrollTo(0, 0); V.page = v; if (v === 'msg' && V.chat) markRead(V.chat); return render(); }
    if (a === 'pushOn') { try { await enablePush(db, auth.currentUser.uid, ['teacher']); syncTeacherSubs(db, auth); if (isOwnerMe()) syncOwnerSub(auth); toast('이 PC에서 알림이 켜졌어요'); } catch (e) { toast(pushErrorText(e)); } return render(); }
    if (a === 'pushHide') { V.pushHide = true; try { localStorage.setItem('tmm-adm-pushhide', String(Date.now() + 14 * 864e5)); } catch (e) { } return render(); }
    if (a === 'logout') { await signOut(auth); return; }
    if (a === 'wifiReg') { const ip = await myIp(); if (!ip) return toast('인터넷 주소를 확인하지 못했어요. 잠시 후 다시 눌러 주세요'); const l = [...new Set([...((D.cfg && D.cfg.wifiIps) || []), ip])]; await updateDoc(doc(db, 'config', 'main'), { wifiIps: l, wifiAuto: true }); return toast('교습소 인터넷 주소(' + ip + ')를 등록했어요 · 자동 등원 켜짐'); }
    if (a === 'wifiTog') { const on = !(D.cfg && D.cfg.wifiAuto); await updateDoc(doc(db, 'config', 'main'), { wifiAuto: on }); return toast('와이파이 자동 등원 ' + (on ? '켬' : '끔')); }
    if (a === 'wifiClr') { if (!confirm('등록된 교습소 인터넷 주소를 지울까요?')) return; await updateDoc(doc(db, 'config', 'main'), { wifiIps: [], wifiAuto: false }); return toast('지웠어요'); }
    if (a === 'attEdit') { V.attSid = id; V.attDate = v; V.modal = 'att'; return render(); }
    if (a === 'attDel') { if (!confirm('이 날 출결 기록을 삭제할까요?')) return; await deleteDoc(doc(db, 'att', V.attDate + '_' + V.attSid)); V.modal = null; return toast('출결 기록을 삭제했어요'); }
    if (a === 'finYm') { e.preventDefault(); if (V.finDirty) return toast('저장 중이에요. 잠시 후 다시 눌러 주세요'); finOpen(v); return render(); }
    if (a === 'finNew') { const m = finNewMonth(); if (D.fin[m.ym]) return toast(ymLabel(m.ym) + '은(는) 이미 있어요'); V.ym = m.ym; V.finEdit = m; finTouch(); return toast(ymLabel(m.ym) + ' 정산을 만들었어요 (지난달 학생·원비 복사, 식대는 비움)'); }
    if (a === 'finDel') { const m = finCur(); if (!m) return; const r = m.rows[+v]; if (r && (r.name || r.price) && !confirm((r.name || (+v + 1) + '번 줄') + ' 줄을 삭제할까요? (그 학생 식대 표시도 함께 지워져요)')) return; m.rows.splice(+v, 1); if (r && r.name && m.meals) delete m.meals[r.name]; finTouch(); return render(); }
    if (a === 'finDelMonth') { const m = finCur(); if (!m || !confirm(ymLabel(m.ym) + ' 정산을 통째로 삭제할까요? 되돌릴 수 없어요.')) return; clearTimeout(finT); V.finDirty = false; await deleteDoc(doc(db, 'fin', 'm_' + m.ym)); V.ym = null; V.finEdit = null; return toast('삭제했어요'); }
    if (a === 'meal') { const m = finCur(); if (!m) return; const i = v.lastIndexOf('|'); const k = v.slice(0, i), d = +v.slice(i + 1); m.meals = m.meals || {}; const l = m.meals[k] || (m.meals[k] = []); const j = l.indexOf(d); if (j >= 0) l.splice(j, 1); else { l.push(d); l.sort((x, y) => x - y); } finTouch(); return render(); }
    if (a === 'mealAtt') { const m = finCur(); if (!m) return; m.meals = m.meals || {}; let n = 0; const nd = daysIn(m.ym);
      (m.rows || []).forEach(r => { if (!r.name) return; const s = r.sid ? stu(r.sid) : D.students.find(x => x.name === r.name); if (!s) return; for (let d = 1; d <= nd; d++) { const at = (D.att[dateOf(m.ym, d)] || {})[s.id]; if (at && at.st !== '결석') { const l = m.meals[r.name] || (m.meals[r.name] = []); if (!l.includes(d)) { l.push(d); n++; } } } (m.meals[r.name] || []).sort((x, y) => x - y); });
      if (!n) return toast('채울 등원 기록이 없어요'); finTouch(); return toast('등원 기록으로 ' + n + '칸을 채웠어요'); }
    if (a === 'xlGo') { el.disabled = true; try { await xlCommit(); } finally { el.disabled = false; } return; }
    if (a === 'xlOut') { exportXlsx(); return; }
    if (a === 'stOk') { await updateDoc(doc(db, 'staff', id), { st: 'ok' }); return toast('부원장 승인 완료'); }
    if (a === 'stRej') { await updateDoc(doc(db, 'staff', id), { st: 'none', uid: deleteField() }); return toast('거절했어요'); }
    if (a === 'stDel') { const x = D.staff.find(y => y.id === id); if (!x || !confirm((x.name || '') + ' 부원장을 삭제할까요? 그 번호로는 더 이상 관리 기능을 쓸 수 없어요.')) return; await deleteDoc(doc(db, 'staff', id)); return toast('삭제했어요'); }
    if (a === 'stCopy') { const x = D.staff.find(y => y.id === id); try { await navigator.clipboard.writeText(staffInvite(x)); toast('문구를 복사했어요'); } catch (e) { toast('복사하지 못했어요'); } return; }
    if (a === 'schF') { V.schF = v; return render(); }
    if (a === 'exDel') { if (!confirm('이 일정을 삭제할까요?')) return; await deleteDoc(doc(db, 'exams', id)); return toast('일정을 삭제했어요'); }
    if (a === 'msgDel') { if (!confirm('이 메시지를 삭제할까요?\n학생·학부모님 화면에서도 처음부터 없었던 것처럼 사라져요.')) return; remindCancel(auth, [id]); const mm = Object.values(D.threads || {}).flat().find(x => x.id === id); await deleteDoc(doc(db, 'msgs', id)); if (mm && mm.files) deleteFiles(auth, mm.files.map(x => x.k)); return toast('메시지를 삭제했어요'); }
    if (a === 'noshow') { const s = stu(id); if (!s) return; const ps = D.members.filter(m => m.sid === id && m.rel !== 'student' && m.st === 'ok').map(m => REL[m.rel]); const tx = noshowTxt(s);
      if (!confirm(s.name + ' 학생 부모님께 미등원 안내를 보낼까요?\n\n받는 분: ' + (ps.length ? ps.join('·') : '앱에 가입한 부모님이 아직 없어요 (가입하면 대화에서 볼 수 있어요)') + '\n\n' + tx)) return;
      await sysP(id, tx); push([id + '|parent'], tx, { title: '미등원 안내', tag: 'ns' + id }); return toast(s.name + ' 부모님께 미등원 안내를 보냈어요'); }
    if (a === 'chatDel') { const pr = PREL.includes(V.chat.split('|')[1]); const l = fthread(V.chat).filter(m => m.id && !(pr && /\|parent$/.test(m.th))); if (!l.length || !confirm('이 대화 전체(' + l.length + '개)를 삭제할까요?\n학생·학부모님 화면에서도 모두 사라지고 되돌릴 수 없어요.')) return; for (let i = 0; i < l.length; i += 400) { const b = writeBatch(db); l.slice(i, i + 400).forEach(m => b.delete(doc(db, 'msgs', m.id))); await b.commit(); } { const ks = l.flatMap(m => (m.files || []).map(x => x.k)); if (ks.length) deleteFiles(auth, ks); } V.chat = null; V.mFiles = []; return toast('대화를 삭제했어요'); }
    if (a === 'apCopy') { try { await navigator.clipboard.writeText(joinText()); toast('입학 안내 문구와 신청 링크를 복사했어요 · 카톡이나 문자에 붙여넣으세요'); } catch (e) { toast('복사하지 못했어요. 미리보기의 문구를 직접 복사해 주세요'); } return; }
    if (a === 'apDel') { const x = D.apply.find(y => y.id === id); if (!x || !confirm(x.name + ' 학생 신청서를 삭제할까요?')) return; await deleteDoc(doc(db, 'apply', id)); return toast('신청서를 삭제했어요'); }
    if (a === 'apOk') { const x = D.apply.find(y => y.id === id); if (!x) return; if (D.students.some(s => s.name === x.name) && !confirm('이미 ' + x.name + ' 학생이 있어요. 그래도 새로 등록할까요?')) return;
      const r = await approveApply(x); V.page = 'students'; V.modal = 'invite'; V.inviteSids = [r.sid]; V.invQR = null; render(); return toast(x.name + ' 등록 완료' + (r.auto ? ' · 형제 부모님 계정에 자동 연결' : '') + ' · 설치 안내 문자를 보내 주세요'); }
    if (a === 'showLeft') { V.showLeft = !V.showLeft; return render(); }
    if (a === 'stuV') { V.stuV = v; return render(); }
    if (a === 'schM') { if (+v === 0) V.schM = null; else { const [y, m] = (V.schM || TODAY.slice(0, 7)).split('-').map(Number); const d = new Date(y, m - 1 + +v, 1); V.schM = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); } return render(); }
    if (a === 'exK') { V.exK = v; return render(); }
    if (a === 'modal') { V.modal = v; V.editId = id || null; V.bulk = null; return render(); }
    if (a === 'invite') { V.modal = 'invite'; V.inviteSids = [id]; V.invQR = null; return render(); }
    if (a === 'invQR') { V.invQR = V.invQR === id ? null : id; return render(); }
    if (a === 'invKakao') { const m = D.members.find(x => x.id === id); if (m) kakaoInvite(m); return; }
    if (a === 'invCopy') { const m = D.members.find(x => x.id === id); try { await navigator.clipboard.writeText(inviteText(m)); toast('문구를 복사했어요. 카톡·문자에 붙여넣으세요'); } catch (e) { toast('복사하지 못했어요'); } return; }
    if (a === 'close') { V.modal = null; V.editId = null; V.bulk = null; return render(); }
    if (a === 'calM') { let [y, m] = V.calM.split('-').map(Number); m += +v; if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; } V.calM = y + '-' + pad(m); return render(); }
    if (a === 'hideTh') { await setDoc(doc(db, 'config', 'hid'), { [v]: now() }, { merge: true }); if (V.chat === v) V.chat = null; render(); return toast('목록에서 닫았어요 · [+ 새 대화 시작]에서 다시 열 수 있어요'); }
    if (a === 'open') { const [sd, rr] = v.split('|'); V.chat = rr !== 'student' ? famSids(sd)[0] + '|' + rr : v; V.mFiles = []; markRead(V.chat); return render(); }
    if (a === 'bulkCheck') { V.bulk = parseBulk(document.getElementById('bulkIn').value); return render(); }
    if (a === 'mOk') { const m = D.members.find(x => x.id === id); if (!m || !m.uid) return; const all = D.members.filter(x => x.uid === m.uid && x.st === 'pending'); const b = writeBatch(db); all.forEach(x => linkUser(b, x)); await b.commit(); for (const x of all) if (x.rel !== 'student') await msg(thsOf(x.sid, x.rel).pop(), x.sid, 's', '[가입 승인] ' + mLabel(x) + '으로 연결되었어요. 환영합니다!'); push([...new Set(all.flatMap(x => thsOf(x.sid, x.rel)))], '[가입 승인] 더밀착수학 앱 이용이 승인됐어요. 앱을 열어 주세요.'); return toast(all.map(mLabel).join(', ') + ' 승인 완료'); }
    if (a === 'mRej') { const m = D.members.find(x => x.id === id); const all = D.members.filter(x => x.uid && x.uid === m.uid && x.st === 'pending'); const b = writeBatch(db); all.forEach(x => b.update(doc(db, 'members', x.id), { st: 'none', uid: deleteField() })); await b.commit(); return toast(mLabel(m) + ' 가입을 거절했어요'); }
    if (a === 'mBlock' || a === 'mReset') { if (V.confirmM !== a + id) { V.confirmM = a + id; render(); setTimeout(() => { if (V.confirmM === a + id) { V.confirmM = null; render(); } }, 4000); return; } V.confirmM = null; const m = D.members.find(x => x.id === id); const b = writeBatch(db); b.update(doc(db, 'members', m.id), a === 'mBlock' ? { st: 'block' } : { st: 'none', uid: deleteField() }); if (m.uid) b.set(doc(db, 'users', m.uid), { sids: arrayRemove(m.sid), ths: arrayRemove(...thsOf(m.sid, m.rel)) }, { merge: true }); await b.commit(); return toast(a === 'mBlock' ? mLabel(m) + ' 접속을 차단했어요' : '재가입 가능 상태예요. Firebase 콘솔 Authentication에서 ' + fmtP(m.phone) + ' 계정을 삭제해 주세요.'); }
    if (a === 'mUnblock') { const m = D.members.find(x => x.id === id); if (!m.uid) return; const b = writeBatch(db); linkUser(b, m); await b.commit(); return toast('차단을 해제했어요'); }
    if (a === 'leave') {
      const s = stu(id); if (V.confirmLeave !== id) { V.confirmLeave = id; el.textContent = '한 번 더 누르면 퇴원 처리'; setTimeout(() => { V.confirmLeave = null; }, 4000); return; }
      const b = writeBatch(db); b.update(doc(db, 'students', id), { left: true, leftAt: TODAY });
      D.members.filter(m => m.sid === id && m.st !== 'none' && m.st !== 'block').forEach(m => { b.update(doc(db, 'members', m.id), { st: 'block' }); if (m.uid) b.set(doc(db, 'users', m.uid), { sids: arrayRemove(id), ths: arrayRemove(...thsOf(id, m.rel)) }, { merge: true }); });
      await b.commit(); V.modal = null; V.editId = null; V.confirmLeave = null; return toast(s.name + ' 퇴원 처리했어요. 가족 계정의 이 학생 연결도 끊었어요.');
    }
    if (a === 'rejoin') { await updateDoc(doc(db, 'students', id), { left: false, leftAt: deleteField() }); return toast('복귀 처리했어요. 가족 연결은 학생 관리에서 차단 해제해 주세요.'); }
    if (a === 'callOk' || a === 'callNo' || a === 'callDone') {
      const c = D.calls.find(x => x.id === id); if (!c) return; const th = c.sid + '|' + (PREL.includes(c.rel) ? c.rel : 'parent');
      if (a === 'callDone') { await updateDoc(doc(db, 'calls', id), { st: 'done' }); cancelRemind(auth, id); return toast('통화 완료로 정리했어요'); }
      if (a === 'callNo') { if (!confirm(c.who + ' 상담을 ' + (c.st === 'ok' ? '취소' : '다른 시간으로 미룰') + '까요? 학부모님께 알림이 가요.')) return; await updateDoc(doc(db, 'calls', id), { st: 'cancel' }); cancelRemind(auth, id); const tx = '[상담 안내] ' + fmtD(c.date) + ' 상담은 ' + (c.st === 'ok' ? '사정이 생겨 취소됐어요' : '요청하신 시간에는 통화가 어려워요') + '. 편한 시간을 메시지로 알려 주시거나 다시 요청해 주세요.'; push([th], tx, { tag: 'call' }); await msg(th, c.sid, 's', tx).catch(() => { }); return toast('학부모님께 알렸어요'); }
      const at = (document.getElementById('ch_' + id) || {}).value || hh(c.from); await updateDoc(doc(db, 'calls', id), { st: 'ok', at }); const tx = '[상담 확정] ' + fmtD(c.date) + ' ' + at + '에 원장님이 전화드릴게요.'; push([th], tx, { tag: 'call' }); await msg(th, c.sid, 's', tx).catch(() => { });
      const ok = await scheduleRemind(db, auth, { ...c, at }, c.who); return toast(c.who + ' ' + at + ' 상담 확정' + (ok ? ' · 10분 전에 알려 드릴게요' : ' · 알림 예약은 못 했어요'));
    }
    if (a === 'billCopy') { const l = D.leads.find(x => x.id === id); const b = l && billOf(l); if (!b || !b.amt) return; const t = String(b.amt); try { await navigator.clipboard.writeText(t); toast(won(b.amt) + '원 복사했어요 · 결제선생 청구 금액에 붙여넣으세요'); } catch (e) { prompt('청구 금액', t); } return; }
    if (a === 'billSent') { await updateDoc(doc(db, 'leads', id), { billSent: TODAY, up: TODAY }); return toast('청구서 보냄 · 결제가 들어오면 [✓ 납부 완료]를 누르세요. 학생 등록이 자동으로 돼요'); }
    if (a === 'leadT') { V.leadT = v; return render(); }
    if (a === 'leadLost' || a === 'leadReopen') { const l = D.leads.find(x => x.id === id); if (!l) return; await updateDoc(doc(db, 'leads', id), { st: a === 'leadLost' ? 'lost' : 'done', up: TODAY }); if (a === 'leadLost' && l.tok && D.forms[l.tok] && D.forms[l.tok].st === 'open') await updateDoc(doc(db, 'forms', l.tok), { st: 'closed', up: Date.now() }).catch(() => { }); return toast(l.name + (a === 'leadLost' ? ' · 등록 안 함으로 정리했어요' : ' · 다시 진행 중으로 옮겼어요')); }
    if (a === 'leadDel') { if (!isOwnerMe()) return toast('삭제는 원장님만 할 수 있어요'); { const l0 = D.leads.find(x => x.id === id); const why = l0 && leadDelWhen(l0); if (why) return toast(why); } if (V.confirmLeadDel !== id) { V.confirmLeadDel = id; render(); setTimeout(() => { if (V.confirmLeadDel === id) { V.confirmLeadDel = null; render(); } }, 4000); return; } V.confirmLeadDel = null; { const l = D.leads.find(x => x.id === id); if (l && l.tok && l.st !== 'enrolled') await deleteDoc(doc(db, 'forms', l.tok)).catch(() => { }); if (l && l.share) await deleteDoc(doc(db, 'shares', l.share)).catch(() => { }); } await deleteDoc(doc(db, 'leads', id)); V.modal = null; V.editId = null; render(); return toast('진단 기록을 삭제했어요'); }
    if (a === 'mealT') { const k = el.dataset.k; if (V.mealNo.has(k)) V.mealNo.delete(k); else V.mealNo.add(k); return render(); }
    if (a === 'mealSave') { const day = curDay(); V.mealBusy = true; render(); try { const n = await saveMeal(db, day, mealPeople(D.students, D.att[day] || {}), V.mealNo); toast(fmtD(day) + ' 저녁 식대 ' + n + '명 저장했어요 · 고칠 땐 정산 › 식대 출석표에서'); } catch (e) { fail(e); } V.mealBusy = false; return render(); }
    // 강제 등원·하원 (자습하러 온 학생 등): 등·하원 알림만. 수업 기록이 있으면 하원은 평소처럼(수업 내용·평가 결과 함께)
    if (a === 'fIn') { const d = off(0); if ((D.att[d] || {})[id]) return toast('이미 출결 기록이 있어요'); const t = hm(); const nm = (stu(id) || {}).name || '';
      await setDoc(doc(db, 'att', d + '_' + id), { sid: id, date: d, st: '출석', at: t, by: 'admin', logged: D.logs.some(l => l.sid === id && l.date === d), forced: true });
      const q = D.req.find(x => x.sid === id && x.st === 'pending' && x.date === d); if (q) await updateDoc(doc(db, 'reqs', q.id), { st: 'ok' });
      const on = !(D.cfg && D.cfg.autoNotify === false); if (on) { const tx = '[등원 알림] ' + nm + ' 학생이 ' + t + '에 등원했습니다.'; push([id + '|parent'], tx); await sysP(id, tx).catch(() => { }); }
      return toast(nm + ' 강제 등원 ' + t + (on ? ' · 등원 알림 발송' : '')); }
    if (a === 'fOut') { const d = off(0); const r = (D.att[d] || {})[id]; if (!r || r.st === '결석' || r.out) return; const nm = (stu(id) || {}).name || '';
      if (D.logs.some(l => l.sid === id && l.date === d)) { el.dataset.v = d; a = 'outNow'; }
      else { const t = hm(); await updateDoc(doc(db, 'att', d + '_' + id), { out: t, self: true });
        const on = !(D.cfg && D.cfg.autoNotify === false); if (on) { const tx = '[하원 알림] ' + nm + ' 학생이 ' + lateLabel(t) + '에 하원했습니다.'; push([id + '|parent'], tx); await sysP(id, tx).catch(() => { }); }
        return toast(nm + ' 강제 하원 ' + t + (on ? ' · 하원 알림만 발송' : '') + ' · 수업 기록 목록에서 빠져요'); } }
    if (a === 'outNow') { const d = el.dataset.v; let t = d === off(0) ? hm() : prompt('하원 시각 (예: 22:00)', '22:00'); if (!t) return; t = t.trim(); if (!/^\d{1,2}:\d\d$/.test(t)) return toast('시각을 22:00 처럼 적어 주세요'); t = t.padStart(5, '0'); await updateDoc(doc(db, 'att', d + '_' + id), { out: t }); const nm = (stu(id) || {}).name || ''; const on = !(D.cfg && D.cfg.autoNotify === false);
      // 학생 앱·출결 태블릿에서 하원한 것과 똑같이: 하원 알림(+오늘 수업 내용) → 평가 결과 순서 · 지난 날짜를 나중에 채울 땐 '하원했습니다' 알림은 안 보내요
      let ho = false; if (on && d === off(0)) { const sm = lessonSummary(D.logs.filter(l => l.sid === id && l.date === d && l.sh)); const hx = '[하원 알림] ' + nm + ' 학생이 ' + lateLabel(t) + '에 하원했습니다.' + (sm ? '\n' + sm : ''); push([id + '|parent'], hx); await sysP(id, hx).catch(() => { }); ho = true; }
      const tn = on ? testsNotice(D.tests.filter(x => x.sid === id && x.date === d), nm, D.tests) : ''; if (tn) { push([id + '|parent'], tn); await sysP(id, tn).catch(() => { }); } return toast(nm + ' 하원 처리했어요 (' + t + ')' + (ho ? ' · 하원 알림' : '') + (tn ? (ho ? '·' : ' · ') + '평가 결과 알림' : '')); }
    if (a === 'leadClean') { if (!isOwnerMe()) return toast('원장님만 할 수 있어요'); const old = D.leads.filter(leadExpired); if (!old.length || !confirm('등록하지 않고 1년이 지난 진단 기록 ' + old.length + '건을 영구 삭제할까요?')) return; const b = writeBatch(db); old.forEach(l => { b.delete(doc(db, 'leads', l.id)); if (l.tok) b.delete(doc(db, 'forms', l.tok)); if (l.share) b.delete(doc(db, 'shares', l.share)); }); await b.commit(); return toast(old.length + '건을 정리했어요'); }
    if (a === 'formNew') { const l = D.leads.find(x => x.id === id); if (!l) return; const tok = newTok();
      const b = writeBatch(db); b.set(doc(db, 'forms', tok), { st: 'open', lead: id, name: l.name || '', school: l.school || '', grade: l.grade || '', pMother: l.pMother || '', pFather: l.pFather || '', pStudent: l.pStudent || '', src: l.src || '', ts: Date.now(), up: Date.now() }); b.update(doc(db, 'leads', id), { tok, up: TODAY }); await b.commit();
      return toast('상담 서류 링크를 만들었어요 · [📋 태블릿]을 누르면 태블릿 화면이 열려요'); }
    if (a === 'formSms') { let l = D.leads.find(x => x.id === id); if (!l) return; const w = el.dataset.w;
      if (!l.tok) { const tok = newTok(); const b = writeBatch(db); b.set(doc(db, 'forms', tok), { st: 'open', lead: id, name: l.name || '', school: l.school || '', grade: l.grade || '', pMother: l.pMother || '', pFather: l.pFather || '', pStudent: l.pStudent || '', src: l.src || '', ts: Date.now(), up: Date.now() }); b.update(doc(db, 'leads', id), { tok, up: TODAY }); await b.commit(); l = { ...l, tok }; }
      else if (D.forms[l.tok] && D.forms[l.tok].st !== 'open') await updateDoc(doc(db, 'forms', l.tok), { st: 'open', up: Date.now() });
      const ph = w === 'student' ? l.pStudent : (l.pMother || l.pFather); const txt = formSmsText(l, w);
      const touch = isIOSdev() || /Android|Mobi/i.test(navigator.userAgent);
      if (touch) { location.href = 'sms:' + ph + (isIOSdev() ? '&' : '?') + 'body=' + encodeURIComponent(txt); return; }
      V.smsQR = { ph, txt, who: (w === 'student' ? l.name + ' 학생' : l.name + ' 학부모님') + '', what: w === 'apply' ? '입학신청서 ' : w === 'parent' ? '설문 ' : '' }; V.modal = 'smsqr'; return render(); }
    if (a === 'smsCopy') { try { await navigator.clipboard.writeText(V.smsQR.txt); toast('복사했어요'); } catch (e) { prompt('복사해서 보내세요', V.smsQR.txt); } return; }
    if (a === 'guidePrint') { // 학부모 상담 안내서(A4 2쪽) 바로 인쇄 — 파일: guide.pdf
      const old = document.getElementById('guideFrame'); if (old) old.remove();
      const f = document.createElement('iframe'); f.id = 'guideFrame'; f.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0'; f.src = './guide.pdf?v=1';
      f.onload = () => setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { window.open('./guide.pdf?v=1', '_blank'); } }, 400);
      document.body.appendChild(f); return toast('안내문 인쇄 창을 여는 중…'); }
    if (a === 'bookCopy') { try { await navigator.clipboard.writeText(bookText()); toast('복사했어요 · 카톡·문자에 붙여넣으세요'); } catch (e) { prompt('복사해서 보내세요', bookText()); } return; }
    if (a === 'bookQR') { V.bookQR = !V.bookQR; return render(); }
    if (a === 'formQR') { V.formQR = V.formQR === id ? null : id; return render(); }
    if (a === 'formCopy') { const l = D.leads.find(x => x.id === id); if (!l || !l.tok) return; const t = '[더밀착수학교습소] ' + l.name + ' 학생 상담 서류\n아래 링크에서 학부모 사전 진단 설문을 작성해 주세요 (약 10분)\n▶ ' + formUrl(l.tok, 'parent'); try { await navigator.clipboard.writeText(t); toast('복사했어요 · 카톡·문자에 붙여넣으세요'); } catch (e) { prompt('복사해서 보내세요', t); } return; }
    if (a === 'formClose' || a === 'formOpen') { const l = D.leads.find(x => x.id === id); if (!l || !l.tok) return; await updateDoc(doc(db, 'forms', l.tok), { st: a === 'formClose' ? 'closed' : 'open', up: Date.now() }); return toast(a === 'formClose' ? '링크를 닫았어요 · 이제 이 링크로는 열리지 않아요' : '링크를 다시 열었어요'); }
    if (a === 'leadEnroll' || a === 'leadPaid') { if (!isOwnerMe()) return toast('원장님만 할 수 있어요');
      const l = D.leads.find(x => x.id === id); if (!l) return; const paid = a === 'leadPaid';
      if (!l.pMother && !l.pFather && !l.pStudent && !(formOf(l) && formOf(l).apply && formOf(l).apply.gPhone) && !confirm('연락처가 없어요. 번호 없이 학생만 등록할까요?')) return;
      if (D.students.some(s => s.name === l.name && !s.left) && !confirm('이미 ' + l.name + ' 학생이 있어요. 그래도 새로 등록할까요?')) return;
      if (!confirm(paid ? l.name + ' 학생 첫 달 교습비 납부를 확인했나요?\n\n확인을 누르면 입학신청서 내용으로 학생 등록 · 앱 연결 번호 · 학생명부 · 이번 달 정산(원비 납부 ✓)이 한 번에 처리돼요.' : l.name + ' 학생을 ' + (formOf(l) && formOf(l).apply ? '결제 확인 없이 ' : '') + '등록할까요? 학생·앱 연결 번호·학생명부(진단 결과 메모 포함)·이번 달 정산 줄이 만들어져요.')) return;
      const r = await enrollLead(l, paid);
      V.page = 'students'; V.modal = 'invite'; V.inviteSids = [r.sid]; V.invQR = null; render(); return toast(l.name + (paid ? ' 납부 확인 · 등록 완료' : ' 등록 완료') + (r.auto ? ' · 형제 부모님 계정에 자동 연결' : '') + ' · 설치 안내 문자를 보내 주세요');
    }
    if (a === 'goPurge') { V.page = 'students'; V.stuV = 'list'; V.openLeft = true; return render(); }
    if (a === 'urTg') { V.urOpen = V.urOpen === false; return render(); }
    if (a === 'appUpd') { if (V.updBusy) return; return appUpdate(); }
    if (a === 'kOk') { if (((D.cfg && D.cfg.kiosks) || []).length) return toast('출결 태블릿은 1대만 연결돼요. 지금 태블릿을 먼저 해제해 주세요'); await setDoc(doc(db, 'config', 'main'), { kiosks: [id] }, { merge: true }); for (const k of (D.kiosk || [])) if (k.id !== id) deleteDoc(doc(db, 'kiosk', k.id)).catch(() => { }); return toast('출결 태블릿을 연결했어요'); }
    if (a === 'kDel') { await deleteDoc(doc(db, 'kiosk', id)); return toast('연결 요청을 지웠어요'); }
    if (a === 'kOff') { if (V.kOff !== id) { V.kOff = id; render(); return setTimeout(() => { if (V.kOff === id) { V.kOff = null; render(); } }, 4000); } V.kOff = null; await setDoc(doc(db, 'config', 'main'), { kiosks: arrayRemove(id) }, { merge: true }); await deleteDoc(doc(db, 'kiosk', id)).catch(() => { }); return toast('태블릿 연결을 해제했어요'); }
    if (a === 'bkDl') { try { await backupDownload(); return toast('백업 파일을 내려받았어요'); } catch (e) { return toast('받지 못했어요: ' + (e.code || e.message)); } }
    if (a === 'backup') { if (V.bkBusy) return; V.bkBusy = '저장 중…'; render(); try { const n = await backupAll(); V.bkBusy = ''; render(); return toast('Firebase에 백업했어요 (' + n + '건)'); } catch (e) { V.bkBusy = ''; render(); return toast('백업하지 못했어요: ' + (e.code || e.message)); } }
    if (a === 'purge') {
      const s = stu(id); if (!s || !s.left) return; if (V.confirmPurge !== id) { V.confirmPurge = id; V.openLeft = true; render(); setTimeout(() => { if (V.confirmPurge === id) { V.confirmPurge = null; render(); } }, 5000); return; }
      V.confirmPurge = null; toast(s.name + ' 정보를 지우는 중…');
      try { const n = await purgeStudent(id); return toast(s.name + ' 학생 정보를 영구 삭제했어요 (' + n + '건)'); } catch (e) { return toast('삭제하지 못했어요: ' + (e.code || e.message)); }
    }
    if (a === 'exAdd' || a === 'exDel') { const day = V.dashD || dashDefault(); const sid = a === 'exAdd' ? (document.getElementById('exSel') || {}).value : id; if (!sid) return toast('보충 올 학생을 골라 주세요'); await setDoc(doc(db, 'extra', day), { date: day, sids: a === 'exAdd' ? arrayUnion(sid) : arrayRemove(sid) }, { merge: true }); return toast((stu(sid) || {}).name + (a === 'exAdd' ? ' 보충 추가 (' + fmtD(day) + ')' : ' 보충 취소')); }
    if (a === 'dashM') { const d = new Date((V.dashD || dashDefault()) + 'T00:00'); d.setDate(d.getDate() + +v); V.dashD = ds(d) === dashDefault() ? null : ds(d); V.calM = curDay().slice(0, 7); return render(); }
    if (a === 'dashT') { V.dashD = null; V.calM = curDay().slice(0, 7); return render(); }
    if (a === 'logAll') { V.logAll = !V.logAll; return render(); }
    if (a === 'logDone') { V.logDone = !V.logDone; return render(); }
    if (a === 'testSave') { const v = x => ((document.getElementById(x) || {}).value || ''); const miss = tfMissing(tfDom); if (miss.length) { tfLive(); return toast('아직 안 한 것: ' + miss.join(' · ')); } let t; try { const f = tfState(); t = testData({ sid: f.sid, date: v('tD'), kind: f.kind, subj: f.subj, course: f.course, units: f.units, title: v('tT'), total: v('tN'), wrong: v('tW'), memo: v('tM'), by: TNAME() }); } catch (e) { return toast(e.message); }
      const { nm, later } = await saveTest(t);
      ['tT', 'tN', 'tW', 'tM'].forEach(x => { const el = document.getElementById(x); if (el) el.value = ''; }); V.tf.v = { tD: t.date }; V.tf.units = []; V.tf.sid = ''; V.tf.subj = ''; V.tf.course = ''; V.tf.kind = ''; render(); return toast(nm + ' ' + t.kind + ' 저장 · ' + (later ? '하원할 때 학부모님께 함께 알려요' : '학부모님께 알렸어요')); }
    if (a === 'tfS') { tfKeep(); tfPickStu(id, curDay()); return render(); }
    if (a === 'tfJ') { tfKeep(); const f = tfState(); f.subj = v; f.course = ''; f.units = []; tfState(); return render(); }
    if (a === 'tfK') { tfKeep(); tfState().kind = v; return render(); }
    if (a === 'testSort') { V.testSort = v; return render(); }
    if (a === 'testGrp') { V.testOpen = V.testOpen || {}; V.testOpen[v] = !V.testOpen[v]; return render(); }
    if (a === 'testGrpAll') { V.testOpen = V.testOpen || {}; document.querySelectorAll('[data-a=testGrp]').forEach(b => { V.testOpen[b.dataset.v] = !!v; }); return render(); }
    if (a === 'tfU') { tfKeep(); const f = tfState(); f.units = f.units.includes(v) ? f.units.filter(x => x !== v) : f.units.concat(v).slice(0, 10); return render(); }
    if (a === 'testDel') { if (V.testArm !== id) { V.testArm = id; setTimeout(() => { if (V.testArm === id) { V.testArm = null; render(); } }, 4000); return render(); } V.testArm = null; const kids = retriesOf(D.tests, id); await deleteDoc(doc(db, 'tests', id)); for (const k of kids) await deleteDoc(doc(db, 'tests', k.id)); return toast('삭제했어요' + (kids.length ? ' (다시 풀기 ' + kids.length + '개 포함)' : '')); }
    if (a === 'bookCopy') { try { await navigator.clipboard.writeText(BOOK_URL); toast('진단 예약 신청 링크를 복사했어요'); } catch (e) { prompt('아래 링크를 복사해 주세요', BOOK_URL); } return; }
    if (a === 'hwShowDone') { V.hwShowDone = !V.hwShowDone; return render(); }
    if (a === 'testPast') { V.testPast = !V.testPast; return render(); }
    if (a === 'testRe') { V.reOpen = id || null; V.testEd = null; return render(); }
    if (a === 'testEd') { V.testEd = id || null; V.reOpen = null; return render(); }
    if (a === 'testEdSave') { const t = D.tests.find(x => x.id === id); if (!t) return; const v = x => ((document.getElementById(x) || {}).value || '').trim();
      const n = parseInt(v('eN'), 10), w = parseInt(v('eW'), 10); if (!(n >= 1 && n <= 500)) return toast('전체 문제 수를 골라 주세요'); if (!(w >= 0 && w <= n)) return toast('틀린 개수는 0~' + n + ' 사이로 골라 주세요');
      await updateDoc(doc(db, 'tests', id), { total: n, wrong: w, memo: v('eM').slice(0, 200) }); V.testEd = null; render();
      const r0 = (D.att[t.date] || {})[t.sid]; const sent = !(t.date === off(0) && r0 && r0.st !== '결석' && !r0.out);
      return toast('고쳤어요: ' + n + '문제 중 ' + w + '개 틀림' + (sent ? ' · 이미 보낸 학부모 알림은 그대로예요 (앱 학습기록엔 고친 값으로 보여요)' : '')); }
    if (a === 'testReSave') { const p = D.tests.find(x => x.id === id); if (!p) return; const v = x => ((document.getElementById(x) || {}).value || ''); let t; try { t = reData(p, D.tests, { date: off(0), total: v('rN'), wrong: v('rW'), memo: v('rM'), by: TNAME() }); } catch (e) { return toast(e.message); }
      V.reOpen = null; const { nm, later } = await saveTest(t); return toast(nm + ' 오답 다시 풀기 저장 · ' + (later ? '하원할 때 학부모님께 함께 알려요' : '학부모님께 알렸어요')); }
    if (a === 'nvAdd') { const sid = (document.getElementById('nvS') || {}).value, A = (document.getElementById('nvA') || {}).value, B = (document.getElementById('nvB') || {}).value || A, R = ((document.getElementById('nvR') || {}).value || '').trim();
      if (!sid) return toast('학생을 골라 주세요'); if (!A) return toast('시작 날짜를 골라 주세요'); if (B < A) return toast('끝 날짜가 시작보다 빨라요'); if (!R) return toast('사유를 적어 주세요');
      const r = await addNv({ writeBatch, doc }, db, { sid, from: A, to: B, reason: R, who: TNAME(), uid: auth.currentUser.uid, abs: D.abs });
      const nr = document.getElementById('nvR'); if (nr) nr.value = '';
      return toast((stu(sid) || {}).name + ' 미등원 일정 ' + r.n + '일 등록' + (r.skip ? ' (이미 결석 통보된 ' + r.skip + '일은 그대로)' : '') + (A > B || r.n + r.skip >= NV_MAX ? ' · 한 번에 최대 ' + NV_MAX + '일' : '')); }
    if (a === 'nvEdit') { V.nvEdit = id || null; return render(); }
    if (a === 'nvSave') { const g = nvGroups(D.abs, TODAY).find(x => x.key === id); if (!g) { V.nvEdit = null; return render(); }
      const A = (document.getElementById('nvEA') || {}).value, B = (document.getElementById('nvEB') || {}).value || A, R = ((document.getElementById('nvER') || {}).value || '').trim();
      if (!A) return toast('시작 날짜를 골라 주세요'); if (B < A || B < TODAY) return toast('끝 날짜를 확인해 주세요'); if (!R) return toast('사유를 적어 주세요');
      const r = await editNv({ writeBatch, doc }, db, g, { from: A, to: B, reason: R, who: TNAME(), uid: auth.currentUser.uid, abs: D.abs }, TODAY);
      V.nvEdit = null; render(); return toast((stu(g.sid) || {}).name + ' 미등원 일정 수정' + (r.add ? ' · ' + r.add + '일 추가' : '') + (r.del ? ' · ' + r.del + '일 뺌' : '')); }
    if (a === 'nvDel') { if (V.nvArm !== id) { V.nvArm = id; setTimeout(() => { if (V.nvArm === id) { V.nvArm = null; render(); } }, 4000); return render(); } V.nvArm = null; const g = nvGroups(D.abs, TODAY).find(x => x.key === id); if (!g) return; const n = await delNv({ writeBatch, doc }, db, g, TODAY); return toast((stu(g.sid) || {}).name + ' 미등원 일정 ' + n + '일 삭제'); }
    if (a === 'absOk') { const x = D.abs.find(y => y.id === id); if (!x) return; const s = stu(x.sid) || { name: '' }; await updateDoc(doc(db, 'abs', id), { ok: true, okBy: TNAME() }); const tx = '[결석 확인] ' + s.name + ' 학생 ' + fmtD(x.date) + ' 결석 통보를 확인했어요.'; push([x.sid + '|parent'], tx, { tag: 'abs' }); await sysP(x.sid, tx).catch(() => { }); return toast(s.name + ' 결석 확인 · 학부모님께 알렸어요'); }
    if (a === 'ok' || a === 'rej') {
      const q = D.req.find(x => x.id === id); if (!q) return; const s = stu(q.sid);
      if (a === 'rej') { await updateDoc(doc(db, 'reqs', q.id), { st: 'rej' }); await msg(q.sid + '|student', q.sid, 's', '[등원 요청 반려] 원장님께 직접 말씀드려 주세요.'); push([q.sid + '|student'], '[등원 요청 반려] 원장님께 직접 말씀드려 주세요.'); return toast(s.name + ' 등원 요청을 거절했어요'); }
      const st = '출석'; const b = writeBatch(db);
      b.update(doc(db, 'reqs', q.id), { st: 'ok' });
      b.set(doc(db, 'att', TODAY + '_' + q.sid), { sid: q.sid, date: TODAY, st, at: q.at, by: 'app', logged: D.logs.some(l => l.sid === q.sid && l.date === TODAY) });
      await b.commit();
      await notifyParent(q.sid, '[등원 알림] ' + s.name + ' 학생이 ' + q.at + '에 등원했습니다.');
      return toast(s.name + ' ' + st + ' 승인');
    }
    if (a === 'cellAbs') {
      const r = (D.att[v] || {})[id]; const s = stu(id);
      if (r && r.st === '결석') { await deleteDoc(doc(db, 'att', v + '_' + id)); return toast(s.name + ' ' + fmtD(v) + ' 결석 취소'); }
      await setDoc(doc(db, 'att', v + '_' + id), { sid: id, date: v, st: '결석', at: '', by: 'teacher' });
      if (v === TODAY) await notifyParent(id, '[출결 알림] ' + s.name + ' 학생이 오늘 결석으로 처리되었습니다.');
      return toast(s.name + ' ' + fmtD(v) + ' 결석 처리');
    }
    if (a === 'logAdd' || a === 'logDelRow') document.querySelectorAll('input.lw').forEach(x => { if (realSid(x.dataset.sid) === id) x.remove(); });
    if (a === 'logAdd') { V.logN = V.logN || {}; V.logN[id] = logCount(id) + 1; const ck = document.getElementById('lk_' + id); if (ck) ck.checked = true; return render(); }
    if (a === 'logDelRow') { V.logN = V.logN || {}; V.logN[id] = Math.max(1, logCount(id) - 1); return render(); }
    if (a === 'saveLog') { const b = writeBatch(db); pendingPush = []; const n = await saveLogFor(id, b); await b.commit(); flushPush(); return toast(n + ' 수업 기록 저장'); }
    if (a === 'actSave') {
      const ids = [...document.querySelectorAll('input[name=actS]:checked')].map(x => x.value); const unit = (document.getElementById('actU') || {}).value === '__x' ? (document.getElementById('actX').value || '').trim() : (document.getElementById('actU') || {}).value;
      if (!unit) return toast('활동 이름을 적어 주세요'); if (!ids.length) return toast('학생을 골라 주세요');
      const cm = (document.getElementById('actM').value || '').trim(), sh = document.getElementById('actSh').checked;
      const b = writeBatch(db); const names = []; pendingPush = []; for (const sid of ids) names.push(await saveLogFor(sid, b, { unit, cm, sh })); await b.commit(); flushPush(); V.modal = null;
      return toast(names.length + '명 특별활동(' + unit + ') 기록 저장: ' + names.join(', '));
    }
    if (a === 'saveChecked') {
      const ids = active().filter(s => (document.getElementById('lk_' + s.id) || {}).checked).map(s => s.id);
      if (!ids.length) return toast('저장할 학생을 체크해 주세요');
      const b = writeBatch(db); const names = []; pendingPush = []; for (const sid of ids) names.push(await saveLogFor(sid, b)); await b.commit(); flushPush();
      return toast(names.length + '명 수업 기록 저장: ' + names.join(', '));
    }
    if (a === 'togSh') { const x = D.logs.find(l => l.id === id); await updateDoc(doc(db, 'logs', id), { sh: !x.sh }); return; }
    if (a === 'delLog') { await deleteDoc(doc(db, 'logs', id)); return toast('기록을 삭제했어요'); }
    if (a === 'hwChk') { V.hwChk = id; V.hwG = 'good'; V.hwRedo = null; return render(); }
    if (a === 'hwChkX') { V.hwChk = null; return render(); }
    if (a === 'hwG') { V.hwG = v; const w = (document.getElementById('hwW') || {}).value, c = (document.getElementById('hwC') || {}).value; render(); if (w != null && document.getElementById('hwW')) document.getElementById('hwW').value = w; if (c != null && document.getElementById('hwC')) document.getElementById('hwC').value = c; return; }
    if (a === 'hwCheck') {
      const h = D.hw.find(x => x.id === id); if (!h) return; const n = (h.photos || []).length;
      const wv = ((document.getElementById('hwW') || {}).value || '').trim(); const res = { g: V.hwG || 'good', w: wv === '' ? null : Math.max(0, Math.min(99, +wv | 0)), c: ((document.getElementById('hwC') || {}).value || '').trim().slice(0, 200) };
      // 학생이 앱으로 안 내고 직접 가져온 숙제(할 일 상태)도 바로 확인 완료 — 직접 제출로 표시
      const dir = h.st === 'todo'; await updateDoc(doc(db, 'hw', id), Object.assign({ st: 'checked', photos: [], chkAt: now(), res }, dir ? { direct: true, subAt: h.subAt || now() } : {})); if (n) clearHwPhotos(auth, id);
      const t = '[숙제 확인] ' + h.title + ' · ' + resText(res); msg(h.sid + '|student', h.sid, 's', t).catch(() => { }); push([h.sid + '|student'], t, { title: TNAME() + ' 숙제', tag: 'hw' + id });
      V.hwChk = null; return toast('숙제 확인 완료' + (dir ? ' · 직접 제출' : '') + (n ? ' · 사진 ' + n + '장 삭제' : ''));
    }
    if (a === 'hwStM') { const [y, m] = (V.hwStM || TODAY.slice(0, 7)).split('-').map(Number); const d = new Date(y, m - 1 + (+v), 1); V.hwStM = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); return render(); }
    if (a === 'hwRedo') { V.hwChk = null; V.hwRedo = id; render(); const i = document.getElementById('hwRc'); if (i) i.focus(); return; }
    if (a === 'hwRedoX') { V.hwRedo = null; return render(); }
    if (a === 'hwRedoGo') {
      const h = D.hw.find(x => x.id === id); if (!h) return; const c = ((document.getElementById('hwRc') || {}).value || '').trim();
      await updateDoc(doc(db, 'hw', id), { st: 'todo', photos: [], note: '', redo: { c, at: now() }, redoN: (h.redoN || 0) + 1 }); clearHwPhotos(auth, id);
      const t = '[숙제 다시 제출] ' + h.title + (c ? ' · ' + c : ''); await msg(h.sid + '|student', h.sid, 't', t); push([h.sid + '|student'], t, { title: TNAME() + ' 숙제', tag: 'hw' + id });
      V.hwRedo = null; return toast('다시 제출을 요청했어요');
    }
    if (a === 'hwDel') { const h = D.hw.find(x => x.id === id); await deleteDoc(doc(db, 'hw', id)); if (h && (h.photos || []).length) clearHwPhotos(auth, id); return toast('숙제를 삭제했어요'); }
    if (a === 'bcat') { V.bcat = v; return render(); }
    if (a === 'mf') { V.mf = v; return render(); }
    if (a === 'editN') { const n = D.notices.find(x => x.id === id); if (!n) return; if (catOf(n) === 'notice' && !isOwnerMe()) return toast('공지는 원장님만 고칠 수 있어요');
      V.bEdit = id; V.bKeep = [...(n.files || [])]; V.bl = [...(n.links || [])]; V.bf = []; render();
      const set = (k, v) => { const e = document.getElementById(k); if (e) { if (e.type === 'checkbox') e.checked = !!v; else e.value = v; } };
      const to = n.to || { t: 'all' }; set('bCat', catOf(n)); set('bTo', ['student', 'parent'].includes(to.t) ? to.t : 'all'); set('bT', n.title || ''); set('bB', n.body || ''); set('bD', n.at || ''); set('bPin', n.pin); set('bNoti', false);
      document.getElementById('bF').scrollIntoView({ behavior: 'smooth', block: 'start' }); return toast('위 글쓰기 칸에서 고친 뒤 [수정 저장]을 눌러 주세요'); }
    if (a === 'bEditX') { V.bEdit = null; V.bKeep = []; V.bl = []; V.bf = []; render(); ['bT', 'bB', 'bD'].forEach(x => { const e = document.getElementById(x); if (e) e.value = ''; }); const nt = document.getElementById('bNoti'); if (nt) nt.checked = true; return; }
    if (a === 'bkDel') { (V.bKeep || []).splice(+id, 1); return render(); }
    if (a === 'bfDel') { (V.bf || []).splice(+id, 1); return render(); }
    if (a === 'blDel') { (V.bl || []).splice(+id, 1); return render(); }
    if (a === 'blAdd') { const u = (document.getElementById('bLu').value || '').trim(), nm = (document.getElementById('bLn').value || '').trim(); if (!okLink(u)) return toast('https:// 로 시작하는 링크를 붙여 주세요'); (V.bl = V.bl || []).push({ name: nm || '구글 드라이브 자료', url: u }); document.getElementById('bLu').value = ''; document.getElementById('bLn').value = ''; return render(); }
    if (a === 'delN') { const n = D.notices.find(x => x.id === id); if (!n) return; if (catOf(n) === 'notice' && !isOwnerMe()) return toast('공지는 원장님만 삭제할 수 있어요');
      if (!confirm('"' + n.title + '" 글을 삭제할까요?' + ((n.files || []).length ? '\n첨부 ' + n.files.length + '개도 함께 지워져요.' : ''))) return;
      await deleteFiles(auth, (n.files || []).map(x => x.k)); await deleteDoc(doc(db, 'notices', id)); V.usage = null; V.usageLoad = 0; return toast('글을 삭제했어요'); }
  } catch (err) { fail(err, err.message && !err.code ? err.message : undefined); }
});

app.addEventListener('change', async e => {
  // 평가·문제 결과: 학생·과목·과정을 바꾸면 단원 목록이 따라와요
  if (e.target.dataset.tfo !== undefined || e.target.dataset.tfk) { tfKeep(); const f = tfState(); const v = e.target.value;
    if (e.target.dataset.tfo !== undefined) { if (v) tfPickStu(v, curDay()); }
    else if (e.target.dataset.tfk === 'J') { if (v) { f.subj = v; f.course = ''; f.units = []; } } else { f.course = v; f.units = []; }
    tfState(); return render(); }
  if (e.target.id === 'bFile' && e.target.files) { (V.bf = V.bf || []).push(...e.target.files); e.target.value = ''; return render(); }
  if (e.target.id === 'newChat' && e.target.value) { V.chat = e.target.value; V.mFiles = []; if ((D.hid || {})[V.chat]) setDoc(doc(db, 'config', 'hid'), { [V.chat]: 0 }, { merge: true }).catch(() => { }); markRead(V.chat); return render(); }
  if (e.target.id === 'dashD') { V.dashD = e.target.value && e.target.value !== dashDefault() ? e.target.value : null; V.calM = curDay().slice(0, 7); return render(); }
  if (e.target.id === 'wifiPc') { try { localStorage.setItem('tmm-academy-pc', e.target.checked ? '1' : '0'); } catch (x) { } if (e.target.checked) { await wifiAutoSync(true); toast('이 PC를 교습소 PC로 지정했어요'); } else toast('교습소 PC 지정을 해제했어요'); return render(); }
  if (e.target.id === 'mpIn' && e.target.files && e.target.files.length) { const fs = [...e.target.files]; e.target.value = ''; return importMathpro(fs); }
  if (e.target.id === 'xlIn' && e.target.files && e.target.files[0]) { const f = e.target.files[0]; e.target.value = ''; return importXlsx(f); }
  if (e.target.dataset && e.target.dataset.fi !== undefined) { finField(e.target); return render(); }
  if (e.target.id === 'schAllCk') { document.querySelectorAll('input[name=schCk]').forEach(x => x.checked = e.target.checked); return; }
  const t = e.target;
  try {
    if (t.id === 'hwLateN') { await updateDoc(doc(db, 'config', 'main'), { hwLate: t.checked }); hwSoon(); return toast(t.checked ? '기한 지난 숙제 학부모 알림 켬' : '기한 지난 숙제 학부모 알림 끔'); }
    if (t.id === 'lateN') { await updateDoc(doc(db, 'config', 'main'), { lateAlert: t.checked }); return toast(t.checked ? '등원 지연 안심 알림 켬' : '등원 지연 안심 알림 끔'); }
    if (t.id === 'autoN') { await updateDoc(doc(db, 'config', 'main'), { autoNotify: t.checked }); return toast(t.checked ? '자동 알림 켬' : '자동 알림 끔'); }
    if (t.id === 'hwFilter') { V.hwF = t.value; return render(); }
    if (t.classList.contains('lw')) {
      const key = t.dataset.sid, sid = realSid(key); const ks = logKeys(sid); const i = ks.indexOf(key); const tgt = i === ks.length - 1 ? 0 : ks.length - 1;
      const others = ks.reduce((a, k2, j) => j === i || j === tgt ? a : a + (+(document.getElementById('lw_' + k2) || {}).value || 0), 0); const rest = 100 - (+t.value) - others;
      if (rest < 10) { toast('비중 합이 100%를 넘어요. 다른 줄 비중을 먼저 줄여 주세요'); } else { const el = document.getElementById('lw_' + ks[tgt]); if (el) el.value = String(rest); }
      const ck = document.getElementById('lk_' + sid); if (ck) ck.checked = true; return;
    }
    if (t.classList.contains('lj')) {
      const sid = t.dataset.sid; const d = defaultsFor(stu(realSid(sid)), t.value); const lc = document.getElementById('lc_' + sid);
      lc.innerHTML = courseOpts(t.value, d.course); lc.value = d.course; ['lpc_', 'lpp_'].forEach(x => { const e2 = document.getElementById(x + t.dataset.sid); if (e2) e2.disabled = t.value === ACT; }); { const w = document.getElementById('lpc_' + t.dataset.sid); if (w) w.closest('.cps').classList.toggle('off', t.value === ACT); } lc.dispatchEvent(new Event('change', { bubbles: true })); return;
    }
    if (t.classList.contains('lc')) {
      const sid = t.dataset.sid, rs = realSid(sid); const us = unitPick(rs, t.value); const sel = document.getElementById('lu_' + sid);
      sel.innerHTML = us.map(u => opt(u, '', u)).join('') + opt('', null, '단원 없이 (메모 필수)'); const lt = sortLogs(D.logs.filter(l => l.sid === rs && l.course === t.value && l.unit)).pop(); const nx = lt ? lt.unit : us[0]; if (nx) sel.value = nx;
      const ck = document.getElementById('lk_' + rs); if (ck) ck.checked = true; document.querySelectorAll('.wbar').forEach(wPaint); return;
    }
    if (t.classList.contains('lu')) { const sid = realSid(t.dataset.sid); document.querySelectorAll('.wbar').forEach(wPaint); const ck = document.getElementById('lk_' + sid); if (ck) ck.checked = true; return; }
    if (/^l(pc|pp|m)_/.test(t.id)) { const ck = document.getElementById('lk_' + realSid(t.id.split('_')[1])); if (ck) ck.checked = true; }
  } catch (err) { fail(err); }
});
function setPrev(sid, course, unit) { const x = lastOf(sid, course, unit); const el = document.getElementById('lpc_' + sid); el.value = String(x ? x.c : 0); cpPaint(el); }

app.addEventListener('submit', async e => {
  e.preventDefault(); const g = id => (document.getElementById(id) || {}).value || ''; const f = e.target.id;
  try {
    if (f === 'loginF') { const ph = digits(g('lP')); if (ph.length < 10) { V.msg = '휴대폰번호를 확인해 주세요'; return render(); } V.busy = true; V.msg = ''; render(); try { await signInWithEmailAndPassword(auth, ph + MAIL, g('lW')); } catch (err) { V.msg = '번호나 비밀번호가 맞지 않아요.'; } V.busy = false; return render(); }
    if (f === 'sendF') { const t = g('msgIn').trim(); const q = V.mFiles || []; if ((!t && !q.length) || !V.chat || V.mBusy) return; TY.stop();
      // 첨부가 있으면 먼저 올리고(사진은 줄여서) 메시지 하나에 같이 담아요 · 글 없이 사진만 보내면 '📸 사진 2장' 같은 글이 대신 들어가요(말풍선엔 안 보임)
      let files = []; if (q.length) { try { for (let i = 0; i < q.length; i++) { V.mBusy = '올리는 중 ' + (i + 1) + '/' + q.length; render(); files.push(await uploadFile(auth, q[i], 'm')); } } catch (er) { V.mBusy = null; render(); if (files.length) deleteFiles(auth, files.map(x => x.k)); return toast(er.message || '첨부를 올리지 못했어요'); } }
      V.mBusy = null; V.mFiles = []; document.getElementById('msgIn').value = ''; const tx = t || msgAutoText(files);
      await msg(V.chat, V.chat.split('|')[0], 't', tx, files.length ? Object.assign({ files }, t ? {} : { fa: true }) : null); render(); push([V.chat], t ? (files.length ? t + ' (' + msgAutoText(files) + ')' : t) : tx, { title: TNAME() + ' 메시지', tag: 'm' + V.chat }); return; }
    if (f === 'hwF') {
      const ids = [...document.querySelectorAll('input[name=hwS]:checked')].map(x => x.value); const title = g('hwT').trim();
      if (!ids.length || !title) return toast('학생과 제목을 입력해 주세요');
      const due = g('hwD') || TODAY; const b = writeBatch(db);
      ids.forEach(sid => { b.set(doc(collection(db, 'hw')), { sid, title, range: g('hwR').trim() || '-', due, st: 'todo', note: '', ts: now() }); b.set(doc(collection(db, 'msgs')), { th: sid + '|student', sid, f: 's', t: '[새 숙제] ' + title + ' · 마감 ' + fmtD(due), at: stamp(), ts: now(), r: false }); });
      await b.commit(); push(ids.map(x => x + '|student'), '[새 숙제] ' + title + ' · 마감 ' + fmtD(due)); ids.forEach(x => push([x + '|parent'], '[새 숙제] ' + ((stu(x) || {}).name || '') + ' · ' + title + ' · 마감 ' + fmtD(due))); ['hwT', 'hwR'].forEach(i => document.getElementById(i).value = ''); document.querySelectorAll('input[name=hwS]').forEach(x => x.checked = false);
      return toast(ids.length + '명에게 숙제를 냈어요');
    }
    if (f === 'bF') {
      if (V.bBusy) return; const cat = g('bCat') || 'notice', title = g('bT').trim(), body = g('bB').trim();
      if (cat === 'notice' && !isOwnerMe()) return toast('공지는 원장님만 쓸 수 있어요');
      if (!title) return toast('제목을 입력해 주세요');
      const to = parseTo(g('bTo')); const noti = !!(document.getElementById('bNoti') || {}).checked, pin = !!(document.getElementById('bPin') || {}).checked;
      const q = V.bf || [], files = [];
      try {
        for (let i = 0; i < q.length; i++) { V.bBusy = '올리는 중… ' + (i + 1) + '/' + q.length; render(); files.push(await uploadFile(auth, q[i])); }
        V.bBusy = '저장 중…'; render();
        if (V.bEdit) { const old = D.notices.find(x => x.id === V.bEdit) || {}; const keep = V.bKeep || []; await updateDoc(doc(db, 'notices', V.bEdit), { cat, title, body, at: g('bD') || old.at || TODAY, pin, to, files: keep.concat(files), links: V.bl || [], edited: now() }); const gone = (old.files || []).filter(f => !keep.some(k => k.k === f.k)).map(f => f.k); if (gone.length) await deleteFiles(auth, gone); }
        else await addDoc(collection(db, 'notices'), { cat, title, body, at: g('bD') || TODAY, pin, reads: [], ts: now(), by: auth.currentUser.uid, byName: TNAME(), to, files, links: V.bl || [] });
      } catch (err) { V.bBusy = ''; await deleteFiles(auth, files.map(x => x.k)); render(); return toast(err.message || '올리지 못했어요'); }
      if (noti) push(pushKeys(to, D.students), title, { title: catPush(cat), tag: 'notice' });
      const wasEdit = !!V.bEdit; ['bT', 'bB', 'bD'].forEach(x => { document.getElementById(x).value = ''; }); V.bf = []; V.bl = []; V.bKeep = []; V.bEdit = null; V.bBusy = ''; V.usage = null; V.usageLoad = 0; render(); { const nt = document.getElementById('bNoti'); if (nt) nt.checked = true; }
      return toast(catLabel(cat) + (wasEdit ? ' 글을 수정했어요' : ' 글을 올렸어요') + (files.length ? (wasEdit ? ' (새 첨부 ' : ' (첨부 ') + files.length + '개)' : '') + (noti ? ' · 알림 보냄' : ' · 알림 없이'));
    }
    if (f === 'leadF') {
      const goWin = !V.editId && e.submitter && e.submitter.dataset.go ? window.open('about:blank', '_blank') : null;
      const name = g('ldN').trim(); if (!name) return toast('학생 이름을 적어 주세요');
      const ph = id => digits(g(id)); const pM = ph('p_ldM'), pF = ph('p_ldF'), pS = ph('p_ldP');
      if ([pM, pF, pS].some(p => p && !/^01\d{8,9}$/.test(p))) return toast('휴대폰 번호를 확인해 주세요');
      const rec = { name, grade: g('ldG'), school: g('ldS').trim(), src: g('ldSrc'), pMother: pM, pFather: pF, pStudent: pS, date: g('ldD'), time: g('ldT'), level: g('ldLv').trim(), rec: g('ldRec').trim(), strong: g('ldStr').trim(), weak: g('ldWk').trim(), course: g('ldCo').trim(), score: g('ldSc').trim(), pts: g('ldPts').trim(), mins: g('ldMin').trim(), logic: LOGIC.filter((x, i) => (document.getElementById('ldLg' + i) || {}).checked), stuck: g('ldStk'), sum: g('ldSum').trim(), book: g('ldBk').trim(), fix: g('ldFix').trim(), memo: g('ldM').trim(), react: g('ldRe'), next: g('ldNx'), up: TODAY };
      rec.fresh = false; let st = g('ldSt') || 'booked'; if (st === 'booked' && (rec.level || rec.weak || rec.strong || rec.rec || rec.react || rec.pts || rec.sum)) st = 'done'; rec.st = st;
      if (V.editId) await updateDoc(doc(db, 'leads', V.editId), rec);
      else { if (!pM || !pS) { if (goWin) goWin.close(); return toast('어머님 번호와 학생 번호를 적어 주세요'); }
        const keep = ['name', 'grade', 'src', 'pMother', 'pStudent', 'date', 'time', 'st', 'up']; const r0 = Object.fromEntries(keep.map(k => [k, rec[k] ?? ''])); r0.st = 'booked';
        if (goWin) { const tok = newTok(); const ref = doc(collection(db, 'leads')); const b = writeBatch(db); b.set(ref, { ...r0, tok, ts: now() }); b.set(doc(db, 'forms', tok), { st: 'open', lead: ref.id, name, school: '', grade: r0.grade, pMother: r0.pMother, pFather: '', pStudent: r0.pStudent, src: r0.src, ts: Date.now(), up: Date.now() }); await b.commit();
          goWin.location.href = formUrl(tok); V.modal = null; render(); return toast(name + ' 상담을 시작했어요 · 새 탭(태블릿 화면)이 열렸어요'); }
        await addDoc(collection(db, 'leads'), { ...r0, ts: now() }); }
      V.modal = null; V.editId = null; render(); return toast(name + ' ' + (st === 'booked' ? '진단 예약을 저장했어요' : '진단 기록을 저장했어요'));
    }
    if (f === 'attF') {
      const sid = V.attSid, d = V.attDate, isAbs = g('atSt') === 'abs', at = g('atIn'), out = g('atOut');
      if (!isAbs && !at) return toast('등원 시각을 넣어 주세요'); if (!isAbs && out && tMin(out) < tMin(at)) return toast('하원 시각이 등원보다 빨라요 (새벽 3시 전까지는 다음 날 새벽으로 봐요)');
      const rec = isAbs ? { sid, date: d, st: '결석', at: '', by: 'admin' } : { sid, date: d, st: '출석', at, by: 'admin', logged: D.logs.some(l => l.sid === sid && l.date === d) };
      if (!isAbs && out) rec.out = out;
      await setDoc(doc(db, 'att', d + '_' + sid), rec);
      const q = D.req.find(x => x.sid === sid && x.st === 'pending' && x.date === d); if (q && !isAbs) await updateDoc(doc(db, 'reqs', q.id), { st: 'ok' });
      const noti = !!(document.getElementById('atNoti') || {}).checked; const nm = (stu(sid) || {}).name || '';
      if (noti) { const t = isAbs ? '[출결 알림] ' + nm + ' 학생이 ' + fmtD(d) + ' 결석으로 처리되었습니다.' : '[등·하원 알림] ' + nm + ' 학생 ' + fmtD(d) + ' 등원 ' + at + (out ? ' · 하원 ' + out : '') + (out ? (sm => sm ? '\n' + sm : '')(lessonSummary(D.logs.filter(l => l.sid === sid && l.date === d && l.sh))) : ''); push([sid + '|parent'], t); await sysP(sid, t).catch(e => console.warn(e)); if (out && !isAbs) { const tn = testsNotice(D.tests.filter(x => x.sid === sid && x.date === d), nm, D.tests); if (tn) { push([sid + '|parent'], tn); await sysP(sid, tn).catch(() => { }); } } }
      V.modal = null; return toast(nm + ' ' + fmtD(d) + ' 출결을 저장했어요' + (noti ? ' · 학부모 알림 발송' : ''));
    }
    if (f === 'finSetF') { const meal = +digits(g('fsMeal')), cap1 = +digits(g('fsCap1')), cap2 = +digits(g('fsCap2')); if (!meal || !cap1) return toast('숫자를 확인해 주세요'); await setDoc(doc(db, 'fin', 'settings'), { meal, cap1, cap2: cap2 || 0, sibPct: +digits(g('fsSib')) || 10, longAmt: +digits(g('fsLong')) || 40000 }); return toast('설정을 저장했어요'); }
    if (f === 'rosterF') {
      const b = writeBatch(db); let n = 0, auto = false;
      for (const s of D.students) { const P = 'rs_' + s.id + '_'; const el = id => document.getElementById(P + id); if (!el('birth')) continue; const si = D.sinfo[s.id] || {};
        const phones = { ...(si.phones || {}) }; let pch = false;
        for (const rel of ['student', 'mother', 'father']) { const inp = el('p_' + rel); if (!inp) continue; const p = digits(inp.value);
          if (p && (p.length < 10 || p.length > 11)) return toast(s.name + ' ' + REL[rel] + ' 휴대폰번호를 확인해 주세요');
          if (p === digits(phoneOf(s, rel))) continue;
          const m = memberOf(s.id, rel);
          if (!s.left) { if (m && !p) b.delete(doc(db, 'members', m.id)); else if (m) b.update(doc(db, 'members', m.id), { phone: p }); else if (p) auto = addMember(b, s.id, rel, p, s.name, s.grade) || auto; }
          if (p) phones[rel] = p; else delete phones[rel]; pch = true; n++; }
        if (pch) b.set(doc(db, 'sinfo', s.id), { phones }, { mergeFields: ['phones'] });
        const birth = el('birth').value, joined = el('joined').value, memo = el('memo').value.trim(), school = el('school').value.trim(), grade = el('grade').value, left = el('st').value === '퇴원';
        if ((si.birth || '') !== birth || (si.joined || '') !== joined || (si.memo || '') !== memo) { b.set(doc(db, 'sinfo', s.id), { birth, joined, memo, kind: kindOf(grade) }, { merge: true }); n++; }
        if ((s.school || '') !== school || s.grade !== grade || !!s.left !== left) { b.update(doc(db, 'students', s.id), Object.assign({ school, grade, left }, left && !s.left ? { leftAt: TODAY } : !left && s.left ? { leftAt: deleteField() } : {})); n++; } }
      if (!n) return toast('바뀐 내용이 없어요'); await b.commit(); return toast('학생명부를 저장했어요' + (auto ? ' · 형제 부모님 계정에 자동 연결' : ''));
    }
    if (f === 'schF') {
      const b = writeBatch(db); let n = 0;
      document.querySelectorAll('input[data-sid]').forEach(el => { const s = stu(el.dataset.sid); const v = el.value.trim(); if (s && (s.school || '') !== v) { b.update(doc(db, 'students', s.id), { school: v }); n++; } });
      if (!n) return toast('바뀐 내용이 없어요'); await b.commit(); return toast(n + '명 학교를 저장했어요');
    }
    if (f === 'schBulkF') {
      const v = g('schBulk').trim(); const ids = [...document.querySelectorAll('input[name=schCk]:checked')].map(x => x.value);
      if (!v) return toast('학교 이름을 입력해 주세요'); if (!ids.length) return toast('아래 표에서 학생을 선택해 주세요');
      ids.forEach(id => { const el = document.getElementById('sc_' + id); if (el) el.value = v; const ck = document.querySelector('input[name=schCk][value="' + id + '"]'); if (ck) ck.checked = false; }); const b = writeBatch(db); ids.forEach(id => b.update(doc(db, 'students', id), { school: v })); await b.commit();
      document.getElementById('schBulk').value = ''; return toast(ids.length + '명을 ' + v + '(으)로 저장했어요');
    }
    if (f === 'examF') {
      const kind = V.exK || 'exam', school = kind === 'off' ? '' : g('exS').trim(), title = g('exT').trim(), start = g('exA'), end = g('exB') || g('exA'), memo = g('exM').trim();
      if ((kind === 'exam' && !school) || !title || !start) return toast(kind === 'exam' ? '학교·시험·시작일을 입력해 주세요' : '일정 이름·시작일을 입력해 주세요');
      if (end < start) return toast('끝나는 날이 시작일보다 빨라요');
      await addDoc(collection(db, 'exams'), { kind, school, title, start, end, memo, ts: now() });
      const kids = school ? active().filter(x => (x.school || '').trim() === school) : active();
      const body = (school ? school + ' ' : '') + title + ' · ' + fmtD(start) + (end !== start ? ' ~ ' + fmtD(end) : '') + (memo ? ' · ' + memo : '');
      if (kids.length) push(kids.flatMap(x => [x.id + '|student', x.id + '|parent']), body, { title: kind === 'exam' ? '시험 일정 등록' : kind === 'off' ? '교습소 휴무 안내' : '일정 안내', tag: 'exam' });
      ['exS', 'exT', 'exA', 'exB', 'exM'].forEach(i => { const el = document.getElementById(i); if (el) el.value = ''; });
      return toast(title + ' 등록' + (kids.length ? ' · ' + kids.length + '명 가족에게 알림' : ' (이 학교 학생이 아직 없어요)'));
    }
    if (f === 'staffF') {
      const name = g('sfN').trim(), ph = digits(g('sfP'));
      if (!name) return toast('이름을 입력해 주세요'); if (ph.length < 10 || ph.length > 11) return toast('휴대폰번호를 확인해 주세요');
      if (D.cfg && ph === D.cfg.phone) return toast('원장님 번호예요'); if (D.staff.some(x => x.id === ph)) return toast('이미 등록된 번호예요');
      await setDoc(doc(db, 'staff', ph), { name, phone: ph, st: 'none', ts: now() }); ['sfN', 'sfP'].forEach(i => document.getElementById(i).value = '');
      return toast(name + ' 부원장 등록 · [문자 앱 열기]로 가입 안내를 보내세요');
    }
    if (f === 'stuF') {
      const name = g('sN').trim(); if (!name) return toast('이름을 입력해 주세요');
      const grade = g('sG'); const ph = { student: digits(g('p_student')), father: digits(g('p_father')), mother: digits(g('p_mother')) };
      if (Object.values(ph).some(x => x && (x.length < 10 || x.length > 11))) return toast('휴대폰번호를 확인해 주세요');
      const b = writeBatch(db); let auto = false; let newSid = null;
      if (V.editId) {
        const sid = V.editId; b.update(doc(db, 'students', sid), { name, grade, school: g('sSc').trim(), course: g('sC') || stu(sid).course });
        for (const rel of ['student', 'father', 'mother']) {
          const m = memberOf(sid, rel); const p = ph[rel];
          if (m && m.st !== 'none') continue;
          if (m && !p) b.delete(doc(db, 'members', m.id));
          else if (m && p !== m.phone) b.update(doc(db, 'members', m.id), { phone: p, name, grade });
          else if (m) b.update(doc(db, 'members', m.id), { name, grade });
          else if (p) auto = addMember(b, sid, rel, p, name, grade) || auto;
        }
      } else {
        if (!Object.values(ph).some(x => x)) return toast('번호를 하나 이상 등록해 주세요');
        const ref = doc(collection(db, 'students')); newSid = ref.id; b.set(ref, { name, grade, school: g('sSc').trim(), course: DEF_COURSE[grade], ts: now() });
        Object.entries(ph).forEach(([rel, p]) => { if (p) auto = addMember(b, ref.id, rel, p, name, grade) || auto; });
      }
      await b.commit(); V.modal = null; const ed = V.editId; V.editId = null;
      if (!ed && newSid) { V.modal = 'invite'; V.inviteSids = [newSid]; V.invQR = null; }
      return toast(name + (ed ? ' 정보를 저장했어요' : ' 등록 완료') + (auto ? ' · 형제 부모님 계정에 자동 연결' : ''));
    }
    if (f === 'bulkF') {
      const ok = (V.bulk || []).filter(r => !r.err); if (!ok.length) return;
      const b = writeBatch(db);
      const sids = []; ok.forEach(r => { const ref = doc(collection(db, 'students')); sids.push(ref.id); b.set(ref, { name: r.name, grade: r.grade, school: r.school || '', course: DEF_COURSE[r.grade], ts: now() }); ['student', 'father', 'mother'].forEach(rel => { if (r[rel]) addMember(b, ref.id, rel, r[rel], r.name, r.grade); }); });
      await b.commit(); V.bulk = null; V.modal = 'invite'; V.inviteSids = sids; V.invQR = null; return toast(ok.length + '명 등록 완료 · 가입 안내 문자를 보내 주세요');
    }
  } catch (err) { fail(err); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && V.modal) { V.modal = null; V.editId = null; render(); } });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && off(0) !== TODAY && !window.__bankBusy) return location.reload(); if (document.visibilityState === 'visible' && V.chat && V.page === 'msg') markRead(V.chat); if (document.visibilityState === 'visible') wifiAutoSync(false); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => { });
// 업데이트: 서버의 최신 버전을 확인하고, 저장된 예전 파일을 건너뛰어 다시 불러와요 (다시 열면 학부모 납부 안내·숙제 알림 목록도 다시 맞춰져요)
async function serverAdminVer() { try { const t = await fetch('./admin.js?t=' + Date.now(), { cache: 'no-store' }).then(r => r.text()); const m = /ADMIN_VERSION = '([^']+)'/.exec(t); return m && m[1]; } catch (e) { return null; } }
async function appUpdate() {
  if (window.__bankBusy) return toast('문제은행 파일을 올리는 중이에요. 다 올라간 뒤에 업데이트해 주세요');
  V.updBusy = true; render();
  try { const r = await navigator.serviceWorker?.getRegistration(); await r?.update(); if (r && r.waiting) r.waiting.postMessage('skip'); } catch (e) { }
  // 새로 추가된 파일도 빠지지 않게: admin.js부터 import된 ./*.js 를 따라가며 전부 새로 받아요
  const seen = new Set(['./admin.html']); const q = ['./admin.js'];
  try { while (q.length && seen.size < 60) { const f = q.shift(); if (seen.has(f)) continue; seen.add(f); const t = await fetch(f, { cache: 'reload' }).then(r => r.ok ? r.text() : '').catch(() => ''); for (const m of t.matchAll(/from\s+'(\.\/[\w.-]+\.js)'/g)) if (!seen.has(m[1])) q.push(m[1]); }
    await fetch('./admin.html', { cache: 'reload' }).catch(() => { }); } catch (e) { }
  location.reload();
}
setInterval(async () => { const v = await serverAdminVer(); const nv = v && v !== ADMIN_VERSION ? v : null; if (nv !== (V.newVer || null)) { V.newVer = nv; render(); } }, 300000);
setTimeout(async () => { const v = await serverAdminVer(); if (v && v !== ADMIN_VERSION) { V.newVer = v; render(); } }, 8000);
render();

function finField(t) {
  const m = finCur(); if (!m) return; const r = m.rows[+t.dataset.fi]; if (!r) return; const k = t.dataset.k;
  if (k === 'd') { r.d = r.d || [0, 0, 0, 0, 0, 0]; r.d[+t.dataset.day] = t.checked ? 1 : 0; }
  else if (k === 'paidFee' || k === 'paidMeal' || k === 'paidBook') { if (r.paid) { PAYK.forEach(([pk]) => { if (!r[pk]) r[pk] = r.paid; }); delete r.paid; } r[k] = t.checked ? TODAY : ''; }
  else if (k === 'sib' || k === 'lng') { r.lng = k === 'lng' ? t.checked : isLong(r); if (k === 'sib') r.sib = t.checked; autoDisc(r); }
  else if (k === 'price' || k === 'disc') { const wasLong = isLong(r); r[k] = numOr(digits(t.value) === '' ? '' : digits(t.value)); if (k === 'price' && (r.sib || wasLong)) { r.lng = wasLong; autoDisc(r); } if (k === 'disc') { r.sib = false; r.lng = false; } }
  else if (k === 'name') { const nv = t.value.trim(); if (nv !== r.name) { if (r.name && m.meals && m.meals[r.name]) { if (nv) m.meals[nv] = m.meals[r.name]; delete m.meals[r.name]; } r.name = nv; const s = D.students.find(x => x.name === nv); if (s) r.sid = s.id; else delete r.sid; } }
  else r[k] = t.value;
  finTouch();
}
app.addEventListener('input', e => { const t = e.target; if (isTelInput(t)) { const v = hyP(t.value); if (v !== t.value) t.value = v; return; } if (t.dataset && t.dataset.fi !== undefined && t.type !== 'checkbox' && t.dataset.k !== 'name') { const m = finCur(); const r = m && m.rows[+t.dataset.fi]; if (r) { r[t.dataset.k] = (t.dataset.k === 'price' || t.dataset.k === 'disc' || t.dataset.k === 'bookAmt') ? numOr(digits(t.value)) : t.value; V.finDirty = true; } } });
