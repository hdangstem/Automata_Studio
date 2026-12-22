'use strict';
// THƯ VIỆN BỘ PHẬN dùng lại cho mọi dự án: đế, khung, gá motor, khoá trục, bạc chêm, hộp...
// Dự án chỉ lưu m.parts = [{ id, type, p: {tham số khác mặc định} }]; hình được dựng lại từ cơ cấu mỗi lần, nên sửa cơ cấu thì bộ phận tự theo.
// Thêm loại mới: AS.PARTS.ten = { label, desc, for: ['phang','rig'], order, params: {khoá: [nhãn, mặc định, đơn vị | {giá trị: nhãn}]}, build(ctx, p) }
// build trả về các chi tiết: { name, make: 'cut'|'print'|'buy', pts, holes, t | mesh, M: [ma trận...] | place(kf), color, note }
(function () {
  const AS = window.AS, X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], nZ = [0, 0, -1];
  const WOOD = [.83, .7, .5], DARK = [.36, .25, .17], METAL = [.72, .75, .79], PRINT = [.95, .74, .2], MOTOR = [.32, .36, .42];

  // Motor phổ biến. off = trục lệch xuống khỏi tâm thân; holes: lỗ vít quanh tâm thân [x,y,Ø]
  AS.MOTORS = {
    n20: { label: 'N20 hộp số kim loại (trục D 3 mm)', w: 12, h: 10, len: 25, shaft: 3, sl: 10, off: 0, boss: 4.5, holes: [[-4.5, 0, 1.8], [4.5, 0, 1.8]], screw: 'M1.6×5' },
    ga25: { label: 'GA25-370 (Ø25, trục D 4 mm)', d: 25, len: 52, shaft: 4, sl: 10, off: 0, boss: 7.5, holes: [[-8.5, 0, 3.2], [8.5, 0, 3.2]], screw: 'M3×6' },
    tt: { label: 'TT vàng 1:48 (trục 5,4 mm hai mặt vát)', w: 22, h: 65, len: 18.8, shaft: 5.4, flat: 1.85, two: true, sl: 9, off: -21.5, boss: 5.8, holes: [[0, -11, 3.8]], screw: 'M3 dài hoặc dây rút (lỗ Ø3,8 là chốt định vị); đo lại trên motor thật' },
    b48: { label: '28BYJ-48 (Ø28, trục 5 mm lệch 8)', d: 28, len: 19, shaft: 5, flat: 1.5, two: true, sl: 9, off: 8, boss: 9.5, holes: [[-17.5, 0, 4.2], [17.5, 0, 4.2]], screw: 'M4×10 + đai ốc' },
    jgb37: { label: 'JGB37 (Ø37, trục D 6 mm lệch 7)', d: 37, len: 50, shaft: 6, sl: 14, off: 7, boss: 12.5, holes: [0, 1, 2, 3, 4, 5].map(k => { const a = AS.rad(60 * k); return [+(15.5 * Math.cos(a)).toFixed(3), +(15.5 * Math.sin(a)).toFixed(3), 3.2]; }), screw: 'M3×6' },
  };
  const motorMesh = M => [].concat(M.d ? AS.rodMesh([0, 0, -M.len], [0, 0, 0], M.d / 2, M.d / 2, 28) : AS.moveMesh(AS.boxMesh(M.w, M.h, M.len), AS.m4.tr(0, 0, -M.len / 2)), AS.rodMesh([0, M.off, 0], [0, M.off, M.sl], M.shaft / 2));

  // tấm đứng có chân ghép vào đế: bao các vòng tròn + chân rộng w tại y = yb, 2 ngàm xuyên đế
  function standing(ctx, circles, w, z, xc) {
    const t = ctx.t, yb = ctx.yb, x0 = xc - w / 2, x1 = xc + w / 2, P = AS.capsule([...circles.map(c => [c[0], c[1]]), [x0, yb], [x1, yb]], [...circles.map(c => c[2]), 0, 0], 40).filter((p, i, A) => { const q = A[(i + A.length - 1) % A.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-6; });
    const tw = Math.min(16, w / 4), cs = [xc - w * .3, xc + w * .3], o = [];
    P.forEach((p, i) => { o.push(p); const q = P[(i + 1) % P.length]; if (Math.abs(p[1] - yb) < 1e-6 && Math.abs(q[1] - yb) < 1e-6 && Math.abs(p[0] - x0) < 1e-6 && Math.abs(q[0] - x1) < 1e-6) cs.forEach(c => o.push([c - tw / 2, yb], [c - tw / 2, yb - ctx.tBase], [c + tw / 2, yb - ctx.tBase], [c + tw / 2, yb])); });
    cs.forEach(c => ctx.tabs.push({ x: c, z: z + t / 2, w: tw, d: t })); return o;
  }

  // trục nan cho cơ cấu phẳng: vòng đệm ngoài mỗi mặt khung, khấc O-ring ngoài vòng đệm và sát mặt ngoài tay quay nếu đủ chỗ
  function stripShaft(ctx, ring) {
    const S = AS.SHAFT, t = ctx.t, h = ctx.shaft, m = ctx.m, dg = AS.shaftDiag(t), nl = S.nl; ctx.key = { w: S.w, t, od: dg, gap: t + .6 + (ring ? nl + .4 : .4) }; if (ring) AS.oringCheck(t).forEach(w => ctx.warn.push(w));
    const own = ctx.L.items.filter(it => it.link.joints.includes(h.id)).map(it => it.slot), zt = ctx.z0 + (Math.max(...own, 0) + 1) * t, zb = -ctx.z0 + Math.min(...own, 0) * t, hasF = (m.parts || []).some(q => q.type === 'khung'), F = hasF && ctx.sides.includes('F'), B = hasF, seats = [], disc = [];
    if (B) { disc.push(ctx.zB - 2 * t - .3); seats.push([ctx.zB - 2 * t - .3 - nl, ctx.zB - 2 * t - .3]); } if (F) { disc.push(ctx.zF + t + .3); seats.push([ctx.zF + 2 * t + .3, ctx.zF + 2 * t + .3 + nl]); }
    if (!F || ctx.zF - zt > nl + .2) seats.push([zt, zt + nl]); if (!B || zb - ctx.zB > nl + .2) seats.push([zb - nl, zb]);
    const spin = ctx.spin = kf => { const T = AS.bodyMatrix(ctx.sim, ctx.sim.C.bIndex.get(m.driver.link), AS.sliceFrame(m, ctx.sim, kf, 0)), l = Math.hypot(T[0], T[1]); return [T[0] / l, T[1] / l, 0]; };
    ctx.after = [() => { let a = Math.min(...seats.map(q => q[0]), zb), b = Math.max(...seats.map(q => q[1]), zt); const pad = ring ? S.end : .2; if (!ring) { a = Math.min(...disc, zb); b = Math.max(...disc.map(z => z + t), zt); } a -= pad; b += pad; if (ctx.shaftEnd != null) { if (ctx.shaftEnd < 0) a = ctx.shaftEnd; else b = ctx.shaftEnd; }
      const o = [{ name: 'Trục nan', make: 'cut', shaft: true, pts: AS.shaftStrip(b - a, ring ? seats.map(q => [q[0] - a, q[1] - a]) : []), holes: [], t, color: [.62, .44, .26], qty: 1, place: kf => { const u = spin(kf), v = [-u[1], u[0], 0]; return [AS.m4.basis(Z, u, v, [h.x - v[0] * t / 2, h.y - v[1] * t / 2, a])]; }, note: 'vân gỗ chạy dọc theo nan' + (ring ? '; khấc để O-ring nằm vào' : '') }];
      if (disc.length) o.push({ name: 'Vòng đệm trục', make: 'cut', pts: AS.circlePts(0, 0, 7, 36), holes: [AS.lockHole(t)], need: [[0, 0, 2.6]], t, color: PRINT, qty: disc.length, place: kf => { const u = spin(kf), v = [-u[1], u[0], 0]; return disc.map(z => AS.m4.basis(u, v, Z, [h.x, h.y, z])); }, note: ring ? 'nằm giữa khung và O-ring, O-ring một mình sẽ chui lọt lỗ khung' : 'dán vào trục, chừa khe 0,3 mm với khung' });
      if (ring) o.push(AS.oringPart(seats.length, () => seats.map(q => AS.m4.tr(h.x, h.y, (q[0] + q[1]) / 2)))); return o; }];
    return [];
  }

  AS.PARTS = {
    khoa: { label: 'Trục có khoá: lục giác, vuông, nan ván', order: 1, for: ['phang'], desc: 'Đục sẵn lỗ lục giác hoặc vuông trên đĩa và tay quay: lắp vào là đúng góc lệch pha, không trượt. Nan ván thì cắt laser luôn, giữ bằng keo hoặc O-ring.',
      params: { hinh: ['Hình trục', 'lucgiac', { lucgiac: 'Lục giác (mua)', vuong: 'Vuông (mua)', nan: 'Nan ván 3,7 mm (cắt laser)' }], giu: ['Nan ván giữ bằng', 'keo', { keo: 'Vòng đệm dán keo', oring: 'Vòng đệm + O-ring, tháo được' }], s: ['Bề rộng giữa 2 mặt', 5, 'mm (lục giác, vuông)'], ho: ['Độ hở lỗ', 0.15, 'mm'] },
      build(ctx, p) {
        if (!ctx.shaft) return []; if (p.hinh === 'nan') return stripShaft(ctx, p.giu === 'oring'); const n = p.hinh === 'vuong' ? 4 : 6, od = Math.ceil(p.s / Math.cos(Math.PI / n) + 5); ctx.key = { n, s: p.s, ho: p.ho, od };
        const h = ctx.shaft, L = ctx.t + 2, mesh = AS.plateMesh(AS.circlePts(0, 0, od / 2, 40), [AS.ngon(0, 0, p.s + 2 * p.ho, n, 0)], L).concat(AS.moveMesh(AS.plateMesh(AS.circlePts(0, 0, od / 2 + 2, 40), [AS.ngon(0, 0, p.s + 2 * p.ho, n, 0)], 1), AS.m4.tr(0, 0, -1)));
        if (ctx.lz) { const hx = AS.ngon(0, 0, p.s + 2 * p.ho, n, 0), F = q => q === 'F', nB = Math.ceil((ctx.t + .5) / ctx.t);       // vành + lõi, dán chồng
          return [{ name: 'Bạc trục: lõi', make: 'cut', pts: AS.circlePts(0, 0, od / 2, 40), holes: [hx], t: ctx.t, color: PRINT, M: ctx.sides.map(q => AS.m4.tr(h.x, h.y, F(q) ? ctx.zF : ctx.zB - ctx.t)), note: 'nằm trong lỗ khung' },
            { name: 'Bạc trục: vành chặn', make: 'cut', pts: AS.circlePts(0, 0, od / 2 + 3, 40), holes: [hx], t: ctx.t, color: PRINT, M: ctx.sides.map(q => AS.m4.tr(h.x, h.y, F(q) ? ctx.zF + ctx.t + .2 : ctx.zB - 2 * ctx.t - .2)), note: 'dán vào lõi, phía ngoài khung' }]; }
        return [{ name: 'Bạc trục', make: 'print', mesh, color: PRINT, M: ctx.sides.map(q => q === 'F' ? AS.m4.tr(h.x, h.y, ctx.zF) : AS.m4.basis(X, [0, -1, 0], nZ, [h.x, h.y, ctx.zB])), note: 'xoay trong lỗ khung' }];
      } },
    khung: { label: 'Khung đỡ', order: 2, for: ['phang'], desc: 'Tấm đứng mang mọi trục đất, có chân ghép vào đế.',
      params: { mat: ['Số mặt', 'tudong', { tudong: 'Tự động', sau: 'Mặt sau', haimat: 'Hai mặt' }], w: ['Bề rộng chân', 0, 'mm (0 = tự tính)'] },
      build(ctx, p) {
        const m = ctx.m, gs = ctx.grounds; if (!gs.length) return []; const xs = gs.map(j => j.x), xc = (Math.min(...xs) + Math.max(...xs)) / 2, H = Math.max(...gs.map(j => j.y)) - ctx.yb;
        const w = ctx.frameW = p.w || Math.max(60, Math.max(...xs) - Math.min(...xs) + 24, .45 * H), sides = ctx.sides;
        const holes = gs.map(j => AS.circlePts(j.x, j.y, (ctx.key && ctx.shaft && j.id === ctx.shaft.id ? ctx.key.od + (ctx.key.w ? 1 : 2) * m.settings.fitFree : AS.holeD(m, j)) / 2)), circ = gs.map((j, i) => [j.x, j.y, Math.max(...holes[i].map(q => Math.hypot(q[0] - j.x, q[1] - j.y))) + m.settings.wall + 2]);
        return sides.map(s => { const z = s === 'B' ? ctx.zB - ctx.t : ctx.zF; return { name: s === 'B' ? 'Khung sau' : 'Khung trước', make: 'cut', pts: standing(ctx, circ, w, z, xc), holes, t: ctx.t, color: WOOD, M: [AS.m4.tr(0, 0, z)] }; });
      } },
    motor: { label: 'Gá motor', order: 3, for: ['phang'], desc: 'Tấm gá đúng lỗ vít của motor, đứng trên đế, thẳng trục; kèm khớp nối in 3D.',
      params: { loai: ['Motor', 'ga25', Object.fromEntries(Object.entries(AS.MOTORS).map(([k, v]) => [k, v.label]))], noi: ['Khoảng cho khớp nối', 18, 'mm'] },
      build(ctx, p) {
        const h = ctx.shaft, M = AS.MOTORS[p.loai] || AS.MOTORS.ga25; if (!h) return [];
        const s = ctx.L.side[h.id] === 'trước' && ctx.n === 1 ? 1 : -1, zGap = ctx.key && ctx.key.w ? ctx.key.gap : ctx.lz && ctx.key ? ctx.t + 1 : 0, R = (M.d || Math.hypot(M.w, M.h)) / 2, cy = h.y - M.off, face = s < 0 ? ctx.zB - ctx.t - p.noi - zGap : ctx.zF + ctx.t + p.noi + zGap;   // mặt tấm gá phía cơ cấu
        const z = s < 0 ? face - ctx.t : face, hs = M.holes.map(q => AS.circlePts(h.x + q[0], cy + q[1], q[2] / 2, 20)), far = Math.max(R, ...M.holes.map(q => Math.hypot(q[0], q[1]) + q[2] / 2 + 3)) + 2;
        const pts = standing(ctx, [[h.x, cy, far]], Math.max(46, 2 * far), z, h.x), flip = s < 0 ? AS.m4.tr(h.x, cy, z) : AS.m4.basis([-1, 0, 0], Y, nZ, [h.x, cy, z + ctx.t]);
        const own = ctx.key ? (ctx.key.w ? ctx.key.od : ctx.key.s + 2 * ctx.key.ho) : h.d + .15, L = p.noi - 3, bore = (v, a, b) => AS.moveMesh(AS.plateMesh(AS.circlePts(0, 0, od / 2, 40), [v], b - a), AS.m4.tr(0, 0, a)), od = Math.max(own * 1.16, M.shaft) + 6;
        ctx.motorZ = s < 0 ? z - M.len : z + ctx.t + M.len; ctx.shaftEnd = s < 0 ? ctx.zB - ctx.t - p.noi / 2 : ctx.zF + ctx.t + p.noi / 2;
        const D = AS.motorBore(M, .1);
        const z0 = s < 0 ? face + 1.5 : face - 1.5;
        return [{ name: 'Tấm gá motor', make: 'cut', pts, holes: [AS.circlePts(h.x, h.y, M.boss / 2), ...hs], t: ctx.t, color: WOOD, M: [AS.m4.tr(0, 0, z)] },
          ...(ctx.lz ? [[D, 'phía motor'], [ctx.key ? AS.keyPoly(ctx.key, 0, 0, 0) : AS.circlePts(0, 0, own / 2, 32), 'phía trục']].map(([hv, nm], q) => { const nl = Math.max(2, Math.floor(L / 2 / ctx.t)); return { name: 'Khớp nối: ' + nm, make: 'cut', pts: AS.circlePts(0, 0, od / 2 + 2, 40), holes: [hv, AS.circlePts(0, od / 2 - 1.5, 1.5, 16), AS.circlePts(0, 1.5 - od / 2, 1.5, 16)], t: ctx.t, color: PRINT, M: Array.from({ length: nl }, (_, i) => (q * nl + i) * ctx.t).map(d => s < 0 ? AS.m4.tr(h.x, h.y, z0 + d) : AS.m4.basis([-1, 0, 0], Y, nZ, [h.x, h.y, z0 - d])), place: ctx.spin && (kf => { const u = ctx.spin(kf), R = AS.m4.mul(AS.m4.basis(u, [-u[1], u[0], 0], Z, [h.x, h.y, 0]), AS.m4.tr(-h.x, -h.y, 0)); return (Array.from({ length: nl }, (_, i) => (q * nl + i) * ctx.t).map(d => s < 0 ? AS.m4.tr(h.x, h.y, z0 + d) : AS.m4.basis([-1, 0, 0], Y, nZ, [h.x, h.y, z0 - d]))).map(q => AS.m4.mul(R, q)); }), note: 'xỏ 2 ty Ø3 qua các lỗ nhỏ rồi dán chồng' }; }) : []),
          !ctx.lz && { name: 'Khớp nối motor – trục', make: 'print', mesh: [...bore(D, 0, L / 2), ...bore(ctx.key ? AS.keyPoly(ctx.key, 0, 0, 0) : AS.circlePts(0, 0, own / 2, 32), L / 2, L)], color: PRINT, M: [s < 0 ? AS.m4.tr(h.x, h.y, z0) : AS.m4.basis([-1, 0, 0], Y, nZ, [h.x, h.y, z0])], note: ctx.key ? '' : 'trục tròn: khoan lỗ vít M3 để siết' },
          { name: M.label.replace(/ \(.*/, ''), make: 'buy', mesh: motorMesh(M), fit: 'Khớp nối', color: MOTOR, M: [flip], note: 'vít ' + M.screw + ' ×' + Math.min(M.holes.length, 3) }].filter(Boolean);
      } },
    bac: { label: 'Bạc chêm', order: 4, for: ['phang'], desc: 'Vòng đệm lấp chỗ trống trên chốt và trục để các khâu không xê dịch, không cạ nhau.',
      params: { day: ['Thành vòng', 2.5, 'mm'] },
      build(ctx, p) {
        const { m, L, n, pitch, z0, t } = ctx, out = {}, add = (d, pl) => { const k = d.toFixed(2); (out[k] = out[k] || { d, pl: [] }).pl.push(pl); };
        m.joints.forEach(j => {
          if (!(AS.pinD(m, j) > 0) || j.cam) return; const own = L.items.filter(it => it.link.joints.includes(j.id)).map(it => it.slot); if (!own.length) return;
          if (ctx.key && ctx.shaft && j.id === ctx.shaft.id) return;           // trục có khoá: đĩa tự giữ chỗ
          const used = new Set(own); if (j.slider) used.add(L.guide); const top = L.slots + (L.guide >= 0 ? 1 : 0); if (j.ground && L.guide >= 0) used.add(L.guide);
          const lo = j.ground ? 0 : Math.min(...used), hi = j.ground ? top - 1 : Math.max(...used), pd = AS.pinD(m, j) / 2 + p.day;
          for (let s = lo; s <= hi; s++) if (!used.has(s)) {
            if (L.items.some((it, i) => it.slot === s && L.frames.some((w, f) => { const q = L.framePos(j.id, f); return AS.inPoly(w[i], q.x, q.y) || w[i].some(v => Math.hypot(v[0] - q.x, v[1] - q.y) < pd); }))) continue;   // không đủ chỗ thì bỏ
            for (let i = 0; i < n; i++) add(AS.holeD(m, j), { j, i, z: z0 - i * pitch + s * t });
          }
        });
        return Object.values(out).map(o => ({ name: `Bạc chêm Ø${AS.fmt(o.d)}`, make: 'cut', pts: AS.circlePts(0, 0, o.d / 2 + p.day, 28), holes: [AS.circlePts(0, 0, o.d / 2, 24)], t: t * .92, color: [.9, .84, .7], qty: o.pl.length,
          place: kf => o.pl.map(q => { const fr = AS.sliceFrame(m, ctx.sim, kf, q.i), c = AS.jointPos(ctx.sim, fr, q.j.id); return AS.m4.tr(c.x, c.y, q.z); }) }));
      } },
    de: { label: 'Đế', order: 9, for: ['phang', 'rig'], desc: 'Tấm đế tự khoét rãnh cho mọi chân khung và gá motor đang có.',
      params: { le: ['Lề quanh', 14, 'mm'], bo: ['Bo góc', 10, 'mm'], day: ['Bề dày', 0, 'mm (0 = như ván)'], ten: ['Khắc chữ', '', 'chu'] },
      build(ctx, p) {
        const T = ctx.tabs, foot = ctx.foot || []; if (!T.length && !foot.length) return [];
        const xs = T.flatMap(q => [q.x - q.w / 2, q.x + q.w / 2]).concat(foot.map(q => q[0])), zs = T.flatMap(q => [q.z - q.d / 2, q.z + q.d / 2]).concat(foot.map(q => q[1])); if (ctx.motorZ != null) zs.push(ctx.motorZ);
        const x0 = Math.min(...xs) - p.le, x1 = Math.max(...xs) + p.le, z0 = Math.min(...zs) - p.le, z1 = Math.max(...zs) + p.le;     // toạ độ tấm: (x, -z)
        return [{ name: 'Đế', make: 'cut', pts: AS.rectPts(x0, -z1, x1, -z0, Math.min(p.bo, (x1 - x0) / 2 - 1, (z1 - z0) / 2 - 1)), holes: T.map(q => AS.rectPts(q.x - q.w / 2 - .05, -q.z - q.d / 2 - .05, q.x + q.w / 2 + .05, -q.z + q.d / 2 + .05)), t: ctx.tBase, color: DARK, M: [AS.m4.basis(X, nZ, Y, [0, ctx.yb - ctx.tBase, 0])], text: p.ten || '' }];
      } },
  };

  AS.partP = q => { const T = AS.PARTS[q.type], o = {}; for (const k in T.params) o[k] = q.p && q.p[k] != null ? q.p[k] : T.params[k][1]; return o; };
  AS.partKind = m => (m.rig ? 'rig' : 'phang');
  AS.addPart = (m, type, p) => { if (!AS.PARTS[type]) throw new Error('Không có bộ phận "' + type + '"'); m.parts = m.parts || []; let q = m.parts.find(x => x.type === type); if (!q) { q = { id: AS.uid('p'), type, p: {} }; m.parts.push(q); } Object.assign(q.p, p || {}); return q; };

  // dựng mọi bộ phận của dự án (có nhớ đệm theo lần mô phỏng)
  AS.buildParts = function (st) {
    if (st._pt && st._pt.key === st.simSeq) return st._pt.r;
    const m = st.m, s = m.settings, list = (m.parts || []).filter(q => AS.PARTS[q.type] && AS.PARTS[q.type].for.includes(AS.partKind(m))).sort((a, b) => AS.PARTS[a.type].order - AS.PARTS[b.type].order);
    const base = list.find(q => q.type === 'de'), t = s.sheet, ctx = { m, sim: st.sim, t, tBase: (base && AS.partP(base).day) || t, tabs: [], warn: [], lz: s.make !== 'in3d' }; let out = [];
    if (m.rig) out = AS.rigScene(st, ctx);
    else {
      const L = ctx.L = AS.layers(st), n = ctx.n = Math.max(1, AS.arr(m).n), pitch = ctx.pitch = AS.arrPitch(st); ctx.z0 = (n - 1) * pitch / 2; ctx.zF = ctx.z0 + L.thick + 1; ctx.zB = -ctx.z0 - 1;
      const fk = st.sim.static ? [0] : Array.from({ length: 36 }, (_, i) => (st.sim.full ? 0 : st.sim.lo) + Math.round((st.sim.full ? st.sim.N : st.sim.hi - st.sim.lo) * i / 36)); L.framePos = (id, f) => AS.jointPos(st.sim, AS.frameAt(st.sim, fk[f] || 0), id);
      let y0 = 1e9; L.frames.forEach(w => w.forEach(P => P.forEach(q => { if (q[1] < y0) y0 = q[1]; })));
      ctx.grounds = m.joints.filter(j => j.ground && AS.holeD(m, j) > 0); const h = m.driver && AS.J(m, m.driver.pivot); ctx.shaft = h ? { id: h.id, x: h.x, y: h.y, d: AS.pinD(m, h) } : null;
      const mp = list.find(q => q.type === 'motor'), M = mp && AS.MOTORS[AS.partP(mp).loai]; if (M && h) y0 = Math.min(y0, h.y - M.off - (M.d || M.h) / 2);
      const kh = list.find(q => q.type === 'khung'), mat = kh ? AS.partP(kh).mat : 'tudong';
      ctx.sides = mat === 'haimat' || mat === 'tudong' && (n > 1 || ctx.grounds.some(j => L.side[j.id] === 'trước')) ? ['B', 'F'] : ['B'];
      ctx.yb = Math.round(y0 - 6);
    }
    list.forEach(q => { try { AS.PARTS[q.type].build(ctx, AS.partP(q)).forEach(o => out.push(Object.assign(o, { part: q.id }))); } catch (e) { ctx.warn.push(`${AS.PARTS[q.type].label}: ${e.message}`); } });
    (ctx.after || []).forEach(f => out.push(...f().map(o => Object.assign(o, { part: (list.find(q => q.type === 'khoa') || {}).id }))));
    if (list.some(q => q.type === 'khung' || q.type === 'motor') && !base) ctx.warn.push('Khung hoặc gá motor chưa có đế: thêm bộ phận "Đế".');
    out.forEach(o => { o.qty = o.qty || (o.M ? o.M.length : 1); let v; o.verts = () => v || (v = o.mesh || AS.plateMesh(o.pts, o.holes || [], o.t)); });
    const r = { list: out, ctx, warn: ctx.warn }; st._pt = { key: st.simSeq, r }; return r;
  };

  // bảng vật tư: chi tiết in, mua, và ty/chốt tính từ cơ cấu
  AS.bom = function (st) {
    const m = st.m, B = AS.buildParts(st), rows = B.list.filter(o => o.make !== 'cut' && !o.hide).map(o => [o.make === 'print' ? 'In 3D' : o.make === 'bend' ? 'Uốn' : 'Mua', o.name, o.qty, o.note || '']);
    if (!m.rig) {
      const L = B.ctx.L, n = B.ctx.n, t = m.settings.sheet, len = {}; const put = (d, l, q, why) => { const k = d + '|' + Math.ceil(l); (len[k] = len[k] || [d, Math.ceil(l), 0, []])[2] += q; len[k][3].push(why); };
      m.joints.forEach(j => { const d = AS.pinD(m, j); if (!d) return; const own = L.items.filter(it => it.link.joints.includes(j.id)).map(it => it.slot); if (!own.length) return; if (j.slider) own.push(L.guide);
        if (j.ground && B.ctx.key && B.ctx.key.w && B.ctx.shaft.id === j.id) return; if (j.ground) put(d, B.ctx.zF - B.ctx.zB + 2 * t + 6 + (B.ctx.shaftEnd != null && B.ctx.shaft.id === j.id ? 12 : 0), 1, j.name); else put(d, (Math.max(...own) - Math.min(...own) + 1) * t + 2, n, j.name); });
      Object.values(len).forEach(([d, l, q, w]) => rows.push(['Mua', `Chốt / trục Ø${d} × ${l} mm`, q, w.join(', ') + (B.ctx.key && w.includes((AS.J(m, B.ctx.shaft.id) || {}).name) ? ` (trục motor: thay bằng thanh ${B.ctx.key.n === 4 ? 'vuông' : 'lục giác'} ${B.ctx.key.s} mm)` : '')]));
    }
    if (m.rig && !m.rig.kind && m.settings.make !== 'in3d') { const f = B.list.find(o => o.fabric), bb = f && [0, 1].map(k => Math.ceil(Math.max(...f.pts.map(p => p[k])) - Math.min(...f.pts.map(p => p[k]))));
      if (f) rows.push(['Mua', `Vải bản lề (dù, canvas mỏng) ${bb[0] + 20} × ${bb[1] + 20} mm`, 1, 'cắt theo tấm vải trong file laser']);
      if (m.rig.wood) rows.push(['Mua', 'Keo sữa dán gỗ', 1, 'mọi mối dán']); else rows.push(['Mua', 'Ty canh pha: thép thẳng Ø3 × 220', 1, 'xỏ qua lỗ nhỏ của mọi má khuỷu khi dán, khô thì RÚT RA'], ['Mua', 'Keo epoxy 5 phút + keo gỗ', 1, 'epoxy cho chốt, keo gỗ cho ván chồng lớp']); }
    return rows;
  };
})();
