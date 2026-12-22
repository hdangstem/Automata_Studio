'use strict';
// Khung giao diện: biểu tượng, menu, hộp thoại, thanh thao tác nổi, đổi 2D/3D, thư viện mẫu.
(function () {
  const AS = window.AS, $ = id => document.getElementById(id);
  const I = {
    folder: 'M3 6h7l2 2h9v11H3z', cube: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12L4 7.5',
    menu: 'M4 7h16M4 12h16M4 17h16', undo: 'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3', redo: 'm15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3', side: 'M4 5h16v14H4zM15 5v14',
    grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', open: 'M3 7V5h6l2 2h10v12H3z', save: 'M12 4v11m0 0 4-4m-4 4-4-4M4 20h16', import: 'M14 4h6v16h-6M3 12h11m0 0-4-4m4 4-4 4',
    gearset: 'M4 7h10M18 7h2M4 17h2M10 17h10M14 7a2 2 0 1 0 4 0 2 2 0 0 0-4 0M6 17a2 2 0 1 0 4 0 2 2 0 0 0-4 0', help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.7M12 16.8v.1',
    cut: 'M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6M8.5 7.5 20 18M8.5 16.5 20 6', coupon: 'M3 8h18v8H3zM7 12h.1M12 12h.1M17 12h.1', video: 'M3 7h12v10H3zM15 11l6-3v8l-6-3', table: 'M4 5h16v14H4zM4 10h16M10 5v14',
    scale: 'M4 4h16v16H4zM4 12h8v8M14 10l4-4m0 0h-3.5M18 6v3.5',
    ruler: 'M3 16.5 16.5 3 21 7.5 7.5 21zM7 12.5l2 2M10 9.5l3 3M13 6.5l2 2',
    cursor: 'm5 4 14 7-6 2-2 6z', link: 'M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6M18 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6M8.2 15.8l7.6-7.6', cam: 'M12 21c-5 0-8-3-8-7.5S8 3 13 3c4 0 7 4 7 8s-3 10-8 10M12 14h.1', image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.1',
    gear: 'M18.4 10.5L21.5 10.7L21.5 13.3L18.4 13.5L17.6 15.5L19.7 17.8L17.8 19.7L15.5 17.6L13.5 18.4L13.3 21.5L10.7 21.5L10.5 18.4L8.5 17.6L6.2 19.7L4.3 17.8L6.4 15.5L5.6 13.5L2.5 13.3L2.5 10.7L5.6 10.5L6.4 8.5L4.3 6.2L6.2 4.3L8.5 6.4L10.5 5.6L10.7 2.5L13.3 2.5L13.5 5.6L15.5 6.4L17.8 4.3L19.7 6.2L17.6 8.5ZM14.5 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0',
    fit: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5', eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12M12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5', x: 'M6 6l12 12M18 6 6 18',
    free: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10', ground: 'M12 4v8M6 12h12M8 12l-3 5M13 12l-3 5M18 12l-3 5', motor: 'M19 12a7 7 0 1 1-2.5-5.4M17 3v4h-4M12 12h.1', slide: 'M3 17h18M8 8h8v6H8zM5 11H3m2 0-1-1M19 11h2',
    trace: 'M4 18c3-12 6-12 8-6s5 5 8-6', trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', plus: 'M12 5v14M5 12h14', play: 'M8 5v14l11-7z', pause: 'M8 5v14M16 5v14', cw: 'M19 12a7 7 0 1 1-2.5-5.4M17 3v4h-4', ccw: 'M5 12a7 7 0 1 0 2.5-5.4M7 3v4h4',
  };
  AS.icon = k => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${I[k]}"/></svg>`;
  document.querySelectorAll('[data-i]').forEach(b => { b.insertAdjacentHTML('afterbegin', AS.icon(b.dataset.i)); if (!b.textContent.trim() && b.title) b.setAttribute('aria-label', b.title); });

  // ---------- menu & hộp thoại ----------
  const closeMenus = () => document.querySelectorAll('.menu').forEach(m => m.hidden = true);
  document.querySelectorAll('[data-menu]').forEach(b => b.addEventListener('click', e => {
    const m = $(b.dataset.menu), was = m.hidden; closeMenus(); if (m.id === 'mView') AS.panels.viewMenu(m); m.hidden = !was; e.stopPropagation();
  }));
  document.addEventListener('pointerdown', e => { if (!e.target.closest('.menu,[data-menu]')) closeMenus(); });
  document.querySelectorAll('.menu').forEach(m => m.addEventListener('click', e => { if (m.id !== 'mView' && e.target.closest('button')) closeMenus(); }));
  AS.openDlg = id => { closeMenus(); $(id).hidden = false; const c = $(id).querySelector('[data-close]'); if (c) c.focus(); };
  AS.closeDlgs = () => { let any = false; document.querySelectorAll('.modal,.menu').forEach(m => { if (!m.hidden) { m.hidden = true; any = true; } }); return any; };
  document.querySelectorAll('.modal').forEach(m => m.addEventListener('click', e => { if (e.target === m || e.target.closest('[data-close]')) m.hidden = true; }));

  // ---------- 2D / 3D ----------
  AS.setView = v => {
    const st = AS.st; if (st.m.rig && v === '2d') { if (st.view3) AS.toast('Cơ cấu không gian chỉ xem ở 3D.'); v = '3d'; } st.view3 = v === '3d'; $('cv3').hidden = !st.view3; $('cv').hidden = st.view3; $('tools').hidden = st.view3; $('viewSeg').hidden = !!st.m.rig; $('cam3').hidden = !st.view3; $('bView').hidden = st.view3; $('coords').hidden = st.view3;
    document.querySelectorAll('#viewSeg button').forEach(b => { const on = b.dataset.view === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    if (AS.meas && AS.meas.on && !st.view3) AS.setTool('measure');
    if (st.view3) { AS.setTool('select'); AS.fit3D(); } else if (st.refit) { st.refit = false; AS.fitView(); } AS.updateHint(); AS.panels.showTab('props'); st.dirty = true;
  };
  document.querySelectorAll('#viewSeg button').forEach(b => b.onclick = () => AS.setView(b.dataset.view));
  document.querySelectorAll('#cam3 button').forEach(b => b.onclick = () => AS.camView(b.dataset.cam));

  // ---------- thanh thao tác ngay trên vật đang chọn ----------
  let ctxKey = '';
  AS.updateCtx = function () {
    const st = AS.st, m = st.m, c = $('ctx'), s = st.sel;
    const j = s && s.type === 'joint' && AS.J(m, s.id), l = s && s.type === 'link' && AS.L(m, s.id), a = s && s.type === 'art' && m.arts.find(x => x.id === s.id);
    if (st.view3 || st.playing || st.dragging || st.tool !== 'select' || !(j || l || a)) { c.hidden = true; ctxKey = ''; return; }
    const type = j ? AS.jointType(m, j) : '', key = [s.id, type, j && j.trace, j && j.hw].join('|');
    if (key !== ctxKey) {
      ctxKey = key; c.innerHTML = '';
      const add = (p, ic, txt, title, fn, cls) => { const b = document.createElement('button'); b.innerHTML = AS.icon(ic) + (txt ? `<span>${txt}</span>` : ''); b.title = title; if (!txt) { b.setAttribute('aria-label', title); b.classList.add('ic'); } if (cls) b.classList.add(cls); b.onclick = fn; p.append(b); return b; };
      const sep = () => { const d = document.createElement('div'); d.className = 'sep'; c.append(d); };
      if (j) {
        if (j.hw !== 'none') {
          const g = document.createElement('div'); g.className = 'seg'; c.append(g);
          [['free', 'Tự do', 'Khớp xoay tự do giữa các khâu'], ['ground', 'Đất', 'Cố định vào khung (G)'], ['motor', 'Motor', 'Motor quay tại đây, khớp tự thành đất (M)'], ['slide', 'Trượt', 'Chạy trên ray thẳng (S)']].forEach(([k, t, d]) => { const b = add(g, k, t, d, () => AS.setJointType(j.id, k)); b.classList.toggle('on', type === k); b.setAttribute('aria-pressed', type === k); });
          sep();
        }
        add(c, 'trace', '', 'Vẽ quỹ đạo của điểm này (T)', () => { j.trace = !j.trace; AS.commit(); }, j.trace ? 'on' : '');
      }
      if (l) { add(c, 'plus', 'Thêm điểm', 'Bấm tiếp lên khâu để đặt một điểm theo dõi (T)', () => AS.setTool('point')); sep(); }
      add(c, 'trash', '', 'Xoá (Delete)', AS.deleteSel, 'danger');
    }
    c.hidden = false;
    // đặt phía trên vật, không che công cụ và không tràn mép
    const fr = AS.frameAt(st.sim, st.k); let x, y;
    if (j) { const p = AS.jointPos(st.sim, fr, j.id); [x, y] = AS.toScreen(st.view, p.x, p.y);
      const nb = AS.linksOf(m, j.id).flatMap(l => l.joints).filter(id => id !== j.id).map(id => AS.toScreen(st.view, 0, AS.jointPos(st.sim, fr, id).y)[1]);
      const below = nb.length && nb.reduce((a, b) => a + b, 0) / nb.length < y;      // khâu đi lên thì đặt thanh xuống dưới, khỏi che
      y += below ? 36 + c.offsetHeight : -30; }
    else {
      const P = l ? AS.linkPolys(m, l).flatMap(q => q.pts) : (() => { const im = AS.images[a.img] || { w: 1, h: 1 }, T = AS.artMatrix(a); return [[0, 0], [im.w, 0], [im.w, im.h], [0, im.h]].map(p => AS.M.ap(T, ...p)); })();
      const bi = l ? st.sim.C.bIndex.get(l.id) : a.body === 'ground' ? -1 : st.sim.C.bIndex.get(a.body), T = AS.bodyMatrix(st.sim, bi === undefined ? -1 : bi, fr); let x0 = 1e9, x1 = -1e9; y = 1e9;
      P.forEach(p => { const [sx, sy] = AS.toScreen(st.view, ...AS.M.ap(T, p[0], p[1])); x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y = Math.min(y, sy); }); x = (x0 + x1) / 2; y -= 12;
    }
    const W = st.cv.clientWidth, H = st.cv.clientHeight, w = c.offsetWidth / 2 + 6;
    c.style.left = Math.max(w, Math.min(W - w, x)) + 'px'; c.style.top = Math.max(68 + c.offsetHeight, Math.min(H - 60, y)) + 'px';
  };

  // ---------- thư viện mẫu ----------
  let thumbs = [], raf = 0;
  function camThumb(c) {
    const g = c.getContext('2d'), W = c.width = c.clientWidth * 2, H = c.height = 256, z = H / 250, R = AS.newCamBox(); g.translate(W / 2, H * .82); g.scale(z, -z); g.fillStyle = '#e6d2ac'; g.strokeStyle = '#8a6a43'; g.lineWidth = 2; g.fillRect(-85, -32, 170, 92); g.fillStyle = '#f5f7fa'; g.fillRect(-74, -21, 148, 70); g.strokeRect(-85, -32, 170, 92);
    R.items.forEach((it, i) => { const y = i ? 0 : it.h; g.fillStyle = '#9b7443'; g.fillRect(it.x - 5, 12 + y, 10, 82); g.fillStyle = '#e0ab4c'; g.fillRect(it.x - 4, y - 12 - it.h / 2, 8, 24 + it.h / 2); g.fillStyle = i ? '#5e7a4a' : '#c9a56f'; g.beginPath(); AS.FIGS[it.fig].pts().forEach((p, k) => g[k ? 'lineTo' : 'moveTo'](it.x + p[0] * it.size, 84 + y + p[1] * it.size)); g.fill(); });
    g.fillStyle = '#6b4226'; g.fillRect(-92, -3, 190, 6); g.fillRect(94, -3, 6, 34);
  }
  function rigThumb(c) {
    if (c.dataset.rig === 'cam') return camThumb(c);                          // hình thu nhỏ cho cơ cấu không gian: vẽ nét các thanh ở vài tư thế
    const g = c.getContext('2d'), W = c.width = c.clientWidth * 2, H = c.height = 256, R = AS.newRig(), L = AS.rigLens(R), P = p => [W / 2 + (p[0] + p[2] * .25) * 1.15 * W / 440, H * .84 - (p[1] + 34 - p[2] * .12) * .7], line = (a, col, w) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); a.forEach((p, i) => { const q = P(p); i ? g.lineTo(...q) : g.moveTo(...q); }); g.stroke(); }, mi = p => [-p[0], p[1], p[2]];
    g.lineCap = g.lineJoin = 'round'; [120, 60, 0].forEach((th, i) => { const f = AS.rigPose(R, th, L), w = [f.segs[0], f.segs[1], f.segs[2]].map(M => [M[12], M[13], M[14]]).concat([f.tip]), col = ['#d5dbe2', '#b9c3cd', '#6b4226'][i]; line([...w.map(mi).reverse(), ...w], col, 9); if (i === 2) f.rods.forEach(r => { line(r, '#8a9aab', 3); line(r.map(mi), '#8a9aab', 3); }); if (i === 2) line([f.P, f.o], '#52606d', 5); });
    g.fillStyle = '#d9b98a'; g.fillRect(W / 2 - 60, H * .84, 120, 34);
  }
  const CAT = { blank: 'Bản vẽ trống', crankRocker: 'Nền tảng của hầu hết automata', hammer: 'Số thật từ dự án Elf', slider: 'Lên xuống hoặc tới lui thẳng', hoeken: 'Bàn chân đi gần như thẳng', watt6: 'Góc vỗ lớn từ tay quay nhỏ', gearCrank: 'Motor nhanh, tay quay chậm', camHammer: 'Nâng chậm, rơi nhanh', camBob: 'Thú nhún, sóng biển', twoPhase: 'Hai bên lệch nửa vòng', jansen: 'Bước đi như Strandbeest', manta: '11 lát 3D, cánh lượn sóng mềm', camBox: 'Tay quay hoặc motor, gắn hình SVG của bạn', stingrayWood: 'Kiểu kit gỗ: mọi khớp đều cắt laser', stingray: 'Trục khuỷu kéo cánh, cắt laser hết' };
  AS.openTemplates = function () {
    const g = $('tplGrid'); AS.openDlg('dlgTpl');
    if (!g.children.length) for (const [k, t] of Object.entries(AS.TEMPLATES)) {
      const b = document.createElement('button'), c = document.createElement('canvas'), n = document.createElement('span'); n.textContent = t.label.replace(/\s*\(.*\)$/, ''); const d = document.createElement('small'); d.textContent = CAT[k] || ''; n.append(d); b.append(c, n); g.append(b);
      b.onclick = () => { $('dlgTpl').hidden = true; AS.loadTemplate(k); };
      const m = t.make(); Object.assign(m.settings, { showDims: false, showMu: false, showRange: false }); AS.autoPicks(m); m.joints.forEach(j => j.name = '');
      if (m.rig) c.dataset.rig = m.rig.kind || 'khuyu';
      if (m.links.length) { const s = { cv: c, g: c.getContext('2d'), m, sim: AS.simulate(m), k: 0, kf: 0, view: { s: 1, ox: 0, oy: 0 }, sel: null, playing: true, tool: '', thumb: true }; s.A = { traces: AS.analyze(m, s.sim, { light: true, noClear: true }).traces, full: s.sim.full }; thumbs.push(s); }
    }
    g.querySelectorAll('canvas[data-rig]').forEach(c => rigThumb(c));
    cancelAnimationFrame(raf); let t0 = performance.now();
    thumbs.forEach(s => { // vừa khung theo cả hành trình
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < s.sim.N; i += 15) { const f = s.sim.frames[i]; if (f) for (let q = 0; q < f.P.length; q += 2) { x0 = Math.min(x0, f.P[q]); x1 = Math.max(x1, f.P[q]); y0 = Math.min(y0, f.P[q + 1]); y1 = Math.max(y1, f.P[q + 1]); } }
      s.m.links.forEach(l => { if (l.gear || l.cam) AS.wheelPts(s.m, l).forEach(p => { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }); });
      const W = s.cv.clientWidth, H = s.cv.clientHeight, z = Math.min((W - 28) / (x1 - x0), (H - 28) / (y1 - y0 || 1)); s.view = { s: z, ox: W / 2 - (x0 + x1) / 2 * z, oy: H / 2 + (y0 + y1) / 2 * z };
    });
    (function tick(now) { if ($('dlgTpl').hidden) return; const u = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : (now - t0) / 4000; thumbs.forEach(s => { s.kf = AS.mod(u, 1) * s.sim.N; s.k = Math.floor(s.kf); AS.render(s); }); raf = requestAnimationFrame(tick); })(t0);
  };
})();
