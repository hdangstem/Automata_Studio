'use strict';
// XẾP MIẾNG LÊN VÁN theo hình thật (không theo khung chữ nhật).
// Mỗi hình được quét thành các đoạn theo hàng ngang (ô 0,5 mm). Vùng "cấm" quanh miếng đã xếp nới thêm đúng khoảng cách, nên hai đường cắt luôn cách nhau >= gap.
// Tìm chỗ: thấp nhất rồi trái nhất, thử mọi góc xoay; gặp vật cản thì nhảy qua hết vật cản đó. Sau đó xáo thứ tự nhiều lần, giữ kết quả tốn ít ván nhất.
(function () {
  const AS = window.AS, RES = .5, E = RES * Math.SQRT1_2 + 1e-6;
  const rot = (P, a) => { if (!a) return P; const c = Math.cos(AS.rad(a)), s = Math.sin(AS.rad(a)); return P.map(p => [p[0] * c - p[1] * s, p[0] * s + p[1] * c]); };
  const bbox = P => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const p of P) { if (p[0] < a) a = p[0]; if (p[0] > c) c = p[0]; if (p[1] < b) b = p[1]; if (p[1] > d) d = p[1]; } return [a, b, c, d]; };
  const merge = L => { L.sort((a, b) => a[0] - b[0]); const o = []; for (const q of L) { const e = o[o.length - 1]; if (e && q[0] <= e[1] + 1) { if (q[1] > e[1]) e[1] = q[1]; } else o.push([q[0], q[1]]); } return o; };
  // các ô có tâm cách đa giác đặc P không quá d. Hàng r (có thể âm) → danh sách đoạn [cột đầu, cột cuối]
  function scan(P, d) {
    const [, y0, , y1] = bbox(P), r0 = Math.ceil((y0 - d) / RES - .5), r1 = Math.floor((y1 + d) / RES - .5), rows = []; for (let r = r0; r <= r1; r++) rows.push([]);
    const put = (r, a, b) => { const i = Math.ceil(a / RES - .5), j = Math.floor(b / RES - .5); if (i <= j) rows[r - r0].push([i, j]); }, cross = rows.map(() => []);
    for (let i = 0, k = P.length - 1; i < P.length; k = i++) {
      const a = P[k], b = P[i], lo = Math.min(a[1], b[1]), hi = Math.max(a[1], b[1]), L = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = L ? -(b[1] - a[1]) / L * d : 0, ny = L ? (b[0] - a[0]) / L * d : 0;
      const Q = L ? [[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]] : null;
      for (let r = Math.max(r0, Math.ceil((lo - d) / RES - .5)); r <= Math.min(r1, Math.floor((hi + d) / RES - .5)); r++) {
        const y = (r + .5) * RES; if ((a[1] > y) !== (b[1] > y)) cross[r - r0].push(a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]));
        let m = 1e9, M = -1e9; const h = d * d - (y - b[1]) ** 2; if (h >= 0) { const w = Math.sqrt(h); m = b[0] - w; M = b[0] + w; }
        if (Q) for (let q = 0; q < 4; q++) { const u = Q[q], v = Q[(q + 1) % 4]; if ((u[1] > y) !== (v[1] > y)) { const x = u[0] + (v[0] - u[0]) * (y - u[1]) / (v[1] - u[1]); if (x < m) m = x; if (x > M) M = x; } }
        if (M >= m) put(r, m, M);
      }
    }
    cross.forEach((X, i) => { X.sort((a, b) => a - b); for (let q = 0; q + 1 < X.length; q += 2) put(i + r0, X[q], X[q + 1]); });
    return { r0, rows: rows.map(merge) };
  }
  // một hình ở một góc xoay, góc trái trên của khung bao đặt tại 0,0
  function shape(poly, a, gap) {
    let P = rot(poly, a); const b = bbox(P); P = P.map(p => [p[0] - b[0], p[1] - b[1]]); const T = scan(P, E), O = scan(P, gap + E);
    return { a, w: b[2] - b[0], h: b[3] - b[1], T, O, order: T.rows.map((_, i) => i).sort((x, y) => len(T.rows[y]) - len(T.rows[x])) };
  }
  const len = L => L.reduce((s, q) => s + q[1] - q[0], 0);
  const key = P => P.length + '|' + P.reduce((s, p) => s + Math.round(p[0] * 20) * 31 + Math.round(p[1] * 20) * 17, 0) + '|' + bbox(P).map(v => v.toFixed(2)).join();

  class Sheet {
    constructor(W, H, edge) { this.W = W; this.H = H; this.edge = edge; this.rows = new Map(); this.mem = new Map(); this.low = 0; }
    clear(s, ix, iy) { const T = s.T; for (let i = 0; i < T.rows.length; i++) { const R = this.rows.get(iy + T.r0 + i); if (!R) continue; for (const q of T.rows[i]) for (const o of R) { if (o[0] > ix + q[1]) break; if (o[1] >= ix + q[0]) return false; } } return true; }
    // chỗ đầu tiên (thấp nhất, rồi trái nhất) còn vừa; limit = bỏ cuộc khi đáy miếng đã xuống dưới mức này
    find(s, limit) {
      const e = this.edge, x0 = Math.ceil(e / RES - 1e-6), x1 = Math.floor((this.W - e - s.w) / RES + 1e-6), y1 = Math.floor((Math.min(this.H - e, limit == null ? 1e9 : limit) - s.h) / RES + 1e-6), T = s.T; if (x1 < x0) return null;
      const m = this.mem.get(s) || [x0, x0]; let hot = -1;
      for (let iy = m[0]; iy <= y1; iy++) { let ix = iy === m[0] ? m[1] : x0;
        place: while (ix <= x1) {
          for (let n = hot < 0 ? 0 : -1; n < s.order.length; n++) { const i = n < 0 ? hot : s.order[n], R = this.rows.get(iy + T.r0 + i); if (!R) continue;
            for (const q of T.rows[i]) for (const o of R) { if (o[0] > ix + q[1]) break; if (o[1] >= ix + q[0]) { ix = o[1] - q[0] + 1; hot = i; continue place; } } }
          this.mem.set(s, [iy, ix]); return [ix, iy];
        } }
      if (limit == null) this.mem.set(s, [y1 + 1, x0]); return null;
    }
    put(s, ix, iy) { const O = s.O; for (let i = 0; i < O.rows.length; i++) { if (!O.rows[i].length) continue; const k = iy + O.r0 + i, R = this.rows.get(k) || []; this.rows.set(k, merge(R.concat(O.rows[i].map(q => [q[0] + ix, q[1] + ix])))); } this.low = Math.max(this.low, iy * RES + s.h); }
  }

  // góc xoay đáng thử: 4 góc vuông + góc làm khung bao nhỏ nhất (nan xiên)
  function angles(P, grain, dir) {
    const H = AS.hull(P); let best = null; H.forEach((p, i) => { const q = H[(i + 1) % H.length], a = -AS.deg(Math.atan2(q[1] - p[1], q[0] - p[0])), b = bbox(rot(H, a)), A = (b[2] - b[0]) * (b[3] - b[1]); if (!best || A < best.A - 1e-6) best = { A, a, b }; });
    const b0 = bbox(P), A0 = (b0[2] - b0[0]) * (b0[3] - b0[1]), tilt = best && best.A < A0 * .93, base = tilt ? best.a : 0, bb = tilt ? best.b : b0, long = bb[2] - bb[0] >= bb[3] - bb[1] ? 0 : 90;      // xoay thêm "long" thì trục dài nằm ngang
    if (grain && dir) { const t = base + long + (dir === 'doc' ? 90 : 0); return [t, t + 180].map(a => AS.mod(a, 360)); }
    const L = [0, 90, 180, 270].map(a => AS.mod(base + a, 360)); return tilt ? L.concat([0, 90, 180, 270]) : L;
  }
  const cache = new Map();
  function shapesOf(p, o) {
    const g = p.grain && o.grain ? o.grain : '', k = key(p.poly) + '|' + o.gap + '|' + g; let S = cache.get(k); if (S) return S; if (cache.size > 600) cache.clear();
    const seen = new Set(); S = angles(p.poly, p.grain, o.grain).map(a => shape(p.poly, a, o.gap)).filter(s => { const z = s.w.toFixed(1) + s.h.toFixed(1) + JSON.stringify(s.T.rows).length + ':' + JSON.stringify(s.T.rows.filter((_, i) => i % 7 === 0)); if (seen.has(z)) return false; seen.add(z); return true; }); cache.set(k, S); return S;
  }
  // một lượt xếp theo thứ tự cho trước → [{p, sheet, x, y, a}] (x, y = góc trái trên khung bao), hoặc bỏ qua miếng quá khổ
  function pass(order, o, sheets, stop) {
    const S = sheets || [], out = [], big = [];
    for (const p of order) {
      const L = shapesOf(p, o); let done = false;
      if (!L.some(s => s.w <= o.W - 2 * o.edge && s.h <= o.H - 2 * o.edge)) { big.push(p); continue; }
      for (let n = 0; !done; n++) {
        if (n > 60) { big.push(p); break; } const sh = S[n] || (S[n] = new Sheet(o.W, o.H, o.edge)); let best = null;
        for (const s of L) { const q = sh.find(s, best ? best.low : null); if (!q) continue; const low = q[1] * RES + s.h; if (!best || low < best.low - 1e-6 || (low < best.low + 1e-6 && q[0] < best.q[0])) best = { s, q, low }; }
        if (best) { sh.put(best.s, ...best.q); out.push({ p, sheet: n, x: best.q[0] * RES, y: best.q[1] * RES, a: best.s.a, w: best.s.w, h: best.s.h }); done = true; if (stop && n * 1e5 + sh.low > stop && n >= stop / 1e5 - 1) return null; }
      }
    }
    const n = S.length; return { out, big, n, low: n ? S[n - 1].low : 0, score: (n - 1) * 1e5 + (n ? S[n - 1].low : 0) + out.reduce((s, q) => s + q.sheet * 50 + q.y + q.h, 0) / Math.max(1, out.length) * .02 };
  }
  // tìm lời giải tốt dần; gọi step() nhiều lần (mỗi lần một lượt) để giao diện không bị đứng
  AS.nester = function (parts, o) {
    const area = p => p.area || (p.area = Math.abs(AS.area2(p.poly)) / 2), dim = p => { const b = p._b || (p._b = bbox(p.poly)); return Math.max(b[2] - b[0], b[3] - b[1]); };
    const starts = [(a, b) => area(b) - area(a), (a, b) => dim(b) - dim(a), (a, b) => dim(b) * area(b) - dim(a) * area(a)].map(f => parts.slice().sort((a, b) => f(a, b) || (a.name < b.name ? -1 : 1)));
    let seed = 12345; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, N = { best: null, runs: 0 }; let cur = null;
    N.step = () => {
      let L; if (N.runs < starts.length) L = starts[N.runs]; else { L = cur.slice(); const k = 1 + Math.floor(rnd() * 3); for (let i = 0; i < k; i++) { const a = Math.floor(rnd() * L.length), b = rnd() < .5 ? Math.floor(rnd() * L.length) : Math.max(0, a - 1 - Math.floor(rnd() * 12)); L.splice(b, 0, L.splice(a, 1)[0]); } }
      const r = pass(L, o); N.runs++; if (r && (!N.best || r.score < N.best.score - 1e-6)) { N.best = r; cur = L; return true; } if (r && Math.abs(r.score - N.best.score) < 1e-6) cur = L; return false;
    };
    return N;
  };
  const conv = q => ({ key: q.p.key, s: q.sheet, x: +(q.x + q.w / 2).toFixed(3), y: +(q.y + q.h / 2).toFixed(3), a: +q.a.toFixed(3) });      // lưu theo tâm khung bao

  AS.nestOpt = m => { const s = m.settings; return { W: s.bed[0], H: s.bed[1], gap: Math.max(2, s.gap || 2), edge: Math.max(2, s.edge || 2), grain: s.grain || '' }; };
  // hình của miếng tại chỗ đặt (toạ độ trên tấm)
  AS.placedPoly = (p, q) => { const P = rot(p.poly, q.a), b = bbox(P), dx = q.x - (b[0] + b[2]) / 2, dy = q.y - (b[1] + b[3]) / 2; return P.map(v => [v[0] + dx, v[1] + dy]); };
  AS.placeT = (p, q) => { const b = bbox(rot(p.poly, q.a)); return [q.x - (b[0] + b[2]) / 2, q.y - (b[1] + b[3]) / 2, q.a]; };
  const packs = parts => [parts.filter(p => !p.fabric), parts.filter(p => p.fabric)].filter(L => L.length);
  // chỗ của mọi miếng: lấy bản đã lưu trong dự án, miếng nào chưa có (mới thêm) thì tự tìm chỗ trống. Vải luôn ở tấm riêng.
  AS.layoutOf = function (m, parts) {
    const o = AS.nestOpt(m), saved = (m.nest && m.nest.pos) || {}, R = {}, big = []; let base = 0;
    packs(parts).forEach(L => {
      const S = [], todo = []; L.forEach(p => { const v = saved[p.key]; if (!v) { todo.push(p); return; } const q = { s: v[0] - (p.fabric ? (m.nest.vai || 0) : 0), x: v[1], y: v[2], a: v[3] }; if (q.s < 0) q.s = 0; R[p.key] = q; });
      if (todo.length) { L.forEach(p => { const q = R[p.key]; if (!q) return; while (S.length <= q.s) S.push(new Sheet(o.W, o.H, o.edge)); const s = shape(p.poly, q.a, o.gap); S[q.s].put(s, Math.round((q.x - s.w / 2) / RES), Math.round((q.y - s.h / 2) / RES)); });
        const N = S.length ? null : AS.nester(todo, o); let r; if (N) { N.step(); r = N.best; } else r = pass(todo.sort((a, b) => Math.abs(AS.area2(b.poly)) - Math.abs(AS.area2(a.poly))), o, S); r.out.map(conv).forEach(q => R[q.key] = q); r.big.forEach(p => { big.push(p); R[p.key] = { s: 0, x: o.W / 2, y: o.H / 2, a: 0, big: true }; }); }
      const n = Math.max(...L.map(p => R[p.key].s)) + 1; L.forEach(p => { R[p.key].s += base; }); if (L[0].fabric) R._vai = base; base += n;
    });
    return { pos: R, n: base, vai: R._vai, big };
  };
  AS.saveLayout = (m, parts, lay) => { const pos = {}; parts.forEach(p => { const q = lay.pos[p.key]; if (q && !q.big) pos[p.key] = [q.s, +q.x.toFixed(2), +q.y.toFixed(2), +q.a.toFixed(2)]; }); m.nest = { pos }; if (lay.vai != null) m.nest.vai = lay.vai; };
  // tối ưu trong ms mili giây (dòng lệnh)
  AS.autoNest = function (m, parts, ms) {
    const o = AS.nestOpt(m), lay = { pos: {}, n: 0, big: [] }; let runs = 0;
    packs(parts).forEach(L => { const N = AS.nester(L, o), t = Date.now(); do N.step(); while (N.runs < 3 || (Date.now() - t < ms && !L[0].fabric)); runs += N.runs; if (L[0].fabric) lay.vai = lay.n; N.best.out.map(conv).forEach(q => { q.s += lay.n; lay.pos[q.key] = q; }); lay.big.push(...N.best.big); lay.n += N.best.n; });
    lay.runs = runs; return lay;
  };
  AS.nestConv = conv;

  // ---------- kiểm tra khoảng cách thật ----------
  const pd = (p, a, b) => { const ux = b[0] - a[0], uy = b[1] - a[1], l = ux * ux + uy * uy, t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * ux + (p[1] - a[1]) * uy) / l)) : 0; return Math.hypot(p[0] - a[0] - t * ux, p[1] - a[1] - t * uy); };
  AS.polyGap = function (A, B, cap) {              // khoảng cách nhỏ nhất giữa hai đa giác đặc, 0 nếu chồng nhau; cap: xa hơn thì thôi
    const a = bbox(A), b = bbox(B); if (a[0] > b[2] + cap || b[0] > a[2] + cap || a[1] > b[3] + cap || b[1] > a[3] + cap) return cap; if (AS.inPoly(B, A[0][0], A[0][1]) || AS.inPoly(A, B[0][0], B[0][1])) return 0; let d = cap;
    const near = (P, q) => P.map((p, i) => [p, P[(i + 1) % P.length]]).filter(([u, v]) => Math.min(u[0], v[0]) < q[2] + cap && Math.max(u[0], v[0]) > q[0] - cap && Math.min(u[1], v[1]) < q[3] + cap && Math.max(u[1], v[1]) > q[1] - cap), SA = near(A, b), SB = near(B, a);
    const cr = (o, u, v) => (u[0] - o[0]) * (v[1] - o[1]) - (u[1] - o[1]) * (v[0] - o[0]);
    for (const [p, q] of SA) for (const [u, v] of SB) { if (Math.min(p[0], q[0]) > Math.max(u[0], v[0]) + d || Math.max(p[0], q[0]) < Math.min(u[0], v[0]) - d || Math.min(p[1], q[1]) > Math.max(u[1], v[1]) + d || Math.max(p[1], q[1]) < Math.min(u[1], v[1]) - d) continue;
      if (cr(p, q, u) * cr(p, q, v) < 0 && cr(u, v, p) * cr(u, v, q) < 0) return 0; d = Math.min(d, pd(p, u, v), pd(q, u, v), pd(u, p, q), pd(v, p, q)); }
    return d;
  };
  // → các miếng phạm lỗi: { key: 'lý do' }
  AS.layoutCheck = function (m, parts, lay) {
    const o = AS.nestOpt(m), bad = {}, P = parts.map(p => ({ p, q: lay.pos[p.key], P: AS.placedPoly(p, lay.pos[p.key]) }));
    P.forEach((a, i) => { const b = bbox(a.P); if (b[0] < o.edge - .01 || b[1] < o.edge - .01 || b[2] > o.W - o.edge + .01 || b[3] > o.H - o.edge + .01) bad[a.p.key] = `cách lề dưới ${o.edge} mm`; for (let j = i + 1; j < P.length; j++) { const c = P[j]; if (c.q.s !== a.q.s) continue; const g = AS.polyGap(a.P, c.P, o.gap); if (g < o.gap - .01) bad[a.p.key] = bad[c.p.key] = g ? `cách nhau ${AS.fmt(g)} mm` : 'chồng lên nhau'; } }); return bad;
  };
  // chỗ hợp lệ gần nhất quanh (x, y) khi thả tay; null nếu trong tầm R mm không có
  AS.nudge = function (m, parts, lay, k, Rm) {
    const o = AS.nestOpt(m), me = parts.find(p => p.key === k), q = lay.pos[k], s = shape(me.poly, q.a, o.gap), sh = new Sheet(o.W, o.H, o.edge);
    parts.forEach(p => { const v = lay.pos[p.key]; if (p === me || v.s !== q.s) return; const z = shape(p.poly, v.a, o.gap), fx = (v.x - z.w / 2) / RES, fy = (v.y - z.h / 2) / RES, ix = Math.round(fx), iy = Math.round(fy); sh.put(Math.abs(fx - ix) + Math.abs(fy - iy) < 1e-3 ? z : shape(p.poly, v.a, o.gap + RES * .71), ix, iy); });
    const x0 = Math.ceil(o.edge / RES), y0 = x0, x1 = Math.floor((o.W - o.edge - s.w) / RES), y1 = Math.floor((o.H - o.edge - s.h) / RES); if (x1 < x0 || y1 < y0) return null;
    const cl = (v, a, b) => Math.max(a, Math.min(b, v)), cx = cl(Math.round((q.x - s.w / 2) / RES), x0, x1), cy = cl(Math.round((q.y - s.h / 2) / RES), y0, y1), n = Math.ceil(Rm / RES); let best = null;
    for (let r = 0; r <= n && !(best && r * r > best.d); r++) for (let i = -r; i <= r; i++) for (const [dx, dy] of r ? [[i, -r], [i, r], [-r, i], [r, i]] : [[0, 0]]) { const x = cx + dx, y = cy + dy, d = dx * dx + dy * dy; if (x < x0 || x > x1 || y < y0 || y > y1 || (best && d >= best.d)) continue; if (sh.clear(s, x, y)) best = { d, x, y }; }
    return best && { x: best.x * RES + s.w / 2, y: best.y * RES + s.h / 2 };
  };
})();
