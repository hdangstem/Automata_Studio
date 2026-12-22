'use strict';
// Automata Studio — mô hình dữ liệu, phần cứng, tiện ích chung.
// Toạ độ: mm, trục y hướng LÊN (kiểu kỹ thuật). Góc: độ, dương = ngược chiều kim đồng hồ.
const AS = window.AS = window.AS || {};

// Phần cứng tại khớp. kind: 'bolt' -> lỗ = d + fitFree (khâu quay quanh chốt)
//                        'bearing' -> lỗ = OD + fitPress (ổ vòng bi ép chặt vào khâu)
// env = đường kính vùng chiếm chỗ (đai ốc/long đền hoặc vòng bi + thành), dùng để kiểm tra va chạm.
AS.HW = {
  none:    { label: 'Không lỗ (điểm vẽ)', kind: 'none', d: 0, env: 0 },
  rod3:    { label: 'Que tròn Ø3 (kit gỗ)', kind: 'bolt', d: 3.0, env: 7 },
  M3:      { label: 'Bu lông M3', kind: 'bolt', d: 3.0, env: 7 },
  M4:      { label: 'Bu lông M4', kind: 'bolt', d: 4.0, env: 9 },
  M5:      { label: 'Bu lông M5', kind: 'bolt', d: 5.0, env: 10 },
  M6:      { label: 'Bu lông M6', kind: 'bolt', d: 6.0, env: 12 },
  M8:      { label: 'Bu lông / ty ren M8', kind: 'bolt', d: 8.0, env: 16 },
  b623:    { label: 'Vòng bi 623 (10×3×4)', kind: 'bearing', d: 10, env: 14 },
  b625:    { label: 'Vòng bi 625 (16×5×5)', kind: 'bearing', d: 16, env: 20 },
  b688:    { label: 'Vòng bi 688 (16×8×5)', kind: 'bearing', d: 16, env: 20 },
  b606:    { label: 'Vòng bi 606 (17×6×6)', kind: 'bearing', d: 17, env: 21 },
  b698:    { label: 'Vòng bi 698 (19×8×6)', kind: 'bearing', d: 19, env: 23 },
  b608:    { label: 'Vòng bi 608 (22×8×7)', kind: 'bearing', d: 22, env: 26 },
  ecc:     { label: 'Đĩa lệch tâm (trục thẳng xuyên suốt)', kind: 'ecc', d: 20, env: 26 },
  custom:  { label: 'Tự nhập Ø lỗ', kind: 'custom', d: 5, env: 10 },
};

AS.COLORS = ['#e8894a', '#4a86e8', '#57b36a', '#b46bd1', '#d9a72a', '#3bb3bf', '#d9605a', '#8a9aab', '#c97fa8', '#7fa83f'];

// Quy ước màu khi xuất file cắt laser
AS.COLOR_SCHEMES = {
  santa: { label: 'Santa kit: xanh = lỗ trong (cắt trước), đỏ = viền ngoài, đen = khắc', inner: '#0000ff', outer: '#ff0000', engrave: '#000000' },
  elf:   { label: 'Elf: đỏ = cắt (cả lỗ), xanh = khắc', inner: '#ff0000', outer: '#ff0000', engrave: '#0000ff' },
};

AS.uid = p => p + Date.now().toString(36).slice(-4) + Math.random().toString(36).slice(2, 7);

AS.newModel = () => { const m = ({
  version: 1,
  name: 'Cơ cấu mới',
  joints: [], links: [], arts: [],
  driver: null,                      // { link, pivot }
  gearPairs: [],                     // [{ a, b, type: 'ext' | 'belt' }] — a, b = id khâu bánh răng
  settings: {
    grid: 5, snap: true, rpm: 6, dir: 1, steps: 360,
    wall: 3,                         // thành tối thiểu quanh lỗ (mm)
    fitFree: 0.3, fitPress: -0.1,    // hiệu chỉnh lỗ theo máy cắt (đo bằng tấm cắt thử)
    sheet: 3,                        // bề dày tấm (mm)
    module: 2, gearBL: 0.1,          // mô-đun bánh răng mặc định, độ rơ mỗi răng (mm)
    bed: [600, 900], colors: 'santa', exportArt: true,
    kerf: 0.15,                      // ĐỘ KHÍT, một số duy nhất: viền nới ra nửa số, lỗ và rãnh thu vào nửa số. Bằng bề rộng vết cắt thì vừa khít; lớn hơn thì chặt tay hơn
    gap: 2, edge: 2, grain: '',      // xếp miếng: cách nhau, cách lề (mm, tối thiểu 2), chiều thớ ván ('' | ngang | doc)
    make: 'laser',                   // chi tiết phụ làm bằng: 'laser' (ván ghép lớp) | 'in3d'
    showDims: true, showTraces: true, showMu: true, showEnv: false, showRange: true,
    outLink: null, muJoint: null, speedJoint: null,
  },
  array: null,                       // dãy lát 3D: { n, dz, phase, profile, skin, skinMode, decor }
  parts: [],                         // bộ phận thư viện: [{ id, type, p }] — xem js/parts.js
  rig: null,                         // cơ cấu không gian trục khuỷu nhiều khúc — xem js/rig.js
  nest: null,                        // chỗ xếp trên ván: { pos: { 'tên#n': [tấm, x, y, góc] }, vai } — xem js/nest.js
  ref: null,                         // bản gốc để so sánh (chụp từ phân tích)
}); Object.assign(m.settings, JSON.parse(JSON.stringify(AS.MACHINE || {}))); return m; };

AS.newJoint = (x, y, o = {}) => Object.assign({
  id: AS.uid('j'), name: '', x, y, ground: false, slider: null, trace: false, cam: null,
  body: false,                       // điểm không lỗ nhưng vẫn là một phần thân khâu (đầu cánh, mũi tay…)
  hw: 'M4', hole: null, env: null, opt: false, optR: 15,
}, o);

AS.newLink = (joints, o = {}) => Object.assign({
  id: AS.uid('l'), name: '', joints: joints.slice(), color: null, width: 12, layer: 0, locked: false, shape: null,
  gear: null,                        // { z, module, phase } — tâm = khớp đất của khâu
  cam: null,                         // { rb, rr, segs: [[góc cuối, độ nâng, kiểu]], phase }
}, o);

// ---- tên tự động ----
AS.nextJointName = m => {
  const used = new Set(m.joints.map(j => j.name));
  const L = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  for (let k = 0; ; k++) for (const c of L) { const n = k ? c + k : c; if (!used.has(n)) return n; }
};
AS.nextLinkName = m => {
  const used = new Set(m.links.map(l => l.name));
  for (let k = 1; ; k++) if (!used.has('Khâu ' + k)) return 'Khâu ' + k;
};
AS.linkColor = (m, l) => l.color || AS.COLORS[m.links.indexOf(l) % AS.COLORS.length];

// ---- phần cứng ----
AS.holeD = (m, j) => {
  const h = AS.HW[j.hw] || AS.HW.M4;
  if (j.hw === 'custom') return j.hole != null ? j.hole : h.d;
  if (h.kind === 'none') return 0;
  if (j.hole != null) return j.hole;
  if (h.kind === 'ecc') return +(2 * (AS.eccR(m, j) + 6) + m.settings.fitFree).toFixed(2);   // đĩa bọc quanh trục, thành 3–4 mm
  return +(h.d + (h.kind === 'bearing' ? m.settings.fitPress : m.settings.fitFree)).toFixed(2);
};
AS.envD = (m, j) => {
  if (j.env != null) return j.env;
  const h = AS.HW[j.hw] || AS.HW.M4;
  if (h.kind === 'ecc') return AS.holeD(m, j) + 2 * m.settings.wall;
  return h.kind === 'custom' ? Math.max(AS.holeD(m, j) + 2 * m.settings.wall, 6) : h.env;
};

// ---- tra cứu ----
AS.J = (m, id) => m.joints.find(j => j.id === id);
AS.L = (m, id) => m.links.find(l => l.id === id);
AS.linksOf = (m, jid) => m.links.filter(l => l.joints.includes(jid));
AS.isCrank = (m, l) => m.driver && m.driver.link === l.id;

// ---- hình học ----
AS.dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
AS.deg = r => r * 180 / Math.PI;
AS.rad = d => d * Math.PI / 180;
AS.mod = (a, n) => ((a % n) + n) % n;
AS.fmt = (v, d = 1) => (v == null || !isFinite(v)) ? '—' : (+v).toFixed(d);

AS.circleX = (p0, r0, p1, r1, sign) => {     // giao 2 đường tròn; sign chọn nhánh
  const dx = p1.x - p0.x, dy = p1.y - p0.y, d = Math.hypot(dx, dy);
  const a = (r0 * r0 - r1 * r1 + d * d) / (2 * d), h = Math.sqrt(Math.max(r0 * r0 - a * a, 0));
  const mx = p0.x + a * dx / d, my = p0.y + a * dy / d;
  return { x: mx - sign * h * dy / d, y: my + sign * h * dx / d };
};

AS.hull = pts => {                            // bao lồi (monotone chain), ngược chiều kim đồng hồ (y lên)
  const p = pts.map(q => [q[0], q[1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const u = []; for (let i = 0; i < p.length; i++) if (!i || p[i][0] !== p[i - 1][0] || p[i][1] !== p[i - 1][1]) u.push(p[i]);
  if (u.length < 3) return u;
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of u) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = u.length - 1; i >= 0; i--) { const q = u[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
};

// Ma trận affine 2D kiểu canvas [a,b,c,d,e,f]: x' = a x + c y + e ; y' = b x + d y + f
AS.M = {
  id: () => [1, 0, 0, 1, 0, 0],
  mul: (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]],
  tr: (x, y) => [1, 0, 0, 1, x, y],
  rot: a => [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0],
  sc: (sx, sy) => [sx, 0, 0, sy, 0, 0],
  inv: m => { const det = m[0] * m[3] - m[1] * m[2]; return [m[3] / det, -m[1] / det, -m[2] / det, m[0] / det,
    (m[2] * m[5] - m[3] * m[4]) / det, (m[1] * m[4] - m[0] * m[5]) / det]; },
  ap: (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]],
};

// ---- ảnh (giữ riêng, không đưa vào lịch sử hoàn tác) ----
AS.images = {};   // id -> { src, img, w, h, isSvg, svgText }
AS.loadImage = (id, src) => new Promise((res, rej) => {
  const img = new Image();
  img.onload = () => {
    const isSvg = src.startsWith('data:image/svg');
    let svgText = null;
    if (isSvg) { try { svgText = decodeURIComponent(escape(atob(src.split(',')[1]))); } catch (e) { svgText = null; } }
    AS.images[id] = { src, img, w: img.naturalWidth || 300, h: img.naturalHeight || 300, isSvg, svgText };
    res(AS.images[id]);
  };
  img.onerror = rej;
  img.src = src;
});
// SVG không có width/height -> lấy từ viewBox để ảnh có kích thước thật
AS.svgToDataURL = text => {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  const s = doc.documentElement;
  const vb = (s.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
  const num = v => parseFloat(v);
  if (vb.length === 4) {
    if (!num(s.getAttribute('width')) || /%/.test(s.getAttribute('width') || '')) s.setAttribute('width', vb[2]);
    if (!num(s.getAttribute('height')) || /%/.test(s.getAttribute('height') || '')) s.setAttribute('height', vb[3]);
  }
  const out = new XMLSerializer().serializeToString(s);
  return 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(out)));
};

// ================= BÁNH RĂNG & CAM =================
AS.pivotOf = (m, l) => { const g = l.joints.map(id => AS.J(m, id)).filter(Boolean); return g.find(j => j.ground) || g[0]; };

// Biên dạng răng thân khai (góc áp lực 20°), toạ độ cục bộ quanh tâm, răng số 0 nằm ở góc 0.
const gearCache = new Map();
AS.gearProfile = (z, mod, bl = 0.1) => {
  const key = z + '|' + mod + '|' + bl; if (gearCache.has(key)) return gearCache.get(key);
  const pa = AS.rad(20), rp = mod * z / 2, rb = rp * Math.cos(pa), ra = rp + mod, rf = Math.max(rp - 1.25 * mod, 0.5);
  const inv = a => Math.tan(a) - a, invP = inv(pa);
  const half = Math.PI / (2 * z) - bl / (2 * rp);                   // nửa bề dày răng (góc) ở vòng chia
  const phiR = r => { const a = Math.acos(Math.min(1, rb / Math.max(r, rb))); return -half - invP + inv(a); };
  const pts = [], r0 = Math.max(rb, rf);
  for (let k = 0; k < z; k++) {
    const base = 2 * Math.PI * k / z, flank = [];
    for (let i = 0; i <= 8; i++) { const r = r0 + (ra - r0) * i / 8; flank.push([r, phiR(r)]); }
    const P = (r, a) => [r * Math.cos(base + a), r * Math.sin(base + a)];
    pts.push(P(rf, flank[0][1]));                                    // chân răng phải
    flank.forEach(([r, a]) => pts.push(P(r, a)));
    const aT = flank[8][1]; for (let i = 1; i < 4; i++) pts.push(P(ra, aT + (-2 * aT) * i / 4));
    for (let i = 8; i >= 0; i--) pts.push(P(flank[i][0], -flank[i][1]));
    pts.push(P(rf, -flank[0][1]));
    const a1 = -flank[0][1], a2 = 2 * Math.PI / z + flank[0][1];      // cung chân răng tới răng kế
    for (let i = 1; i < 4; i++) pts.push(P(rf, a1 + (a2 - a1) * i / 4));
  }
  const g = { pts, rp, ra, rf, rb };
  gearCache.set(key, g); return g;
};

// Cam đĩa: độ nâng s(ψ) theo các đoạn [góc cuối (°), độ nâng (mm), kiểu]; đoạn đầu bắt đầu từ 0° với độ nâng của đoạn cuối.
AS.CAM_PRESETS = {
  ecc:   { label: 'Lệch tâm (lên xuống đều)', segs: h => [[180, h, 'harm'], [360, 0, 'harm']] },
  snail: { label: 'Ốc sên (nâng chậm, rơi nhanh — búa gõ)', segs: h => [[320, h, 'cyc'], [360, 0, 'cyc']] },
  dwell: { label: 'Nâng – nghỉ – hạ – nghỉ', segs: h => [[90, h, 'cyc'], [180, h, 'cyc'], [270, 0, 'cyc'], [360, 0, 'cyc']] },
  two:   { label: '2 vấu (2 nhịp / vòng)', segs: h => [[90, h, 'harm'], [180, 0, 'harm'], [270, h, 'harm'], [360, 0, 'harm']] },
  three: { label: '3 vấu (3 nhịp / vòng)', segs: h => [[60, h, 'harm'], [120, 0, 'harm'], [180, h, 'harm'], [240, 0, 'harm'], [300, h, 'harm'], [360, 0, 'harm']] },
};
AS.CAM_CURVES = { harm: 'Điều hoà (cos)', cyc: 'Cycloid (êm nhất)', lin: 'Tuyến tính' };
AS.camLift = (cam, psiDeg) => {
  const segs = cam.segs; let a0 = 0, s0 = segs[segs.length - 1][1];
  const p = AS.mod(psiDeg, 360);
  for (const [a1, s1, kind] of segs) {
    if (p <= a1 || a1 >= 360) {
      const u = a1 > a0 ? Math.max(0, Math.min(1, (p - a0) / (a1 - a0))) : 1;
      const f = kind === 'lin' ? u : kind === 'cyc' ? u - Math.sin(2 * Math.PI * u) / (2 * Math.PI) : 0.5 * (1 - Math.cos(Math.PI * u));
      return s0 + (s1 - s0) * f;
    }
    a0 = a1; s0 = s1;
  }
  return s0;
};
// -> { pts: biên dạng (đã trừ bán kính con lăn), pitch: đường tâm con lăn, rhoMin, rmax } quanh tâm, chưa xoay pha
const camCache = new Map();
AS.camProfile = cam => {
  const key = JSON.stringify([cam.rb, cam.rr, cam.segs]); if (camCache.has(key)) return camCache.get(key);
  const n = 720, P = [];
  for (let i = 0; i < n; i++) { const a = 2 * Math.PI * i / n, R = cam.rb + cam.rr + AS.camLift(cam, AS.deg(a)); P.push([R * Math.cos(a), R * Math.sin(a)]); }
  const pts = [], rho = [];
  for (let i = 0; i < n; i++) {
    const a = P[(i - 1 + n) % n], b = P[(i + 1) % n], c = P[i];
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
    pts.push([c[0] - cam.rr * dy / L, c[1] + cam.rr * dx / L]);
    // bán kính cong (3 điểm)
    const ab = Math.hypot(c[0] - a[0], c[1] - a[1]), bc = Math.hypot(b[0] - c[0], b[1] - c[1]), cr = (c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0]);
    rho.push(Math.abs(cr) > 1e-12 ? ab * bc * L / (2 * Math.abs(cr)) * Math.sign(cr) : Infinity);
  }
  const convex = rho.filter(r => r > 0);
  const r = { pts, pitch: P, rhoMin: convex.length ? Math.min(...convex) : Infinity, rmax: Math.max(...P.map(p => Math.hypot(p[0], p[1]))) };
  camCache.set(key, r); return r;
};
// khoảng cách từ điểm tới đa giác kín; trả về [d, cx, cy]
AS.polyDist = (P, x, y) => {
  let best = Infinity, bx = 0, by = 0;
  for (let i = 0, k = P.length - 1; i < P.length; k = i++) {
    const ax = P[k][0], ay = P[k][1], dx = P[i][0] - ax, dy = P[i][1] - ay, L = dx * dx + dy * dy;
    let t = L ? ((x - ax) * dx + (y - ay) * dy) / L : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const qx = ax + t * dx, qy = ay + t * dy, d = (x - qx) * (x - qx) + (y - qy) * (y - qy);
    if (d < best) { best = d; bx = qx; by = qy; }
  }
  return [Math.sqrt(best), bx, by];
};
// hình cam/bánh răng trong toạ độ THIẾT KẾ (quanh khớp tâm, có xoay pha)
AS.wheelPts = (m, l) => {
  const c = AS.pivotOf(m, l); if (!c) return null;
  let pts, ph;
  if (l.gear) { pts = AS.gearProfile(l.gear.z, l.gear.module, m.settings.gearBL).pts; ph = AS.rad(l.gear.phase || 0); }
  else if (l.cam) { pts = AS.camProfile(l.cam).pts; ph = AS.rad(l.cam.phase || 0); }
  else return null;
  const co = Math.cos(ph), si = Math.sin(ph);
  return pts.map(p => [c.x + co * p[0] - si * p[1], c.y + si * p[0] + co * p[1]]);
};
const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };
AS.gcd = gcd;
// xoay pha bánh B để răng ăn khớp đúng với bánh A (cùng mô-đun)
AS.alignGear = function (m, A, B) {
  const ca = AS.pivotOf(m, A), cb = AS.pivotOf(m, B), al = Math.atan2(cb.y - ca.y, cb.x - ca.x);
  const pa = AS.rad(A.gear.phase || 0);
  B.gear.phase = +AS.mod(AS.deg(al + Math.PI + Math.PI / B.gear.z - (pa - al) * A.gear.z / B.gear.z), 360).toFixed(4);
};

// ---- ăn khớp bánh răng theo hình học ----
// cặp "ext" chỉ có hiệu lực khi khoảng cách tâm đúng (trong dung sai); tách ra là quay độc lập
AS.gearMesh = function (m, gp) {
  const a = AS.L(m, gp.a), b = AS.L(m, gp.b);
  if (!a || !b || !a.gear || !b.gear) return { ok: false, bad: true };
  const pa = AS.pivotOf(m, a), pb = AS.pivotOf(m, b);
  if (!pa || !pb || !pa.ground || !pb.ground || pa.id === pb.id) return { ok: false, a, b, why: 'tâm' };
  if (gp.type === 'belt') return { ok: true, a, b };
  const want = (a.gear.z + b.gear.z) * a.gear.module / 2, have = AS.dist(pa, pb);
  const sameMod = Math.abs(a.gear.module - b.gear.module) < 1e-6, tol = Math.max(0.25, 0.15 * a.gear.module);
  return { ok: sameMod && Math.abs(have - want) <= tol, a, b, want, have, sameMod, exact: Math.abs(have - want) < 0.05 };
};
// tìm bánh răng để "hút" vào: g = {z, module}, (x, y) là tâm dự kiến; trả về tâm đã snap
AS.gearSnap = function (m, g, x, y, tol, skipIds = []) {
  let best = null;
  m.links.forEach(o => {
    if (!o.gear || skipIds.includes(o.id) || Math.abs(o.gear.module - g.module) > 1e-6) return;
    const c = AS.pivotOf(m, o); if (!c || !c.ground) return;
    const want = (o.gear.z + g.z) * g.module / 2, d = Math.hypot(x - c.x, y - c.y), err = Math.abs(d - want);
    if (err < tol && (!best || err < best.err)) {
      const a = d > 1e-9 ? Math.atan2(y - c.y, x - c.x) : 0;
      best = { err, other: o, cx: c.x, cy: c.y, r: want, x: +(c.x + want * Math.cos(a)).toFixed(4), y: +(c.y + want * Math.sin(a)).toFixed(4) };
    }
  });
  return best;
};
// sau khi kéo/đặt bánh răng: bỏ cặp đã tách xa, tự ghép cặp khi tâm đúng khoảng cách
AS.syncGearPairs = function (m, movedIds) {
  const out = { removed: [], added: [] };
  m.gearPairs = (m.gearPairs || []).filter(gp => {
    if (!movedIds.includes(gp.a) && !movedIds.includes(gp.b)) return true;
    const r = AS.gearMesh(m, gp); if (r.bad) return false;
    if (!r.ok) { out.removed.push(r.a.name + ' – ' + r.b.name); return false; }
    return true;
  });
  movedIds.forEach(id => {
    const l = AS.L(m, id); if (!l || !l.gear) return;
    m.links.forEach(o => {
      if (o === l || !o.gear || m.gearPairs.some(gp => (gp.a === l.id && gp.b === o.id) || (gp.a === o.id && gp.b === l.id))) return;
      const gp = { a: o.id, b: l.id, type: 'ext' }, r = AS.gearMesh(m, gp);
      if (r.ok && r.exact) { m.gearPairs.push(gp); AS.alignGear(m, o, l); out.added.push(o.name + ' – ' + l.name); }
    });
  });
  return out;
};
AS.hexA = (c, a) => {
  const h = /^#([0-9a-f]{6})$/i.exec(c || ''); if (!h) return `rgba(82,96,109,${a})`;
  const n = parseInt(h[1], 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};

// ---- đĩa lệch tâm & hình thật của khâu ----
// Đĩa lệch tâm thay cho chốt khuỷu: tâm đĩa = khớp, trục motor đi xuyên đĩa nên trục thẳng suốt nhiều lát.
AS.eccCrank = (m, j) => AS.linksOf(m, j.id).find(l => l.joints.some(id => (AS.J(m, id) || {}).ground));
AS.eccR = (m, j) => { const l = AS.eccCrank(m, j); return l ? AS.dist(j, AS.pivotOf(m, l)) : 4; };
// bao lồi của các hình tròn (bán kính riêng từng điểm)
AS.capsule = (pts, rs, n = 28) => AS.hull(pts.flatMap((p, i) => Array.from({ length: n }, (_, k) => [p[0] + rs[i] * Math.cos(2 * Math.PI * k / n), p[1] + rs[i] * Math.sin(2 * Math.PI * k / n)])));
AS.bodyIds = (m, l) => { const ids = l.joints.filter(id => { const j = AS.J(m, id); return j && (j.hw !== 'none' || j.body); }); return ids.length ? ids : l.joints.slice(0, 1); };
AS.hasEcc = (m, l) => l.joints.some(id => (AS.J(m, id) || {}).hw === 'ecc');
// các miếng tạo nên khâu, toạ độ thiết kế: [{ pts, disc? }]
AS.linkPolys = (m, l, n) => {
  if (l.shape) return [{ pts: l.shape }];
  if (l.gear || l.cam) return [{ pts: AS.wheelPts(m, l) }];
  const js = AS.bodyIds(m, l).map(id => AS.J(m, id)), ecc = js.filter(j => j.hw === 'ecc'), rod = m.settings.fitFree;
  if (ecc.length && AS.eccCrank(m, ecc[0]) === l) return ecc.map(j => ({ disc: j.id, pts: AS.capsule([[j.x, j.y]], [(AS.holeD(m, j) - rod) / 2], n || 40) }));
  return [{ pts: AS.capsule(js.map(j => [j.x, j.y]), js.map(j => j.hw === 'ecc' ? Math.max(l.width / 2, AS.holeD(m, j) / 2 + m.settings.wall) : l.width / 2), n) }];
};
