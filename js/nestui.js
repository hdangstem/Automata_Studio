'use strict';
// Màn hình "Xếp miếng trước khi xuất": kéo, xoay từng miếng trên ván, hoặc để app tự xếp cho tiết kiệm gỗ. Chỗ xếp lưu trong dự án (m.nest).
(function () {
  const AS = window.AS, $ = id => document.getElementById(id), GAP = 20;
  let cv, g, open = false, C = null, lay = null, bad = {}, sel = null, view = { s: 1, x: 0, y: 0 }, drag = null, run = null, P2 = new Map(), hover = null;
  const st = () => AS.st, opt = () => AS.nestOpt(st().m), sx = q => q.s * (opt().W + GAP);

  function load() { st()._cp = null; C = AS.cutParts(st()); lay = AS.layoutOf(st().m, C.parts); P2.clear(); if (sel && !lay.pos[sel]) sel = null; check(); }
  function check() { bad = AS.layoutCheck(st().m, C.parts, lay); draw(); info(); }
  function store() { AS.saveLayout(st().m, C.parts, lay); AS.commit({ noSim: true }); }
  const part = k => C.parts.find(p => p.key === k);
  const path = p => { let o = P2.get(p.key); if (o) return o; o = new Path2D(p.d); const h = new Path2D(); p.holes.forEach(q => { h.moveTo(q.p[0] + q.d / 2, q.p[1]); h.arc(q.p[0], q.p[1], q.d / 2, 0, 7); }); p.slots.forEach(d => h.addPath(new Path2D(d))); const e = new Path2D(); p.engrave.forEach(d => e.addPath(new Path2D(d))); o = { out: o, h, e }; P2.set(p.key, o); return o; };

  function fit() { const o = opt(), W = cv.clientWidth, H = cv.clientHeight, w = lay.n * (o.W + GAP) - GAP, s = Math.min((W - 40) / w, (H - 50) / o.H); view = { s, x: (W - w * s) / 2, y: (H - o.H * s) / 2 + 8 }; }
  function draw() {
    if (!open || !cv) return; const d = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight, o = opt(); if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); }
    g.setTransform(d, 0, 0, d, 0, 0); g.fillStyle = '#e9edf1'; g.fillRect(0, 0, W, H); const v = view; g.setTransform(d * v.s, 0, 0, d * v.s, d * v.x, d * v.y);
    for (let i = 0; i < lay.n; i++) { const x = i * (o.W + GAP), cloth = lay.vai != null && i >= lay.vai; g.fillStyle = cloth ? '#f3f4f8' : '#f7ecd6'; g.fillRect(x, 0, o.W, o.H); g.lineWidth = 1 / v.s; g.strokeStyle = '#9aa6b2'; g.strokeRect(x, 0, o.W, o.H); g.setLineDash([4 / v.s, 4 / v.s]); g.strokeStyle = '#c9b48c'; g.strokeRect(x + o.edge, o.edge, o.W - 2 * o.edge, o.H - 2 * o.edge); g.setLineDash([]);
      g.fillStyle = '#5b6875'; g.font = `${12 / v.s}px system-ui`; g.textAlign = 'left'; g.fillText(cloth ? 'Vải' : `Tấm ${i + 1} · ${o.W} × ${o.H} mm`, x, -6 / v.s); }
    C.parts.slice().sort((a, b) => (a.key === sel) - (b.key === sel)).forEach(p => {
      const q = lay.pos[p.key], [px, py, a] = AS.placeT(p, q), G = path(p), S = p.key === sel; g.save(); g.translate(px + sx(q), py); g.rotate(AS.rad(a));
      const F = new Path2D(G.out); F.addPath(G.h); g.fillStyle = bad[p.key] ? 'rgba(217,72,55,.32)' : S ? 'rgba(31,111,235,.28)' : p.key === hover ? '#e6c68f' : '#dcb87c'; g.fill(F, 'evenodd');
      g.lineWidth = (S ? 2 : 1) / v.s; g.strokeStyle = bad[p.key] ? '#b42318' : S ? '#1f6feb' : '#7a5a2c'; g.stroke(G.out); g.lineWidth = .8 / v.s; g.strokeStyle = '#4a6fa5'; g.stroke(G.h); if (p.engrave.length) { g.strokeStyle = '#333'; g.stroke(G.e); } g.restore();
      if (p.w * v.s > 34 || S) { g.fillStyle = '#3d2c12'; g.font = `${11 / v.s}px system-ui`; g.textAlign = 'center'; if (S || Math.min(p.w, p.h) * v.s > 26) g.fillText(p.name.length * 6 > p.w * v.s && !S ? '' : p.name, q.x + sx(q), q.y + 4 / v.s); }
    });
  }
  function info() {
    if (!open) return; const o = opt(), wood = C.parts.filter(p => !p.fabric), n = lay.vai == null ? lay.n : lay.vai, A = wood.reduce((a, p) => a + Math.abs(AS.area2(p.solid || p.poly)) / 2, 0); let low = 0; wood.forEach(p => { const q = lay.pos[p.key]; if (q.s === n - 1) AS.placedPoly(p, q).forEach(v => { if (v[1] > low) low = v[1]; }); }); low = Math.min(o.H, low + o.edge);
    const k = Object.keys(bad).length, p = sel && part(sel), used = ((n - 1) * o.H + low) * o.W; $('nStat').innerHTML = ''; const add = (a, b) => { const x = document.createElement('div'), y = document.createElement('div'); x.textContent = a; y.textContent = b; $('nStat').append(x, y); };
    add('Số miếng', String(wood.length)); add('Số tấm ván', String(n)); add('Tấm cuối dùng tới', `${AS.fmt(low, 0)} mm`); add('Gỗ dùng được', `${AS.fmt(100 * A / used, 0)}%`);
    const w = $('nWarnBox'); w.className = k ? 'warn' : 'ok'; const why = k && Object.entries(bad)[0]; w.textContent = k ? `${k} miếng chưa đạt: ${why[0].split('#')[0]} ${why[1]}.` : `Mọi miếng cách nhau và cách lề ít nhất ${Math.min(o.gap, o.edge)} mm.`;
    $('nSel').hidden = !p; $('nTip').hidden = !!p; if (p) { const q = lay.pos[sel]; $('nName').textContent = `${p.name} · ${AS.fmt(p.w)} × ${AS.fmt(p.h)} mm`; if (document.activeElement !== $('nAng')) $('nAng').value = +AS.mod(q.a, 360).toFixed(1); }
    $('nAuto').textContent = run ? 'Dừng, lấy kết quả này' : 'Xếp tự động'; $('nAuto').classList.toggle('primary', !run);
  }
  const toMM = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left - view.x) / view.s, (e.clientY - r.top - view.y) / view.s]; };
  const hit = ([x, y]) => { const L = C.parts.filter(p => { const q = lay.pos[p.key]; return AS.inPoly(AS.placedPoly(p, q), x - sx(q), y); }); return L.length ? (L.find(p => p.key === sel) || L[L.length - 1]).key : null; };
  // sau khi thả hoặc xoay: nếu đè lên miếng khác thì tự dạt sang chỗ trống gần nhất
  function settle() { const q = lay.pos[sel]; bad = AS.layoutCheck(st().m, C.parts, lay); if (bad[sel]) { const o = opt(), n = AS.nudge(st().m, C.parts, lay, sel, Math.hypot(o.W, o.H)); if (n) { q.x = n.x; q.y = n.y; } else { const p = part(sel), b = AS.placedPoly(p, q), w = Math.max(...b.map(v => v[0])) - Math.min(...b.map(v => v[0])), h = Math.max(...b.map(v => v[1])) - Math.min(...b.map(v => v[1])); if (w > o.W - 2 * o.edge || h > o.H - 2 * o.edge) AS.toast('Miếng này lớn hơn tấm ván ở góc xoay này.'); else { const s = p.fabric || lay.vai == null ? lay.n : lay.vai; if (!p.fabric && lay.vai != null) { C.parts.forEach(z => { if (z.fabric) lay.pos[z.key].s++; }); lay.vai++; } lay.n++; q.s = s; q.x = o.edge + w / 2; q.y = o.edge + h / 2; AS.toast('Tấm này hết chỗ nên miếng được chuyển sang tấm mới.'); fit(); } } } store(); check(); }
  function turn(d) { if (!sel) return; lay.pos[sel].a = AS.mod(lay.pos[sel].a + d, 360); settle(); }

  function auto() {
    if (run) { stop(); return; } const o = opt(), wood = C.parts.filter(p => !p.fabric), cloth = C.parts.filter(p => p.fabric), N = AS.nester(wood, o), before = JSON.stringify(st().m.nest), t0 = performance.now(); let last = t0; run = { N, before }; sel = null;
    const put = () => { const L = { pos: {}, n: N.best.n, big: N.best.big }; N.best.out.map(AS.nestConv).forEach(q => { L.pos[q.key] = q; }); N.best.big.forEach(p => { L.pos[p.key] = { s: 0, x: o.W / 2, y: o.H / 2, a: 0, big: true }; }); if (cloth.length) { const F = AS.autoNest(st().m, cloth, 0); L.vai = L.n; Object.values(F.pos).forEach(q => { q.s += L.n; L.pos[q.key] = q; }); F.big.forEach(p => { L.pos[p.key] = { s: L.n, x: o.W / 2, y: o.H / 2, a: 0, big: true }; }); L.n += Math.max(1, F.n); } lay = L; };
    const tick = () => { if (!run || run.N !== N) return; const t = performance.now(); let better = false; do better = N.step() || better; while (performance.now() - t < 30); if (better) { last = performance.now(); put(); bad = {}; fitOnce(); draw(); info(); }
      $('nProg').textContent = `Đã thử ${N.runs} cách, ${AS.fmt((performance.now() - t0) / 1000, 0)} giây`; if (performance.now() - last > 12000 || performance.now() - t0 > 60000) { stop(); return; } setTimeout(tick, 0); };
    let done = false; const fitOnce = () => { if (!done) { done = true; fit(); } }; info(); tick();
  }
  function stop() { const r = run; run = null; if (!r) return; $('nProg').textContent = `Xong: đã thử ${r.N.runs} cách, giữ cách tốn ít ván nhất. Ctrl+Z để về cách xếp cũ.`; store(); check(); }

  AS.openNest = () => {
    if (!st().m.links.length && !st().m.rig) { AS.toast('Bản vẽ trống, chưa có miếng nào để cắt.'); return; } AS.ensureDesign(); AS.openDlg('dlgNest'); open = true; cv = $('nestCv'); g = cv.getContext('2d'); if (!cv.on) bind(); sel = null; load(); fit(); const o = opt(), s = st().m.settings;
    $('nW').value = s.bed[0]; $('nH').value = s.bed[1]; $('nGap').value = o.gap; $('nEdge').value = o.edge; $('nGrain').value = o.grain; $('nProg').textContent = ''; draw(); info(); if (!st().m.nest) auto();
  };
  AS.nestRefresh = () => { if (open && !$('dlgNest').hidden && !run) { load(); } };
  function bind() {
    cv.on = true; new ResizeObserver(() => { if (open && lay) { fit(); draw(); } }).observe(cv); new MutationObserver(() => { if ($('dlgNest').hidden) { if (run) stop(); open = false; } }).observe($('dlgNest'), { attributes: true });
    cv.oncontextmenu = e => e.preventDefault();
    cv.addEventListener('pointerdown', e => { cv.focus(); if (run) return; cv.setPointerCapture(e.pointerId); const p = toMM(e), k = e.button === 0 ? hit(p) : null; sel = e.button === 0 ? k : sel; drag = k ? { k, p, q: Object.assign({}, lay.pos[k]) } : { pan: [e.clientX - view.x, e.clientY - view.y] }; draw(); info(); });
    cv.addEventListener('pointermove', e => { if (!lay || run) return; if (!drag) { const h = hit(toMM(e)); if (h !== hover) { hover = h; cv.style.cursor = h ? 'move' : 'default'; draw(); } return; } if (drag.pan) { view.x = e.clientX - drag.pan[0]; view.y = e.clientY - drag.pan[1]; draw(); return; }
      const o = opt(), p = toMM(e), q = lay.pos[drag.k], X = drag.q.x + drag.q.s * (o.W + GAP) + p[0] - drag.p[0], y = drag.q.y + p[1] - drag.p[1], cloth = !!part(drag.k).fabric, a = cloth ? lay.vai : 0, b = cloth ? lay.n - 1 : (lay.vai == null ? lay.n : lay.vai) - 1; q.s = Math.max(a, Math.min(b, Math.floor((X + GAP / 2) / (o.W + GAP)))); q.x = X - q.s * (o.W + GAP); q.y = y; drag.moved = true; draw(); });
    const up = () => { const d = drag; drag = null; if (d && d.k && d.moved) settle(); }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', e => { e.preventDefault(); const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, s = Math.max(.1, Math.min(30, view.s * Math.exp(-e.deltaY * .0015))); view.x = x - (x - view.x) * s / view.s; view.y = y - (y - view.y) * s / view.s; view.s = s; draw(); }, { passive: false });
    window.addEventListener('keydown', e => { if (!open || run || /INPUT|SELECT/.test(document.activeElement.tagName) || e.ctrlKey || e.metaKey) return; const k = e.key.toLowerCase(), D = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k]; if (k === 'r') turn(e.shiftKey ? 15 : 90); else if (D && sel) { e.preventDefault(); const q = lay.pos[sel], f = e.shiftKey ? 10 : e.altKey ? .1 : 1; q.x += D[0] * f; q.y += D[1] * f; store(); check(); } });
    const set = (id, fn) => { $(id).onchange = e => { fn(e.target.value); st()._cp = null; AS.commit({ noSim: true }); load(); fit(); draw(); }; }, s = () => st().m.settings, num = (v, d, lo) => Math.max(lo, +v || d);
    set('nW', v => s().bed[0] = num(v, 600, 20)); set('nH', v => s().bed[1] = num(v, 900, 20)); set('nGap', v => { s().gap = num(v, 2, 2); $('nGap').value = s().gap; }); set('nEdge', v => { s().edge = num(v, 2, 2); $('nEdge').value = s().edge; }); set('nGrain', v => s().grain = v);
    $('nAng').onchange = e => { if (sel) { lay.pos[sel].a = AS.mod(+e.target.value || 0, 360); settle(); } }; $('nRot').onclick = () => turn(90); $('nAuto').onclick = auto; $('nFit').onclick = () => { fit(); draw(); };
    $('nExport').onclick = () => { if (run) stop(); const r = AS.exportCutSVG(st(), { layout: lay }); AS.out(AS.safeName(st().m.name) + '_cat.svg', r.svg, 'image/svg+xml'); AS.toast(`Đã xuất ${r.parts} miếng trên ${r.sheets} tấm.` + (r.warn.length ? ' ⚠ ' + r.warn.join('; ') : '')); };
  }
  $('bExport').onclick = () => AS.openNest();
})();
