'use strict';
// Bộ giải cơ cấu phẳng tổng quát: mỗi khâu là một vật rắn (x, y, góc xoay).
// Ràng buộc: khớp chung -> trùng điểm; khớp đất -> cố định; con trượt -> nằm trên ray; motor -> góc tay quay.
// Giải bằng Levenberg–Marquardt, đi liên tục từng bước góc nên không nhảy nhánh lắp.
(function () {
  const AS = window.AS, TAU = Math.PI * 2, mod = AS.mod;

  AS.compile = function (m) {
    const jIndex = new Map(); m.joints.forEach((j, i) => jIndex.set(j.id, i));
    const bodies = [];
    m.links.forEach(l => {
      const idx = [...new Set(l.joints.map(id => jIndex.get(id)).filter(i => i !== undefined))];
      if (!idx.length) return;
      let cx = 0, cy = 0; idx.forEach(i => { cx += m.joints[i].x; cy += m.joints[i].y; });
      bodies.push({ id: l.id, link: l, idx, cx: cx / idx.length, cy: cy / idx.length });
    });
    const bIndex = new Map(bodies.map((b, i) => [b.id, i]));
    const jb = m.joints.map(() => []);
    bodies.forEach((b, bi) => b.idx.forEach(i => jb[i].push(bi)));
    const eqs = []; let nEq = 0;
    m.joints.forEach((j, i) => {
      const bs = jb[i]; if (!bs.length) return;
      if (j.ground) { bs.forEach(b => { eqs.push({ t: 'fix', b, j: i, x: j.x, y: j.y }); nEq += 2; }); return; }
      for (let k = 1; k < bs.length; k++) { eqs.push({ t: 'coin', b: bs[0], b2: bs[k], j: i }); nEq += 2; }
      if (j.slider) {
        const a = AS.rad(j.slider.angle || 0), nx = -Math.sin(a), ny = Math.cos(a);
        eqs.push({ t: 'slide', b: bs[0], j: i, nx, ny, d: nx * j.x + ny * j.y }); nEq += 1;
      }
    });
    let drive = null;
    if (m.driver) {
      const bi = bIndex.get(m.driver.link), pi = jIndex.get(m.driver.pivot);
      if (bi !== undefined && pi !== undefined && bodies[bi].idx.includes(pi) && m.joints[pi].ground) {
        const other = bodies[bi].idx.find(i => i !== pi);
        const P = m.joints[pi], O = other !== undefined ? m.joints[other] : null;
        // bánh răng / cam chỉ có 1 khớp: lấy góc pha làm góc tay quay
        const ph = O ? Math.atan2(O.y - P.y, O.x - P.x) : AS.rad(((m.links.find(l => l.id === m.driver.link) || {}).gear || (m.links.find(l => l.id === m.driver.link) || {}).cam || {}).phase || 0);
        drive = { b: bi, pivot: pi, other, thetaD: ph };
        eqs.push({ t: 'drive', b: bi }); nEq += 1;
      }
    }
    // ăn khớp bánh răng: φb = -s·(za/zb)·φa  (s = 1 ăn khớp ngoài, -1 dây đai/xích)
    const gearRatio = new Map();
    (m.gearPairs || []).forEach(gp => {
      const la = m.links.find(l => l.id === gp.a), lb = m.links.find(l => l.id === gp.b);
      const ba = bIndex.get(gp.a), bb = bIndex.get(gp.b);
      if (!la || !lb || !la.gear || !lb.gear || ba === undefined || bb === undefined) return;
      if (!AS.gearMesh(m, gp).ok) { gp._ok = false; return; }   // tách xa: không ăn khớp, quay độc lập
      const sg = gp.type === 'belt' ? -1 : 1;
      eqs.push({ t: 'gear', b: ba, b2: bb, k: sg * la.gear.z / lb.gear.z }); nEq += 1;
      gp._ok = true;
    });
    // cam: con lăn (khớp j, bán kính rr) luôn tiếp xúc biên dạng cam
    m.joints.forEach((j, i) => {
      if (!j.cam || j.ground) return;
      const l = m.links.find(x => x.id === j.cam), bc = bIndex.get(j.cam), bf = jb[i][0];
      if (!l || !l.cam || bc === undefined || bf === undefined || bf === bc) return;
      eqs.push({ t: 'cam', b: bc, b2: bf, j: i, poly: AS.wheelPts(m, l), rr: l.cam.rr }); nEq += 1;
    });
    // số vòng motor để mọi bánh răng trở về: BSC mẫu số tỉ số truyền
    let turns = 1;
    if (drive && (m.gearPairs || []).length) {
      const rat = new Map([[drive.b, [1, 1]]]); let grow = true;
      while (grow) {
        grow = false;
        for (const e of eqs) if (e.t === 'gear') {
          const la = m.links[m.links.findIndex(l => l.id === bodies[e.b].id)], lb = m.links[m.links.findIndex(l => l.id === bodies[e.b2].id)];
          const f = (from, to, num, den) => { if (rat.has(from) && !rat.has(to)) { const [p, q] = rat.get(from), P2 = p * num, Q2 = q * den, g = AS.gcd(P2, Q2); rat.set(to, [P2 / g, Q2 / g]); grow = true; } };
          f(e.b, e.b2, la.gear.z, lb.gear.z); f(e.b2, e.b, lb.gear.z, la.gear.z);
        }
      }
      for (const [, [p, q]] of rat) turns = turns * q / AS.gcd(turns, q);
      turns = Math.min(turns, 12);
    }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    m.joints.forEach(j => { x0 = Math.min(x0, j.x); x1 = Math.max(x1, j.x); y0 = Math.min(y0, j.y); y1 = Math.max(y1, j.y); });
    const scale = isFinite(x0) ? Math.max(Math.hypot(x1 - x0, y1 - y0), 10) : 100;
    return { m, jIndex, bodies, bIndex, jb, eqs, nEq, nVar: 3 * bodies.length, drive, scale, turns };
  };

  function evalRJ(C, q, theta, r, J) {
    const n = C.nVar, js = C.m.joints; let row = 0;
    if (J) J.fill(0);
    const P = (b, j) => {
      const B = C.bodies[b], o = 3 * b, c = Math.cos(q[o + 2]), s = Math.sin(q[o + 2]);
      const lx = js[j].x - B.cx, ly = js[j].y - B.cy;
      return [c * lx - s * ly + B.cx + q[o], s * lx + c * ly + B.cy + q[o + 1], -(s * lx + c * ly), c * lx - s * ly];
    };
    for (const e of C.eqs) {
      if (e.t === 'fix') {
        const p = P(e.b, e.j), o = 3 * e.b; r[row] = p[0] - e.x; r[row + 1] = p[1] - e.y;
        if (J) { J[row * n + o] = 1; J[row * n + o + 2] = p[2]; J[(row + 1) * n + o + 1] = 1; J[(row + 1) * n + o + 2] = p[3]; }
        row += 2;
      } else if (e.t === 'coin') {
        const p = P(e.b, e.j), p2 = P(e.b2, e.j), o = 3 * e.b, o2 = 3 * e.b2;
        r[row] = p[0] - p2[0]; r[row + 1] = p[1] - p2[1];
        if (J) {
          J[row * n + o] = 1; J[row * n + o + 2] = p[2]; J[(row + 1) * n + o + 1] = 1; J[(row + 1) * n + o + 2] = p[3];
          J[row * n + o2] = -1; J[row * n + o2 + 2] = -p2[2]; J[(row + 1) * n + o2 + 1] = -1; J[(row + 1) * n + o2 + 2] = -p2[3];
        }
        row += 2;
      } else if (e.t === 'slide') {
        const p = P(e.b, e.j), o = 3 * e.b;
        r[row] = e.nx * p[0] + e.ny * p[1] - e.d;
        if (J) { J[row * n + o] = e.nx; J[row * n + o + 1] = e.ny; J[row * n + o + 2] = e.nx * p[2] + e.ny * p[3]; }
        row += 1;
      } else if (e.t === 'gear') {
        const o = 3 * e.b, o2 = 3 * e.b2; r[row] = q[o2 + 2] + e.k * q[o + 2];
        if (J) { J[row * n + o2 + 2] = 1; J[row * n + o + 2] = e.k; }
        row += 1;
      } else if (e.t === 'cam') {
        const f = qq => camRes(C, qq, e);
        r[row] = f(q);
        if (J) {
          const save = [];
          for (const o of [3 * e.b, 3 * e.b2]) for (let d = 0; d < 3; d++) {
            const h = d === 2 ? 1e-7 : 1e-6, v = q[o + d]; q[o + d] = v + h; const fp = f(q); q[o + d] = v - h; const fm = f(q); q[o + d] = v;
            J[row * n + o + d] = (fp - fm) / (2 * h);
          }
        }
        row += 1;
      } else {
        const o = 3 * e.b; r[row] = q[o + 2] - (theta - C.drive.thetaD);
        if (J) J[row * n + o + 2] = 1;
        row += 1;
      }
    }
  }
  // khoảng cách tâm con lăn tới biên dạng cam trừ bán kính con lăn (trong hệ thiết kế của cam)
  function camRes(C, q, e) {
    const js = C.m.joints, F = C.bodies[e.b2], of = 3 * e.b2, cf = Math.cos(q[of + 2]), sf = Math.sin(q[of + 2]);
    const lx = js[e.j].x - F.cx, ly = js[e.j].y - F.cy;
    const wx = cf * lx - sf * ly + F.cx + q[of], wy = sf * lx + cf * ly + F.cy + q[of + 1];
    const B = C.bodies[e.b], o = 3 * e.b, c = Math.cos(-q[o + 2]), s = Math.sin(-q[o + 2]);
    const dx = wx - B.cx - q[o], dy = wy - B.cy - q[o + 1];
    const ux = c * dx - s * dy + B.cx, uy = s * dx + c * dy + B.cy;
    return AS.polyDist(e.poly, ux, uy)[0] - e.rr;
  }
  AS.camRes = camRes;
  const sq = r => { let s = 0; for (let i = 0; i < r.length; i++) s += r[i] * r[i]; return s; };
  const mx = r => { let s = 0; for (let i = 0; i < r.length; i++) s = Math.max(s, Math.abs(r[i])); return s; };

  function gauss(A, b, n) {           // giải A x = b (A bị ghi đè)
    for (let c = 0; c < n; c++) {
      let p = c, best = Math.abs(A[c * n + c]);
      for (let r = c + 1; r < n; r++) { const v = Math.abs(A[r * n + c]); if (v > best) { best = v; p = r; } }
      if (best < 1e-14) return null;
      if (p !== c) { for (let k = 0; k < n; k++) { const t = A[c * n + k]; A[c * n + k] = A[p * n + k]; A[p * n + k] = t; } const t = b[c]; b[c] = b[p]; b[p] = t; }
      for (let r = c + 1; r < n; r++) {
        const f = A[r * n + c] / A[c * n + c]; if (!f) continue;
        for (let k = c; k < n; k++) A[r * n + k] -= f * A[c * n + k];
        b[r] -= f * b[c];
      }
    }
    const x = new Float64Array(n);
    for (let r = n - 1; r >= 0; r--) { let s = b[r]; for (let k = r + 1; k < n; k++) s -= A[r * n + k] * x[k]; x[r] = s / A[r * n + r]; }
    return x;
  }

  // Giải tại góc tay quay theta (rad, tuyệt đối). q: vị trí khởi đầu, được cập nhật tại chỗ.
  AS.solveQ = function (C, q, theta, tol = 1e-6) {
    const m = C.nEq, n = C.nVar; if (!n || !m) return true;
    const r = new Float64Array(m), J = new Float64Array(m * n), rn = new Float64Array(m), qn = new Float64Array(n);
    const A = new Float64Array(n * n), g = new Float64Array(n);
    evalRJ(C, q, theta, r, J); let f = sq(r), lam = 1e-4;
    for (let it = 0; it < 60; it++) {
      if (mx(r) < tol * 1e-3) return true;
      A.fill(0); g.fill(0);
      for (let row = 0; row < m; row++) {
        const o = row * n, rv = r[row];
        for (let i = 0; i < n; i++) { const ji = J[o + i]; if (!ji) continue; g[i] += ji * rv; for (let k = 0; k < n; k++) A[i * n + k] += ji * J[o + k]; }
      }
      let accepted = false;
      for (let t = 0; t < 14; t++) {
        const M = Float64Array.from(A), b = new Float64Array(n);
        for (let i = 0; i < n; i++) { M[i * n + i] += lam * (A[i * n + i] + 1e-3); b[i] = -g[i]; }
        const dx = gauss(M, b, n);
        if (dx) {
          for (let i = 0; i < n; i++) qn[i] = q[i] + dx[i];
          evalRJ(C, qn, theta, rn, null); const fn = sq(rn);
          if (fn < f) { q.set(qn); evalRJ(C, q, theta, r, J); f = fn; lam = Math.max(lam * 0.2, 1e-12); accepted = true; break; }
        }
        lam *= 10;
      }
      if (!accepted) break;
    }
    return mx(r) < tol;
  };

  function frameOf(C, q, theta) {
    const js = C.m.joints, P = new Float64Array(2 * js.length);
    js.forEach((j, i) => {
      const bs = C.jb[i];
      if (j.ground || !bs.length) { P[2 * i] = j.x; P[2 * i + 1] = j.y; return; }
      const b = bs[0], B = C.bodies[b], o = 3 * b, c = Math.cos(q[o + 2]), s = Math.sin(q[o + 2]);
      const lx = j.x - B.cx, ly = j.y - B.cy;
      P[2 * i] = c * lx - s * ly + B.cx + q[o]; P[2 * i + 1] = s * lx + c * ly + B.cy + q[o + 1];
    });
    return { theta, q: Float64Array.from(q), P };
  }

  // Ma trận đặt vật rắn b ở frame: điểm thiết kế -> điểm hiện tại
  AS.bodyMatrix = (sim, bi, fr) => {
    if (bi == null || bi < 0) return AS.M.id();
    const B = sim.C.bodies[bi], o = 3 * bi;
    return AS.M.mul(AS.M.tr(B.cx + fr.q[o], B.cy + fr.q[o + 1]), AS.M.mul(AS.M.rot(fr.q[o + 2]), AS.M.tr(-B.cx, -B.cy)));
  };

  function jumped(C, qa, qb) {
    for (let b = 0; b < C.bodies.length; b++) {
      const o = 3 * b;
      if (Math.abs(qb[o + 2] - qa[o + 2]) > 0.6) return true;
      if (Math.hypot(qb[o] - qa[o], qb[o + 1] - qa[o + 1]) > 0.25 * C.scale) return true;
    }
    return false;
  }

  // Quay tay quay một vòng. frames[] đánh theo chỉ số góc TUYỆT ĐỐI (0..N-1, bước 360/N độ).
  // k = số bước tính từ tư thế thiết kế (k = 0 là đúng tư thế đang vẽ).
  // bước từ góc a tới góc b; nếu không hội tụ thì chia nhỏ bước (tối đa 1/16)
  function stepTo(C, q, a, b, depth = 0) {
    const q1 = Float64Array.from(q);
    if (AS.solveQ(C, q1, b) && !jumped(C, q, q1)) { q.set(q1); return true; }
    if (depth >= 4) return false;
    const qm = Float64Array.from(q), mid = (a + b) / 2;
    if (!stepTo(C, qm, a, mid, depth + 1) || !stepTo(C, qm, mid, b, depth + 1)) return false;
    q.set(qm); return true;
  }
  AS.simulate = function (m, N) {
    N = N || m.settings.steps || 360;
    const C = AS.compile(m), q0 = new Float64Array(C.nVar);
    const res = { C, N, frames: new Array(N).fill(null), full: false, closes: true, static: false, g0: 0, lo: 0, hi: 0, warn: [], designOK: true };
    const r0 = new Float64Array(C.nEq); evalRJ(C, q0, C.drive ? C.drive.thetaD : 0, r0, null);
    if (mx(r0) > 1e-6) { res.designOK = false; res.warn.push('Tư thế đang vẽ không khép kín (ràng buộc mâu thuẫn).'); }
    if (!C.drive) { res.static = true; res.N = 1; res.frames = [frameOf(C, q0, 0)]; return res; }
    const T = C.turns || 1; res.turns = T;
    if (T > 1) { N = Math.min(N * T, 2880); res.N = N; res.frames = new Array(N).fill(null); }
    const D = TAU * T / N, th0 = C.drive.thetaD, g0 = Math.round(th0 / D); res.g0 = g0;
    res.frames[mod(g0, N)] = frameOf(C, q0, th0);
    let q = Float64Array.from(q0), hi = 0, ok = true;
    for (let k = 1; k < N; k++) {
      if (!stepTo(C, q, (g0 + k - 1) * D, (g0 + k) * D)) { ok = false; break; }
      res.frames[mod(g0 + k, N)] = frameOf(C, q, (g0 + k) * D); hi = k;
    }
    if (ok) {
      const q1 = Float64Array.from(q); const okc = AS.solveQ(C, q1, th0 + TAU * T);
      const f = frameOf(C, q1, th0), f0 = res.frames[mod(g0, N)];
      let d = 0; for (let i = 0; i < f.P.length; i++) d = Math.max(d, Math.abs(f.P[i] - f0.P[i]));
      res.full = true; res.closes = okc && d < 1e-3 * C.scale + 1e-4;
      if (!res.closes) res.warn.push('Quay hết 1 vòng nhưng cơ cấu không về đúng vị trí ban đầu (đổi nhánh lắp).');
      res.lo = 0; res.hi = N - 1; return res;
    }
    let lo = 0; q = Float64Array.from(q0);
    for (let k = 1; k < N - hi; k++) {
      if (!stepTo(C, q, (g0 - k + 1) * D, (g0 - k) * D)) break;
      res.frames[mod(g0 - k, N)] = frameOf(C, q, (g0 - k) * D); lo = -k;
    }
    res.lo = lo; res.hi = hi;
    res.warn.push(`Tay quay KHÔNG quay hết vòng: chỉ lắc được ${AS.fmt((hi - lo) * 360 * T / N, 0)}° (bị kẹt ở điểm chết).`);
    return res;
  };
  AS.frameAt = (sim, k) => sim.static ? sim.frames[0] : sim.frames[mod(sim.g0 + k, sim.N)];
  // tư thế nội suy giữa 2 bước (kf lẻ) để phát lại mượt
  AS.frameLerp = (sim, kf) => {
    if (sim.static) return sim.frames[0]; if (!sim.full) kf = Math.max(sim.lo, Math.min(sim.hi, kf));
    const k = Math.floor(kf), u = kf - k, a = AS.frameAt(sim, k); if (u < 1e-4) return a; const b = AS.frameAt(sim, k + 1); if (!b) return a;
    const q = Float64Array.from(a.q), P = Float64Array.from(a.P);
    for (let i = 0; i < q.length; i++) { let d = b.q[i] - a.q[i]; if (i % 3 === 2) d -= 2 * Math.PI * Math.round(d / (2 * Math.PI)); q[i] += d * u; }
    for (let i = 0; i < P.length; i++) P[i] += (b.P[i] - a.P[i]) * u;
    return { q, P };
  };
  AS.thetaAt = (sim, k) => sim.static ? 0 : (k === 0 ? AS.mod(AS.deg(sim.C.drive.thetaD), 360) : AS.mod((sim.g0 + k) * 360 * (sim.turns || 1) / sim.N, 360));
  AS.stepDeg = sim => 360 * (sim.turns || 1) / sim.N;
  AS.jointPos = (sim, fr, jid) => { const i = sim.C.jIndex.get(jid); return { x: fr.P[2 * i], y: fr.P[2 * i + 1] }; };

  // ---------- phân tích ----------
  AS.autoPicks = function (m) {
    const s = m.settings, crank = m.driver && m.driver.link;
    const isG = id => { const j = AS.J(m, id); return j && j.ground; };
    if (!AS.L(m, s.outLink) || (s.outLink === crank && m.links.length > 1)) {
      const plain = l => !l.gear && !l.cam;
      const o = m.links.find(l => l.id !== crank && plain(l) && l.joints.some(isG)) || m.links.find(l => l.id !== crank && plain(l)) || m.links.find(l => l.id !== crank);
      s.outLink = o ? o.id : null;
    }
    const muOK = id => { const j = AS.J(m, id), n = j ? AS.linksOf(m, id).length : 0; return n === 2 || (n === 1 && j.slider); };
    const cjs = crank && AS.L(m, crank) ? AS.L(m, crank).joints : [];
    const better = () => m.joints.some(j => !j.ground && !cjs.includes(j.id) && muOK(j.id));
    if (!muOK(s.muJoint) || (cjs.includes(s.muJoint) && better())) {
      const cj = crank ? AS.L(m, crank).joints : [];
      const j = m.joints.find(j => j.slider && AS.linksOf(m, j.id).length === 1) || m.joints.find(j => !j.ground && AS.linksOf(m, j.id).length === 2 && !cj.includes(j.id))
        || m.joints.find(j => !j.ground && AS.linksOf(m, j.id).length === 2);
      s.muJoint = j ? j.id : null;
    }
    if (!AS.J(m, s.speedJoint)) { const j = m.joints.find(j => j.trace) || m.joints.find(j => !j.ground); s.speedJoint = j ? j.id : null; }
  };

  // Các k theo THỜI GIAN (motor chạy theo dir), bắt đầu từ tư thế thiết kế
  AS.timeline = sim => {
    if (sim.static) return [0];
    const ks = [];
    if (sim.full) { const dir = sim.C.m.settings.dir; for (let t = 0; t < sim.N; t++) ks.push(dir > 0 ? t : (t ? sim.N - t : 0)); }
    else for (let k = sim.lo; k <= sim.hi; k++) ks.push(k);
    return ks;
  };

  AS.analyze = function (m, sim, opts = {}) {
    const s = m.settings, A = { warn: sim.warn.slice(), ok: !sim.static, full: sim.full };
    // độ bền: thành quanh lỗ
    if (!opts.light) m.links.forEach(l => l.joints.forEach(id => {
      const j = AS.J(m, id); if (!j) return; const d = AS.holeD(m, j);
      if (d > 0 && j.hw !== 'ecc' && !l.shape && l.width < d + 2 * s.wall - 1e-6)
        A.warn.push(`${l.name}: lỗ ${j.name} Ø${AS.fmt(d)} cần bề rộng ≥ ${AS.fmt(d + 2 * s.wall)} mm (đang ${AS.fmt(l.width)}).`);
    }));
    (m.gearPairs || []).forEach(gp => {
      const a = AS.L(m, gp.a), b = AS.L(m, gp.b); if (!a || !b || !a.gear || !b.gear) return;
      const pa = AS.pivotOf(m, a), pb = AS.pivotOf(m, b);
      if (!pa.ground || !pb.ground) A.warn.push(`Bánh răng ${a.name}/${b.name}: tâm phải là khớp đất.`);
      if (gp.type !== 'belt') {
        const r = AS.gearMesh(m, gp);
        if (!r.sameMod) A.warn.push(`${a.name} và ${b.name} khác mô-đun — không ăn khớp được.`);
        else if (!r.ok) A.warn.push(`${a.name} và ${b.name} KHÔNG ăn khớp (tâm cách ${AS.fmt(r.have, 2)} mm, cần ${AS.fmt(r.want, 2)} mm) — đang quay độc lập. Bấm "Căn tâm" hoặc kéo lại gần để hút vào.`);
        else if (!r.exact) A.warn.push(`Khoảng cách tâm ${a.name}–${b.name} là ${AS.fmt(r.have, 2)} mm, cần ${AS.fmt(r.want, 2)} mm (lệch nhỏ, vẫn tính là ăn khớp).`);
      }
    });
    m.links.forEach(l => { if (l.gear && l.gear.z < 12) A.warn.push(`${l.name}: ${l.gear.z} răng là quá ít (răng bị cắt chân, nên ≥ 12).`); });
    if (sim.static) { if (!m.driver && m.links.length) A.warn.push('Chưa có motor: chọn công cụ Motor rồi bấm vào một khâu có khớp đất.'); return A; }
    const C = sim.C, N = sim.N, ks = AS.timeline(sim), n = ks.length, dDeg = AS.stepDeg(sim);
    A.ks = ks; A.x = ks.map((k, t) => sim.full ? t * dDeg : k * dDeg);
    const fr = ks.map(k => AS.frameAt(sim, k));
    A.abs = ks.map(k => AS.mod(sim.g0 + k, N));
    // góc khâu ra
    const ol = AS.L(m, s.outLink);
    if (ol) {
      const bi = C.bIndex.get(ol.id), j0 = AS.J(m, ol.joints[0]), j1 = AS.J(m, ol.joints[1]);
      const base = j1 ? AS.deg(Math.atan2(j1.y - j0.y, j1.x - j0.x)) : 0;
      A.out = fr.map(f => base + AS.deg(f.q[3 * bi + 2]));
      let lo = Infinity, hi = -Infinity, ilo = 0, ihi = 0;
      A.out.forEach((v, i) => { if (v < lo) { lo = v; ilo = i; } if (v > hi) { hi = v; ihi = i; } });
      A.swing = hi - lo; A.outMin = lo; A.outMax = hi;
      if (sim.full) {
        let inc = 0, dec = 0;
        for (let i = 0; i < n; i++) { const d = A.out[(i + 1) % n] - A.out[i]; if (d > 1e-9) inc++; else if (d < -1e-9) dec++; }
        A.incFrac = inc / n; A.decFrac = dec / n;
      }
    }
    // góc truyền
    const mj = AS.J(m, s.muJoint);
    if (mj) {
      const ls = AS.linksOf(m, mj.id);
      if (ls.length === 1 && mj.slider) {          // con trượt: góc giữa thanh truyền và pháp tuyến ray
        const other = ls[0].joints.find(id => id !== mj.id), ra = AS.rad(mj.slider.angle || 0);
        if (other) {
          A.mu = fr.map(f => {
            const p = AS.jointPos(sim, f, mj.id), a = AS.jointPos(sim, f, other);
            const c = Math.abs(((a.x - p.x) * Math.cos(ra) + (a.y - p.y) * Math.sin(ra)) / (Math.hypot(a.x - p.x, a.y - p.y) || 1));
            return 90 - AS.deg(Math.acos(Math.min(1, c)));
          });
          A.muMin = Math.min(...A.mu);
          if (A.muMin < 30) A.warn.push(`Góc truyền tại con trượt ${mj.name} xuống ${AS.fmt(A.muMin)}° (< 30°).`);
        }
      } else if (ls.length === 2) {
        const others = ls.map(l => l.joints.find(id => id !== mj.id));
        if (others[0] && others[1]) {
          A.mu = fr.map(f => {
            const p = AS.jointPos(sim, f, mj.id), a = AS.jointPos(sim, f, others[0]), b = AS.jointPos(sim, f, others[1]);
            const ux = a.x - p.x, uy = a.y - p.y, vx = b.x - p.x, vy = b.y - p.y;
            const c = (ux * vx + uy * vy) / (Math.hypot(ux, uy) * Math.hypot(vx, vy) || 1);
            const mu = AS.deg(Math.acos(Math.max(-1, Math.min(1, c)))); return Math.min(mu, 180 - mu);
          });
          A.muMin = Math.min(...A.mu);
          if (A.muMin < 30) A.warn.push(`Góc truyền tại ${mj.name} xuống ${AS.fmt(A.muMin)}° (< 30°): motor phải gồng, dễ kẹt.`);
        }
      }
    }
    // vận tốc điểm
    const sj = AS.J(m, s.speedJoint);
    if (sj) {
      const w = s.rpm * TAU / 60, dth = AS.rad(dDeg);
      const pos = fr.map(f => AS.jointPos(sim, f, sj.id));
      A.speed = pos.map((p, i) => {
        let a, b, steps = 2;
        if (sim.full) { a = pos[(i - 1 + n) % n]; b = pos[(i + 1) % n]; }
        else { a = pos[Math.max(i - 1, 0)]; b = pos[Math.min(i + 1, n - 1)]; steps = (i > 0 && i < n - 1) ? 2 : 1; }
        return Math.hypot(b.x - a.x, b.y - a.y) / (steps * dth) * w;
      });
      A.speedMax = Math.max(...A.speed);
    }
    // quỹ đạo
    A.traces = {};
    m.joints.forEach(j => { if (j.trace) A.traces[j.id] = fr.map(f => AS.jointPos(sim, f, j.id)); });
    // cam: góc áp lực (giữa pháp tuyến tiếp xúc và hướng chuyển động của con lăn)
    A.cams = [];
    C.eqs.filter(e => e.t === 'cam').forEach(e => {
      const j = m.joints[e.j], l = AS.L(m, j.cam), prof = AS.camProfile(l.cam);
      if (prof.rhoMin < l.cam.rr) A.warn.push(`Cam ${l.name}: chỗ cong gắt (bán kính ${AS.fmt(prof.rhoMin)} mm) nhỏ hơn con lăn ${l.cam.rr} mm → bị cắt lẹm. Giảm con lăn hoặc giãn góc nâng.`);
      let pmax = 0;
      fr.forEach((f, i) => {
        const a = fr[(i - 1 + n) % n], b = fr[(i + 1) % n];
        const vx = b.P[2 * e.j] - a.P[2 * e.j], vy = b.P[2 * e.j + 1] - a.P[2 * e.j + 1], vL = Math.hypot(vx, vy); if (vL < 1e-6) return;
        const B = C.bodies[e.b], o = 3 * e.b, M = AS.bodyMatrix(sim, e.b, f), Mi = AS.M.inv(M);
        const [ux, uy] = AS.M.ap(Mi, f.P[2 * e.j], f.P[2 * e.j + 1]), [, cx, cy] = AS.polyDist(e.poly, ux, uy);
        const [wx, wy] = AS.M.ap(M, cx, cy), nx = f.P[2 * e.j] - wx, ny = f.P[2 * e.j + 1] - wy, nL = Math.hypot(nx, ny) || 1;
        const pa = AS.deg(Math.acos(Math.min(1, Math.abs((nx * vx + ny * vy) / (nL * vL))))); pmax = Math.max(pmax, pa);
      });
      A.cams.push({ j: j.id, cam: l.id, pmax });
      if (pmax > 35) A.warn.push(`Cam ${l.name} → ${j.name}: góc áp lực tới ${AS.fmt(pmax, 0)}° (> 35°): dễ kẹt. Tăng bán kính cơ sở hoặc giãn góc nâng.`);
    });
    // khe hở giữa các khớp (vùng chiếm chỗ đai ốc / vòng bi)
    if (!opts.noClear) {
      const js = m.joints, list = [];
      for (let a = 0; a < js.length; a++) for (let b = a + 1; b < js.length; b++) {
        const ja = js[a], jb2 = js[b];
        const ra = AS.envD(m, ja) / 2, rb = AS.envD(m, jb2) / 2;
        if (!ra || !rb || (ja.ground && jb2.ground)) continue;
        const ba = C.jb[a], bb = C.jb[b];
        if (ba.some(x => bb.includes(x))) continue;
        if (!ba.length && !ja.ground || !bb.length && !jb2.ground) continue;
        let best = Infinity, at = 0;
        fr.forEach((f, i) => { const d = Math.hypot(f.P[2 * a] - f.P[2 * b], f.P[2 * a + 1] - f.P[2 * b + 1]) - ra - rb; if (d < best) { best = d; at = i; } });
        list.push({ a: ja.id, b: jb2.id, gap: best, at: ks[at] });
      }
      list.sort((u, v) => u.gap - v.gap);
      A.clear = list; A.clearMin = list.length ? list[0].gap : null;
      list.filter(c => c.gap < 0).slice(0, 4).forEach(c =>
        A.warn.push(`Va chạm: ${AS.J(m, c.a).name} và ${AS.J(m, c.b).name} chồng nhau ${AS.fmt(-c.gap)} mm (đai ốc/vòng bi).`));
    }
    // tầm quay của mọi khâu quay quanh khớp đất (như MotionGen)
    A.pivots = [];
    m.links.forEach(l => {
      const bi = C.bIndex.get(l.id); if (bi === undefined || l.gear || l.cam) return;
      const js = l.joints.map(id => AS.J(m, id)).filter(Boolean), gs = js.filter(j => j.ground);
      if (gs.length !== 1 || js.length < 2) return;
      const P = gs[0], O = js.find(j => !j.ground && j.hw !== 'none') || js.find(j => !j.ground);
      const r = AS.unwrapRange(fr.map(f => f.q[3 * bi + 2]));
      A.pivots.push({ link: l.id, joint: P.id, base: Math.atan2(O.y - P.y, O.x - P.x), len: AS.dist(P, O), min: r.min, max: r.max,
        full: r.max - r.min > 2 * Math.PI - 2 * AS.rad(dDeg) - 1e-6, driver: !!(m.driver && m.driver.link === l.id) });
    });
    return A;
  };
  AS.unwrapRange = function (ser) {
    let acc = ser[0] || 0, min = acc, max = acc;
    for (let i = 1; i < ser.length; i++) { let d = ser[i] - ser[i - 1]; d -= 2 * Math.PI * Math.round(d / (2 * Math.PI)); acc += d; min = Math.min(min, acc); max = Math.max(max, acc); }
    return { min, max };
  };
  // "nếu gắn motor vào khâu này thì quay được bao nhiêu" với các ràng buộc hiện tại
  AS.driveRange = function (m, linkId) {
    const l = AS.L(m, linkId); if (!l) return null;
    const js = l.joints.map(id => AS.J(m, id)).filter(Boolean), gs = js.filter(j => j.ground);
    if (gs.length !== 1) return null;
    const P = gs[0], O = js.find(j => !j.ground && j.hw !== 'none') || js.find(j => !j.ground); if (!O) return null;
    const m2 = Object.assign({}, m, { driver: { link: l.id, pivot: P.id } });
    const sim = AS.simulate(m2, 180); if (!sim.designOK) return { bad: true };
    const D = AS.rad(AS.stepDeg(sim));
    return { joint: P.id, base: Math.atan2(O.y - P.y, O.x - P.x), len: AS.dist(P, O), full: sim.full, min: sim.full ? 0 : sim.lo * D, max: sim.full ? 2 * Math.PI : sim.hi * D };
  };
  // tầm xoay tương đối tại một khớp nối 2 khâu động
  AS.jointRelRange = function (m, sim, A, jid) {
    if (!A || !A.ks) return null; const C = sim.C, ls = AS.linksOf(m, jid).filter(l => C.bIndex.get(l.id) !== undefined);
    const j = AS.J(m, jid); if (!j || j.ground || ls.length < 2) return null;
    const [l1, l2] = ls, b1 = C.bIndex.get(l1.id), b2 = C.bIndex.get(l2.id);
    const O = l1.joints.map(id => AS.J(m, id)).find(o => o && o.id !== jid && o.hw !== 'none') || l1.joints.map(id => AS.J(m, id)).find(o => o && o.id !== jid); if (!O) return null;
    const fr = A.ks.map(k => AS.frameAt(sim, k)), r = AS.unwrapRange(fr.map(f => f.q[3 * b1 + 2] - f.q[3 * b2 + 2]));
    return { l1, l2, b1, b2, base: Math.atan2(O.y - j.y, O.x - j.x), len: AS.dist(j, O), min: r.min, max: r.max };
  };
})();
