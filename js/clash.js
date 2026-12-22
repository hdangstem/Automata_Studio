// Kiểm tra cắn nhau trên hình thật của từng chi tiết (chỉ dùng từ dòng lệnh: node studio.js cham <dự án>).
// Lấy điểm trên mép mọi chi tiết rồi hỏi điểm đó có nằm TRONG lòng tấm ván khác không. Không thấy hai khối đặc không phải ván cắn nhau.
(function () {
  const AS = window.AS;
  const lerp = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u);
  function samples(o) {
    const r = [];
    if (o.pts) [o.pts, ...(o.holes || [])].forEach(P => P.forEach((a, i) => { const b = P[(i + 1) % P.length], n = Math.max(1, Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) / 2)); for (let k = 0; k < n; k++) for (const z of [.1, o.t / 2, o.t - .1]) r.push([...lerp(a, b, k / n), z]); }));
    else { const v = o.verts ? o.verts() : o.mesh, K = i => [v[i], v[i + 1], v[i + 2]]; for (let i = 0; i < v.length; i += 18) { const T = [K(i), K(i + 6), K(i + 12)]; T.forEach((a, e) => { const b = T[(e + 1) % 3], n = Math.max(1, Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 3)); for (let k = 0; k < n; k++) r.push(lerp(a, b, k / n)); }); } }
    return r;
  }
  const inside = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const edge = (P, x, y) => { let d = 1e9; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[j], b = P[i], ux = b[0] - a[0], uy = b[1] - a[1], u = Math.max(0, Math.min(1, ((x - a[0]) * ux + (y - a[1]) * uy) / (ux * ux + uy * uy || 1))); d = Math.min(d, Math.hypot(x - a[0] - u * ux, y - a[1] - u * uy)); } return d; };
  AS.clash = function (st, step, tol) {
    const list = AS.buildParts(st).list.filter(o => !o.fabric && !o.hide3d && (o.pts || o.verts || o.mesh)), S = list.map(samples), hit = {};
    const box = list.map(o => o.pts && [0, 1].flatMap(k => [Math.min(...o.pts.map(p => p[k])), Math.max(...o.pts.map(p => p[k]))]));
    for (let kf = 0; kf < 360; kf += step || 15) {
      const W = []; list.forEach((o, n) => (o.place ? o.place(kf) : o.M || []).forEach(M => { const q = S[n], w = new Float64Array(q.length * 3), b = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9]; q.forEach((p, i) => { for (let k = 0; k < 3; k++) { const v = w[i * 3 + k] = M[k] * p[0] + M[4 + k] * p[1] + M[8 + k] * p[2] + M[12 + k]; b[2 * k] = Math.min(b[2 * k], v); b[2 * k + 1] = Math.max(b[2 * k + 1], v); } }); W.push({ o, n, M, w, b }); }));
      for (const B of W) if (B.o.pts) for (const A of W) {
        if (A === B || (A.o.fit && B.o.name.startsWith(A.o.fit)) || [0, 2, 4].some(k => A.b[k] > B.b[k + 1] || A.b[k + 1] < B.b[k])) continue;
        const M = B.M, q = box[B.n], H = B.o.holes || []; let worst = 0;
        for (let i = 0; i < A.w.length; i += 3) { const dx = A.w[i] - M[12], dy = A.w[i + 1] - M[13], dz = A.w[i + 2] - M[14], z = M[8] * dx + M[9] * dy + M[10] * dz; if (z < .15 || z > B.o.t - .15) continue; const x = M[0] * dx + M[1] * dy + M[2] * dz, y = M[4] * dx + M[5] * dy + M[6] * dz;
          if (x < q[0] || x > q[1] || y < q[2] || y > q[3] || !inside(B.o.pts, x, y) || H.some(h => inside(h, x, y))) continue; const d = Math.min(edge(B.o.pts, x, y), ...H.map(h => edge(h, x, y))); if (d > worst) worst = d; }
        if (worst > (tol || .25)) { const k = [A.o.name, B.o.name].sort().join(' × '); hit[k] = hit[k] || { d: 0, a: new Set() }; hit[k].d = Math.max(hit[k].d, worst); hit[k].a.add(kf); }
      }
    }
    // lỗ phải có trục: o.need = [[x, y, bán kính]] trên tấm. Đúng khi có một ty xuyên hết bề dày, nằm gọn trong lỗ
    const miss = {};
    for (const kf of [0, 90, 180, 270]) { const rods = []; list.forEach((o, n) => { if (!o.pts || o.shaft) (o.place ? o.place(kf) : o.M || []).forEach(M => rods.push([M, S[n]])); });
      list.forEach(o => (o.need || []).length && (o.place ? o.place(kf) : o.M).forEach((M, c) => o.need.forEach(([x, y, r], h) => {
        const ok = rods.some(([N, q]) => { let lo = 1e9, hi = -1e9; for (const p of q) { const w = [0, 1, 2].map(k => N[k] * p[0] + N[4 + k] * p[1] + N[8 + k] * p[2] + N[12 + k] - M[12 + k]), l = [0, 4, 8].map(k => M[k] * w[0] + M[k + 1] * w[1] + M[k + 2] * w[2]); if (Math.hypot(l[0] - x, l[1] - y) < r + .25) { lo = Math.min(lo, l[2]); hi = Math.max(hi, l[2]); } } return lo < .2 && hi > o.t - .2; });
        if (!ok) { const k = `${o.name}, miếng ${c + 1}, lỗ ${h + 1}`; (miss[k] = miss[k] || []).push(kf); } }))); }
    const L = Object.entries(hit).map(([k, v]) => ({ pair: k, depth: v.d, angles: [...v.a] })).sort((a, b) => b.depth - a.depth); L.miss = Object.keys(miss); return L;
  };
})();
