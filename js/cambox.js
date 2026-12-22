'use strict';
// CƠ CẤU KHÔNG GIAN "hộp cam": một trục ngang trong hộp, mỗi cam đẩy một thanh đứng lên xuống tại chỗ, trên đỉnh gắn hình.
// m.rig = { kind: 'cam', box: {w, d, h} (0 = tự tính), drive: 'tay' | tên motor, items: [{ id, x, h, preset, phase, rb, post, fig, size, svg }] }
// Gốc toạ độ = tâm trục. x ngang, y lên, z về phía người xem. Toàn bộ là ván cắt laser (trục vuông = 2 nan dán đôi).
(function () {
  const AS = window.AS, m4 = AS.m4, X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], nZ = [0, 0, -1], RR = 5, PW = 5, ARM = 32;     // RR: đáy thanh bo tròn, PW: nửa bề rộng thanh
  const WD = [.86, .73, .53], DK = [.42, .29, .18], CM = [.9, .72, .38], ST = [.62, .46, .28];

  // ---------- hình có sẵn: nửa bề rộng theo độ cao (cao = 1), chân đủ rộng để khấc vào thanh ----------
  const sym = L => [...L.map(p => [p[0], p[1]]), ...L.slice().reverse().filter(p => p[0] > 1e-6).map(p => [-p[0], p[1]])], arc = (cx, cy, r, a, b, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const t = AS.rad(a + (b - a) * i / n); return [cx + r * Math.cos(t), cy + r * Math.sin(t)]; });
  AS.FIGS = {
    thong: { label: 'Cây thông', pts: () => sym([[.12, 0], [.12, .16], [.38, .16], [.22, .42], [.31, .42], [.16, .68], [.23, .68], [0, 1]]) },
    nguoituyet: { label: 'Người tuyết', pts: () => sym([[.17, 0], ...arc(0, .27, .27, -52, 52), ...arc(0, .62, .2, -42, 48), ...arc(0, .86, .14, -40, 90)]) },
    chuong: { label: 'Chuông', pts: () => sym([[.1, 0], [.12, .1], [.42, .1], [.42, .17], [.33, .27], [.29, .55], ...arc(0, .6, .28, 5, 70), [.08, .88], ...arc(0, .92, .08, -20, 90, 8)]) },
    ca: { label: 'Con cá', pts: () => [...arc(0, 0, 1, -150, 150, 40).map(p => [p[0] * .8, .5 + p[1] * .5]), [-1.15, .92], [-1.0, .5], [-1.15, .08]] },
    tron: { label: 'Hình tròn', pts: () => arc(0, .5, .5, -90, 264, 58) },
    svg: { label: 'SVG của tôi' },
  };
  // SVG → viền ngoài (đường kín lớn nhất) + nét khắc, chuẩn hoá cao = 1, đáy ở y = 0, y hướng lên
  AS.svgFigure = function (text) {
    const doc = new DOMParser().parseFromString(text, 'image/svg+xml'), ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), subs = []; svg.style.cssText = 'position:absolute;width:0;height:0'; document.body.append(svg);
    try {
      [...doc.querySelectorAll('path,polygon,polyline,rect,circle,ellipse')].filter(e => !e.closest('defs,clipPath,mask,symbol')).slice(0, 400).forEach(e => {
        // chỉ chép hình học, không chép script hay sự kiện
        let g = document.createElementNS(ns, e.localName); for (const a of ['d', 'points', 'x', 'y', 'width', 'height', 'cx', 'cy', 'r', 'rx', 'ry', 'transform']) if (e.hasAttribute(a)) g.setAttribute(a, e.getAttribute(a));
        const leaf = g; for (let q = e.parentElement; q && q !== doc.documentElement; q = q.parentElement) if (q.hasAttribute('transform')) { const w = document.createElementNS(ns, 'g'); w.setAttribute('transform', q.getAttribute('transform')); w.append(g); g = w; } svg.append(g);
        const M = leaf.getCTM(), I = svg.getCTM() || { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }, B = M.multiply ? (svg.getCTM() ? svg.getCTM().inverse().multiply(M) : M) : I;
        const parts = e.localName === 'path' ? AS.splitSubAbs(leaf) : [leaf];
        parts.forEach(q => { const L = q.getTotalLength(); if (!(L > 0)) return; const n = Math.max(12, Math.min(260, Math.round(L / 2))), P = []; for (let i = 0; i <= n; i++) { const p = q.getPointAtLength(L * i / n); P.push([B.a * p.x + B.c * p.y + B.e, B.b * p.x + B.d * p.y + B.f]); } subs.push(P); if (q !== leaf) q.remove(); });
      });
    } finally { svg.remove(); }
    if (!subs.length) throw new Error('SVG không có đường nét nào.'); const ar = subs.map(P => Math.abs(AS.area2(P))), k = ar.indexOf(Math.max(...ar)), O = subs[k], ys = O.map(p => p[1]), xs = O.map(p => p[0]), y1 = Math.max(...ys), H = y1 - Math.min(...ys), cx = (Math.min(...xs) + Math.max(...xs)) / 2; if (!(H > 0)) throw new Error('SVG không có viền kín.');
    const nz = P => P.map(p => [+((p[0] - cx) / H).toFixed(4), +((y1 - p[1]) / H).toFixed(4)]);
    return { pts: nz(O.slice(0, -1)), marks: subs.filter((P, i) => i !== k).map(nz) };
  };
  // tách đường nhiều đoạn M…M… (kể cả lệnh tương đối) bằng độ dài: dùng điểm nhảy trong getPointAtLength là không chắc, nên đổi "m" đầu đoạn về tuyệt đối
  AS.splitSubAbs = function (path) {
    const d = path.getAttribute('d') || '', S = d.match(/[Mm][^Mm]*/g) || []; if (S.length < 2) return [path]; const out = [], ns = 'http://www.w3.org/2000/svg'; let sx = 0, sy = 0;
    S.forEach((s, i) => { const n = /^([Mm])\s*([-+.\deE]+?)(?:\s*,\s*|\s+|(?=[-+]))([-+]?[.\d]+(?:[eE][-+]?\d+)?)/.exec(s); let t = s; if (n && n[1] === 'm' && i) { const x = sx + +n[2], y = sy + +n[3], rest = s.slice(n[0].length); t = `M${x} ${y}` + (/^\s*[-+.\d,]/.test(rest) ? ' l' + rest.replace(/^\s*,/, ' ') : rest); }
      const p = document.createElementNS(ns, 'path'); p.setAttribute('d', t); path.parentNode.append(p); if (!p.getTotalLength()) { p.remove(); return; } const e = /[Zz]\s*$/.test(t) ? p.getPointAtLength(0) : p.getPointAtLength(p.getTotalLength()); sx = e.x; sy = e.y; out.push(p); });
    return out.length ? out : [path];
  };

  AS.newCamItem = o => Object.assign({ id: AS.uid('c'), x: 0, h: 18, preset: 'ecc', phase: 0, rb: 12, post: 40, fig: 'thong', size: 60 }, o);
  AS.newCamBox = () => ({ kind: 'cam', drive: 'tay', box: { w: 170, d: 0, h: 0 }, items: [AS.newCamItem({ x: -42, fig: 'nguoituyet', size: 62, post: 34 }), AS.newCamItem({ x: 42, phase: 180, fig: 'thong', size: 74, post: 34 })] });
  const camOf = it => { const P = AS.CAM_PRESETS[it.preset] || AS.CAM_PRESETS.ecc; return { rb: it.rb, rr: RR, segs: P.segs(it.h) }; };
  const yOf = (it, kf) => it.rb + RR + AS.camLift(camOf(it), kf + (it.phase || 0));      // tâm đáy bo tròn của thanh
  const dims = m => {
    const R = m.rig, t = m.settings.sheet, I = R.items, M = AS.MOTORS[R.drive], nan = R.shaft === 'nan', ring = nan && R.hold === 'oring', sq = 2 * t, cr = nan ? AS.shaftDiag(t) / 2 : sq * Math.SQRT1_2, rs = cr + .35, Rm = Math.max(...I.map(i => i.rb + i.h)), lo = Math.max(Rm + t + 3, M ? (M.d || M.h) / 2 + (M.off || 0) + 2 : ARM + cr + 6);      // quay tay: đầu tay quay không được chạm bàn
    const ck = 14, up = Rm + RR + ck + 3, d = R.box.d || Math.ceil(2 * Math.max(Rm, 20) + 2 * t + 8), w = R.box.w || Math.ceil(2 * Math.max(...I.map(i => Math.abs(i.x))) + 70), h = Math.max(R.box.h || 0, Math.ceil(lo + up + t + 14 + t));
    return { t, M, nan, ring, cr, sq, rs, Rm, lo, ck, up, w, d, h, yb: -lo, top: h - lo, shelf: up };     // shelf: mặt dưới kệ dẫn; top: mặt trên nắp
  };

  AS.RIG_KINDS = AS.RIG_KINDS || {};
  AS.RIG_KINDS.cam = {
    label: 'hộp cam 3D',
    sim: m => ({ rig: true, static: false, full: true, lo: 0, hi: 359, N: 360, turns: 1, g0: 0, frames: [], warn: [], designOK: true, C: { bIndex: new Map(), nVar: 0, nEq: 0, eqs: [], bodies: [], drive: { thetaD: 0 } }, F: [] }),
    analyze(m) {
      const R = m.rig, D = dims(m), A = { warn: [], ok: true, full: true, traces: {}, clear: [], pivots: [] }, nm = i => 'Cam ' + (i + 1);
      A.cam = R.items.map((it, i) => { const c = camOf(it), P = AS.camProfile(c); let p = 0; for (let a = 0; a < 360; a++) { const d = (AS.camLift(c, a + .5) - AS.camLift(c, a - .5)) / AS.rad(1); p = Math.max(p, Math.abs(AS.deg(Math.atan(d / (it.rb + RR + AS.camLift(c, a)))))); }
        if (p > 35) A.warn.push(`${nm(i)}: chỗ dốc nhất ${AS.fmt(p, 0)}° (nên ≤ 35°), thanh dễ kẹt. Tăng bán kính gốc hoặc giảm độ nâng.`); if (P.rhoMin < RR + .5) A.warn.push(`${nm(i)}: cam bị cắt lẹm, thanh không theo đúng biên. Tăng bán kính gốc.`);
        if (it.rb < D.cr + 3) A.warn.push(`${nm(i)}: bán kính gốc quá nhỏ cho lỗ trục (cần ≥ ${AS.fmt(D.cr + 3)}).`);
        if (Math.abs(it.x) + 2.5 * D.t + 4 > D.w / 2 - 2 * D.t) A.warn.push(`${nm(i)} chạm vách hộp: dời vào trong hoặc tăng bề rộng hộp.`);
        R.items.slice(i + 1).forEach((q, k) => { if (Math.abs(q.x - it.x) < 5 * D.t + 2) A.warn.push(`${nm(i)} và cam ${i + k + 2} đứng quá sát.`); }); if (it.post < 4) A.warn.push(`${nm(i)}: hình chạm nắp hộp khi xuống thấp, tăng "Cao trên nắp".`);
        return { h: it.h, p, y: [it.post, it.post + it.h] }; });
      if (D.ring) AS.oringCheck(D.t).forEach(w => A.warn.push(w)); A.cam.box = [D.w, D.d, D.h]; return A;
    },
    scene(st, ctx) {
      const m = st.m, R = m.rig, D = dims(m), { t, sq, rs, cr, nan, ring } = D, SH = AS.SHAFT, seats = [], out = [], add = o => out.push(o), hx = D.w / 2, hz = D.d / 2, toX = x => m4.basis(Y, Z, X, [x, 0, 0]), spin = L => kf => { const q = m4.rot('x', -kf); return L.map(x => m4.mul(q, toX(x))); };
      const S = sq / 2 + .04, sqH = nan ? AS.lockHole(t) : AS.rectPts(-S, -S, S, S), rl = cr + 3, M = D.M;
      // --- cam + thanh đẩy ---
      R.items.forEach((it, i) => {
        const n = i + 1, P = AS.camProfile(camOf(it)).pts.filter((_, k) => k % 4 === 0), a = -AS.rad(it.phase || 0), c = Math.cos(a), s = Math.sin(a), pts = P.map(p => [p[0] * c - p[1] * s, p[0] * s + p[1] * c]);
        add({ name: `Cam ${n}`, make: 'cut', pts, holes: [sqH, AS.circlePts(cr + 2.2, 0, 1, 14)], t, color: CM, qty: 2, place: spin([it.x - t, it.x]), note: 'dán đôi; lỗ nhỏ của mọi cam nằm cùng một phía trên trục là đúng pha' }); if (ring) seats.push([it.x + t, it.x + t + SH.nl], [it.x - t - SH.nl, it.x - t]);
        const base = D.top + it.post - (it.rb + RR), at = (x, z) => kf => [m4.basis(nZ, Y, X, [it.x + x, yOf(it, kf), 0])], foot = AS.circlePts ? Array.from({ length: 13 }, (_, k) => { const f = Math.PI + Math.PI * k / 12; return [PW * Math.cos(f), RR * Math.sin(f)]; }) : [], blade = base + 24, h2 = t / 2 + .04;
        const plates = L => kf => L.map(x => m4.basis(nZ, Y, X, [it.x + x, yOf(it, kf), 0]));
        add({ name: `Thanh ${n}: lớp ngoài`, make: 'cut', pts: [...foot, [PW, base], [-PW, base]], holes: [], t, color: ST, qty: 2, place: plates([-1.5 * t, t / 2]), note: 'dán hai bên lớp giữa' });
        add({ name: `Thanh ${n}: lớp giữa`, make: 'cut', pts: [...foot, [PW, blade], [h2, blade], [h2, base + 12], [-h2, base + 12], [-h2, blade], [-PW, blade]], holes: [], t, color: ST, qty: 1, place: plates([-t / 2]), note: 'khấc trên cài vào khấc của hình' });
        const lo2 = -(it.rb + RR + it.h), cw = rs + 4;
        add({ name: `Má dẫn ${n}`, make: 'cut', pts: AS.capsule([[0, lo2], [0, -(it.rb + RR)], [-cw + 4, D.ck - 4], [cw - 4, D.ck - 4]], [cw, cw, 4, 4], 40), holes: [AS.capsule([[0, lo2], [0, -(it.rb + RR)]], [rs, rs], 32)], t, color: DK, qty: 2, place: plates([-2.5 * t, 1.5 * t]), note: 'dán vào hai mặt thanh; rãnh dài ôm trục, giữ thanh không xoay' });
        // hình
        const F = it.fig === 'svg' && it.svg ? it.svg : { pts: (AS.FIGS[it.fig] && AS.FIGS[it.fig].pts || AS.FIGS.thong.pts)(), marks: [] }, k = it.size, Q = F.pts.map(p => [p[0] * k, p[1] * k]), solid = y => [-PW, 0, PW].every(x => AS.inPoly(Q, x, y) && AS.inPoly(Q, x, y + 12)); let y0 = 0; while (y0 < k && !solid(y0 + .3)) y0 += .5; if (y0 >= k) { y0 = 0; st.A && st.A.warn.push(`Hình ${n}: không có chỗ đủ rộng ở giữa để cài vào thanh, phóng to hoặc chọn hình khác.`); }
        // khấc: từ mép dưới lên 12 mm, tính từ chỗ gỗ đủ rộng; hình tụt xuống nếu chân nó cong
        const G = notch(Q.map(p => [p[0], p[1] - y0]), h2, 12);
        add({ name: `Hình ${n}` + (AS.FIGS[it.fig] ? ': ' + AS.FIGS[it.fig].label : ''), make: 'cut', pts: G, holes: [], t, color: i % 2 ? [.42, .5, .33] : [.8, .66, .46], qty: 1, engrave: (F.marks || []).map(L => L.map(p => [p[0] * k, p[1] * k - y0])), place: kf => [m4.tr(it.x, yOf(it, kf) + base, -t / 2)], note: 'cài khấc chữ thập vào lớp giữa của thanh' });
      });
      // --- trục vuông ---
      const inn = hx - t, nD = M ? Math.max(2, Math.ceil((M.sl - t - .2) / t)) : 0, eL = -hx - t - .3, eR = hx + t + .5;      // eL, eR: mặt ngoài của vòng chặn trái, tay quay phải
      if (ring) { seats.push([eL - SH.nl, eL]); if (!M) seats.push([eR, eR + SH.nl]); }
      const xL = nan ? eL - (ring ? SH.nl + SH.end : .2) : -hx - t - .5, xR = M ? inn - .5 - nD * t : nan ? eR + (ring ? SH.nl + SH.end : 0) : hx + 2 * t + .5, L = xR - xL, ends = [[-hx, -hx - t]].concat(M ? [] : [[hx - t, hx]]);     // [lõi, vành]
      if (nan) {
        add({ name: 'Trục nan', make: 'cut', shaft: true, pts: AS.shaftStrip(L, seats.map(q => [q[0] - xL, q[1] - xL])), holes: [], t, color: ST, qty: 1, place: kf => [m4.mul(m4.rot('x', -kf), m4.tr(xL, 0, -t / 2))], note: 'một nan 3,7 mm, vân gỗ dọc theo nan' + (ring ? '; khấc để O-ring nằm vào' : '') });
        add({ name: 'Vòng đệm trục', make: 'cut', pts: AS.circlePts(0, 0, rl + 2, 36), holes: [sqH], need: [[0, 0, 2.6]], t, color: DK, qty: 1, place: spin([eL]), note: ring ? 'ngoài vách trái, giữa vách và O-ring' : 'dán vào trục, ngoài vách trái, chừa khe 0,3 mm' });
        if (ring) add(AS.oringPart(seats.length, kf => seats.map(q => m4.basis(Y, Z, X, [(q[0] + q[1]) / 2, 0, 0]))));
      } else {
        add({ name: 'Trục vuông', make: 'cut', grain: true, pts: AS.rectPts(0, -sq / 2, L, sq / 2), holes: [], t, color: ST, qty: 2, place: kf => { const q = m4.rot('x', -kf); return [-t, 0].map(z => m4.mul(q, m4.tr(xL, 0, z))); }, note: `dán đôi thành thanh vuông ${sq} × ${sq}; chọn miếng có vân gỗ dọc theo thanh` });
        add({ name: 'Ổ trục: lõi', make: 'cut', pts: AS.circlePts(0, 0, rl, 40), holes: [sqH], t, color: CM, qty: ends.length, place: spin(ends.map(e => e[0])), note: 'dán vào trục, quay trong lỗ vách hộp' });
        add({ name: 'Ổ trục: vành chặn', make: 'cut', pts: AS.circlePts(0, 0, rl + 3, 40), holes: [sqH], t, color: DK, qty: ends.length, place: spin(ends.map((e, i) => e[1] + (i ? .3 : -.3))), note: 'dán vào lõi, phía ngoài hộp' });
      }
      const rb = nan ? cr + m.settings.fitFree / 2 : rl + .2, sideHole = [[AS.circlePts(hz, D.lo, rb, 40)], [AS.circlePts(hz, D.lo, rb, 40)]];
      if (M) {
        const cR = Math.max(rl, M.shaft / 2 + 4), Dh = AS.motorBore(M, .05);
        add({ name: 'Khớp nối: lỗ chữ D', make: 'cut', pts: AS.circlePts(0, 0, cR, 40), holes: [Dh], t, color: CM, qty: nD, place: spin(Array.from({ length: nD }, (_, i) => inn - .5 - (i + 1) * t)), note: 'ép vào trục motor' });
        add({ name: 'Khớp nối: lỗ vuông', make: 'cut', pts: AS.circlePts(0, 0, cR, 40), holes: [sqH], t, color: CM, qty: 2, place: spin([xR - 2 * t, xR - t]), note: 'dán vào trục vuông, rồi dán áp vào khớp lỗ chữ D' });
        sideHole[1] = [AS.circlePts(hz, D.lo, M.boss / 2), ...M.holes.map(q => AS.circlePts(hz + q[0], D.lo - M.off + q[1], q[2] / 2, 18))];
        add({ name: M.label.replace(/ \(.*/, ''), make: 'buy', fit: 'Khớp nối', mesh: AS.moveMesh([].concat(M.d ? AS.rodMesh([0, 0, 0], [0, 0, M.len], M.d / 2, M.d / 2, 26) : AS.moveMesh(AS.boxMesh(M.w, M.h, M.len), m4.tr(0, 0, M.len / 2)), AS.rodMesh([0, M.off, -M.sl], [0, M.off, 0], M.shaft / 2)), m4.basis(nZ, Y, X, [hx, -M.off, 0])), color: [.32, .36, .42], M: [m4.id()], note: `bắt vào vách phải từ bên ngoài, vít ${M.screw}` });
        if (M.sl < 2 * t + .5) st.A && st.A.warn.push('Trục motor ngắn, chỉ ăn vào một lớp khớp nối.');
      } else {
        const arm = ARM, kx = nan ? hx + .5 : hx + t + .5, hs = 3 * t + 20;
        add({ name: 'Tay quay', make: 'cut', pts: AS.capsule([[0, 0], [0, arm]], [rl + 1, cr + 3], 40), holes: [sqH, nan ? AS.lockHole(t, 0, arm) : AS.rectPts(-S, arm - S, S, arm + S)], t, color: DK, qty: 1, place: spin([kx]), note: ring ? 'cắm vào trục, O-ring giữ ngoài' : 'dán vào đầu trục' });
        const hw = nan ? SH.w : sq; add({ name: 'Tay cầm', make: 'cut', grain: true, pts: AS.rectPts(0, 0, hs, hw, .8).map(q => [q[0], q[1] - hw / 2]), holes: [], t, color: ST, qty: nan ? 1 : 2, place: kf => { const q = m4.rot('x', -kf); return (nan ? [-t / 2] : [-t, 0]).map(z => m4.mul(q, m4.tr(kx, 0, arm + z))); }, note: nan ? 'dán vào lỗ trên tay quay' : 'dán đôi, cắm vào lỗ vuông trên tay quay' });
      }
      // --- hộp ---
      const F = AS.fingerBox(D.w, D.h, D.d, t), at = m4.tr(0, D.yb, 0), NM = { day: 'Hộp: đáy', nap: 'Hộp: nắp', truoc: 'Hộp: mặt trước', sau: 'Hộp: mặt sau', trai: 'Hộp: vách trái', phai: 'Hộp: vách phải' }, gh = (x, z) => AS.rectPts(x - 1.5 * t - .25, z - PW - .3, x + 1.5 * t + .25, z + PW + .3);
      const ys = D.shelf + D.lo, sw = 14, sd = Math.min(D.d - 2 * t - 4, 2 * PW + 16), slotS = AS.rectPts(hz - sw / 2 - .03, ys - .03, hz + sw / 2 + .03, ys + t + .03), hole = { nap: R.items.map(it => gh(it.x + hx, hz)), truoc: [AS.rectPts(t + 8, t + 8, D.w - t - 8, D.h - t - 8, 6)], trai: [...sideHole[0], slotS], phai: [...sideHole[1], slotS] };
      for (const k in F) add({ name: NM[k], make: 'cut', pts: F[k].pts, holes: hole[k] || [], t, color: k === 'nap' ? WD : [.9, .78, .58], M: [m4.mul(at, F[k].M)] });
      add({ name: 'Kệ dẫn', make: 'cut', pts: [[-hx + t, -sd / 2], [hx - t, -sd / 2], [hx - t, -sw / 2], [hx, -sw / 2], [hx, sw / 2], [hx - t, sw / 2], [hx - t, sd / 2], [t - hx, sd / 2], [t - hx, sw / 2], [-hx, sw / 2], [-hx, -sw / 2], [t - hx, -sw / 2]], holes: R.items.map(it => gh(it.x, 0)), t, color: WD, M: [m4.basis(X, nZ, Y, [0, D.shelf, 0])], note: 'xỏ các thanh qua kệ trước khi đóng vách' });
      ctx.yb = D.yb; ctx.foot = [[-hx, -hz], [hx, hz]]; ctx.rig = R; return out;
    },
  };
  // cắt khấc rộng 2·h2, sâu dep từ đáy (y = 0) lên, tại x = 0
  function notch(P, h2, dep) {
    if (AS.area2(P) < 0) P = P.slice().reverse(); const n = P.length, X0 = []; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; for (const x of [-h2, h2]) if ((a[0] < x) !== (b[0] < x)) { const u = (x - a[0]) / (b[0] - a[0]); X0.push({ i, u, x, y: a[1] + (b[1] - a[1]) * u }); } }
    // giao điểm thấp nhất nhưng còn dưới đỉnh khấc của mỗi bên: chọn cặp gần đáy khấc nhất
    const pick = x => X0.filter(q => q.x === x && q.y < dep - 1).sort((a, b) => b.y - a.y)[0], L = pick(-h2), Rr = pick(h2); if (!L || !Rr) return P;
    // P ngược chiều kim đồng hồ: cạnh đáy đi từ trái sang phải → bỏ đoạn từ L tới Rr
    const out = []; let i = (Rr.i + 1) % n; out.push([h2, Rr.y]); for (let g = 0; g < n; g++) { out.push(P[i]); if (i === L.i) break; i = (i + 1) % n; } out.push([-h2, L.y], [-h2, dep], [h2, dep]); return out;
  }
})();
