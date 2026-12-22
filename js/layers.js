'use strict';
// Xếp lớp ván và kiểm tra lắp ráp: khâu không đè nhau, chốt không đâm qua khâu khác, trục đất và motor phải thò ra được ít nhất một phía.
(function () {
  const AS = window.AS;
  const BORE = { b623: 3, b625: 5, b688: 8, b606: 6, b698: 8, b608: 8 };
  AS.pinD = (m, j) => j.hw === 'none' || j.hw === 'ecc' ? 0 : BORE[j.hw] || (AS.HW[j.hw] || AS.HW.M4).d || AS.holeD(m, j);   // Ø thân chốt / trục
  const bbox = AS.bbox = P => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; P.forEach(p => { a = Math.min(a, p[0]); b = Math.min(b, p[1]); c = Math.max(c, p[0]); d = Math.max(d, p[1]); }); return [a, b, c, d]; };
  function overlap(P, Q) {
    const a = bbox(P), b = bbox(Q); if (a[0] > b[2] || b[0] > a[2] || a[1] > b[3] || b[1] > a[3]) return false;
    if (AS.inPoly(Q, P[0][0], P[0][1]) || AS.inPoly(P, Q[0][0], Q[0][1])) return true;
    const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    for (let i = 0, k = P.length - 1; i < P.length; k = i++) for (let j = 0, l = Q.length - 1; j < Q.length; l = j++)
      if (o(P[k], P[i], Q[l]) * o(P[k], P[i], Q[j]) < 0 && o(Q[l], Q[j], P[k]) * o(Q[l], Q[j], P[i]) < 0) return true;
    return false;
  }
  function gap(P, x, y) {                         // khoảng cách điểm tới đa giác, âm nếu nằm trong
    let d = 1e18; for (let i = 0, k = P.length - 1; i < P.length; k = i++) { const [ax, ay] = P[k], dx = P[i][0] - ax, dy = P[i][1] - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); d = Math.min(d, (x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2); }
    return AS.inPoly(P, x, y) ? -Math.sqrt(d) : Math.sqrt(d);
  }

  // → { items: [{link, poly, bi, slot, disc}], slots, guide, thick, side: {khớp đất: 'sau'|'trước'|'cả hai'}, hits: [{text, joint, link, motor}] }
  AS.layers = function (st) {
    if (st._lay && st._lay.key === st.simSeq) return st._lay.r;
    const m = st.m, sim = st.sim, items = [], nS = AS.arr(m).n;
    m.links.slice().sort((a, b) => (a.layer || 0) - (b.layer || 0)).forEach(l => {
      const bi = sim.C.bIndex.get(l.id); if (bi === undefined) return;
      AS.linkPolys(m, l).forEach(q => items.push({ link: l, poly: q.pts, bi, disc: q.disc || null, star: !!(l.gear || l.cam), slot: -1 }));
    });
    const n = sim.static ? 1 : 36, span = sim.full ? sim.N : sim.hi - sim.lo, F = [];
    for (let s = 0; s < n; s++) F.push(AS.frameAt(sim, (sim.full ? 0 : sim.lo) + Math.round(span * s / n)));
    const thin = P => P.length > 90 ? P.filter((_, i) => i % Math.ceil(P.length / 90) === 0) : P;
    const W = F.map(fr => items.map(it => { const T = AS.bodyMatrix(sim, it.bi, fr); return thin(it.poly).map(p => AS.M.ap(T, p[0], p[1])); }));
    const mesh = (a, b) => (m.gearPairs || []).some(g => (g.a === a.link.id && g.b === b.link.id) || (g.b === a.link.id && g.a === b.link.id));
    const rodOf = (d, o) => d.disc && o.link !== d.link && o.link.joints.includes(d.disc);
    const N = items.length, main = items.map((_, i) => i).filter(i => !items[i].disc);
    items.forEach((it, i) => { if (it.disc) { it.host = items.findIndex(o => rodOf(it, o)); if (it.host < 0) main.push(i); } });
    const clash = items.map(() => new Uint8Array(N));
    for (let i = 0; i < N; i++) for (let k = i + 1; k < N; k++) { const a = items[i], b = items[k]; let c;
      if (a.link === b.link) c = !!(a.disc && b.disc); else if (mesh(a, b) || rodOf(a, b) || rodOf(b, a)) c = false; else c = W.some(w => overlap(w[i], w[k])); clash[i][k] = clash[k][i] = c ? 1 : 0; }
    // chốt nào quét trúng khâu nào
    const pins = m.joints.filter(j => AS.pinD(m, j) > 0 && AS.linksOf(m, j.id).length).map(j => {
      const r = AS.pinD(m, j) / 2 + 0.3, own = items.map((it, i) => i).filter(i => items[i].link.joints.includes(j.id));
      const hit = items.map((it, i) => {
        if (own.includes(i) || it.link.id === j.cam) return false;
        if (it.link.joints.some(q => { const e = AS.J(m, q), c = e && e.hw === 'ecc' && AS.eccCrank(m, e); return c && c.joints.includes(j.id); })) return false;   // trục nằm gọn trong đĩa lệch tâm
        return F.some((fr, s) => { const p = AS.jointPos(sim, fr, j.id); return gap(W[s][i], p.x, p.y) < r; });
      });
      return { j, own, hit, cam: j.cam ? items.findIndex(it => it.link.id === j.cam) : -1, any: hit.some(Boolean) };
    });
    const slotOf = (S, i) => items[i].disc && items[i].host >= 0 ? S[items[i].host] : S[i];
    const check = (S, K, p, all) => {              // → các khâu cản chốt p (rỗng = ổn)
      const own = p.own.map(i => slotOf(S, i)); if (p.cam >= 0) own.push(slotOf(S, p.cam)); if (p.j.slider) own.push(K);
      if (own.some(s => s === undefined || s < 0)) return []; const a = Math.min(...own), b = Math.max(...own), bad = (lo, hi) => { const r = []; for (let i = 0; i < N; i++) if (p.hit[i]) { const s = slotOf(S, i); if (s >= lo && s <= hi) r.push(i); } return r; };
      if (!p.j.ground) return bad(a, b);
      if (nS > 1) return bad(0, K); const back = bad(0, b), front = bad(a, K); if (all) all.side = !back.length ? 'sau' : !front.length ? 'trước' : null;
      return !back.length || !front.length ? [] : back.length <= front.length ? back : front;
    };
    const S = new Array(N).fill(-1), hot = pins.filter(p => p.any); let budget = 60000, found = false;
    const dfs = (q, K) => {
      if (budget-- < 0) return false; if (q === main.length) return true; const i = main[q];
      for (let s = 0; s < K; s++) {
        if (main.slice(0, q).some(k => S[k] === s && clash[i][k])) continue; S[i] = s;
        const done = p => p.own.every(o => slotOf(S, o) >= 0) && p.hit.every((h, o) => !h || slotOf(S, o) >= 0);
        if (hot.every(p => !done(p) || !check(S, K, p).length) && dfs(q + 1, K)) return true; S[i] = -1;
      }
      return false;
    };
    const greedy = () => { S.fill(-1); main.forEach((i, q) => { for (let s = 0; ; s++) if (!main.slice(0, q).some(k => S[k] === s && clash[i][k])) { S[i] = s; break; } }); return Math.max(1, ...S.map(s => s + 1)); };
    let K = greedy(); const K0 = K;
    if (hot.some(p => check(S, K, p).length)) { for (K = K0; K <= Math.min(K0 + 2, main.length) && !found && budget > 0; K++) { S.fill(-1); found = dfs(0, K); if (found) break; } if (!found) K = greedy(); }
    items.forEach((it, i) => it.slot = Math.max(0, slotOf(S, i)));
    const side = {}, hits = [], mot = m.driver && m.driver.pivot;
    pins.forEach(p => { const o = {}, bad = [...new Set(check(S, K, p, o).map(i => items[i].link))]; if (p.j.ground) side[p.j.id] = nS > 1 ? 'cả hai' : o.side || 'sau';
      if (!bad.length) return; const nm = bad.map(l => l.name).join(', '), motor = p.j.id === mot, ok = motor && nS === 1 || !p.j.ground ? '' : '';
      hits.push({ joint: p.j.id, links: bad.map(l => l.id), motor, text: motor ? `Trục motor ${p.j.name} bị ${nm} quét qua ở cả hai phía: không có chỗ lắp motor. Bấm "Dùng đĩa lệch tâm" để trục đi xuyên được, hoặc dời khâu ra xa.` + ok
        : p.j.ground ? `Trục đất ${p.j.name} bị ${nm} quét qua nên không gắn được vào khung.` : `Chốt ${p.j.name} đâm vào ${nm} khi quay (đã thử mọi cách xếp lớp).` }); });
    const sl = m.joints.some(j => j.slider), r = { items, slots: K, guide: sl ? K : -1, thick: (K + (sl ? 1 : 0)) * m.settings.sheet, side, hits, frames: W };
    st._lay = { key: st.simSeq, r }; return r;
  };
  AS.arrPitch = st => { const L = AS.layers(st), a = AS.arr(st.m); return Math.max(a.dz || 0, L.thick + 1); };
  // đổi mọi chốt khuỷu của tay quay sang đĩa lệch tâm → trục motor đi xuyên suốt
  AS.useEcc = m => { const l = m.driver && AS.L(m, m.driver.link); if (!l || l.gear || l.cam) return 0; let n = 0; l.joints.forEach(id => { const j = AS.J(m, id); if (j && !j.ground && j.hw !== 'none' && j.hw !== 'ecc') { j.hw = 'ecc'; j.hole = j.env = null; n++; } }); return n; };
})();
