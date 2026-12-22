'use strict';
// Nhập / xuất: dự án JSON, SVG cắt laser, tấm cắt thử, nhập MotionGen, CSV, video, kiểm tra art ↔ lỗ.
(function () {
  const AS = window.AS, M = AS.M;

  AS.download = (name, data, type) => {
    const b = data instanceof Blob ? data : new Blob([data], { type: type || 'application/octet-stream' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  };
  const safe = s => (s || 'co-cau').replace(/[\\/:*?"<>|]+/g, '_');

  // ---------- dự án ----------
  AS.projectJSON = m => {
    const used = new Set(m.arts.map(a => a.img)), images = {};
    used.forEach(id => { if (AS.images[id]) images[id] = AS.images[id].src; });
    return JSON.stringify({ app: 'automata-studio', model: m, images });
  };
  AS.loadProject = async text => {
    const o = JSON.parse(text);
    if (!o.model) throw new Error('Không phải file Automata Studio');
    const base = AS.newModel(); if (!o.model.parts) o.model.parts = []; o.model.settings = o.model.settings || {}; if (!o.model.settings.make) o.model.settings.make = 'in3d'; if (o.model.settings.kerf == null) o.model.settings.kerf = 0; if (o.model.settings.tabAdd) o.model.settings.kerf += o.model.settings.tabAdd / 2; delete o.model.settings.tabAdd; o.model.settings = Object.assign(base.settings, o.model.settings || {});
    await Promise.all(Object.entries(o.images || {}).map(([id, src]) => AS.loadImage(id, src).catch(() => null)));
    return o.model;
  };

  // ---------- hình bao khâu có bo tròn (toạ độ y xuống, trả về path d) ----------
  function roundedHull(pts, r) {
    const h = pts.length > 2 ? AS.hull(pts) : (pts.length === 2 && pts[0][0] === pts[1][0] && pts[0][1] === pts[1][1] ? [pts[0]] : pts.slice());
    if (h.length === 1) { const [x, y] = h[0]; return `M${f(x + r)},${f(y)} A${f(r)},${f(r)} 0 1 1 ${f(x - r)},${f(y)} A${f(r)},${f(r)} 0 1 1 ${f(x + r)},${f(y)} Z`; }
    if (h.length === 2) { const [a, b] = h; if (a[0] > b[0] || (a[0] === b[0] && a[1] > b[1])) h.reverse(); }
    const n = h.length, nrm = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy); return [dy / L, -dx / L]; };
    let d = '';
    for (let i = 0; i < n; i++) {
      const p = h[i], prev = h[(i - 1 + n) % n], next = h[(i + 1) % n];
      const n1 = nrm(prev, p), n2 = nrm(p, next);
      const a = [p[0] + r * n1[0], p[1] + r * n1[1]], b = [p[0] + r * n2[0], p[1] + r * n2[1]];
      d += (i ? 'L' : 'M') + f(a[0]) + ',' + f(a[1]) + ` A${f(r)},${f(r)} 0 0 1 ${f(b[0])},${f(b[1])} `;
    }
    return d + 'Z';
  }
  const f = v => (+v).toFixed(3).replace(/\.?0+$/, '');
  const circ = (x, y, r) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}"/>`;

  // Nội dung SVG art (bỏ thẻ <svg> ngoài) đặt bằng ma trận
  function artSVG(a, T) {
    const im = AS.images[a.img]; if (!im) return '';
    const mat = `matrix(${T.map(f).join(' ')})`;
    if (im.isSvg && im.svgText) {
      const doc = new DOMParser().parseFromString(im.svgText, 'image/svg+xml'), s = doc.documentElement;
      const vb = s.getAttribute('viewBox') || `0 0 ${im.w} ${im.h}`;
      return `<g transform="${mat}"><svg width="${im.w}" height="${im.h}" viewBox="${vb}" overflow="visible">${s.innerHTML}</svg></g>`;
    }
    return `<image transform="${mat}" width="${im.w}" height="${im.h}" href="${im.src}" opacity="0.5"/>`;
  }

  // ---------- SVG cắt laser ----------
  // st: { m, sim, simSeq } (trạng thái app hoặc của lệnh studio) — mọi miếng cắt của cơ cấu + bộ phận
  // dịch viền ra ngoài d mm (d < 0: vào trong), giữ góc nhọn
  AS.offsetPts = function (P, d) {
    P = P.filter((p, i) => { const q = P[(i + 1) % P.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-3; }); if (!d || P.length < 3) return P; const sg = AS.area2(P) > 0 ? 1 : -1, n = P.length;
    const N = P.map((p, i) => { const q = P[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [sg * (q[1] - p[1]) / l, -sg * (q[0] - p[0]) / l]; });
    return P.map((p, i) => { const a = N[(i + n - 1) % n], b = N[i], k = Math.max(.25, 1 + a[0] * b[0] + a[1] * b[1]); return [p[0] + d * (a[0] + b[0]) / k, p[1] + d * (a[1] + b[1]) / k]; });
  };
  // mọi miếng cần cắt, mỗi miếng ở toạ độ riêng (y xuống). key = tên#thứ tự: dùng để nhớ chỗ xếp
  AS.cutParts = function (st) {
    if (st._cp && st._cp.key === st.simSeq) return st._cp;
    const m = st.m, B = AS.buildParts(st), key = B.ctx.key, shaft = B.ctx.shaft;
    const s = m.settings, parts = [], warn = [], K = (s.kerf || 0) / 2, count = {};      // độ khít: viền nới ra nửa số, lỗ thu vào nửa số
    const mk = (name, jointIds, outline, arts, angRef, M0 = m) => {
      const js = jointIds.map(id => AS.J(M0, id)).filter(Boolean);
      // xoay để 2 khớp đầu nằm ngang, lật y (SVG y xuống)
      const jb = js.filter(j => j.hw !== 'none');
      let ang = 0, o = jb[0] || js[0] || { x: 0, y: 0 };
      if (angRef && jb.length >= 2) ang = Math.atan2(jb[1].y - jb[0].y, jb[1].x - jb[0].x);
      const W2P = M.mul(M.sc(1, -1), M.mul(M.rot(-ang), M.tr(-o.x, -o.y)));
      let pts, d, r;
      if (outline.shape) { pts = AS.offsetPts(outline.shape, outline.fabric ? 0 : K).map(p => M.ap(W2P, p[0], p[1])); d = 'M' + pts.map(p => f(p[0]) + ',' + f(p[1])).join('L') + 'Z'; r = 0; }
      else { r = outline.r + K; pts = js.filter(j => j.hw !== 'none' || j.body).map(j => M.ap(W2P, j.x, j.y)); if (!pts.length) pts = [M.ap(W2P, o.x, o.y)]; d = roundedHull(pts, r); }
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      pts.forEach(p => { x0 = Math.min(x0, p[0] - r); y0 = Math.min(y0, p[1] - r); x1 = Math.max(x1, p[0] + r); y1 = Math.max(y1, p[1] + r); });
      if (s.exportArt) arts.forEach(a => {                 // khung bao gồm cả art để không đè miếng khác
        const im = AS.images[a.img]; if (!im) return; const T = M.mul(W2P, AS.artMatrix(a));
        [[0, 0], [im.w, 0], [0, im.h], [im.w, im.h]].forEach(([u, v]) => { const q = M.ap(T, u, v); x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); });
      });
      const holes = js.map(j => ({ j, p: M.ap(W2P, j.x, j.y), d: outline.key && j.id === shaft.id ? 0 : outline.discOf ? (j.ground ? AS.holeD(m, j) : 0) : AS.holeD(m, j) })).filter(h => h.d > 0);
      if (outline.key) outline.slots = [AS.keyPoly(key, shaft.x, shaft.y, outline.key.deg)];
      const n = count[name] = (count[name] || 0) + 1, art = s.exportArt && arts.length;
      parts.push({ key: name + '#' + n, name, d, grain: outline.grain, solid: outline.shape ? pts : null, poly: art || outline.none ? [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] : outline.shape ? pts : AS.capsule(pts, pts.map(() => r), 48), mark: outline.mark && outline.mark.map(p => M.ap(W2P, p[0], p[1])), engrave: (outline.engrave || []).map(L => 'M' + L.map(p => M.ap(W2P, p[0], p[1]).map(f).join(',')).join('L')), holes, arts, fabric: outline.fabric, W2P, bb: [x0, y0, x1, y1], w: x1 - x0, h: y1 - y0, noOutline: outline.none, slotPts: (outline.slots || []).map(q => q.map(p => M.ap(W2P, p[0], p[1]))), slots: (outline.slots || []).map(q => 'M' + AS.offsetPts(q, outline.fabric ? 0 : -K).map(p => M.ap(W2P, p[0], p[1]).map(f).join(',')).join('L') + 'Z') });
    };
    const arr = AS.arr(m), nS = Math.max(1, arr.n), gp = m.joints.some(j => j.slider) ? AS.guidePlate(m, AS.simulate(m)) : null;
    for (let si = 0; si < nS; si++) { const mi = AS.sliceModel(m, si), tag = nS > 1 ? ` · lát ${si + 1}` : '';
    m.links.forEach(l => {
      if (AS.hasEcc(m, l) && !l.shape && !l.gear && !l.cam) {
        const c = AS.pivotOf(m, l);
        AS.linkPolys(mi, l, 72).forEach(q => {
          if (!q.disc) { mk(l.name + tag, l.joints, { shape: q.pts }, m.arts.filter(a => a.body === l.id), true, mi); return; }
          // vạch dấu: khi lắp, mọi vạch trên trục phải thẳng hàng -> đúng góc lệch pha
          const a = Math.PI / 2 - AS.rad(si * (arr.phase || 0)), R = AS.holeD(m, c) / 2, j = AS.J(m, q.disc), D = (AS.holeD(m, j) - s.fitFree) / 2, ux = Math.cos(a), uy = Math.sin(a), ex = c.x - j.x, ey = c.y - j.y, b = ex * ux + ey * uy, tE = -b + Math.sqrt(Math.max(0, b * b - ex * ex - ey * ey + D * D));
          mk(`Đĩa ${j.name}${tag}`, [c.id, q.disc], { shape: q.pts, discOf: true, key: key && { deg: -si * (arr.phase || 0) }, mark: [[c.x + ux * (R + .8), c.y + uy * (R + .8)], [c.x + ux * (tE - .8), c.y + uy * (tE - .8)]] }, [], false);
        });
        return;
      }
      const crankKey = key && AS.isCrank(m, l) ? { deg: -si * (arr.phase || 0) } : null;
      const W = (l.gear || l.cam) ? AS.wheelPts(m, l) : null;
      if (W) {
        const c = AS.pivotOf(m, l), R = l.gear ? AS.gearProfile(l.gear.z, l.gear.module, s.gearBL).rf : AS.camProfile(l.cam).rmax - l.cam.rr;
        l.joints.forEach(id => { const j = AS.J(m, id); if (j && j.hw !== 'none' && AS.dist(j, c) + AS.holeD(m, j) / 2 + s.wall > R) warn.push(`${l.name}: lỗ ${j.name} nằm sát/ngoài ${l.gear ? 'chân răng' : 'biên cam'} — tự ghép thêm tay đòn.`); });
      }
      mk(l.name + (l.gear ? ` (${l.gear.z}T m${l.gear.module})` : '') + tag, l.joints, l.shape ? { shape: l.shape } : W ? { shape: W, key: crankKey } : { r: l.width / 2, key: crankKey }, m.arts.filter(a => a.body === l.id), !W, mi);
    });
      if (gp) mk('Tấm dẫn trượt' + tag, gp.holes.map(j => j.id), { shape: gp.pts, slots: gp.slots.map(q => q.pts) }, [], false);
    }
    const gj = m.joints.filter(j => j.ground && AS.holeD(m, j) > 0), garts = m.arts.filter(a => a.body === 'ground');
    B.list.filter(o => o.make === 'cut').forEach(o => { for (let q = 0; q < o.qty; q++) mk(o.text || o.name, [], { shape: o.pts, slots: o.holes, fabric: o.fabric, engrave: o.engrave, grain: o.shaft || o.grain }, [], false); });
    if (gj.length && !B.list.some(o => /^Khung/.test(o.name))) {
      const r = Math.max(...gj.map(j => AS.envD(m, j) / 2)) + s.wall;
      for (let e = 0; e < (nS > 1 ? 2 : 1); e++) mk(nS > 1 ? `Khung đầu ${e + 1}` : 'Khung (đất)', gj.map(j => j.id), garts.length ? { none: true, r } : { r }, garts, false);
    }
    return st._cp = { key: st.simSeq, parts, warn, K };
  };
  // o.flat: chỉ cần nhãn và số lượng, không cần xếp
  AS.exportCutSVG = function (st, o = {}) {
    const m = st.m, s = m.settings, cs = AS.COLOR_SCHEMES[s.colors] || AS.COLOR_SCHEMES.santa, [bedW, bedH] = s.bed, C = AS.cutParts(st), parts = C.parts, K = C.K, warn = C.warn.slice();
    const lay = o.flat ? { pos: {}, n: 1, big: [] } : o.layout || AS.layoutOf(m, parts), sheet = Math.max(1, lay.n) - 1; if (!o.flat) { lay.big.forEach(p => warn.push(`${p.name} (${f(p.w)}×${f(p.h)} mm) lớn hơn khổ máy`)); const bad = Object.entries(AS.layoutCheck(m, parts, lay)).filter(([k]) => !lay.big.some(p => p.key === k)); if (bad.length) warn.push(`${bad.length} miếng xếp chưa đạt khoảng cách: ${bad.slice(0, 3).map(([k, v]) => k.split('#')[0] + ' (' + v + ')').join(', ')}`); }
    const totW = (sheet + 1) * (bedW + 20) - 20;
    // nhãn nằm gọn trong miếng: co chữ theo bề ngang gỗ tại giữa miếng; quá nhỏ thì khắc số, tra trong bảng vật tư
    const legend = new Map(), label = p => {
      let cx = (p.bb[0] + p.bb[2]) / 2, w = p.w, best = null, cy = (p.bb[1] + p.bb[3]) / 2; const hol = p.solid && p.slotPts;
      if (p.solid) for (const u of [.5, .4, .6, .3, .7, .22, .78]) { const y = p.bb[1] + p.h * u + .137, X = []; [p.solid, ...hol].forEach(P => P.forEach((a, i) => { const b = P[(i + 1) % P.length]; if ((a[1] > y) !== (b[1] > y)) X.push(a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1])); })); X.sort((a, b) => a - b); for (let i = 0; i + 1 < X.length; i += 2) if (!best || X[i + 1] - X[i] > best[0] + 2) best = [X[i + 1] - X[i], (X[i] + X[i + 1]) / 2, y]; }
      if (best) [w, cx, cy] = best; let txt = p.name, fs = Math.min(4, (w - 2) / (txt.length * .56), p.h * .5); if (fs < 1.7) { if (!legend.has(p.name)) legend.set(p.name, legend.size + 1); txt = String(legend.get(p.name)); fs = Math.min(3, (w - 1) / (txt.length * .6), p.h * .5); }
      return `x="${f(cx)}" y="${f(cy + fs * .36)}" font-size="${f(fs)}" text-anchor="middle">${esc(txt)}`; };
    const inner = [], outer = [], engr = [], art = [], beds = [];
    for (let i = 0; i <= sheet; i++) beds.push(`<rect x="${i * (bedW + 20)}" y="0" width="${bedW}" height="${bedH}"/>`);
    parts.forEach(p => {
      const q = lay.pos[p.key] || { s: 0, x: 0, y: 0, a: 0 }, [px, py, pa] = AS.placeT(p, q), ox = q.s * (bedW + 20), t = `translate(${f(px + ox)},${f(py)})` + (pa ? ` rotate(${f(pa)})` : ''), PM = M.mul(M.tr(px + ox, py), M.rot(AS.rad(pa)));
      inner.push(`<g transform="${t}">${p.holes.map(h => circ(h.p[0], h.p[1], h.d / 2 - K)).join('')}${p.slots.map(d => `<path d="${d}"/>`).join('')}</g>`);
      if (!p.noOutline) outer.push(`<path transform="${t}" d="${p.d}"/>`);
      engr.push(`<text transform="${t}" ${label(p)}</text>` + (p.mark ? `<path transform="${t}" d="M${f(p.mark[0][0])},${f(p.mark[0][1])}L${f(p.mark[1][0])},${f(p.mark[1][1])}" stroke="${cs.engrave}" stroke-width="0.4" fill="none"/>` : '') + p.engrave.map(d => `<path transform="${t}" d="${d}" stroke="${cs.engrave}" stroke-width="0.3" fill="none"/>`).join(''));
      if (s.exportArt) p.arts.forEach(a => art.push(artSVG(a, M.mul(PM, M.mul(p.W2P, AS.artMatrix(a))))));
    });
    const svg = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Automata Studio: ${esc(m.name)} — mm thật. ${esc(cs.label)}. Lỗ = phần cứng + độ hở (bulông ${s.fitFree}, vòng bi ${s.fitPress}). Đã bù độ khít (kerf) ${s.kerf || 0} mm: ĐỪNG bật bù kerf lần nữa trong phần mềm máy cắt. -->
<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="${f(totW)}mm" height="${bedH}mm" viewBox="0 0 ${f(totW)} ${bedH}">
<g id="kho-may" inkscape:groupmode="layer" inkscape:label="Khổ máy (xoá trước khi cắt)" fill="none" stroke="#cccccc" stroke-width="0.3" style="display:none">${beds.join('')}</g>
<g id="art" inkscape:groupmode="layer" inkscape:label="Art (giữ nguyên như vẽ)">${art.join('\n')}</g>
<g id="khac" inkscape:groupmode="layer" inkscape:label="Khắc" fill="${cs.engrave}" font-family="Arial">${engr.join('\n')}</g>
<g id="cat-trong" inkscape:groupmode="layer" inkscape:label="Cắt lỗ trong (trước)" fill="none" stroke="${cs.inner}" stroke-width="0.1">${inner.join('\n')}</g>
<g id="cat-ngoai" inkscape:groupmode="layer" inkscape:label="Cắt viền ngoài" fill="none" stroke="${cs.outer}" stroke-width="0.1">${outer.join('\n')}</g>
</svg>`;
    return { svg, warn, sheets: sheet + 1, parts: parts.length, legend: [...legend].map(([n, k]) => [k, n]), use: parts.reduce((a, p) => a + (p.fabric ? 0 : Math.abs(AS.area2(p.poly)) / 2), 0), layout: lay };
  };
  // chi tiết in 3D: [{ name, data }] ; vật tư: bảng chữ
  AS.exportSTL = st => AS.buildParts(st).list.filter(o => o.make === 'print').map(o => ({ name: safe(o.name) + (o.qty > 1 ? ` x${o.qty}` : '') + '.stl', data: AS.stl(o.verts(), 'automata') }));
  AS.exportBOM = st => { const r = AS.bom(st); return `# Vật tư: ${st.m.name}\n\n| Cách làm | Chi tiết | SL | Ghi chú |\n|---|---|---|---|\n` + r.map(q => `| ${q.join(' | ')} |`).join('\n') + '\n' + ((L, notes) => (L.length ? '\n## Số khắc trên miếng nhỏ\n\n' + L.map(([k, n]) => `- **${k}**: ${n}${notes[n] ? '. ' + notes[n] : ''}`).join('\n') + '\n' : ''))(AS.exportCutSVG(st, { flat: true }).legend, Object.fromEntries(AS.buildParts(st).list.map(o => [o.text || o.name, o.note]))); };
  const esc = t => String(t).replace(/[<&>"]/g, c => ({ '<': '&lt;', '&': '&amp;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---------- tấm cắt thử độ hở ----------
  AS.exportCoupon = function (m) {
    const s = m.settings, cs = AS.COLOR_SCHEMES[s.colors] || AS.COLOR_SCHEMES.santa;
    const used = [...new Set(m.joints.map(j => j.hw).filter(h => h !== 'none' && h !== 'custom' && h !== 'ecc'))];
    if (!used.length) used.push('M4', 'b608');
    const K = (s.kerf || 0) / 2, HW = k => AS.HW[k] || { d: +k.slice(1) }; if (m.rig) { used.length = 0; used.push(...(m.rig.kind === 'cam' ? ['Ø5'] : ['Ø' + (m.rig.pin || 2), 'Ø' + m.rig.d])); }
    const offs = [-0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.3, 0.4];
    let y = 4; const holes = [], txt = [], out = [];
    used.forEach(k => {
      const h = HW(k), pitch = h.d + 6, rowH = h.d + 12; let x = 26;
      txt.push(`<text x="2" y="${f(y + rowH / 2 + 1.5)}" font-size="3.2">${esc(k)}</text>`);
      offs.forEach(o => { holes.push(circ(x + h.d / 2, y + rowH / 2, (h.d + o) / 2 - K)); txt.push(`<text x="${f(x + h.d / 2)}" y="${f(y + rowH - 1)}" font-size="2.4" text-anchor="middle">${o > 0 ? '+' : ''}${o}</text>`); x += pitch; });
      out.push([x + 2, y, rowH]); y += rowH + 2;
    });
    // tìm độ khít: rãnh k vẽ đúng như app sẽ vẽ rãnh khi độ khít = k (rộng 12, cao bằng ván), tab rời đúng số đo. Rãnh nào ôm vừa tay thì nhập số dưới rãnh.
    const ks = [0, .05, .1, .15, .2, .25, .3, .35, .4]; let kx = 26; txt.push(`<text x="2" y="${f(y + 9)}" font-size="3.2">độ khít</text>`, `<text x="2" y="${f(y + 13)}" font-size="2.2">cắm tab rời vào</text>`);
    ks.forEach(k => { holes.push(`<rect x="${f(kx + k)}" y="${f(y + 5 + k / 2)}" width="${f(12.06 - 2 * k)}" height="${f(s.sheet + .06 - k)}"/>`); txt.push(`<text x="${f(kx + 6)}" y="${f(y + 9 + s.sheet)}" font-size="2.4" text-anchor="middle">${k}</text>`); kx += 17; }); out.push([kx + 2, y, s.sheet + 14]); y += s.sheet + 14;
    const W = Math.max(...out.map(o => o[0])) + 2, H = y + 2, tabP = `<path d="M4,${f(H + 4)}h24v14h-6v8h-12v-8h-6Z"/>`;
    const svg = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Tấm cắt thử: lỗ = Ø danh nghĩa + độ lệch ghi dưới lỗ. Chọn lỗ vừa nhất rồi nhập độ hở vào Cài đặt. -->
<svg xmlns="http://www.w3.org/2000/svg" width="${f(W)}mm" height="${f(H + 32)}mm" viewBox="0 0 ${f(W)} ${f(H + 32)}">
<g fill="${cs.engrave}" font-family="Arial">${txt.join('')}</g>
<g fill="none" stroke="${cs.inner}" stroke-width="0.1">${holes.join('')}</g>
<g fill="none" stroke="${cs.outer}" stroke-width="0.1"><rect x="0" y="0" width="${f(W)}" height="${f(H)}" rx="3"/>${tabP}</g>
</svg>`;
    return svg;
  };

  // ---------- lấy mẫu path SVG bằng DOM ----------
  function samplePathD(d, n = 400) {
    const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path');
    svg.style.position = 'absolute'; svg.style.width = svg.style.height = '0'; svg.appendChild(p); document.body.appendChild(svg);
    p.setAttribute('d', d); const L = p.getTotalLength(), pts = [];
    for (let i = 0; i < n; i++) { const q = p.getPointAtLength(L * i / n); pts.push([q.x, q.y]); }
    svg.remove(); return pts;
  }
  const area = P => { let a = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) a += (P[j][0] + P[i][0]) * (P[j][1] - P[i][1]); return a / 2; };
  const centroid = P => { let x = 0, y = 0; P.forEach(p => { x += p[0]; y += p[1]; }); return [x / P.length, y / P.length]; };
  const splitSub = d => (d.match(/[Mm][^Mm]*/g) || []);

  // ---------- nhập MotionGen "export parts" ----------
  // Mỗi <path> = 1 miếng: đường kín lớn nhất là viền, các đường kín còn lại là lỗ khớp.
  AS.importMotionGen = function (text, mmPerUnit) {
    const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
    const paths = [...doc.querySelectorAll('path')].filter(p => p.getAttribute('d'));
    const parts = [];
    paths.forEach(p => {
      const d = p.getAttribute('d'); if (/^\s*[Mm][^Mm]*$/.test(d) && !/[Zz]/.test(d) && splitSub(d).length === 1) { /* có thể là 1 viền đơn */ }
      const subs = splitSub(d).map(sd => samplePathD(sd.trim().replace(/^m/, 'M'), 300)).filter(s => s.length > 2).map(s => ({ s, a: Math.abs(area(s)) })).sort((a, b) => b.a - a.a);
      if (!subs.length || subs[0].a < 1) return;
      const holes = subs.slice(1).filter(h => h.a > 0.5);
      parts.push({ outline: subs[0].s, joints: holes.map(h => ({ c: centroid(h.s), d: 2 * Math.sqrt(h.a / Math.PI) })) });
    });
    const m = AS.newModel(); m.name = 'Nhập từ MotionGen';
    const k = mmPerUnit;
    parts.filter(p => p.joints.length).forEach((p, i) => {
      const ids = p.joints.map(h => { const j = AS.newJoint(+(h.c[0] * k).toFixed(3), +(-h.c[1] * k).toFixed(3), { name: AS.nextJointName(m), hw: 'custom', hole: +(h.d * k).toFixed(2) }); m.joints.push(j); return j.id; });
      const shape = p.outline.filter((_, i2) => i2 % 3 === 0).map(q => [+(q[0] * k).toFixed(3), +(-q[1] * k).toFixed(3)]);
      m.links.push(AS.newLink(ids, { name: 'Miếng ' + (i + 1), shape }));
    });
    return { m, count: parts.length };
  };

  // ---------- kiểm tra art ↔ lỗ (art giữ nguyên, chỉ báo) ----------
  // Với art SVG gắn vào một khâu/khung: viền = path kín lớn nhất. Báo lỗ nằm ngoài viền / sát mép < wall.
  const artCache = new Map();
  function artOutline(a) {
    const im = AS.images[a.img]; if (!im || !im.isSvg || !im.svgText) return null;
    if (artCache.has(a.img)) return artCache.get(a.img);
    let best = null;
    try {
      const doc = new DOMParser().parseFromString(im.svgText, 'image/svg+xml');
      const s = doc.documentElement, vb = (s.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number);
      const sx = vb.length === 4 ? im.w / vb[2] : 1, sy = vb.length === 4 ? im.h / vb[3] : 1, ox = vb.length === 4 ? vb[0] : 0, oy = vb.length === 4 ? vb[1] : 0;
      [...doc.querySelectorAll('path')].slice(0, 200).forEach(p => {
        if (p.closest('[transform]')) return;               // bỏ qua path bị biến đổi lồng (đơn giản hoá)
        splitSub(p.getAttribute('d') || '').forEach(sd => {
          const pts = samplePathD(sd.trim().replace(/^m/, 'M'), 500), A = Math.abs(area(pts));
          if (!best || A > best.a) best = { a: A, pts: pts.map(q => [(q[0] - ox) * sx, (q[1] - oy) * sy]) };
        });
      });
    } catch (e) { best = null; }
    const r = best ? best.pts : null; artCache.set(a.img, r); return r;
  }
  AS.artChecks = function (m) {
    const out = [];
    m.arts.forEach(a => {
      const poly = artOutline(a); if (!poly) return;
      const T = AS.artMatrix(a), P = poly.map(p => AS.M.ap(T, p[0], p[1]));
      const js = a.body === 'ground' ? m.joints.filter(j => j.ground) : ((AS.L(m, a.body) || { joints: [] }).joints.map(id => AS.J(m, id)).filter(Boolean));
      js.forEach(j => {
        const d = AS.holeD(m, j); if (!d) return;
        let dm = Infinity; for (let i = 0, k = P.length - 1; i < P.length; k = i++) dm = Math.min(dm, segD(j.x, j.y, P[k], P[i]));
        const inside = AS.inPoly(P, j.x, j.y), edge = dm - d / 2;
        if (!inside) out.push(`Lỗ ${j.name} nằm NGOÀI viền art "${a.name}".`);
        else if (edge < m.settings.wall) out.push(`Lỗ ${j.name} cách mép art "${a.name}" ${AS.fmt(edge)} mm (< thành ${m.settings.wall} mm).`);
      });
    });
    return out;
  };
  function segD(px, py, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy; let t = L ? ((px - a[0]) * dx + (py - a[1]) * dy) / L : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(px - a[0] - t * dx, py - a[1] - t * dy); }

  // ---------- CSV ----------
  AS.exportCSV = function (m, sim, A) {
    if (!A || !A.ks) return '';
    const tr = Object.keys(A.traces || {}), head = ['t_do', 'theta_do', 'goc_khau_ra', 'goc_truyen', 'van_toc_mm_s'];
    tr.forEach(id => { const n = AS.J(m, id).name; head.push(n + '_x', n + '_y'); });
    const rows = [head.join(',')];
    A.ks.forEach((k, i) => {
      const r = [f(A.x[i]), f(AS.thetaAt(sim, k)), A.out ? f(A.out[i]) : '', A.mu ? f(A.mu[i]) : '', A.speed ? f(A.speed[i]) : ''];
      tr.forEach(id => { const p = A.traces[id][i]; r.push(f(p.x), f(p.y)); });
      rows.push(r.join(','));
    });
    return rows.join('\n');
  };
  AS.safeName = safe;
})();
