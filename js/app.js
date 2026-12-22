'use strict';
// Điều khiển chính: trạng thái, chuột/phím, phát lại, lịch sử, lưu tự động.
(function () {
  const AS = window.AS, $ = id => document.getElementById(id);
  const cv = $('cv');
  const st = AS.st = {
    cv, g: cv.getContext('2d'), m: AS.newModel(), sim: null, A: null, k: 0, kf: 0, oscDir: 1,
    view: { s: 3, ox: 300, oy: 300 }, sel: null, hover: null, tool: 'select', draft: null, mouse: null,
    playing: false, hist: [], hi: -1, dirty: true,
  };

  // ---------- mô phỏng & lịch sử ----------
  AS.resim = function (opts = {}) {
    if (st.m.rig) st.sim = AS.rigSim(st.m); else { AS.autoPicks(st.m); st.sim = AS.simulate(st.m); } st.simSeq = (st.simSeq || 0) + 1; st.modelKey = 'm' + st.simSeq; st.fastSim = !!opts.fast;
    st.A = st.m.rig ? AS.rigAnalyze(st.m, st.sim) : AS.analyze(st.m, st.sim);
    if (!opts.fast) AS.assembly(st);
    if (!opts.fast) st.artWarn = AS.artChecks(st.m);
    clampK(); syncPlaybar(); st.dirty = true;
    if (!opts.fast) AS.panels.refresh();
    if (!opts.fast && AS.nestRefresh) AS.nestRefresh();
  };
  // lắp ráp: chốt/trục đâm khâu, motor không có chỗ, bộ phận thiếu
  AS.assembly = s => { if (!s.m.rig && !s.sim.static) s.A.hits = AS.layers(s).hits; (s.A.hits || []).forEach(h => s.A.warn.push(h.text)); if (s.m.rig || (s.m.parts || []).length) AS.buildParts(s).warn.forEach(w => s.A.warn.push(w)); };
  function clampK() {
    const s = st.sim;
    if (s.static) { st.k = 0; st.kf = 0; return; }
    if (s.full) { st.k = AS.mod(st.k, s.N); } else st.k = Math.max(s.lo, Math.min(s.hi, st.k));
    st.kf = st.k;
  }
  // khâu/khớp đang chọn: nếu gắn motor vào đây thì quay được bao nhiêu (tính lười, có cache)
  AS.whatIf = function () {
    const m = st.m; let lid = null;
    if (st.sel && st.sel.type === 'link') lid = st.sel.id;
    if (st.sel && st.sel.type === 'joint') { const j = AS.J(m, st.sel.id); if (j && j.ground) { const l = AS.linksOf(m, j.id).find(l => !l.gear && !l.cam && l.joints.filter(id => (AS.J(m, id) || {}).ground).length === 1); lid = l ? l.id : null; } }
    const l = lid && AS.L(m, lid);
    if (!l || l.gear || l.cam || (m.driver && m.driver.link === lid)) return null;
    const key = st.simSeq + '|' + lid;
    if (st._wi && st._wi.key === key) return st._wi.r;
    if (st.fastSim) return null;
    const r = AS.driveRange(m, lid); st._wi = { key, r: r && !r.bad ? Object.assign(r, { link: lid }) : null }; return st._wi.r;
  };
  AS.commit = function (opts = {}) {
    st.hist = st.hist.slice(0, st.hi + 1); st.hist.push(JSON.stringify(st.m)); if (st.hist.length > 200) st.hist.shift(); st.hi = st.hist.length - 1;
    if (!opts.noSim) AS.resim();
    autosave();
  };
  function restore(i) { st.hi = i; st.m = JSON.parse(st.hist[i]); fixSettings(); st.sel = null; st.draft = null; st.k = 0; if (st.sim) st.playing = false; AS.resim(); setPlay(false); AS.updateHint(); autosave(); }
  AS.undo = () => { if (st.hi > 0) restore(st.hi - 1); };
  AS.redo = () => { if (st.hi < st.hist.length - 1) restore(st.hi + 1); };
  function fixSettings() { if (!st.m.settings.make) st.m.settings.make = 'in3d'; if (st.m.settings.kerf == null) st.m.settings.kerf = 0; if (st.m.settings.tabAdd) st.m.settings.kerf += st.m.settings.tabAdd / 2; delete st.m.settings.tabAdd; const b = AS.newModel().settings; st.m.settings = Object.assign(b, st.m.settings); if (!st.m.gearPairs) st.m.gearPairs = []; if (!st.m.parts) st.m.parts = []; }
  let saveT = null; AS.stopLocalSave = () => clearTimeout(saveT);
  function autosave() {
    if (AS.live && AS.live.on) { AS.live.save(); return; }
    clearTimeout(saveT);
    saveT = setTimeout(() => { try { localStorage.setItem('automata-studio-autosave', AS.projectJSON(st.m)); } catch (e) { toast('Không lưu tự động được (ảnh quá lớn) — nhớ bấm Lưu.'); } }, 400);
  }
  AS.setModel = function (m, keepView, keepHist) {
    st.m = m; fixSettings(); st.sel = null; st.draft = null; st.k = 0; st.playing = false;
    if (!keepHist) { st.hist = []; st.hi = -1; } AS.commit({ noSim: true }); AS.resim(); if (!keepView) AS.fitView(); setPlay(false); AS.updateHint(); if (st.view3) { AS.fit3D(); st.refit = true; }
  };

  // Sửa thiết kế khi đang ở tư thế khác: lấy tư thế hiện tại làm tư thế thiết kế mới
  AS.ensureDesign = function () {
    const sim = st.sim; if (st.m.rig || sim.static || st.k === 0) return;
    const fr = AS.frameAt(sim, st.k), m = st.m;
    m.links.forEach(l => {
      if (!l.shape) return; const bi = sim.C.bIndex.get(l.id), T = AS.bodyMatrix(sim, bi, fr);
      l.shape = l.shape.map(p => AS.M.ap(T, p[0], p[1]).map(v => +v.toFixed(4)));
    });
    m.arts.forEach(a => {
      if (a.body === 'ground') return; const bi = sim.C.bIndex.get(a.body); if (bi === undefined) return;
      const T = AS.bodyMatrix(sim, bi, fr), p = AS.M.ap(T, a.x, a.y); a.x = p[0]; a.y = p[1]; a.rot = (a.rot || 0) + AS.deg(fr.q[3 * bi + 2]);
    });
    m.links.forEach(l => {
      const w = l.gear || l.cam; if (!w) return; const bi = sim.C.bIndex.get(l.id); if (bi === undefined) return;
      w.phase = +AS.mod((w.phase || 0) + AS.deg(fr.q[3 * bi + 2]), 360).toFixed(4);
    });
    m.joints.forEach(j => { const p = AS.jointPos(sim, fr, j.id); j.x = +p.x.toFixed(4); j.y = +p.y.toFixed(4); });
    st.k = 0; st.playing = false; setPlay(false); AS.resim({ fast: true });
  };

  // ---------- khung nhìn ----------
  AS.fitView = function () {
    if (st.view3) { AS.fit3D(); return; }
    const m = st.m, W = cv.clientWidth, H = cv.clientHeight; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const add = (x, y) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); };
    m.joints.forEach(j => add(j.x, j.y));
    if (st.A && st.A.traces) Object.values(st.A.traces).forEach(ps => ps.forEach(p => add(p.x, p.y)));
    m.arts.forEach(a => { const im = AS.images[a.img]; if (!im) return; const T = AS.artMatrix(a); [[0, 0], [im.w, 0], [0, im.h], [im.w, im.h]].forEach(([u, v]) => add(...AS.M.ap(T, u, v))); });
    m.links.forEach(l => (l.shape || []).forEach(p => add(p[0], p[1])));
    if (!isFinite(x0)) { x0 = -50; x1 = 150; y0 = -50; y1 = 100; }
    const pad = Math.min(70, W * .12), s = Math.min((W - 2 * pad) / Math.max(x1 - x0, 20), (H - 2 * pad) / Math.max(y1 - y0, 20));
    st.view.s = Math.max(0.05, Math.min(s, 40)); st.view.ox = W / 2 - (x0 + x1) / 2 * st.view.s; st.view.oy = H / 2 + 14 + (y0 + y1) / 2 * st.view.s; st.dirty = true;
  };

  // ---------- công cụ ----------
  const HINTS = {
    link: 'Bấm từng điểm để vẽ chuỗi khâu. Bấm khớp có sẵn để nối. Esc để dừng.',
    point: 'Bấm lên khâu để đặt điểm theo dõi.',
    gear: 'Bấm để đặt bánh răng. Đặt gần bánh khác thì tự hút vào ăn khớp (giữ Alt để đặt tự do).',
    cam: 'Bấm chỗ trống để tạo cam, hoặc bấm vào một khâu quay quanh đất để biến nó thành cam.',
  };
  AS.updateHint = () => { $('hint').textContent = AS.meas && AS.meas.on ? 'Thước: bấm cạnh, lỗ hoặc mặt để đo. Bấm thêm vật thứ hai để đo khoảng cách. Esc để thôi.' : st.view3 ? 'Kéo để xoay, lăn để phóng to, kéo chuột phải để di chuyển' : HINTS[st.tool] || (st.m.links.length ? '' : 'Bản vẽ trống. Bấm Khâu để vẽ, hoặc mở ☰ → Tạo mới từ mẫu.'); };
  AS.setTool = function (t) {
    if (t !== 'measure' && AS.meas && AS.meas.on && !st.view3) { st.tool = t; AS.meas.set(false); }
    st.tool = t; st.draft = null;
    document.querySelectorAll('#tools [data-tool]').forEach(b => { const on = b.dataset.tool === t; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    AS.updateHint(); cv.style.cursor = t === 'select' ? 'default' : 'crosshair'; st.dirty = true;
  };

  // ---------- loại khớp: nơi DUY NHẤT đổi Tự do / Đất / Motor / Trượt ----------
  AS.jointType = (m, j) => m.driver && m.driver.pivot === j.id ? 'motor' : j.ground ? 'ground' : j.slider ? 'slide' : 'free';
  AS.setJointType = function (id, type) {
    const m = st.m, j = AS.J(m, id); if (!j || j.hw === 'none') { toast('Điểm theo dõi không có lỗ nên không làm khớp được.'); return; }
    if (AS.jointType(m, j) === type) return;
    let link = null;
    if (type === 'motor') {                        // motor cần đất -> tự cố định khớp; chọn khâu quay được hết vòng
      const cand = AS.linksOf(m, id).filter(l => !l.joints.some(o => o !== id && (AS.J(m, o) || {}).ground));
      if (!cand.length) { toast(AS.linksOf(m, id).length ? 'Khâu ở khớp này đã có khớp đất khác nên không quay được.' : 'Khớp này chưa thuộc khâu nào. Vẽ một khâu từ khớp này trước.'); return; }
      AS.ensureDesign(); const old = [j.ground, j.slider]; j.ground = true; j.slider = null;
      link = cand.length === 1 ? cand[0] : cand.find(l => { const r = AS.driveRange(m, l.id); return r && r.full; }) || cand[0];
      if (!link) { [j.ground, j.slider] = old; return; }
    } else AS.ensureDesign();
    const had = !!m.driver, was = AS.jointType(m, j);
    j.ground = type === 'ground' || type === 'motor'; j.slider = type === 'slide' ? { angle: 0 } : null; if (j.ground) j.cam = null;
    if (type === 'motor') { m.driver = { link: link.id, pivot: id }; toast(`Motor quay ${link.name} tại ${j.name}${had ? ' (đã chuyển từ chỗ cũ)' : ''}.`); }
    else if (was === 'motor') { m.driver = null; toast('Đã bỏ motor.'); }
    st.k = 0; AS.commit();
  };
  // nhận bản mới từ file (người khác vừa sửa): giữ khung nhìn, vật chọn, vị trí phát; vẫn hoàn tác được
  AS.applyRemote = function (m) {
    const keep = { k: st.k, p: st.playing, sel: st.sel }; st.m = m; fixSettings(); st.hist = st.hist.slice(0, st.hi + 1); st.hist.push(JSON.stringify(m)); st.hi = st.hist.length - 1;
    const s = keep.sel, L = s && (s.type === 'joint' ? m.joints : s.type === 'link' ? m.links : m.arts); st.sel = s && L.some(x => x.id === s.id) ? s : null; st.draft = null; st.k = keep.k; AS.resim(); setPlay(keep.p);
    if (m.rig && !st.view3) AS.setView('3d');
  };
  AS.isBusy = () => !!drag || /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName) && document.activeElement.type !== 'range' && document.activeElement.type !== 'checkbox';
  AS.select = function (sel) { st.sel = sel; AS.panels.showTab('props'); AS.panels.refresh(); st.dirty = true; };

  const snapV = (v, e) => (st.m.settings.snap && !(e && e.altKey)) ? Math.round(v / st.m.settings.grid) * st.m.settings.grid : +v.toFixed(3);
  const mouseWorld = e => { const r = cv.getBoundingClientRect(); return AS.toWorld(st.view, e.clientX - r.left, e.clientY - r.top); };
  const mouseScreen = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };

  function addJoint(x, y, o) { const j = AS.newJoint(x, y, Object.assign({ name: AS.nextJointName(st.m) }, o || {})); st.m.joints.push(j); return j; }
  function linkHitPoint(hit, w, e) { // điểm trên thân khâu trong toạ độ thiết kế (đang ở tư thế thiết kế)
    return { x: snapV(w.x, e), y: snapV(w.y, e) };
  }

  function onToolClick(e) {
    const [sx, sy] = mouseScreen(e), w = mouseWorld(e), m = st.m;
    if (st.tool === 'link') {
      AS.ensureDesign();
      let hit = AS.hitTest(st, sx, sy, ['joint']), j;
      if (hit) j = AS.J(m, hit.id);
      else {
        const lh = AS.hitTest(st, sx, sy, ['link']);
        const p = linkHitPoint(lh, w, e); j = addJoint(p.x, p.y);
        if (lh) { const l = AS.L(m, lh.id); l.joints.push(j.id); }
      }
      if (st.draft && st.draft !== j.id) {
        const exists = m.links.some(l => l.joints.length === 2 && l.joints.includes(st.draft) && l.joints.includes(j.id));
        if (!exists) m.links.push(AS.newLink([st.draft, j.id], { name: AS.nextLinkName(m) }));
      }
      st.draft = j.id; AS.commit(); return;
    }
    if (st.tool === 'point') {
      AS.ensureDesign();
      const hj = AS.hitTest(st, sx, sy, ['joint']);
      if (hj) { const j = AS.J(m, hj.id); j.trace = !j.trace; AS.commit(); return; }
      const lh = AS.hitTest(st, sx, sy, ['link']); if (!lh) { toast('Bấm lên một khâu để thêm điểm.'); return; } AS.setTool('select');
      const j = addJoint(+w.x.toFixed(2), +w.y.toFixed(2), { trace: true, hw: 'none' }); AS.L(m, lh.id).joints.push(j.id);
      st.m.settings.speedJoint = j.id; AS.commit(); AS.select({ type: 'joint', id: j.id }); return;
    }
    if (st.tool === 'gear') {
      AS.ensureDesign();
      const prev = st.sel && st.sel.type === 'link' ? AS.L(m, st.sel.id) : null, chain = prev && prev.gear;
      const hit = AS.hitTest(st, sx, sy, ['joint']); let j;
      const z = 24, mod = chain ? prev.gear.module : m.settings.module;
      if (hit) { j = AS.J(m, hit.id); j.ground = true; j.slider = null; }
      else {
        let x = snapV(w.x, e), y = snapV(w.y, e);
        if (chain) { const c = AS.pivotOf(m, prev), d = (prev.gear.z + z) * mod / 2, a = Math.atan2(w.y - c.y, w.x - c.x); x = +(c.x + d * Math.cos(a)).toFixed(4); y = +(c.y + d * Math.sin(a)).toFixed(4); }
        else if (!e.altKey) { const sn = AS.gearSnap(m, { z, module: mod }, w.x, w.y, Math.max(20 / st.view.s, 0.3 * z * mod)); if (sn) { x = sn.x; y = sn.y; } }
        j = addJoint(x, y, { ground: true });
      }
      const nG = m.links.filter(l => l.gear).length + 1;
      const l = AS.newLink([j.id], { name: 'Bánh răng ' + nG, gear: { z, module: mod, phase: 0 } }); m.links.push(l);
      if (chain && !hit) { m.gearPairs.push({ a: prev.id, b: l.id, type: 'ext' }); AS.alignGear(m, prev, l); }
      const sy2 = AS.syncGearPairs(m, [l.id]); if (sy2.added.length) toast('Ăn khớp: ' + sy2.added.join(', '));
      if (!m.driver) m.driver = { link: l.id, pivot: j.id };
      AS.commit(); AS.select({ type: 'link', id: l.id }); return;
    }
    if (st.tool === 'cam') {
      AS.ensureDesign();
      const lh = AS.hitTest(st, sx, sy, ['link']); let l;
      const cam = { rb: 20, rr: 5, segs: AS.CAM_PRESETS.ecc.segs(10), preset: 'ecc', h: 10, phase: 0 };
      if (lh) {
        l = AS.L(m, lh.id); if (!l.joints.some(id => AS.J(m, id).ground)) { toast('Cam phải quay quanh một khớp đất. Chọn khớp tâm rồi bấm Đất.'); return; }
        l.gear = null; l.cam = cam;
      } else {
        const j = addJoint(snapV(w.x, e), snapV(w.y, e), { ground: true });
        l = AS.newLink([j.id], { name: 'Cam ' + (m.links.filter(x => x.cam).length + 1), cam }); m.links.push(l);
        if (!m.driver) m.driver = { link: l.id, pivot: j.id };
      }
      AS.commit(); AS.select({ type: 'link', id: l.id }); AS.setTool('select'); toast('Tiếp theo: chọn khớp con lăn rồi đặt "Chạy theo cam" ở bảng bên phải.'); return;
    }
  }
  AS.deleteSel = function () {
    const s = st.sel, m = st.m; if (!s) return;
    AS.ensureDesign();
    if (s.type === 'joint') {
      m.links.forEach(l => l.joints = l.joints.filter(id => id !== s.id));
      m.links = m.links.filter(l => l.joints.length >= 2 || (l.shape && l.joints.length));
      m.joints = m.joints.filter(j => j.id !== s.id);
    } else if (s.type === 'link') {
      m.links = m.links.filter(l => l.id !== s.id);
      m.arts.forEach(a => { if (a.body === s.id) a.body = 'ground'; });
      const used = new Set(m.links.flatMap(l => l.joints));
      m.joints = m.joints.filter(j => used.has(j.id) || j.ground);
    } else if (s.type === 'art') m.arts = m.arts.filter(a => a.id !== s.id);
    m.gearPairs = (m.gearPairs || []).filter(gp => AS.L(m, gp.a) && AS.L(m, gp.b));
    m.joints.forEach(j => { if (j.cam && !(AS.L(m, j.cam) || {}).cam) j.cam = null; });
    if (m.driver && (!AS.L(m, m.driver.link) || !AS.J(m, m.driver.pivot))) m.driver = null;
    st.sel = null; AS.commit();
  };

  function mergeJoints(fromId, toId) {
    const m = st.m, a = AS.J(m, fromId), b = AS.J(m, toId);
    m.links.forEach(l => {
      if (!l.joints.includes(fromId)) return;
      if (l.joints.includes(toId)) l.joints = l.joints.filter(id => id !== fromId);
      else l.joints = l.joints.map(id => id === fromId ? toId : id);
    });
    b.ground = b.ground || a.ground; b.trace = b.trace || a.trace;
    if (m.driver && m.driver.pivot === fromId) m.driver.pivot = toId;
    m.links = m.links.filter(l => l.joints.length >= 2 || l.shape);
    m.joints = m.joints.filter(j => j.id !== fromId);
    st.sel = { type: 'joint', id: toId }; toast(`Đã nối ${a.name} vào ${b.name}.`);
  }

  // ---------- chuột ----------
  let drag = null, spaceDown = false;
  cv.addEventListener('contextmenu', e => { e.preventDefault(); if (st.draft) { st.draft = null; st.dirty = true; } });
  cv.addEventListener('pointerdown', e => {
    cv.setPointerCapture(e.pointerId);
    const [sx, sy] = mouseScreen(e);
    if (e.button === 1 || e.button === 2 || spaceDown) { drag = { kind: 'pan', sx, sy, ox: st.view.ox, oy: st.view.oy }; return; }
    if (e.button !== 0) return;
    if (st.tool !== 'select') { onToolClick(e); return; }
    const hit = AS.hitTest(st, sx, sy);
    if (!hit) { drag = { kind: 'pan', sx, sy, ox: st.view.ox, oy: st.view.oy, clear: true }; return; }
    st.sel = hit; AS.panels.refresh(); st.dirty = true;
    drag = { kind: hit.type, id: hit.id, sx, sy, start: mouseWorld(e), moved: false };
  });
  cv.addEventListener('pointermove', e => {
    const [sx, sy] = mouseScreen(e), w = mouseWorld(e); st.mouse = w;
    $('coords').textContent = `x ${AS.fmt(w.x)}  y ${AS.fmt(w.y)} mm`;
    if (st.tool === 'link') {
      const h = AS.hitTest(st, sx, sy, ['joint']);
      st.snapPt = h ? AS.jointPos(st.sim, AS.frameAt(st.sim, st.k), h.id) : { x: snapV(w.x, e), y: snapV(w.y, e) }; st.dirty = true;
    }
    if (!drag) { const h = AS.hitTest(st, sx, sy); if ((h && h.id) !== (st.hover && st.hover.id)) { st.hover = h; st.dirty = true; } return; }
    if (drag.kind === 'pan') { st.view.ox = drag.ox + sx - drag.sx; st.view.oy = drag.oy + sy - drag.sy; if (Math.hypot(sx - drag.sx, sy - drag.sy) > 3) drag.clear = false; st.dirty = true; return; }
    if (!drag.moved) {
      if (Math.hypot(sx - drag.sx, sy - drag.sy) < 4) return;
      drag.moved = true; st.dragging = true; AS.ensureDesign(); drag.start = mouseWorld(e);
      const m = st.m;
      if (drag.kind === 'joint') { const j = AS.J(m, drag.id); drag.o = { x: j.x, y: j.y }; }
      if (drag.kind === 'link') { const l = AS.L(m, drag.id); drag.wheel = !!(l.gear || l.cam); drag.o = l.joints.map(id => { const j = AS.J(m, id); return { j, x: j.x, y: j.y }; }); drag.shape = l.shape ? l.shape.map(p => p.slice()) : null; drag.arts = m.arts.filter(a => a.body === l.id).map(a => ({ a, x: a.x, y: a.y })); }
      if (drag.kind === 'art') { const a = m.arts.find(a => a.id === drag.id); drag.o = { x: a.x, y: a.y }; }
    }
    const m = st.m, dx = w.x - drag.start.x, dy = w.y - drag.start.y;
    if (drag.kind === 'joint') {
      const j = AS.J(m, drag.id); let x = snapV(drag.o.x + dx, e), y = snapV(drag.o.y + dy, e);
      const lk = AS.linksOf(m, j.id).find(l => l.locked);
      if (lk) {
        const o = AS.J(m, lk.joints.find(id => id !== j.id)), L = Math.hypot(drag.o.x - o.x, drag.o.y - o.y), a = Math.atan2(w.y - o.y, w.x - o.x);
        x = +(o.x + L * Math.cos(a)).toFixed(3); y = +(o.y + L * Math.sin(a)).toFixed(3);
      }
      st.gearSnap = null;
      const gl = j.ground && AS.linksOf(m, j.id).find(l => l.gear && AS.pivotOf(m, l) === j);
      if (gl && !e.altKey) { const sn = AS.gearSnap(m, gl.gear, drag.o.x + dx, drag.o.y + dy, Math.max(14 / st.view.s, 0.6 * gl.gear.module), [gl.id]); if (sn) { x = sn.x; y = sn.y; st.gearSnap = sn; } }
      j.x = x; j.y = y;
      const h = AS.hitTest(st, sx, sy, ['joint']);
      st.mergeTarget = null;
      m.joints.forEach(o => { if (o.id === j.id) return; const [ox, oy] = AS.toScreen(st.view, o.x, o.y); if (Math.hypot(ox - sx, oy - sy) < 10) st.mergeTarget = o.id; });
    } else if (drag.kind === 'link') {
      const ddx = snapV(dx, e), ddy = snapV(dy, e);
      let ddx2 = ddx, ddy2 = ddy; st.gearSnap = null;
      const lk = AS.L(m, drag.id);
      if (drag.wheel && lk.gear && !e.altKey) {          // kéo cả bánh răng: hút vào bánh khác
        const pv = AS.pivotOf(m, lk), o0 = drag.o.find(o => o.j === pv);
        if (o0) { const sn = AS.gearSnap(m, lk.gear, o0.x + dx, o0.y + dy, Math.max(14 / st.view.s, 0.6 * lk.gear.module), [lk.id]); if (sn) { ddx2 = sn.x - o0.x; ddy2 = sn.y - o0.y; st.gearSnap = sn; } }
      }
      drag.o.forEach(o => { if (!o.j.ground || drag.wheel) { o.j.x = +(o.x + ddx2).toFixed(3); o.j.y = +(o.y + ddy2).toFixed(3); } });
      if (drag.shape) AS.L(m, drag.id).shape = drag.shape.map(p => [p[0] + ddx2, p[1] + ddy2]);
      drag.arts.forEach(o => { o.a.x = o.x + ddx2; o.a.y = o.y + ddy2; });
    } else if (drag.kind === 'art') {
      const a = m.arts.find(a => a.id === drag.id); a.x = +(drag.o.x + dx).toFixed(2); a.y = +(drag.o.y + dy).toFixed(2);
    }
    AS.resim({ fast: true });
  });
  cv.addEventListener('pointerup', e => {
    if (!drag) return;
    if (drag.kind === 'pan' && drag.clear) { st.sel = null; AS.panels.refresh(); }
    if (drag.moved) {
      if (drag.kind === 'joint' && st.mergeTarget) mergeJoints(drag.id, st.mergeTarget);
      const gid = drag.kind === 'link' ? [drag.id] : drag.kind === 'joint' ? AS.linksOf(st.m, drag.id).filter(l => l.gear).map(l => l.id) : [];
      if (gid.length) {
        const r = AS.syncGearPairs(st.m, gid);
        const msg = [r.removed.length ? 'Đã tách: ' + r.removed.join(', ') : '', r.added.length ? 'Ăn khớp: ' + r.added.join(', ') : ''].filter(Boolean).join(' · ');
        if (msg) toast(msg);
      }
      st.mergeTarget = null; st.gearSnap = null; AS.commit();
    }
    drag = null; st.dragging = false; st.dirty = true;
  });
  cv.addEventListener('wheel', e => {
    e.preventDefault(); const [sx, sy] = mouseScreen(e), v = st.view, f = Math.exp(-e.deltaY * 0.0015);
    const ns = Math.max(0.03, Math.min(v.s * f, 80)); v.ox = sx - (sx - v.ox) * ns / v.s; v.oy = sy - (sy - v.oy) * ns / v.s; v.s = ns; st.dirty = true;
  }, { passive: false });

  // kéo-thả file
  cv.addEventListener('dragover', e => e.preventDefault());
  cv.addEventListener('drop', e => {
    e.preventDefault(); const f = e.dataTransfer.files[0]; if (!f) return;
    if (/\.json$/i.test(f.name)) openFile(f); else if (/^image\//.test(f.type) || /\.svg$/i.test(f.name)) addImageFile(f, mouseWorld(e));
  });

  // ---------- phím ----------
  window.addEventListener('keydown', e => {
    if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
    const k = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) {
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); AS.undo(); }
      else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); AS.redo(); }
      else if (k === 's') { e.preventDefault(); saveFile(); }
      else if (k === 'o') { e.preventDefault(); $('fOpen').click(); }
      return;
    }
    if (k === ' ') { e.preventDefault(); if (!e.repeat) { spaceDown = true; spaceT = performance.now(); } return; }
    if (document.querySelector('.modal:not([hidden])')) { if (k === 'escape') AS.closeDlgs(); return; }
    if (k === '?') { AS.openDlg('help'); return; }
    if (k === '3') { AS.setView(st.view3 ? '2d' : '3d'); return; }
    if (k === 'escape' && AS.closeDlgs()) return;
    if (k === 'd' || (k === 'escape' && AS.meas.on)) { AS.meas.set(k === 'd' && !AS.meas.on); return; }
    if (st.view3 && /^[vlbkgmsti]$|^delete$|^backspace$|^arrow/.test(k)) return;
    const tools = { v: 'select', l: 'link', b: 'gear', k: 'cam' }, sj = st.sel && st.sel.type === 'joint' && AS.J(st.m, st.sel.id);
    if (tools[k]) { AS.setTool(tools[k]); return; }
    const ty = { g: 'ground', m: 'motor', s: 'slide' }[k];
    if (ty) { if (!sj) toast('Chọn một khớp trước, rồi bấm phím này.'); else AS.setJointType(sj.id, AS.jointType(st.m, sj) === ty ? 'free' : ty); return; }
    if (k === 't') { if (sj) { sj.trace = !sj.trace; AS.commit(); } else AS.setTool('point'); return; }
    if (k === 'i') { $('fImg').click(); return; }
    if (k === 'f') { AS.fitView(); return; }
    if (k === 'escape') { st.draft = null; if (st.tool !== 'select') AS.setTool('select'); else { st.sel = null; AS.panels.refresh(); } st.dirty = true; return; }
    if (k === 'delete' || k === 'backspace') { AS.deleteSel(); return; }
    if (k === ',' || k === '.') { stepFrame(k === '.' ? 1 : -1); return; }
    if (k.startsWith('arrow') && st.sel && st.sel.type === 'joint') {
      e.preventDefault(); AS.ensureDesign(); const j = AS.J(st.m, st.sel.id), d = (e.shiftKey ? 10 : e.altKey ? 0.1 : 1);
      if (k === 'arrowleft') j.x = +(j.x - d).toFixed(3); if (k === 'arrowright') j.x = +(j.x + d).toFixed(3);
      if (k === 'arrowup') j.y = +(j.y + d).toFixed(3); if (k === 'arrowdown') j.y = +(j.y - d).toFixed(3);
      AS.commit();
    }
  });
  let spaceT = 0;
  window.addEventListener('keyup', e => { if (e.key === ' ') { spaceDown = false; if (performance.now() - spaceT < 250 && !drag) setPlay(!st.playing); } });

  // ---------- phát lại ----------
  function setPlay(on) { st.playing = on && !st.sim.static; const b = $('bPlay'); b.innerHTML = AS.icon(st.playing ? 'pause' : 'play'); b.title = (st.playing ? 'Dừng' : 'Chạy') + ' (Space)'; b.setAttribute('aria-label', b.title); st.dirty = true; }
  function stepFrame(d) { setPlay(false); const s = st.sim; if (s.static) return; st.k = s.full ? AS.mod(st.k + d * st.m.settings.dir, s.N) : Math.max(s.lo, Math.min(s.hi, st.k + d)); st.kf = st.k; syncPlaybar(); st.dirty = true; }
  function syncPlaybar() {
    const s = st.sim, sc = $('scrub');
    if (s.static) { sc.min = 0; sc.max = 0; sc.value = 0; sc.disabled = true; }
    else { sc.disabled = false; sc.min = s.full ? 0 : s.lo; sc.max = s.full ? s.N - 1 : s.hi; sc.value = st.k; }
    $('thetaTxt').textContent = s.static ? '—' : `${AS.fmt(AS.thetaAt(s, st.k), 0)}°`;
    $('rpm').value = st.m.settings.rpm;
    const bd = $('bDir'), ccw = st.m.settings.dir > 0; bd.innerHTML = AS.icon(ccw ? 'ccw' : 'cw'); bd.title = `Motor quay ${ccw ? 'ngược' : 'thuận'} chiều kim đồng hồ. Bấm để đổi.`; bd.setAttribute('aria-label', bd.title);
    if (document.activeElement !== $('projName')) $('projName').value = st.m.name || '';
    $('bUndo').disabled = st.hi <= 0; $('bRedo').disabled = st.hi >= st.hist.length - 1;
    const A = st.A, nw = (A ? A.warn.length : 0) + (st.artWarn ? st.artWarn.length : 0), el = $('status'), n = $('nWarn');
    el.className = s.static ? '' : nw || !s.full ? 'bad' : 'ok'; el.textContent = s.static ? 'Chưa có motor' : nw ? `${nw} cảnh báo` : s.full ? 'Quay hết vòng' : 'Chỉ lắc, chưa quay hết vòng';
    n.hidden = !nw || s.static; n.textContent = nw;
  }
  AS.syncPlaybar = syncPlaybar; AS.setPlay = setPlay;
  $('bPlay').onclick = () => setPlay(!st.playing);
  $('scrub').oninput = e => { setPlay(false); st.k = +e.target.value; st.kf = st.k; syncPlaybar(); st.dirty = true; };
  $('rpm').onchange = e => { st.m.settings.rpm = Math.max(0.1, +e.target.value || 6); AS.commit(); };
  $('bDir').onclick = () => { st.m.settings.dir *= -1; AS.commit(); };

  let last = performance.now(), lastK = null;
  function loop(now) {
    const dt = Math.min((now - last) / 1000, 0.1); last = now;
    const s = st.sim;
    if (st.playing && s && !s.static) {
      const steps = dt * st.m.settings.rpm * 6 * (+$('pbSpeed').value) / AS.stepDeg(s);
      if (s.full) { st.kf += steps * st.m.settings.dir; st.k = AS.mod(Math.round(st.kf), s.N); }
      else { st.kf += steps * st.oscDir; if (st.kf >= s.hi) { st.kf = s.hi; st.oscDir = -1; } if (st.kf <= s.lo) { st.kf = s.lo; st.oscDir = 1; } st.k = Math.round(st.kf); }
      if (st.k !== lastK) { st.dirty = true; $('scrub').value = st.k; $('thetaTxt').textContent = `${AS.fmt(AS.thetaAt(s, st.k), 0)}°`; }
      st.dirty = true;
    }
    if (st.dirty) { if (st.view3) AS.render3D(st); else AS.render(st); if (st.recCopy) st.recCopy(); AS.updateCtx(); if (AS.meas) AS.meas.draw(); if (st.k !== lastK || st.chartsDirty) AS.panels.drawCharts(); lastK = st.k; st.dirty = false; st.chartsDirty = false; }
    requestAnimationFrame(loop);
  }
  new ResizeObserver(() => { st.dirty = true; st.chartsDirty = true; }).observe($('stage'));

  // ---------- file ----------
  function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), 2600); }
  AS.toast = toast;
  AS.out = (n, d, t) => AS.live && AS.live.slug ? AS.live.putOut(n, d) : AS.download(n, d, t);      // nối máy chủ thì ghi thẳng vào thư mục dự án
  function saveFile() { AS.download(AS.safeName(st.m.name) + '.automata.json', AS.projectJSON(st.m), 'application/json'); toast('Đã lưu file dự án.'); }
  async function openFile(f) {
    try { const m = await AS.loadProject(await f.text()); AS.setModel(m); toast('Đã mở ' + f.name); }
    catch (e) { toast('Không mở được: ' + e.message); }
  }
  async function addImageFile(f, at) {
    let src;
    if (/svg/.test(f.type) || /\.svg$/i.test(f.name)) src = AS.svgToDataURL(await f.text());
    else src = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(f); });
    const id = AS.uid('img'); const im = await AS.loadImage(id, src);
    AS.ensureDesign();
    const m = st.m, body = st.sel && st.sel.type === 'link' ? st.sel.id : 'ground';
    const c = at || AS.toWorld(st.view, cv.clientWidth / 2, cv.clientHeight / 2);
    const w = im.isSvg ? im.w * 25.4 / 96 : 150;
    const a = { id: AS.uid('a'), name: f.name.replace(/\.\w+$/, ''), img: id, body, x: +c.x.toFixed(2), y: +c.y.toFixed(2), w: +w.toFixed(2), rot: 0, opacity: 0.85, layer: -1, flip: false, locked: false };
    m.arts.push(a); AS.commit(); AS.select({ type: 'art', id: a.id });
    toast(`Đã thêm ảnh, gắn vào ${body === 'ground' ? 'khung (đất)' : AS.L(m, body).name}.`);
  }
  AS.replaceImage = async (art, f) => {
    let src = /svg/.test(f.type) || /\.svg$/i.test(f.name) ? AS.svgToDataURL(await f.text()) : await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(f); });
    const id = AS.uid('img'); await AS.loadImage(id, src); art.img = id; AS.commit();
  };
  $('bOpen').onclick = () => $('fOpen').click();
  $('fOpen').onchange = e => { if (e.target.files[0]) openFile(e.target.files[0]); e.target.value = ''; };
  $('bSave').onclick = saveFile;
  $('bImg').onclick = () => $('fImg').click();
  $('fImg').onchange = e => { if (e.target.files[0]) addImageFile(e.target.files[0]); e.target.value = ''; };
  $('bImportMG').onclick = () => $('fMG').click();
  $('fMG').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    const k = parseFloat(prompt('1 đơn vị trong file MotionGen = bao nhiêu mm?\n(MotionGen xuất px 96 dpi → 0.2646. Nếu biết một độ dài thật, chia mm thật cho số trong file.)', '0.2646'));
    if (!k) return;
    const { m, count } = AS.importMotionGen(await f.text(), k);
    if (!m.links.length) { toast('Không tìm thấy miếng nào có lỗ khớp trong file.'); return; }
    AS.setModel(m); toast(`Đã nhập ${m.links.length} miếng (${count} path). Kéo khớp thả lên khớp khác để nối, rồi bấm vào khớp để đặt Đất và Motor.`);
  };
  $('bUndo').onclick = AS.undo; $('bRedo').onclick = AS.redo;
  $('bFit').onclick = AS.fitView;
  document.querySelectorAll('#tools [data-tool]').forEach(b => b.onclick = () => AS.setTool(b.dataset.tool));
  AS.loadTemplate = k => { const t = AS.TEMPLATES[k]; const lv = AS.live && AS.live.on; if (lv) AS.live.fresh(); AS.setModel(t.make(), false, !lv); AS.setView(t.view || '2d'); if (t.view === '3d') setPlay(true); else AS.fitView(); if (lv) toast('Đã mở mẫu. Sửa gì đó là app tạo dự án mới.'); else if (st.hi > 0) toast('Đã mở mẫu. Bấm Hoàn tác để về dự án trước.'); };
  $('bTpl').onclick = AS.openTemplates;
  $('bSettings').onclick = () => { AS.panels.settings(); AS.openDlg('dlgSet'); };
  $('bCSV').onclick = () => { if (st.sim.static || st.m.rig) { toast('Chưa có motor nên chưa có số liệu.'); return; } AS.download(AS.safeName(st.m.name) + '.csv', '\ufeff' + AS.exportCSV(st.m, st.sim, st.A), 'text/csv'); };
  $('status').onclick = () => { document.body.classList.remove('noside'); AS.panels.showTab('anal'); };
  $('bSide').onclick = () => { const h = document.body.classList.toggle('noside'); try { localStorage.setItem('automata-studio-noside', h ? 1 : ''); } catch (e) { /* bỏ qua */ } st.dirty = true; };
  try { if (localStorage.getItem('automata-studio-noside')) document.body.classList.add('noside'); } catch (e) { /* bỏ qua */ }
  $('projName').onchange = e => { st.m.name = e.target.value.trim() || 'Cơ cấu mới'; AS.commit({ noSim: true }); syncPlaybar(); };
  $('bSTL').onclick = () => { const L = AS.exportSTL(st); if (!L.length) { toast('Chưa có chi tiết in 3D. Thêm bộ phận như Gá motor hoặc Trục lục giác.'); return; } L.forEach((o, i) => setTimeout(() => AS.out(o.name, o.data, 'model/stl'), AS.live && AS.live.slug ? 0 : i * 250)); toast(`Đã xuất ${L.length} file STL.`); };
  $('bBOM').onclick = () => { AS.out('vat_tu.md', AS.exportBOM(st), 'text/markdown'); toast('Đã xuất bảng vật tư.'); };
  $('bCoupon').onclick = () => { AS.out(AS.safeName(st.m.name) + '_cat_thu.svg', AS.exportCoupon(st.m), 'image/svg+xml'); toast('Đã xuất tấm cắt thử độ hở lỗ.'); };
  $('bVideo').onclick = recordVideo;
  $('bHelp').onclick = () => AS.openDlg('help');

  function recordVideo() {
    const s = st.sim; if (s.static) { toast('Chưa có motor để quay video.'); return; }
    if (!window.MediaRecorder) { toast('Trình duyệt không hỗ trợ quay video.'); return; }
    if (st.recCopy) { toast('Đang quay rồi, chờ một chút.'); return; }
    // chép mỗi khung hình sang một canvas 2D vừa phải: quay thẳng từ WebGL khổ lớn thì bộ mã hoá không kịp, ra file rỗng
    const src = st.view3 ? $('cv3') : cv, z = Math.min(1, 1280 / Math.max(src.width, src.height)), rc = document.createElement('canvas'); rc.width = Math.round(src.width * z / 2) * 2; rc.height = Math.round(src.height * z / 2) * 2;
    const rg = rc.getContext('2d'); st.recCopy = () => { rg.fillStyle = '#fff'; rg.fillRect(0, 0, rc.width, rc.height); rg.drawImage(st.view3 ? $('cv3') : cv, 0, 0, rc.width, rc.height); };
    const stream = rc.captureStream(30), mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp8') ? 'video/webm;codecs=vp8' : 'video/webm';
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6e6 }), chunks = [];
    rec.ondataavailable = e => chunks.push(e.data);
    rec.onstop = () => { st.recCopy = null; setPlay(false); AS.download(AS.safeName(st.m.name) + '.webm', new Blob(chunks, { type: 'video/webm' })); toast('Đã xuất video.'); };
    const secs = (s.full ? 60 * (s.turns || 1) / st.m.settings.rpm : 2 * (s.hi - s.lo) * AS.stepDeg(s) / (st.m.settings.rpm * 6)) / (+$('pbSpeed').value);
    rec.onstart = () => { st.k = s.full ? 0 : s.lo; st.kf = st.k; st.oscDir = 1; setPlay(true); setTimeout(() => rec.stop(), Math.min(secs, 120) * 1000 + 100); };
    st.recCopy(); rec.start();
    toast(`Đang quay ${AS.fmt(secs, 1)} s…`);
  }

  // ---------- khởi động ----------
  AS.panels.init();
  AS.setTool('select');
  (async () => {
    let m = null;
    try { const t = localStorage.getItem('automata-studio-autosave'); if (t) m = await AS.loadProject(t); } catch (e) { m = null; }
    AS.setModel(m || AS.TEMPLATES.crankRocker.make()); AS.setView(st.m.rig ? '3d' : '2d');
    if (AS.live) await AS.live.start();
    requestAnimationFrame(loop);
  })();
})();
