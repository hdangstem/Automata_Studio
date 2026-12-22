'use strict';
// TRỤC NAN + O-RING (kinh nghiệm từ Santa Sleigh Kit). Trục = một nan ván 3,7 × bề dày ván.
//  - lỗ chữ nhật: khoá vào trục, quay theo. Lỗ tròn > đường chéo 4,76: trục quay trơn trong đó.
//  - O-ring 3 × 1 nằm trong khấc sâu 0,7 ở hai cạnh nan, vai khấc giữ vòng. O-ring rộng 5,0 nên CHUI LỌT lỗ quay trơn 5,06:
//    chỉ giữ được miếng khoá lỗ chữ nhật. Cạnh lỗ quay trơn phải có vòng đệm gỗ lỗ chữ nhật.
(function () {
  const AS = window.AS;
  const S = AS.SHAFT = { w: 3.7, id: 3, cs: 1, nd: .7, nl: 1.2, end: 1.5, lock: .03 };
  AS.shaftDiag = t => Math.hypot(S.w, t);
  AS.lockHole = (t, x = 0, y = 0, deg = 0) => { const a = AS.rad(deg), c = Math.cos(a), s = Math.sin(a); return AS.rectPts(-S.w / 2 - S.lock, -t / 2 - S.lock, S.w / 2 + S.lock, t / 2 + S.lock).map(p => [x + p[0] * c - p[1] * s, y + p[0] * s + p[1] * c]); };
  // nan từ x = 0 tới L, seats = [[u0, u1]...] là khấc O-ring
  AS.shaftStrip = (L, seats) => { const h = S.w / 2, q = seats.slice().sort((a, b) => a[0] - b[0]), lo = [], up = []; q.forEach(([a, b]) => { lo.push([a, -h], [a, S.nd - h], [b, S.nd - h], [b, -h]); up.push([a, h], [a, h - S.nd], [b, h - S.nd], [b, h]); }); return [[0, -h], ...lo, [L, -h], [L, h], ...up.reverse(), [0, h]]; };
  // vòng cao su, trục z, tâm ở gốc
  AS.ringMesh = (R, r, n = 26, k = 8) => { const v = [], P = (i, j) => { const a = 2 * Math.PI * i / n, b = 2 * Math.PI * j / k, c = Math.cos(b), d = R + r * c; return [d * Math.cos(a), d * Math.sin(a), r * Math.sin(b), c * Math.cos(a), c * Math.sin(a), Math.sin(b)]; }; for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) { const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1); v.push(...a, ...b, ...c, ...a, ...c, ...d); } return v; };
  AS.oringCheck = t => { const W = [], neck = S.w - 2 * S.nd, s = 2 * (neck + t) / (Math.PI * S.id) - 1; if (s < .05 || s > .25) W.push(`O-ring ${S.id} × ${S.cs} giãn ${AS.fmt(s * 100, 0)}% ở cổ trục (nên 5–25%): ván ${AS.fmt(t)} mm cần cỡ O-ring khác.`); if (neck < 2) W.push('Cổ trục chỗ khấc O-ring quá mảnh, dễ gãy.'); return W; };
  AS.oringPart = (n, place) => ({ name: `O-ring ${S.id} × ${S.cs} mm`, make: 'buy', fit: 'Trục', mesh: AS.ringMesh((AS.SHAFT.id / 2 + .9), S.cs / 2), color: [.12, .13, .15], qty: n, place, note: 'lăn qua đầu trục vào khấc; mua dư vài cái' });
  // lỗ khớp motor: một mặt vát (chữ D) hoặc hai mặt vát. c = độ hở mỗi phía
  AS.motorBore = (M, c) => { const f = (M.flat == null ? M.shaft / 2 - .5 : M.flat) + c; return AS.circlePts(0, 0, M.shaft / 2 + c, 40).map(p => [p[0], Math.max(M.two ? -f : -1e9, Math.min(f, p[1]))]); };
  // lỗ khoá của bộ phận "Trục": lục giác / vuông / nan
  AS.keyPoly = (k, x, y, deg, grow = 0) => k.w ? AS.lockHole(k.t, x, y, deg) : AS.ngon(x, y, k.s + 2 * k.ho + grow, k.n, deg);
})();
