'use strict';
// THƯỚC ĐO cho cả 2D và 3D. Bấm cạnh → dài; cung/lỗ → Ø; mặt → kích thước, diện tích; điểm → rồi bấm vật thứ hai để đo khoảng cách giữa hai vật.
// Mọi vật đo là một "thực thể" trong toạ độ thật (mm): { type: 'pt', p } | { type: 'edge', a, b } | { type: 'arc', c, r, n, P } | { type: 'face', n, p, P, area, w, h, t }
(function () {
  const AS = window.AS, V = AS.V3, m4 = AS.m4, $ = id => document.getElementById(id), M = AS.meas = { on: false, sel: [], hover: null, stamp: '' };
  const f = (v, d = 2) => (+v.toFixed(d)).toLocaleString('vi-VN', { maximumFractionDigits: d }), mid = (a, b) => V.mul(V.add(a, b), .5), len = (a, b) => V.len(V.sub(a, b));

  // ---------- đường viền: gộp các cạnh ngắn thành cung ----------
  const segCache = new WeakMap();
  function segs(P) {                               // → [{ i0, n, arc: {c, r, full} | null }]
    if (segCache.has(P)) return segCache.get(P); const n = P.length, E = P.map((p, i) => { const q = P[(i + 1) % n]; return [q[0] - p[0], q[1] - p[1]]; }), L = E.map(e => Math.hypot(e[0], e[1])), T = E.map((e, i) => { const q = E[(i + 1) % n]; return AS.deg(Math.atan2(e[0] * q[1] - e[1] * q[0], e[0] * q[0] + e[1] * q[1])); });
    const soft = i => Math.abs(T[i]) > .3 && Math.abs(T[i]) < 26 && L[i] > 1e-6 && L[(i + 1) % n] > 1e-6 && Math.max(L[i], L[(i + 1) % n]) / Math.min(L[i], L[(i + 1) % n]) < 2.2, join = i => { const a = T[(i - 1 + n) % n], b = T[i]; return soft(i) && (!soft((i - 1 + n) % n) || (Math.sign(a) === Math.sign(b) && Math.abs(a - b) < 6)); };
    const J = E.map((_, i) => join(i)), out = [], s0 = J.findIndex(x => !x);
    if (s0 < 0) out.push(mk(0, n, true)); else for (let k = 1; k <= n;) { const i = (s0 + k) % n; let c = 1; while (c < n && J[(i + c - 1) % n]) c++; out.push(mk(i, c, false)); k += c; }
    function mk(i, c, full) { if (c < 4) return { i0: i, n: c, arc: null }; const a = P[i], b = P[(i + Math.floor(c / 2)) % n], d = P[(i + (full ? Math.floor(c / 3) : c)) % n], D = 2 * (a[0] * (b[1] - d[1]) + b[0] * (d[1] - a[1]) + d[0] * (a[1] - b[1])); if (Math.abs(D) < 1e-9) return { i0: i, n: c, arc: null };
      const s = p => p[0] * p[0] + p[1] * p[1], x = (s(a) * (b[1] - d[1]) + s(b) * (d[1] - a[1]) + s(d) * (a[1] - b[1])) / D, y = (s(a) * (d[0] - b[0]) + s(b) * (a[0] - d[0]) + s(d) * (b[0] - a[0])) / D, r = Math.hypot(a[0] - x, a[1] - y);
      for (let k = 0; k <= c; k++) { const p = P[(i + k) % n]; if (Math.abs(Math.hypot(p[0] - x, p[1] - y) - r) > Math.max(.06, r * .02)) return { i0: i, n: c, arc: null, wavy: true }; } return { i0: i, n: c, arc: { c: [x, y], r, full } }; }
    segCache.set(P, out); return out;
  }

  // ---------- vật thể trong khung nhìn ----------
  // plate: { P, holes, t, M, name }   mesh: { v, M, name }   pts: [[x, y, z]...]
  function scene2D(st) {
    const m = st.m, fr = AS.frameAt(st.sim, st.k), L = [];
    m.links.forEach(l => { const bi = st.sim.C.bIndex.get(l.id), T = AS.bodyMatrix(st.sim, bi === undefined ? -1 : bi, fr), Mx = [T[0], T[1], 0, 0, T[2], T[3], 0, 0, 0, 0, 1, 0, T[4], T[5], 0, 1]; if (AS.hasEcc(m, l) && !l.shape) AS.linkPolys(m, l, 48).forEach(q => L.push({ P: q.pts, holes: [], t: 0, M: Mx, name: l.name })); else AS.linkPolys(m, l, 48).forEach(q => L.push({ P: q.pts, holes: AS.bodyIds(m, l).map(id => AS.J(m, id)).filter(j => j && AS.holeD(m, j) > 0).map(j => hole(j.x, j.y, AS.holeD(m, j) / 2)), t: 0, M: Mx, name: l.name })); });
    return { L, pts: m.joints.map(j => { const p = AS.jointPos(st.sim, fr, j.id); return { p: [p.x, p.y, 0], name: j.name }; }) };
  }
  const hc = new Map(), hole = (x, y, r) => { const k = [x, y, r].join(); let h = hc.get(k); if (!h) { if (hc.size > 500) hc.clear(); hc.set(k, h = AS.circlePts(x, y, r, 40)); } return h; };
  function scene3D(st) {
    const m = st.m, L = [], pts = [];
    if (!m.rig && m.links.length) {
      const X = AS.layers(st), n = Math.max(1, AS.arr(m).n), t = m.settings.sheet, pitch = AS.arrPitch(st), z0 = (n - 1) * pitch / 2;
      for (let i = 0; i < n; i++) { const fr = AS.sliceFrame(m, st.sim, st.kf, i), z = z0 - i * pitch, sm = AS.sliceModel(m, i), k = AS.tipScale(m, i); X.items.forEach(it => { const T = AS.bodyMatrix(st.sim, it.bi, fr), P = k !== 1 && it.link.joints.some(id => AS.isTip(AS.J(m, id))) ? AS.linkPolys(sm, it.link)[0].pts : it.poly; L.push({ P, holes: it.disc ? [] : AS.bodyIds(m, it.link).map(id => AS.J(m, id)).filter(j => j && AS.holeD(m, j) > 0).map(j => hole(j.x, j.y, AS.holeD(m, j) / 2)), t: t * .94, T: t, M: [T[0], T[1], 0, 0, T[2], T[3], 0, 0, 0, 0, 1, 0, T[4], T[5], z + it.slot * t, 1], name: it.link.name }); });
        m.joints.forEach(j => { if (j.hw === 'none') return; const p = AS.jointPos(st.sim, fr, j.id); pts.push({ p: [p.x, p.y, z + X.thick + 1], name: j.name }); }); }
    }
    if (m.rig || (m.parts || []).length) AS.buildParts(st).list.forEach(o => { if (o.hide3d || o.hide) return; (o.place ? o.place(st.kf) : o.M).forEach(Mx => L.push(o.pts ? { P: o.pts, holes: o.holes || [], t: o.t, M: Mx, name: o.name } : { v: o.verts(), M: Mx, name: o.name })); });
    return { L, pts };
  }
  const inv = (Mx, p, w = 1) => { const d = w ? [p[0] - Mx[12], p[1] - Mx[13], p[2] - Mx[14]] : p; return [0, 4, 8].map(k => Mx[k] * d[0] + Mx[k + 1] * d[1] + Mx[k + 2] * d[2]); }, W = (o, x, y, z) => m4.ap(o.M, [x, y, z]), dirW = (o, d) => [0, 1, 2].map(i => o.M[i] * d[0] + o.M[4 + i] * d[1] + o.M[8 + i] * d[2]);
  const rings = o => [o.P, ...o.holes];

  // ---------- thực thể ----------
  const eArc = (o, R, s, z) => { const c = s.arc.c, P = []; for (let k = 0; k <= s.n; k++) { const p = R[(s.i0 + k) % R.length]; P.push(W(o, p[0], p[1], z)); } return { type: 'arc', c: W(o, c[0], c[1], z), r: s.arc.r, full: s.arc.full, n: dirW(o, [0, 0, 1]), P, name: o.name }; };
  const eEdge = (o, R, s, z) => { const a = R[s.i0], b = R[(s.i0 + s.n) % R.length]; return { type: 'edge', a: W(o, a[0], a[1], z), b: W(o, b[0], b[1], z), name: o.name }; };
  // dài × rộng theo chiều của chính miếng (khung chữ nhật nhỏ nhất)
  const box2 = P => { const H = AS.hull(P); let b = null; H.forEach((p, i) => { const q = H[(i + 1) % H.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 1e-6) return; const c = (q[0] - p[0]) / l, s = (q[1] - p[1]) / l, u = H.map(v => v[0] * c + v[1] * s), v = H.map(v => v[1] * c - v[0] * s), w = Math.max(...u) - Math.min(...u), h = Math.max(...v) - Math.min(...v); if (!b || w * h < b[0] * b[1] - 1e-6) b = [w, h]; }); return b ? [Math.max(...b), Math.min(...b)] : [0, 0]; };
  const eFace = (o, z, out) => { const [bw, bh] = box2(o.P), A = Math.abs(AS.area2(o.P)) / 2 - o.holes.reduce((s, h) => s + Math.abs(AS.area2(h)) / 2, 0); return { type: 'face', n: dirW(o, [0, 0, out]), p: W(o, o.P[0][0], o.P[0][1], z), P: rings(o).map(R => R.map(p => W(o, p[0], p[1], z))), area: A, w: bw, h: bh, t: o.T || o.t, name: o.name }; };
  const eWall = (o, R, s) => { const z = [0, o.t], a = R[s.i0], b = R[(s.i0 + s.n) % R.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, q = [W(o, a[0], a[1], 0), W(o, b[0], b[1], 0), W(o, b[0], b[1], o.t), W(o, a[0], a[1], o.t)]; return { type: 'face', n: dirW(o, [(b[1] - a[1]) / l, -(b[0] - a[0]) / l, 0]), p: q[0], P: [q], area: l * o.t, w: l, h: o.t, name: o.name }; };

  // ---------- chọn dưới con trỏ. P: hàm chiếu điểm thật → [x, y màn hình, độ sâu] ----------
  const ds = (p, a, b) => { const ux = b[0] - a[0], uy = b[1] - a[1], l = ux * ux + uy * uy, t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * ux + (p[1] - a[1]) * uy) / l)) : 0; return [Math.hypot(p[0] - a[0] - t * ux, p[1] - a[1] - t * uy), t]; };
  // ứng viên đỉnh / cạnh quanh con trỏ: [{ d, pt, at: [x, y, sâu], e }]. Cạnh ngắn dưới 12 px thì bỏ qua, để còn bấm được vào mặt
  function near(o, m, P, Rv, Re) {
    const out = [], z = o.t ? [0, o.t] : [0], mk = (u, v, t) => [0, 1, 2].map(k => u[k] + (v[k] - u[k]) * t);
    for (const R of rings(o)) { const S = segs(R), Z = z.map(q => R.map(p => P(W(o, p[0], p[1], q)))), big = s => { let L = 0; for (let k = 0; k < s.n; k++) { const u = Z[0][(s.i0 + k) % R.length], v = Z[0][(s.i0 + k + 1) % R.length]; if (u && v) L += Math.hypot(u[0] - v[0], u[1] - v[1]); } return L > 12; }, B = S.map(big);
      S.forEach((s, w) => { const p = R[s.i0], corner = !s.arc && !s.wavy && (B[w] || B[(w + S.length - 1) % S.length]);
        z.forEach((zz, a) => { const A = Z[a], q = A[s.i0]; if (corner && q) { const d = Math.hypot(q[0] - m[0], q[1] - m[1]); if (d < Rv) out.push({ d, pt: 1, at: q, e: () => ({ type: 'pt', p: W(o, p[0], p[1], zz), name: o.name }) }); }
          if (!B[w]) return; let b = null; for (let k = 0; k < s.n; k++) { const i = (s.i0 + k) % R.length, u = A[i], v = A[(i + 1) % R.length]; if (!u || !v) continue; const [d, t] = ds(m, u, v); if (d < Re && (!b || d < b.d)) b = { d, pt: 0, at: mk(u, v, t), e: () => s.arc ? eArc(o, R, s, zz) : s.wavy ? eEdge(o, R, { i0: i, n: 1 }, zz) : eEdge(o, R, s, zz) }; } if (b) out.push(b); });
        if (z.length > 1 && corner) { const u = Z[0][s.i0], v = Z[1][s.i0]; if (u && v && Math.hypot(u[0] - v[0], u[1] - v[1]) > 12) { const [d, t] = ds(m, u, v); if (d < Re) out.push({ d, pt: 0, at: mk(u, v, t), e: () => ({ type: 'edge', a: W(o, p[0], p[1], 0), b: W(o, p[0], p[1], o.t), name: o.name }) }); } } }); }
    return out;
  }
  const order = L => L.sort((a, b) => b.pt - a.pt || a.d - b.d);
  function pick2D(st, m) {
    const S = scene2D(st), P = p => [...AS.toScreen(st.view, p[0], p[1]), 0], w = AS.toWorld(st.view, ...m); let bp = null; S.pts.forEach(q => { const s = P(q.p), d = Math.hypot(s[0] - m[0], s[1] - m[1]); if (d < 9 && (!bp || d < bp.d)) bp = { d, e: { type: 'pt', p: q.p, name: q.name, jt: true } }; }); if (bp) return bp.e;
    const C = order(S.L.flatMap(o => near(o, m, P, 7, 5))); if (C.length) return C[0].e();
    for (let i = S.L.length - 1; i >= 0; i--) { const o = S.L[i], l = inv(o.M, [w.x, w.y, 0]); if (AS.inPoly(o.P, l[0], l[1]) && !o.holes.some(h => AS.inPoly(h, l[0], l[1]))) return eFace(o, 0, 1); } return null;
  }
  function ray(o, e, d) {                          // tia → điểm chạm đầu tiên trên một vật: { s, mặt }
    const a = inv(o.M, e), u = inv(o.M, d, 0); let best = null; const hit = (s, g) => { if (s > 1e-3 && (!best || s < best.s)) best = { s, o, g }; };
    if (o.v) { const v = o.v; for (let i = 0; i < v.length; i += 18) { const p = [v[i], v[i + 1], v[i + 2]], q = V.sub([v[i + 6], v[i + 7], v[i + 8]], p), r = V.sub([v[i + 12], v[i + 13], v[i + 14]], p), h = V.cross(u, r), D = V.dot(q, h); if (Math.abs(D) < 1e-12) continue; const s = V.sub(a, p), x = V.dot(s, h) / D; if (x < 0 || x > 1) continue; const c = V.cross(s, q), y = V.dot(u, c) / D; if (y < 0 || x + y > 1) continue; hit(V.dot(r, c) / D, () => eMesh(o)); } return best; }
    if (Math.abs(u[2]) > 1e-9) for (const z of [0, o.t]) { const s = (z - a[2]) / u[2], x = a[0] + u[0] * s, y = a[1] + u[1] * s; if (AS.inPoly(o.P, x, y) && !o.holes.some(h => AS.inPoly(h, x, y))) hit(s, () => eFace(o, z, z ? 1 : -1)); }
    for (const R of rings(o)) for (const S of segs(R)) for (let k = 0; k < S.n; k++) { const i = (S.i0 + k) % R.length, p = R[i], q = R[(i + 1) % R.length], ex = q[0] - p[0], ey = q[1] - p[1], D = u[0] * ey - u[1] * ex; if (Math.abs(D) < 1e-12) continue; const s = ((p[0] - a[0]) * ey - (p[1] - a[1]) * ex) / D, t = ((p[0] - a[0]) * u[1] - (p[1] - a[1]) * u[0]) / D, z = a[2] + u[2] * s; if (t >= 0 && t <= 1 && z >= 0 && z <= o.t) hit(s, () => S.arc ? Object.assign(eArc(o, R, S, z < o.t / 2 ? 0 : o.t), { depth: o.t }) : eWall(o, R, S.wavy ? { i0: i, n: 1 } : S)); }
    return best;
  }
  const eMesh = o => { const v = o.v, b = [0, 1, 2].map(k => { let lo = 1e9, hi = -1e9; for (let i = k; i < v.length; i += 6) { if (v[i] < lo) lo = v[i]; if (v[i] > hi) hi = v[i]; } return [lo, hi]; }), c = b.map(q => (q[0] + q[1]) / 2), C = (x, y, z) => W(o, b[0][x], b[1][y], b[2][z]); return { type: 'pt', solid: b.map(q => q[1] - q[0]), p: W(o, ...c), box: [[C(0, 0, 0), C(1, 0, 0), C(1, 1, 0), C(0, 1, 0)], [C(0, 0, 1), C(1, 0, 1), C(1, 1, 1), C(0, 1, 1)]], name: o.name }; };
  function pick3D(st, m) {
    const c = $('cv3'), S = scene3D(st), P = p => AS.project3D(p, c.clientWidth, c.clientHeight); let bp = null;
    const shoot = (x, y) => { const [e, d] = AS.ray3D(x, y, c.clientWidth, c.clientHeight); let h = null; S.L.forEach(o => { const q = ray(o, e, d); if (q && (!h || q.s < h.s)) h = q; }); return h; };
    const hits = [[0, 0], [6, 0], [-6, 0], [0, 6], [0, -6]].map(([x, y]) => shoot(m[0] + x, m[1] + y)), h = hits[0], objs = new Set(hits.filter(Boolean).map(q => q.o)); if (!objs.size) return null;
    // chỉ nhận đỉnh/cạnh thật sự nhìn thấy: bắn tia đúng vào nó, vật chạm đầu tiên không được gần mắt hơn
    for (const b of order([...objs].filter(o => !o.v).flatMap(o => near(o, m, P, 7, 5))).slice(0, 12)) { const q = shoot(b.at[0], b.at[1]); if (!q || q.s > b.at[2] - .7) return b.e(); } return h ? h.g() : null;
  }

  // ---------- số đo ----------
  const deg = (u, v) => { const a = AS.deg(Math.acos(Math.min(1, Math.abs(V.dot(V.unit(u), V.unit(v)))))); return a; }, rep = e => e.type === 'pt' ? e.p : e.type === 'arc' ? e.c : null;
  const segPt = (p, a, b) => { const u = V.sub(b, a), l = V.dot(u, u), t = l ? Math.max(0, Math.min(1, V.dot(V.sub(p, a), u) / l)) : 0; return V.add(a, V.mul(u, t)); };
  function one(e) {
    if (e.type === 'edge') return { big: f(len(e.a, e.b)) + ' mm', sub: 'Chiều dài cạnh', line: [e.a, e.b] };
    if (e.type === 'arc') { const L = e.P.slice(1).reduce((s, p, i) => s + len(p, e.P[i]), 0); return e.full ? { big: 'Ø ' + f(2 * e.r) + ' mm', sub: 'Đường kính · chu vi ' + f(2 * Math.PI * e.r, 1) + ' mm' + (e.depth ? ` · sâu ${f(e.depth)} mm` : ''), at: e.c } : { big: 'R ' + f(e.r) + ' mm', sub: `Bán kính cung · dài ${f(L, 1)} mm`, at: e.P[e.P.length >> 1] }; }
    if (e.type === 'face') return { big: `${f(e.w)} × ${f(e.h)} mm`, sub: `Mặt ${e.name} · ${f(e.area / 100, 2)} cm²` + (e.t ? ` · dày ${f(e.t)} mm` : ''), at: e.P[0].reduce((a, p) => V.add(a, V.mul(p, 1 / e.P[0].length)), [0, 0, 0]) };
    if (e.solid) return { big: e.solid.map(v => f(v, 1)).join(' × ') + ' mm', sub: `Khung bao ${e.name}`, at: e.p }; return { big: 'Bấm điểm thứ hai', sub: (e.jt ? 'Khớp ' : 'Điểm trên ') + e.name, at: e.p };
  }
  function two(a, b) {
    const R = (p, q, sub) => { const d = V.sub(q, p); return { big: f(V.len(d)) + ' mm', sub: sub + ` · ngang ${f(Math.abs(d[0]))}, dọc ${f(Math.abs(d[1]))}` + (AS.st.view3 ? `, sâu ${f(Math.abs(d[2]))}` : ''), line: [p, q] }; }, pa = rep(a), pb = rep(b), nm = e => e.type === 'arc' ? 'tâm' : 'điểm';
    if (pa && pb) return R(pa, pb, `Từ ${nm(a)} tới ${nm(b)}`); if (pb && !pa) return two(b, a);
    if (pa) { if (b.type === 'edge') return R(pa, segPt(pa, b.a, b.b), `Từ ${nm(a)} tới cạnh`); return R(pa, V.sub(pa, V.mul(b.n, V.dot(V.sub(pa, b.p), b.n))), `Từ ${nm(a)} vuông góc tới mặt`); }
    if (b.type === 'edge' && a.type === 'face') return two(b, a);
    const u = a.type === 'edge' ? V.sub(a.b, a.a) : a.n, v = b.type === 'edge' ? V.sub(b.b, b.a) : b.n;
    if (a.type === 'edge' && b.type === 'edge') { const g = deg(u, v); if (g < .2) { const p = mid(a.a, a.b), d = V.unit(v), q = V.add(b.a, V.mul(d, V.dot(V.sub(p, b.a), d))); return R(p, q, 'Hai cạnh song song, cách nhau'); } let best = null; [[a.a, b], [a.b, b], [b.a, a], [b.b, a]].forEach(([p, e]) => { const q = segPt(p, e.a, e.b), d = len(p, q); if (!best || d < best.d) best = { d, p, q }; }); const D = AS.segDist(a.a, a.b, b.a, b.b); return { big: f(g, 1) + '°', sub: `Góc giữa hai cạnh · chỗ gần nhất ${f(D)} mm`, line: [best.p, best.q] }; }
    if (a.type === 'face' && b.type === 'face') { const g = deg(u, v); if (g < .2) { const c = one(a).at; return R(c, V.sub(c, V.mul(b.n, V.dot(V.sub(c, b.p), b.n))), 'Hai mặt song song, cách nhau'); } return { big: f(g, 1) + '°', sub: 'Góc giữa hai mặt', line: [one(a).at, one(b).at] }; }
    const s = AS.deg(Math.asin(Math.min(1, Math.abs(V.dot(V.unit(u), b.n))))); if (s < .2) { const c = mid(a.a, a.b); return R(c, V.sub(c, V.mul(b.n, V.dot(V.sub(c, b.p), b.n))), 'Từ cạnh vuông góc tới mặt'); } return { big: f(s, 1) + '°', sub: 'Góc giữa cạnh và mặt', line: [mid(a.a, a.b), one(b).at] };
  }
  M.result = () => M.sel.length === 2 ? two(...M.sel) : M.sel.length ? one(M.sel[0]) : null;

  // ---------- vẽ lớp phủ ----------
  const ov = $('cvm'), g = ov.getContext('2d');
  M.draw = () => {
    ov.hidden = !M.on; if (!M.on) return; const st = AS.st, d = devicePixelRatio || 1, w = ov.clientWidth, h = ov.clientHeight, stamp = [st.simSeq, st.view3 ? st.kf : st.k, st.view3].join(); if (stamp !== M.stamp) { M.stamp = stamp; M.sel = []; M.hover = null; }
    if (ov.width !== Math.round(w * d) || ov.height !== Math.round(h * d)) { ov.width = Math.round(w * d); ov.height = Math.round(h * d); } g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); g.lineJoin = g.lineCap = 'round';
    const P = st.view3 ? p => AS.project3D(p, w, h) : p => AS.toScreen(st.view, p[0], p[1]), line = (L, c, lw, close) => { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); let pen = false; L.forEach(p => { const s = P(p); if (!s) { pen = false; return; } pen ? g.lineTo(s[0], s[1]) : g.moveTo(s[0], s[1]); pen = true; }); if (close) g.closePath(); g.stroke(); }, dot = (p, c, r) => { const s = P(p); if (!s) return; g.fillStyle = c; g.beginPath(); g.arc(s[0], s[1], r, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke(); };
    const show = (e, c) => { if (e.type === 'pt') { if (e.box) e.box.forEach(q => line(q, c, 1.5, true)); dot(e.p, c, 5); } else if (e.type === 'edge') line([e.a, e.b], c, 4); else if (e.type === 'arc') { line(e.P, c, 4); dot(e.c, c, 3.5); } else { g.fillStyle = c + '38'; g.beginPath(); e.P.forEach(L => { L.forEach((p, i) => { const s = P(p); if (s) i ? g.lineTo(s[0], s[1]) : g.moveTo(s[0], s[1]); }); g.closePath(); }); g.fill('evenodd'); e.P.forEach(L => line(L, c, 1.5, true)); } };
    if (M.hover) show(M.hover, '#f08c00'); M.sel.forEach(e => show(e, '#1f6feb')); const r = M.result(); if (!r) return;
    let at = r.at && P(r.at); if (r.line) { const a = P(r.line[0]), b = P(r.line[1]); if (a && b) { g.setLineDash(M.sel.length === 2 ? [6, 4] : []); line(r.line, '#d6336c', 2); g.setLineDash([]); r.line.forEach(p => dot(p, '#d6336c', 3.5)); at = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; } } if (!at) return;
    g.font = '600 15px system-ui'; const w1 = g.measureText(r.big).width; g.font = '12px system-ui'; const w2 = g.measureText(r.sub).width, bw = Math.max(w1, w2) + 20, x = Math.max(6, Math.min(w - bw - 6, at[0] - bw / 2)), y = Math.max(60, Math.min(h - 56, at[1] - 58)); g.fillStyle = 'rgba(27,36,48,.94)'; g.beginPath(); g.roundRect(x, y, bw, 44, 8); g.fill(); g.fillStyle = '#fff'; g.textAlign = 'left'; g.font = '600 15px system-ui'; g.fillText(r.big, x + 10, y + 19); g.font = '12px system-ui'; g.fillStyle = '#c9d3dd'; g.fillText(r.sub, x + 10, y + 36);
  };
  M.set = on => { M.on = on; M.sel = []; M.hover = null; if (on) { if (AS.st.playing) AS.setPlay(false); if (!AS.st.view3) AS.setTool('measure'); } else if (AS.st.tool === 'measure') AS.setTool('select'); $('bMeas').classList.toggle('on', on); $('bMeas').setAttribute('aria-pressed', on); AS.updateHint(); AS.st.dirty = true; M.draw(); };
  $('bMeas').onclick = () => M.set(!M.on);
  const pos = e => { const r = ov.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }, pick = m => AS.st.view3 ? pick3D(AS.st, m) : pick2D(AS.st, m); let down = null, raf = 0, last = null;
  ['cv', 'cv3'].forEach(id => { const c = $(id); c.addEventListener('pointerdown', e => { down = M.on && e.button === 0 ? pos(e) : null; }); c.addEventListener('pointermove', e => { if (!M.on || e.buttons) return; last = pos(e); if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (!M.on) return; M.hover = pick(last); M.draw(); }); }); c.addEventListener('pointerleave', () => { if (M.on) { M.hover = null; M.draw(); } });
    c.addEventListener('pointerup', e => { if (!M.on || !down) return; const p = pos(e); if (Math.hypot(p[0] - down[0], p[1] - down[1]) > 4) return; const h = pick(p); if (!h) M.sel = []; else M.sel = M.sel.length === 1 ? [M.sel[0], h] : [h]; M.draw(); }); });
  M.pick = pick;
})();
