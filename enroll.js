// 진단 기록(입학신청서) → 학생 등록 : PC 관리자와 폰 앱이 같이 써요
// 학생·앱 연결 번호(members)·학생명부(sinfo)·진단 기록/서류 마감·이번 달 정산 줄(납부 완료면 원비 ✓)까지 한 번에
import { doc, getDoc, updateDoc, collection, writeBatch, arrayUnion } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { leadSummary } from './leads.js';
import { CLASSES } from './forms.js';

const digits = x => String(x || '').replace(/\D/g, '');
const now = () => Date.now();
const GRADES = ['초4', '초5', '초6', '중1', '중2', '중3', '고1', '고2', '고3'];
const DEF_COURSE = { 초4: '중1-1', 초5: '중1-1', 초6: '중1-1', 중1: '중1-2', 중2: '중2-2', 중3: '중3-2', 고1: '공통수학2', 고2: '대수', 고3: '미적분Ⅰ' };
const DAYS_IDX = { 월: 0, 화: 1, 수: 2, 목: 3, 금: 4, 토: 5 };
const thsOf = (sid, rel) => rel === 'student' ? [sid + '|student'] : [sid + '|parent', sid + '|' + rel];
const blankRow = (sid, name) => ({ name, sid, course: '', d: [0, 0, 0, 0, 0, 0], price: '', disc: '', extra: '', book: '', memo: '' });

// 입학신청서가 있으면 결제 받을 금액·반·보호자 번호
export function billOf(l, f) {
  const ap = f && f.apply; if (!ap) return null; const cl = CLASSES.find(c => c.k === ap.cls);
  return { amt: +ap.price || 0, cls: cl ? cl.label : '', phone: digits(ap.gPhone) || l.pMother || l.pFather || '' };
}

// 진단 기록 + 서류 → 등록할 학생 정보
export function leadToStudent(l, f) {
  const ap = f && f.apply;
  let a = { name: l.name, school: l.school || '', grade: l.grade, birth: '', pMother: l.pMother || '', pFather: l.pFather || '', pStudent: l.pStudent || '', days: [0, 0, 0, 0, 0, 0], memo: leadSummary(l) + (l.memo ? ' / 상담: ' + l.memo : ''), _lead: l.id, _tok: f ? l.tok : '' };
  if (ap) {
    const gp = digits(ap.gPhone), d6 = [0, 0, 0, 0, 0, 0]; (ap.days || []).forEach(x => { if (x in DAYS_IDX) d6[DAYS_IDX[x]] = 1; });
    a = { ...a, name: ap.name || l.name, school: ap.school || l.school || '', grade: ap.grade || l.grade, birth: ap.birth || '', pStudent: digits(ap.pStudent) || l.pStudent || '', pMother: ap.gRel === '모' ? gp : l.pMother || '', pFather: ap.gRel === '부' ? gp : l.pFather || '', days: d6, price: ap.price || 0,
      memo: a.memo + ' / 입학신청서: ' + [ap.cls && ap.cls + '반', ap.at && '등원 ' + ap.at, ap.start && '희망 ' + ap.start, ap.note].filter(Boolean).join(', '),
      extraInfo: { addr: ap.addr || '', back: ap.back || '', guardian: (ap.gName || '') + (ap.gRel ? '(' + ap.gRel + ')' : ''), cls: ap.cls || '', start: ap.start || '' } };
    if (ap.gRel === '기타' && gp && !a.pMother && !a.pFather) a.pMother = gp;
  }
  return a;
}

// 첫 등록일: 입학신청서의 입학 희망일이 오늘 뒤면 그날, 아니면 등록 처리한 날 (정산은 이 날이 속한 달부터)
export const joinDay = (start, today) => /^\d{4}-\d\d-\d\d$/.test(start || '') && start > today ? start : today;

// 실제 등록. members: 지금 앱 연결 번호 목록(형제 부모님 자동 연결용). paid면 정산 원비 납부 체크
export async function enrollLead(db, l, f, { members = [], today, paid = false }) {
  const a = leadToStudent(l, f);
  const ph = { student: a.pStudent || '', father: a.pFather || '', mother: a.pMother || '' };
  const joined = joinDay(a.extraInfo && a.extraInfo.start, today);
  // 정산 줄 내용: 입학하는 달 정산이 아직 없으면 학생명부(fin0)에 두었다가 그 달 정산을 만들 때 써요
  const fin0 = { d: a.days.map(x => x ? 1 : 0), price: a.price ? String(a.price) : '', ...(paid ? { paidFee: today } : {}) };
  const b = writeBatch(db); const ref = doc(collection(db, 'students')); const sid = ref.id; const grade = GRADES.includes(a.grade) ? a.grade : '중1';
  b.set(ref, { name: a.name, grade, school: a.school || '', course: DEF_COURSE[grade], ts: Date.now() });
  let auto = false; const phones = {};
  Object.entries(ph).forEach(([rel, p]) => {
    if (!p) return; phones[rel] = p;
    const ex = rel !== 'student' && members.find(m => m.phone === p && m.st === 'ok' && m.uid);
    const m = { sid, rel, phone: p, st: ex ? 'ok' : 'none', name: a.name, grade, guardianOk: false };
    if (ex) { auto = true; m.uid = ex.uid; b.set(doc(db, 'users', ex.uid), { sids: arrayUnion(sid), rels: { [sid]: rel }, ths: arrayUnion(...thsOf(sid, rel)) }, { merge: true }); }
    b.set(doc(collection(db, 'members')), m);
  });
  b.set(doc(db, 'sinfo', sid), { birth: a.birth || '', joined, memo: a.memo || '', phones, ...(a.extraInfo || {}), fin0 }, { merge: true });
  b.update(doc(db, 'leads', l.id), { st: 'enrolled', sid, up: today, ...(paid ? { paidAt: today } : {}) });
  if (a._tok) b.update(doc(db, 'forms', a._tok), { st: 'closed', sid, up: Date.now() });
  await b.commit();
  // 입학하는 달 정산(만들어져 있을 때)에 희망 요일로 한 줄 추가
  const ym = joined.slice(0, 7);
  try {
    const fd = await getDoc(doc(db, 'fin', 'm_' + ym)); const m = fd.exists() ? fd.data() : null;
    if (m && !(m.rows || []).some(r => r.sid === sid)) {
      const rows = [...(m.rows || []), { ...blankRow(sid, a.name), ...fin0 }];
      await updateDoc(doc(db, 'fin', 'm_' + ym), { rows });
    }
  } catch (e) { console.warn('정산 줄 추가 실패', e); }
  return { sid, auto, name: a.name };
}

// 학부모님이 온라인으로 낸 진단 예약 신청(book)·비대면 입학신청서(remote)를 진단·상담 목록 한 줄로 만들어요
// PC 관리자와 원장님·부원장 폰 앱 어디서 열려 있어도 돼요 (id 고정 + 기기 안 중복 방지)
const adopting = new Set();
export async function adoptForms(db, { forms, leads, today }) {
  for (const [fid, f] of Object.entries(forms)) {
    if (f.self === 'book' && !f.lead && !adopting.has(fid)) { adopting.add(fid);
      try {
        // 같은 어머님 번호·같은 학생 이름으로 진행 중인 기록이 있으면 새 줄 대신 그 줄에 합쳐요
        const same = leads.find(l => l.st !== 'enrolled' && l.st !== 'lost' && digits(l.pMother) === digits(f.pMother) && (l.name || '').trim() === (f.name || '').trim());
        // 새로 받은 링크(어머님이 지금 쓰는 중)를 살리고, 예전 링크에 적어 둔 설문·신청서는 새 링크로 옮긴 뒤 예전 링크는 닫아요
        if (same) { const of = (same.tok && forms[same.tok]) || {}; const carry = {}; ['parent', 'student', 'apply'].forEach(k => { if (of[k] && !f[k]) carry[k] = of[k]; }); const b = writeBatch(db);
          b.update(doc(db, 'leads', same.id), { fresh: true, up: today, tok: fid, ...(same.date ? {} : { date: f.wantDate || '', time: f.wantTime || '' }), ...(f.pStudent && !same.pStudent ? { pStudent: f.pStudent } : {}), memo: [same.memo, (f.scope || []).length ? '진단 범위: ' + f.scope.join(', ') : '', f.note ? '신청 메모: ' + f.note : '', '(예약 신청 한 번 더 들어옴)'].filter(Boolean).join(' / ') });
          b.update(doc(db, 'forms', fid), { lead: same.id, up: Date.now(), ...carry });
          if (same.tok && same.tok !== fid && forms[same.tok]) b.update(doc(db, 'forms', same.tok), { st: 'closed', up: Date.now() });
          await b.commit(); continue; }
        const id = 'b_' + fid; const b = writeBatch(db);
        b.set(doc(db, 'leads', id), { name: f.name || '', grade: f.grade || '', school: f.school || '', src: f.src || '학부모 직접 신청', pMother: f.pMother || '', pFather: '', pStudent: f.pStudent || '', date: f.wantDate || '', time: f.wantTime || '', st: 'booked', selfBook: true, fresh: true, tok: fid, memo: [(f.scope || []).length ? '진단 범위: ' + f.scope.join(', ') : '', f.note ? '신청 메모: ' + f.note : ''].filter(Boolean).join(' / '), ts: now(), up: today }, { merge: true });
        b.update(doc(db, 'forms', fid), { lead: id, up: Date.now() }); await b.commit();
      } catch (e) { console.warn('예약 신청 가져오기 실패', e); } continue; }
    if (f.st !== 'remote' || f.lead || adopting.has(fid)) continue; adopting.add(fid);
    try { const id = 'r_' + fid; const a = f.apply || {}; const b = writeBatch(db);
      b.set(doc(db, 'leads', id), { name: f.name || a.name || '', grade: f.grade || a.grade || '', school: f.school || a.school || '', src: '온라인 신청', pMother: a.gRel === '모' ? digits(a.gPhone) : '', pFather: a.gRel === '부' ? digits(a.gPhone) : '', pStudent: digits(a.pStudent), date: '', time: '', st: 'booked', remote: true, tok: fid, memo: '', ts: now(), up: today }, { merge: true });
      b.update(doc(db, 'forms', fid), { lead: id, up: Date.now() }); await b.commit();
    } catch (e) { console.warn('비대면 신청 가져오기 실패', e); }
  }
}
