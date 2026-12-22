'use strict';
// ĐỔI CỠ MÔ HÌNH mà cơ cấu vẫn chạy được.
// Khoảng cách khớp co đúng tỉ lệ nên góc chuyển động giữ nguyên. Ván, chốt, motor, độ hở KHÔNG co được: chỗ nào vì thế mà chật thì
// tìm lại kích thước (nhịp gần gốc nhất), nới hộp, đổi bu lông nhỏ hơn. Cuối cùng soi lại toàn bộ; còn lỗi thì báo là không co tới cỡ đó được.
(function () {
  const AS = window.AS, clone = o => JSON.parse(JSON.stringify(o)), r2 = v => +v.toFixed(2); let seq = 0;

  // trạng thái tính toán của một mô hình bất kỳ, không đụng tới dự án đang mở
  AS.evalModel = m => {
    const st = { m, simSeq: 'e' + ++seq, modelKey: 'e' + seq, k: 0, kf: 0 }; if (m.rig) { st.sim = AS.rigSim(m); st.A = AS.rigAnalyze(m, st.sim); } else { AS.autoPicks(m); st.sim = AS.simulate(m); st.A = AS.analyze(m, st.sim); }
    if (!m.rig && !st.sim.static) st.A.hits = AS.layers(st).hits; (st.A.hits || []).forEach(h => st.A.warn.push(h.text)); if (m.rig || (m.parts || []).length) AS.buildParts(st).warn.forEach(w => st.A.warn.push(w)); return st;
  };
  // ngang × cao × sâu, tính cả khi chuyển động
  AS.modelSize = st => {
    const m = st.m, b = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9], add = p => { for (let k = 0; k < 3; k++) { if (p[k] < b[2 * k]) b[2 * k] = p[k]; if (p[k] > b[2 * k + 1]) b[2 * k + 1] = p[k]; } };
    const list = m.rig || (m.parts || []).length ? AS.buildParts(st).list : []; list.forEach(o => { if (o.hide3d) return; const v = o.verts(), n = 6 * Math.max(1, Math.floor(v.length / 2400)); for (const kf of o.place ? [0, 60, 120, 180, 240, 300] : [0]) (o.place ? o.place(kf) : o.M).forEach(M => { for (let i = 0; i < v.length; i += n) add(AS.m4.ap(M, [v[i], v[i + 1], v[i + 2]])); }); });
    if (!m.rig && m.links.length) { const L = AS.layers(st), n = Math.max(1, AS.arr(m).n), z = (n - 1) * AS.arrPitch(st) / 2; L.frames.forEach(w => w.forEach(P => P.forEach(p => { add([p[0], p[1], -z]); add([p[0], p[1], z + L.thick]); }))); } return b[0] > b[1] ? [0, 0, 0] : [b[1] - b[0], b[3] - b[2], b[5] - b[4]];
  };

  // ---------- soi lỗi ----------
  const plain = t => t.replace(/[-\d.,]+/g, '#'), pd = (p, a, b) => { const x = b[0] - a[0], y = b[1] - a[1], l = x * x + y * y, t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / l)) : 0; return Math.hypot(p[0] - a[0] - t * x, p[1] - a[1] - t * y); };
  const ringGap = (H, P, cap) => { let d = cap; const near = (A, B) => { for (const p of A) for (let i = 0, j = B.length - 1; i < B.length; j = i++) { const a = B[j], b = B[i]; if (Math.min(a[0], b[0]) > p[0] + d || Math.max(a[0], b[0]) < p[0] - d || Math.min(a[1], b[1]) > p[1] + d || Math.max(a[1], b[1]) < p[1] - d) continue; d = Math.min(d, pd(p, a, b)); } }; near(H, P); near(P, H); return d; };
  // gỗ còn lại quanh mỗi lỗ: { tên miếng: mm }
  function walls(st) {
    const out = {}, put = (n, v) => { if (out[n] == null || v < out[n]) out[n] = v; }, seen = new Set();
    AS.cutParts(st).parts.forEach(p => { if (p.fabric || seen.has(p.name)) return; seen.add(p.name); const O = p.solid || p.poly, H = p.holes.map(h => AS.circlePts(h.p[0], h.p[1], h.d / 2, 24)).concat(p.slotPts || []); H.forEach((h, i) => { put(p.name, AS.inPoly(O, h[0][0], h[0][1]) ? ringGap(h, O, 6) : 0); for (let j = 0; j < i; j++) put(p.name, AS.inPoly(H[j], h[0][0], h[0][1]) || AS.inPoly(h, H[j][0][0], H[j][0][1]) ? 0 : ringGap(h, H[j], 6)); }); }); return out;
  }
  const step = st => (st.m.array && st.m.array.n > 1 ? 45 : 10);      // độ, lần soi cuối
  function look(st, fast) { const c = AS.clash(st, fast ? 90 : step(st)); return { warn: st.A.warn.concat(AS.cutParts(st).warn), clash: c, miss: c.miss, wall: walls(st) }; }
  const cache = new WeakMap();
  // lỗi mới so với mô hình gốc
  function issues(st, base, fast) {
    const L = look(st, fast), old = new Set(base.warn.map(plain)), oc = {}, I = []; base.clash.forEach(c => oc[c.pair] = c.depth); const om = new Set(base.miss);
    L.warn.filter(w => !old.has(plain(w))).forEach(w => I.push({ kind: 'warn', text: w })); L.clash.filter(c => c.depth > (oc[c.pair] || 0) + .3).forEach(c => I.push({ kind: 'clash', text: `${c.pair.replace(' × ', ' cắn vào ')} ${AS.fmt(c.depth)} mm.`, pair: c.pair })); L.miss.filter(x => !om.has(x)).forEach(x => I.push({ kind: 'miss', text: 'Lỗ không còn trục xuyên qua: ' + x }));
    Object.entries(L.wall).forEach(([n, w]) => { const b = base.wall[n]; if (w < 1.4 && !(b != null && w >= b - .05)) I.push({ kind: 'wall', text: `${n}: gỗ quanh lỗ chỉ còn ${AS.fmt(w)} mm.`, part: n }); }); return I;
  }

  // ---------- co theo loại ----------
  const LADDER = ['M8', 'M6', 'M5', 'M4', 'M3'], BEAR = ['b608', 'b698', 'b606', 'b688', 'b625', 'b623'], smaller = (hw, n) => { for (const L of [LADDER, BEAR]) { const i = L.indexOf(hw); if (i >= 0) return L[Math.min(L.length - 1, i + n)]; } return hw; };
  function planar(m, k, down, thin) {
    const S = p => [r2(p[0] * k), r2(p[1] * k)]; m.joints.forEach(j => { j.x = +(j.x * k).toFixed(4); j.y = +(j.y * k).toFixed(4); if (down) { const h = smaller(j.hw, down); if (h !== j.hw) { j.hw = h; j.hole = j.env = null; } } });
    m.links.forEach(l => { const holes = l.joints.map(id => AS.J(m, id)).filter(j => j && j.hw !== 'none' && j.hw !== 'ecc').map(j => AS.holeD(m, j)); l.width = r2(Math.max(l.width * k, Math.min(l.width, Math.max(0, ...holes) + 2 * (thin ? Math.min(2, m.settings.wall) : m.settings.wall)))); if (l.shape) l.shape = l.shape.map(S); if (l.gear) l.gear.module = +(l.gear.module * k).toFixed(4); if (l.cam) { const c = l.cam; c.rb = +(c.rb * k).toFixed(4); c.rr = +(c.rr * k).toFixed(4); if (c.h != null) c.h = +(c.h * k).toFixed(4); c.segs = c.segs.map(s => [s[0], +(s[1] * k).toFixed(4), ...s.slice(2)]); } });
    m.arts.forEach(a => { a.x *= k; a.y *= k; a.w *= k; }); if (m.ref) ['traces', 'tr'].forEach(q => Object.values(m.ref[q] || {}).forEach(P => Array.isArray(P) && P.forEach(p => { if (p && p.x != null) { p.x *= k; p.y *= k; } })));
    const A = m.array; if (A && A.n > 2) { const n = Math.max(3, Math.round((A.n - 1) * k) + 1); if (n !== A.n) { A.phase = r2(A.phase * (A.n - 1) / (n - 1)); A.n = n; } if (A.dz) A.dz = r2(A.dz); } (m.parts || []).forEach(q => { if (q.type === 'khung' && q.p && q.p.w) q.p.w = r2(q.p.w * k); });
  }
  function cam(m, k) { const R = m.rig, B = R.box; R.items.forEach(i => { ['x', 'h', 'rb', 'post', 'size'].forEach(q => i[q] = r2(i[q] * k)); i.post = Math.max(4, i.post); }); ['w', 'd', 'h'].forEach(q => { if (B[q]) B[q] = Math.ceil(B[q] * k); }); }
  function crankRig(m, k) {
    const R = m.rig, B = R.body; R.k = +((R.k || 1) * k).toFixed(4); ['r', 'L', 'gy', 'gz', 'w'].forEach(q => B[q] = +(B[q] * k).toFixed(2)); R.chain.forEach(c => { ['len', 'hook', 'r', 'hz'].concat(k > 1 ? ['x'] : []).forEach(q => { if (c[q] != null) c[q] = +(c[q] * k).toFixed(2); }); }); ['w', 'd', 'h'].forEach(q => R.box[q] = Math.ceil(R.box[q] * k)); R.hs = Math.ceil(R.hs * k);
    R.gear.m = Math.max(1, Math.min(R.gear.m, Math.round(R.gear.m * k * 20) / 20)); if (k > 1) R.gear.m = Math.round(m.rig.gear.m * Math.min(k, 2) * 20) / 20;
  }
  // nhịp gốc: góc từng bản lề và độ chúc của thân, 24 tư thế
  const TH = Array.from({ length: 24 }, (_, i) => i * 15), curves = R => { const L = AS.rigLens(R), F = TH.map(t => AS.rigPose(R, t, L)); return { ang: R.chain.map((_, k) => F.map(f => f.ang[k])), pitch: F.map(f => f.pitch), ok: F.every(f => f.ok) }; }, span = v => Math.max(...v) - Math.min(...v);
  // tìm lại bán kính, pha, góc nghỉ, chỗ móc sao cho nhịp gần gốc nhất mà má khuỷu vẫn đủ gỗ
  function refit(m, C0, ratio) {
    const R = m.rig, B = R.body, lz = m.settings.make !== 'in3d', dm = (lz ? AS.rigMinThrow(R) : 0) + .25, yz = c => [c.r * Math.sin(AS.rad(c.ph)), c.r * Math.cos(AS.rad(c.ph))]; if (B.r < dm) { B.gy = +Math.min(B.L - 24, B.gy * dm / B.r).toFixed(1); B.r = +dm.toFixed(2); }
    const wd = c => { let p = [0, 0], e = 0; c.forEach(q => { const v = yz(q), d = Math.hypot(v[0] - p[0], v[1] - p[1]); if (d < dm) e += (dm - d) ** 2 * 400; p = v; }); return e; }; const r0 = R.chain.map(c => c.r), h0 = R.chain.map(c => c.hook);
    // tai móc rộng 11,4 mm theo chiều dọc thân: chỗ móc phải còn đủ bề ngang cánh, và tai nằm giữa phần gỗ đó
    const Wg = lz && AS.rigWing(R), half = 1.5 * m.settings.sheet + AS.rigEarGap(R) + 2.2, hz0 = R.chain.map(c => c.hz || 0), seat = () => { let e = 0, x = B.w; R.chain.forEach((c, i) => { if (Wg) { const a = Wg(x + c.hook - 3), b = Wg(x + c.hook + 3), lo = Math.max(a[0], b[0]) + half, hi = Math.min(a[1], b[1]) - half; if (lo > hi) { e += ((lo - hi) / 2 + .2) ** 2 * 300; c.hz = (lo + hi) / 2; } else c.hz = Math.max(lo, Math.min(hi, hz0[i])); } x += c.len; }); return e; };
    const cost = () => { const e0 = seat(), C = curves(R); if (!C.ok) return 1e7; let e = wd(R.chain) + e0; C.ang.forEach((v, i) => v.forEach((a, j) => e += (a - C0.ang[i][j]) ** 2)); R.chain.forEach((c, i) => { const hi = Math.max(ratio[i] * c.len, .72 * c.len), lo = 11; if (c.hook > hi) e += (c.hook - hi) ** 2 * 200; if (c.hook < lo) e += (lo - c.hook) ** 2 * 200; e += (c.r - r0[i]) ** 2 * .05 + (c.hook - h0[i]) ** 2 * .01; }); return e; };
    let seed = 7, best = cost(), s = 4; if (best > .5) for (let n = 0; n < 7000; n++) { const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, c = R.chain[Math.floor(rnd() * R.chain.length)], q = ['r', 'ph', 'rest', 'hook'][Math.floor(rnd() * 4)], o = c[q]; c[q] += (rnd() - .5) * s * (q === 'ph' ? 5 : 1); if (q === 'r' && c.r < 1) { c[q] = o; continue; } const e = cost(); if (e < best) best = e; else { c[q] = o; s = Math.max(.04, s * .9994); } }
    seat(); R.chain.forEach(c => { if (c.hz != null) c.hz = r2(c.hz); c.r = r2(c.r); c.hook = r2(c.hook); c.ph = r2(AS.mod(c.ph, 360)); c.rest = r2(c.rest); });
  }
  // hộp, bánh răng, chiều cao trục cho vừa motor
  function house(m) {
    const R = m.rig, t = m.settings.sheet, M = AS.MOTORS[R.motor] || AS.MOTORS.n20, g = R.gear, rm = Math.max(R.body.r, ...R.chain.map(c => c.r)), MR = (M.d || Math.hypot(M.w, M.h)) / 2; R.hs = Math.max(R.hs, Math.ceil(rm + AS.rigWebR(R) + 1.5));
    const need = R.hs + t + MR + .6, z = Math.ceil(2 * need / g.m - g.z1); g.z2 = Math.max(24, z + z % 2);      // số răng chẵn thì răng mới cài đúng vào bánh motor
     const C = g.m * (g.z1 + g.z2) / 2; R.box.h = Math.max(R.box.h, Math.ceil(C + MR - R.hs + t + 1.5)); R.box.d = Math.max(R.box.d, Math.ceil(2 * (R.body.r + Math.abs(R.body.gz || 0) + R.d + 16 + 2 * t + .8) - .01));      // trụ dẫn phải đứng lọt trong hộp
  }
  function repair(m, I) {                          // nới đúng chỗ đang vướng; trả về có sửa được gì không
    let did = false; const has = re => I.some(i => re.test(i.text)), R = m.rig;
    if (R && R.kind === 'cam') {
      R.items.forEach((it, i) => { const n = new RegExp(`Cam ${i + 1}\\b`); if (I.some(x => (n.test(x.text) && /bán kính gốc|dốc nhất|cắt lẹm/.test(x.text)) || (x.kind === 'wall' && x.part === `Cam ${i + 1}`))) { it.rb = r2(it.rb + 1); did = true; } if (I.some(x => new RegExp(`Hình ${i + 1}\\b`).test(x.text))) { it.size = r2(it.size + 3); did = true; } });
      if (has(/đứng quá sát/) || I.some(x => x.kind === 'clash' && /Má dẫn|Cam|Thanh/.test(x.text))) { R.items.forEach(i => i.x = r2(i.x * 1.08)); did = true; } if (has(/chạm vách|Hộp|Kệ/)) { if (R.box.w) R.box.w += 4; else R.box.w = Math.ceil(2 * Math.max(...R.items.map(i => Math.abs(i.x))) + 74); did = true; } return did;
    }
    if (R) { const b = R.box; if (has(/Trục khuỷu quẹt|Tai canh pha/)) { R.hs++; house(m); did = true; } if (has(/chạm đáy hộp/)) { b.h += 2; did = true; } if (has(/chạm mặt trên|chạm nắp/)) { R.gear.z2 += 2; house(m); did = true; } if (has(/dài hơn lòng hộp/)) { b.w += 4; did = true; } if (I.some(i => /Hộp|Trụ dẫn|gá motor|N20|GA25|JGB|28BYJ|TT/.test(i.text) && i.kind !== 'warn')) { b.d += 4; b.w += 2; did = true; }
      if (I.some(i => i.kind === 'clash' && /Tay dẫn/.test(i.text))) { R.body.gy = r2(R.body.gy + 3); did = true; } }
    return did;
  }

  const base0 = m => { let b = cache.get(m); if (!b) { const st = AS.evalModel(clone(m)); b = Object.assign(look(st), { size: AS.modelSize(st), st }); if (m.rig && !m.rig.kind) { b.cur = curves(st.m.rig); b.ratio = st.m.rig.chain.map(c => c.hook / c.len); } cache.set(m, b); } return b; };
  /* m0 → { ok, m, issues, notes, size, size0 } ; sheet: bề dày ván mới (bỏ trống = giữ) */
  AS.scaleModel = function (m0, k, sheet) {
    const b = base0(m0), rig = m0.rig && !m0.rig.kind, tries = m0.rig ? [[0, 0]] : [[0, 0], [0, 1], [1, 0], [1, 1], [2, 1], [3, 1]]; let last = null;
    for (const [down, thin] of tries) {
      const m = clone(m0), notes = []; m.nest = null; if (sheet) m.settings.sheet = sheet;
      if (rig) { crankRig(m, k); AS.rigSim(m); if (m.rig.wood) { const w = 3 * Math.min(1, Math.max(k, 2 / 3)); m.rig.pw = +Math.max(2, Math.min(m0.rig.pw || 3, (m0.rig.pw || 3) * Math.min(1, w / 3))).toFixed(2); AS.rigSim(m); } else if (k < 1 && m.settings.make !== 'in3d') { m.rig.d = Math.max(3, Math.round(m.rig.d * k)); AS.rigSim(m); } refit(m, b.cur, b.ratio); house(m); } else if (m.rig) cam(m, k); else planar(m, k, down, thin);
      let st, I, low = 1e9, stuck = 0; for (let n = 0; n < 16; n++) { st = AS.evalModel(m); I = issues(st, b, true); if (!I.length) I = issues(st, b); const bad = I.length + I.reduce((a, i) => a + (parseFloat((/([\d.]+) mm\./.exec(i.text) || [])[1]) || 0) * .01, 0); if (bad < low - 1e-3) { low = bad; stuck = 0; } else if (++stuck > 3) break; if (!I.length || !repair(m, I)) break; }
      if (rig) { const c = curves(st.m.rig); c.ang.forEach((v, i) => { const a = span(b.cur.ang[i]), z = span(v); if (Math.abs(a - z) > 1) notes.push(`Đoạn cánh ${i + 1} vỗ ${AS.fmt(z, 0)}° (gốc ${AS.fmt(a, 0)}°).`); if (z < a * .65) I.push({ kind: 'motion', text: `Đoạn cánh ${i + 1} chỉ còn vỗ ${AS.fmt(z, 0)}° so với ${AS.fmt(a, 0)}° ở bản gốc.` }); }); const rm = Math.sqrt(c.ang.reduce((s, v, i) => s + v.reduce((q, a, j) => q + (a - b.cur.ang[i][j]) ** 2, 0), 0) / (24 * c.ang.length)); notes.unshift(rm < 1 ? 'Nhịp cánh giữ như bản gốc.' : `Nhịp cánh lệch trung bình ${AS.fmt(rm)}° so với bản gốc.`); const g0 = m0.rig.gear, g = m.rig.gear; if (g.z2 !== g0.z2 || g.m !== g0.m) notes.push(`Bánh răng đổi thành ${g.z1}:${g.z2}, mô-đun ${AS.fmt(g.m, 2)}. Muốn trục khuỷu quay như cũ thì motor quay ${AS.fmt(m.settings.rpm * g.z2 / g.z1, 0)} vòng/phút.`); if (m.rig.wood && m.rig.pw !== (m0.rig.pw || 3)) notes.push(`Nan chốt khuỷu nhỏ lại, rộng ${AS.fmt(2 * m.rig.pw)} mm.`); if (!m.rig.wood && m.rig.d !== m0.rig.d) notes.push(`Ty trục khuỷu đổi thành Ø${m.rig.d}.`); const bk = m.rig.box, b0 = m0.rig.box; if (['w', 'd', 'h'].some(q => bk[q] > b0[q] * k + 2)) notes.push('Hộp co ít hơn thân vì phải chứa motor.'); }
      else if (m.rig) { m.rig.items.forEach((it, i) => { const o = m0.rig.items[i]; if (it.rb > o.rb * k + .6) notes.push(`Cam ${i + 1}: bán kính gốc giữ ${AS.fmt(it.rb)} mm để còn chỗ cho trục.`); if (it.size > o.size * k + .6) notes.push(`Hình ${i + 1} cao ${AS.fmt(it.size, 0)} mm để còn chỗ cài thanh.`); }); if (m.rig.items.some((it, i) => Math.abs(it.x) > Math.abs(m0.rig.items[i].x) * k + .6)) notes.push('Các cam được dãn ra cho khỏi chạm nhau.'); m.rig.items.forEach((it, i) => { if (it.size > m0.rig.items[i].size * k * 1.4) I.push({ kind: 'shape', text: `Hình ${i + 1} không nhỏ hơn được nữa (cần cao ít nhất ${AS.fmt(it.size, 0)} mm để cài vào thanh).` }); if (it.h < 5 && it.h < m0.rig.items[i].h) I.push({ kind: 'motion', text: `Cam ${i + 1} chỉ còn nâng ${AS.fmt(it.h)} mm, gần như không thấy chuyển động.` }); }); notes.push('Nhịp lên xuống giữ như bản gốc.'); }
      else { if (b.st.sim.full && !st.sim.full) I.push({ kind: 'motion', text: 'Tay quay không còn quay hết vòng.' }); notes.push('Góc chuyển động giữ y như bản gốc.'); if (down) { const h = m.joints.filter((j, i) => j.hw !== m0.joints[i].hw), n = {}; h.forEach(j => { n[(AS.HW[m0.joints.find(q => q.id === j.id).hw] || {}).label + ' → ' + AS.HW[j.hw].label] = 1; }); Object.keys(n).forEach(x => notes.push('Phần cứng nhỏ hơn: ' + x + '.')); if (last && !h.length) break; } if (thin) notes.push('Gỗ quanh lỗ của các khâu nhỏ mỏng hơn, còn khoảng 2 mm.'); if (m.array && m0.array && m.array.n !== m0.array.n) notes.push(`Số lát từ ${m0.array.n} còn ${m.array.n}, vẫn đủ một sóng.`); const gm = m.links.filter(l => l.gear).map(l => l.gear.module); if (gm.length && Math.min(...gm) < .95) I.push({ kind: 'gear', text: `Răng bánh răng quá nhỏ để cắt laser (mô-đun ${AS.fmt(Math.min(...gm), 2)}, cần ≥ 0,95).` }); }
      const big = AS.cutParts(st).parts.filter(p => { if (p.fabric) return false; const o = AS.nestOpt(m), a = Math.min(p.w, p.h), z = Math.max(p.w, p.h); return a > Math.min(o.W, o.H) - 2 * o.edge || z > Math.hypot(o.W, o.H) - 2 * o.edge; }); if (big.length) I.push({ kind: 'big', text: `${big[0].name} lớn hơn tấm ván ${m.settings.bed.join(' × ')}.` });
      const r = { ok: !I.length, m, k, issues: I, notes, size: AS.modelSize(st), size0: b.size }; if (r.ok) return r; if (!last || I.length < last.issues.length) last = r; if (!I.some(i => /lỗ|trục|Chốt|chạm|cắn|hở/i.test(i.text))) break;
    }
    return last;
  };
  // cỡ nhỏ nhất còn chạy được: chia đôi khoảng; gọi từng bước để giao diện không đứng
  AS.minScale = function (m0, sheet) { let lo = .3, hi = 1, n = 0, good = null; return { step() { const k = [.3, .6][n++] || (lo + hi) / 2, r = AS.scaleModel(m0, +k.toFixed(3), sheet); if (r.ok) { hi = k; good = r; } else lo = k; this.k = hi; this.r = good; return n >= 8 || hi - lo < .015; }, k: 1, r: null }; };
})();
