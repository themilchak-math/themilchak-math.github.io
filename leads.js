// 무료 정밀진단·상담 관리 (원장님 전용, 관리자 페이지)
// leads/{id} = { name, school, grade, pMother, pFather, pStudent, src, date, time, st:'booked'|'done'|'enrolled'|'lost',
//                level, strong, weak, rec, react, memo, next, sid, ts, up }
export const LEAD_SRC = ['네이버 예약', '지인 소개', '블로그·검색', '전단·현수막', '온라인 신청', '학부모 직접 신청', '기타'];
export const LEAD_ST = [['booked', '진단 예약'], ['done', '진단 완료 · 연락 대기'], ['enrolled', '등록함'], ['lost', '등록 안 함']];
export const LEAD_REACT = ['', '긍정적', '고민 중', '부정적'];
export const stLabel = st => (LEAD_ST.find(x => x[0] === st) || [, st])[1];
// 노쇼·취소: 진단 예약만 하고 안 온 기록 = st 'lost' + noshow:true (등록률·이번 달 진단 수에서 빠져요)
export const leadStLabel = l => l.st === 'lost' && l.noshow ? '노쇼·취소' : stLabel(l.st);
// 테스트 결과가 하나라도 적혀 있으면 설문 없이도 결과 보고서(브리핑)를 보낼 수 있어요
export const leadHasResult = l => !!(l.pts || l.score || l.level || l.strong || l.weak || l.sum || l.rec);
export const leadPhone =l => l.pMother || l.pFather || l.pStudent || '';
// 대시보드용: 오늘·내일 진단 예약, 연락할 날이 된 상담
export function leadTodo(leads, today, tomorrow) {
  const fresh = leads.filter(l => l.fresh && l.st === 'booked'); // 학부모님이 직접 예약 신청 → 원장님 확인 전
  const soon = leads.filter(l => l.st === 'booked' && !l.fresh && (l.date === today || l.date === tomorrow)).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
  const call = leads.filter(l => l.st === 'done' && l.next && l.next <= today).sort((a, b) => a.next.localeCompare(b.next));
  const late = leads.filter(l => l.st === 'booked' && !l.remote && !l.fresh && l.date && l.date < today); // 진단일 지났는데 결과 기록 안 함
  const remote = leads.filter(l => l.remote && (l.st === 'booked' || l.st === 'done')); // 비대면 입학신청서 접수 → 등록 처리 대기
  return { soon, call, late, remote, fresh, n: soon.length + call.length + late.length + remote.length + fresh.length };
}
// 진단 결과를 학생명부 메모로 넘길 한 줄 요약
export const leadSummary = l => ['정밀진단 ' + (l.date || ''), l.level && '수준: ' + l.level, l.strong && '강점: ' + l.strong, l.weak && '약점: ' + l.weak, l.rec && '추천: ' + l.rec].filter(Boolean).join(' / ');
