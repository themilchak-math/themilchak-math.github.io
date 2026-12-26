// 숙제 사진 스캔 모드 — 폰에서 찍은 사진을 '스캔한 것처럼' 바꿔요 (서버로 보내기 전에 폰 안에서 처리)
// 1) 종이 테두리 자동 찾기 → 모서리 4개를 손가락으로 맞출 수 있어요
// 2) 비스듬히 찍힌 종이를 반듯한 직사각형으로 펴기 (원근 보정)
// 3) 그림자·누런 조명을 지우고 글씨를 또렷하게 (흑백 스캔) — '원본 색'으로도 고를 수 있어요
// openScanner(file, {idx, total}) → 처리된 JPEG File, 취소하면 null

// 숙제 글씨가 또렷하게: 원본은 긴 변 4000px까지, 결과는 3200px까지 (확인하면 서버에서 지워져서 용량 걱정 없음)
const MAX_SRC = 4000, MAX_OUT = 3200;

async function loadBitmap(file) {
  try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { }
  return await new Promise((ok, no) => { const u = URL.createObjectURL(file); const im = new Image(); im.onload = () => { ok(im); setTimeout(() => URL.revokeObjectURL(u), 1000); }; im.onerror = no; im.src = u; });
}
// 처리용 캔버스 (긴 변 4000px까지)
function toCanvas(img) {
  const w0 = img.width, h0 = img.height, k = Math.min(1, MAX_SRC / Math.max(w0, h0));
  const c = document.createElement('canvas'); c.width = Math.round(w0 * k); c.height = Math.round(h0 * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c;
}

/* ---------- 종이 테두리 찾기: 밝은 종이 영역 중 가장 큰 덩어리의 네 모서리 ---------- */
export function detectCorners(canvas) {
  const W = canvas.width, H = canvas.height, k = 360 / Math.max(W, H), w = Math.max(2, Math.round(W * k)), h = Math.max(2, Math.round(H * k));
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.drawImage(canvas, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data, g = new Uint8Array(w * h), hist = new Array(256).fill(0);
  for (let i = 0; i < w * h; i++) { const v = (d[i * 4] * 299 + d[i * 4 + 1] * 587 + d[i * 4 + 2] * 114) / 1000 | 0; g[i] = v; hist[v]++; }
  // Otsu 문턱값
  let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sb = 0, wb = 0, best = 0, th = 128; for (let i = 0; i < 256; i++) { wb += hist[i]; if (!wb) continue; const wf = w * h - wb; if (!wf) break; sb += i * hist[i]; const mb = sb / wb, mf = (sum - sb) / wf, v = wb * wf * (mb - mf) * (mb - mf); if (v > best) { best = v; th = i; } }
  const seen = new Uint8Array(w * h); let bestN = 0, bestPts = null; const st = new Int32Array(w * h);
  for (let s = 0; s < w * h; s++) {
    if (seen[s] || g[s] <= th) continue; let top = 0, n = 0; st[top++] = s; seen[s] = 1; let a = Infinity, b = -Infinity, cc = -Infinity, dd = Infinity; const pts = {};
    while (top) { const p = st[--top]; n++; const px = p % w, py = p / w | 0;
      if (px + py < a) { a = px + py; pts.tl = [px, py]; } if (px + py > b) { b = px + py; pts.br = [px, py]; } if (px - py > cc) { cc = px - py; pts.tr = [px, py]; } if (px - py < dd) { dd = px - py; pts.bl = [px, py]; }
      if (px > 0 && !seen[p - 1] && g[p - 1] > th) { seen[p - 1] = 1; st[top++] = p - 1; } if (px < w - 1 && !seen[p + 1] && g[p + 1] > th) { seen[p + 1] = 1; st[top++] = p + 1; }
      if (py > 0 && !seen[p - w] && g[p - w] > th) { seen[p - w] = 1; st[top++] = p - w; } if (py < h - 1 && !seen[p + w] && g[p + w] > th) { seen[p + w] = 1; st[top++] = p + w; } }
    if (n > bestN) { bestN = n; bestPts = pts; }
  }
  const inset = () => { const m = 0.04; return [[W * m, H * m], [W * (1 - m), H * m], [W * (1 - m), H * (1 - m)], [W * m, H * (1 - m)]]; };
  if (!bestPts || bestN < w * h * 0.15 || bestN > w * h * 0.985) return inset(); // 종이를 못 찾았거나 사진 전체가 종이면 살짝 안쪽으로
  // 테두리 바깥 배경이 조금 섞이지 않게 중심 쪽으로 1%씩 당기기
  const pts = [bestPts.tl, bestPts.tr, bestPts.br, bestPts.bl].map(([px, py]) => [px / k, py / k]); const cx = pts.reduce((a, p) => a + p[0], 0) / 4, cy = pts.reduce((a, p) => a + p[1], 0) / 4;
  return pts.map(([px, py]) => [px + (cx - px) * 0.012, py + (cy - py) * 0.012]);
}

/* ---------- 원근 보정 ---------- */
// 출력 사각형(0,0)-(W,H) → 원본 사각형 4점으로 가는 변환 (8개 미지수 방정식)
function homography(src, W, H) {
  const dst = [[0, 0], [W, 0], [W, H], [0, H]]; const A = [], B = [];
  for (let i = 0; i < 4; i++) { const [x, y] = dst[i], [u, v] = src[i]; A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); B.push(u); A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); B.push(v); }
  for (let c = 0; c < 8; c++) { let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r; [A[c], A[p]] = [A[p], A[c]]; [B[c], B[p]] = [B[p], B[c]];
    for (let r = 0; r < 8; r++) { if (r === c) continue; const f = A[r][c] / A[c][c]; for (let k = c; k < 8; k++) A[r][k] -= f * A[c][k]; B[r] -= f * B[c]; } }
  return B.map((b, i) => b / A[i][i]);
}
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export function warp(canvas, q) {
  let W = Math.max(dist(q[0], q[1]), dist(q[3], q[2])), H = Math.max(dist(q[0], q[3]), dist(q[1], q[2]));
  const k = Math.min(1, MAX_OUT / Math.max(W, H)); W = Math.max(20, Math.round(W * k)); H = Math.max(20, Math.round(H * k));
  const h = homography(q, W, H); const sw = canvas.width, sh = canvas.height;
  const sd = canvas.getContext('2d').getImageData(0, 0, sw, sh).data;
  const out = document.createElement('canvas'); out.width = W; out.height = H; const ox = out.getContext('2d'); const od = ox.createImageData(W, H), o = od.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const z = h[6] * x + h[7] * y + 1, u = (h[0] * x + h[1] * y + h[2]) / z, v = (h[3] * x + h[4] * y + h[5]) / z;
    const x0 = Math.max(0, Math.min(sw - 2, u | 0)), y0 = Math.max(0, Math.min(sh - 2, v | 0)), fx = Math.min(1, Math.max(0, u - x0)), fy = Math.min(1, Math.max(0, v - y0));
    const i00 = (y0 * sw + x0) * 4, i10 = i00 + 4, i01 = i00 + sw * 4, i11 = i01 + 4, j = (y * W + x) * 4;
    for (let c = 0; c < 3; c++) o[j + c] = (sd[i00 + c] * (1 - fx) + sd[i10 + c] * fx) * (1 - fy) + (sd[i01 + c] * (1 - fx) + sd[i11 + c] * fx) * fy;
    o[j + 3] = 255;
  }
  ox.putImageData(od, 0, 0); return out;
}

/* ---------- 스캔 효과: 그림자 지우고(배경 나누기) 글씨 또렷하게 ---------- */
export function scanFilter(canvas, mode) {
  const W = canvas.width, H = canvas.height, x = canvas.getContext('2d'); const id = x.getImageData(0, 0, W, H), d = id.data;
  const B = 16, bw = Math.ceil(W / B), bh = Math.ceil(H / B); const bgR = new Float32Array(bw * bh), bgG = new Float32Array(bw * bh), bgB = new Float32Array(bw * bh);
  // 칸마다 밝은 쪽(종이 색) 값을 배경으로: 칸의 최댓값 근처
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) { let r = 0, g = 0, b = 0;
    for (let y = by * B; y < Math.min(H, by * B + B); y += 2) for (let xx = bx * B; xx < Math.min(W, bx * B + B); xx += 2) { const i = (y * W + xx) * 4; if (d[i] + d[i + 1] + d[i + 2] > r + g + b) { r = d[i]; g = d[i + 1]; b = d[i + 2]; } }
    const k = by * bw + bx; bgR[k] = r; bgG[k] = g; bgB[k] = b; }
  // 글씨가 많은 칸은 주변 값으로 (최댓값 블러 2번)
  const smooth = a => { const t = new Float32Array(a.length); for (let pass = 0; pass < 2; pass++) { for (let y = 0; y < bh; y++) for (let xx = 0; xx < bw; xx++) { let s = 0, n = 0, mx = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const yy = y + dy, x2 = xx + dx; if (yy < 0 || x2 < 0 || yy >= bh || x2 >= bw) continue; const v = a[yy * bw + x2]; s += v; n++; if (v > mx) mx = v; } t[y * bw + xx] = (s / n + mx) / 2; } a.set(t); } };
  smooth(bgR); smooth(bgG); smooth(bgB);
  const samp = (a, fx, fy) => { const x0 = Math.min(bw - 1, Math.max(0, fx | 0)), y0 = Math.min(bh - 1, Math.max(0, fy | 0)), x1 = Math.min(bw - 1, x0 + 1), y1 = Math.min(bh - 1, y0 + 1), tx = Math.min(1, Math.max(0, fx - x0)), ty = Math.min(1, Math.max(0, fy - y0)); return (a[y0 * bw + x0] * (1 - tx) + a[y0 * bw + x1] * tx) * (1 - ty) + (a[y1 * bw + x0] * (1 - tx) + a[y1 * bw + x1] * tx) * ty; };
  for (let y = 0; y < H; y++) { const fy = y / B - 0.5; for (let xx = 0; xx < W; xx++) { const fx = xx / B - 0.5, i = (y * W + xx) * 4;
    const r = Math.min(1.15, d[i] / Math.max(40, samp(bgR, fx, fy))), g = Math.min(1.15, d[i + 1] / Math.max(40, samp(bgG, fx, fy))), b = Math.min(1.15, d[i + 2] / Math.max(40, samp(bgB, fx, fy)));
    if (mode === 'color') { // 원본 색: 배경만 하얗게, 색은 살림
      d[i] = Math.min(255, Math.max(0, (r - 0.08) * 290)); d[i + 1] = Math.min(255, Math.max(0, (g - 0.08) * 290)); d[i + 2] = Math.min(255, Math.max(0, (b - 0.08) * 290));
    } else { // 흑백 스캔: 종이는 하얗게, 글씨는 진하게
      const l = r * 0.299 + g * 0.587 + b * 0.114; let v = (l - 0.55) / (0.93 - 0.55); v = Math.max(0, Math.min(1, v)); v = Math.pow(v, 1.6);
      const o = Math.round(v * 255); d[i] = d[i + 1] = d[i + 2] = o;
    } } }
  x.putImageData(id, 0, 0); return canvas;
}

export async function processScan(srcCanvas, corners, mode) {
  const out = warp(srcCanvas, corners); if (mode !== 'raw') scanFilter(out, mode);
  const blob = await new Promise(ok => out.toBlob(ok, 'image/jpeg', 0.92));
  return { blob, canvas: out };
}

/* ---------- 화면: 모서리 맞추기 → 미리보기 ---------- */
const CSS = `.scn{position:fixed;inset:0;z-index:9999;background:#0d0f1a;color:#fff;display:flex;flex-direction:column;font-family:inherit;touch-action:none;user-select:none;-webkit-user-select:none}
.scn h4{margin:0;padding:14px 16px 6px;font-size:17px;display:flex;align-items:center;gap:8px}.scn h4 small{color:#9aa3c7;font-weight:400;font-size:13px}
.scn p{margin:0 16px 8px;color:#b8bfdc;font-size:13px}
.scn .stage{flex:1;position:relative;overflow:hidden;display:flex;align-items:center;justify-content:center}
.scn canvas{max-width:100%;max-height:100%;display:block}
.scn .hd{position:absolute;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;border:3px solid #fff;background:#4d63ff99;box-shadow:0 0 0 2px #0006}
.scn .bt{display:flex;gap:8px;padding:10px 12px calc(12px + env(safe-area-inset-bottom))}
.scn .bt button{flex:1;border:0;border-radius:14px;padding:14px 6px;font:700 15px inherit;font-family:inherit;color:#fff;background:#2a3052}
.scn .bt .pri{background:#4d63ff}.scn .seg{display:flex;gap:6px;margin:0 12px}.scn .seg button{flex:1;border:1.5px solid #3a4170;background:none;color:#c8cdea;border-radius:12px;padding:9px 4px;font:600 13px inherit;font-family:inherit}.scn .seg .on{background:#4d63ff;border-color:#4d63ff;color:#fff}
.scn .busy{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:#0d0f1acc;font-weight:700}`;

export function openScanner(file, info = {}) {
  return new Promise(async resolve => {
    if (!document.getElementById('scnCss')) { const st = document.createElement('style'); st.id = 'scnCss'; st.textContent = CSS; document.head.appendChild(st); }
    const root = document.createElement('div'); root.className = 'scn'; document.body.appendChild(root);
    const done = v => { root.remove(); resolve(v); };
    const tag = info.total > 1 ? '<small>' + (info.idx + 1) + ' / ' + info.total + '</small>' : '';
    root.innerHTML = '<h4>📄 스캔 준비 중… ' + tag + '</h4><div class="stage"><div class="busy">사진을 불러오는 중…</div></div>';
    let src; try { src = toCanvas(await loadBitmap(file)); } catch (e) { done(file); return; } // 못 읽으면 원본 그대로
    let q = detectCorners(src), mode = 'gray';
    const step1 = () => {
      root.innerHTML = '<h4>📐 종이 모서리 맞추기 ' + tag + '</h4><p>파란 점 4개를 종이 모서리에 맞춰 주세요. 자동으로 찾아 두었어요.</p><div class="stage"><canvas></canvas></div><div class="bt"><button data-k="x">빼기</button><button data-k="all">전체 사진</button><button class="pri" data-k="next">다음 ›</button></div>';
      const stage = root.querySelector('.stage'), cv = root.querySelector('canvas');
      const fit = Math.min((stage.clientWidth - 24) / src.width, (stage.clientHeight - 24) / src.height); cv.width = Math.round(src.width * fit); cv.height = Math.round(src.height * fit);
      const cx = cv.getContext('2d'); const hs = q.map(() => { const e = document.createElement('div'); e.className = 'hd'; stage.appendChild(e); return e; });
      const draw = () => { cx.drawImage(src, 0, 0, cv.width, cv.height); cx.fillStyle = '#0008'; cx.beginPath(); cx.rect(0, 0, cv.width, cv.height); cx.moveTo(q[0][0] * fit, q[0][1] * fit); for (const i of [3, 2, 1, 0]) cx.lineTo(q[i][0] * fit, q[i][1] * fit); cx.fill('evenodd'); cx.strokeStyle = '#4d63ff'; cx.lineWidth = 3; cx.beginPath(); q.forEach((p, i) => i ? cx.lineTo(p[0] * fit, p[1] * fit) : cx.moveTo(p[0] * fit, p[1] * fit)); cx.closePath(); cx.stroke();
        const r = cv.getBoundingClientRect(), sr = stage.getBoundingClientRect(); hs.forEach((e, i) => { e.style.left = (r.left - sr.left + q[i][0] * fit) + 'px'; e.style.top = (r.top - sr.top + q[i][1] * fit) + 'px'; }); };
      draw();
      let drag = -1;
      stage.onpointerdown = ev => { const r = cv.getBoundingClientRect(); const px = (ev.clientX - r.left) / fit, py = (ev.clientY - r.top) / fit; let bi = -1, bd = 60 / fit; q.forEach((p, i) => { const dd = Math.hypot(p[0] - px, p[1] - py); if (dd < bd) { bd = dd; bi = i; } }); drag = bi; if (bi >= 0) stage.setPointerCapture(ev.pointerId); };
      stage.onpointermove = ev => { if (drag < 0) return; const r = cv.getBoundingClientRect(); q[drag] = [Math.max(0, Math.min(src.width, (ev.clientX - r.left) / fit)), Math.max(0, Math.min(src.height, (ev.clientY - r.top) / fit))]; draw(); };
      stage.onpointerup = stage.onpointercancel = () => { drag = -1; };
      root.querySelector('[data-k=x]').onclick = () => done(null);
      root.querySelector('[data-k=all]').onclick = () => { q = [[0, 0], [src.width, 0], [src.width, src.height], [0, src.height]]; draw(); };
      root.querySelector('[data-k=next]').onclick = step2;
    };
    const step2 = async () => {
      root.innerHTML = '<h4>✨ 스캔 결과 ' + tag + '</h4><div class="seg"><button data-m="gray">흑백 스캔</button><button data-m="color">원본 색</button><button data-m="raw">보정 없이</button></div><div class="stage" style="margin-top:8px"><div class="busy">스캔하는 중…</div></div><div class="bt"><button data-k="back">‹ 모서리 다시</button><button class="pri" data-k="ok">이 사진 쓰기</button></div>';
      const stage = root.querySelector('.stage'), okB = root.querySelector('[data-k=ok]'); let res = null, failed = false, seq = 0;
      // seq: 방식 버튼을 빨리 바꿔 눌러도 마지막에 고른 것만 화면·결과에 남게. 실패하면(메모리 부족 등) 안내하고 원본 사진으로 계속할 수 있게
      const run = async () => {
        const my = ++seq; res = null; failed = false; okB.textContent = '이 사진 쓰기';
        root.querySelectorAll('[data-m]').forEach(b => b.classList.toggle('on', b.dataset.m === mode)); stage.innerHTML = '<div class="busy">스캔하는 중…</div>'; await new Promise(r => setTimeout(r, 30));
        if (my !== seq) return;
        let r = null; try { r = await processScan(src, q, mode); if (!r || !r.blob || !r.blob.size) throw new Error('empty'); } catch (e) { console.warn('scan', e); r = null; }
        if (my !== seq) return;
        if (!r) { failed = true; okB.textContent = '원본 사진 쓰기'; stage.innerHTML = '<div class="busy" style="flex-direction:column;gap:10px;text-align:center;padding:0 24px"><span>스캔하지 못했어요</span><span style="font-weight:400;font-size:14px;line-height:1.5">다른 방식을 눌러 다시 해 보거나,<br>아래 [원본 사진 쓰기]를 누르면 찍은 사진을 그대로 써요.</span></div>'; return; }
        res = r; stage.innerHTML = ''; const c = res.canvas; c.style.background = '#fff'; stage.appendChild(c);
      };
      root.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { mode = b.dataset.m; run(); });
      root.querySelector('[data-k=back]').onclick = () => { seq++; step1(); };
      okB.onclick = () => { if (failed) return done(file); if (!res) return; done(new File([res.blob], 'scan.jpg', { type: 'image/jpeg' })); };
      await run();
    };
    step1();
  });
}
