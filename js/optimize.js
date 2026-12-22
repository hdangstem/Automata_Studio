'use strict';
// Tối ưu vị trí khớp bằng Nelder–Mead (giống cách đã làm tay ở dự án Elf: dời chốt mà giữ đoạn búa đập).
(function () {
  const AS = window.AS;

  // Chụp bản gốc: lưu theo chỉ số góc TUYỆT ĐỐI để so được cả khi tư thế thiết kế đổi
  AS.makeRef = function (m, sim, A) {
    if (!A || !A.ks) return null;
    const N = sim.N, out = new Array(N).fill(null), dec = new Array(N).fill(null), tr = {}, traces = {};
    A.ks.forEach((k, i) => {
      const a = A.abs[i]; if (A.out) out[a] = A.out[i];
      if (A.out) { const nx = A.out[(i + 1) % A.ks.length]; dec[a] = nx < A.out[i]; }
    });
    for (const [jid, pts] of Object.entries(A.traces || {})) {
      tr[jid] = new Array(N).fill(null); A.ks.forEach((k, i) => tr[jid][A.abs[i]] = [pts[i].x, pts[i].y]);
      traces[jid] = pts.map(p => ({ x: p.x, y: p.y }));
    }
    return { N, out, dec, tr, traces, outLink: m.settings.outLink, swing: A.swing, decFrac: A.decFrac, muMin: A.muMin, clearMin: A.clearMin,
      x: A.x.slice(), outT: A.out ? A.out.slice() : null, dir: m.settings.dir };
  };

  AS.optCost = function (m, o) {
    const sim = AS.simulate(m, o.N);
    const A = AS.analyze(m, sim, { light: true, noClear: !(o.clearMin > -999) });
    const ref = m.ref, R = { sim, A };
    let pen = 0;
    if (!sim.full && o.needFull) pen += 1000 + (sim.N - (sim.hi - sim.lo + 1)) * 5;
    if (o.muMin != null && A.muMin != null) pen += 5 * Math.max(0, o.muMin - A.muMin);
    if (o.clearMin > -999 && A.clearMin != null) pen += 5 * Math.max(0, o.clearMin - A.clearMin);
    let err = 0;
    if (o.mode === 'ref' && ref) {
      const ratio = ref.N / sim.N; let s = 0, w = 0, mx = 0, cnt = 0;
      A.ks.forEach((k, i) => {
        const ai = A.abs[i] * ratio; if (Math.abs(ai - Math.round(ai)) > 1e-9) return;
        const r = Math.round(ai); let e = null;
        if (o.target === 'out') { if (ref.out[r] != null && A.out) e = A.out[i] - ref.out[r]; }
        else { const t = ref.tr[o.target]; const p = A.traces[o.target]; if (t && t[r] && p) e = Math.hypot(p[i].x - t[r][0], p[i].y - t[r][1]); }
        if (e == null) return;
        const wt = o.seg === 'all' ? 1 : ((ref.dec[r] === (o.seg === 'dec')) ? 6 : 1);
        s += wt * e * e; w += wt; cnt++; if (wt > 1 || o.seg === 'all') mx = Math.max(mx, Math.abs(e));
      });
      if (!cnt) pen += 1000;
      R.rms = w ? Math.sqrt(s / w) : Infinity; R.max = mx; err = R.rms + 0.3 * mx;
    } else if (o.mode === 'swing') {
      if (A.swing == null) pen += 1000;
      else { err = Math.abs(A.swing - o.swing); if (o.decFrac != null && A.decFrac != null) err += 100 * Math.abs(A.decFrac - o.decFrac); }
      if (A.muMin != null) err -= 0.05 * A.muMin;           // ưu tiên góc truyền lớn
    }
    R.cost = err + pen; R.pen = pen; return R;
  };

  AS.Optimizer = function (m, o, onStep, onDone) {
    const vars = [];
    m.joints.forEach(j => { if (j.opt) { vars.push({ j, k: 'x', base: j.x, R: j.optR || 15 }); vars.push({ j, k: 'y', base: j.y, R: j.optR || 15 }); } });
    if (!vars.length) { setTimeout(() => onDone({ error: 'Chưa chọn khớp nào được phép di chuyển (tích ô ở danh sách "Khớp được dời").' }), 0); return { stop() {} }; }
    const n = vars.length;
    const apply = x => vars.forEach((v, i) => v.j[v.k] = v.base + x[i]);
    const F = x => {
      let out = 0; x.forEach((xi, i) => { const e = Math.abs(xi) - vars[i].R; if (e > 0) out += 50 * e; });
      apply(x); const R = AS.optCost(m, o); R.cost += out; return R;
    };
    let simplex = [new Array(n).fill(0)];
    for (let i = 0; i < n; i++) { const p = new Array(n).fill(0); p[i] = vars[i].R / 4; simplex.push(p); }
    let vals = simplex.map(F), it = 0, stopped = false, evals = n + 1;
    const start = vals[0];
    const add = (a, b, t) => a.map((v, i) => v + t * (b[i] - v));
    function step() {
      if (stopped) return;
      for (let rep = 0; rep < 4; rep++) {
        const ord = simplex.map((p, i) => i).sort((a, b) => vals[a].cost - vals[b].cost);
        simplex = ord.map(i => simplex[i]); vals = ord.map(i => vals[i]);
        const c = new Array(n).fill(0); for (let i = 0; i < n; i++) for (let d = 0; d < n; d++) c[d] += simplex[i][d] / n;
        const worst = simplex[n], xr = add(c, worst, -1), fr = F(xr); evals++;
        if (fr.cost < vals[0].cost) { const xe = add(c, worst, -2), fe = F(xe); evals++; if (fe.cost < fr.cost) { simplex[n] = xe; vals[n] = fe; } else { simplex[n] = xr; vals[n] = fr; } }
        else if (fr.cost < vals[n - 1].cost) { simplex[n] = xr; vals[n] = fr; }
        else {
          const xc = add(c, worst, 0.5), fc = F(xc); evals++;
          if (fc.cost < vals[n].cost) { simplex[n] = xc; vals[n] = fc; }
          else for (let i = 1; i <= n; i++) { simplex[i] = add(simplex[0], simplex[i], 0.5); vals[i] = F(simplex[i]); evals++; }
        }
        it++;
      }
      apply(simplex[0]);
      let spread = 0; for (let i = 1; i <= n; i++) for (let d = 0; d < n; d++) spread = Math.max(spread, Math.abs(simplex[i][d] - simplex[0][d]));
      onStep({ it, evals, best: vals[0], start, vars, x: simplex[0] });
      if (it >= o.maxIt || spread < 1e-3) { stopped = true; onDone({ best: vals[0], start, it, evals }); return; }
      setTimeout(step, 0);
    }
    setTimeout(step, 0);
    return { stop() { if (!stopped) { stopped = true; apply(simplex[0]); onDone({ best: vals[0], start, it, evals, stopped: true }); } } };
  };
})();
