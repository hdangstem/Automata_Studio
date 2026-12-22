'use strict';
// Khung nhìn 3D (WebGL thuần, không cần thư viện): mỗi khâu là một tấm ván dày thật, tự xếp lớp để không đè nhau.
// Dãy lát (m.array): nhân cơ cấu dọc theo trục motor, mỗi lát lệch pha một chút -> chuyển động sóng.
(function () {
  const AS = window.AS, bbox = AS.bbox;

  // ================= DỮ LIỆU LÁT =================
  AS.newArray = () => ({ n: 1, dz: 0, phase: 15, profile: 'even', skin: null, skinMode: 'solid', decor: null });
  AS.PROFILES = { even: 'Đều nhau', leaf: 'Hình lá (giữa dài, hai đầu ngắn)', manta: 'Cá đuối (vát nhọn về sau)' };
  AS.arr = m => m.array || { n: 1, dz: 0, phase: 0, profile: 'even', skin: null };
  // hệ số dài của đầu mút ở lát i
  AS.tipScale = (m, i) => {
    const a = AS.arr(m); if (a.n < 2 || a.profile === 'even') return 1;
    const u = i / (a.n - 1);
    return a.profile === 'leaf' ? Math.max(0.15, Math.sin(Math.PI * u)) : Math.max(0.1, Math.pow(Math.sin(Math.PI * Math.pow(u, 0.75)), 1.1));
  };
  AS.isTip = j => j.hw === 'none' && !!j.body;
  // điểm neo của đầu mút = khớp có lỗ đầu tiên trên cùng khâu
  AS.tipAnchor = (m, j) => { const l = AS.linksOf(m, j.id)[0]; return l && l.joints.map(id => AS.J(m, id)).find(o => o && o.hw !== 'none'); };
  AS.sliceModel = (m, i) => {                      // bản sao của cơ cấu với đầu mút co theo lát i
    const f = AS.tipScale(m, i); if (f === 1) return m;
    return Object.assign({}, m, { joints: m.joints.map(j => { if (!AS.isTip(j)) return j; const a = AS.tipAnchor(m, j); return a ? Object.assign({}, j, { x: a.x + (j.x - a.x) * f, y: a.y + (j.y - a.y) * f }) : j; }) });
  };

  // Tấm dẫn trượt: treo trên các khớp đất (trừ trục motor nếu được), có rãnh cho từng con trượt đi hết hành trình
  AS.guidePlate = function (m, sim) {
    const sl = m.joints.filter(j => j.slider && AS.holeD(m, j) > 0); if (!sl.length || sim.static) return null;
    const mot = m.driver && m.driver.pivot, all = m.joints.filter(j => j.ground && AS.holeD(m, j) > 0), oth = all.filter(j => j.id !== mot), gs = oth.length ? oth : all, w = m.settings.wall;
    const slots = sl.map(j => {
      const a = AS.rad(j.slider.angle || 0), ux = Math.cos(a), uy = Math.sin(a), r = AS.holeD(m, j) / 2; let lo = 0, hi = 0;
      sim.frames.forEach(f => { if (!f) return; const p = AS.jointPos(sim, f, j.id), d = (p.x - j.x) * ux + (p.y - j.y) * uy; lo = Math.min(lo, d); hi = Math.max(hi, d); });
      const A = [j.x + ux * (lo - 1), j.y + uy * (lo - 1)], B = [j.x + ux * (hi + 1), j.y + uy * (hi + 1)];
      return { a: A, b: B, r, pts: AS.capsule([A, B], [r, r], 40) };
    });
    const C = gs.map(j => [[j.x, j.y], AS.holeD(m, j) / 2 + w]).concat(slots.flatMap(q => [[q.a, q.r + w], [q.b, q.r + w]]));
    const pts = AS.capsule(C.map(c => c[0]), C.map(c => c[1]), 40), holes = gs.concat(all.filter(j => !gs.includes(j) && AS.inPoly(pts, j.x, j.y)));
    return { pts, slots, holes };
  };

  // ================= WEBGL =================
  const VS = `attribute vec3 p;attribute vec3 n;uniform mat4 M,V;varying vec3 N,W;void main(){vec4 w=M*vec4(p,1.);W=w.xyz;N=mat3(M)*n;gl_Position=V*w;}`;
  const FS = `precision mediump float;varying vec3 N,W;uniform vec4 c;uniform vec3 back,eye;uniform float two;
    void main(){vec3 n=normalize(N),e=normalize(eye-W);vec3 col=c.rgb;if(two>.5){if(dot(n,e)<0.)n=-n;if(!(n.y>0.))col=back;}
    float d=max(dot(n,normalize(vec3(.35,.85,.55))),0.),h=.5+.5*n.y;float s=pow(max(dot(n,normalize(e+normalize(vec3(.35,.85,.55)))),0.),30.)*.12;
    gl_FragColor=vec4(col*(.42+.2*h+.48*d)+s,c.a);}`;
  let cv, gl, pr, loc, dyn, dynIdx; const cache = new Map();
  const cam = AS.cam3 = { yaw: 0.65, pitch: 0.42, dist: 600, tx: 0, ty: 0, tz: 0 };
  function init() {
    cv = document.getElementById('cv3'); gl = cv.getContext('webgl', { antialias: true, preserveDrawingBuffer: true }); if (!gl) return false;
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
    loc = { p: gl.getAttribLocation(pr, 'p'), n: gl.getAttribLocation(pr, 'n') }; ['M', 'V', 'c', 'back', 'eye', 'two'].forEach(k => loc[k] = gl.getUniformLocation(pr, k));
    gl.enableVertexAttribArray(loc.p); gl.enableVertexAttribArray(loc.n); gl.enable(gl.DEPTH_TEST); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    dyn = gl.createBuffer(); dynIdx = gl.createBuffer(); bindMouse(); return true;
  }
  const area2 = AS.area2;
  const mkBuf = v => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); return { b, n: v.length / 6 }; };
  // khối lăng trụ từ đa giác (z 0..t); fan = 'c' lồi/hình sao quanh tâm, null = cắt tai
  function prism(P, t, center) {
    if (area2(P) < 0) P = P.slice().reverse();
    const v = [], tri = (a, b, c, z, nz) => [a, b, c].forEach(p => v.push(p[0], p[1], z, 0, 0, nz));
    if (center) for (let i = 0, k = P.length - 1; i < P.length; k = i++) { tri(center, P[k], P[i], t, 1); tri(center, P[i], P[k], 0, -1); }
    else AS.triangulate(P).forEach(([a, b, c]) => { tri(a, b, c, t, 1); tri(a, c, b, 0, -1); });
    for (let i = 0, k = P.length - 1; i < P.length; k = i++) {
      const a = P[k], b = P[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / L, ny = -(b[0] - a[0]) / L;
      [[a, 0], [b, 0], [b, t], [a, 0], [b, t], [a, t]].forEach(([p, z]) => v.push(p[0], p[1], z, nx, ny, 0));
    }
    return mkBuf(v);
  }
  function cone(r0, r1, L) {                      // dọc trục z, từ 0 tới L
    const v = [], n = 18, C = i => [Math.cos(2 * Math.PI * i / n), Math.sin(2 * Math.PI * i / n)];
    for (let i = 0; i < n; i++) { const a = C(i), b = C(i + 1), q = (c, r, z) => v.push(c[0] * r, c[1] * r, z, c[0], c[1], 0);
      q(a, r0, 0); q(b, r0, 0); q(b, r1, L); q(a, r0, 0); q(b, r1, L); q(a, r1, L);
      [[0, r0, -1], [L, r1, 1]].forEach(([z, r, s]) => { v.push(0, 0, z, 0, 0, s); (s > 0 ? [a, b] : [b, a]).forEach(c => v.push(c[0] * r, c[1] * r, z, 0, 0, s)); }); }
    return mkBuf(v);
  }
  function geo(key, make) { let g = cache.get(key); if (!g) { if (cache.size > 400) { cache.forEach(o => gl.deleteBuffer(o.b)); cache.clear(); } g = make(); cache.set(key, g); } return g; }
  const mul4 = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
  const aff = (T, z, sz = 1) => new Float32Array([T[0], T[1], 0, 0, T[2], T[3], 0, 0, 0, 0, sz, 0, T[4], T[5], z, 1]);
  const rgb = h => { const s = /^#[0-9a-f]{6}$/i.test(h) ? parseInt(h.slice(1), 16) : 0x8a9aab; return [(s >> 16) / 255, ((s >> 8) & 255) / 255, (s & 255) / 255]; };
  function draw(g, M, col, a = 1) {
    gl.bindBuffer(gl.ARRAY_BUFFER, g.b); gl.vertexAttribPointer(loc.p, 3, gl.FLOAT, false, 24, 0); gl.vertexAttribPointer(loc.n, 3, gl.FLOAT, false, 24, 12);
    gl.uniformMatrix4fv(loc.M, false, M); gl.uniform4f(loc.c, col[0], col[1], col[2], a); gl.uniform1f(loc.two, 0); gl.drawArrays(gl.TRIANGLES, 0, g.n);
  }
  const cyl = (x, y, z0, z1, r, col) => draw(geo('cyl' + r, () => cone(r, r, 1)), aff([1, 0, 0, 1, x, y], z0, z1 - z0), col);

  function viewProj(W, H) {
    const f = 1 / Math.tan(0.32), n = 5, fr = 8000, P = new Float32Array([f * H / W, 0, 0, 0, 0, f, 0, 0, 0, 0, (fr + n) / (n - fr), -1, 0, 0, 2 * fr * n / (n - fr), 0]);
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    const z = [sy * cp, sp, cy * cp], x = [cy, 0, -sy], y = [-sy * sp, cp, -cy * sp], e = [cam.tx + z[0] * cam.dist, cam.ty + z[1] * cam.dist, cam.tz + z[2] * cam.dist], d = (u, w) => u[0] * w[0] + u[1] * w[1] + u[2] * w[2];
    cam.x = x; cam.y = y; cam.eye = e;
    return mul4(P, new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -d(x, e), -d(y, e), -d(z, e), 1]));
  }

  // điểm thật → màn hình [x, y, khoảng cách tới mắt]; và tia nhìn qua một điểm màn hình [gốc, hướng đơn vị]
  AS.project3D = (p, W, H) => { const e = cam.eye, d = [p[0] - e[0], p[1] - e[1], p[2] - e[2]], z = [Math.sin(cam.yaw) * Math.cos(cam.pitch), Math.sin(cam.pitch), Math.cos(cam.yaw) * Math.cos(cam.pitch)], D = -(d[0] * z[0] + d[1] * z[1] + d[2] * z[2]); if (D < 1) return null; const k = H / 2 / Math.tan(.32) / D, o = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2]; return [W / 2 + o(d, cam.x) * k, H / 2 - o(d, cam.y) * k, Math.hypot(...d)]; };
  AS.ray3D = (x, y, W, H) => { const k = Math.tan(.32) / (H / 2), a = (x - W / 2) * k, b = (H / 2 - y) * k, z = [Math.sin(cam.yaw) * Math.cos(cam.pitch), Math.sin(cam.pitch), Math.cos(cam.yaw) * Math.cos(cam.pitch)], d = [0, 1, 2].map(i => cam.x[i] * a + cam.y[i] * b - z[i]), l = Math.hypot(...d); return [cam.eye, d.map(v => v / l)]; };

  const catmull = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  function spline(R, sub, dim) {                  // R: danh sách điểm [..dim]; nội suy trơn đi qua mọi điểm
    const o = [], n = R.length, at = i => R[Math.max(0, Math.min(n - 1, i))];
    for (let i = 0; i < n - 1; i++) for (let s = 0; s < sub; s++) { const q = []; for (let k = 0; k < dim; k++) q.push(catmull(at(i - 1)[k], at(i)[k], at(i + 1)[k], at(i + 2)[k], s / sub)); o.push(q); }
    o.push(R[n - 1].slice()); return o;
  }

  // vị trí (đã co đầu mút) của các khớp ở lát i
  function slicePos(m, sim, fr, i) {
    const f = AS.tipScale(m, i);
    return id => { const p = AS.jointPos(sim, fr, id); if (f === 1) return p; const j = AS.J(m, id); if (!AS.isTip(j)) return p; const a = AS.tipAnchor(m, j); if (!a) return p; const q = AS.jointPos(sim, fr, a.id); return { x: q.x + (p.x - q.x) * f, y: q.y + (p.y - q.y) * f }; };
  }
  AS.sliceFrame = (m, sim, kf, i) => AS.frameLerp(sim, sim.full ? kf + i * (AS.arr(m).phase || 0) / AS.stepDeg(sim) : kf);

  function drawSkin(st, pitch, z0, thick) {
    const m = st.m, sim = st.sim, a = AS.arr(m), ids = (a.skin || []).filter(id => AS.J(m, id)); if (a.n < 2 || ids.length < 2 || a.skinMode === 'off') return;
    const lift = 10; let rows = [];
    for (let i = 0; i < a.n; i++) { const pos = slicePos(m, sim, AS.sliceFrame(m, sim, st.kf, i), i); const P = ids.map(pos);
      rows.push(P.map((p, q) => {                 // nâng da theo pháp tuyến để không đâm qua xương sườn
        const u = P[Math.max(0, q - 1)], w = P[Math.min(P.length - 1, q + 1)], dx = w.x - u.x, dy = w.y - u.y, L = (Math.hypot(dx, dy) || 1) * (dx < 0 ? -1 : 1);
        return [p.x - dy / L * lift, p.y + dx / L * lift, z0 - i * pitch + thick / 2]; })); }
    if (a.decor === 'manta') {                    // bo đầu và đuôi cho ra dáng thân cá
      const ext = (row, dz, k) => row.map(p => [p[0] * k, lift + (p[1] - lift) * k, row[0][2] + dz]);
      const F = rows[0], B = rows[rows.length - 1];
      rows = [ext(F, pitch * 1.5, .12), ext(F, pitch * 1.25, .5), ext(F, pitch * .75, .82), ...rows, ext(B, -pitch * .9, .68), ext(B, -pitch * 2, .32), ext(B, -pitch * 3, .06)];
    }
    rows = rows.map(r => spline(r, 7, 3));
    const nc = rows[0].length, cols = []; for (let c = 0; c < nc; c++) cols.push(spline(rows.map(r => r[c]), 4, 3)); const nr = cols[0].length;
    const v = new Float32Array(nr * nc * 6), at = (r, c) => cols[Math.max(0, Math.min(nc - 1, c))][Math.max(0, Math.min(nr - 1, r))];
    for (let r = 0; r < nr; r++) for (let c = 0; c < nc; c++) {
      const p = at(r, c), u0 = at(r, c - 1), u1 = at(r, c + 1), w0 = at(r - 1, c), w1 = at(r + 1, c), ux = u1[0] - u0[0], uy = u1[1] - u0[1], uz = u1[2] - u0[2], wx = w1[0] - w0[0], wy = w1[1] - w0[1], wz = w1[2] - w0[2];
      let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const L = (Math.hypot(nx, ny, nz) || 1) * (ny < 0 ? -1 : 1);
      v.set([p[0], p[1], p[2], nx / L, ny / L, nz / L], (r * nc + c) * 6);
    }
    const key = nr + 'x' + nc; gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, dynIdx);
    if (dynIdx.key !== key) { const I = []; for (let r = 0; r < nr - 1; r++) for (let c = 0; c < nc - 1; c++) { const q = r * nc + c; I.push(q, q + 1, q + nc, q + 1, q + nc + 1, q + nc); } gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(I), gl.STATIC_DRAW); dynIdx.key = key; dynIdx.n = I.length; }
    gl.bindBuffer(gl.ARRAY_BUFFER, dyn); gl.bufferData(gl.ARRAY_BUFFER, v, gl.DYNAMIC_DRAW); gl.vertexAttribPointer(loc.p, 3, gl.FLOAT, false, 24, 0); gl.vertexAttribPointer(loc.n, 3, gl.FLOAT, false, 24, 12);
    const alpha = a.skinMode === 'glass' ? .38 : 1, top = [.16, .27, .4];
    gl.uniformMatrix4fv(loc.M, false, aff([1, 0, 0, 1, 0, 0], 0)); gl.uniform1f(loc.two, 1); gl.uniform3f(loc.back, .93, .95, .97); gl.uniform4f(loc.c, top[0], top[1], top[2], alpha);
    if (alpha < 1) { gl.enable(gl.BLEND); gl.depthMask(false); } gl.drawElements(gl.TRIANGLES, dynIdx.n, gl.UNSIGNED_SHORT, 0); if (alpha < 1) { gl.disable(gl.BLEND); gl.depthMask(true); }
    if (a.decor === 'manta') {
      const zf = z0 + pitch * 1.1 + thick / 2, zb = z0 - (a.n - 1 + 2.7) * pitch + thick / 2;
      draw(geo('tail', () => cone(2.6, .4, 130)), new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, -.06, -1, 0, 0, lift, zb, 1]), top);
      [1, -1].forEach(s => draw(geo('horn', () => cone(5, 2, 30)), new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, -s * .25, -.12, 1, 0, s * 24, lift - 1, zf - 6, 1]), top));
    }
  }

  AS.render3D = function (st) {
    if (!gl && !init()) { AS.toast('Trình duyệt không hỗ trợ WebGL nên không xem 3D được.'); AS.setView('2d'); return; }
    const dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight; if (!W || !H) return;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(.955, .963, .973, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(loc.V, false, viewProj(W, H)); gl.uniform3f(loc.eye, ...cam.eye);
    const m = st.m, sim = st.sim, s = m.settings; if (m.rig) { drawParts(st); return; } if (!m.links.length) return;
    const Lx = AS.layers(st), a = AS.arr(m), t = s.sheet, pitch = AS.arrPitch(st), n = Math.max(1, a.n), z0 = (n - 1) * pitch / 2, len = (n - 1) * pitch + Lx.thick;
    const steel = [.72, .75, .79], wood = [.8, .66, .46], hideTop = n > 1 && a.skin && a.skin.length && a.skinMode === 'solid';
    for (let i = 0; i < n; i++) {
      const fr = AS.sliceFrame(m, sim, st.kf, i), z = z0 - i * pitch, sm = AS.sliceModel(m, i), f = AS.tipScale(m, i);
      Lx.items.forEach((it, q) => {
        const l = it.link, tip = f !== 1 && l.joints.some(id => AS.isTip(AS.J(m, id)));
        const g = geo([st.modelKey, l.id, q, t, tip ? i : ''].join('|'), () => { const poly = tip ? AS.linkPolys(sm, l)[0].pts : it.poly, c = AS.pivotOf(m, l);
          return prism(poly, t * .94, it.star ? [c.x, c.y] : l.shape ? null : poly.reduce((o, p) => [o[0] + p[0] / poly.length, o[1] + p[1] / poly.length], [0, 0])); });
        const proud = it.disc ? .5 : 0;
        draw(g, aff(AS.bodyMatrix(sim, it.bi, fr), z + it.slot * t - proud / 2, 1 + proud / t), it.disc ? wood : rgb(AS.linkColor(m, l)));
      });
      // chốt nối: xuyên từ lớp thấp nhất tới lớp cao nhất của các khâu trên khớp
      m.joints.forEach(j => {
        if (j.hw === 'none' || j.hw === 'ecc' || j.ground) return; const own = Lx.items.filter(it => it.link.joints.includes(j.id) && !it.disc).map(it => it.slot); if (!own.length) return;
        if (j.slider) own.push(Lx.guide); if (j.cam) { const c = Lx.items.find(it => it.link.id === j.cam); if (c) { own.push(c.slot); const p = AS.jointPos(sim, fr, j.id); cyl(p.x, p.y, z + c.slot * t, z + (c.slot + 1) * t, c.link.cam.rr, steel); } }
        const p = AS.jointPos(sim, fr, j.id), r = Math.min(AS.holeD(m, j) / 2 || 1.5, 5); cyl(p.x, p.y, z + Math.min(...own) * t - 1.2, z + (Math.max(...own) + 1) * t + 1, r, steel);
      });
      const gp = Lx.guide >= 0 && guide(st);
      if (gp) {
        const pc = gp.pts.reduce((o, p) => [o[0] + p[0] / gp.pts.length, o[1] + p[1] / gp.pts.length], [0, 0]);
        draw(geo([st.modelKey, 'guide'].join('|'), () => prism(gp.pts, t * .94, pc)), aff([1, 0, 0, 1, 0, 0], z + Lx.guide * t), wood);
        gp.slots.forEach((q, k) => draw(geo([st.modelKey, 'slot', k].join('|'), () => prism(q.pts, t * .96, q.a)), aff([1, 0, 0, 1, 0, 0], z + Lx.guide * t), [.3, .24, .17]));
      }
    }
    // trục đất: ló ra phía không bị khâu nào quét qua; motor ở đầu ló ra
    const pb = (m.parts || []).length ? AS.buildParts(st) : null, frame = pb && pb.list.some(o => /^Khung/.test(o.name)), hasMotor = pb && pb.ctx.shaftEnd;
    m.joints.forEach(j => { if (!j.ground || j.hw === 'none') return; const drv = m.driver && m.driver.pivot === j.id, r = AS.pinD(m, j) / 2 || 2, fro = n > 1 || Lx.side[j.id] === 'trước', bk = n > 1 || Lx.side[j.id] !== 'trước', own = Lx.items.filter(it => it.link.joints.includes(j.id)).map(it => it.slot);
      const zb = bk ? -(n - 1) * pitch / 2 - 1 - (frame ? s.sheet + 4 : 7) : z0 + Math.min(...own, Lx.slots) * s.sheet - 1, zf = fro ? z0 + Lx.thick + 1 + (frame ? s.sheet + 4 : 5) : z0 + (Math.max(...own, 0) + 1) * s.sheet + 1, mo = drv && hasMotor ? hasMotor : null;
      if (!(drv && pb && pb.ctx.key && pb.ctx.key.w)) cyl(j.x, j.y, mo && mo < 0 ? Math.min(zb, mo) : zb, mo && mo > 0 ? Math.max(zf, mo) : zf, r, steel);
      if (drv && !mo && !fro) cyl(j.x, j.y, zb - 26, zb, 11, [.35, .39, .45]);
      if (drv && !mo && fro && bk) cyl(j.x, j.y, zb - 26, zb, 11, [.35, .39, .45]);
      if (drv && !mo && fro && !bk) cyl(j.x, j.y, zf, zf + 26, 11, [.35, .39, .45]); }); drawParts(st);
    if (!sim.static) drawSkin(st, pitch, z0, Lx.thick);
  };
  // bộ phận thư viện và cơ cấu không gian: mỗi chi tiết một lưới, đặt bằng ma trận
  function drawParts(st) {
    if (!st.m.rig && !(st.m.parts || []).length) return;
    AS.buildParts(st).list.forEach((o, i) => { if (o.hide3d || o.hide || (st.hidePart && st.hidePart(o))) return; const g = geo(st.modelKey + '|P' + i, () => mkBuf(o.verts())); (o.place ? o.place(st.kf) : o.M).forEach(M => draw(g, new Float32Array(M), o.color)); });
  }
  function guide(st) { if (!st._gd || st._gd.key !== st.simSeq) st._gd = { key: st.simSeq, r: AS.guidePlate(st.m, st.sim) }; return st._gd.r; }

  AS.fit3D = function () {
    const st = AS.st, m = st.m; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, zz = 0, zc = 0;
    if (m.rig || (m.parts || []).length) { let a = 1e9, b = -1e9; AS.buildParts(st).list.forEach(o => { if (o.hide3d) return; const v = o.verts(); (o.place ? o.place(0) : o.M).forEach(M => { for (let i = 0; i < v.length; i += 6 * Math.max(1, Math.floor(v.length / 1800))) { const p = AS.m4.ap(M, [v[i], v[i + 1], v[i + 2]]); x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); a = Math.min(a, p[2]); b = Math.max(b, p[2]); } }); }); if (b > a) { zz = b - a; zc = (a + b) / 2; } }
    if (!m.rig) AS.layers(st).items.forEach(it => { const b = bbox(it.poly); x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]); x1 = Math.max(x1, b[2]); y1 = Math.max(y1, b[3]); });
    if (x0 > x1) { x0 = y0 = -50; x1 = y1 = 50; }
    const c = document.getElementById('cv3'), asp = Math.min(1, (c.clientWidth || 1) / (c.clientHeight || 1)), len = m.rig ? zz * .6 : Math.max(zz * .8, (AS.arr(m).n - 1) * AS.arrPitch(st));
    Object.assign(cam, { tx: (x0 + x1) / 2, ty: (y0 + y1) / 2, tz: zc, dist: Math.hypot(x1 - x0, y1 - y0, len) / 2 / Math.sin(0.32 * asp) * 1.0 + 20 }); st.dirty = true;
  };
  AS.camView = k => { const V = { iso: [.65, .42], front: [0, 0.02], side: [Math.PI / 2, .05], top: [0, 1.5] }[k]; cam.yaw = V[0]; cam.pitch = V[1]; AS.fit3D(); };
  function bindMouse() {
    let d = null; cv.oncontextmenu = e => e.preventDefault();
    cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); d = { x: e.clientX, y: e.clientY, pan: e.button !== 0 || e.shiftKey }; });
    cv.addEventListener('pointermove', e => { if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY;
      if (d.pan) { const k = cam.dist * 2 * Math.tan(.32) / cv.clientHeight; ['tx', 'ty', 'tz'].forEach((q, i) => cam[q] += (-cam.x[i] * dx + cam.y[i] * dy) * k); }
      else { cam.yaw -= dx * .008; cam.pitch = Math.max(-1.5, Math.min(1.5, cam.pitch + dy * .008)); } AS.st.dirty = true; });
    ['pointerup', 'pointercancel'].forEach(t => cv.addEventListener(t, () => d = null));
    cv.addEventListener('wheel', e => { e.preventDefault(); cam.dist = Math.max(40, Math.min(5000, cam.dist * Math.exp(e.deltaY * .001))); AS.st.dirty = true; }, { passive: false });
  }
})();
