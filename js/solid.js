'use strict';
// Khối đặc dùng chung cho 3D, STL và bộ phận. Không đụng tới DOM nên chạy được cả trong Node (lệnh studio).
// Lưới tam giác = mảng phẳng [x,y,z,nx,ny,nz]*3n. Ma trận 4x4 theo cột.
(function () {
  const AS = window.AS;
  const m4 = AS.m4 = {
    id: () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
    tr: (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1],
    basis: (a, b, c, o) => [a[0], a[1], a[2], 0, b[0], b[1], b[2], 0, c[0], c[1], c[2], 0, o[0], o[1], o[2], 1],
    mul: (a, b) => { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; },
    ap: (m, p) => [0, 1, 2].map(r => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]),
    rot: (ax, deg) => { const a = AS.rad(deg), c = Math.cos(a), s = Math.sin(a); return ax === 'x' ? [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1] : ax === 'y' ? [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1] : [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; },
  };
  const V = AS.V3 = {
    add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    len: a => Math.hypot(a[0], a[1], a[2]), unit: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  };
  AS.area2 = P => { let a = 0; for (let i = 0, k = P.length - 1; i < P.length; k = i++) a += P[k][0] * P[i][1] - P[i][0] * P[k][1]; return a; };
  const ccw = (P, s) => (AS.area2(P) * s < 0 ? P.slice().reverse() : P);
  AS.circlePts = (x, y, r, n = 32) => Array.from({ length: n }, (_, i) => [x + r * Math.cos(2 * Math.PI * i / n), y + r * Math.sin(2 * Math.PI * i / n)]);
  AS.ngon = (x, y, flat, n, deg) => Array.from({ length: n }, (_, i) => { const a = AS.rad(deg) + (i + .5) * 2 * Math.PI / n, R = flat / 2 / Math.cos(Math.PI / n); return [x + R * Math.cos(a), y + R * Math.sin(a)]; });
  AS.rectPts = (x0, y0, x1, y1, r) => r ? AS.capsule([[x0 + r, y0 + r], [x1 - r, y0 + r], [x1 - r, y1 - r], [x0 + r, y1 - r]], [r, r, r, r], 24) : [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

  // chia tam giác đa giác có lỗ: nối lỗ vào biên bằng cầu ngắn nhất rồi cắt tai
  AS.triangulate = function (outer, holes = []) {
    let P = ccw(outer, 1).map(p => p.slice()); const H = holes.map(h => ccw(h, -1));
    const cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), same = (a, b) => Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9;
    const hit = (a, b, Q) => { for (let i = 0, k = Q.length - 1; i < Q.length; k = i++) { const c = Q[k], d = Q[i]; if (same(a, c) || same(a, d) || same(b, c) || same(b, d)) continue; if (cr(a, b, c) * cr(a, b, d) < 0 && cr(c, d, a) * cr(c, d, b) < 0) return true; } return false; };
    H.sort((a, b) => Math.max(...b.map(p => p[0])) - Math.max(...a.map(p => p[0])));
    H.forEach((h, hi) => {
      const c = []; h.forEach((p, i) => P.forEach((q, k) => c.push([(p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2, i, k]))); c.sort((a, b) => a[0] - b[0]);
      const e = c.find(([, i, k]) => !hit(h[i], P[k], P) && !H.slice(hi).some(q => hit(h[i], P[k], q))); if (!e) return;
      const [, i, k] = e; P = [...P.slice(0, k + 1), ...h.slice(i), ...h.slice(0, i + 1), ...P.slice(k)].map(p => p.slice());
    });
    const idx = P.map((_, i) => i), out = []; let guard = P.length * 3;
    while (idx.length > 3 && guard-- > 0) {
      let cut = false;
      for (let i = 0; i < idx.length; i++) {
        const a = P[idx[(i - 1 + idx.length) % idx.length]], b = P[idx[i]], c = P[idx[(i + 1) % idx.length]]; const ar = cr(a, b, c); if (ar < -1e-12) continue;
        if (ar > 1e-12 && idx.some(q => { const p = P[q]; return !same(p, a) && !same(p, b) && !same(p, c) && cr(a, b, p) >= 0 && cr(b, c, p) >= 0 && cr(c, a, p) >= 0; })) continue;
        if (ar > 1e-12) out.push([a, b, c]); idx.splice(i, 1); cut = true; break;
      }
      if (!cut) break;
    }
    if (idx.length === 3) out.push(idx.map(i => P[i])); return out;
  };
  // tấm phẳng dày t (z 0..t) có lỗ
  const dedupe = P => P.filter((p, i) => { const q = P[(i + 1) % P.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 2e-3; });
  AS.plateMesh = function (pts, holes, t) {
    pts = dedupe(pts); holes = (holes || []).map(dedupe);
    const v = [], T = AS.triangulate(pts, holes);
    T.forEach(([a, b, c]) => { [a, b, c].forEach(p => v.push(p[0], p[1], t, 0, 0, 1)); [a, c, b].forEach(p => v.push(p[0], p[1], 0, 0, 0, -1)); });
    [ccw(pts, 1), ...(holes || []).map(h => ccw(h, -1))].forEach(P => { for (let i = 0, k = P.length - 1; i < P.length; k = i++) {
      const a = P[k], b = P[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / L, ny = -(b[0] - a[0]) / L;
      [[a, 0], [b, 0], [b, t], [a, 0], [b, t], [a, t]].forEach(([p, z]) => v.push(p[0], p[1], z, nx, ny, 0)); } });
    return v;
  };
  AS.moveMesh = (v, M) => { const o = []; for (let i = 0; i < v.length; i += 6) { const p = m4.ap(M, [v[i], v[i + 1], v[i + 2]]); for (let r = 0; r < 3; r++) o.push(p[r]); for (let r = 0; r < 3; r++) o.push(M[r] * v[i + 3] + M[4 + r] * v[i + 4] + M[8 + r] * v[i + 5]); } return o; };
  // trụ (hoặc nón cụt) giữa hai điểm
  AS.rodMesh = function (a, b, r0, r1 = r0, n = 16) {
    const z = V.unit(V.sub(b, a)), x = V.unit(V.cross(Math.abs(z[1]) < .9 ? [0, 1, 0] : [1, 0, 0], z)), y = V.cross(z, x), v = [];
    const at = (o, r, i) => { const q = 2 * Math.PI * i / n, d = V.add(V.mul(x, Math.cos(q)), V.mul(y, Math.sin(q))); return [V.add(o, V.mul(d, r)), d]; };
    for (let i = 0; i < n; i++) { const [a0, d0] = at(a, r0, i), [a1, d1] = at(a, r0, i + 1), [b0] = at(b, r1, i), [b1] = at(b, r1, i + 1);
      [[a0, d0], [a1, d1], [b1, d1], [a0, d0], [b1, d1], [b0, d0]].forEach(([p, d]) => v.push(...p, ...d)); const zn = V.mul(z, -1);
      [a, a1, a0].forEach(p => v.push(...p, ...zn)); [b, b0, b1].forEach(p => v.push(...p, ...z)); }
    return v;
  };
  AS.boxMesh = (x, y, z) => AS.moveMesh(AS.plateMesh([[-x / 2, -y / 2], [x / 2, -y / 2], [x / 2, y / 2], [-x / 2, y / 2]], [], z), m4.tr(0, 0, -z / 2));
  // mặt lưới trên + dưới khép kín: f(i,k) -> [đỉnh trên, đỉnh dưới]
  AS.shellMesh = function (ni, nk, f) {
    const G = Array.from({ length: ni + 1 }, (_, i) => Array.from({ length: nk + 1 }, (_, k) => f(i / ni, k / nk))), v = [];
    const tri = (a, b, c) => { const n = V.unit(V.cross(V.sub(b, a), V.sub(c, a))); [a, b, c].forEach(p => v.push(...p, ...n)); }, quad = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); };
    for (let i = 0; i < ni; i++) for (let k = 0; k < nk; k++) { const q = [G[i][k], G[i + 1][k], G[i + 1][k + 1], G[i][k + 1]]; quad(q[0][0], q[3][0], q[2][0], q[1][0]); quad(q[0][1], q[1][1], q[2][1], q[3][1]); }
    for (let i = 0; i < ni; i++) { quad(G[i][0][1], G[i][0][0], G[i + 1][0][0], G[i + 1][0][1]); quad(G[i][nk][0], G[i][nk][1], G[i + 1][nk][1], G[i + 1][nk][0]); }
    for (let k = 0; k < nk; k++) { quad(G[0][k][0], G[0][k][1], G[0][k + 1][1], G[0][k + 1][0]); quad(G[ni][k][1], G[ni][k][0], G[ni][k + 1][0], G[ni][k + 1][1]); }
    return v;
  };
  AS.meshVolume = v => { let s = 0; for (let i = 0; i < v.length; i += 18) { const a = [v[i], v[i + 1], v[i + 2]], b = [v[i + 6], v[i + 7], v[i + 8]], c = [v[i + 12], v[i + 13], v[i + 14]]; s += V.dot(a, V.cross(b, c)) / 6; } return s; };
  AS.stl = function (v, name) {                   // STL nhị phân, mm
    const n = v.length / 18, b = new DataView(new ArrayBuffer(84 + 50 * n)); for (let i = 0; i < 80; i++) b.setUint8(i, (name.charCodeAt(i) || 32) & 127); b.setUint32(80, n, true);
    for (let i = 0; i < n; i++) { const o = 84 + 50 * i, q = i * 18, P = [0, 6, 12].map(k => [v[q + k], v[q + k + 1], v[q + k + 2]]), N = V.unit(V.cross(V.sub(P[1], P[0]), V.sub(P[2], P[0]))); [N, ...P].flat().forEach((x, k) => b.setFloat32(o + 4 * k, x, true)); }
    return new Uint8Array(b.buffer);
  };
  // hộp ngón: 6 tấm, kích thước NGOÀI w (x) × h (y) × d (z), ván t. Trả về đa giác + ma trận đặt chỗ (gốc = tâm đáy)
  AS.fingerBox = function (w, h, d, t, f = 12) {
    const panel = (W, H, e) => {                  // e = [dưới, phải, trên, trái], 1 = ngón nhô ra ở hai đầu
      const seg = L => { let n = 2 * Math.floor(L / (2 * f)) + 1; return Math.max(3, n); }, P = [];
      const C = [[0, 0], [W, 0], [W, H], [0, H]], D = [[1, 0], [0, 1], [-1, 0], [0, -1]], N = [[0, 1], [-1, 0], [0, -1], [1, 0]], dep = (k, i) => ((i % 2 === 0) === !!e[k] ? 0 : t);
      for (let k = 0; k < 4; k++) {
        const L = k % 2 ? H : W, n = seg(L), pv = (k + 3) % 4, at = (s, q) => [C[k][0] + D[k][0] * s + N[k][0] * q, C[k][1] + D[k][1] * s + N[k][1] * q];
        P.push(at(dep(pv, 0), dep(k, 0)));
        for (let i = 1; i < n; i++) P.push(at(L * i / n, dep(k, i - 1)), at(L * i / n, dep(k, i)));
      }
      return P;
    };
    const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], nX = [-1, 0, 0], nZ = [0, 0, -1];
    return {
      day: { pts: panel(w, d, [1, 1, 1, 1]), M: m4.basis(X, nZ, Y, [-w / 2, 0, d / 2]) }, nap: { pts: panel(w, d, [1, 1, 1, 1]), M: m4.basis(X, nZ, Y, [-w / 2, h - t, d / 2]) },
      truoc: { pts: panel(w, h, [0, 1, 0, 1]), M: m4.basis(X, Y, Z, [-w / 2, 0, d / 2 - t]) }, sau: { pts: panel(w, h, [0, 1, 0, 1]), M: m4.basis(X, Y, Z, [-w / 2, 0, -d / 2]) },
      trai: { pts: panel(d, h, [0, 0, 0, 0]), M: m4.basis(nZ, Y, X, [-w / 2, 0, d / 2]) }, phai: { pts: panel(d, h, [0, 0, 0, 0]), M: m4.basis(nZ, Y, X, [w / 2 - t, 0, d / 2]) },
    };
  };
  // khoảng cách 2 đoạn thẳng 3D (dùng kiểm tra va chạm ty, trục)
  AS.segDist = function (p, q, a, b) {
    const d1 = V.sub(q, p), d2 = V.sub(b, a), r = V.sub(p, a), A = V.dot(d1, d1), E = V.dot(d2, d2), F = V.dot(d2, r), cl = x => Math.max(0, Math.min(1, x)); let s, t;
    if (A < 1e-9 && E < 1e-9) return V.len(r); const c = V.dot(d1, r);
    if (A < 1e-9) { s = 0; t = cl(F / E); } else if (E < 1e-9) { t = 0; s = cl(-c / A); }
    else { const B = V.dot(d1, d2), D = A * E - B * B; s = D > 1e-9 ? cl((B * F - c * E) / D) : 0; t = (B * s + F) / E; if (t < 0) { t = 0; s = cl(-c / A); } else if (t > 1) { t = 1; s = cl((B - c) / A); } }
    return V.len(V.sub(V.add(p, V.mul(d1, s)), V.add(a, V.mul(d2, t))));
  };
})();
