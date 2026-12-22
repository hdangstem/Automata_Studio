'use strict';
// Bảng bên phải: Thiết kế (giá trị của vật đang chọn, hoặc dãy lát 3D) và Kiểm tra; hộp Cài đặt.
(function () {
  const AS = window.AS, $ = id => document.getElementById(id);
  const st = () => AS.st;
  let tab = 'props';

  // ---------- trợ giúp dựng DOM ----------
  function h(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k.startsWith('on')) e[k] = v; else if (k === 'class') e.className = v; else if (k === 'style') e.style.cssText = v;
      else if (v === true) e.setAttribute(k, ''); else if (v !== false && v != null) e.setAttribute(k, v);
    }
    kids.flat().forEach(c => { if (c == null || c === false) return; e.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(c) : c); });
    return e;
  }
  const row = (label, ...kids) => h('div', { class: 'row' }, h('label', {}, label), ...kids);
  const edit = fn => () => { AS.ensureDesign(); fn(); AS.commit(); };
  function num(label, val, set, o = {}) {
    const i = h('input', { type: 'number', step: o.step || 'any', value: val == null ? '' : +(+val).toFixed(o.dec == null ? 3 : o.dec) });
    if (o.min != null) i.min = o.min;
    i.onchange = () => { const v = parseFloat(i.value); if (!isFinite(v) && !o.allowEmpty) return; (o.raw ? (() => { set(isFinite(v) ? v : null); AS.commit(); }) : edit(() => set(isFinite(v) ? v : null)))(); };
    return row(label, i, o.unit ? h('span', { class: 'muted' }, o.unit) : null);
  }
  function text(label, val, set) { const i = h('input', { type: 'text', value: val || '' }); i.onchange = () => { set(i.value); AS.commit(); }; return row(label, i); }
  function check(label, val, set, o = {}) { const i = h('input', { type: 'checkbox' }); i.checked = !!val; i.onchange = () => (o.raw ? (() => { set(i.checked); AS.commit(); }) : edit(() => set(i.checked)))(); return row(label, i, o.note ? h('span', { class: 'muted small' }, o.note) : null); }
  function sel(label, val, opts, set, o = {}) {
    const s = h('select', {}); opts.forEach(([v, t]) => { const op = h('option', { value: v }, t); if (String(v) === String(val)) op.selected = true; s.appendChild(op); });
    s.onchange = () => (o.raw ? (() => { set(s.value); AS.commit(); }) : edit(() => set(s.value)))(); return row(label, s);
  }
  const btn = (t, fn, cls) => h('button', { class: cls || '', onclick: fn }, t);

  // phần nâng cao: gập lại, nhớ trạng thái mở
  let openAdv = {}; try { openAdv = JSON.parse(localStorage.getItem('automata-studio-adv') || '{}'); } catch (e) { /* bỏ qua */ }
  function adv(key, title, ...kids) {
    const d = h('details', { class: 'adv' }, h('summary', {}, title), h('div', {}, ...kids)); d.open = !!openAdv[key];
    d.ontoggle = () => { openAdv[key] = d.open; try { localStorage.setItem('automata-studio-adv', JSON.stringify(openAdv)); } catch (e) { /* bỏ qua */ } if (d.open) { st().chartsDirty = true; st().dirty = true; } };
    return d;
  }

  // ---------- Thiết kế ----------
  function props() {
    const p = $('pane-props'); p.innerHTML = '';
    const S = st(), m = S.m, s = S.sel;
    if (S.view3) return arrayProps(p);
    if (s && s.type === 'joint' && AS.J(m, s.id)) return jointProps(p, AS.J(m, s.id));
    if (s && s.type === 'link' && AS.L(m, s.id)) return linkProps(p, AS.L(m, s.id));
    if (s && s.type === 'art' && m.arts.find(a => a.id === s.id)) return artProps(p, m.arts.find(a => a.id === s.id));
    overview(p);
  }
  // bước tiếp theo nên làm, tuỳ tình trạng dự án
  function nextStep(m, S) {
    const b = (t, d, ...bs) => h('div', { class: 'next' }, h('b', {}, t), d, h('div', { class: 'btns' }, ...bs));
    if (!m.links.length) return b('Bắt đầu', 'Vẽ khâu đầu tiên, hoặc sửa từ một mẫu có sẵn.', btn('Vẽ khâu', () => AS.setTool('link'), 'primary'), btn('Chọn mẫu', AS.openTemplates));
    if (!m.joints.some(j => j.ground)) return b('Tiếp theo: gắn vào khung', 'Bấm vào khớp đứng yên rồi chọn Đất. Khớp gắn motor thì chọn thẳng Motor.');
    if (!m.driver) return b('Tiếp theo: gắn motor', 'Bấm vào khớp mà motor sẽ quay, rồi chọn Motor.');
    const C = S.sim.C, dof = C.nVar - C.nEq + 1;
    if (C.nVar && dof > 1) return b(`Còn ${dof - 1} chuyển động lỏng`, 'Một motor chưa điều khiển hết. Thêm khâu nối, hoặc đặt thêm khớp đất.');
    if (C.nVar && dof < 1) return b('Cơ cấu bị khoá cứng', 'Bỏ bớt một khớp đất hoặc một khâu để nó chuyển động được.');
    const nw = S.A.warn.length + (S.artWarn || []).length;
    if (nw) return b(`Có ${nw} cảnh báo`, 'Xem lại trước khi cắt.', btn('Xem', () => AS.panels.showTab('anal'), 'primary'));
    return null;
  }
  function overview(p) {
    const S = st(), m = S.m, nx = nextStep(m, S); if (nx) p.append(nx);
    if (!m.links.length) return; if (m.driver) partsSection(p);
    p.append(h('h3', {}, `Khâu (${m.links.length})`));
    const ll = h('div', { class: 'list' });
    m.links.forEach(l => ll.append(h('div', { onclick: () => AS.select({ type: 'link', id: l.id }) }, h('span', { class: 'swatch', style: 'background:' + AS.linkColor(m, l) }), l.name,
      h('span', { class: 'muted small' }, l.gear ? `${l.gear.z} răng` : l.cam ? 'cam' : '', AS.isCrank(m, l) ? ' motor' : ''))));
    p.append(ll, h('h3', {}, `Khớp (${m.joints.length})`));
    const T = { ground: 'đất', motor: 'motor', slide: 'trượt', free: '' }, jl = h('div', { class: 'list' });
    m.joints.forEach(j => jl.append(h('div', { onclick: () => AS.select({ type: 'joint', id: j.id }) }, h('b', {}, j.name || '?'),
      h('span', { class: 'muted small' }, j.hw === 'none' ? 'điểm theo dõi' : T[AS.jointType(m, j)]))));
    p.append(jl);
    if (m.arts.length) {
      const al = h('div', { class: 'list' });
      m.arts.forEach(a => al.append(h('div', { onclick: () => AS.select({ type: 'art', id: a.id }) }, a.name, h('span', { class: 'muted small' }, 'gắn vào ' + (a.body === 'ground' ? 'khung' : (AS.L(m, a.body) || {}).name)))));
      p.append(h('h3', {}, `Ảnh (${m.arts.length})`), al);
    }
  }

  // ---------- Bộ phận: một danh sách dùng chung cho 2D, 3D và cơ cấu không gian ----------
  function sliceProps(p) {
    const S = st(), m = S.m, a = m.array || AS.newArray(), L = AS.layers(S), ed = (k, f) => v => { m.array = Object.assign(AS.newArray(), m.array); m.array[k] = f ? f(v) : v; };
    const refit = i => { const o = i.querySelector('input,select'), fn = o.onchange; o.onchange = e => { fn(e); AS.fit3D(); }; return i; };
    p.append(refit(num('Số lát', a.n, ed('n', v => Math.max(1, Math.min(40, Math.round(v || 1)))), { raw: true, dec: 0, step: 1, min: 1 })));
    if (a.n > 1) {
      const wave = (a.n - 1) * (a.phase || 0) / 360;
      p.append(num('Lệch pha mỗi lát', a.phase, ed('phase', v => v || 0), { raw: true, unit: '°', dec: 1 }),
        h('div', { class: 'small muted' }, S.sim.full ? `Dọc trục có ${AS.fmt(wave, 2)} bước sóng. Mềm nhất khi khoảng 0,3–0,6.` : 'Chỉ lệch pha được khi motor quay hết vòng.'));
      const ids = a.skin || [], auto = () => { const l = AS.L(m, m.settings.outLink) || m.links[m.links.length - 1]; return l.joints.map(id => AS.J(m, id)).sort((x, y) => x.x - y.x).map(j => j.id); };
      p.append(sel('Da phủ ngoài', a.skin && a.skin.length ? a.skinMode : 'off', [['off', 'Không, xem khung xương'], ['glass', 'Trong suốt'], ['solid', 'Kín']], v => { ed('skinMode')(v); if (v !== 'off' && !(m.array.skin || []).length) m.array.skin = auto(); }, { raw: true }));
      const tips = m.joints.some(AS.isTip);
      p.append(adv('arr', 'Nâng cao',
        refit(num('Khoảng cách lát', AS.arrPitch(S), ed('dz', v => v || 0), { raw: true, unit: 'mm', dec: 1, allowEmpty: true })),
        h('div', { class: 'small muted' }, `Tối thiểu ${AS.fmt(L.thick + 1)} mm. Xoá ô để dùng mức tối thiểu.`),
        tips ? sel('Dáng đầu mút', a.profile, Object.entries(AS.PROFILES), ed('profile'), { raw: true }) : h('div', { class: 'small muted' }, 'Muốn đầu mút dài ngắn khác nhau theo lát: ở 2D, thêm điểm lên khâu rồi bật "Thuộc thân khâu".'),
        text('Da đi qua khớp', ids.map(id => (AS.J(m, id) || {}).name).join(', '), v => { const q = v.split(',').map(t => m.joints.find(j => j.name === t.trim())); if (q.some(j => !j)) { AS.toast('Có tên khớp không tồn tại.'); return; } ed('skin')(q.map(j => j.id)); })));
    }
  }
  function partsSection(p) {
    const S = st(), m = S.m, kind = AS.partKind(m), go = () => { if (!S.view3) AS.setView('3d'); AS.fit3D(); }, card = (key, title, desc, fill, del) => {
      const box = h('div', {}, desc ? h('div', { class: 'small muted' }, desc) : null), d = h('details', { class: 'part' }, h('summary', {}, title), box); fill(box); if (del) box.append(h('div', { class: 'btns' }, btn('Bỏ bộ phận này', () => { del(); AS.commit(); }, 'danger'))); d.open = !!openAdv['p_' + key]; d.ontoggle = () => { openAdv['p_' + key] = d.open; }; return d; };
    p.append(h('h3', {}, 'Bộ phận'));
    if (kind === 'phang' && m.array && m.array.n > 1) p.append(card('lat', `Nhân ${m.array.n} lát`, '', sliceProps, () => m.array = null));
    m.parts.forEach(q => { const T = AS.PARTS[q.type]; if (!T) return; const v = AS.partP(q); q.p = q.p || {};
      p.append(card(q.type, T.label, T.desc, b => Object.entries(T.params).forEach(([k, [lb, df, u]]) => b.append(typeof u === 'object' ? sel(lb, v[k], Object.entries(u), x => q.p[k] = x, { raw: true }) : u === 'chu' ? text(lb, v[k], x => q.p[k] = x) : num(lb, v[k], x => q.p[k] = x == null ? df : x, { raw: true, allowEmpty: true, unit: u, dec: 2 }))), () => m.parts = m.parts.filter(x => x !== q))); });
    const add = h('div', { class: 'addpart' }), b = (t, d, f) => { const e = h('button', { onclick: f }, h('span', {}, '+ ' + t), h('small', {}, d)); add.append(e); };
    if (kind === 'phang' && !(m.array && m.array.n > 1)) b('Nhân nhiều lát', 'Lặp cơ cấu dọc trục, mỗi lát lệch pha để tạo sóng. Có thể phủ da.', () => { m.array = Object.assign(AS.newArray(), { n: 7 }); openAdv.p_lat = true; AS.commit(); go(); });
    Object.entries(AS.PARTS).filter(([k, T]) => T.for.includes(kind) && !m.parts.some(q => q.type === k)).forEach(([k, T]) => b(T.label, T.desc, () => { AS.addPart(m, k); openAdv['p_' + k] = true; AS.commit(); go(); }));
    if (add.children.length) p.append(m.parts.length || (m.array && m.array.n > 1) ? adv('addpart', 'Thêm bộ phận', add) : add);
  }
  function arrayProps(p) { if (st().m.rig) return rigProps(p); partsSection(p); const S = st(), m = S.m, a = m.array || AS.newArray(), L = AS.layers(S);
    p.append(h('h3', {}, 'Xếp lớp ván'), h('div', { class: 'small muted' }, 'App tự xếp để các khâu không đè lên nhau khi quay.'));
    const by = {}; L.items.forEach(it => { (by[it.slot] = by[it.slot] || []).push(it.disc ? 'đĩa ' + AS.J(m, it.disc).name : it.link.name); }); if (L.guide >= 0) by[L.guide] = ['tấm dẫn trượt'];
    const mt = h('div', { class: 'metrics' }); mt.append(h('div', {}, 'Bề dày mỗi lát'), h('div', {}, AS.fmt(L.thick) + ' mm')); if (a.n > 1) mt.append(h('div', {}, 'Dài toàn bộ'), h('div', {}, AS.fmt((a.n - 1) * AS.arrPitch(S) + L.thick, 0) + ' mm'));
    p.append(mt, adv('lay', `${L.slots + (L.guide >= 0 ? 1 : 0)} lớp`, ...Object.keys(by).map(k => h('div', { class: 'small', style: 'margin:5px 0' }, h('b', {}, 'Lớp ' + (+k + 1) + ': '), by[k].join(', ')))));
  }

  // cơ cấu không gian trục khuỷu
  function camProps(p) {
    const m = st().m, R = m.rig, n = (l, o, k, u) => num(l, o[k], v => o[k] = v || 0, { raw: true, unit: u, dec: 1 });
    p.append(sel('Quay bằng', R.drive, [['tay', 'Tay quay'], ...Object.entries(AS.MOTORS).map(([k, v]) => [k, v.label])], v => R.drive = v, { raw: true }),
      sel('Trục', R.shaft === 'nan' ? (R.hold === 'oring' ? 'oring' : 'nan') : 'day', [['day', 'Vuông 6 × 6, dán đôi'], ['nan', 'Nan 3,7 mm, dán keo'], ['oring', 'Nan 3,7 mm + O-ring, tháo được']], v => { R.shaft = v === 'day' ? 'day' : 'nan'; R.hold = v === 'oring' ? 'oring' : 'keo'; }, { raw: true }));
    R.items.forEach((it, i) => {
      const f = h('input', { type: 'file', accept: '.svg,image/svg+xml', hidden: true }); f.onchange = async () => { try { const F = AS.svgFigure(await f.files[0].text()); it.svg = F; it.fig = 'svg'; AS.commit(); AS.fit3D(); } catch (e) { AS.toast('Không đọc được SVG: ' + e.message); } };
      p.append(h('h3', {}, `Cam ${i + 1}`), h('div', { class: 'xy' }, n('Vị trí', it, 'x', 'mm'), n('Nâng', it, 'h', 'mm')), h('div', { class: 'xy' }, n('Lệch pha', it, 'phase', '°'), n('Hình cao', it, 'size', 'mm')),
        sel('Kiểu nhịp', it.preset, Object.entries(AS.CAM_PRESETS).map(([k, v]) => [k, v.label]), v => it.preset = v, { raw: true }),
        sel('Hình', it.fig, Object.entries(AS.FIGS).filter(([k]) => k !== 'svg' || it.svg).map(([k, v]) => [k, v.label]), v => it.fig = v, { raw: true }), h('div', { class: 'btns' }, btn('Dùng SVG của tôi…', () => f.click()), f, R.items.length > 1 ? btn('Xoá cam này', () => { R.items.splice(i, 1); AS.commit(); AS.fit3D(); }) : null),
        adv('cam' + i, 'Nâng cao', n('Bán kính gốc cam', it, 'rb', 'mm'), n('Cao trên nắp', it, 'post', 'mm')));
    });
    p.append(h('div', { class: 'btns' }, btn('Thêm cam', () => { const L = R.items.map(q => q.x), last = R.items[R.items.length - 1], x = Math.max(...L) + 45; R.items.push(AS.newCamItem({ x, phase: AS.mod((last.phase || 0) + 90, 360), rb: last.rb, h: last.h, post: last.post })); const c = (Math.min(...L) + x) / 2; R.items.forEach(q => q.x = +(q.x - c).toFixed(1)); if (R.box.w) R.box.w = Math.max(R.box.w, Math.ceil(x - Math.min(...L) + 86)); AS.commit(); AS.fit3D(); })),
      adv('cambox', 'Hộp', n('Rộng', R.box, 'w', 'mm (0 = tự tính)'), n('Sâu', R.box, 'd', 'mm (0 = tự tính)'), n('Cao', R.box, 'h', 'mm (0 = tự tính)')));
    partsSection(p);
  }
  function rigProps(p) {
    if (st().m.rig.kind === 'cam') return camProps(p);
    const S = st(), m = S.m, R = m.rig, B = R.body, n = (l, o, k, u) => num(l, o[k], v => o[k] = v || 0, { raw: true, unit: u, dec: 2 });
    p.append(h('h3', {}, 'Cánh, từ thân ra mút')); const t = h('table', { class: 'rig' }, h('tr', {}, ...['Đoạn', 'Dài', 'Khuỷu r', 'Pha °', 'Góc nghỉ °'].map(x => h('th', {}, x))));
    R.chain.forEach((c, i) => t.append(h('tr', {}, h('td', {}, String(i + 1)), ...['len', 'r', 'ph', 'rest'].map(k => { const e = h('input', { type: 'number', step: 'any', value: c[k], 'aria-label': k + ' đoạn ' + (i + 1) }); e.onchange = () => { c[k] = +e.value || 0; AS.commit(); }; return h('td', {}, e); }))));
    p.append(t, h('div', { class: 'btns' }, btn('Thêm đoạn', () => { const c = R.chain[R.chain.length - 1]; R.chain.push(Object.assign({}, c, { x: c.x + 22, ph: AS.mod(c.ph - 33, 360) })); AS.commit(); AS.fit3D(); }), R.chain.length > 1 ? btn('Bớt đoạn', () => { R.chain.pop(); AS.commit(); AS.fit3D(); }) : null),
      h('h3', {}, 'Thân'), n('Khuỷu giữa r', B, 'r', 'mm'), n('Pha', B, 'ph', '°'), n('Dài ty thân', B, 'L', 'mm'), n('Cao lỗ dẫn', B, 'gy', 'mm'), h('div', { class: 'small muted' }, 'Lỗ dẫn càng thấp, thân chúc ngửa càng nhiều.'),
      sel('Vỏ', R.shape, Object.entries(AS.RIG_SHAPES).map(([k, v]) => [k, v.label]), v => R.shape = v, { raw: true }),
      adv('rig', 'Nâng cao', ...R.chain.map((c, i) => h('div', { class: 'xy' }, n(`Móc ${i + 1}`, c, 'hook', ''), n('Vị trí khuỷu', c, 'x', 'mm'))), n('Nửa rộng thân', B, 'w', 'mm'), n('Cao trục khuỷu', R, 'hs', 'mm'), n('Ø trục khuỷu', R, 'd', 'mm'), m.settings.make === 'in3d' ? n('Ø thanh kéo', R, 'wire', 'mm') : n('Ø chốt móc cánh', R, 'pin', 'mm'), m.settings.make === 'in3d' ? null : check('Trục khuỷu toàn gỗ (chốt là nan ván)', !!R.wood, v => { R.wood = v; R.d = v ? 6.7 : 5; }, { raw: true }), m.settings.make === 'in3d' ? null : check('Lưng nổi khối (chồng thêm lớp ván)', !!R.relief, v => R.relief = v, { raw: true }), n('Hộp rộng', R.box, 'w', 'mm'), n('Hộp sâu', R.box, 'd', 'mm'), n('Hộp cao', R.box, 'h', 'mm'), n('Răng bánh lớn', R.gear, 'z2', ''), n('Răng bánh motor', R.gear, 'z1', ''), sel('Motor', R.motor, Object.entries(AS.MOTORS).map(([k, v]) => [k, v.label]), v => R.motor = v, { raw: true })));
    partsSection(p);
  }
  function rigAnal(p) {
    if (st().A.cam) { const A = st().A, mt = h('div', { class: 'metrics' }), add = (k, v) => mt.append(h('div', {}, k), h('div', {}, v)); add('Hộp', A.cam.box.join(' × ') + ' mm'); A.cam.forEach((c, i) => { add(`Cam ${i + 1} nâng`, AS.fmt(c.h) + ' mm'); add(`Cam ${i + 1} dốc nhất`, AS.fmt(c.p, 0) + '° (nên ≤ 35°)'); });
      p.append(mt); A.warn.forEach(w => p.append(h('div', { class: 'warn' }, w))); if (!A.warn.length) p.append(h('div', { class: 'ok' }, 'Không có cảnh báo.')); return; }
    const S = st(), A = S.A, G = A.rig, r = (a, u) => `${AS.fmt(a[0])} → ${AS.fmt(a[1])} ${u}`, mt = h('div', { class: 'metrics' }), add = (k, v) => mt.append(h('div', {}, k), h('div', {}, v));
    add('Thân lên xuống', AS.fmt(G.body[1] - G.body[0]) + ' mm'); add('Thân chúc ngửa', r(G.pitch, '°')); G.segs.forEach((q, i) => add(`Bản lề ${i + 1} gập`, r(q, '°'))); add('Mút cánh vỗ', AS.fmt(G.tip[1] - G.tip[0], 0) + ' mm'); if (G.near) add('Khe hở nhỏ nhất', `${AS.fmt(G.near[1])} mm (${G.near[0]})`); add('Motor quay', AS.fmt(S.m.settings.rpm * S.m.rig.gear.z2 / S.m.rig.gear.z1, 0) + ' vòng/phút'); p.append(mt);
    if (A.warn.length) A.warn.forEach(w => p.append(h('div', { class: 'warn' }, w))); else p.append(h('div', { class: 'ok' }, 'Không có cảnh báo.'));
  }

  function jointProps(p, j) {
    const S = st(), m = S.m, links = AS.linksOf(m, j.id), A = S.A, type = AS.jointType(m, j);
    p.append(text('Tên khớp', j.name, v => j.name = v), h('div', { class: 'xy' }, num('X', j.x, v => j.x = v), num('Y', j.y, v => j.y = v, { unit: 'mm' })));
    if (j.slider) p.append(num('Góc ray', j.slider.angle, v => j.slider.angle = v || 0, { unit: '°' }));
    if (type === 'motor' && links.length > 1) p.append(sel('Motor quay khâu', m.driver.link, links.map(l => [l.id, l.name]), v => m.driver = { link: v, pivot: j.id }));
    const cams = m.links.filter(l => l.cam && !l.joints.includes(j.id));
    if (!j.ground && (cams.length || j.cam)) p.append(sel('Chạy theo cam', j.cam || '', [['', 'Không'], ...cams.map(l => [l.id, l.name])], v => { j.cam = v || null; if (j.cam) AS.snapToCam(m, j); }),
      j.cam ? h('div', { class: 'small muted' }, 'Khớp này là tâm con lăn. Ngoài đời cần lò xo hoặc trọng lực giữ nó tì vào cam.') : null);
    if (j.hw !== 'none') p.append(sel('Phần cứng', j.hw, Object.entries(AS.HW).filter(([k]) => k !== 'none').map(([k, v]) => [k, v.label]), v => { j.hw = v; j.hole = null; j.env = null; }, { raw: true }));
    if (A && A.clear) { const c = A.clear.find(c => c.a === j.id || c.b === j.id); if (c) p.append(h('div', { class: 'small muted' }, `Khe hở nhỏ nhất ${AS.fmt(c.gap)} mm, tới ${AS.J(m, c.a === j.id ? c.b : c.a).name}`)); }
    p.append(j.hw === 'none' ? adv('joint', 'Nâng cao', check('Thuộc thân khâu', j.body, v => j.body = v, { raw: true, note: 'khâu kéo dài tới điểm này' })) : adv('joint', 'Nâng cao',
      num('Ø lỗ cắt', AS.holeD(m, j), v => j.hole = v, { unit: 'mm', raw: true, allowEmpty: true, dec: 2 }),
      num('Ø chiếm chỗ', AS.envD(m, j), v => j.env = v, { unit: 'mm', raw: true, allowEmpty: true, dec: 1 }),
      h('div', { class: 'small muted' }, 'Chiếm chỗ gồm cả đai ốc hoặc vòng bi, dùng để kiểm tra va chạm. Xoá ô để về mặc định.')));
  }

  function linkProps(p, l) {
    const S = st(), m = S.m;
    p.append(text('Tên khâu', l.name, v => l.name = v));
    if (l.gear || l.cam) wheelProps(p, l);
    if (l.joints.length > 1) p.append(h('h3', {}, 'Độ dài'));
    const t = h('table', { class: 'seg2' });
    for (let i = 0; i + 1 < l.joints.length; i++) for (let k = i + 1; k < l.joints.length; k++) {
      const a = AS.J(m, l.joints[i]), b = AS.J(m, l.joints[k]); if (!a || !b) continue;
      const inp = h('input', { type: 'number', step: 'any', value: +AS.dist(a, b).toFixed(3) });
      inp.onchange = edit(() => {
        const L = parseFloat(inp.value); if (!(L > 0)) return;
        let fix = a, mov = b; if (b.ground || (m.driver && m.driver.pivot === b.id)) { fix = b; mov = a; }
        const d = AS.dist(fix, mov) || 1; mov.x = +(fix.x + (mov.x - fix.x) * L / d).toFixed(4); mov.y = +(fix.y + (mov.y - fix.y) * L / d).toFixed(4);
      });
      t.append(h('tr', {}, h('td', {}, `${a.name} – ${b.name}`), h('td', {}, inp), h('td', { class: 'muted' }, 'mm')));
    }
    p.append(t);
    const pr = st().A && (st().A.pivots || []).find(q => q.link === l.id), wi = AS.whatIf();
    if (pr || wi) {
      p.append(h('h3', {}, 'Tầm quay'));
      if (pr) p.append(h('div', {}, pr.full ? 'Quay hết vòng quanh ' + AS.J(m, pr.joint).name : `${pr.driver ? 'Chỉ quay được' : 'Lắc'} ${AS.fmt(AS.deg(pr.max - pr.min), 1)}° quanh ${AS.J(m, pr.joint).name}` + (pr.driver ? ', kẹt ở điểm chết' : '')));
      if (wi) p.append(h('div', { class: 'small muted' }, `Nếu gắn motor vào đây: ${wi.full ? 'quay hết vòng' : 'chỉ lắc tối đa ' + AS.fmt(AS.deg(wi.max - wi.min), 1) + '°'}.`));
    }
    const c = h('input', { type: 'color', value: AS.linkColor(m, l) }); c.onchange = () => { l.color = c.value; AS.commit(); };
    p.append(adv('link', 'Nâng cao',
      l.gear || l.cam ? null : num('Bề rộng', l.width, v => l.width = Math.max(1, v || 10), { unit: 'mm', raw: true, dec: 2 }),
      row('Màu', c),
      num('Thứ tự lớp', l.layer || 0, v => l.layer = Math.round(v || 0), { raw: true, step: 1, dec: 0 }),
      check('Khoá độ dài', l.locked, v => l.locked = v, { raw: true, note: 'kéo khớp không đổi độ dài' }),
      l.gear || l.cam ? null : wheelType(l),
      l.shape ? btn('Bỏ hình MotionGen, dùng thanh bo tròn', edit(() => l.shape = null)) : null));
  }

  function wheelType(l) {
    const m = st().m, s = m.settings, piv = AS.pivotOf(m, l);
    if (!(piv && piv.ground) && !l.gear && !l.cam) return h('div', { class: 'small muted' }, 'Muốn thành bánh răng hoặc cam, khâu cần một khớp đất làm tâm.');
    return sel('Kiểu khâu', l.gear ? 'gear' : l.cam ? 'cam' : '', [['', 'Thanh'], ['gear', 'Bánh răng'], ['cam', 'Cam']], v => {
      l.gear = v === 'gear' ? { z: 24, module: s.module, phase: 0 } : null;
      l.cam = v === 'cam' ? { rb: 20, rr: 5, segs: AS.CAM_PRESETS.ecc.segs(10), preset: 'ecc', h: 10, phase: 0 } : null;
      if (v !== 'gear') m.gearPairs = m.gearPairs.filter(g => g.a !== l.id && g.b !== l.id);
      if (v !== 'cam') m.joints.forEach(j => { if (j.cam === l.id) j.cam = null; });
    });
  }

  function wheelProps(p, l) {
    const m = st().m, s = m.settings;
    p.append(wheelType(l));
    if (l.gear) {
      const G = AS.gearProfile(l.gear.z, l.gear.module, s.gearBL);
      p.append(num('Số răng', l.gear.z, v => l.gear.z = Math.max(6, Math.round(v || 24)), { dec: 0, step: 1 }),
        num('Mô-đun', l.gear.module, v => l.gear.module = Math.max(0.3, v || 2), { unit: 'mm', dec: 3 }),
        num('Pha răng', l.gear.phase || 0, v => l.gear.phase = v || 0, { unit: '°', dec: 2 }),
        h('div', { class: 'small muted' }, `Vòng chia Ø${AS.fmt(2 * G.rp, 2)} · đỉnh Ø${AS.fmt(2 * G.ra, 2)} · chân Ø${AS.fmt(2 * G.rf, 2)} mm. Răng thân khai 20°, độ rơ ${s.gearBL} mm (Cài đặt).`));
      const pairs = m.gearPairs.filter(g => g.a === l.id || g.b === l.id);
      pairs.forEach(gp => {
        const o = AS.L(m, gp.a === l.id ? gp.b : gp.a); if (!o) return;
        const ratio = gp.a === l.id ? o.gear.z / l.gear.z : l.gear.z / o.gear.z;
        const tsel = h('select', {}, h('option', { value: 'ext' }, 'ăn khớp'), h('option', { value: 'belt' }, 'dây đai / xích')); tsel.value = gp.type;
        tsel.onchange = edit(() => gp.type = tsel.value);
        p.append(h('div', { class: 'row' }, h('label', {}, '↔ ' + o.name), tsel,
          btn('Căn tâm', edit(() => {           // dời bánh không phải motor tới đúng khoảng cách tâm
            const mv = (m.driver && m.driver.link === l.id) ? o : l, fx = mv === l ? o : l, cf = AS.pivotOf(m, fx), cm = AS.pivotOf(m, mv);
            if (gp.type !== 'belt') { const d = (l.gear.z + o.gear.z) * l.gear.module / 2, a = Math.atan2(cm.y - cf.y, cm.x - cf.x); cm.x = +(cf.x + d * Math.cos(a)).toFixed(4); cm.y = +(cf.y + d * Math.sin(a)).toFixed(4); }
            AS.alignGear(m, fx, mv);
          })), btn('✕', edit(() => m.gearPairs = m.gearPairs.filter(g => g !== gp)))),
          h('div', { class: 'small muted' }, `tỉ số ${l.name} : ${o.name} = ${AS.fmt(l.gear.z / o.gear.z, 3)}`));
      });
      const others = m.links.filter(o => o.gear && o.id !== l.id && !pairs.some(g => g.a === o.id || g.b === o.id));
      if (others.length) p.append(sel('Ăn khớp với…', '', [['', '— chọn —'], ...others.map(o => [o.id, o.name])], v => { if (!v) return; m.gearPairs.push({ a: l.id, b: v, type: 'ext' }); AS.alignGear(m, l, AS.L(m, v)); }));
    }
    if (l.cam) {
      const c = l.cam, prof = AS.camProfile(c);
      p.append(sel('Kiểu cam', c.preset || 'custom', [...Object.entries(AS.CAM_PRESETS).map(([k, v]) => [k, v.label]), ['custom', 'Tự sửa bảng']], v => { c.preset = v; if (v !== 'custom') c.segs = AS.CAM_PRESETS[v].segs(c.h || 10); }),
        num('Độ nâng', c.h || 10, v => { c.h = Math.max(0, v || 0); if (c.preset && c.preset !== 'custom') c.segs = AS.CAM_PRESETS[c.preset].segs(c.h); }, { unit: 'mm' }),
        num('Bán kính cơ sở', c.rb, v => c.rb = Math.max(2, v || 20), { unit: 'mm' }),
        num('Con lăn (bán kính)', c.rr, v => c.rr = Math.max(0, v || 0), { unit: 'mm' }),
        num('Pha', c.phase || 0, v => c.phase = v || 0, { unit: '°', dec: 2 }),
        h('div', { class: 'small muted' }, `Cam lớn nhất Ø${AS.fmt(2 * (prof.rmax - c.rr))} mm · bán kính cong nhỏ nhất ${AS.fmt(prof.rhoMin)} mm` + (prof.rhoMin < c.rr ? ' — nhỏ hơn con lăn nên cam bị cắt lẹm' : '')));
      const t = h('table', { class: 'seg2' }, h('tr', {}, h('td', { class: 'muted small' }, 'tới góc °'), h('td', { class: 'muted small' }, 'độ nâng mm'), h('td', { class: 'muted small' }, 'đường cong'), h('td', {})));
      c.segs.forEach((sg, i) => {
        const a = h('input', { type: 'number', value: sg[0] }), lf = h('input', { type: 'number', value: sg[1], step: 'any' });
        const cv = h('select', {}, ...Object.entries(AS.CAM_CURVES).map(([k, v]) => h('option', { value: k }, v))); cv.value = sg[2];
        a.onchange = edit(() => { sg[0] = Math.max(0, Math.min(360, +a.value)); c.segs.sort((x, y) => x[0] - y[0]); c.preset = 'custom'; });
        lf.onchange = edit(() => { sg[1] = +lf.value || 0; c.preset = 'custom'; });
        cv.onchange = edit(() => { sg[2] = cv.value; c.preset = 'custom'; });
        t.append(h('tr', {}, h('td', {}, a), h('td', {}, lf), h('td', {}, cv), h('td', {}, c.segs.length > 1 ? btn('✕', edit(() => { c.segs.splice(i, 1); c.preset = 'custom'; })) : null)));
      });
      p.append(t, h('div', { class: 'btns' }, btn('+ thêm đoạn', edit(() => {
        const last = c.segs[c.segs.length - 1]; if (last[0] >= 360 && c.segs.length > 1) { const prev = c.segs[c.segs.length - 2][0]; c.segs.splice(c.segs.length - 1, 0, [Math.round((prev + 360) / 2), last[1], 'cyc']); }
        else c.segs.push([360, 0, 'cyc']); c.preset = 'custom';
      }))), h('div', { class: 'small muted' }, 'Mỗi dòng: từ góc dòng trên tới "tới góc", con lăn đi tới "độ nâng" (tính từ bán kính cơ sở). Đoạn cuối nên kết thúc ở 360°. Nghỉ = giữ nguyên độ nâng.'));
      const fol = m.joints.filter(j => j.cam === l.id);
      p.append(h('div', { class: 'small' }, fol.length ? 'Con lăn: ' + fol.map(j => j.name).join(', ') : 'Chưa có khớp nào chạy theo cam này.'));
    }
  }

  function artProps(p, a) {
    const S = st(), m = S.m, im = AS.images[a.img];
    p.append(text('Tên ảnh', a.name, v => a.name = v),
      sel('Gắn vào', a.body, [['ground', 'Khung (đất, đứng yên)'], ...m.links.map(l => [l.id, l.name])], v => a.body = v),
      num('Tâm X', a.x, v => a.x = v, { unit: 'mm', dec: 2 }), num('Tâm Y', a.y, v => a.y = v, { unit: 'mm', dec: 2 }),
      num('Chiều rộng', a.w, v => a.w = Math.max(1, v || 10), { unit: 'mm', dec: 2 }),
      h('div', { class: 'small muted' }, im ? `Cao ${AS.fmt(a.w * im.h / im.w)} mm · ảnh gốc ${im.w}×${im.h}${im.isSvg ? ' (SVG)' : ' px'}` : ''),
      num('Xoay', a.rot || 0, v => a.rot = v || 0, { unit: '°', dec: 2 }),
      num('Độ đục', a.opacity == null ? 1 : a.opacity, v => a.opacity = Math.max(0.05, Math.min(1, v)), { step: 0.05, raw: true, dec: 2 }),
      num('Lớp', a.layer || 0, v => a.layer = Math.round(v || 0), { raw: true, step: 1, dec: 0 }),
      check('Lật ngang', a.flip, v => a.flip = v),
      check('Khoá (không chọn được)', a.locked, v => a.locked = v, { raw: true }));
    if (im && im.isSvg) p.append(btn('Đặt chiều rộng theo mm của file SVG', edit(() => a.w = +(im.w * 25.4 / 96).toFixed(2))));
    const f = h('input', { type: 'file', accept: 'image/*,.svg', hidden: true }); f.onchange = () => f.files[0] && AS.replaceImage(a, f.files[0]);
    p.append(f, h('div', { class: 'btns' }, btn('Thay ảnh…', () => f.click())),
      h('div', { class: 'small muted' }, 'Art giữ nguyên như vẽ. App chỉ báo khi lỗ khớp nằm ngoài viền art hoặc sát mép (tab Kiểm tra). Ảnh gắn vào khâu sẽ chuyển động theo khâu.'));
  }

  // ---------- Phân tích ----------
  const charts = {};
  function anal() {
    const p = $('pane-anal'); p.innerHTML = '';
    const S = st(), m = S.m, sim = S.sim, A = S.A, s = m.settings; if (m.rig) { charts.out = null; return rigAnal(p); }
    const linkOpts = m.links.map(l => [l.id, l.name]), jOpts = m.joints.map(j => [j.id, j.name || '?']);
    const muOpts = m.joints.filter(j => AS.linksOf(m, j.id).length === 2 || (j.slider && AS.linksOf(m, j.id).length === 1)).map(j => [j.id, j.name]);
    const mt = h('div', { class: 'metrics' });
    const add = (k, v) => mt.append(h('div', {}, k), h('div', {}, v));
    if (sim.static) add('Chuyển động', 'chưa có motor');
    else {
      add('Tay quay', sim.full ? 'quay hết vòng ✓' : `chỉ lắc ${AS.fmt((sim.hi - sim.lo) * 360 / sim.N, 0)}°`);
      if (A.swing != null) add('Góc lắc khâu ra', `${AS.fmt(A.swing)}°  (${AS.fmt(A.outMin)}° → ${AS.fmt(A.outMax)}°)`);
      if (A.incFrac != null) add('Nhịp (thời gian)', `góc tăng ${AS.fmt(A.incFrac * 100, 0)}% · giảm ${AS.fmt(A.decFrac * 100, 0)}%`);
      if (A.muMin != null) add('Góc truyền nhỏ nhất', `${AS.fmt(A.muMin)}°`);
      if (A.speedMax != null) add('Vận tốc lớn nhất', `${AS.fmt(A.speedMax, 0)} mm/s @ ${s.rpm} rpm`);
      (A.cams || []).forEach(c => add('Góc áp lực cam', `${AS.fmt(c.pmax, 0)}° (${AS.J(m, c.j).name}, nên ≤ 30–35°)`));
      if (A.clearMin != null) { const c = A.clear[0]; add('Khe hở nhỏ nhất', `${AS.fmt(A.clearMin)} mm (${AS.J(m, c.a).name}–${AS.J(m, c.b).name})`); }
    }
    p.append(mt);
    const warns = (A ? A.warn : []).concat(S.artWarn || []);
    if (warns.length) warns.forEach(w => p.append(h('div', { class: 'warn' }, w)));
    if ((A.hits || []).length && m.driver && AS.L(m, m.driver.link).joints.some(id => { const j = AS.J(m, id); return !j.ground && j.hw !== 'none' && j.hw !== 'ecc'; })) p.append(h('div', { class: 'btns' }, btn('Dùng đĩa lệch tâm', () => { AS.useEcc(m); AS.commit(); AS.toast('Đã đổi chốt khuỷu sang đĩa lệch tâm: trục motor đi xuyên qua được.'); }, 'primary')));
    if (!warns.length && !sim.static) p.append(h('div', { class: 'ok' }, 'Không có cảnh báo.'));
    charts.out = h('canvas', { class: 'chart' }); charts.mu = h('canvas', { class: 'chart' }); charts.v = h('canvas', { class: 'chart' });
    p.append(adv('chart', 'Biểu đồ và điểm đo',
      sel('Góc của khâu', s.outLink, linkOpts, v => s.outLink = v, { raw: true }), charts.out,
      sel('Góc truyền tại', s.muJoint, muOpts.length ? muOpts : [['', '—']], v => s.muJoint = v, { raw: true }), charts.mu,
      sel('Vận tốc điểm', s.speedJoint, jOpts, v => s.speedJoint = v, { raw: true }), charts.v),
      adv('ref', 'So sánh với bản gốc',
        h('div', { class: 'small muted' }, m.ref ? `Bản gốc: lắc ${AS.fmt(m.ref.swing)}°, góc truyền nhỏ nhất ${AS.fmt(m.ref.muMin)}°. Quỹ đạo gốc vẽ nét đứt xám.` : 'Chụp thiết kế hiện tại, rồi sửa tiếp để thấy khác biệt.'),
        h('div', { class: 'btns' }, btn(m.ref ? 'Chụp lại' : 'Chụp làm bản gốc', () => { m.ref = AS.makeRef(m, sim, A); AS.commit(); AS.toast('Đã chụp bản gốc.'); }), m.ref ? btn('Xoá bản gốc', () => { m.ref = null; AS.commit(); }) : null)),
      adv('opt', 'Tự động tối ưu vị trí khớp', h('div', { id: 'optBox' })));
    opt();
    st().chartsDirty = true; st().dirty = true;
  }
  function drawCharts() {
    if (tab !== 'anal' || !charts.out) return;
    const S = st(), A = S.A, sim = S.sim, m = S.m;
    if (!A || !A.ks) { [charts.out, charts.mu, charts.v].forEach(c => AS.chart(c, { series: [], xmin: 0, xmax: 360 })); return; }
    const idx = A.ks.indexOf(S.k), mk = idx >= 0 ? A.x[idx] : null, xmax = sim.full ? 360 * (sim.turns || 1) : A.x[A.x.length - 1], xmin = sim.full ? 0 : A.x[0];
    const ser = [];
    if (m.ref && m.ref.outT && m.ref.outLink === m.settings.outLink && sim.full) {
      // vẽ bản gốc theo cùng trục thời gian: ghép theo chỉ số góc tuyệt đối
      const ratio = m.ref.N / sim.N, y = A.abs.map(a => { const r = a * ratio; return Number.isInteger(r) ? m.ref.out[r] : null; });
      ser.push({ x: A.x, y, color: '#9aa5b1', dash: [4, 3] });
    }
    if (A.out) ser.push({ x: A.x, y: A.out, color: '#1f6feb' });
    AS.chart(charts.out, { series: ser, xmin, xmax, marker: mk, title: 'Góc khâu ra (°)', legend: m.ref ? 'nét đứt = bản gốc' : '' });
    AS.chart(charts.mu, { series: A.mu ? [{ x: A.x, y: A.mu, color: '#12b76a' }] : [], xmin, xmax, marker: mk, title: 'Góc truyền μ (°)', hlines: [{ y: 30, color: '#f79009' }], ymin: 0 });
    AS.chart(charts.v, { series: A.speed ? [{ x: A.x, y: A.speed, color: '#d9534f' }] : [], xmin, xmax, marker: mk, title: 'Vận tốc điểm ' + ((AS.J(m, m.settings.speedJoint) || {}).name || '') + ' (mm/s)', ymin: 0 });
  }

  // ---------- Tối ưu ----------
  const O = { mode: 'ref', target: 'out', seg: 'all', muMin: 30, clearMin: 1, needFull: true, swing: 60, decFrac: null, maxIt: 200, N: 120 };
  let runner = null, backup = null;
  function opt() {
    const p = $('optBox'); if (!p) return; p.innerHTML = '';
    const S = st(), m = S.m;
    const free = m.joints.filter(j => j.opt);
    p.append(h('div', { class: 'small muted' }, 'Tự tìm vị trí khớp. Ví dụ dự án Elf: giữ gần như nguyên đoạn búa đập, nhưng dời chốt để đủ khe hở cho vòng bi.'));
    p.append(h('h3', {}, 'Mục tiêu'),
      sel('Kiểu', O.mode, [['ref', 'Bám bản gốc'], ['swing', 'Đạt góc lắc / nhịp mong muốn']], v => { O.mode = v; opt(); }, { raw: true }));
    if (O.mode === 'ref') {
      if (!m.ref) p.append(h('div', { class: 'warn' }, 'Chưa có bản gốc. Mở mục "So sánh với bản gốc" ở trên và bấm Chụp.'));
      const tOpts = [['out', 'Góc khâu ra']].concat(Object.keys((m.ref && m.ref.tr) || {}).filter(id => AS.J(m, id)).map(id => [id, 'Quỹ đạo điểm ' + AS.J(m, id).name]));
      p.append(sel('Bám theo', O.target, tOpts, v => O.target = v, { raw: true }),
        sel('Ưu tiên đoạn', O.seg, [['all', 'Cả vòng'], ['dec', 'Khi góc khâu ra GIẢM (×6)'], ['inc', 'Khi góc khâu ra TĂNG (×6)']], v => O.seg = v, { raw: true }));
    } else {
      p.append(num('Góc lắc muốn', O.swing, v => O.swing = v, { unit: '°', raw: true }),
        num('% thời gian góc giảm', O.decFrac == null ? '' : O.decFrac * 100, v => O.decFrac = v == null ? null : v / 100, { unit: '% (trống = bỏ qua)', raw: true, allowEmpty: true }));
    }
    p.append(h('h3', {}, 'Ràng buộc'),
      num('Góc truyền ≥', O.muMin, v => O.muMin = v, { unit: '°', raw: true }),
      num('Khe hở ≥', O.clearMin, v => O.clearMin = v == null ? -1000 : v, { unit: 'mm (trống = bỏ)', raw: true, allowEmpty: true }),
      check('Phải quay hết vòng', O.needFull, v => O.needFull = v, { raw: true }),
      num('Số vòng lặp', O.maxIt, v => O.maxIt = Math.max(10, v | 0), { raw: true, dec: 0 }));
    p.append(h('h3', {}, `Khớp được dời (${free.length})`));
    const jl = h('div', { class: 'list' });
    m.joints.forEach(j => {
      const c = h('input', { type: 'checkbox' }); c.checked = j.opt; c.onchange = () => { j.opt = c.checked; AS.commit(); };
      const r = h('input', { type: 'number', value: j.optR || 15, style: 'width:56px' }); r.onchange = () => { j.optR = +r.value || 15; AS.commit(); };
      jl.append(h('div', {}, c, h('b', {}, j.name), h('span', { class: 'muted small', style: 'flex:1' }, j.ground ? ' đất' : ''), '±', r, h('span', { class: 'muted small' }, 'mm')));
    });
    p.append(jl);
    const prog = h('div', { class: 'small', id: 'optProg' }, '');
    p.append(h('div', { class: 'btns' },
      btn(runner ? 'Dừng' : 'Chạy tối ưu', () => runner ? runner.stop() : run(), 'primary'),
      backup && !runner ? btn('Huỷ, về như trước', () => { S.m = JSON.parse(backup); backup = null; AS.commit(); opt(); }) : null), prog);
  }
  function run() {
    const S = st(), m = S.m;
    AS.ensureDesign();
    if (O.mode === 'ref' && !m.ref) { AS.toast('Chưa có bản gốc. Mở mục "So sánh với bản gốc" và bấm Chụp.'); return; }
    if (!m.joints.some(j => j.opt)) { AS.toast('Chưa chọn khớp nào được dời — tích ô ở danh sách "Khớp được dời".'); return; }
    backup = JSON.stringify(m); S.playing = false;
    let finished = false;
    const r = AS.Optimizer(m, O, info => {
      AS.resim({ fast: true });
      const b = info.best, el = $('optProg');
      if (el) el.textContent = `Vòng ${info.it} · ${info.evals} lần giải · điểm ${AS.fmt(b.cost, 3)} (đầu ${AS.fmt(info.start.cost, 3)})` +
        (b.rms != null ? ` · lệch TB ${AS.fmt(b.rms, 2)}, lệch max ${AS.fmt(b.max, 2)}` : '') + (b.A && b.A.muMin != null ? ` · μmin ${AS.fmt(b.A.muMin)}°` : '') + (b.A && b.A.swing != null ? ` · lắc ${AS.fmt(b.A.swing)}°` : '');
    }, res => {
      runner = null; finished = true;
      if (res.error) { AS.toast(res.error); backup = null; opt(); return; }
      AS.commit(); opt();
      const el = $('optProg'); if (el) el.textContent = `Xong sau ${res.it} vòng: điểm ${AS.fmt(res.start.cost, 3)} → ${AS.fmt(res.best.cost, 3)}` + (res.best.pen > 0 ? ' — ⚠ vẫn vi phạm ràng buộc' : ' ✓') + (res.best.rms != null ? `; lệch max ${AS.fmt(res.best.max, 2)} (${O.target === 'out' ? '°' : 'mm'})` : '');
    });
    if (!finished) runner = r;      // phòng khi tối ưu kết thúc ngay (không để nút kẹt ở "Dừng")
    opt();
  }

  // ---------- Cài đặt ----------
  function settings() {
    const p = $('pane-set'); p.innerHTML = '';
    const s = st().m.settings;
    p.append(h('h3', {}, 'Vật liệu & máy cắt'),
      num('Bề dày tấm', s.sheet, v => s.sheet = v || 3, { unit: 'mm', raw: true, dec: 2 }),
      num('Độ khít', s.kerf, v => s.kerf = Math.max(0, Math.min(1, v || 0)), { unit: 'mm, tăng = chặt hơn', raw: true, dec: 2, step: .05 }),
      h('div', { class: 'small muted' }, 'Một số cho cả tab, rãnh và lỗ, đã gồm bù vết cắt (kerf). Tab lỏng thì tăng 0,05, chặt quá thì giảm. Nhớ tắt bù kerf trong phần mềm máy cắt.'),
      num('Thành quanh lỗ ≥', s.wall, v => s.wall = v || 3, { unit: 'mm', raw: true }),
      num('Độ hở lỗ bu lông', s.fitFree, v => s.fitFree = v || 0, { unit: 'mm', raw: true, dec: 2 }),
      num('Độ hở ổ vòng bi', s.fitPress, v => s.fitPress = v || 0, { unit: 'mm (âm = chặt)', raw: true, dec: 2 }),
      sel('Chi tiết phụ làm bằng', s.make, [['laser', 'Cắt laser hết, ghép lớp'], ['in3d', 'In 3D']], v => s.make = v, { raw: true }),
      num('Mô-đun bánh răng mặc định', s.module, v => s.module = v || 2, { unit: 'mm', raw: true }),
      num('Độ rơ răng', s.gearBL, v => s.gearBL = v == null ? 0.1 : v, { unit: 'mm', raw: true, dec: 2 }),
      num('Khổ máy rộng', s.bed[0], v => s.bed[0] = v || 600, { unit: 'mm', raw: true, dec: 0 }),
      num('Khổ máy cao', s.bed[1], v => s.bed[1] = v || 900, { unit: 'mm', raw: true, dec: 0 }),
      sel('Màu xuất file', s.colors, Object.entries(AS.COLOR_SCHEMES).map(([k, v]) => [k, v.label]), v => s.colors = v, { raw: true }),
      check('Xuất kèm art', s.exportArt, v => s.exportArt = v, { raw: true, note: 'lớp "Art" riêng' }),
      h('div', { class: 'small muted' }, 'Cắt "Tấm cắt thử" (menu Xuất) một lần cho mỗi mẻ ván: rãnh nào ôm tab rời vừa tay thì số dưới rãnh là Độ khít. Hàng lỗ tròn để chọn độ hở lỗ quay.'));
    if (AS.live && AS.live.on) p.append(h('div', { class: 'btns' }, btn('Dùng các số này cho mọi dự án mới', () => AS.live.saveMachine(s))));
    p.append(sel('Độ mịn mô phỏng', s.steps, [[180, '180 bước (2°)'], [360, '360 bước (1°)'], [720, '720 bước (0,5°)']], v => s.steps = +v, { raw: true }), h('h3', {}, 'Dữ liệu'), h('div', { class: 'btns' },
      btn('Xoá lưu tự động', () => { localStorage.removeItem('automata-studio-autosave'); AS.toast('Đã xoá bản lưu tự động.'); })));
  }

  AS.panels = {
    settings,
    viewMenu(p) {
      p.innerHTML = ''; const s = st().m.settings, c = (k, t) => p.append(check(t, s[k], v => s[k] = v, { raw: true }));
      c('showDims', 'Kích thước'); c('showTraces', 'Quỹ đạo'); c('showRange', 'Tầm quay'); c('showMu', 'Góc truyền'); c('showEnv', 'Vùng chiếm chỗ'); c('snap', 'Bắt lưới');
      p.append(num('Bước lưới', s.grid, v => s.grid = Math.max(0.1, v || 5), { unit: 'mm', raw: true }));
    },
    init() { document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => this.showTab(b.dataset.tab)); },
    showTab(t) {
      tab = t; document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
      document.querySelectorAll('.pane').forEach(p => p.classList.toggle('on', p.id === 'pane-' + t)); this.refresh();
    },
    refresh() {
      if (!st().sim) return;
      if (tab === 'props') props(); else if (!runner) anal();
      AS.syncPlaybar && AS.syncPlaybar();
    },
    drawCharts,
  };
})();
