'use strict';
// Mẫu cơ cấu dựng sẵn (mm). Mỗi mẫu là một hàm trả về model mới.
(function () {
  const AS = window.AS;
  const P = (x, y) => ({ x, y });
  const polar = (o, r, deg) => P(o.x + r * Math.cos(AS.rad(deg)), o.y + r * Math.sin(AS.rad(deg)));

  function build(name, pts, links, opts = {}) {
    const m = AS.newModel(); m.name = name;
    const ids = {};
    for (const [k, p] of Object.entries(pts)) {
      const o = Object.assign({ name: k }, (opts.joint || {})[k] || {});
      const j = AS.newJoint(+p.x.toFixed(3), +p.y.toFixed(3), o); ids[k] = j.id; m.joints.push(j);
    }
    links.forEach(([nm, ks, extra]) => m.links.push(AS.newLink(ks.map(k => ids[k]), Object.assign({ name: nm }, extra || {}))));
    if (opts.crank) m.driver = { link: m.links.find(l => l.name === opts.crank).id, pivot: ids[opts.pivot] };
    if (opts.out) m.settings.outLink = m.links.find(l => l.name === opts.out).id;
    if (opts.mu) m.settings.muJoint = ids[opts.mu];
    if (opts.speed) m.settings.speedJoint = ids[opts.speed];
    Object.assign(m.settings, opts.settings || {});
    return m;
  }
  const G = { ground: true };

  function sim1(m) { AS.autoPicks(m); return m; }
  const gearLink = (m, name, jid, z, mod, o) => { const l = AS.newLink([jid], Object.assign({ name, gear: { z, module: mod, phase: 0 } }, o || {})); m.links.push(l); return l; };

  AS.TEMPLATES = {
    blank: { label: 'Trống', make: () => AS.newModel() },

    crankRocker: { label: 'Tay quay – con lắc (4 khâu, có điểm vẽ trên thanh truyền)', make: () => {
      const A = P(0, 0), B = P(80, 0), C = polar(A, 25, 60), D = AS.circleX(C, 70, B, 50, -1);
      const E = P((C.x + D.x) / 2 + 12, (C.y + D.y) / 2 + 28);
      return build('Tay quay – con lắc', { A, B, C, D, E }, [['Tay quay', ['A', 'C']], ['Thanh truyền', ['C', 'D', 'E']], ['Con lắc', ['B', 'D']]],
        { crank: 'Tay quay', pivot: 'A', out: 'Con lắc', mu: 'D', speed: 'E',
          joint: { A: G, B: G, E: { trace: true, hw: 'none' } } });
    } },

    hammer: { label: 'Búa gõ – Elf thợ rèn (bản 1.5×, mm)', make: () => {
      // Số từ dự án Elf: hình gốc × 1.343 mm/đơn vị (A = trục motor, B = khớp vai)
      const S = 1.343, A = P(0, 0), B = P(-36.776 * S, 68.145 * S);
      const a = 55.988 * S, b = 84.903 * S, c = 95.865 * S;
      const C = polar(A, a, 200), D = AS.circleX(C, b, B, c, -1);
      const u = { x: (D.x - B.x) / c, y: (D.y - B.y) / c };
      const H = P(B.x + u.x * 417 - u.y * 60, B.y + u.y * 417 + u.x * 60);
      return build('Búa gõ (Elf)', { A, B, C, D, H }, [['Tay quay', ['A', 'C'], { width: 30 }], ['Thanh truyền', ['C', 'D'], { width: 30 }], ['Tay cầm búa', ['B', 'D', 'H'], { width: 34 }]],
        { crank: 'Tay quay', pivot: 'A', out: 'Tay cầm búa', mu: 'D', speed: 'H', settings: { rpm: 12, wall: 4, grid: 5 },
          joint: { A: Object.assign({ hw: 'b608' }, G), B: Object.assign({ hw: 'M8' }, G), C: { hw: 'b608' }, D: { hw: 'b608' },
            H: { trace: true, hw: 'none', name: 'Đầu búa' } } });
    } },

    slider: { label: 'Tay quay – con trượt (pít-tông, gõ thẳng)', make: () => {
      const A = P(0, 0), C = polar(A, 20, 70), D = P(C.x + Math.sqrt(70 * 70 - C.y * C.y), 0);
      return build('Tay quay – con trượt', { A, C, D }, [['Tay quay', ['A', 'C']], ['Thanh truyền', ['C', 'D']]],
        { crank: 'Tay quay', pivot: 'A', out: 'Thanh truyền', mu: 'D', speed: 'D',
          joint: { A: G, D: { slider: { angle: 0 }, trace: true } } });
    } },

    hoeken: { label: 'Hoeken – chân đi bộ (đoạn gần thẳng)', make: () => {
      const s = 20, A = P(0, 0), B = P(2 * s, 0), C = polar(A, s, 120), D = AS.circleX(C, 2.5 * s, B, 2.5 * s, -1);
      const k = 5 / 2.5, F = P(C.x + (D.x - C.x) * k, C.y + (D.y - C.y) * k);
      return build('Hoeken', { A, B, C, D, F }, [['Tay quay', ['A', 'C']], ['Chân', ['C', 'D', 'F']], ['Con lắc', ['B', 'D']]],
        { crank: 'Tay quay', pivot: 'A', out: 'Con lắc', mu: 'D', speed: 'F',
          joint: { A: G, B: G, F: { trace: true, hw: 'none', name: 'Bàn chân' } } });
    } },

    watt6: { label: 'Vỗ cánh – 6 khâu Watt (khuếch đại góc lắc)', make: () => {
      const A = P(0, 0), B = P(55, 13.7), C = polar(A, 10.2, AS.deg(0.5)), D = AS.circleX(C, 47.2, B, 34.3, 1);
      const F = P(B.x + (D.x - B.x) * 1.6, B.y + (D.y - B.y) * 1.6);
      const H = P(F.x + 34.4, F.y - 19), Gp = AS.circleX(F, 40.7, H, 21.7, 1);
      const W = P(H.x + (Gp.x - H.x) * 4, H.y + (Gp.y - H.y) * 4);
      return build('Vỗ cánh 6 khâu', { A, B, C, D, F, H, G: Gp, W }, [['Tay quay', ['A', 'C']], ['Thanh truyền 1', ['C', 'D']], ['Con lắc 1', ['B', 'D', 'F']],
        ['Thanh truyền 2', ['F', 'G']], ['Cánh', ['H', 'G', 'W']]],
        { crank: 'Tay quay', pivot: 'A', out: 'Cánh', mu: 'G', speed: 'W',
          joint: { A: G, B: G, H: G, W: { trace: true, hw: 'none', name: 'Đầu cánh' } } });
    } },

    gearCrank: { label: 'Giảm tốc bánh răng 12:36 + tay quay – con lắc', make: () => {
      const mod = 2, A = P(0, 0), Mo = P(-(12 + 36) * mod / 2, 0), C = polar(A, 20, 90), B = P(75, 10), D = AS.circleX(C, 70, B, 45, -1);
      const H = P(B.x + (D.x - B.x) * 2.2, B.y + (D.y - B.y) * 2.2);
      const m = build('Giảm tốc bánh răng + tay quay', { M: Mo, A, C, B, D, H }, [['Thanh truyền', ['C', 'D']], ['Con lắc', ['B', 'D', 'H']]],
        { out: 'Con lắc', mu: 'D', speed: 'H', settings: { rpm: 30 }, joint: { M: G, A: G, B: G, H: { trace: true, hw: 'none', name: 'Đầu' } } });
      const id = n => m.joints.find(j => j.name === n).id;
      const g1 = gearLink(m, 'Bánh motor 12T', id('M'), 12, mod);
      const g2 = AS.newLink([id('A'), id('C')], { name: 'Bánh lớn 36T + chốt', gear: { z: 36, module: mod, phase: 5 } }); m.links.push(g2);
      m.gearPairs.push({ a: g1.id, b: g2.id, type: 'ext' }); AS.alignGear(m, g1, g2);
      m.driver = { link: g1.id, pivot: id('M') }; m.settings.outLink = m.links.find(l => l.name === 'Con lắc').id;
      return m;
    } },

    camHammer: { label: 'Búa gõ bằng cam ốc sên (nâng chậm – rơi nhanh)', make: () => {
      const cam = { rb: 35, rr: 6, segs: [[300, 20, 'cyc'], [360, 0, 'cyc']], preset: 'custom', h: 20, phase: 90 };
      const O = P(0, 0), Pv = P(-60, 30);
      const R = P(0, cam.rb + cam.rr + AS.camLift(cam, 0)), H = P(70, 45);
      const m = build('Búa gõ bằng cam', { O, P: Pv, R, H }, [['Tay búa', ['P', 'R', 'H'], { width: 14 }]],
        { out: 'Tay búa', speed: 'H', settings: { rpm: 20, dir: -1 }, joint: { O: G, P: G, R: { hw: 'M4', name: 'Con lăn' }, H: { trace: true, hw: 'none', name: 'Đầu búa' } } });
      const c = AS.newLink([m.joints[0].id], { name: 'Cam ốc sên', cam }); m.links.push(c);
      m.joints.find(j => j.name === 'Con lăn').cam = c.id; m.driver = { link: c.id, pivot: m.joints[0].id };
      AS.snapToCam(m, m.joints.find(j => j.name === 'Con lăn'));
      return m;
    } },

    camBob: { label: 'Nhấp nhô: cam + con đội thẳng (thú nhún, sóng biển)', make: () => {
      const cam = { rb: 22, rr: 5, segs: AS.CAM_PRESETS.two.segs(10), preset: 'two', h: 10, phase: 0 };
      const O = P(0, 0), S = P(0, cam.rb + cam.rr + AS.camLift(cam, 90)), T = P(0, S.y + 70);
      const m = build('Cam con đội', { O, S, T }, [['Con đội', ['S', 'T'], { width: 12 }]],
        { out: 'Con đội', speed: 'T', settings: { rpm: 20 }, joint: { O: G, S: { slider: { angle: 90 }, name: 'Con lăn' }, T: { slider: { angle: 90 }, trace: true, hw: 'none', name: 'Đỉnh' } } });
      const c = AS.newLink([m.joints[0].id], { name: 'Cam 2 vấu', cam }); m.links.push(c);
      m.joints.find(j => j.name === 'Con lăn').cam = c.id; m.driver = { link: c.id, pivot: m.joints[0].id };
      AS.snapToCam(m, m.joints.find(j => j.name === 'Con lăn'));
      return m;
    } },

    twoPhase: { label: 'Hai con lắc lệch pha 180° (kiểu kit tuần lộc)', make: () => {
      const A = P(0, 0), C1 = polar(A, 12, 90), C2 = polar(A, 12, 270), B1 = P(-60, 30), B2 = P(60, 30);
      const D1 = AS.circleX(C1, 55, B1, 35, 1), D2 = AS.circleX(C2, 55, B2, 35, -1);
      return build('Hai con lắc lệch pha', { A, C1, C2, B1, B2, D1, D2 }, [['Tay quay kép', ['A', 'C1', 'C2']], ['Thanh 1', ['C1', 'D1']], ['Thanh 2', ['C2', 'D2']], ['Con lắc 1', ['B1', 'D1']], ['Con lắc 2', ['B2', 'D2']]],
        { crank: 'Tay quay kép', pivot: 'A', out: 'Con lắc 1', mu: 'D1', speed: 'D1', joint: { A: G, C1: { hw: 'ecc' }, C2: { hw: 'ecc' }, B1: G, B2: G, D1: { trace: true }, D2: { trace: true } } });
    } },

    jansen: { label: 'Chân Theo Jansen (bước đi)', make: () => {
      // "số thần" Jansen (cm -> mm ×1.5)
      const k = 1.5, L = { a: 38, b: 41.5, c: 39.3, d: 40.1, e: 55.8, f: 39.4, g: 36.7, h: 65.7, i: 49, j: 50, k: 61.9, l: 7.8, m: 15 };
      for (const q in L) L[q] *= k;
      const O = P(0, 0), B = P(-L.a, -L.l), M = polar(O, L.m, 60);
      // tam giác trên: B–F = d, J–F = e (cạnh dài nhất nối J)
      const J = AS.circleX(M, L.j, B, L.b, -1), Kp = AS.circleX(M, L.k, B, L.c, 1);
      const F = AS.circleX(B, L.d, J, L.e, 1), Gp = AS.circleX(F, L.f, Kp, L.g, -1), Hf = AS.circleX(Gp, L.h, Kp, L.i, -1);
      return build('Chân Jansen', { O, B, M, J, K: Kp, F, G: Gp, H: Hf },
        [['Tay quay', ['O', 'M']], ['j', ['M', 'J']], ['k', ['M', 'K']], ['Tam giác trên', ['B', 'J', 'F']], ['c', ['B', 'K']], ['f', ['F', 'G']], ['Bàn chân', ['K', 'G', 'H']]],
        { crank: 'Tay quay', pivot: 'O', out: 'Bàn chân', mu: 'K', speed: 'H', settings: { rpm: 30 }, joint: { O: G, B: G, H: { trace: true, name: 'Bàn chân' } } });
    } },

    manta: { label: 'Cá đuối bơi 3D (11 xương sườn lệch pha, da vải)', view: '3d', make: () => {
      // Mỗi lát: 2 đĩa lệch tâm trên 1 trục thẳng -> 2 con trượt giữa thân -> cánh trong + cánh ngoài (chậm pha 68°).
      // 11 lát dọc thân, mỗi lát lệch thêm 14° -> sóng chạy từ đầu ra mép sau cánh.
      const p = AS.MANTA, A = P(0, p.ay), C1 = polar(A, p.r1, 0), C2 = polar(A, p.r2, p.phase);
      const pts = { A, C1, C2, S1: P(0, p.s1), S2: P(0, p.s2) }, R3 = { hw: 'rod3' };
      const links = [['Trục + đĩa', ['A', 'C1', 'C2'], { width: 12 }], ['Thanh đẩy trong', ['C1', 'S1'], { width: 9.6 }], ['Thanh đẩy ngoài', ['C2', 'S2'], { width: 9.6 }]];
      const jo = { A: { ground: true, hw: 'M5' }, C1: { hw: 'ecc' }, C2: { hw: 'ecc' }, S1: { slider: { angle: 90 }, hw: 'rod3' }, S2: { slider: { angle: 90 }, hw: 'rod3' } };
      [['P', 1], ['T', -1]].forEach(([sd, sg]) => {
        const tip = polar(P(p.ex, 0), p.tip, p.tipA);
        pts['Vai' + sd] = P(sg * p.px, 0); pts['Q' + sd] = P(sg * p.qx, p.qy); pts['Khuỷu' + sd] = P(sg * p.ex, 0); pts['F' + sd] = P(sg * p.fx, p.fy); pts['Mút' + sd] = P(sg * tip.x, tip.y);
        links.push(['Cánh trong ' + sd, ['Vai' + sd, 'Q' + sd, 'Khuỷu' + sd], { width: 9.6 }], ['Nối trong ' + sd, ['S1', 'Q' + sd], { width: 9.6 }],
          ['Cánh ngoài ' + sd, ['Khuỷu' + sd, 'F' + sd, 'Mút' + sd], { width: 9.6 }], ['Nối ngoài ' + sd, ['S2', 'F' + sd], { width: 9.6 }]);
        Object.assign(jo, { ['Vai' + sd]: Object.assign({ hw: 'rod3' }, G), ['Q' + sd]: R3, ['F' + sd]: R3, ['Khuỷu' + sd]: R3, ['Mút' + sd]: { trace: true, hw: 'none', body: true } });
      });
      const m = build('Cá đuối bơi', pts, links, { crank: 'Trục + đĩa', pivot: 'A', out: 'Cánh ngoài P', mu: 'FP', speed: 'MútP', settings: { rpm: 14, dir: -1, grid: 1, wall: 3, showDims: false }, joint: jo });
      const id = n => m.joints.find(j => j.name === n).id;
      m.array = Object.assign(AS.newArray(), { n: 11, phase: 14, profile: 'manta', decor: 'manta', skin: ['MútT', 'KhuỷuT', 'VaiT', 'VaiP', 'KhuỷuP', 'MútP'].map(id) });
      ['khoa', 'khung', 'bac', 'de'].forEach(k => AS.addPart(m, k)); AS.addPart(m, 'motor', { loai: 'ga25' });
      return m;
    } },

    camBox: { label: 'Hộp cam lên xuống tại chỗ (tuần lộc, sao, thú)', view: '3d', make: () => {
      const m = AS.newModel(); m.name = 'Hộp cam lên xuống'; m.rig = AS.newCamBox(); Object.assign(m.settings, { rpm: 15 }); return m;
    } },

    stingrayWood: { label: 'Cá đuối toàn gỗ (trục khuỷu nan ván, cánh 2 đoạn)', view: '3d', make: () => {
      const m = AS.newModel(); m.name = 'Cá đuối toàn gỗ'; m.rig = AS.newRigWood(); Object.assign(m.settings, { rpm: 20 }); AS.addPart(m, 'de', { le: 14 }); return m;
    } },

    stingray: { label: 'Cá đuối trục khuỷu (thân nhấp nhô, cánh 3 đoạn)', view: '3d', make: () => {
      const m = AS.newModel(); m.name = 'Cá đuối trục khuỷu'; m.rig = AS.newRig(); Object.assign(m.settings, { rpm: 20 }); AS.addPart(m, 'de', { le: 16, day: 6 }); return m;
    } },
  };
  // thông số cá đuối (mm), chỉnh được trong app sau khi tạo
  AS.MANTA = { ay: -149, r1: 5, r2: 12.55, phase: 44.6, s1: -30, s2: -63.6, px: 38, qx: 47.8, qy: -6.2, ex: 62, fx: 73.7, fy: -5, tip: 150, tipA: 29 };

  // đặt khớp con lăn chạm cam: dời dọc tia từ tâm cam
  AS.snapToCam = (m, j) => {
    const l = AS.L(m, j.cam); if (!l || !l.cam) return false;
    const c = AS.pivotOf(m, l), W = AS.wheelPts(m, l); let ux = j.x - c.x, uy = j.y - c.y; const L0 = Math.hypot(ux, uy) || 1; ux /= L0; uy /= L0;
    const f = r => AS.polyDist(W, c.x + ux * r, c.y + uy * r)[0] * (AS.inPolyXY(W, c.x + ux * r, c.y + uy * r) ? -1 : 1) - l.cam.rr;
    let lo = 0, hi = AS.camProfile(l.cam).rmax + l.cam.rr + 5;
    for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (f(mid) > 0) hi = mid; else lo = mid; }
    j.x = +(c.x + ux * hi).toFixed(4); j.y = +(c.y + uy * hi).toFixed(4); return true;
  };
  AS.inPolyXY = (P, x, y) => { let c = false; for (let i = 0, k = P.length - 1; i < P.length; k = i++) if ((P[i][1] > y) !== (P[k][1] > y) && x < (P[k][0] - P[i][0]) * (y - P[i][1]) / (P[k][1] - P[i][1]) + P[i][0]) c = !c; return c; };
})();
