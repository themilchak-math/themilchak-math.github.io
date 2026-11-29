// 숙제 사진 제출 — 폰 앱·관리자 공용
// 학생이 '완료했어요'를 누르면 푼 페이지 사진을 올려 제출 → 원장님이 보고 [확인] 또는 [다시 제출]
// 사진은 Cloudflare R2 h/<숙제id>/ 에 두었다가, 원장님이 확인하거나 다시 제출을 요청하면 서버에서 지워요 (용량 절약)
import { PUSH_URL } from './push.js';
import { freshToken, fileUrl, shrinkImage } from './board.js';

export const HW_MAX = 10;

export async function uploadHwPhoto(auth, hid, file) {
  const tok = await freshToken(auth);
  const s = await shrinkImage(file, 1600, 0.8); if (!s) throw new Error('사진 파일만 올릴 수 있어요');
  const r = await fetch(PUSH_URL + '/hw-photo?hw=' + encodeURIComponent(hid), { method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'image/jpeg' }, body: s.blob });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.k) throw new Error(j.error || '사진을 올리지 못했어요');
  return { k: j.k, w: s.w, h: s.h, size: j.size || s.blob.size };
}
export async function clearHwPhotos(auth, hid) {
  const tok = await freshToken(auth);
  await fetch(PUSH_URL + '/hw-clear', { method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify({ hw: hid }) }).catch(() => { });
}
// 제출 사진 작게 보기 (누르면 크게 넘겨 보기 — board.js lightbox가 data-lb를 받아요)
export function hwPhotosHtml(h, esc) {
  const ps = h.photos || []; if (!ps.length) return '';
  const g = esc(ps.map(p => p.k).join(','));
  return '<div class="bimgs" style="margin-top:6px">' + ps.map(p => '<span class="bth" data-lb="' + esc(p.k) + '" data-g="' + g + '"><img loading="lazy" src="' + esc(fileUrl(p.k)) + '" alt=""></span>').join('') + '</div>';
}
