// 정밀진단 결과 브리핑 · 입학신청서 출력 (원장님 전용) — brief.html?id=<진단 기록 id>&doc=brief|apply|all
// 모니터에 그대로 띄우고, [인쇄]를 누르면 A4 한 장으로 나와요.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getFirestore, doc, onSnapshot, getDoc, setDoc, updateDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { firebaseConfig } from './firebase-config.js';
import { PARENT, STUDENT, COMPARE, CLASSES, RULES, CONSENT, ans } from './forms.js';

const fb = initializeApp(firebaseConfig); const auth = getAuth(fb); const db = getFirestore(fb);
const P = new URLSearchParams(location.search); const ID = P.get('id') || ''; const SID = P.get('s') || ''; let VIEW = P.get('doc') || 'brief'; const SEND = P.get('send') === '1'; // 관리자 [⚡ 바로 보고서]에서 열면 보내기 칸을 눈에 띄게
const app = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtP = d => { d = String(d || '').replace(/\D/g, ''); return d.length === 11 ? d.slice(0, 3) + '-' + d.slice(3, 7) + '-' + d.slice(7) : d; };
const fmtD = d => d ? d.replace(/^(\d{4})-(\d\d)-(\d\d)$/, (m, y, mo, da) => y + '. ' + (+mo) + '. ' + (+da) + '.') : '';
const won = n => (+n || 0).toLocaleString('ko-KR');
const v = x => { const t = ans(x); return t ? esc(t) : '<span class="empty">—</span>'; };
let L = null, F = null;

const head = (title, sub) => '<div class="hd"><img src="./icon-192.png?v=2" alt=""><div><h1>' + title + '</h1><small>더(The)밀착수학교습소 · 소수정예 1:1 밀착 수학</small></div><div class="r"><div class="who">' + esc(L.name) + '<span>' + esc([(F && F.apply && F.apply.school) || L.school, (F && F.apply && F.apply.grade) || L.grade].filter(Boolean).join(' ')) + '</span></div>' + esc(sub || '') + '</div></div>';
const foot = () => '<div class="foot"><span>더(The)밀착수학교습소 · 화성시 동탄구 영천동 · <a href="tel:01043180075">010-4318-0075</a></span><span>원장 김동진</span></div>';

/* ---------- 결과 브리핑 ---------- */
function brief() {
  const p = (F && F.parent) || {}, s = (F && F.student) || {};
  const pts = L.pts !== '' && L.pts != null ? esc(L.pts) : '—';
  const LOGIC = ['체계적', '식 생략 많음', '개념 적용 흔들림', '속도 느림'], STUCK = ['끝까지 시도', '조건 해석 부족', '포기·찍기'];
  const cmp = COMPARE.map(([t, pk, sk]) => { const a = ans(p[pk]), b = ans(s[sk]); return { t, a, b }; });
  // 상담 세 가지를 한 양식으로: 설문+테스트(다 있는 대로) / 설문만(테스트 칸 빠짐) / 테스트만(테스트 중심 + 상담에서 나눈 이야기) → 맨 아래 입학신청서
  const hasAns = F && (F.parent || F.student); const hasT = hasTest();
  let no = 0; const N = () => '<span class="no">' + (++no) + '</span>';
  const first = ans(p.first), want = ans(s.want);
  const opin = L.strong || L.weak || L.sum, rx = L.rec || L.book || L.fix || first || want || p.goal || s.goal;
  return '<div class="page">' + head(hasT ? '정밀진단 상담 분석 결과' : '상담 분석 결과', (hasT ? '진단일 ' : '상담일 ') + fmtD(L.date)) +
    (hasT ? '<div class="sec"><h2>' + N() + '진단 테스트 결과</h2><div class="score"><div class="big"><b>' + pts + '<small>점</small></b><span>' + esc(L.course || '진단 테스트') + '</span></div><div><div class="kv"><div><small>맞힌 문항</small><b>' + v(L.score) + '</b></div><div><small>소요 시간</small><b>' + (L.mins ? esc(L.mins) + '분 / 60분' : '<span class="empty">—</span>') + '</b></div><div><small>현재 수준·진도</small><b>' + v(L.level) + '</b></div></div>' +
    '<div class="tags"><span class="mut" style="font-size:13px;margin-right:2px">풀이 논리</span>' + LOGIC.map(x => '<span class="tag' + ((L.logic || []).includes(x) ? ' on' : '') + '">' + x + '</span>').join('') + '</div>' +
    '<div class="tags"><span class="mut" style="font-size:13px;margin-right:2px">막힐 때</span>' + STUCK.map(x => '<span class="tag' + (L.stuck === x ? ' on' : '') + '">' + x + '</span>').join('') + '</div></div></div></div>' : '') +
    (hasAns ? '<div class="sec"><h2>' + N() + '어머님이 보신 모습 · 아이가 말한 모습</h2><table><thead><tr><th>주제</th><th>어머님 설문</th><th>학생 설문</th></tr></thead><tbody>' + cmp.map(r => '<tr><td class="t">' + r.t + '</td><td>' + (r.a ? esc(r.a) : '<span class="empty">—</span>') + '</td><td>' + (r.b ? esc(r.b) : '<span class="empty">—</span>') + '</td></tr>').join('') +
      '</tbody></table><p class="legend">같은 주제를 어머님과 학생이 각각 답했어요. 서로 다르게 본 부분이 상담의 출발점이에요.</p></div>' : '') +
    (L.talk ? '<div class="sec"><h2>' + N() + '상담에서 나눈 이야기</h2><div class="box">' + esc(L.talk).replace(/\n/g, '<br>') + '</div></div>' : '') +
    (opin || hasT ? '<div class="sec"><h2>' + N() + (hasT ? '진단 소견' : '상담 소견') + '</h2><div class="grid2"><div class="box"><small>강점</small>' + v(L.strong) + '</div><div class="box"><small>보완 우선</small>' + v(L.weak) + '</div></div>' +
    (L.sum ? '<div class="box hl sum" style="margin-top:8px"><small>종합</small>' + esc(L.sum).replace(/\n/g, '<br>') + '</div>' : '') + '</div>' : '') +
    (rx || hasT ? '<div class="sec"><h2>' + N() + '맞춤 처방</h2><div class="rx"><div class="box hl"><small>추천 반 · 요일</small><b>' + v(L.rec) + '</b></div><div class="box"><small>배정 교재</small><b>' + v(L.book) + '</b></div><div class="box"><small>보충 포인트</small><b>' + v(L.fix) + '</b></div></div>' +
    (first || want || p.goal || s.goal ? '<div class="grid2" style="margin-top:8px"><div class="box"><small>어머님 · 가장 먼저 보완하고 싶은 것</small>' + v(first) + (p.goal ? '<div class="mut" style="font-size:13px;margin-top:3px">목표: ' + esc(p.goal) + '</div>' : '') + '</div><div class="box"><small>학생 · 바라는 수업</small>' + v(want) + (s.goal ? '<div class="mut" style="font-size:13px;margin-top:3px">목표: ' + esc(s.goal) + '</div>' : '') + '</div></div>' : '') + '</div>' : '') +
    '<div class="sec"><h2>' + N() + '더밀착수학의 수업 방식</h2><div class="grid2">' + RULES.slice(0, 2).map(r => '<div class="box"><small>' + r[0] + '</small>' + esc(r[1]) + '</div>').join('') + '</div></div>' +
    applyBox(N) + foot() + '</div>';
}
// 테스트를 봤는지: 점수·문항·과정·시간·풀이 습관 중 하나라도 적었으면
const hasTest = () => !!(L.pts || L.score || L.course || L.mins || (L.logic || []).length || L.stuck);
// 맨 아래 입학신청서: 보고서를 받은 그 자리에서 바로 작성 (consult.html?t=…&w=apply · 제출하면 원장님께 알림)
const applyUrl = () => L.tok ? 'https://themilchak-math.github.io/consult.html?t=' + L.tok + '&w=apply' : '';
function applyBox(N) {
  if (L.st === 'enrolled' || L.st === 'lost') return '';
  if (F && F.apply) return '<div class="sec noprint"><h2>' + N() + '입학신청서</h2><div class="box">✓ 입학신청서가 접수됐어요. 교습비 결제 안내(결제선생 청구서)를 보내 드릴게요.</div></div>';
  const u = applyUrl();
  return '<div class="sec apply-cta"><h2>' + N() + '함께하기로 하셨다면</h2><div class="box hl" style="text-align:center;padding:16px 12px">' +
    '<p style="margin:0 0 10px">아래 버튼을 눌러 <b>입학신청서</b>를 작성해 주세요. <span style="white-space:nowrap">(약 5분)</span><br><span class="mut" style="font-size:13px">반, 희망 요일, 등원 시각을 고르고 서명하시면 접수돼요. 접수되면 교습비 결제 안내를 보내 드려요.</span></p>' +
    (u ? '<a href="' + esc(u) + '" target="_blank" rel="noopener" style="display:inline-block;background:#1f4fd8;color:#fff;font-weight:700;padding:12px 22px;border-radius:12px;text-decoration:none">📝 입학신청서 작성하기</a>' : '<span class="mut">[보내기]를 누르면 신청서 링크가 여기에 만들어져요</span>') +
    '<p class="mut" style="margin:10px 0 0;font-size:13px">더 고민해 보셔도 괜찮아요. 궁금한 점은 <a class="tel" href="tel:01043180075">010-4318-0075</a>로 편하게 연락 주세요.</p></div></div>';
}

/* ---------- 입학신청서 출력 ---------- */
function applyDoc() {
  const a = F && F.apply; if (!a) return '<div class="msg">아직 입학신청서를 작성하지 않았어요.</div>';
  const ck = (o, cur) => '<span class="ck' + (o === cur ? ' on' : '') + '">' + esc(o) + '</span>';
  const cls = CLASSES.find(c => c.k === a.cls);
  return '<div class="page ap">' + head('입학신청서', '신청일 ' + fmtD(a.date)) +
    '<div class="sec"><h2><span class="no">1</span>학생 · 보호자 정보</h2><table><tbody>' +
    '<tr><th>학생 성명</th><td>' + v(a.name) + '</td><th>생년월일</th><td>' + v(fmtD(a.birth)) + '</td></tr>' +
    '<tr><th>학교 · 학년</th><td>' + v([a.school, a.grade].filter(Boolean).join(' ')) + '</td><th>학생 연락처</th><td>' + v(fmtP(a.pStudent)) + '</td></tr>' +
    '<tr><th>보호자 성명</th><td>' + v(a.gName) + ' &nbsp; ' + ['모', '부', '기타'].map(x => ck(x, a.gRel)).join('') + '</td><th>보호자 연락처</th><td>' + v(fmtP(a.gPhone)) + '</td></tr>' +
    '<tr><th>주소</th><td colspan="3">' + v(a.addr) + '</td></tr>' +
    '<tr><th>등원 방법</th><td>' + ['보호자 차량', '도보', '대중교통'].map(x => ck(x, a.back === '보호자 픽업' ? '보호자 차량' : a.back)).join('') + '</td><th>입학 희망일</th><td>' + v(fmtD(a.start)) + '</td></tr>' +
    '<tr><th>등록 경로</th><td colspan="3">' + ['지인', '온라인', '간판', '기타'].map(x => ck(x, a.src)).join('') + '</td></tr></tbody></table></div>' +
    '<div class="sec"><h2><span class="no">2</span>수강 과정</h2><table><tbody><tr><th>과정</th><td>' + CLASSES.map(c => ck(c.label, cls && cls.label)).join('') + '</td></tr>' +
    '<tr><th>교습비 (4주)</th><td>' + (a.price ? won(a.price) + '원' : '상담 후 안내') + ' <span class="mut">· 4주 단위 선납 · 교재비 별도 · 보충 추가 비용 없음</span></td></tr>' +
    '<tr><th>희망 요일</th><td>' + ['월', '화', '수', '목', '금', '토'].map(d => '<span class="ck' + ((a.days || []).includes(d) ? ' on' : '') + '">' + d + '</span>').join('') + ' &nbsp; 평일 등원 ' + v({ '16:00': '오후 4시', '17:00': '오후 5시' }[a.at] || a.at) + ((a.days || []).includes('토') ? ' · 토요일 오후 2시' : '') + '</td></tr></tbody></table></div>' +
    '<div class="sec"><h2><span class="no">3</span>상담 기초 조사</h2><table><tbody><tr><th>최근 성적</th><td>' + v(a.score) + '</td></tr><tr><th>현재 진도·교재</th><td>' + v(a.cur) + '</td></tr><tr><th>전달 사항</th><td>' + v(a.note) + '</td></tr></tbody></table></div>' +
    '<div class="sec rules"><h2><span class="no">4</span>운영 원칙 및 개인정보 동의</h2>' + RULES.map((r, i) => '<p><b>' + (i + 1) + '. ' + r[0] + '</b> — ' + esc(r[1]) + '</p>').join('') + '<p class="mut" style="font-size:12px">' + esc(CONSENT) + '</p><p>' + ck('동의합니다', a.agree) + ck('동의하지 않습니다', a.agree) + '</p></div>' +
    '<div class="sec"><p style="margin:0 0 6px">위 운영 원칙을 확인하고 입학을 신청합니다. &nbsp; ' + fmtD(a.date) + '</p><table><tbody><tr><th>보호자 서명</th><td>' + (a.signP ? '<img class="sig" src="' + esc(a.signP) + '">' : '') + '</td><th>학생 서명</th><td>' + (a.signS ? '<img class="sig" src="' + esc(a.signS) + '">' : '') + '</td></tr></tbody></table></div>' +
    '<div class="sec"><h2><span class="no">5</span>교습소 확인</h2><table><tbody><tr><th>담당</th><td>' + ['원장', '부원장'].map(x => ck(x, '원장')).join('') + '</td><th>배정 교재</th><td>' + v(L.book) + '</td><th>첫 등원</th><td>' + v(fmtD(a.start)) + '</td></tr></tbody></table></div>' +
    foot() + '</div>';
}

/* ---------- 설문 전체 답변 ---------- */
function allAns() {
  const sec = (title, def, a) => '<h2 style="margin-top:6px">' + title + (a ? '' : ' <span class="mut" style="font-weight:400">· 아직 작성 안 함</span>') + '</h2>' + (a ? def.map(s => '<h3>' + esc(s.sec) + '</h3><table><tbody>' + s.items.filter(i => !i.when || a[i.when[0]] === i.when[1]).map(i => '<tr><td>' + esc(i.q) + '</td><td>' + v(a[i.k]) + (a[i.k + 'Etc'] ? ' (' + esc(a[i.k + 'Etc']) + ')' : '') + '</td></tr>').join('') + '</tbody></table>').join('') : '');
  return '<div class="page long ans">' + head('상담 설문 전체 답변', '원장님 보관용') + sec('학부모 사전 진단 설문', PARENT, F && F.parent) + '<div style="height:10px"></div>' + sec('학생 설문', STUDENT, F && F.student) + foot() + '</div>';
}

function render() {
  if (!L) return;
  const t = [['brief', '상담 분석 결과'], ['all', '설문 전체 답변'], ['apply', '입학신청서']];
  app.innerHTML = '<div class="tool"><b>' + esc(L.name) + ' · 상담 자료</b>' + t.map(([k, n]) => '<button data-v="' + k + '" class="' + (VIEW === k ? 'on' : '') + '">' + n + '</button>').join('') + '<button class="pr" data-v="print">🖨 인쇄 · PDF</button></div>' +
    (VIEW === 'brief' ? '<div class="send' + (SEND && !L.share ? ' go' : '') + '"><div>' + (SEND && !L.share ? '<b style="color:#e5484d">① 아래 보고서 내용을 확인하고 → ② [💬 문자로 보내기]를 누르세요</b><br>' : '') + '<b>📨 학부모님께 상담 분석 결과 보내기</b><small>아래 화면 그대로 어머님 폰에서 열려요 (로그인 없이 · 90일 동안). 맨 아래 [📝 입학신청서 작성하기]로 그 자리에서 신청서까지 받을 수 있어요. 내용을 고친 뒤에는 다시 보내기를 누르면 최신 내용으로 바뀌어요.</small></div>' +
      '<button data-s="sms">💬 문자로 보내기' + (sendTo() ? ' <small>' + esc(fmtP(sendTo())) + '</small>' : '') + '</button><button data-s="copy">📋 문구+링크 복사</button><button data-s="url">🔗 주소만 복사</button>' +
      (L.share ? '<span class="sent">✓ 보낸 링크 있음' + (L.shareAt ? ' · ' + esc(L.shareAt) : '') + '</span>' : L.sharePend ? '<span class="sent" style="color:#8a5200">링크만 만들었어요 · 아직 보냄 표시 전</span>' : '') + pcqHtml() + '</div>' : '') +
    (VIEW === 'apply' ? applyDoc() : VIEW === 'all' ? allAns() : brief());
  if (PCQ && VIEW === 'brief') drawQR();
}
// ---------- 학부모님께 보내기: 지금 보이는 브리핑을 그대로 저장(shares/<추측 불가 주소>)해 로그인 없이 열리게 ----------
const BASE = 'https://themilchak-math.github.io/brief.html';
const sendTo = () => String(L.pMother || L.pFather || '').replace(/\D/g, '');
const shareUrl = tok => BASE + '?s=' + tok;
const sendText = tok => { const hasT = hasTest(), hasAns = F && (F.parent || F.student);
  const parts = [hasT && '진단 테스트 결과와 풀이 습관', hasAns && '어머님과 아이가 본 모습', L.talk && '상담 때 나눈 이야기', '맞춤 학습 처방'].filter(Boolean);
  return '[더밀착수학교습소] ' + L.name + ' 학생 ' + (hasT ? '정밀진단 ' : '') + '상담 분석 결과 안내\n\n안녕하세요, 더밀착수학교습소입니다.\n오늘 상담 후 ' + L.name + ' 학생 분석 결과를 보내드려요.\n' + parts.join(', ') + '을 한 장에 정리했어요.\n\n▶ ' + shareUrl(tok) + '\n\n함께하기로 하셨다면 결과 맨 아래 [입학신청서 작성하기]로 바로 신청하실 수 있어요.\n천천히 읽어 보시고 궁금하신 점은 편하게 연락 주세요.\n☎ 010-4318-0075\n※ 링크는 90일 동안 열려요.'; };
const newTok = () => Array.from(crypto.getRandomValues(new Uint8Array(18)), b => b.toString(36).padStart(2, '0')).join('').slice(0, 26);
const today = () => { const d = new Date(); return (d.getMonth() + 1) + '/' + d.getDate(); };
// sent=true: 실제로 보낼 수 있을 때(폰 문자 앱·문구 복사·[보냈어요]) → share·shareAt(관리자 화면의 '보냄' 표시)
// sent=false: PC에서 [문자로 보내기] → 링크만 만들어 sharePend에 두고 '보냄'으로 표시하지 않아요 (이미 보낸 적 있으면 내용만 새로 고침)
async function publish(sent) {
  // 맨 아래 입학신청서 링크: 서류 링크(forms/<tok>)가 없으면 만들고, 닫혀 있으면 다시 열어요
  if (!L.tok) { const ft = newTok(); await setDoc(doc(db, 'forms', ft), { st: 'open', lead: ID, name: L.name || '', school: L.school || '', grade: L.grade || '', pMother: L.pMother || '', pFather: L.pFather || '', pStudent: L.pStudent || '', src: L.src || '', ts: Date.now(), up: Date.now() }); await updateDoc(doc(db, 'leads', ID), { tok: ft }); L = { ...L, tok: ft }; }
  else if (F && F.st !== 'open' && F.st !== 'remote' && !F.apply) await updateDoc(doc(db, 'forms', L.tok), { st: 'open', up: Date.now() });
  const tok = L.share || L.sharePend || newTok();
  await setDoc(doc(db, 'shares', tok), { k: 'brief', lead: ID, name: L.name || '', html: brief(), ts: Date.now(), exp: Date.now() + 90 * 864e5 });
  if (sent) { await updateDoc(doc(db, 'leads', ID), { share: tok, shareAt: today(), sharePend: '' }); L = { ...L, share: tok, shareAt: today(), sharePend: '' }; }
  else if (!L.share) { await updateDoc(doc(db, 'leads', ID), { sharePend: tok }); L = { ...L, sharePend: tok }; }
  return tok;
}
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
// PC(안드로이드·아이폰이 아닌 기기)에서는 sms: 주소가 아무것도 열지 않아요 → QR·복사 안내를 보여 주고, 보낸 뒤 [보냈어요]를 눌러야 '보냄'
const canSms = isIOS || /Android/i.test(navigator.userAgent);
let PCQ = null; // PC 안내 칸이 열려 있을 때: 만든 링크 토큰
const pcqHtml = () => !PCQ ? '' : '<div class="pcq">' + (sendTo() ? '<div id="pcqBox" class="pcqr"></div>' : '') + '<div class="pcqt"><b>아직 보내지 않았어요 · PC에서는 문자를 바로 보낼 수 없어요</b>' +
  '<small>' + (sendTo() ? '① 폰 카메라로 QR을 찍으면 받는 번호(' + esc(fmtP(sendTo())) + ')와 문구가 채워진 문자 화면이 열려요 → 폰에서 [보내기]<br>② 또는 ' : '받는 번호가 없어요. ') + '위 [📋 문구+링크 복사]를 눌러 PC 카카오톡 등에 붙여 보내세요.' + (sendTo() ? '<br>QR로 보낸 뒤 [✓ 보냈어요]를 눌러야 관리자 화면에 "보냄"으로 표시돼요.' : '') + '</small>' +
  '<span>' + (sendTo() ? '<button data-s="done">✓ 보냈어요</button> ' : '') + '<button data-s="qx">닫기</button></span></div></div>';
let qrLib = null;
const loadQR = () => qrLib || (qrLib = new Promise((res, rej) => { if (window.qrcode) return res(); const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js'; s.onload = () => res(); s.onerror = () => { qrLib = null; rej(new Error('qr')); }; document.head.appendChild(s); }));
function drawQR() {
  if (!document.getElementById('pcqBox')) return; const tok = PCQ;
  loadQR().then(() => { const b = document.getElementById('pcqBox'); if (!b || PCQ !== tok) return; window.qrcode.stringToBytes = window.qrcode.stringToBytesFuncs['UTF-8']; const q = window.qrcode(0, 'L'); q.addData('SMSTO:' + sendTo() + ':' + sendText(tok), 'Byte'); q.make(); b.innerHTML = q.createImgTag(Math.max(2, Math.floor(300 / (q.getModuleCount() + 8))), 4); })
    .catch(() => { const b = document.getElementById('pcqBox'); if (b) b.innerHTML = '<small>QR을 만들 수 없어요. [📋 문구+링크 복사]를 써 주세요.</small>'; });
}
const flash = t => { const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 2600); };
app.addEventListener('click', async e => { const sb = e.target.closest('.send button'); if (!sb) return; const w = sb.dataset.s; if (w === 'qx') { PCQ = null; return render(); } sb.disabled = true;
  try {
    if (w === 'done') { await publish(true); PCQ = null; render(); flash('보냄으로 표시했어요'); return; }
    if (w === 'sms' && !canSms) { PCQ = await publish(false); render(); flash('아직 보내지 않았어요 · 위 안내대로 QR이나 복사로 보내 주세요'); return; }
    const tok = await publish(true);
    if (w === 'sms') { location.href = 'sms:' + sendTo() + (isIOS ? '&' : '?') + 'body=' + encodeURIComponent(sendText(tok)); flash('문자 앱을 열었어요'); }
    else { const t = w === 'url' ? shareUrl(tok) : sendText(tok); try { await navigator.clipboard.writeText(t); flash(w === 'url' ? '주소를 복사했어요' : '문구와 링크를 복사했어요 · 카톡·문자에 붙여넣으세요'); } catch (er) { prompt('복사해서 보내세요', t); } }
  } catch (er) { console.warn(er); flash('보내기 준비에 실패했어요. 잠시 후 다시 눌러 주세요'); }
  finally { sb.disabled = false; } });
app.addEventListener('click', e => { const b = e.target.closest('.tool button'); if (!b) return; if (b.dataset.v === 'print') return print(); VIEW = b.dataset.v; const u = new URL(location.href); u.searchParams.set('doc', VIEW); history.replaceState(null, '', u); render(); scrollTo(0, 0); });

const msg = t => { app.innerHTML = '<div class="msg">' + t + '</div>'; };
// 학부모님이 받은 링크로 열 때(brief.html?s=…): 로그인 없이 저장된 브리핑만 보여 줘요
if (SID) {
  getDoc(doc(db, 'shares', SID)).then(d => { const x = d.exists() ? d.data() : null;
    if (!x || !x.html) return msg('브리핑을 찾을 수 없어요. 링크를 다시 확인해 주세요.');
    document.title = (x.name || '') + ' 상담 분석 결과 · 더밀착수학';
    app.innerHTML = '<div class="tool view"><b>더밀착수학 · ' + esc(x.name || '') + ' 상담 분석 결과</b><button class="pr" onclick="print()">🖨 저장·인쇄</button></div>' + x.html;
    // 폰에서 끝까지 내리지 않아도 되게: 아래에 [입학신청서 작성하기]·[전화] 고정, 맨 아래 신청서 칸이 보이면 숨김
    const cta = app.querySelector('.apply-cta a[href*="w=apply"]');
    if (cta) { const bar = document.createElement('div'); bar.className = 'applybar'; bar.innerHTML = '<a class="call" href="tel:01043180075">📞 전화</a><a href="' + esc(cta.getAttribute('href')) + '" target="_blank" rel="noopener">📝 입학신청서 작성하기</a>'; document.body.appendChild(bar); document.body.classList.add('hasbar');
      if ('IntersectionObserver' in window) new IntersectionObserver(es => es.forEach(e => bar.classList.toggle('hide', e.isIntersecting))).observe(app.querySelector('.apply-cta')); }
  }).catch(() => msg('링크 기간(90일)이 지났거나 열 수 없는 주소예요.<br>교습소(010-4318-0075)로 연락 주시면 다시 보내드릴게요.'));
} else
onAuthStateChanged(auth, u => {
  if (!u) return msg('관리자 페이지에서 원장님·부원장 계정으로 로그인한 뒤 열어 주세요.<br><br><a href="./admin.html">관리자 페이지로</a>');
  if (!ID) return msg('진단 기록을 찾을 수 없어요.');
  let unF = null;
  onSnapshot(doc(db, 'leads', ID), d => {
    if (!d.exists()) return msg('진단 기록을 찾을 수 없어요.');
    L = d.data();
    if (L.tok && !unF) unF = onSnapshot(doc(db, 'forms', L.tok), f => { F = f.exists() ? f.data() : null; render(); }, () => render());
    render();
  }, () => msg('원장님·부원장 계정만 볼 수 있어요.'));
});
