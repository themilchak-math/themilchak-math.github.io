// 학부모 납부 안내 (원비·식대·교재비) — 원장님 관리자가 정산에서 계산해 bills/<학생id>_<YYYY-MM>에 올리고, 학부모 앱이 보여 줘요
// 원비는 그 달 선불, 식대·교재비는 지난달 것을 같이 받아요 (정산과 같은 계산)
// 안내 기간: 매월 말일 ~ 4일은 기본 색, 5일부터 아직 안 냈으면 빨간색
const pad = n => String(n).padStart(2, '0');
export const ymNext = ym => { const [y, m] = ym.split('-').map(Number); return m === 12 ? (y + 1) + '-01' : y + '-' + pad(m + 1); };
export const ymPrev = ym => { const [y, m] = ym.split('-').map(Number); return m === 1 ? (y - 1) + '-12' : y + '-' + pad(m - 1); };
const lastDay = ym => new Date(+ym.slice(0, 4), +ym.slice(5, 7), 0).getDate();
// 오늘(달력 날짜) 기준으로 안내할 달: 말일이면 다음 달, 아니면 이번 달
export function billYm(d = new Date()) { const ym = d.getFullYear() + '-' + pad(d.getMonth() + 1); return d.getDate() === lastDay(ym) ? ymNext(ym) : ym; }
export function billPhase(d = new Date()) { const ym = d.getFullYear() + '-' + pad(d.getMonth() + 1); const day = d.getDate(); return day === lastDay(ym) || day <= 4 ? 'notice' : 'late'; }
const mo = ym => +ym.slice(5, 7) + '월';
const won = n => (+n || 0).toLocaleString('ko-KR') + '원';
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// 학부모 앱 카드: 다 냈으면 안내 기간(말일~4일)에만 '납부 완료', 그 뒤엔 숨김
export function billCardHtml(b, name, d = new Date()) {
  if (!b || !b.items || !b.items.length) return '';
  const unpaid = b.items.filter(x => !x.paid), phase = billPhase(d), late = phase === 'late' && unpaid.length;
  if (!unpaid.length && phase !== 'notice') return '';
  const left = unpaid.reduce((a, x) => a + (+x.amt || 0), 0);
  const col = late ? '#e5484d' : !unpaid.length ? '#1fbf75' : 'var(--pri,#3348e8)';
  return '<div class="card" style="border:1.5px solid ' + col + (late ? ';background:#fff1f1' : '') + '"><h3 style="display:flex;align-items:center;gap:6px">💳 ' + mo(b.ym) + ' 납부 안내' + (name ? ' <small class="sub" style="font-weight:400">' + esc(name) + '</small>' : '') +
    '<span style="margin-left:auto;font-size:13px;font-weight:700;color:' + col + '">' + (!unpaid.length ? '납부 완료 ✓' : late ? '납부 기한 지남' : '4일까지') + '</span></h3>' +
    b.items.map(x => '<div style="display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid #eef0f6"><span style="flex:1">' + esc(x.l) + (x.sub ? ' <small class="sub">' + esc(x.sub) + '</small>' : '') + '</span><b>' + won(x.amt) + '</b>' + (x.paid ? '<span style="font-size:12px;color:#1fbf75;font-weight:700;min-width:44px;text-align:right">납부 ✓</span>' : '<span style="font-size:12px;color:' + (late ? '#e5484d' : 'var(--sub,#8a8fa3)') + ';font-weight:700;min-width:44px;text-align:right">미납</span>') + '</div>').join('') +
    (unpaid.length ? '<div style="display:flex;align-items:baseline;margin-top:8px"><span>' + (unpaid.length < b.items.length ? '남은 금액' : '합계') + '</span><b style="margin-left:auto;font-size:20px;color:' + col + '">' + won(left) + '</b></div>' +
      '<p class="sub" style="margin:8px 0 0;' + (late ? 'color:#e5484d' : '') + '">' + (late ? '매월 4일까지 납부예요. 결제선생 청구서로 납부해 주세요. 이미 내셨다면 확인 후 바로 반영할게요.' : '결제선생 청구서로 4일까지 납부해 주세요.') + '</p>' : '<p class="sub" style="margin:8px 0 0">감사합니다.</p>') + '</div>';
}
