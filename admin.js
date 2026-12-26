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
import { LEAD_SRC, LEAD_ST, LEAD_REACT, stLabel, leadHasResult, leadPhone, leadTodo, leadSummary } from './leads.js';
import { callOpen, hh, callsHtml, scheduleRemind, cancelRemind } from './calls.js';
import { nvGroups, addNv, delNv, editNv, NV_MAX } from './absplan.js';
import { nextWeekdays, syncDinner } from './dinner.js';
import { runAlerts, lateList, lateTxt } from './alerts.js';
import { TEST_KINDS, RANGE_TAGS, testData, testsHtml, testText, testsNotice, reData, retriesOf, numPick, scoreOf } from './tests.js';
const TSUBJS = SUBJS.filter(x => x !== ACT);
import { readXlsx, writeXlsx, xlDate, download } from './xlsx.js';
import { buildItems, calHtml } from './calendar.js';
import { CATS, catOf, catLabel, catPush, freshToken, uploadFile, deleteFiles, storageUsage, fmtSize, filesHtml, lightbox, toLabel, TO_OPTS, parseTo, pushKeys, okLink, BOARD_CSS, MSG_MAX_FILES, msgAutoText, msgQueueHtml, msgFilesHtml, MSG_FILE_CSS } from './board.js';
import { billYm, ymPrev, computeBills, writeBills } from './bills.js';
import { bankInit, pBank, bankTok, bankLoadKey } from './bank.js';
import { drillInit, pDrill } from './drill.js';
import { clearHwPhotos, hwPhotosHtml, syncHwReminders, cleanHwOrphans, HW_GRADES, resText, resHtml, hwStats, hwStatsHtml } from './hwphoto.js';
import { applyCard, approveApply, backupAll, backupDownload, bkAlert, bkBtn, bkWhen, joinText, kioskCard, mealCardAdm, pPeople, purgeAlert, purgeStudent } from './adm-students.js';
import { cpPaint, defaultsFor, logCount, logKeys, logPaint, myIp, opt, pAtt, pLog, realSid, wPaint, wVals, wifiAutoSync, wifiSection } from './adm-abs.js';
import { evKind, hwTable, kindChip, onDay, pExam, pHw, saveTest, tfDom, tfKeep, tfLive, tfMissing, tfPickStu, tfState } from './adm-tests.js';
import { BOOK_URL, LOGIC, PAYK, adoptRemote, autoDisc, billOf, billSoon, bookText, clone, dateOf, daysIn, enrollLead, finCur, finNewMonth, finOpen, finSet, finT, finTouch, formOf, formSmsText, formUrl, isLong, leadDash, leadDelWhen, leadExpired, newTok, numOr, pFin, pLeads, won, ymLabel, ymOf } from './adm-lead.js';
import { exportXlsx, importMathpro, importXlsx, kindOf, phoneOf, xlCommit } from './adm-roster.js';
import { modalHtml, pMsg, pNotice, pStaff, staffInvite } from './adm-staff.js';
{ const st = document.createElement('style'); st.textContent = BOARD_CSS + MSG_FILE_CSS + TYPING_CSS + '.msg.deld,.m.deld{border:1.5px dashed #f0a3a5!important;background:#fff7f7!important;color:#6b6f86!important}.delt{display:block;font-size:11px;color:#e5484d;font-weight:700;margin-bottom:3px}' + '#bF .bq{list-style:none;padding:0;margin:6px 0;display:flex;flex-direction:column;gap:4px}#bF .bq li{display:flex;gap:6px;align-items:center;padding:6px 10px;border:1px solid var(--line);border-radius:8px}#bF .bq li span.n{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#bF.drag{outline:3px dashed var(--pri);outline-offset:6px}.notice p{white-space:pre-wrap}'; document.head.appendChild(st); }

const ADMIN_VERSION = '2.92.0';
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
// 가족 대화방 = 그 관계(아버님·어머님)의 번호가 등록된 형제 중 이름순 첫째의 방 — 그분이 실제로 읽을 수 있는 방이에요 (가입한 번호 먼저, 퇴원생 방은 뒤로). 그런 형제가 없으면 이름순 첫째
const famRoom = (sid, r) => { const f0 = famSids(sid); const live = f0.filter(x => !stu(x).left); const f = live.length ? live : f0; const pick = t => f.find(x => D.members.some(m => m.sid === x && m.rel === r && t(m))); return (pick(joined) || pick(() => true) || f[0] || sid) + '|' + r; };
const parKeys = sid => { const f = famSids(sid); return PREL.filter(r => D.members.some(m => f.includes(m.sid) && m.rel === r && joined(m))).map(r => famRoom(sid, r)); };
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
const noshowAt = sid => { const m = [sid + '|parent', sid + '|mother', sid + '|father'].flatMap(k => thread(k)).sort((a, b) => (a.ts || 0) - (b.ts || 0)).filter(x => /^\[(미등원 안내|등원 확인)\]/.test(x.t || '') && (x.at || '').startsWith(TODAY)).pop(); return m ? (m.at || '').slice(11, 16) : ''; };
const noshowTxt = s => '[미등원 안내] ' + s.name + ' 학생이 아직 등원하지 않았어요. 혹시 늦거나 못 오게 되면 원장님께 알려 주세요.';
// 평소보다 30분 넘게 안 온 학생: 자동 알림 대신 대시보드에 띄우고 원장님이 눌러서 보냄 (오늘만)
const lateNow = day => day !== off(0) || !D.sched ? [] : lateList({ day, nowHm: hm(), students: active(), att: D.att[day] || {}, sched: D.sched, absSids: new Set(D.abs.filter(x => x.date === day).map(x => x.sid)), offDay: D.exams.some(e => evKind(e) === 'off' && onDay(e, day)) });
const lateCard = day => { const l = lateNow(day); return l.length ? '<section class="card hl"><h2>⏰ 평소보다 늦은 학생 ' + l.length + '명 <span class="sub">평소 등원 시각보다 30분 넘게 지남 · 확인하고 눌러서 보내요</span></h2><p>' + l.map(({ s, usual, min }) => '<b>' + esc(s.name) + '</b> <span class="sub">평소 ' + usual + ' · ' + (min>=60?Math.floor(min/60)+'시간'+(min%60?' '+(min%60)+'분':''):min+'분') + ' 지남</span>' + (noshowAt(s.id) ? ' ' + chip('보냄 ' + noshowAt(s.id), 'ok') : ' <button class="btn xs" data-a="lateSend" data-id="' + s.id + '" data-v="' + usual + '">등원 확인 보내기</button>')).join('<span style="margin:0 10px"></span>') + '</p></section>' : ''; };
const noshowBtn = (x, day) => day !== TODAY ? '' : (noshowAt(x.id) ? ' <span class="chip ok" title="학부모님께 미등원 안내를 보냈어요">안내 ' + noshowAt(x.id) + '</span>' : ' <button class="btn xs ghost" data-a="noshow" data-id="' + x.id + '">미등원 안내</button>');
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
const begun = (s, day) => !(((D.sinfo[s.id] || {}).joined || '') > day); // 입학일(첫 등록일)이 된 학생만
function dinnerDays() {
  const months = Object.keys(D.fin || {}).filter(k => ((D.fin[k] || {}).rows || []).length).sort(); const map = {};
  nextWeekdays(TODAY, 14).forEach(d => {
    let reg = expectedToday(d);
    if (reg === null && months.length) { const m = D.fin[months[months.length - 1]]; const w = new Date(d + 'T00:00').getDay(); reg = D.exams.some(e => evKind(e) === 'off' && onDay(e, d)) ? [] : active().filter(s => begun(s, d) && (m.rows || []).some(r => (r.sid === s.id || (!r.sid && r.name === s.name)) && (r.d || [])[w - 1])).map(s => s.id); }
    const ids = new Set([...(reg || []), ...(((D.extra[d] || {}).sids) || []).filter(id => stu(id))]);
    D.abs.filter(x => x.date === d).forEach(x => ids.delete(x.sid));
    if (ids.size) map[d] = ids.size;
  });
  return map;
}

function expectedToday(day) {
  day = day || TODAY;
  if (D.exams.some(e => evKind(e) === 'off' && onDay(e, day))) return [];
  const w = new Date(day + 'T00:00').getDay(); const m = (D.fin || {})[ymOf(day)];
  // 부원장은 정산을 못 읽어요 → 원장님 기기가 맞춰 둔 학생별 수업 요일(sched)로 계산 (아직 맞춰 둔 요일이 없으면 null)
  if (!isOwnerMe()) { const sc = D.sched || {}; if (!active().some(s => (sc[s.id] || {}).days)) return null; if (w === 0) return []; return active().filter(s => { const x = sc[s.id]; return x && x.days && !(x.start && day < x.start) && x.days[w - 1]; }).map(s => s.id); }
  if (!m || !(m.rows || []).length) return null;
  if (w === 0) return [];
  return active().filter(s => begun(s, day) && (m.rows || []).some(r => (r.sid === s.id || (!r.sid && r.name === s.name)) && (r.d || [])[w - 1])).map(s => s.id);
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
  const a = D.att[day] || {}; const st = active(); const exB = expectedToday(day); const ex = ((D.extra[day] || {}).sids || []).filter(id => st.some(x => x.id === id) && !(exB || []).includes(id)); const exSet = new Set(ex); const exp0 = exB || ex.length ? [...(exB || []), ...ex] : null; const absAll = new Set(D.abs.filter(x => x.date === day).map(x => x.sid)); const absT = exp0 ? new Set([...absAll].filter(id => exp0.includes(id))) : absAll;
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
  const kpi = !D.attLoaded ? '<div><b style="color:#8a8fa3">…</b><span>출결 불러오는 중</span></div>' : noClass ? '<div><b style="color:#8a8fa3">' + (offDay ? '🏖 휴무일' : '😴 수업 없는 날') + '</b><span>' + dayLbl + (offDay ? ' 교습소 전체 휴무' : ' 예정된 수업이 없어요') + '</span></div>' : allOut ? '<div><b style="color:#1a7f4b">✅ ' + dayLbl + ' 수업 종료</b><span>' + (noOut ? '등원 ' + present + '명 · <b style="display:inline;font:inherit;color:#e5484d">하원 기록 없음 ' + noOut + '명</b>' : '등원한 ' + present + '명 모두 하원했어요') + (absN ? ' · 결석 통보 ' + absN + '명' : '') + '</span></div>' : exp ? '<div><b>' + present + '/' + (exp.length + Math.max(0, present - expIn)) + '</b><span>' + dayLbl + ' 등원' + tip(WD[new Date(day + 'T00:00').getDay()] + '요일 예정 ' + exp.length + '명' + (ex.length ? ' · 보충 ' + ex.length + '명 포함' : '') + (absN ? ' · 결석 통보 ' + absN + '명 제외' : '') + (present > expIn ? ' · 예정 외 ' + (present - expIn) + '명 추가' : '')) + '</span></div>' : '<div><b>' + present + '/' + (st.length - st.filter(x => absT.has(x.id) && !a[x.id]).length) + '</b><span>' + dayLbl + ' 등원' + tip((isOwnerMe() ? '정산에 등원 요일을 넣으면' : '원장님이 정산에 등원 요일을 넣으면') + ' 예정 인원 기준으로 보여요' + (st.some(x => absT.has(x.id) && !a[x.id]) ? ' · 미등원·결석 통보 ' + st.filter(x => absT.has(x.id) && !a[x.id]).length + '명 제외' : '')) + '</span></div>';
  const rk = x => exSet.has(x.id) ? 2 : expSet.has(x.id) ? 3 : absT.has(x.id) ? 1 : 0; const order = exp ? [...st].sort((x, y) => (rk(y) - rk(x)) || (exSet.has(x.id) && exSet.has(y.id) ? ex.indexOf(x.id) - ex.indexOf(y.id) : x.name.localeCompare(y.name, 'ko'))) : st;
  const exAddSel = () => { const cand = st.filter(x => !expSet.has(x.id) && !(exB || []).includes(x.id) && !(a[x.id] && a[x.id].st !== '결석')); return cand.length ? '<span style="display:inline-flex;gap:6px;align-items:center;margin-left:10px;vertical-align:middle"><select id="exSel" style="width:auto;font-size:13px;padding:4px 8px"><option value="">보충 올 학생</option>' + cand.map(x => '<option value="' + x.id + '">' + esc(x.name) + ' (' + esc(x.grade) + ')</option>').join('') + '</select><button class="btn xs" data-a="exAdd">+ 보충 추가</button></span>' : ''; };
  // ① 할 일: 지금 처리할 것만 한 상자에 (없으면 한 줄)
  const todo = [purgeAlert(), leadDash(), (D.calls.filter(callOpen).length ? '<section class="card hl"><h2>📞 전화 상담 요청 ' + D.calls.filter(callOpen).length + '</h2>' + callsHtml(D.calls.filter(callOpen), { attr: 'data-a', sm: 'xs', esc, fmtD, fmtP }) + '</section>' : ''), lateCard(day), (() => { const cand = st.filter(x => !expSet.has(x.id) && !(exB || []).includes(x.id) && !(a[x.id] && a[x.id].st !== '결석'));
      exAddHtml = cand.length ? '<span style="display:inline-flex;gap:6px;align-items:center;margin-left:10px;vertical-align:middle"><select id="exSel" style="width:auto;font-size:13px;padding:4px 8px"><option value="">보충 올 학생</option>' + cand.map(x => '<option value="' + x.id + '">' + esc(x.name) + ' (' + esc(x.grade) + ')</option>').join('') + '</select><button class="btn xs" data-a="exAdd">+ 보충 추가</button></span>' : '';
      if (!notYet.length) return ''; // 예정된 학생이 다 오면 숨김 (보충 추가는 아래 출결 제목 옆으로)
      exAddHtml = '';
      return '<section class="card' + (notYet.length ? ' hl' : '') + '"><h2>' + (day < off(0) ? '오지 않은 학생' : '아직 안 온 학생') + (notYet.length ? ' ' + notYet.length + '명' : '') + ' <span class="sub">' + dayLbl + ' 수업 예정' + (ex.length ? ' · 보충 ' + ex.length + '명' : '') + '</span></h2>' +
        '<p>' + (notYet.length ? (() => { const rg = notYet.filter(x => !exSet.has(x.id)), sp = notYet.filter(x => exSet.has(x.id)); return rg.map(x => '<b>' + esc(x.name) + '</b>' + noshowBtn(x, day)).join(' · ') + (sp.length ? (rg.length ? '<span style="margin:0 10px"></span>' : '') + chip('보충', 'pri') + ' ' + sp.map(x => '<b>' + esc(x.name) + '</b>' + noshowBtn(x, day) + ' <button class="btn xs ghost" data-a="exRm" data-id="' + x.id + '" title="보충 취소">×</button>').join(' · ') : ''); })() : '<span class="sub">' + (exp ? (D.exams.some(e => evKind(e) === 'off' && onDay(e, day)) ? '교습소 휴무일이에요' : '예정된 학생이 모두 왔어요') : (isOwnerMe() ? '정산 메뉴에' : '원장님이 정산 메뉴에') + ' 등원 요일을 넣으면 예정 학생이 보여요') + '</span>') + '</p>' +
        (cand.length ? '<div class="bar" style="margin:10px 0 0"><select id="exSel" style="width:auto"><option value="">보충 올 학생 선택</option>' + cand.map(x => '<option value="' + x.id + '">' + esc(x.name) + ' (' + esc(x.grade) + ')</option>').join('') + '</select><button class="btn sm" data-a="exAdd">+ 보충 학생 추가</button></div>' : '') + '</section>'; })(), (isOwnerMe() && D.staff.some(x => x.st === 'pending') ? '<section class="card hl"><h2>부원장 가입 승인</h2><table><tbody>' + D.staff.filter(x => x.st === 'pending').map(x => '<tr><td><b>' + esc(x.name || '') + ' 부원장</b></td><td>' + esc(fmtP(x.phone)) + '</td><td class="r"><button class="btn sm ghost" data-a="stRej" data-id="' + x.id + '">거절</button> <button class="btn sm" data-a="stOk" data-id="' + x.id + '">승인</button></td></tr>').join('') + '</tbody></table></section>' : ''), (pending().length || mPending().length ? '<div class="grid2">' + (pending().length ? '<section class="card hl"><h2>등원 승인 대기</h2>' + reqRows() + '</section>' : '') + (mPending().length ? '<section class="card hl"><h2>가입 승인 대기</h2>' + joinRows() + '</section>' : '') + '</div>' : ''), (() => { const l = st.filter(s => a[s.id] && a[s.id].st !== '결석' && !a[s.id].out && D.logs.some(g => g.sid === s.id && g.date === day));
      // 수업 기록을 아직 안 올린 학생도 밤 9시가 넘으면(지난 날짜는 항상) 여기 같이 보여요 — 하원 처리 전에 수업 기록부터 (평가 결과가 있으면 수업 기록 칸에 미리 채워져 있어요)
      const late = day < off(0) || new Date().getHours() >= 21 || new Date().getHours() < 3;
      const l2 = late ? st.filter(s => a[s.id] && a[s.id].st !== '결석' && !a[s.id].out && !D.logs.some(g => g.sid === s.id && g.date === day)) : [];
      if (!l.length && !l2.length) return '';
      return '<section class="card hl"><h2>하원 체크 안 한 학생 ' + (l.length + l2.length) + '명</h2>' +
        (l.length ? '<p style="margin:0"><span class="sub">수업 기록 올림 →</span> ' + l.map(s => '<b>' + esc(s.name) + '</b> <span class="sub">등원 ' + esc(a[s.id].at || '') + '</span> <button class="btn xs" data-a="outNow" data-id="' + s.id + '" data-v="' + day + '">하원 처리</button>').join('<span style="margin:0 10px"></span>') + '</p>' : '') +
        (l2.length ? '<p style="margin:' + (l.length ? '10px' : '0') + ' 0 0"><span class="sub">수업 기록 아직 →</span> ' + l2.map(s => { const n = D.tests.filter(t => t.sid === s.id && t.date === day && !t.of).length; return '<b>' + esc(s.name) + '</b> <span class="sub">등원 ' + esc(a[s.id].at || '') + (n ? ' · 평가 ' + n + '건 입력됨' : '') + '</span>' + (day === off(0) ? ' <button class="btn xs ghost" data-a="fOut" data-id="' + s.id + '" title="자습만 하고 가는 학생: 하원 알림만 보내요">자습 하원</button>' : ''); }).join('<span style="margin:0 10px"></span>') + ' <button class="btn xs" data-a="go" data-v="log">수업 기록 쓰러 가기</button> <span class="sub">(저장하면 하원 처리 버튼이 생겨요 · 자습만 했으면 [자습 하원])</span></p>' : '') + '</section>'; })(),
    mealCardAdm(day), absSection(), applyCard(false),
    toCheck.length ? '<section class="card"><h2>확인할 숙제 ' + toCheck.length + '</h2>' + hwTable(V.dashHwAll ? toCheck : toCheck.slice(0, 5)) + (toCheck.length > 5 ? '<button class="btn sm ghost" style="width:100%;margin-top:8px" data-a="dashHwAll">' + (V.dashHwAll ? '5개만 보기 ▴' : '나머지 ' + (toCheck.length - 5) + '개 더보기 ▾') + '</button>' : '') + '</section>' : '',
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
  else if (m.st === 'ok' && V.memMore !== m.id && V.confirmM !== 'mReset' + m.id && V.confirmM !== 'mBlock' + m.id) act = '<button class="btn xs ghost" data-a="memMore" data-id="' + m.id + '" title="가입 해제 · 차단">⋯</button>'; // 잘못 누르지 않게 평소엔 숨김
  else if (m.st === 'ok') { const cf = k => V.confirmM === k + m.id; act = '<button class="btn xs ghost" data-a="mReset" data-id="' + m.id + '" title="가입을 풀어서 처음부터 다시 가입하게 해요"' + (cf('mReset') ? ' style="background:var(--acc);color:#fff"' : '') + '>' + (cf('mReset') ? '한 번 더 누르면 가입 해제' : '가입 해제') + '</button><button class="btn xs ghost" data-a="mBlock" data-id="' + m.id + '"' + (cf('mBlock') ? ' style="background:var(--acc);color:#fff"' : '') + '>' + (cf('mBlock') ? '한 번 더 누르면 차단' : '차단') + '</button>'; }
  else if (m.st === 'block') act = '<button class="btn xs ghost" data-a="mUnblock" data-id="' + m.id + '">해제</button>';
  return '<div class="mem"><div class="ph">' + esc(fmtP(m.phone)) + '</div><div class="st">' + memChip(m) + (act ? '<span class="acts">' + act + '</span>' : '') + '</div></div>';
}
/* ---------- 설정 (가끔 쓰는 것 모음: 백업·알림·와이파이 자동 등원·출결 태블릿) ---------- */
function pSet() {
  if (!isOwnerMe()) return '<h1>설정</h1><section class="card"><p class="empty">원장님만 볼 수 있어요</p></section>';
  const ps = pushState(auth.currentUser && auth.currentUser.uid);
  const pcN = ps === 'on' ? chip('켜짐', 'ok') + ' <span class="sub">이 PC에서 알림을 받고 있어요</span>' : ps === 'denied' ? chip('차단됨', 'bad') + ' <span class="sub">주소창 왼쪽 자물쇠 → 사이트 설정 → 알림 → 허용으로 바꿔 주세요</span>' : ps === 'unsupported' ? '<span class="sub">이 브라우저는 알림을 지원하지 않아요 (크롬·엣지에서 열어 주세요)</span>' : chip('꺼짐') + ' <button class="btn sm" data-a="pushOn" style="margin-left:6px">이 PC에서 알림 받기</button>';
  return '<h1>설정</h1>' + '<section class="card"><h2>데이터 백업</h2><p class="sub" style="margin:0 0 10px">학생·출결·수업 기록·숙제·메시지·정산 등 앱의 모든 기록을 Firebase 서버에 따로 저장해요. 최근 6번의 백업이 보관되고, 그보다 오래된 건 자동으로 지워져요. (게시판 첨부 사진·파일은 포함되지 않아요)</p>' + bkBtn() + (bkWhen() ? ' <button class="btn ghost sm" data-a="bkDl" style="margin-left:6px">⬇ 최근 백업 파일로 받기</button>' : '') + '</section>' +
    '<section class="card"><h2>알림</h2><table class="kv set"><tbody>' +
    '<tr><td style="width:180px"><b>이 PC 알림</b>' + tip('등원·가입 요청, 숙제 완료, 학생·학부모 메시지가 오면 이 PC에도 알림이 떠요. 폰 앱 알림은 폰에서 따로 켜요.') + '</td><td>' + pcN + '</td></tr>' +
    '<tr><td><b>학부모 등·하원 알림</b></td><td><label class="sw" style="justify-content:flex-start;gap:8px"><input type="checkbox" id="autoN" ' + (D.cfg && D.cfg.autoNotify !== false ? 'checked' : '') + '> 등·하원 시 학부모님께 알림 자동 발송</label></td></tr>' +
    '<tr><td><b>등원 확인</b></td><td><span class="sub">학부모님께 자동으로 보내지 않아요. 평소 등원 시각(최근 8주 같은 요일)보다 30분 넘게 안 온 학생은 대시보드 위에 ⏰ 로 떠요 → 확인하고 [등원 확인 보내기]. 밤 10시 반에 하원을 안 누른 학생이 있으면 원장님께는 알려요.</span></td></tr>' +
    '</tbody></table></section>' + wifiSection() + kioskCard();
}

// (화면별 파일로 옮긴 부분의 화면 이벤트 — 원래 순서 유지)
setInterval(() => wifiAutoSync(false), 15 * 60 * 1000);
document.addEventListener('input', e => { if (e.target && e.target.classList && e.target.classList.contains('cpr')) { cpPaint(e.target); const ck = document.getElementById('lk_' + realSid(e.target.id.slice(4))); if (ck) ck.checked = true; } });
document.addEventListener('pointerdown', e => {
  const h = e.target.closest && e.target.closest('.wh'); if (!h) return; e.preventDefault(); const bar = h.parentNode; const sid = bar.dataset.sid; const i = +h.dataset.i; const ks = logKeys(sid);
  h.setPointerCapture && h.setPointerCapture(e.pointerId); bar.classList.add('drag');
  const mv = ev => {
    const r = bar.getBoundingClientRect(); const v = wVals(sid); const lo = v.slice(0, i).reduce((a, b) => a + b, 0); const hi = lo + v[i] + v[i + 1];
    const raw = ((ev.clientX - r.left) / r.width) * 100, n = ks.length, even = Math.floor(100 / n) * (i + 1) + Math.min(i + 1, 100 % n); // 똑같이 나눈 자리 근처면 거기에 딱 맞춤
    let x = Math.abs(raw - even) <= 2 ? even : Math.round(raw / 5) * 5; x = Math.max(lo + 10, Math.min(hi - 10, x));
    document.getElementById('lw_' + ks[i]).value = String(x - lo); document.getElementById('lw_' + ks[i + 1]).value = String(hi - x); wPaint(bar);
  };
  const up = () => { document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); bar.classList.remove('drag'); const ck = document.getElementById('lk_' + sid); if (ck) ck.checked = true; };
  document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up);
});

/* ---------- 그리기 ---------- */
function loginView() {
  return '<div class="login"><form id="loginF" class="card"><h1>더밀착수학 관리자</h1><p class="sub">원장님 계정(폰 앱과 같은 번호·비밀번호)으로 로그인하세요</p>' + (V.msg ? '<p class="err">' + esc(V.msg) + '</p>' : '') + '<label>휴대폰번호<input id="lP" inputmode="numeric" autocomplete="username"></label><label>비밀번호<input id="lW" type="password" autocomplete="current-password"></label><button class="btn" type="submit"' + (V.busy ? ' disabled' : '') + '>로그인</button><p class="sub">관리자 v' + ADMIN_VERSION + ' · <a href="./">폰 앱으로 가기</a></p></form></div>';
}
bankInit(() => render(), { db, doc, getDoc, setDoc, deleteDoc });
drillInit(() => render(), { db, doc, setDoc, updateDoc, deleteDoc, getDocs, collection, query, where, D: () => D, stu, active, TNAME, testData, saveTest: t => saveTest(t), reData, curOf: s => (s ? defaultsFor(s, '수학').course : ''), evKind: e => evKind(e), today: () => off(0), CUR, BY_SUBJ, bankTok, bankLoadKey, toast: m => toast(m) });
// 폰(640px 이하)에서 목록 표를 줄마다 카드로: 칸 이름(머리글)을 data-l로 붙여 CSS가 '이름: 값'으로 보여 줘요. 출석부·정산처럼 칸이 격자인 표는 그대로 옆으로 밀기
function stackTables() {
  // 정산·학생명부 표: No·이름 칸을 왼쪽에 고정 (옆으로 밀어도 이름이 보이게) — 이름 칸 위치 = No 칸 너비
  app.querySelectorAll('main table.fin').forEach(t => { const c = t.rows[0] && t.rows[0].cells[0]; if (!c) return; const w = c.offsetWidth; [...t.rows].forEach(r => { if (r.cells[1] && (r.cells[0].colSpan || 1) === 1) r.cells[1].style.left = w + 'px'; }); });
  app.querySelectorAll('main table').forEach(t => {
    if (!t.tHead || t.matches('.att,.log,.fin,.mealt,.mealh,.kv') || t.querySelector('#schAllCk')) return;
    const lab = []; [...t.tHead.rows[0].cells].forEach(h => { for (let k = 0; k < (h.colSpan || 1); k++) lab.push(h.innerText.trim()); });
    t.classList.add('stk');
    [...t.tBodies].forEach(b => [...b.rows].forEach(r => { let i = 0; [...r.cells].forEach(c => { c.dataset.l = c.colSpan > 1 ? '' : (lab[i] || ''); i += c.colSpan || 1; }); }));
  });
}
// 화면을 그릴 때의 원래 값 (input은 value 속성, select는 selected로 그려진 항목) — 사용자가 손댄 칸인지 가릴 때 써요
const defVal = el => el.tagName === 'SELECT' ? (([...el.options].find(o => o.defaultSelected) || el.options[0] || {}).value ?? '') : el.defaultValue;
function render() {
  const keep = {}; let focusId = null;
  // 학생명부(data-rs)·재학 학교(sc_) 칸은 손대지 않았으면(o) 되살리지 않아요 → 다른 기기에서 바꾼 값(퇴원 등)이 바로 보이고, 옛 값으로 다시 저장되지 않음
  app.querySelectorAll('input[id],textarea[id],select[id]').forEach(el => { keep[el.id] = el.type === 'checkbox' ? { c: el.checked } : { v: el.value }; if (el.dataset.rs !== undefined || el.id.startsWith('sc_')) keep[el.id].o = el.value === defVal(el); });
  const hw = {}; app.querySelectorAll('input[name=hwS],input[name=schCk]').forEach(el => hw[el.value] = el.checked);
  V.keep = keep;
  const cd0 = (() => { try { return curDay(); } catch (e) { return ''; } })(); const dayCh = V._cd !== cd0; V._cd = cd0; if (dayCh && V.tf && V.tf.v) delete V.tf.v.tD;
  const ROWK = ['eN', 'eW', 'eM', 'rN', 'rW', 'rM', 'hwW', 'hwC', 'hwRc']; const rowKey = el => { const p = el && el.closest('tr,li,.row,form'); const b = p && p.querySelector('[data-id]'); return b ? b.dataset.id : ''; };
  ROWK.forEach(i => { if (keep[i]) keep[i].rk = rowKey(document.getElementById(i)); });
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
  stackTables();
  Object.entries(keep).forEach(([id, k]) => { const el = document.getElementById(id); if (!el || el.disabled || k.o || id.startsWith('fn_') || id === 'dashD' || id === 'exSel' || (id === 'tD' && dayCh) || (ROWK.includes(id) && k.rk !== rowKey(el))) return; if ('c' in k) { if (id !== 'autoN' && id !== 'hwLateN' && id !== 'lateN') el.checked = k.c; } else { el.value = k.v; if (el.tagName === 'SELECT' && el.selectedIndex < 0 && el.options.length) el.selectedIndex = 0; } });
  if (document.querySelector('.cps,.wbar')) logPaint();
  app.querySelectorAll('input[name=hwS],input[name=schCk]').forEach(el => { if (el.value in hw) el.checked = hw[el.value]; });
  { const lf = document.getElementById('leadF'); if (lf && V.modal === 'lead' && !V.editId) window.__leadV(lf); }
  if (focusId) { const el = document.getElementById(focusId); if (el) { el.focus(); if (focusId.startsWith('fn_') && el.type === 'text' && el.setSelectionRange) { try { el.setSelectionRange(el.value.length, el.value.length); } catch (e) { } } } }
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
let finRT = null; const actBusy = {}; let subBusy = 0;
let rT = null; const sr = () => { if (rT) return; rT = requestAnimationFrame(() => { rT = null; render(); }); };
let tt; const toast = m => { V.toast = m; clearTimeout(tt); tt = setTimeout(() => { V.toast = ''; render(); }, 3000); render(); };
const fail = (e, m) => { console.error(e); toast(m || errMsg(e) || '저장하지 못했어요. 인터넷 연결을 확인해 주세요.'); };
// 버튼 처리 중 실패를 아무도 안 잡으면(조용히 묻힘) 화면에 알려요 — 저장·권한·연결 오류만, 5초에 한 번
let lastErrToast = 0;
const errMsg = e => { const c = (e && e.code) || ''; return c.includes('permission-denied') ? '권한이 없어 저장하지 못했어요. 다시 로그인해 보세요.' : c.includes('unavailable') || c.includes('network') || (e && e.name === 'TypeError' && /fetch/i.test(e.message || '')) ? '인터넷 연결이 불안정해 처리하지 못했어요. 다시 해 주세요.' : c ? '처리하지 못했어요 (' + c + '). 다시 해 주세요.' : ''; };
addEventListener('unhandledrejection', ev => { const m = errMsg(ev.reason); if (m && Date.now() - lastErrToast > 5000) { lastErrToast = Date.now(); toast(m); } });

/* ---------- 데이터 ---------- */
let unsubs = [];
// 하원 누락 알림: 1분마다 확인 (태블릿·폰과 겹쳐도 한 번만 가요) · 등원 확인은 자동 발송 안 함(대시보드 ⏰)
// 예전 버전 기기(태블릿·폰)가 아직 자동으로 보내지 않게 원장님 기기가 설정을 꺼 둠 (예전 코드는 lateAlert===false면 안 보냄)
// 늦은 학생 목록이 바뀌면(30분 넘는 순간) 대시보드 다시 그리기
setInterval(() => { if (V.page !== 'dash' || !D.attLoaded) return; const sg = lateNow(off(0)).map(x => x.s.id).join(','); if (sg !== V.lateSig) { V.lateSig = sg; render(); } }, 60000);
setInterval(() => { if (isOwnerMe() && D.cfg && D.cfg.lateAlert !== false && !V.lateOffing) { V.lateOffing = true; updateDoc(doc(db, 'config', 'main'), { lateAlert: false }).catch(() => { }).finally(() => { V.lateOffing = false; }); } }, 60000);
setInterval(() => { if (!D.attLoaded || !D.students.length || !D.sched) return; const day = off(0);
  runAlerts(db, { day, nowHm: hm(), students: active(), att: D.att[day] || {}, sched: D.sched, absSids: new Set(D.abs.filter(x => x.date === day).map(x => x.sid)), offDay: D.exams.some(e => evKind(e) === 'off' && onDay(e, day)), cfg: D.cfg }, 'pc', {
    late: async (s, u, tx) => { push([s.id + '|parent'], tx, { tag: 'late' }); await sysP(s.id, tx).catch(() => { }); },
    noout: async (l, tx) => { push(['teacher'], tx, { tag: 'noout' }); } }); }, 60000);
// 저녁 식사 알림 날짜 동기화: 30초마다 확인, 바뀌었을 때만 서버로 (원장님 화면)
setInterval(() => { if (isOwnerMe() && D.finLoaded && D.students.length) syncDinner(db, auth, dinnerDays(), nextWeekdays(TODAY, 14)); }, 30000);
let schedT = null; const schedSoon = () => { clearTimeout(schedT); schedT = setTimeout(() => syncSched(db, { students: D.students, fin: isOwnerMe() ? D.fin : null, extra: D.extra, sched: D.sched, owner: isOwnerMe() && !!D.finLoaded, today: TODAY, att: D.attLoaded ? D.att : null, sinfo: D.sinfoLoaded ? D.sinfo : null }), 1500); };
// 출결 태블릿 번호 입력용: 학생별 휴대폰 뒤 4자리(학생 번호, 없으면 부모님 번호)를 students.p4에 맞춰 둠 (원장님 기기만)
let p4T = null; const p4Soon = () => { if (!isOwnerMe()) return; clearTimeout(p4T); p4T = setTimeout(syncP4, 2000); };
const p4Of = sid => { const ms = (D.members || []).filter(m => m.sid === sid && m.phone); const st = ms.filter(m => m.rel === 'student'); const use = st.length ? st : ms.filter(m => m.rel === 'mother' || m.rel === 'father'); return [...new Set(use.map(m => String(m.phone).replace(/\D/g, '').slice(-4)).filter(x => x.length === 4))].sort(); };
async function syncP4() {
  if (!isOwnerMe() || !D.students.length || !D.membersLoaded) return;
  for (const st of D.students) { if (st.left) continue; const want = p4Of(st.id); if (JSON.stringify(want) !== JSON.stringify(st.p4 || [])) await updateDoc(doc(db, 'students', st.id), { p4: want }).catch(e => console.warn('p4', e)); }
  // 퇴원생 가족 연결 끊기: [퇴원] 버튼 말고 학생명부 표·엑셀로 '퇴원'이 된 경우도 같이 처리
  const cut = D.members.filter(m => m.st !== 'none' && m.st !== 'block' && (stu(m.sid) || {}).left);
  if (cut.length) { const b = writeBatch(db); cut.forEach(m => { b.update(doc(db, 'members', m.id), { st: 'block' }); if (m.uid) b.set(doc(db, 'users', m.uid), { sids: arrayRemove(m.sid), ths: arrayRemove(...thsOf(m.sid, m.rel)) }, { merge: true }); }); await b.commit().catch(e => console.warn('leftCut', e)); }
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
  L(collection(db, 'sched'), s => { D.sched = Object.fromEntries(s.docs.map(d => [d.id, d.data()])); schedSoon(); if (!isOwnerMe()) sr(); });
  L(query(collection(db, 'extra'), where('date', '>=', off(-400))), s => { D.extra = {}; s.docs.forEach(d => { D.extra[d.id] = d.data(); }); schedSoon(); sr(); });
  L(collection(db, 'leads'), s => { D.leads = docs(s); sr(); });
  if (isOwnerMe()) L(collection(db, 'kiosk'), s => { D.kiosk = docs(s).sort((a, b) => (b.ts || 0) - (a.ts || 0)); sr(); });
  L(collection(db, 'forms'), s => { D.forms = {}; s.docs.forEach(d => { D.forms[d.id] = d.data(); }); sr(); adoptRemote(); });
  if (isOwnerMe()) L(collection(db, 'apply'), s => { D.apply = docs(s).filter(x => x.st === 'new').sort((a, b) => ((a.ts && a.ts.seconds) || 0) - ((b.ts && b.ts.seconds) || 0)); sr(); });
  if (isOwnerMe()) L(collection(db, 'sinfo'), s => { D.sinfo = {}; s.docs.forEach(d => { D.sinfo[d.id] = d.data(); }); D.sinfoLoaded = true; schedSoon(); sr(); });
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
// 하원 때 함께 보내는 평가 결과 = 저장할 때 '하원할 때 함께'로 미뤄 둔 것만: 그날(새벽 3시 기준) 등원 시각 이후에 저장한 평가 (r: 그 학생의 그날 출결 기록)
// 등원 전에 넣은 평가·나중에 지난 날짜로 넣은 평가는 저장할 때 바로 보냈으니 다시 보내지 않아요 (tests 문서에 '보냄' 표시를 둘 수 없어 시각으로 가려요)
const inTs = (d, at) => { const [h, m] = String(at).split(':').map(Number); const x = new Date(d + 'T00:00'); if (h < DAY_CUT) x.setDate(x.getDate() + 1); x.setHours(h || 0, m || 0, 0, 0); return x.getTime(); };
const dueTests = (sid, d, r) => { if (!r || r.st === '결석') return []; const t0 = r.at ? inTs(d, r.at) : 0; return D.tests.filter(x => x.sid === sid && x.date === d && (x.ts || 0) >= t0 && (!x.ts || ds(new Date(x.ts - DAY_CUT * 36e5)) === d)); };
const outTests = (sid, d, r, nm) => { const tn = testsNotice(dueTests(sid, d, r), nm, D.tests); return d === off(0) ? tn : tn.replace(' 오늘 평가 결과예요', ' ' + fmtD(d) + ' 평가 결과예요'); };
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
  const bk = a + '|' + (id || '') + '|' + (v || ''); if (actBusy[bk] > Date.now()) return; actBusy[bk] = Date.now() + 8000;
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
    if (a === 'finNew') { if (!D.finLoaded) return toast('정산을 불러오는 중이에요. 잠시 후 다시 눌러 주세요'); const m = finNewMonth(); if (D.fin[m.ym]) return toast(ymLabel(m.ym) + '은(는) 이미 있어요'); V.ym = m.ym; V.finEdit = m; finTouch(); return toast(ymLabel(m.ym) + ' 정산을 만들었어요 (지난달 학생·원비 복사, 식대는 비움)'); }
    if (a === 'finDel') { const m = finCur(); if (!m) return; const r = m.rows[+v]; if (r && (r.name || r.price) && !confirm((r.name || (+v + 1) + '번 줄') + ' 줄을 삭제할까요? (그 학생 식대 표시도 함께 지워져요)')) return; m.rows.splice(+v, 1); if (r && r.name && m.meals) delete m.meals[r.name]; finTouch(); return render(); }
    if (a === 'finPull') { const m = finCur(); if (!m) return; const [y0, m0] = m.ym.split('-').map(Number); const pk = m0 === 1 ? (y0 - 1) + '-12' : y0 + '-' + String(m0 - 1).padStart(2, '0'); const pm = D.fin[pk]; if (!pm) return toast('지난달 정산이 없어요');
      if (!confirm(ymLabel(m.ym) + ' 정산의 과정·요일·정가·할인을 ' + ymLabel(pk) + ' 것으로 다시 맞출까요?\n(납부 체크·교재비·메모는 그대로 둬요)')) return; let n = 0;
      (m.rows || []).forEach(r => { const p = (pm.rows || []).find(x => (r.sid && x.sid === r.sid) || (!r.sid && x.name === r.name)); if (!p) return; const b4 = JSON.stringify([r.course, r.d, r.price, r.disc, !!r.sib, !!r.lng]); r.course = p.course || ''; r.d = [...(p.d || [0, 0, 0, 0, 0, 0])]; r.price = p.price ?? ''; r.disc = p.disc ?? ''; r.sib = !!p.sib; r.lng = !!p.lng; if (b4 !== JSON.stringify([r.course, r.d, r.price, r.disc, !!r.sib, !!r.lng])) n++; });
      if (!n) return toast('지난달과 다른 줄이 없어요'); finTouch(); return toast(n + '명 줄을 지난달 것으로 맞췄어요'); }
    if (a === 'finDelMonth') { const m = finCur(); if (!m || !confirm(ymLabel(m.ym) + ' 정산을 통째로 삭제할까요? 되돌릴 수 없어요.')) return; clearTimeout(finT); V.finDirty = false; await deleteDoc(doc(db, 'fin', 'm_' + m.ym)); V.ym = null; V.finEdit = null; return toast('삭제했어요'); }
    if (a === 'meal') { const m = finCur(); if (!m) return; const i = v.lastIndexOf('|'); const k = v.slice(0, i), d = +v.slice(i + 1); m.meals = m.meals || {}; const l = m.meals[k] || (m.meals[k] = []); const j = l.indexOf(d); if (j >= 0) l.splice(j, 1); else { l.push(d); l.sort((x, y) => x - y); } finTouch(); return render(); }
    if (a === 'mealAtt') { const m = finCur(); if (!m) return; if (!confirm('이 달에 등원한 날을 식대 출석표에 모두 채울까요?\n토요일이나 늦게 온 날도 들어가니, 채운 뒤 안 먹은 날은 눌러서 빼 주세요.')) return; m.meals = m.meals || {}; let n = 0; const nd = daysIn(m.ym);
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
    if (a === 'lateSend') { const s = stu(id); if (!s) return; const ps = D.members.filter(m => m.sid === id && m.rel !== 'student' && m.st === 'ok').map(m => REL[m.rel]); const tx = lateTxt(s, v);
      if (!confirm(s.name + ' 학생 부모님께 등원 확인을 보낼까요?\n\n받는 분: ' + (ps.length ? ps.join('·') : '앱에 가입한 부모님이 아직 없어요 (가입하면 대화에서 볼 수 있어요)') + '\n\n' + tx)) return;
      await sysP(id, tx); push([id + '|parent'], tx, { title: '등원 확인', tag: 'late' }); return toast(s.name + ' 부모님께 등원 확인을 보냈어요'); }
    if (a === 'noshow') { const s = stu(id); if (!s) return; const ps = D.members.filter(m => m.sid === id && m.rel !== 'student' && m.st === 'ok').map(m => REL[m.rel]); const tx = noshowTxt(s);
      if (!confirm(s.name + ' 학생 학부모님께 미등원 안내를 보낼까요?\n\n받는 분: ' + (ps.length ? ps.join('·') : '앱에 가입한 부모님이 아직 없어요 (가입하면 대화에서 볼 수 있어요)') + '\n\n' + tx)) return;
      await sysP(id, tx); push([id + '|parent'], tx, { title: '미등원 안내', tag: 'ns' + id }); return toast(s.name + ' 학부모님께 미등원 안내를 보냈어요'); }
    if (a === 'chatDel') { const pr = PREL.includes(V.chat.split('|')[1]); const l = fthread(V.chat).filter(m => m.id && !(pr && /\|parent$/.test(m.th))); if (!l.length || !confirm('이 대화 전체(' + l.length + '개)를 삭제할까요?\n학생·학부모님 화면에서도 모두 사라지고 되돌릴 수 없어요.')) return; for (let i = 0; i < l.length; i += 400) { const b = writeBatch(db); l.slice(i, i + 400).forEach(m => b.delete(doc(db, 'msgs', m.id))); await b.commit(); } { const ks = l.flatMap(m => (m.files || []).map(x => x.k)); if (ks.length) deleteFiles(auth, ks); } V.chat = null; V.mFiles = []; return toast('대화를 삭제했어요'); }
    if (a === 'apCopy') { try { await navigator.clipboard.writeText(joinText()); toast('입학 안내 문구와 신청 링크를 복사했어요 · 카톡이나 문자에 붙여넣으세요'); } catch (e) { toast('복사하지 못했어요. 미리보기의 문구를 직접 복사해 주세요'); } return; }
    if (a === 'apDel') { const x = D.apply.find(y => y.id === id); if (!x || !confirm(x.name + ' 학생 신청서를 삭제할까요?')) return; await deleteDoc(doc(db, 'apply', id)); return toast('신청서를 삭제했어요'); }
    if (a === 'apOk') { const x = D.apply.find(y => y.id === id); if (!x) return; if (D.students.some(s => s.name === x.name) && !confirm('이미 ' + x.name + ' 학생이 있어요. 그래도 새로 등록할까요?')) return;
      const r = await approveApply(x); V.page = 'students'; V.modal = 'invite'; V.inviteSids = [r.sid]; V.invQR = null; render(); return toast(x.name + ' 등록 완료' + (r.auto ? ' · 형제 부모님 계정에 자동 연결' : '') + ' · 설치 안내 문자를 보내 주세요'); }
    if (a === 'showLeft') { V.showLeft = !V.showLeft; return render(); }
    if (a === 'stuV') { V.stuV = v; return render(); }
    if (a === 'schM') { if (+v === 0) V.schM = null; else { const [y, m] = (V.schM || TODAY.slice(0, 7)).split('-').map(Number); const d = new Date(y, m - 1 + +v, 1); V.schM = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); } return render(); }
    if (a === 'exK') { V.exK = v; return render(); }
    if (a === 'modal') { V.modal = v; V.editId = id || null; V.bulk = null; V.sibOf = null; return render(); }
    if (a === 'leadSib') { V.modal = 'lead'; V.editId = null; V.sibOf = id; return render(); } // 👥 형제·쌍둥이 추가
    if (a === 'invite') { V.modal = 'invite'; V.inviteSids = [id]; V.invQR = null; return render(); }
    if (a === 'invQR') { V.invQR = V.invQR === id ? null : id; return render(); }
    if (a === 'invKakao') { const m = D.members.find(x => x.id === id); if (m) kakaoInvite(m); return; }
    if (a === 'invCopy') { const m = D.members.find(x => x.id === id); try { await navigator.clipboard.writeText(inviteText(m)); toast('문구를 복사했어요. 카톡·문자에 붙여넣으세요'); } catch (e) { toast('복사하지 못했어요'); } return; }
    if (a === 'close') { if (el.tagName !== 'BUTTON' && modalDirty() && !confirm('적던 내용이 사라져요. 닫을까요?')) return; V.modal = null; V.editId = null; V.bulk = null; return render(); }
    if (a === 'calM') { let [y, m] = V.calM.split('-').map(Number); m += +v; if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; } V.calM = y + '-' + pad(m); return render(); }
    if (a === 'hideTh') { await setDoc(doc(db, 'config', 'hid'), { [v]: now() }, { merge: true }); if (V.chat === v) V.chat = null; render(); return toast('목록에서 닫았어요 · [+ 새 대화 시작]에서 다시 열 수 있어요'); }
    if (a === 'open') { const [sd, rr] = v.split('|'); V.chat = rr !== 'student' ? famRoom(sd, rr) : v; V.mFiles = []; markRead(V.chat); return render(); }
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
    if (a === 'memMore') { V.memMore = V.memMore === id ? null : id; return render(); }
    if (a === 'dashHwAll') { V.dashHwAll = !V.dashHwAll; return render(); }
    if (a === 'leadMore') { V.leadMore = V.leadMore === id ? null : id; return render(); }
    if (a === 'leadNoshow') { const l = D.leads.find(x => x.id === id); if (!l) return;
      if (V.confirmNoshow !== id) { V.confirmNoshow = id; render(); setTimeout(() => { if (V.confirmNoshow === id) { V.confirmNoshow = null; render(); } }, 4000); return; }
      V.confirmNoshow = null; await updateDoc(doc(db, 'leads', id), { st: 'lost', noshow: true, fresh: false, up: TODAY });
      if (l.tok && D.forms[l.tok] && D.forms[l.tok].st === 'open') await updateDoc(doc(db, 'forms', l.tok), { st: 'closed', up: Date.now() }).catch(() => { });
      return toast(l.name + ' · 노쇼·취소로 정리했어요 (등록률에서 빠져요 · [등록 안 함·노쇼] 탭에서 [다시 진행])'); }
    if (a === 'leadReopen') { const l = D.leads.find(x => x.id === id); if (l && l.noshow) { await updateDoc(doc(db, 'leads', id), { st: leadHasResult(l) ? 'done' : 'booked', noshow: false, up: TODAY }); return toast(l.name + ' · 다시 예약 중으로 옮겼어요 · 날짜는 [기록]에서 고쳐요'); } }
    if (a === 'leadLost' || a === 'leadReopen') { const l = D.leads.find(x => x.id === id); if (!l) return; await updateDoc(doc(db, 'leads', id), { st: a === 'leadLost' ? 'lost' : 'done', up: TODAY }); if (a === 'leadLost' && l.tok && D.forms[l.tok] && D.forms[l.tok].st === 'open') await updateDoc(doc(db, 'forms', l.tok), { st: 'closed', up: Date.now() }).catch(() => { }); return toast(l.name + (a === 'leadLost' ? ' · 등록 안 함으로 정리했어요' : ' · 다시 진행 중으로 옮겼어요')); }
    if (a === 'leadDel') { if (!isOwnerMe()) return toast('삭제는 원장님만 할 수 있어요'); { const l0 = D.leads.find(x => x.id === id); const why = l0 && leadDelWhen(l0); if (why) return toast(why); } if (V.confirmLeadDel !== id) { V.confirmLeadDel = id; render(); setTimeout(() => { if (V.confirmLeadDel === id) { V.confirmLeadDel = null; render(); } }, 4000); return; } V.confirmLeadDel = null; { const l = D.leads.find(x => x.id === id); if (l && l.tok && l.st !== 'enrolled') await deleteDoc(doc(db, 'forms', l.tok)).catch(() => { }); if (l && l.share) await deleteDoc(doc(db, 'shares', l.share)).catch(() => { }); if (l && l.sharePend && l.sharePend !== l.share) await deleteDoc(doc(db, 'shares', l.sharePend)).catch(() => { }); } await deleteDoc(doc(db, 'leads', id)); V.modal = null; V.editId = null; render(); return toast('진단 기록을 삭제했어요'); }
    if (a === 'mealT') { const k = el.dataset.k; if (V.mealNo.has(k)) V.mealNo.delete(k); else V.mealNo.add(k); return render(); }
    if (a === 'mealSave') { const day = curDay(); V.mealBusy = true; render(); try { const n = await saveMeal(db, day, mealPeople(D.students, D.att[day] || {}), V.mealNo); toast(fmtD(day) + ' 저녁 식대 ' + n + '명 저장했어요 · 고칠 땐 정산 › 식대 출석표에서'); } catch (e) { fail(e); } V.mealBusy = false; return render(); }
    // 등원 처리·하원 (자습하러 온 학생 등): 등·하원 알림만. 수업 기록이 있으면 하원은 평소처럼(수업 내용·평가 결과 함께)
    if (a === 'fIn') { const d = off(0); if ((D.att[d] || {})[id]) return toast('이미 출결 기록이 있어요'); const t = hm(); const nm = (stu(id) || {}).name || '';
      await setDoc(doc(db, 'att', d + '_' + id), { sid: id, date: d, st: '출석', at: t, by: 'admin', logged: D.logs.some(l => l.sid === id && l.date === d), forced: true });
      const q = D.req.find(x => x.sid === id && x.st === 'pending' && x.date === d); if (q) await updateDoc(doc(db, 'reqs', q.id), { st: 'ok' });
      const on = !(D.cfg && D.cfg.autoNotify === false); if (on) { const tx = '[등원 알림] ' + nm + ' 학생이 ' + t + '에 등원했습니다.'; push([id + '|parent'], tx); await sysP(id, tx).catch(() => { }); }
      return toast(nm + ' 등원 처리 ' + t + (on ? ' · 등원 알림 발송' : '')); }
    if (a === 'fOut') { const d = off(0); const r = (D.att[d] || {})[id]; if (!r || r.st === '결석' || r.out) return; const nm = (stu(id) || {}).name || '';
      if (D.logs.some(l => l.sid === id && l.date === d)) { el.dataset.v = d; a = 'outNow'; }
      else { const t = hm(); await updateDoc(doc(db, 'att', d + '_' + id), { out: t, self: true });
        const on = !(D.cfg && D.cfg.autoNotify === false); if (on) { const tx = '[하원 알림] ' + nm + ' 학생이 ' + lateLabel(t) + '에 하원했습니다.'; push([id + '|parent'], tx); await sysP(id, tx).catch(() => { }); }
        const tn = on ? outTests(id, d, r, nm) : ''; if (tn) { push([id + '|parent'], tn); await sysP(id, tn).catch(() => { }); } // 등원 뒤에 넣어 '하원할 때 함께'로 미뤄 둔 평가 결과
        return toast(nm + ' 자습 하원 ' + t + (on ? (tn ? ' · 하원 알림·평가 결과 알림 발송' : ' · 하원 알림만 발송') : '') + ' · 수업 기록 목록에서 빠져요'); } }
    if (a === 'outNow') { const d = el.dataset.v; const r0 = (D.att[d] || {})[id]; let t = d === off(0) ? hm() : prompt('하원 시각 (예: 22:00)', '22:00'); if (!t) return; t = t.trim(); if (!/^\d{1,2}:\d\d$/.test(t)) return toast('시각을 22:00 처럼 적어 주세요'); t = t.padStart(5, '0'); await updateDoc(doc(db, 'att', d + '_' + id), { out: t }); const nm = (stu(id) || {}).name || ''; const on = !(D.cfg && D.cfg.autoNotify === false);
      // 학생 앱·출결 태블릿에서 하원한 것과 똑같이: 하원 알림(+오늘 수업 내용) → 평가 결과 순서 · 지난 날짜를 나중에 채울 땐 '하원했습니다' 알림은 안 보내요
      let ho = false; if (on && d === off(0)) { const sm = lessonSummary(D.logs.filter(l => l.sid === id && l.date === d && l.sh)); const hx = '[하원 알림] ' + nm + ' 학생이 ' + lateLabel(t) + '에 하원했습니다.' + (sm ? '\n' + sm : ''); push([id + '|parent'], hx); await sysP(id, hx).catch(() => { }); ho = true; }
      const tn = on ? outTests(id, d, r0, nm) : ''; if (tn) { push([id + '|parent'], tn); await sysP(id, tn).catch(() => { }); } return toast(nm + ' 하원 처리했어요 (' + t + ')' + (ho ? ' · 하원 알림' : '') + (tn ? (ho ? '·' : ' · ') + '평가 결과 알림' : '')); }
    if (a === 'leadClean') { if (!isOwnerMe()) return toast('원장님만 할 수 있어요'); const old = D.leads.filter(leadExpired); if (!old.length || !confirm('등록하지 않고 1년이 지난 진단 기록 ' + old.length + '건을 영구 삭제할까요?')) return; const b = writeBatch(db); old.forEach(l => { b.delete(doc(db, 'leads', l.id)); if (l.tok) b.delete(doc(db, 'forms', l.tok)); if (l.share) b.delete(doc(db, 'shares', l.share)); if (l.sharePend && l.sharePend !== l.share) b.delete(doc(db, 'shares', l.sharePend)); }); await b.commit(); return toast(old.length + '건을 정리했어요'); }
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
      if (!confirm(paid ? l.name + ' 학생 첫 달 원비 납부를 확인했나요?\n\n확인을 누르면 입학신청서 내용으로 학생 등록 · 앱 연결 번호 · 학생명부 · ' + (st => st ? (+st.slice(5, 7)) + '월 정산(첫 등원 ' + (+st.slice(5, 7)) + '/' + (+st.slice(8)) + ')' : (+TODAY.slice(5, 7)) + '월 정산(입학 희망일이 비었거나 지난 날짜라 오늘 기준)')((s0 => /^\d{4}-\d\d-\d\d$/.test(s0) && s0 > TODAY ? s0 : '')(((formOf(l) || {}).apply || {}).start || '')) + '에 원비 납부 ✓가 한 번에 처리돼요.' : l.name + ' 학생을 ' + (formOf(l) && formOf(l).apply ? '결제 확인 없이 ' : '') + '등록할까요? 학생·앱 연결 번호·학생명부(진단 결과 메모 포함)·이번 달 정산 줄이 만들어져요.')) return;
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
    if (a === 'exAdd' || a === 'exRm') { const day = V.dashD || dashDefault(); const sid = a === 'exAdd' ? (document.getElementById('exSel') || {}).value : id; if (!sid) return toast('보충 올 학생을 골라 주세요'); await setDoc(doc(db, 'extra', day), { date: day, sids: a === 'exAdd' ? arrayUnion(sid) : arrayRemove(sid) }, { merge: true }); return toast((stu(sid) || {}).name + (a === 'exAdd' ? ' 보충 추가 (' + fmtD(day) + ')' : ' 보충 취소')); }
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
      if (!sid) return toast('학생을 골라 주세요'); if (!A) return toast('시작 날짜를 골라 주세요'); if (B < A) return toast('끝 날짜가 시작보다 빨라요');
      if (sid === '__off') { // 교습소 전체 휴무 → 일정(kind off)으로 저장, 모든 가족에게 휴무 안내 (일정 등록의 '교습소 휴무'와 같음)
        if (A < TODAY) return toast('지난 날짜는 휴무로 등록할 수 없어요');
        if (!confirm('교습소 전체 휴무로 등록할까요?\n\n' + fmtD(A) + (B !== A ? ' ~ ' + fmtD(B) : '') + '\n재원생 ' + active().length + '명 가족 모두에게 휴무 알림이 가요.')) return;
        const title = R || '교습소 휴무'; await addDoc(collection(db, 'exams'), { kind: 'off', school: '', title, start: A, end: B, memo: '', ts: now() });
        const kids = active(); const body = title + ' · ' + fmtD(A) + (B !== A ? ' ~ ' + fmtD(B) : '');
        if (kids.length) push(kids.flatMap(x => [x.id + '|student', x.id + '|parent']), body, { title: '교습소 휴무 안내', tag: 'exam' });
        const nr0 = document.getElementById('nvR'); if (nr0) nr0.value = ''; const ns0 = document.getElementById('nvS'); if (ns0) ns0.value = '';
        return toast('교습소 휴무 등록 · ' + kids.length + '명 가족에게 알림'); }
      if (!R) return toast('사유를 적어 주세요');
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
    if (a === 'logAdd' && logCount(id) >= 8) return toast('단원·과목은 한 학생에 8개까지 넣을 수 있어요');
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
    if (a === 'delLog') { if (V.delArm !== 'l' + id) { V.delArm = 'l' + id; setTimeout(() => { if (V.delArm === 'l' + id) V.delArm = null; }, 4000); return toast('한 번 더 누르면 기록을 삭제해요'); } V.delArm = null; await deleteDoc(doc(db, 'logs', id)); return toast('기록을 삭제했어요'); }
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
    if (a === 'hwDel') { if (V.delArm !== 'h' + id) { V.delArm = 'h' + id; setTimeout(() => { if (V.delArm === 'h' + id) V.delArm = null; }, 4000); return toast('한 번 더 누르면 숙제를 삭제해요'); } V.delArm = null; const h = D.hw.find(x => x.id === id); await deleteDoc(doc(db, 'hw', id)); if (h && (h.photos || []).length) clearHwPhotos(auth, id); return toast('숙제를 삭제했어요'); }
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
  } catch (err) { fail(err, err.message && !err.code ? err.message : undefined); } finally { delete actBusy[bk]; }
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
  if (e.target.dataset && e.target.dataset.fi !== undefined) { finField(e.target); clearTimeout(finRT); finRT = setTimeout(render, 220); return; }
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
  if (f !== 'sendF') { if (subBusy > Date.now()) return; subBusy = Date.now() + 8000; }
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
    if (f === 'leadQF') { // ⚡ 테스트 결과만 적고 바로 보고서
      const l = D.leads.find(x => x.id === V.editId); if (!l) return;
      const goWin = e.submitter && e.submitter.dataset.go ? window.open('about:blank', '_blank') : null;
      const rec = { date: g('ldD') || TODAY, school: g('ldS').trim(), level: g('ldLv').trim(), rec: g('ldRec').trim(), strong: g('ldStr').trim(), weak: g('ldWk').trim(), course: g('ldCo').trim(), score: g('ldSc').trim(), pts: g('ldPts').trim(), mins: g('ldMin').trim(), logic: LOGIC.filter((x, i) => (document.getElementById('ldLg' + i) || {}).checked), stuck: g('ldStk'), sum: g('ldSum').trim(), book: g('ldBk').trim(), fix: g('ldFix').trim(), talk: g('ldTalk').trim(), memo: g('ldM').trim(), react: g('ldRe'), next: g('ldNx'), quick: true, fresh: false, noshow: false, up: TODAY };
      const nm = g('ldN').trim(), pM = digits(g('p_ldM')), pF = digits(g('p_ldF')); // 이름·학부모 번호도 여기서 고쳐요
      if (!nm) { if (goWin) goWin.close(); return toast('학생 이름을 적어 주세요'); }
      if ([pM, pF].some(p => p && !/^01\d{8,9}$/.test(p))) { if (goWin) goWin.close(); return toast('휴대폰 번호를 확인해 주세요'); }
      Object.assign(rec, { name: nm, grade: g('ldG') || l.grade || '', pMother: pM, pFather: pF });
      const fq = formOf(l); // 설문만 하고 테스트 안 본 상담도: 소견·상담 이야기 중 하나 또는 설문 답이 있으면 저장
      if (!leadHasResult(rec) && !rec.talk && !(fq && (fq.parent || fq.student))) { if (goWin) goWin.close(); return toast('테스트 결과나 상담 분석(강점·보완·종합 소견) 중 하나 이상 적어 주세요'); }
      if (l.st === 'booked' || l.st === 'lost') rec.st = 'done';
      try { await updateDoc(doc(db, 'leads', l.id), rec); } catch (er) { if (goWin) goWin.close(); throw er; }
      V.modal = null; V.editId = null; render();
      if (goWin) { goWin.location.href = './brief.html?id=' + l.id + '&send=1'; return toast('저장했어요 · 열린 보고서 화면 위쪽 [💬 문자로 보내기]를 누르세요'); }
      return toast(l.name + ' 상담 결과를 저장했어요 · 카드의 [📊 분석 결과 보내기]로 언제든 보낼 수 있어요');
    }
    if (f === 'leadF') {
      const goWin = !V.editId && e.submitter && e.submitter.dataset.go ? window.open('about:blank', '_blank') : null;
      const name = g('ldN').trim(); if (!name) return toast('학생 이름을 적어 주세요');
      const ph = id => digits(g(id)); const pM = ph('p_ldM'), pF = ph('p_ldF'), pS = ph('p_ldP');
      if ([pM, pF, pS].some(p => p && !/^01\d{8,9}$/.test(p))) return toast('휴대폰 번호를 확인해 주세요');
      const rec = { name, grade: g('ldG'), school: g('ldS').trim(), src: g('ldSrc'), pMother: pM, pFather: pF, pStudent: pS, date: g('ldD'), time: g('ldT'), level: g('ldLv').trim(), rec: g('ldRec').trim(), strong: g('ldStr').trim(), weak: g('ldWk').trim(), course: g('ldCo').trim(), score: g('ldSc').trim(), pts: g('ldPts').trim(), mins: g('ldMin').trim(), logic: LOGIC.filter((x, i) => (document.getElementById('ldLg' + i) || {}).checked), stuck: g('ldStk'), sum: g('ldSum').trim(), book: g('ldBk').trim(), fix: g('ldFix').trim(), talk: g('ldTalk').trim(), memo: g('ldM').trim(), react: g('ldRe'), next: g('ldNx'), up: TODAY };
      rec.fresh = false; let st = g('ldSt') || 'booked'; if (st === 'booked' && (rec.level || rec.weak || rec.strong || rec.rec || rec.react || rec.pts || rec.sum)) st = 'done'; rec.st = st;
      if (V.editId) { const l0 = D.leads.find(x => x.id === V.editId); rec.noshow = st === 'lost' && !!(l0 && l0.noshow); }
      if (V.editId) await updateDoc(doc(db, 'leads', V.editId), rec);
      else { const quick = !!(e.submitter && e.submitter.dataset.quick);
        if (quick ? !pM : !pM || !pS) { if (goWin) goWin.close(); return toast(quick ? '어머님 번호를 적어 주세요' : '어머님 번호와 학생 번호를 적어 주세요'); }
        const keep = ['name', 'grade', 'src', 'pMother', 'pStudent', 'date', 'time', 'st', 'up']; const r0 = Object.fromEntries(keep.map(k => [k, rec[k] ?? ''])); r0.st = 'booked';
        const sb = V.sibOf && D.leads.find(x => x.id === V.sibOf); if (sb) { r0.sib = sb.id; if (sb.school) r0.school = sb.school; if (sb.pFather) r0.pFather = sb.pFather; } V.sibOf = null;
        if (quick) { const ref = await addDoc(collection(db, 'leads'), { ...r0, ts: now() }); V.modal = 'leadQ'; V.editId = ref.id; render(); return toast(name + ' 기록을 만들었어요 · 테스트 결과와 상담 내용을 적어 주세요'); }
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
      const prev = (D.att[d] || {})[sid]; // 고치기 전 기록: 평가 결과는 이 기록의 등원 시각 뒤에 넣은 것만 함께 보내요 (기록이 없었으면 평가는 저장할 때 이미 갔어요)
      await setDoc(doc(db, 'att', d + '_' + sid), rec);
      const q = D.req.find(x => x.sid === sid && x.st === 'pending' && x.date === d); if (q && !isAbs) await updateDoc(doc(db, 'reqs', q.id), { st: 'ok' });
      const noti = !!(document.getElementById('atNoti') || {}).checked; const nm = (stu(sid) || {}).name || '';
      if (noti) { const t = isAbs ? '[출결 알림] ' + nm + ' 학생이 ' + fmtD(d) + ' 결석으로 처리되었습니다.' : '[등·하원 알림] ' + nm + ' 학생 ' + fmtD(d) + ' 등원 ' + at + (out ? ' · 하원 ' + out : '') + (out ? (sm => sm ? '\n' + sm : '')(lessonSummary(D.logs.filter(l => l.sid === sid && l.date === d && l.sh))) : ''); push([sid + '|parent'], t); await sysP(sid, t).catch(e => console.warn(e)); if (out && !isAbs) { const tn = outTests(sid, d, prev, nm); if (tn) { push([sid + '|parent'], tn); await sysP(sid, tn).catch(() => { }); } } }
      V.modal = null; return toast(nm + ' ' + fmtD(d) + ' 출결을 저장했어요' + (noti ? ' · 학부모 알림 발송' : ''));
    }
    if (f === 'finSetF') { const meal = +digits(g('fsMeal')), cap1 = +digits(g('fsCap1')), cap2 = +digits(g('fsCap2')); if (!meal || !cap1) return toast('숫자를 확인해 주세요');
      const o = finSet(), sibPct = digits(g('fsSib')) === '' ? 10 : Math.min(100, +digits(g('fsSib'))), longAmt = digits(g('fsLong')) === '' ? 40000 : +digits(g('fsLong'));
      // 형제 %·장기 금액을 바꾸면: 이번 달과 그 뒤 달에서 형제·장기가 체크된 줄의 할인을 새 값으로 다시 계산할지 물어봐요
      // (할인 금액을 직접 적은 줄은 체크가 풀려 있어 빠지고, 지난 달과 이미 원비를 낸 줄은 그대로 둬요 · 체크 여부는 설정을 바꾸기 전 기준)
      const plan = []; let nRow = 0, nPaid = 0;
      if (o.sibPct !== sibPct || o.longAmt !== longAmt) Object.keys(D.fin || {}).filter(ym => ym >= ymOf(TODAY)).sort().forEach(ym => { const cur = finCur(); const m = clone(cur && cur.ym === ym ? cur : D.fin[ym]); let k = 0;
        (m.rows || []).forEach(r => { const sib = !!r.sib, lng = isLong(r); if (!sib && !lng) return; const v = (sib ? Math.round((+r.price || 0) * sibPct / 100) : 0) + (lng ? longAmt : 0);
          if ((+r.disc || 0) === v) return; if (r.paidFee || r.paid) { nPaid++; return; } r.lng = lng; r.disc = v ? v : ''; k++; });
        if (k) { plan.push(m); nRow += k; } });
      await setDoc(doc(db, 'fin', 'settings'), { meal, cap1, cap2: cap2 || 0, sibPct, longAmt });
      if (plan.length && confirm('형제 할인 ' + o.sibPct + '% → ' + sibPct + '%, 장기수강 할인 ' + won(o.longAmt) + '원 → ' + won(longAmt) + '원으로 바꿨어요.\n\n' + plan.map(m => ymLabel(m.ym)).join(', ') + ' 정산에서 형제·장기가 체크된 ' + nRow + '줄의 할인 금액도 새 값으로 다시 계산할까요?\n\n[취소]를 누르면 이미 들어간 할인 금액은 그대로 둬요.\n(직접 적은 할인 금액, 지난 달 정산' + (nPaid ? ', 이미 원비를 낸 ' + nPaid + '줄' : '') + '은 바꾸지 않아요)')) {
        for (const m of plan) { const cur = finCur(); if (cur && cur.ym === m.ym) { V.finEdit = m; finTouch(); } else await setDoc(doc(db, 'fin', 'm_' + m.ym), m); }
        return toast('설정을 저장하고 ' + nRow + '줄의 할인을 다시 계산했어요'); }
      return toast('설정을 저장했어요' + (plan.length ? ' · 이미 체크된 줄의 할인 금액은 그대로 뒀어요' : (nPaid ? ' · 이미 원비를 낸 줄의 할인은 그대로예요' : ''))); }
    if (f === 'rosterF') {
      // 사용자가 실제로 바꾼 칸(화면을 그릴 때 값과 다른 칸)만 저장해요 — 띄워 둔 사이 다른 기기에서 바꾼 값을 옛 화면 값으로 덮지 않게
      const b = writeBatch(db); let n = 0, auto = false; const ch = x => !!x && x.value !== defVal(x);
      for (const s of D.students) { const P = 'rs_' + s.id + '_'; const el = id => document.getElementById(P + id); if (!el('birth')) continue; const si = D.sinfo[s.id] || {};
        const phones = { ...(si.phones || {}) }; let pch = false;
        for (const rel of ['student', 'mother', 'father']) { const inp = el('p_' + rel); if (!ch(inp)) continue; const p = digits(inp.value);
          if (p && (p.length < 10 || p.length > 11)) return toast(s.name + ' ' + REL[rel] + ' 휴대폰번호를 확인해 주세요');
          if (p === digits(phoneOf(s, rel))) continue;
          const m = memberOf(s.id, rel);
          if (!s.left) { if (m && !p) b.delete(doc(db, 'members', m.id)); else if (m) b.update(doc(db, 'members', m.id), { phone: p }); else if (p) auto = addMember(b, s.id, rel, p, s.name, s.grade) || auto; }
          if (p) phones[rel] = p; else delete phones[rel]; pch = true; n++; }
        if (pch) b.set(doc(db, 'sinfo', s.id), { phones }, { mergeFields: ['phones'] });
        const school = el('school').value.trim(), grade = el('grade').value, left = el('st').value === '퇴원';
        const up = {}; [['birth', el('birth').value], ['joined', el('joined').value], ['memo', el('memo').value.trim()]].forEach(([k, v]) => { if (ch(el(k)) && (si[k] || '') !== v) up[k] = v; });
        const su = {}; if (ch(el('school')) && (s.school || '') !== school) su.school = school; if (ch(el('grade')) && s.grade !== grade) su.grade = grade;
        if (ch(el('st')) && !!s.left !== left) { su.left = left; su.leftAt = left ? TODAY : deleteField(); }
        if (Object.keys(up).length) { b.set(doc(db, 'sinfo', s.id), Object.assign(up, { kind: kindOf(su.grade || s.grade) }), { merge: true }); n++; }
        if (Object.keys(su).length) { b.update(doc(db, 'students', s.id), su); n++; } }
      if (!n) return toast('바뀐 내용이 없어요'); await b.commit(); return toast('학생명부를 저장했어요' + (auto ? ' · 형제 부모님 계정에 자동 연결' : ''));
    }
    if (f === 'schF') {
      const b = writeBatch(db); let n = 0; // 손댄 칸만 저장 (학생명부와 같음)
      document.querySelectorAll('input[data-sid]').forEach(el => { const s = stu(el.dataset.sid); const v = el.value.trim(); if (s && el.value !== defVal(el) && (s.school || '') !== v) { b.update(doc(db, 'students', s.id), { school: v }); n++; } });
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
      { const n0 = (school ? active().filter(x => (x.school || '').trim() === school) : active()).length; if (n0 && !confirm('"' + title + '" 일정을 등록할까요?\n' + n0 + '명 가족에게 알림이 가요.')) return; }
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
        { const o = stu(sid); if (isOwnerMe() && D.finLoaded && o && o.name && o.name !== name) finRenameAll(b, sid, o.name, name); }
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
  } catch (err) { fail(err); } finally { if (f !== 'sendF') subBusy = 0; }
});
const modalDirty = () => { const md = document.querySelector('.modal'); if (!md) return false; return [...md.querySelectorAll('textarea,input:not([type=date]):not([type=checkbox]):not([type=radio]):not([type=file]):not([type=hidden]):not([type=time])')].some(x => (x.value || '').trim() && x.value !== x.defaultValue); };
document.addEventListener('keydown', e => { if (e.key === 'Escape' && V.modal) { if (modalDirty() && !confirm('적던 내용이 사라져요. 닫을까요?')) return; V.modal = null; V.editId = null; render(); } });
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
setInterval(() => { if (off(0) === TODAY || V.modal || window.__bankBusy || V.finDirty || document.visibilityState !== 'visible') return; const ae = document.activeElement; if (ae && /INPUT|TEXTAREA|SELECT/.test(ae.tagName)) return; location.reload(); }, 60000);
render();

// 학생 이름을 고치면 모든 달 정산 줄의 이름과 식대 출석표의 이름표도 같이 옮겨요 (식대는 이름으로 찾아서, 안 옮기면 다음 달 '전월 식대'가 0회가 됨)
// 그 달에 새 이름과 같은 줄·식대표가 이미 따로 있으면(동명이인) 그 달은 건드리지 않아요
function finRenameAll(b, sid, oldN, newN) {
  const fix = m => { const ml = m.meals || {}; let ch = false;
    (m.rows || []).forEach(r => { if (!(r.sid === sid || (!r.sid && r.name === oldN)) || (r.name === newN && r.sid === sid)) return;
      if (r.name !== newN && ((m.rows || []).some(x => x !== r && x.name === newN) || ml[newN])) return;
      if (r.name !== newN && ml[r.name]) { ml[newN] = ml[r.name]; delete ml[r.name]; }
      r.name = newN; r.sid = sid; ch = true; });
    return ch; };
  Object.keys(D.fin || {}).forEach(ym => { const m = clone(D.fin[ym]); if (fix(m)) b.set(doc(db, 'fin', 'm_' + ym), m); });
  if (V.finEdit && V.finDirty) fix(V.finEdit); // 저장 대기 중인 정산 화면이 옛 이름으로 덮지 않게
}
function finField(t) {
  const m = finCur(); if (!m) return; const r = m.rows[+t.dataset.fi]; if (!r) return; const k = t.dataset.k;
  if (k === 'd') { r.d = r.d || [0, 0, 0, 0, 0, 0]; r.d[+t.dataset.day] = t.checked ? 1 : 0; }
  else if (k === 'paidFee' || k === 'paidMeal' || k === 'paidBook') { if (r.paid) { PAYK.forEach(([pk]) => { if (!r[pk]) r[pk] = r.paid; }); delete r.paid; } r[k] = t.checked ? TODAY : ''; }
  else if (k === 'sib' || k === 'lng') { r.lng = k === 'lng' ? t.checked : isLong(r); if (k === 'sib') r.sib = t.checked; autoDisc(r); }
  else if (k === 'price' || k === 'disc') { const wasLong = isLong(r); r[k] = numOr(digits(t.value) === '' ? '' : digits(t.value)); if (k === 'price' && (r.sib || wasLong)) { r.lng = wasLong; autoDisc(r); } if (k === 'disc') { r.sib = false; r.lng = false; } }
  else if (k === 'name') { const nv = t.value.trim(); if (nv !== r.name) { if (r.name && m.meals && m.meals[r.name]) { if (nv) m.meals[nv] = m.meals[r.name]; delete m.meals[r.name]; } r.name = nv; const s = D.students.find(x => x.name === nv); if (s) r.sid = s.id; else delete r.sid; } }
  else if (k === 'bookAmt') r[k] = numOr(digits(t.value) === '' ? '' : digits(t.value));
  else r[k] = t.value;
  finTouch();
}
app.addEventListener('input', e => { const t = e.target; if (isTelInput(t)) { const v = hyP(t.value); if (v !== t.value) t.value = v; return; } if (t.dataset && t.dataset.fi !== undefined && t.type !== 'checkbox' && t.dataset.k !== 'name') { const m = finCur(); const r = m && m.rows[+t.dataset.fi]; if (r) { r[t.dataset.k] = (t.dataset.k === 'price' || t.dataset.k === 'disc' || t.dataset.k === 'bookAmt') ? numOr(digits(t.value)) : t.value; V.finDirty = true; } } });
app.addEventListener('focusout', e => { const t = e.target; if (t && t.dataset && t.dataset.fi !== undefined && V.finDirty && V.finSaving !== 'pending' && V.finSaving !== 'saving') finTouch(); });

// 화면별 파일(adm-*.js)이 가져다 쓰는 것
export { ADMIN_VERSION, COURSES, D, DAY_CUT, DEF_COURSE, GRADES, REL, TODAY, TSUBJS, V, WD, absOf, active, addMember, attChip, auth, chip, clsChip, courseOpts, curDay, dayBar, db, digits, ds, esc, expectedToday, fail, famLabel, famSids, fmtD, fmtP, fthread, hm, hwChip, inviteText, isIOSdev, isIn, isOwnerMe, joinRows, lastOf, lateLabel, latest, latestIn, mLabel, mPending, memCell, memChip, memberOf, msg, needsInvite, now, off, pad, parKeys, pending, push, pushOn, render, reqRows, smsHref, sortLogs, sr, stu, stuKey, sysP, thsOf, tip, toast, unitPick, unitsOf };
