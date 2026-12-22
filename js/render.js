'use strict';
// Vẽ canvas chính.
(function () {
  const AS = window.AS, M = AS.M;

  AS.artMatrix = a => {
    const im = AS.images[a.img]; const iw = im ? im.w : 100, ih = im ? im.h : 100, k = a.w / iw;
    return M.mul(M.tr(a.x, a.y), M.mul(M.rot(AS.rad(a.rot || 0)), M.mul(M.sc(k * (a.flip ? -1 : 1), -k), M.tr(-iw / 2, -ih / 2))));
  };
  AS.artPose = (st, a, fr) => {               // ảnh px -> thế giới hiện tại
    const bi = a.body === 'ground' ? -1 : st.sim.C.bIndex.get(a.body);
    return M.mul(AS.bodyMatrix(st.sim, bi === undefined ? -1 : bi, fr), AS.artMatrix(a));
  };
  AS.viewM = v => [v.s, 0, 0, -v.s, v.ox, v.oy];
  AS.toScreen = (v, x, y) => [v.ox + x * v.s, v.oy - y * v.s];
  AS.toWorld = (v, sx, sy) => ({ x: (sx - v.ox) / v.s, y: (v.oy - sy) / v.s });

  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    r = Math.round(r * f); g = Math.round(g * f); b = Math.round(b * f);
    return `rgb(${Math.min(r, 255)},${Math.min(g, 255)},${Math.min(b, 255)})`;
  }

  AS.linkPts = (st, l, fr) => l.joints.map(id => AS.jointPos(st.sim, fr, id));
  // điểm tạo thân khâu: bỏ các điểm vẽ không lỗ (để thân không phình ra)
  AS.bodyPts = (st, l, fr) => AS.bodyIds(st.m, l).map(id => AS.jointPos(st.sim, fr, id));

  AS.render = function (st) {
    const cv = st.cv, g = st.g, dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const m = st.m, v = st.view, s = m.settings, sim = st.sim, fr = st.playing ? AS.frameLerp(sim, st.kf) : AS.frameAt(sim, st.k);
    drawGrid(g, v, W, H, s.grid);

    // art + khâu theo lớp
    const items = [];
    m.arts.forEach(a => items.push({ layer: a.layer || 0, ord: 0, a }));
    m.links.forEach(l => items.push({ layer: l.layer || 0, ord: 1, l }));
    items.sort((p, q) => p.layer - q.layer || p.ord - q.ord);

    // quỹ đạo bản gốc (nét đứt) + hiện tại
    if (s.showTraces) {
      if (m.ref && m.ref.traces) for (const [jid, pts] of Object.entries(m.ref.traces)) drawPath(g, v, pts, '#9aa5b1', [5, 4], sim.full);
    }
    for (const it of items) {
      if (it.a) drawArt(st, g, v, it.a, fr);
      else drawLink(st, g, v, it.l, fr);
    }
    (m.gearPairs || []).forEach(gp => {
      if (gp.type !== 'belt') return; const a = AS.L(m, gp.a), b = AS.L(m, gp.b); if (!a || !b || !a.gear || !b.gear) return;
      const pa = AS.pivotOf(m, a), pb = AS.pivotOf(m, b), ra = a.gear.module * a.gear.z / 2, rb = b.gear.module * b.gear.z / 2;
      const d = AS.dist(pa, pb), ang = Math.atan2(pb.y - pa.y, pb.x - pa.x), al = Math.acos(Math.max(-1, Math.min(1, (ra - rb) / d)));
      g.strokeStyle = '#3e4c59'; g.lineWidth = 2;
      [1, -1].forEach(sg => { const t = ang + sg * al, [x0, y0] = AS.toScreen(v, pa.x + ra * Math.cos(t), pa.y + ra * Math.sin(t)), [x1, y1] = AS.toScreen(v, pb.x + rb * Math.cos(t), pb.y + rb * Math.sin(t)); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); });
    });
    if (s.showTraces && st.A && st.A.traces) for (const [jid, pts] of Object.entries(st.A.traces)) drawPath(g, v, pts, '#d9534f', null, st.A.full);

    // ray con trượt
    m.joints.forEach(j => {
      if (!j.slider) return;
      const a = AS.rad(j.slider.angle || 0), L = 2000, [x0, y0] = AS.toScreen(v, j.x - L * Math.cos(a), j.y - L * Math.sin(a)), [x1, y1] = AS.toScreen(v, j.x + L * Math.cos(a), j.y + L * Math.sin(a));
      g.strokeStyle = '#9aa5b1'; g.setLineDash([8, 4]); g.lineWidth = 1; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.setLineDash([]);
    });
    // kích thước
    if (s.showDims) m.links.forEach(l => {
      for (let i = 0; i + 1 < l.joints.length; i++) {
        const a = AS.J(m, l.joints[i]), b = AS.J(m, l.joints[i + 1]); if (!a || !b) continue;
        const pa = AS.jointPos(sim, fr, a.id), pb = AS.jointPos(sim, fr, b.id);
        const [x, y] = AS.toScreen(v, (pa.x + pb.x) / 2, (pa.y + pb.y) / 2);
        label(g, AS.fmt(AS.dist(a, b), 1), x, y - 10, '#334e68');
      }
    });
    // góc truyền
    if (s.showMu && st.A && st.A.mu) {
      const mj = AS.J(m, s.muJoint), idx = st.A.ks.indexOf(st.k);
      if (mj && idx >= 0) { const p = AS.jointPos(sim, fr, mj.id), [x, y] = AS.toScreen(v, p.x, p.y); label(g, 'μ ' + AS.fmt(st.A.mu[idx], 0) + '°', x + 16, y + 18, st.A.mu[idx] < 30 ? '#b42318' : '#1d5b2c'); }
    }
    if (s.showRange) drawRanges(st, g, v, fr);
    // khớp
    m.joints.forEach(j => drawJoint(st, g, v, j, AS.jointPos(sim, fr, j.id)));
    // va chạm tại frame hiện tại
    if (st.A && st.A.clear) st.A.clear.slice(0, 6).forEach(c => {
      const ja = AS.J(m, c.a), jb = AS.J(m, c.b); if (!ja || !jb) return;
      const pa = AS.jointPos(sim, fr, ja.id), pb = AS.jointPos(sim, fr, jb.id);
      const gap = AS.dist(pa, pb) - AS.envD(m, ja) / 2 - AS.envD(m, jb) / 2;
      if (gap < 2) [[pa, ja], [pb, jb]].forEach(([p, j]) => {
        const [x, y] = AS.toScreen(v, p.x, p.y); g.strokeStyle = gap < 0 ? '#d92d20' : '#f79009'; g.setLineDash([4, 3]); g.lineWidth = 1.5;
        g.beginPath(); g.arc(x, y, AS.envD(m, j) / 2 * v.s, 0, 7); g.stroke(); g.setLineDash([]);
      });
    });
    // nét nháp công cụ khâu
    if (st.tool === 'link' && st.draft && st.mouse) {
      const a = AS.J(m, st.draft); if (a) { const pa = AS.jointPos(sim, fr, a.id), [x0, y0] = AS.toScreen(v, pa.x, pa.y), sp = st.snapPt || st.mouse, [x1, y1] = AS.toScreen(v, sp.x, sp.y);
        g.strokeStyle = '#1f6feb'; g.lineWidth = 2; g.setLineDash([6, 4]); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.setLineDash([]);
        label(g, AS.fmt(Math.hypot(sp.x - pa.x, sp.y - pa.y)) + ' mm', (x0 + x1) / 2, (y0 + y1) / 2 - 12, '#1f6feb'); }
    }
    if (st.gearSnap) { const sn = st.gearSnap, [x, y] = AS.toScreen(v, sn.cx, sn.cy); g.strokeStyle = '#12b76a'; g.lineWidth = 1.5; g.setLineDash([6, 4]); g.beginPath(); g.arc(x, y, sn.r * v.s, 0, 7); g.stroke(); g.setLineDash([]);
      const [px, py] = AS.toScreen(v, sn.x, sn.y); g.lineWidth = 3; g.beginPath(); g.arc(px, py, 12, 0, 7); g.stroke(); label(g, 'ăn khớp ' + sn.other.name, px, py - 22, '#027a48'); }
    (m.gearPairs || []).forEach(gp => {          // cặp bánh răng đã bị tách
      if (gp.type === 'belt') return; const r = AS.gearMesh(m, gp); if (r.ok || r.bad) return;
      const pa = AS.pivotOf(m, r.a), pb = AS.pivotOf(m, r.b), [x0, y0] = AS.toScreen(v, pa.x, pa.y), [x1, y1] = AS.toScreen(v, pb.x, pb.y);
      g.strokeStyle = '#d92d20'; g.lineWidth = 1.5; g.setLineDash([6, 4]); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.setLineDash([]);
      label(g, 'không ăn khớp', (x0 + x1) / 2, (y0 + y1) / 2 - 10, '#b42318');
    });
    if (st.mergeTarget) { const p = AS.jointPos(sim, fr, st.mergeTarget), [x, y] = AS.toScreen(v, p.x, p.y); g.strokeStyle = '#12b76a'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 14, 0, 7); g.stroke(); }
  };

  function drawGrid(g, v, W, H, grid) {
    let step = grid || 5; while (step * v.s < 8) step *= 2;
    const big = step * 10;
    const p0 = AS.toWorld(v, 0, H), p1 = AS.toWorld(v, W, 0);
    g.lineWidth = 1;
    for (const [st, col] of [[step, '#eef1f4'], [big, '#dfe4ea']]) {
      g.strokeStyle = col; g.beginPath();
      for (let x = Math.ceil(p0.x / st) * st; x <= p1.x; x += st) { const sx = Math.round(v.ox + x * v.s) + .5; g.moveTo(sx, 0); g.lineTo(sx, H); }
      for (let y = Math.ceil(p0.y / st) * st; y <= p1.y; y += st) { const sy = Math.round(v.oy - y * v.s) + .5; g.moveTo(0, sy); g.lineTo(W, sy); }
      g.stroke();
    }
    g.strokeStyle = '#c3ccd5'; g.beginPath(); g.moveTo(v.ox, 0); g.lineTo(v.ox, H); g.moveTo(0, v.oy); g.lineTo(W, v.oy); g.stroke();
  }

  function drawPath(g, v, pts, col, dash, closed) {
    if (!pts || pts.length < 2) return;
    g.strokeStyle = col; g.lineWidth = 1.5; g.setLineDash(dash || []); g.beginPath();
    pts.forEach((p, i) => { const [x, y] = AS.toScreen(v, p.x, p.y); i ? g.lineTo(x, y) : g.moveTo(x, y); });
    if (closed) g.closePath(); g.stroke(); g.setLineDash([]);
  }

  function drawArt(st, g, v, a, fr) {
    const im = AS.images[a.img]; if (!im) return;
    const T = M.mul(AS.viewM(v), AS.artPose(st, a, fr));
    g.save(); g.setTransform(...T.map((x, i) => x * (window.devicePixelRatio || 1)));
    g.globalAlpha = a.opacity == null ? 1 : a.opacity; g.drawImage(im.img, 0, 0, im.w, im.h); g.restore();
    if (st.sel && st.sel.id === a.id) {
      const dpr = window.devicePixelRatio || 1;
      g.save(); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.strokeStyle = '#1f6feb'; g.setLineDash([6, 4]); g.lineWidth = 1.5; g.beginPath();
      [[0, 0], [im.w, 0], [im.w, im.h], [0, im.h]].forEach(([x, y], i) => { const [sx, sy] = M.ap(T, x, y); i ? g.lineTo(sx, sy) : g.moveTo(sx, sy); });
      g.closePath(); g.stroke(); g.restore();
    }
  }

  function drawLink(st, g, v, l, fr) {
    const m = st.m; let pts = AS.bodyPts(st, l, fr).map(p => AS.toScreen(v, p.x, p.y));
    if (!pts.length) return;
    if (l.gear || l.cam) {                                // bánh răng / cam: vẽ biên dạng thật
      const W = AS.wheelPts(m, l), bi = st.sim.C.bIndex.get(l.id), T = M.mul(AS.viewM(v), AS.bodyMatrix(st.sim, bi, fr));
      const col = AS.linkColor(m, l), sel = st.sel && st.sel.id === l.id;
      if (W) {
        g.beginPath(); W.forEach((p, i) => { const [x, y] = M.ap(T, p[0], p[1]); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath();
        g.globalAlpha = 0.8; g.fillStyle = col; g.fill(); g.globalAlpha = 1; g.strokeStyle = sel ? '#1f6feb' : shade(col, .55); g.lineWidth = sel ? 2.5 : 1.2; g.stroke();
        const c = AS.pivotOf(m, l), [cx, cy] = M.ap(T, c.x, c.y);
        if (l.gear) { const rp = l.gear.module * l.gear.z / 2 * v.s; g.strokeStyle = 'rgba(255,255,255,.7)'; g.setLineDash([4, 4]); g.lineWidth = 1; g.beginPath(); g.arc(cx, cy, rp, 0, 7); g.stroke(); g.setLineDash([]); }
        // vạch đánh dấu để thấy bánh quay
        const [mx, my] = M.ap(T, c.x + (l.gear ? l.gear.module * l.gear.z / 2 : l.cam.rb) * 0.6, c.y);
        g.strokeStyle = shade(col, .5); g.lineWidth = 3; g.beginPath(); g.moveTo(cx, cy); g.lineTo(mx, my); g.stroke();
        // các khớp nằm ngoài bánh -> vẫn vẽ tay đòn
        const R = (l.gear ? AS.gearProfile(l.gear.z, l.gear.module).rf : l.cam.rb) * v.s;
        const outside = pts.filter(p => Math.hypot(p[0] - cx, p[1] - cy) > R);
        if (!outside.length) return;
        pts = [[cx, cy]].concat(outside);
      }
    }
    // nét mảnh nối tới các điểm vẽ gắn trên khâu
    l.joints.forEach(id => { const j = AS.J(m, id); if (!j || j.hw !== 'none' || AS.bodyIds(m, l).includes(id)) return;
      const q = AS.jointPos(st.sim, fr, id), [qx, qy] = AS.toScreen(v, q.x, q.y); g.strokeStyle = AS.linkColor(m, l); g.lineWidth = 1.5; g.setLineDash([5, 3]);
      g.beginPath(); pts.forEach(p => { g.moveTo(p[0], p[1]); g.lineTo(qx, qy); }); g.stroke(); g.setLineDash([]); });
    const col = AS.linkColor(m, l), sel = st.sel && st.sel.id === l.id, hov = st.hover && st.hover.id === l.id;
    const alpha = st.artDim && m.arts.length ? 0.55 : 0.9;
    if (AS.hasEcc(m, l) && !l.shape) {                    // đĩa lệch tâm / thanh có vòng ôm đĩa
      const T = M.mul(AS.viewM(v), AS.bodyMatrix(st.sim, st.sim.C.bIndex.get(l.id), fr));
      AS.linkPolys(m, l).forEach(q => { g.beginPath(); q.pts.forEach((p, i) => { const [x, y] = M.ap(T, p[0], p[1]); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath();
        g.globalAlpha = alpha; g.fillStyle = q.disc ? '#d9b98a' : col; g.fill(); g.globalAlpha = 1; g.strokeStyle = sel ? '#1f6feb' : shade(col, .6); g.lineWidth = sel ? 2.5 : 1.2; g.stroke(); });
      return;
    }
    if (l.shape) {
      const bi = st.sim.C.bIndex.get(l.id), T = M.mul(AS.viewM(v), AS.bodyMatrix(st.sim, bi, fr));
      g.beginPath(); l.shape.forEach((p, i) => { const [x, y] = M.ap(T, p[0], p[1]); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath();
      g.globalAlpha = alpha; g.fillStyle = col; g.fill(); g.globalAlpha = 1; g.strokeStyle = sel ? '#1f6feb' : shade(col, .6); g.lineWidth = sel ? 2.5 : 1.2; g.stroke();
      return;
    }
    const w = Math.max(l.width * v.s, 3);
    const hull = pts.length > 2 ? AS.hull(pts) : pts;
    const path = () => { g.beginPath(); hull.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); if (hull.length > 2) g.closePath(); if (hull.length === 1) g.lineTo(hull[0][0] + .01, hull[0][1]); };
    g.lineJoin = 'round'; g.lineCap = 'round';
    path(); g.strokeStyle = sel ? '#1f6feb' : hov ? shade(col, .45) : shade(col, .62); g.lineWidth = w + (sel ? 5 : 2.4); g.stroke();
    path(); g.globalAlpha = alpha; g.strokeStyle = col; g.lineWidth = w; g.stroke(); if (hull.length > 2) { g.fillStyle = col; g.fill(); } g.globalAlpha = 1;
    if (AS.isCrank(m, l)) { const c = pts[0]; g.fillStyle = '#fff'; g.font = '600 11px system-ui'; }
  }

  function drawJoint(st, g, v, j, p) {
    const m = st.m, [x, y] = AS.toScreen(v, p.x, p.y), sel = st.sel && st.sel.id === j.id, hov = st.hover && st.hover.id === j.id;
    const d = AS.holeD(m, j), r = Math.max(d / 2 * v.s, j.hw === 'none' ? 3.5 : 4.5);
    if (j.ground) {
      g.fillStyle = '#52606d'; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 11, y + 16); g.lineTo(x + 11, y + 16); g.closePath(); g.globalAlpha = .25; g.fill(); g.globalAlpha = 1;
      g.strokeStyle = '#52606d'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x - 14, y + 16); g.lineTo(x + 14, y + 16); g.stroke();
      for (let i = -12; i <= 12; i += 6) { g.beginPath(); g.moveTo(x + i, y + 16); g.lineTo(x + i - 5, y + 22); g.stroke(); }
    }
    if (m.driver && m.driver.pivot === j.id) {
      g.strokeStyle = '#d9534f'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, r + 9, -2.2, 1.4); g.stroke();
      const a = m.settings.dir > 0 ? -2.2 : 1.4, ex = x + (r + 9) * Math.cos(a), ey = y + (r + 9) * Math.sin(a), t = a + (m.settings.dir > 0 ? -Math.PI / 2 : Math.PI / 2);
      g.fillStyle = '#d9534f'; g.beginPath(); g.moveTo(ex + 6 * Math.cos(t), ey + 6 * Math.sin(t)); g.lineTo(ex + 5 * Math.cos(t + 2.2), ey + 5 * Math.sin(t + 2.2)); g.lineTo(ex + 5 * Math.cos(t - 2.2), ey + 5 * Math.sin(t - 2.2)); g.fill();
    }
    if (m.settings.showEnv || sel) { const e = AS.envD(m, j) / 2 * v.s; if (e) { g.strokeStyle = 'rgba(82,96,109,.45)'; g.setLineDash([3, 3]); g.lineWidth = 1; g.beginPath(); g.arc(x, y, e, 0, 7); g.stroke(); g.setLineDash([]); } }
    if (j.cam) { const cl = AS.L(m, j.cam); if (cl && cl.cam) { g.fillStyle = 'rgba(255,255,255,.85)'; g.strokeStyle = '#3e4c59'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, cl.cam.rr * v.s, 0, 7); g.fill(); g.stroke(); } }
    if (j.hw === 'none') { g.fillStyle = j.trace ? '#d9534f' : '#52606d'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    else if (j.hw === 'ecc') { g.strokeStyle = '#7a5a2b'; g.lineWidth = 1.2; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); g.fillStyle = '#7a5a2b'; g.beginPath(); g.arc(x, y, 2.5, 0, 7); g.fill(); }
    else { g.fillStyle = '#fff'; g.strokeStyle = '#1f2933'; g.lineWidth = 1.6; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke(); if (j.trace) { g.fillStyle = '#d9534f'; g.beginPath(); g.arc(x, y, 2.5, 0, 7); g.fill(); } }
    if (j.slider) { g.strokeStyle = '#1f2933'; g.lineWidth = 1.4; g.save(); g.translate(x, y); g.rotate(-AS.rad(j.slider.angle || 0)); g.strokeRect(-14, -8, 28, 16); g.restore(); }
    if (sel || hov) { g.strokeStyle = sel ? '#1f6feb' : '#7fa7f5'; g.lineWidth = 2.5; g.beginPath(); g.arc(x, y, r + 4, 0, 7); g.stroke(); }
    if (j.name) { g.font = '600 12px system-ui'; g.fillStyle = '#1f2933'; g.textAlign = 'left'; g.fillText(j.name, x + r + 4, y - r - 2); }
  }

  // cung tầm quay: góc thế giới a0..a1 (CCW), y màn hình lộn ngược
  function sector(g, x, y, R, a0, a1, fill, stroke, dash) {
    g.beginPath(); g.moveTo(x, y); g.arc(x, y, R, -a0, -a1, true); g.closePath();
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1.5; g.setLineDash(dash || []); g.stroke(); g.setLineDash([]); }
  }
  function arcLabel(g, x, y, R, a, t, col) { label(g, t, x + (R + 14) * Math.cos(a), y - (R + 14) * Math.sin(a), col); }
  function drawRanges(st, g, v, fr) {
    const m = st.m, A = st.A, sim = st.sim; if (!A || sim.static) return;
    (A.pivots || []).forEach(p => {
      const l = AS.L(m, p.link), J = AS.J(m, p.joint); if (!l || !J) return;
      const [x, y] = AS.toScreen(v, J.x, J.y), R = Math.max(22, Math.min(70, 0.45 * p.len * v.s)), a0 = p.base + p.min, a1 = p.base + p.max;
      if (p.full) {
        g.strokeStyle = 'rgba(18,183,106,.8)'; g.lineWidth = 2; g.setLineDash([5, 4]); g.beginPath(); g.arc(x, y, R, 0, 7); g.stroke(); g.setLineDash([]);
        if (p.driver || st.sel && st.sel.id === l.id) arcLabel(g, x, y, R, Math.PI / 4, '⟳ 360°', '#027a48');
        return;
      }
      if (p.driver) {   // tay quay bị kẹt: xanh = quay được, đỏ = không tới được
        sector(g, x, y, R, a0, a1, 'rgba(18,183,106,.18)', '#12b76a');
        g.strokeStyle = '#d92d20'; g.lineWidth = 2.5; g.setLineDash([4, 3]); g.beginPath(); g.arc(x, y, R, -a1, -(a0 + 2 * Math.PI), true); g.stroke(); g.setLineDash([]);
        [a0, a1].forEach(a => { g.strokeStyle = '#d92d20'; g.lineWidth = 2; g.beginPath(); g.moveTo(x + (R - 6) * Math.cos(a), y - (R - 6) * Math.sin(a)); g.lineTo(x + (R + 6) * Math.cos(a), y - (R + 6) * Math.sin(a)); g.stroke(); });
        arcLabel(g, x, y, R, (a0 + a1) / 2, `chỉ quay ${AS.fmt(AS.deg(p.max - p.min), 0)}°`, '#b42318');
        return;
      }
      sector(g, x, y, R, a0, a1, AS.hexA(AS.linkColor(m, l), 0.16), AS.hexA(AS.linkColor(m, l), 0.8));
      arcLabel(g, x, y, R, (a0 + a1) / 2, AS.fmt(AS.deg(p.max - p.min), 0) + '°', '#334e68');
    });
    // nếu gắn motor vào khâu đang chọn
    const wi = AS.whatIf && AS.whatIf();
    if (wi) {
      const J = AS.J(m, wi.joint), [x, y] = AS.toScreen(v, J.x, J.y), R = Math.max(22, Math.min(70, 0.45 * wi.len * v.s)) + 12;
      if (wi.full) { g.strokeStyle = '#f79009'; g.lineWidth = 2; g.setLineDash([3, 4]); g.beginPath(); g.arc(x, y, R, 0, 7); g.stroke(); g.setLineDash([]); arcLabel(g, x, y, R, -Math.PI / 4, 'gắn motor ở đây: quay hết vòng ✓', '#b54708'); }
      else { g.strokeStyle = '#f79009'; g.lineWidth = 3; g.setLineDash([3, 4]); g.beginPath(); g.arc(x, y, R, -(wi.base + wi.min), -(wi.base + wi.max), true); g.stroke(); g.setLineDash([]);
        arcLabel(g, x, y, R, wi.base + (wi.min + wi.max) / 2, `gắn motor ở đây: lắc tối đa ${AS.fmt(AS.deg(wi.max - wi.min), 0)}°`, '#b54708'); }
    }
    // khớp động đang chọn: tầm xoay tương đối giữa 2 khâu
    if (st.sel && st.sel.type === 'joint') {
      const r = AS.jointRelRange(m, sim, A, st.sel.id);
      if (r) {
        const p = AS.jointPos(sim, fr, st.sel.id), [x, y] = AS.toScreen(v, p.x, p.y), R = Math.max(20, Math.min(55, 0.4 * r.len * v.s)), ph2 = fr.q[3 * r.b2 + 2];
        const a0 = r.base + ph2 + r.min, a1 = r.base + ph2 + r.max;
        sector(g, x, y, R, a0, a1, 'rgba(31,111,235,.14)', '#1f6feb');
        arcLabel(g, x, y, R, (a0 + a1) / 2, `khớp xoay ${AS.fmt(AS.deg(r.max - r.min), 0)}°`, '#1849a9');
      }
    }
  }

  function label(g, t, x, y, col) {
    g.font = '11px system-ui'; g.textAlign = 'center'; const w = g.measureText(t).width + 8;
    g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(x - w / 2, y - 8, w, 15); g.fillStyle = col; g.fillText(t, x, y + 3);
  }

  // ---- hit test (toạ độ màn hình) ----
  AS.hitTest = function (st, sx, sy, kinds = ['joint', 'link', 'art']) {
    const m = st.m, v = st.view, fr = AS.frameAt(st.sim, st.k);
    if (kinds.includes('joint')) {
      let best = null, bd = 11;
      m.joints.forEach(j => { const p = AS.jointPos(st.sim, fr, j.id), [x, y] = AS.toScreen(v, p.x, p.y), d = Math.hypot(x - sx, y - sy); const r = Math.max(bd, j.hw === 'ecc' ? 0 : AS.holeD(m, j) / 2 * v.s); if (d < r && (!best || d < best.d)) best = { type: 'joint', id: j.id, d }; });
      if (best) return best;
    }
    if (kinds.includes('link')) {
      const order = m.links.slice().sort((a, b) => (b.layer || 0) - (a.layer || 0));
      for (const l of order) {
        const pts = AS.bodyPts(st, l, fr).map(p => AS.toScreen(v, p.x, p.y)), half = Math.max(l.width * v.s / 2, 5);
        if (l.shape || l.gear || l.cam) {
          const bi = st.sim.C.bIndex.get(l.id), T = M.mul(AS.viewM(v), AS.bodyMatrix(st.sim, bi, fr));
          const sh = l.shape || AS.wheelPts(m, l);
          if (sh && inPoly(sh.map(p => M.ap(T, p[0], p[1])), sx, sy)) return { type: 'link', id: l.id };
          if (l.shape) continue;
        }
        if (AS.hasEcc(m, l)) { const T = M.mul(AS.viewM(v), AS.bodyMatrix(st.sim, st.sim.C.bIndex.get(l.id), fr)); if (AS.linkPolys(m, l).some(q => inPoly(q.pts.map(p => M.ap(T, p[0], p[1])), sx, sy))) return { type: 'link', id: l.id }; continue; }
        const hull = pts.length > 2 ? AS.hull(pts) : pts;
        if (hull.length > 2 && inPoly(hull, sx, sy)) return { type: 'link', id: l.id };
        for (let i = 0; i < hull.length; i++) { const a = hull[i], b = hull[(i + 1) % hull.length]; if (segDist(sx, sy, a, b) <= half) return { type: 'link', id: l.id }; }
      }
    }
    if (kinds.includes('art')) {
      for (let i = m.arts.length - 1; i >= 0; i--) {
        const a = m.arts[i], im = AS.images[a.img]; if (!im || a.locked) continue;
        const T = M.mul(AS.viewM(v), AS.artPose(st, a, fr)), [u, w] = M.ap(M.inv(T), sx, sy);
        if (u >= 0 && w >= 0 && u <= im.w && w <= im.h) return { type: 'art', id: a.id };
      }
    }
    return null;
  };
  function segDist(px, py, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy; let t = L ? ((px - a[0]) * dx + (py - a[1]) * dy) / L : 0; t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - a[0] - t * dx, py - a[1] - t * dy);
  }
  function inPoly(P, x, y) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; }
  AS.inPoly = inPoly;
})();
