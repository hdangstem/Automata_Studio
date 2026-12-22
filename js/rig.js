'use strict';
// CƠ CẤU KHÔNG GIAN "trục khuỷu nhiều khúc": một trục ngang (theo x) có nhiều khúc khuỷu lệch pha.
//  - khúc giữa đẩy ty thân trượt qua lỗ dẫn -> thân nhấp nhô và chúc ngửa
//  - mỗi khúc còn lại kéo một thanh thép tới một đoạn của "chuỗi bản lề" (cánh, vây, đuôi) -> sóng lan ra đầu mút
// Dùng lại cho chim, rồng, cá...: chỉ đổi m.rig (số đoạn, bán kính, pha, hình vỏ). Trục x = ngang, y = lên, z = về phía đầu.
(function () {
  const AS = window.AS, m4 = AS.m4, V = AS.V3, X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], nZ = [0, 0, -1];
  const MIR = v => { const o = v.slice(); for (let i = 0; i < o.length; i += 18) { for (let k = 0; k < 18; k += 6) { o[i + k] *= -1; o[i + k + 3] *= -1; } for (let k = 0; k < 6; k++) { const q = o[i + 6 + k]; o[i + 6 + k] = o[i + 12 + k]; o[i + 12 + k] = q; } } return o; };
  const mirM = M => M.map((q, i) => ((i % 4 === 0) !== (i < 4) ? -q : q));       // S·M·S với S = lật x
  // miếng phẳng dày t đặt bằng M ở bên phải → chính miếng đó lật mặt, đặt đối xứng ở bên trái
  const flipM = (M, t) => { const q = M.map((v, i) => (i >= 8 && i < 12 ? -v : v)); for (let i = 0; i < 3; i++) q[12 + i] = M[12 + i] + M[8 + i] * t; for (let c = 0; c < 4; c++) q[c * 4] *= -1; return q; };
  const mirP = p => [-p[0], p[1], p[2]];

  AS.newRig = () => ({
    hs: 34, d: 5, web: 4,                          // cao trục trên mặt hộp, Ø trục khuỷu, bề dày má khuỷu
    body: { r: 9.5, ph: 0, L: 185, gy: 100, gz: 0, w: 36, d: 4 },     // khúc giữa, ty thân, lỗ dẫn, nửa bề rộng thân
    chain: [                                       // từ gốc ra mút: dài đoạn, chỗ móc, khúc khuỷu (vị trí x, bán kính, pha), góc nghỉ
      { len: 42, hook: 34, x: 44, r: 9.3, ph: 314, rest: 4.5 },
      { len: 46, hook: 38, x: 68, r: 15.6, ph: 250, rest: 1.3, hz: -6 },
      { len: 56, hook: 22, x: 92, r: 24.1, ph: 225, rest: -.8, hz: -20 },
    ],
    wire: 1.5, pin: 2, relief: false, shape: 'manta',
    box: { w: 104, d: 78, h: 44 }, gear: { m: 1.5, z1: 12, z2: 48 }, motor: 'n20',
  });

  // bản TOÀN GỖ (R.wood): chốt khuỷu là nan ván w = 6 mm có vai, cắm vào lỗ chữ nhật của má; khớp xoay là đĩa tròn (ổ) lồng trong vòng tròn của thanh.
  // Mọi khoảng cách dọc trục do vai của nan quyết định, nên ráp vào là đúng chỗ và tự có độ rơ.
  // cỡ theo R.pw = nửa rộng nan (3 → nan 6 mm; nhỏ nhất 2): h nan, ten mộng, hub ổ xoay, ring vòng ngoài, web đầu má, play độ rơ dọc trục, lap nửa chiều sâu khấc, dmin khoảng cách nhỏ nhất giữa hai chốt trên một má
  const ww = R => { const h = R.pw || 3, hub = h === 3 ? 6 : Math.hypot(h, 1.5) + 2.65; return { h, ten: h * .75, hub, ring: hub + 3.8, web: hub + 2, play: .4, lap: 6, dmin: h * 1.5 + 3.9 }; };
  AS.rigMinThrow = R => (R.wood ? ww(R).dmin : R.d + 3.5); AS.rigWebR = R => (R.wood ? ww(R).web : R.d / 2 + 3.5);
  AS.newRigWood = () => ({
    wood: true, hs: 34, d: 6.7, web: 6, nS: 3,
    body: { r: 9.5, ph: 0, L: 185, gy: 100, gz: 0, w: 36, d: 4 },
    chain: [{ len: 62, hook: 37, x: 0, r: 8.9, ph: 291, rest: 3, hz: -3, drop: 7 }, { len: 82, hook: 23, x: 0, r: 21.1, ph: 239, rest: 0, hz: -16, drop: 7 }],
    wire: 1.5, pin: 2, relief: false, shape: 'manta', box: { w: 104, d: 78, h: 44 }, gear: { m: 1.5, z1: 12, z2: 48 }, motor: 'n20',
  });
  AS.rigWoodLayout = R => { const t = R.lz, w = R.web, a = 1.5 * t + ww(R).play / 2, neck = a + w + 2 * t + 4.3 + t + .3, s = [{ n: 'khuỷu giữa', r: R.body.r, ph: R.body.ph, x0: 0, x1: a, own: -1 }, { n: 'cổ trục', r: 0, ph: 0, x0: a, x1: neck, own: -2 }]; let x = neck;
    R.chain.forEach((c, k) => { const n = R.nS == null ? 3 : R.nS, x1 = x + w + n * t + t + ww(R).play; c.x = +(x1 - ww(R).play / 2 - t / 2).toFixed(3); s.push({ n: 'khuỷu ' + (k + 1), r: c.r, ph: c.ph, x0: x, x1, own: k }); x = x1; }); return s; };

  const crank = (t, th) => { const a = AS.rad(th + t.ph); return [t.x || 0, t.r * Math.sin(a), t.r * Math.cos(a)]; };
  // tư thế tại góc trục th (độ); L = độ dài thanh (bỏ trống = tư thế nghỉ, dùng để tính L)
  AS.rigPose = function (R, th, L) {
    const B = R.body, P = L ? crank(Object.assign({}, B, { x: 0 }), th) : [0, 0, 0], u = V.unit(V.sub([0, B.gy, B.gz], P)), u0 = V.unit([0, B.gy, B.gz]);
    const o = V.add(P, V.mul(u, B.L)), pitch = AS.deg(Math.atan2(u[2], u[1]) - Math.atan2(u0[2], u0[1])), body = m4.mul(m4.tr(...o), m4.rot('x', pitch));
    let M = m4.mul(body, m4.tr(B.w, 0, 0)), ok = true; const segs = [], rods = [], ang = [];
    R.chain.forEach((c, k) => {
      const h = [c.hook, -(c.drop == null ? 6 : c.drop), c.hz || 0]; let a = c.rest || 0;
      if (L) {                                     // giao cầu – đường tròn: A cos + B sin = C
        const C = crank(c, th), ex = [M[0], M[1], M[2]], ey = [M[4], M[5], M[6]], ez = [M[8], M[9], M[10]], w = V.sub(C, [M[12], M[13], M[14]]), cx = V.dot(w, ex), cy = V.dot(w, ey), cz = V.dot(w, ez) - h[2];
        const A = cx * h[0] + cy * h[1], Bq = cy * h[0] - cx * h[1], D = (cx * cx + cy * cy + cz * cz + h[0] * h[0] + h[1] * h[1] - L[k] * L[k]) / 2, q = Math.hypot(A, Bq);
        if (Math.abs(D) > q) { ok = false; a = AS.deg(Math.atan2(Bq, A)); } else { const m = Math.atan2(Bq, A), e = Math.acos(D / q), n = x => AS.mod(AS.deg(x) + 180, 360) - 180, s = [n(m + e), n(m - e)]; a = Math.abs(s[0] - (c.rest || 0)) < Math.abs(s[1] - (c.rest || 0)) ? s[0] : s[1]; }
      }
      M = m4.mul(M, m4.rot('z', a)); ang.push(a); segs.push(M); rods.push([L ? crank(c, th) : [c.x, 0, 0], m4.ap(M, h)]); M = m4.mul(M, m4.tr(c.len, 0, 0));
    });
    return { P, G: [0, B.gy, B.gz], o, u, pitch, body, segs, rods, ang, tip: [M[12], M[13], M[14]], ok };
  };
  AS.rigLens = R => AS.rigPose(R, 0, null).rods.map(q => V.len(V.sub(q[1], q[0])));

  // mô phỏng + kiểm tra: { rig, sim giả để dùng chung thanh phát, A }
  AS.RIG_KINDS = AS.RIG_KINDS || {}; const kind = m => AS.RIG_KINDS[m.rig.kind];      // loại khác (vd hộp cam, js/cambox.js) tự khai báo sim / analyze / scene
  AS.rigSim = function (m) {
    if (kind(m)) return kind(m).sim(m);
    const R = m.rig; if (m.settings.make !== 'in3d') { R.lz = m.settings.sheet; R.web = 2 * R.lz; if (R.wood) AS.rigWoodLayout(R); } else delete R.lz;      // má khuỷu ván 2 lớp
    const L = AS.rigLens(R), F = []; for (let k = 0; k < 360; k += 5) F.push(AS.rigPose(R, k, L));
    return { rig: true, static: false, full: true, lo: 0, hi: 359, N: 360, turns: 1, g0: 0, frames: [], warn: [], designOK: true, C: { bIndex: new Map(), nVar: 0, nEq: 0, eqs: [], bodies: [], drive: { thetaD: 0 } }, L, F };
  };
  AS.rigAnalyze = function (m, sim) {
    if (kind(m)) return kind(m).analyze(m, sim);
    const R = m.rig, A = { warn: [], ok: true, full: true, traces: {}, clear: [], pivots: [] }, F = sim.F, rng = f => { const v = F.map(f); return [Math.min(...v), Math.max(...v)]; };
    if (F.some(f => !f.ok)) A.warn.push('Có lúc thanh kéo không với tới cánh: giảm bán kính khuỷu hoặc dời chỗ móc ra xa bản lề.');
    A.rig = { body: rng(f => f.o[1]), pitch: rng(f => f.pitch), segs: R.chain.map((c, k) => rng(f => f.ang[k])), tip: rng(f => f.tip[1]), lens: sim.L };
    // va chạm: coi thanh, chốt, má khuỷu, trụ là các đoạn thẳng dày
    const rm = Math.max(R.body.r, ...R.chain.map(c => c.r)), WO = R.wood && m.settings.make !== 'in3d', low = rm + (WO ? ww(R).web + 1 : R.d / 2 + 2.5); if (low > R.hs) A.warn.push(`Trục khuỷu quẹt mặt hộp: cần cao ≥ ${AS.fmt(low)} mm (đang ${R.hs}).`);
    const LZ = m.settings.make !== 'in3d'; if (LZ) {
      const ax = [R.body, { r: 0, ph: 0, n: 'cổ trục' }, ...R.chain].map(s => [s.r * Math.sin(AS.rad(s.ph)), s.r * Math.cos(AS.rad(s.ph))]); ax.slice(1).forEach((p, i) => { const d = Math.hypot(p[0] - ax[i][0], p[1] - ax[i][1]); if (d < (WO ? ww(R).dmin : R.d + 3.5)) A.warn.push(`Má khuỷu ${i + 1}: hai lỗ chốt cách nhau ${AS.fmt(d)} mm, cần ≥ ${WO ? AS.fmt(ww(R).dmin) : R.d + 3.5} mm để ván không vỡ.`); });
      if (!WO) { const Q = AS.rigAlign(R); if (!Q.ok) A.warn.push('Không tìm được chỗ cho lỗ canh pha: đổi bán kính hoặc pha khuỷu.'); if (Math.hypot(Q[0], Q[1]) + 4.5 > R.hs) A.warn.push('Tai canh pha quẹt mặt hộp.'); }
    }
    const wr = LZ ? m.settings.sheet / 2 : R.wire / 2, near = {}, test = (na, a, ra, nb, b, rb) => { const g = AS.segDist(a[0], a[1], b[0], b[1]) - ra - rb, k = na + ' – ' + nb; if (!(k in near) || g < near[k]) near[k] = g; };
    F.forEach((f, i) => {
      const th = i * 5, st = AS.rigStations(R), pt = (s, x) => { const q = crank({ x, r: s.r, ph: s.ph }, th); return q; };
      const bars = st.map(s => ({ n: s.n, a: [pt(s, s.x0), pt(s, s.x1)], own: s.own })), Qa = LZ && !WO ? AS.rigAlign(R) : null, qs = Qa && { r: Math.hypot(Qa[0], Qa[1]), ph: AS.deg(Math.atan2(Qa[0], Qa[1])) }, webs = st.slice(1).flatMap((s, k) => [{ n: 'má khuỷu ' + s.n, a: [pt(st[k], s.x0), pt(s, s.x0)], own: [s.own, st[k].own] }].concat(qs ? [{ n: 'má khuỷu ' + s.n, a: [pt(s, s.x0), pt(qs, s.x0)], own: [s.own, st[k].own] }] : []));
      f.rods.forEach((r, k) => {
        const nm = 'thanh ' + (k + 1); f.rods.forEach((q, j) => j > k && test(nm, r, wr, 'thanh ' + (j + 1), q, wr));
        test(nm, r, wr, 'ty thân', [f.P, f.o], R.body.d / 2);
        const r0 = r; if (WO) { const v = V.sub(r[1], r[0]), u = V.unit([0, v[1], v[2]]); r = [V.add(r[0], V.mul(u, 28)), r[1]]; }      // chân thanh gỗ đi thẳng lên rồi mới nghiêng
        bars.forEach(b => b.own !== k && test(nm, r, wr, b.n, b.a, R.d / 2)); webs.forEach(b => !b.own.includes(k) && test(nm, r, wr, b.n, b.a, WO ? ww(R).web : R.d / 2 + 2));
        const Ra = R.gear.m * (R.gear.z2 / 2 + 1), gX = AS.rigGearX(R); for (let u = 0; u <= 30; u++) { const p = V.add(r[0], V.mul(V.sub(r[1], r[0]), u / 30)), g = Math.max(Math.abs(p[0] - gX) - 3, Math.hypot(p[1], p[2]) - Ra) - wr, k = nm + ' – bánh răng'; if (!(k in near) || g < near[k]) near[k] = g; }
      });
    });
    const L = Object.entries(near).sort((a, b) => a[1] - b[1]); A.rig.near = L[0]; L.filter(q => q[1] < 1).slice(0, 4).forEach(q => A.warn.push(`${q[0][0].toUpperCase() + q[0].slice(1)}: ${q[1] < 0 ? 'va nhau' : 'chỉ hở ' + AS.fmt(q[1]) + ' mm'} khi quay.`));
    const p = F.flatMap((f, i) => f.segs.map((_, k) => Math.abs(f.ang[k]))); if (Math.max(...p) > 60) A.warn.push('Bản lề gập quá 60°: vải dễ kẹt, giảm bán kính khuỷu.');
    return A;
  };
  // các đoạn trục nửa phải, từ giữa ra: chốt giữa -> cổ trục (bánh răng, ổ đỡ) -> khúc 1..n
  // má khuỷu của khúc s chiếm x từ s.x0 tới s.x0 + R.web; lead = khoảng từ má tới giữa đầu thanh. R.lz (bề dày ván) có khi làm bằng laser
  const lead = R => R.lz ? 1.5 * R.lz + R.lz + 1.5 : 5;
  AS.rigStations = R => { if (R.wood && R.lz) return AS.rigWoodLayout(R); const w = R.web, e = lead(R), n = R.chain.length, s = [{ n: 'khuỷu giữa', r: R.body.r, ph: R.body.ph, x0: 0, x1: 7, own: -1 }, { n: 'cổ trục', r: 0, ph: 0, x0: 7, x1: R.chain[0].x - e - w, own: -2 }];
    R.chain.forEach((c, k) => s.push({ n: 'khuỷu ' + (k + 1), r: c.r, ph: c.ph, x0: s[s.length - 1].x1, x1: k + 1 < n ? R.chain[k + 1].x - e - w : c.x + (R.lz ? e - 1 : 7), own: k })); return s; };
  AS.rigGearX = R => R.wood && R.lz ? 1.5 * R.lz + ww(R).play / 2 + R.web + R.lz : 7 + R.web + (R.lz || 4);
  AS.rigBearX = R => R.wood && R.lz ? AS.rigWoodLayout(R)[1].x1 - R.lz / 2 - .3 : R.chain[0].x - lead(R) - R.web - (R.lz ? R.lz / 2 + 1.5 : 5);

  // ---------- vỏ cá đuối (dáng tự vẽ) ----------
  AS.RIG_SHAPES = { manta: { label: 'Cá đuối', span: 1 }, khong: { label: 'Không vỏ, chỉ khung' } };
  function mantaShape(R) {
    const S = R.body.w + R.chain.reduce((a, c) => a + c.len, 0), K = R.k || 1, zL = x => { const u = Math.min(1, Math.abs(x) / S); return K * (58 - 92 * Math.pow(u, 1.7)); }, zT = x => { const u = Math.min(1, Math.abs(x) / S); return K * (-64 + 26 * Math.pow(u, .6) + 10 * Math.sin(Math.PI * u) - .5); };
    const T = x => { const u = Math.min(1, Math.abs(x) / S); return K * 15 * Math.pow(1 - u, 1.3) + 1.6; }, hump = (x, s) => 9 * K * Math.exp(-((x / (20 * K)) ** 2)) * Math.sin(Math.PI * Math.pow(s, .8));
    const prof = s => Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(s, .62))), .75);
    // nửa trên / nửa dưới của dải x0..x1 (toạ độ thân), vát mép để gập được
    const half = (x0, x1, up, ox, bev0, bev1) => AS.shellMesh(18, 22, (i, k) => { const x = x0 + (x1 - x0) * i, h = (up ? T(x) * prof(k) + hump(x, k) : .45 * T(x) * prof(k)) + 1, b = .45 * h + .3, xb = Math.max(x0 + (bev0 ? b : 0), Math.min(x1 - (bev1 ? b : 0), x)), z = zT(xb) + (zL(xb) - zT(xb)) * k, z2 = zT(x) + (zL(x) - zT(x)) * k;
      const xi = Math.max(x0 + (bev0 ? .3 : 0), Math.min(x1 - (bev1 ? .3 : 0), x)); return up ? [[xb - ox, h, z], [xi - ox, .3, z2]] : [[xi - ox, -.3, z2], [xb - ox, -h, z]]; });
    const out = []; for (let i = 0; i <= 60; i++) { const x = S * i / 60; out.push([x, zL(x)]); } const lo = []; for (let i = 60; i >= 0; i--) { const x = S * i / 60; lo.push([x, zT(x)]); }
    const R2 = [...out, ...lo], full = [...R2, ...R2.slice().reverse().map(p => [-p[0], p[1]])].filter((p, i, A) => { const q = A[(i + 1) % A.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-6; });
    return { half, full, S, zL, zT, top: (x, k) => .75 * (T(x) * prof(k) + hump(x, k)) };
  }

  AS.rigWing = R => { const Q = mantaShape(R); return x => [Q.zT(x), Q.zL(x)]; };      // mép sau, mép trước của cánh tại x
  // vỏ laser: mỗi đoạn một tấm phẳng, vải bản lề dán mặt dưới. R.relief = true thì chồng thêm lớp ván cho nổi khối
  const eg = AS.rigEarGap = R => 1.2 + .9 * Math.max(0, 1 - (R.k || 1));      // mô hình nhỏ thì thanh kéo ngắn, lắc nhiều hơn nên khe phải rộng hơn
  const RODW = 4.5;                    // nửa bề rộng thanh đẩy thân; khe giữa tai móc và thanh kéo
  const earSlots = (R, c, t, off) => [-1, 1].map(q => { const z = (c.hz || 0) + q * (t + eg(R)); return AS.rectPts(off + c.hook - 3.03, -z - t / 2 - .03, off + c.hook + 3.03, -z + t / 2 + .03); });
  function skinLaser(R, Q, t, add, pose) {
    const flat = o => m4.basis(X, nZ, Y, o), W = R.body.w, tone = k => { const u = Math.min(1, k / 4); return [.36 + .2 * u, .22 + .15 * u, .13 + .1 * u]; };
    const strip = (x0, x1, lv, g0, g1, inset) => {   // vùng của dải có độ cao >= lv (mặt phẳng x, -z)
      const a = [], b = [], n = 36; for (let i = 0; i <= n; i++) { const x = x0 + g0 + (x1 - g1 - x0 - g0) * i / n, z0 = Q.zT(x), z1 = Q.zL(x); let lo = null, hi = null; for (let s = 0; s <= 60; s++) if (Q.top(x, s / 60) >= lv) { if (lo == null) lo = s / 60; hi = s / 60; }
        if (lo == null) { if (a.length) break; continue; } const p = z0 + (z1 - z0) * lo + inset, q = z0 + (z1 - z0) * hi - inset; if (q - p < 4) { if (a.length) break; continue; } a.push([x, -p]); b.push([x, -q]); }
      return a.length > 2 && a[a.length - 1][0] - a[0][0] > 8 ? [...a, ...b.reverse()] : null; };
    const rod = AS.rectPts(-1.5 * t - .03, -3.03, 1.5 * t + .03, 3.03), sock = AS.rectPts(-1.5 * t - .08, -RODW - .08, 1.5 * t + .08, RODW + .08);
    const seg = [{ n: 'Thân', x0: -W, x1: W, b: true }]; let x = W; R.chain.forEach((c, k) => { seg.push({ n: `Cánh ${k + 1}`, x0: x, x1: x + c.len, k, c }); x += c.len; });
    seg.forEach((s, i) => { const last = i === seg.length - 1, ge = last ? 0 : .75, off = s.b ? 0 : s.x0, mv = P => P.map(p => [p[0] - off, p[1]]), qty = s.b ? 1 : 2, place = y => s.b ? kf => [m4.mul(pose(kf).body, flat([0, y, 0]))] : kf => { const M = m4.mul(pose(kf).segs[s.k], flat([0, y, 0])); return [M, flipM(M, t)]; };
      let P = strip(s.x0, s.x1, -1, .75, ge, 0);
      if (s.b) {                                   // đuôi liền với tấm thân, thuôn dần
        const ye = -Q.zT(11) + 1, T = 150 * (R.k || 1), half = u => 1.5 + 2.6 * (1 - u) + 7 * Math.exp(-u * 22), tl = []; for (let q = 0; q <= 30; q++) { const u = q / 30; tl.push([-half(u), ye - 1 + T * u]); } for (let q = 30; q >= 0; q--) { const u = q / 30; tl.push([half(u), ye - 1 + T * u]); }
        const i0 = P.findIndex(p => p[1] > 0 && Math.abs(p[0]) < 11), i1 = P.length - 1 - P.slice().reverse().findIndex(p => p[1] > 0 && Math.abs(p[0]) < 11); P.splice(i0, i1 - i0 + 1, ...tl);
      }
      add({ name: s.n, make: 'cut', pts: mv(P), holes: s.b ? [rod] : earSlots(R, s.c, t, 0), t, color: tone(s.b ? 2 : i), qty, place: place(0), note: s.b ? 'dán vải vào mặt dưới' : 'một miếng, lật lại cho bên kia; dán vải vào mặt dưới' });
      if (R.relief) for (let k = 1; k < 7; k++) { const g = 2, q = strip(s.x0, s.x1, k * t * .8 + .8, g, last ? 0 : g, 1.2); if (!q || Math.abs(AS.area2(q)) / 2 < 120) break;
        add({ name: `${s.n}: lớp nổi ${k}`, make: 'cut', pts: mv(q), holes: [], t, color: tone(k), qty, place: place(k * t) }); } });
    add({ name: 'Đệm giữ thanh đẩy', make: 'cut', pts: AS.circlePts(0, 0, 11, 36), holes: [sock], t, color: [.5, .36, .24], qty: 2, place: kf => [-t - .5, -2 * t - .5].map(y => m4.mul(pose(kf).body, flat([0, y, 0]))), note: 'xỏ vào thanh đẩy thân rồi dán dưới bụng' });
  }
  // lỗ canh pha: điểm cố định trong hệ trục khuỷu, xa mọi chốt để ty canh không vướng đầu thanh
  AS.rigAlign = R => { const P = [R.body, ...R.chain, { r: 0, ph: 0 }].map(s => [s.r * Math.sin(AS.rad(s.ph)), s.r * Math.cos(AS.rad(s.ph))]), need = R.d / 2 + 3.6 + 1.5 + 1.5; let best = null;
    for (let r = 4; r <= R.hs - 7; r += .5) for (let a = 0; a < 360; a += 4) { const q = [r * Math.sin(AS.rad(a)), r * Math.cos(AS.rad(a))], d = Math.min(...P.map(p => Math.hypot(p[0] - q[0], p[1] - q[1]))), c = Math.max(0, need - d) * 100 + P.reduce((s, p) => s + Math.hypot(p[0] - q[0], p[1] - q[1]), 0) / P.length; if (!best || c < best.c) best = { c, q, d }; }
    return Object.assign(best.q, { ok: best.d >= need - .01 }); };

  AS.rigScene = function (st, ctx) {
    if (kind(st.m)) return kind(st.m).scene(st, ctx);
    const m = st.m, R = m.rig, sim = st.sim, t = m.settings.sheet, H = R.hs, out = [], PR = [.95, .74, .2], WD = [.86, .73, .53], DK = [.38, .26, .17], ST2 = [.62, .44, .26], ST = [.66, .69, .73], TOP = [.42, .27, .16], BOT = [.86, .78, .66];
    const memo = {}, pose = kf => { const k = AS.mod(kf, 360).toFixed(2); if (memo.k !== k) { memo.k = k; memo.v = AS.rigPose(R, +k, sim.L); } return memo.v; };
    const F0 = Array.from({ length: 24 }, (_, i) => i * 15), spin = kf => [m4.rot('x', -kf)], add = o => out.push(o);
    // --- trục khuỷu liền bánh răng lớn ---
    const LZ = m.settings.make !== 'in3d', WO = LZ && !!R.wood, stn = AS.rigStations(R), yz = s => [s.r * Math.sin(AS.rad(s.ph)), s.r * Math.cos(AS.rad(s.ph))], rr = R.d / 2, toX = x => m4.basis(Y, Z, X, [x, 0, 0]); let K = [];
    const spinAt = L => kf => { const q = m4.rot('x', -kf); return L.map(x => m4.mul(q, toX(x))); };       // ván vuông góc trục khuỷu, quay theo trục
    if (!LZ) [1, -1].forEach(sg => stn.forEach((s, i) => { const [y, z] = yz(s), a = sg > 0 ? s.x0 : -s.x1, b = sg > 0 ? s.x1 : -s.x0; K = K.concat(AS.rodMesh([a, y, z], [b, y, z], rr));
      if (i) { const p = yz(stn[i - 1]); K = K.concat(AS.moveMesh(AS.plateMesh(AS.capsule([p, [y, z]], [rr + 2.5, rr + 2.5], 32), [], R.web), toX(sg > 0 ? s.x0 : -s.x0 - R.web))); }
      if (i === stn.length - 1) K = K.concat(AS.rodMesh([sg * s.x1, y, z], [sg * (s.x1 + 2), y, z], rr + 1.6)); }));
    const g = R.gear, gx = AS.rigGearX(R), G2 = AS.gearProfile(g.z2, g.m, .15), G1 = AS.gearProfile(g.z1, g.m, .15), C = g.m * (g.z1 + g.z2) / 2, gp = (G, holes, th) => AS.plateMesh(G.pts, holes, th);
    if (!LZ) add({ name: 'Trục khuỷu liền bánh răng ' + g.z2 + ' răng', make: 'print', mesh: K.concat(AS.moveMesh(gp(G2, [], 6), toX(gx - 3))), color: PR, place: spin, note: `in nằm, 4 vách, có chân chống; hoặc uốn thép Ø${R.d}: ` + stn.slice(2).map((s, i) => `khúc ${i + 1} r${s.r} pha ${AS.mod(s.ph - R.body.ph, 360)}°`).join(', ') });
    else if (WO) {
      const nW = Math.round(R.web / t), rect = (p, h) => AS.rectPts(p[0] - h - .03, p[1] - t / 2 - .03, p[0] + h + .03, p[1] + t / 2 + .03), disc = AS.circlePts(0, 0, ww(R).web, 40), Rn = t => ({ spin: t });
      // má: mũi tên khắc chỉ cùng một hướng trên mọi má → nhìn là biết lắp đúng pha
      stn.slice(1).forEach((s, i) => { const p = yz(stn[i]), q = yz(s), X0 = []; for (let k = 0; k < nW; k++) X0.push(s.x0 + k * t, -s.x0 - R.web + k * t); const c = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], l = Math.hypot(q[0] - p[0], q[1] - p[1]), sd = [-(q[1] - p[1]) / l * 5.6, (q[0] - p[0]) / l * 5.6], o = [c[0] + sd[0], c[1] + sd[1]];
        add({ name: `Má khuỷu ${i + 1}`, make: 'cut', pts: AS.capsule([p, q], [ww(R).web, ww(R).web], 44), holes: [rect(p, ww(R).ten), rect(q, ww(R).ten)], need: [[...p, Math.hypot(ww(R).ten, t / 2) + .1], [...q, Math.hypot(ww(R).ten, t / 2) + .1]], engrave: [[[o[0] - 2, o[1]], [o[0] + 2, o[1]]], [[o[0] + .8, o[1] - 1.1], [o[0] + 2, o[1]], [o[0] + .8, o[1] + 1.1]]], t, color: [.8, .62, .38], qty: X0.length, place: spinAt(X0), note: `dán ${nW} lớp; mặt có mũi tên quay sang phải (cả hai bên), mọi mũi tên cùng hướng` }); });
      add({ name: `Bánh răng ${g.z2} răng`, make: 'cut', pts: G2.pts, holes: [rect([0, 0], ww(R).h)], need: [[0, 0, Math.hypot(ww(R).h, t / 2) + .05]], t, color: [.9, .74, .46], qty: 2, place: spinAt([gx - t, gx]), note: 'dán 2 lớp, đẩy sát má khuỷu 1 bên phải' });
      // chốt = nan có vai: khúc giữa hai vai rộng 6, hai đầu mộng 4,5
      stn.forEach((s, i) => { const last = i === stn.length - 1, a = i ? s.x0 : -s.x1 - R.web, sa = a + R.web, sb = s.x1, b = sb + (last ? t : R.web), [y, z] = yz(s), h = ww(R).h, e = ww(R).ten;
        const P = [[a, -e], [sa, -e], [sa, -h], [sb, -h], [sb, -e], [b, -e], [b, e], [sb, e], [sb, h], [sa, h], [sa, e], [a, e]];
        add({ name: `Chốt ${s.n}`, make: 'cut', shaft: true, pts: P, holes: [], t, color: [.62, .44, .26], qty: i ? 2 : 1, place: kf => { const q = m4.rot('x', -kf), M = m4.mul(q, m4.tr(0, y, z - t / 2)); return i ? [M, m4.mul(q, m4.mul(m4.tr(0, y, z + t / 2), m4.rot('y', 180)))] : [M]; }, note: 'vân gỗ chạy dọc theo nan' }); });
      const hubs = [], sp = [], at = (L, dx) => kf => { const q = m4.rot('x', -kf); return L.flatMap(([x, s]) => { const [y, z] = yz(s); return [x, -x - t].map(v => m4.mul(q, m4.basis(Y, Z, X, [v, y, z]))); }); };
      hubs.push([stn[1].x1 - t, stn[1]]); R.chain.forEach((c, k) => { const s = stn[k + 2]; hubs.push([c.x - t / 2 - ww(R).play / 2, s]); for (let j = 0; j < (R.nS == null ? 3 : R.nS); j++) sp.push([s.x0 + R.web + j * t, s]); });
      const hub = AS.circlePts(0, 0, ww(R).hub, 40), full = rect([0, 0], ww(R).h);
      add({ name: 'Ổ xoay', make: 'cut', pts: hub, holes: [full], need: [[0, 0, Math.hypot(ww(R).h, t / 2) + .05]], t, color: [.93, .8, .55], qty: 2 * hubs.length, place: at(hubs), note: 'dán vào chốt, sát má (hoặc sát vòng chặn); vòng tròn của thanh và gối trục quay quanh đĩa này' });
      add({ name: 'Ổ xoay thân', make: 'cut', pts: hub, holes: [full], need: [[0, 0, Math.hypot(ww(R).h, t / 2) + .05]], t, color: [.93, .8, .55], qty: 3, place: kf => { const q = m4.rot('x', -kf), [y, z] = yz(stn[0]); return [-1.5, -.5, .5].map(v => m4.mul(q, m4.basis(Y, Z, X, [v * t, y, z]))); }, note: 'dán 3 lớp vào chốt khuỷu giữa' });
      if (sp.length) add({ name: 'Vòng chặn', make: 'cut', pts: disc, holes: [full], need: [[0, 0, Math.hypot(ww(R).h, t / 2) + .05]], t, color: WD, qty: 2 * sp.length, place: at(sp), note: `mỗi khuỷu ${sp.length / R.chain.length} vòng, dán sát má trước khi xỏ ổ xoay` });
      const E = stn[stn.length - 1]; add({ name: 'Nắp đầu trục', make: 'cut', pts: disc, holes: [rect([0, 0], ww(R).ten)], need: [[0, 0, Math.hypot(ww(R).ten, t / 2) + .1]], t, color: DK, qty: 2, place: at([[E.x1, E]]), note: 'dán vào mộng cuối, chặn thanh kéo ngoài cùng' });
    }
    else {
      // má khuỷu ván 2 lớp + chốt ty tròn; mọi má có chung một lỗ canh Ø3: xỏ một ty thẳng qua hết là đúng mọi góc pha, rồi mới dán
      const Q = AS.rigAlign(R), nW = Math.round(R.web / t), hp = p => AS.circlePts(p[0], p[1], rr, 28), hq = AS.circlePts(Q[0], Q[1], 1.5, 20);
      stn.slice(1).forEach((s, i) => { const p = yz(stn[i]), q = yz(s), X0 = []; for (let k = 0; k < nW; k++) X0.push(s.x0 + k * t, -s.x0 - R.web + k * t);
        add({ name: `Má khuỷu ${i + 1}`, make: 'cut', pts: AS.capsule([p, q, Q], [rr + 3.5, rr + 3.5, 4.5], 36), holes: [hp(p), hp(q), hq], t, color: [.8, .62, .38], qty: X0.length, need: [[...p, rr], [...q, rr]], place: spinAt(X0), note: `dán ${nW} lớp; lỗ nhỏ là lỗ canh pha` }); });
      const GX = [gx - t, gx]; add({ name: `Bánh răng ${g.z2} răng`, make: 'cut', pts: G2.pts, holes: [hp([0, 0]), hq], t, color: [.9, .74, .46], qty: 2, need: [[0, 0, rr]], place: spinAt(GX), note: 'dán 2 lớp, dán vào má khuỷu 1, canh bằng lỗ nhỏ' });
      const len = {}; stn.forEach((s, i) => { const a = i ? s.x0 : -s.x1 - R.web, b = i < stn.length - 1 ? s.x1 + R.web : s.x1 + t, [y, z] = yz(s), n = i ? 2 : 1, L = +(b - a).toFixed(1);
        add({ name: `Chốt ${s.n}: ty Ø${R.d} × ${L}`, make: 'buy', mesh: AS.rodMesh([a, y, z], [b, y, z], rr), color: ST, qty: n, place: kf => { const q = m4.rot('x', -kf); return i ? [q, m4.mul(q, m4.tr(-a - b, 0, 0))] : [q]; }, note: 'thép hoặc gỗ tròn' }); });
      // bạc giữ đầu thanh ở giữa chốt
      const hE = 1.5 * t, rg = []; R.chain.forEach((c, k) => { const s = stn[k + 2]; rg.push([c.x - hE - t - .75, s], [c.x + hE + .5, s]); if (k === R.chain.length - 1) rg.push([s.x1, s]); });
      add({ name: 'Bạc chốt khuỷu', make: 'cut', pts: AS.circlePts(0, 0, rr + 2.5, 28), holes: [AS.circlePts(0, 0, rr + .1, 24)], need: [[0, 0, rr + .1]], t, color: WD, qty: 2 * rg.length, place: kf => { const q = m4.rot('x', -kf); return rg.flatMap(([x, s]) => { const [y, z] = yz(s); return [x, -x - t].map(v => m4.mul(q, m4.basis(Y, Z, X, [v, y, z]))); }); }, note: 'vòng ngoài cùng dán chặt để chặn' });
    }
    // --- thanh kéo, đầu thanh, móc ---
    const frame = (a, b) => { const y = V.unit(V.sub(b, a)), x = V.unit(V.sub(X, V.mul(y, y[0]))); return m4.basis(x, y, V.cross(x, y), a); };
    const clip = (d, w, h, th) => { const r = d / 2 + .15, o = r * .8, a0 = Math.asin(o / r), A = Array.from({ length: 21 }, (_, i) => { const a = -Math.PI / 2 + a0 + (2 * Math.PI - 2 * a0) * i / 20; return [r * Math.cos(a), r * Math.sin(a)]; }); return AS.moveMesh(AS.plateMesh([[o, -r - 1.6], ...A, [-o, -r - 1.6], [-w / 2, -r - .6], [-w / 2, h], [w / 2, h], [w / 2, -r - .6]], [], th), m4.basis(Z, Y, [-1, 0, 0], [th / 2, 0, 0])); };
    const two = (k, f) => kf => { const p = pose(kf).rods[k]; return [f(p[0], p[1]), f(mirP(p[0]), mirP(p[1]))]; };
    // laser: thanh kéo là một nan ván. Góc nghiêng ra ngoài cắt sẵn trong hình, chân cắm vào rãnh của đầu thanh nên không phải uốn gì
    const ro = WO ? ww(R).ring : rr + 3.6, bore = WO ? ww(R).hub + .15 : rr + .15, k0 = ro + 1, topE = rr + 3.6 + 13, up = (a, b) => { const y = V.unit([0, b[1] - a[1], b[2] - a[2]]); return m4.basis(X, y, V.cross(X, y), a); };
    const loc = (k, kf) => { const [a, b] = pose(kf).rods[k]; return [b[0] - a[0], Math.hypot(b[1] - a[1], b[2] - a[2])]; }, ang0 = R.chain.map((c, k) => { const v = F0.map(kf => { const q = loc(k, kf); return Math.atan2(q[0], q[1]); }); return (Math.max(...v) + Math.min(...v)) / 2; });
    // khung của đầu thanh: đứng thẳng, chỉ lắc theo phần nghiêng đổi (nhỏ) trong lúc chạy
    const rk = (k, kf, sg) => { const [a, b] = pose(kf).rods[k], q = loc(k, kf), M = m4.mul(up(a, b), m4.rot('z', -AS.deg(Math.atan2(q[0], q[1]) - ang0[k]))); return sg > 0 ? M : mirM(M); };
    if (LZ) {
      const PIN = R.pin || 2, hw = 4; let tilt = 0; R.chain.forEach((c, k) => F0.forEach(kf => { const q = loc(k, kf); tilt = Math.max(tilt, Math.abs(AS.deg(Math.atan2(q[0], q[1]) - ang0[k]))); }));
      if (tilt > AS.deg(Math.atan(.4 / (3 * t))) && st.A) st.A.warn.push(`Đầu thanh kéo lắc ${AS.fmt(tilt)}° trên chốt khuỷu, dễ kẹt: giảm bán kính khuỷu.`);
      const PR = WO ? t * Math.SQRT1_2 + .2 : PIN / 2 + .25, HW = WO ? 5 : hw, BW = WO ? 4.7 : 1.5 * t, yz2 = c => [c.r * Math.sin(AS.rad(c.ph)), c.r * Math.cos(AS.rad(c.ph))];
      // chân nan phải cao hơn tầm với của má bên cạnh
      const foot = R.chain.map((c, k) => { if (!WO) return k0; const n = R.chain[k + 1]; let y = ro + 1.5; if (n) { const a = yz2(c), b = yz2(n); y = Math.max(y, Math.hypot(a[0] - b[0], a[1] - b[1]) + ww(R).web + 1.5); } return y; });
      R.chain.forEach((c, k) => { const L = sim.L[k], hx = L * Math.sin(ang0[k]), hy = L * Math.cos(ang0[k]), k0 = foot[k], HW2 = WO ? 4 : hw, yb = WO ? k0 + 2 * ww(R).lap + 2 : topE + 4, a = Math.atan2(hx, hy - yb), ca = Math.cos(a), sa = Math.sin(a), yAt = (sg, x) => Math.abs(sa) < .01 ? yb : yb + (x - sg * HW2 / ca) / (sa / ca), sl = t / 2 + .03, P = [...(WO ? [[-sl, k0], [-sl, k0 + ww(R).lap], [sl, k0 + ww(R).lap], [sl, k0]] : []), [BW, k0], [BW, Math.max(k0 + 2, yAt(1, BW))]];
        for (let i = 0; i <= 18; i++) { const f = Math.PI * i / 18, x = HW * Math.cos(f), y = HW * Math.sin(f); P.push([hx + x * ca + y * sa, hy - x * sa + y * ca]); }
        P.push([-BW, Math.max(k0 + 2, yAt(-1, -BW))], [-BW, k0]);
        add({ name: `Thanh kéo ${k + 1}`, make: 'cut', pts: P, holes: [AS.circlePts(hx, hy, PR, 24)], need: [[hx, hy, PR]], t, color: [.72, .55, .34], qty: 2, place: kf => { const M = m4.mul(rk(k, kf, 1), m4.tr(0, 0, -t / 2)); return [M, flipM(M, t)]; }, note: WO ? 'khấc chân cài chữ thập vào vòng thanh kéo, dán' : 'chân dán vào rãnh đầu thanh; đầu trên xoay trên chốt móc' });
        if (WO) { const yt = k0 + 2 * ww(R).lap, w = 5.5, o = []; const a0 = Math.asin(w / ro); for (let i = 0; i <= 40; i++) { const f = Math.PI / 2 + a0 + (2 * Math.PI - 2 * a0) * i / 40; o.push([ro * Math.cos(f), ro * Math.sin(f)]); } o.push([w, yt], [sl, yt], [sl, k0 + ww(R).lap], [-sl, k0 + ww(R).lap], [-sl, yt], [-w, yt]);
          add({ name: `Vòng thanh kéo ${k + 1}`, make: 'cut', pts: o, holes: [AS.circlePts(0, 0, bore, 44)], need: [[0, 0, bore]], t, color: DK, qty: 2, place: kf => [1, -1].map(sg => m4.mul(rk(k, kf, sg), m4.basis(Z, Y, [-1, 0, 0], [t / 2, 0, 0]))), note: 'lồng vào ổ xoay, quay trơn, KHÔNG dán vào ổ' }); } });
      const wB = 5.5; if (!WO) { const sl = t / 2 + .03, o = AS.capsule([[0, 0], [0, topE - wB]], [ro, wB], 36), pts = []; o.forEach((p, i) => { const q = o[(i + 1) % o.length]; if (!(Math.abs(p[0]) < sl && p[1] > k0)) pts.push(p); if (p[1] > k0 && q[1] > k0 && p[0] >= sl && q[0] < sl) { const yT0 = p[1]; pts.push([sl, yT0], [sl, k0], [-sl, k0], [-sl, yT0]); } });
      add({ name: 'Đầu thanh kéo', make: 'cut', pts, holes: [AS.circlePts(0, 0, rr + .2, 28)], need: [[0, 0, rr + .2]], t, color: DK, qty: 6 * R.chain.length, place: kf => R.chain.flatMap((c, k) => [1, -1].flatMap(sg => [0, 1, 2].map(q => m4.mul(rk(k, kf, sg), m4.basis(Z, Y, [-1, 0, 0], [1.5 * t - q * t, 0, 0]))))), note: 'dán 3 lớp trùng rãnh, thanh kéo cắm vào rãnh' }); }
      const RE = WO ? 4.4 : 3.4, ear = [], dr = c => (c.drop == null ? 6 : c.drop), D0 = dr(R.chain[0]); for (let i = 0; i <= 14; i++) { const f = Math.PI + Math.PI * i / 14; ear.push([RE * Math.cos(f), RE * Math.sin(f)]); } ear.push([4.5, D0 - .5], [3, D0 - .5], [3, D0 + t], [-3, D0 + t], [-3, D0 - .5], [-4.5, D0 - .5]);
      const segZ = (k, z) => kf => { const M = m4.mul(pose(kf).segs[k], m4.tr(R.chain[k].hook, -dr(R.chain[k]), (R.chain[k].hz || 0) + z)); return [M, flipM(M, t)]; };
      add({ name: 'Tai móc cánh', make: 'cut', pts: ear, holes: [WO ? AS.rectPts(-t / 2 - .03, -t / 2 - .03, t / 2 + .03, t / 2 + .03) : AS.circlePts(0, 0, PIN / 2, 18)], need: [[0, 0, WO ? t * .72 : PIN / 2]], t, color: DK, qty: 4 * R.chain.length, place: kf => R.chain.flatMap((c, k) => [-1, 1].flatMap(q => segZ(k, q * (t + eg(R)) - t / 2)(kf))), note: 'cắm vào 2 rãnh trên cánh, kẹp thanh kéo ở giữa' });
      if (WO) { const l = 1.5 * t + eg(R) + t / 2 + .5; add({ name: 'Chốt móc', make: 'cut', shaft: true, pts: AS.rectPts(-l, -t / 2, l, t / 2), holes: [], t, color: ST2, qty: 2 * R.chain.length, place: kf => R.chain.flatMap((c, k) => { const M = m4.mul(pose(kf).segs[k], m4.tr(c.hook, -dr(c), c.hz || 0)), P = m4.mul(M, m4.basis(Z, Y, [-1, 0, 0], [t / 2, 0, 0])); return [P, m4.mul(mirM(M), m4.basis(Z, Y, [-1, 0, 0], [t / 2, 0, 0]))]; }), note: 'nan vuông, dán vào lỗ vuông của 2 tai; thanh kéo xoay tự do quanh nó' }); }
      else add({ name: `Chốt móc: trục thép Ø${PIN} × ${Math.ceil(3 * t + 2 * eg(R) + .5)}`, make: 'buy', mesh: AS.rodMesh([0, 0, -1.5 * t - eg(R)], [0, 0, 1.5 * t + eg(R)], PIN / 2), color: ST, qty: 2 * R.chain.length, place: kf => R.chain.flatMap((c, k) => { const M = m4.mul(pose(kf).segs[k], m4.tr(c.hook, -dr(c), c.hz || 0)); return [M, mirM(M)]; }), note: 'đoạn thẳng, xỏ qua 2 tai và thanh kéo, nhỏ keo ở hai tai' });
    }
    else R.chain.forEach((c, k) => {
      add({ name: `Thanh kéo ${k + 1}: thép Ø${R.wire} × ${Math.round(sim.L[k] - 4)}`, make: 'buy', mesh: AS.rodMesh([0, 4, 0], [0, sim.L[k], 0], R.wire / 2, R.wire / 2, 8), color: ST, qty: 2, place: two(k, frame), note: 'uốn khoen nhỏ ở đầu trên' });
    });
    if (!LZ) {
    const cm = clip(R.d, 13, 11, 7); add({ name: 'Đầu thanh kéo (cài vào khuỷu)', make: 'print', mesh: cm, color: DK, qty: 2 * R.chain.length, place: kf => R.chain.flatMap((c, k) => two(k, frame)(kf)), note: `khoan Ø${R.wire} ở đỉnh để dán thanh` });
    }
    const eye = AS.moveMesh(AS.plateMesh(AS.capsule([[0, 0], [-4, 6], [4, 6]], [2.6, .6, .6], 24), [AS.circlePts(0, 0, R.wire / 2 + .5, 14)], 2.4), m4.tr(0, 0, -1.2)), segM = (k, off) => kf => { const M = pose(kf).segs[k]; return [m4.mul(M, off), m4.mul(mirM(M), mirM(off))]; };
    if (!LZ) add({ name: 'Móc cánh', make: 'print', mesh: eye, color: DK, qty: 2 * R.chain.length, place: kf => R.chain.flatMap((c, k) => segM(k, m4.tr(c.hook, -(c.drop == null ? 6 : c.drop), c.hz || 0))(kf)), note: 'dán vào mặt dưới' });
    // --- ty thân + trụ dẫn ---
    const B = R.body; if (!LZ) add({ name: `Ty thân: thép Ø${B.d} × ${Math.round(B.L - 4)}`, make: 'buy', mesh: AS.rodMesh([0, 4, 0], [0, B.L, 0], B.d / 2), color: ST, place: kf => { const p = pose(kf); return [frame(p.P, p.o)]; } });
    else { const w = RODW, o = []; for (let i = 0; i <= 20; i++) { const e = WO ? .48 : .62, f = Math.PI - e - (WO ? .6 : 0) + (Math.PI + 2 * e + (WO ? 1.2 : 0)) * i / 20; o.push([ro * Math.cos(f), ro * Math.sin(f)]); } o.push([w, ro + 2], [w, B.L - .5], [3, B.L - .5], [3, B.L + t], [-3, B.L + t], [-3, B.L - .5], [-w, B.L - .5], [-w, ro + 2]);
      add({ name: 'Thanh đẩy thân', make: 'cut', pts: o, holes: [AS.circlePts(0, 0, bore, 40)], need: [[0, 0, bore]], t, color: DK, qty: 3, place: kf => { const p = pose(kf), M = frame(p.P, p.o); return [0, 1, 2].map(q => m4.mul(M, m4.basis(Z, Y, [-1, 0, 0], [1.5 * t - q * t, 0, 0]))); }, note: 'dán 3 lớp; xỏ qua tay dẫn trước khi dán vào thân' }); }
    if (!LZ) add({ name: 'Đầu ty thân (cài vào khuỷu giữa)', make: 'print', mesh: clip(R.d, 16, 16, 10), color: DK, place: kf => { const p = pose(kf); return [frame(p.P, p.o)]; }, note: `khoan Ø${B.d} ở đỉnh` });
    const swing = Math.max(...sim.F.map(f => Math.abs(f.P[2]))), zp = B.gz - swing - R.d - 16, yT = -H, pw = 18, gw = LZ ? 1.5 * t + 4.25 : 8;      // trụ đứng sau trục khuỷu
    add({ name: 'Trụ dẫn', make: 'cut', pts: [[-pw / 2, yT], [-pw / 2 + 3, yT], [-pw / 2 + 3, yT - t], [pw / 2 - 3, yT - t], [pw / 2 - 3, yT], [pw / 2, yT], [pw / 2 - 2, B.gy + 9], [-pw / 2 + 2, B.gy + 9]], holes: [AS.rectPts(-5, B.gy - t / 2, 5, B.gy + t / 2)], t, color: DK, M: [m4.tr(0, 0, zp - t)] });
    add({ name: 'Tay dẫn (ty trượt qua lỗ)', make: 'cut', pts: [[-5, -(zp - t)], [-5, -zp], [-gw, -zp], [-gw, -B.gz - 5], [3.5 - gw, -B.gz - 9.5], [gw - 3.5, -B.gz - 9.5], [gw, -B.gz - 5], [gw, -zp], [5, -zp], [5, -(zp - t)]].reverse(), holes: [LZ ? AS.rectPts(-1.5 * t - .25, -B.gz - RODW - .5, 1.5 * t + .25, -B.gz + RODW + .5) : AS.capsule([[0, -B.gz - .4], [0, -B.gz + .4]], [B.d / 2 + .4, B.d / 2 + .4], 24)], t, color: DK, M: [m4.basis(X, nZ, Y, [0, B.gy - t / 2, 0])], note: 'có thể thêm lò xo kéo từ trụ xuống ty để đỡ trọng lượng thân' });
    // --- gối trục: rãnh thả từ trên, chốt Ø ngang giữ trục ---
    const bx = AS.rigBearX(R), rs = rr + .15, kp = rs + 1, yk = rs + kp - .6, notch = [], a1 = Math.asin(rs / kp); for (let i = 0; i <= 10; i++) { const a = -Math.PI / 2 + a1 + (Math.PI - 2 * a1) * i / 10; notch.push([kp * Math.cos(a), yk + kp * Math.sin(a)]); }
    const bot = []; for (let i = 0; i <= 12; i++) { const a = Math.PI + Math.PI * i / 12; bot.push([rs * Math.cos(a), rs * Math.sin(a)]); }
    const right = [[rs, 0], ...notch, [rs, yk + kp + 3]], left = right.map(p => [-p[0], p[1]]).reverse(), bp = [[-9, yk + kp + 3], ...left.slice(0, -1), ...bot, ...right.slice(1), [9, yk + kp + 3], [12, yT], [7, yT], [7, yT - t], [-7, yT - t], [-7, yT], [-12, yT]];
    if (LZ) {                                      // lỗ tròn kín: xỏ gối vào cổ trục trong lúc dán khuỷu, rồi cắm cả cụm xuống nắp hộp
      const Q = WO ? [0, 0] : AS.rigAlign(R), hw = Math.max(12, Math.abs(Q[1]) + 5), P = [...Array.from({ length: 25 }, (_, i) => { const a = Math.PI * i / 24; return [hw * Math.cos(a), (WO ? 12 : 11) * Math.sin(a)]; }), [-hw, yT], [-7, yT], [-7, yT - t], [7, yT - t], [7, yT], [hw, yT]];
      add({ name: 'Gối trục', make: 'cut', pts: P, holes: WO ? [AS.circlePts(0, 0, bore, 44)] : [AS.circlePts(0, 0, rs, 32), AS.circlePts(-Q[1], Q[0], 1.8, 20)], t, color: WD, need: [[0, 0, WO ? bore : rs]], M: [bx - t / 2, -bx - t / 2].map(x => m4.basis(nZ, Y, X, [x, 0, 0])), note: 'xỏ vào cổ trục TRƯỚC khi dán má khuỷu 2' + (WO ? '' : '; lỗ nhỏ cho ty canh pha đi qua') });
    } else add({ name: 'Gối trục', make: 'cut', pts: bp, holes: [], t, color: WD, M: [bx - t / 2, -bx - t / 2].map(x => m4.basis(nZ, Y, X, [x, 0, 0])), note: `chốt gỗ Ø${AS.fmt(2 * kp)} cài ngang phía trên trục` });
    // --- hộp + motor ---
    const b = R.box, F = AS.fingerBox(b.w, b.h, b.d, t), yb = yT - b.h, at = m4.tr(0, yb, 0), M = AS.MOTORS[R.motor] || AS.MOTORS.n20, my = -C, NM = { day: 'Hộp: đáy', nap: 'Hộp: mặt trên', truoc: 'Hộp: mặt trước', sau: 'Hộp: mặt sau', trai: 'Hộp: bên trái', phai: 'Hộp: bên phải' };
    const hx = b.w / 2, hz = b.d / 2, slot = (x0, z0, x1, z1) => AS.rectPts(x0 + hx, hz - z1, x1 + hx, hz - z0), half = Math.sqrt(Math.max(0, G2.ra ** 2 - (H - 1) ** 2)) + 3;
    const mx = gx - 8 - t, MR = (M.d || Math.hypot(M.w, M.h)) / 2, holesTop = [slot(-(pw / 2 - 3), zp - t, pw / 2 - 3, zp), ...[bx, -bx].map(x => slot(x - t / 2, -7, x + t / 2, 7)), ...(half > 3.5 ? [slot(gx - (LZ ? t + 1 : 5), -half, gx + (LZ ? t + 1 : 5), half)] : []), slot(mx, -8, mx + t, 8)];
    for (const k in F) add({ name: NM[k], make: 'cut', pts: F[k].pts, holes: k === 'nap' ? holesTop : k === 'sau' ? [AS.circlePts(12, 10, 3.5)] : [], t, color: k === 'nap' ? WD : [.9, .78, .58], M: [m4.mul(at, F[k].M)] });
    const far = Math.max(MR + 2, ...M.holes.map(q => Math.hypot(q[0], q[1]) + q[2] / 2 + 3)), pl = AS.capsule([[0, my - M.off], [-9, yT - t], [9, yT - t]], [far, .01, .01], 32), ix = pl.findIndex((p, i) => { const q = pl[(i + 1) % pl.length]; return p[1] > yT - t - .1 && q[1] > yT - t - .1 && p[0] - q[0] > 12; });
    if (ix >= 0) pl.splice(ix + 1, 0, [8, yT - t], [8, yT], [-8, yT], [-8, yT - t]);
    add({ name: 'Tấm gá motor', make: 'cut', pts: pl, holes: [AS.circlePts(0, my, M.boss / 2), ...M.holes.map(q => AS.circlePts(q[0], my - M.off + q[1], q[2] / 2, 18))], t, color: DK, M: [m4.basis(nZ, Y, X, [mx, 0, 0])] });
    add({ name: M.label.replace(/ \(.*/, ''), make: 'buy', mesh: AS.moveMesh([].concat(M.d ? AS.rodMesh([0, 0, 0], [0, 0, M.len], M.d / 2, M.d / 2, 26) : AS.moveMesh(AS.boxMesh(M.w, M.h, M.len), m4.tr(0, 0, M.len / 2)), AS.rodMesh([0, M.off, -M.sl - t], [0, M.off, 0], M.shaft / 2)), m4.basis(Z, Y, [-1, 0, 0], [mx, my - M.off, 0])), color: [.32, .36, .42], M: [m4.id()], fit: 'Bánh răng motor', note: 'vít ' + M.screw });
    if (!LZ) add({ name: `Bánh răng motor ${g.z1} răng`, make: 'print', mesh: AS.moveMesh(gp(G1, [AS.motorBore(M, .1)], 8), m4.basis(Y, Z, X, [-4, 0, 0])), color: PR, place: kf => [m4.mul(m4.tr(gx, my, 0), m4.rot('x', kf * g.z2 / g.z1 + 180 / g.z1))] });
    else add({ name: `Bánh răng motor ${g.z1} răng`, make: 'cut', pts: G1.pts, holes: [AS.motorBore(M, .05)], t, color: [.9, .74, .46], qty: 2, place: kf => { const q = m4.mul(m4.tr(0, my, 0), m4.rot('x', kf * g.z2 / g.z1 + 180 / g.z1)); return [gx - t, gx].map(x => m4.mul(q, toX(x))); }, note: 'dán 2 lớp, lỗ chữ D ép vào trục motor rồi nhỏ keo' });
    if (C + MR > H + b.h - t) st.A && st.A.warn.push(`Motor chạm đáy hộp: tăng chiều cao hộp thêm ${AS.fmt(C + MR - H - b.h + t + 1)} mm.`); if (C - MR < H + t) st.A && st.A.warn.push('Motor chạm mặt trên hộp: hạ trục khuỷu hoặc dùng bánh răng lớn hơn.');
    if (M.len - mx > b.w / 2 - t) st.A && st.A.warn.push('Motor dài hơn lòng hộp: tăng bề rộng hộp.');
    // --- vỏ ---
    if (R.shape === 'manta') {
      const Q = mantaShape(R), bm = kf => [pose(kf).body];
      if (LZ) skinLaser(R, Q, t, add, pose); else [1, 0].forEach(up => { add({ name: up ? 'Thân trên' : 'Thân dưới', make: 'print', mesh: AS.moveMesh(Q.half(-B.w, B.w, up, 0, 1, 1), m4.id()), color: up ? TOP : BOT, place: bm, note: up ? '' : `khoan Ø${B.d} ở giữa để dán ty` });
        let x = B.w; R.chain.forEach((c, k) => { const v = Q.half(x, x + c.len, up, x, 1, k < R.chain.length - 1); x += c.len; const nm = `Cánh ${k + 1} ${up ? 'trên' : 'dưới'}`; add({ name: nm + ' phải', make: 'print', mesh: v, color: up ? TOP : BOT, place: kf => [pose(kf).segs[k]] }); add({ name: nm + ' trái', make: 'print', mesh: MIR(v), color: up ? TOP : BOT, place: kf => [mirM(pose(kf).segs[k])] }); }); });
      add({ name: 'Tấm vải làm bản lề (VẢI, không phải ván)', make: 'cut', fabric: true, pts: Q.full, holes: LZ ? [AS.rectPts(-1.5 * t, -3, 1.5 * t, 3), ...R.chain.flatMap((c, k) => { const off = B.w + R.chain.slice(0, k).reduce((a, q) => a + q.len, 0), S2 = earSlots(R, c, t, off); return [...S2, ...S2.map(p => p.map(v => [-v[0], v[1]]))]; })] : [], t: .5, color: [.15, .12, .1], hide3d: true, place: bm, note: LZ ? 'dán vào mặt dưới, chính là bản lề' : 'kẹp giữa nửa trên và nửa dưới, chính là bản lề của mọi đoạn cánh' });
      const fin = []; for (let i = 0; i <= 14; i++) { const u = i / 14; fin.push([6 + 10 * Math.sin(u * 1.5) + 6 * Math.sin(Math.PI * u) * .8, 34 * u]); } for (let i = 14; i >= 0; i--) { const u = i / 14; fin.push([10 * Math.sin(u * 1.5) - 5 * Math.sin(Math.PI * u) * .8 - (u < .5 ? 0 : 0), 34 * u + (i === 14 ? 1.5 : 0)]); }
      const fk = R.k || 1; if (fk !== 1) fin.forEach(p => { p[0] *= fk; p[1] *= fk; }); const FM = m4.mul(m4.tr(13 * fk, 1, 50 * fk), m4.mul(m4.rot('x', 78), m4.rot('y', 24))); const FL = m4.mul(m4.basis(X, Z, [0, -1, 0], [9 * fk, -.5, 42 * fk]), m4.rot('z', -8)); add({ name: 'Vây đầu', make: 'cut', note: LZ ? 'dán dưới đầu, đè lên vải' : '', pts: fin, holes: [], t, color: DK, qty: 2, place: kf => { const q = pose(kf).body, f = LZ ? FL : FM; return [m4.mul(q, f), m4.mul(q, flipM(f, t))]; } });
      if (!LZ) { const tail = []; for (let i = 0; i < 12; i++) { const p = u => [0, 2 + 16 * u * u, (R.k || 1) * (-60 - 150 * u)], r = u => 2.2 * (1 - .75 * u); tail.push(...AS.rodMesh(p(i / 12), p((i + 1) / 12), r(i / 12), r((i + 1) / 12), 10)); } add({ name: 'Đuôi: dây thép Ø2 × 155 uốn cong', make: 'buy', mesh: tail, color: DK, place: bm }); }
    }
    ctx.yb = yb; ctx.foot = [[-b.w / 2, -b.d / 2], [b.w / 2, b.d / 2]]; ctx.rig = R; return out;
  };
})();
