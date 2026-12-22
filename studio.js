#!/usr/bin/env node
'use strict';
// Lệnh "studio": người và Claude cùng làm trên một dự án. Dùng chung đúng bộ giải, bộ phận và phần xuất file của app.
// node studio.js            → danh sách lệnh
const fs = require('fs'), path = require('path'), http = require('http'), crypto = require('crypto');
const ROOT = __dirname, DA = path.join(ROOT, 'du_an'), PORT = +process.env.STUDIO_PORT || 8770;
global.window = global;
for (const f of ['model', 'solid', 'solver', 'render', 'layers', 'view3d', 'shaft', 'parts', 'rig', 'cambox', 'templates', 'io', 'nest', 'optimize', 'clash', 'scale']) require('vm').runInThisContext(fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8'), { filename: f + '.js' });
const AS = global.AS || global.window.AS, F = (v, d = 1) => +(+v).toFixed(d);

// số đo máy cắt dùng chung: giá trị ban đầu cho dự án mới
const MAY = path.join(ROOT, 'may_cat.json'); try { AS.MACHINE = JSON.parse(fs.readFileSync(MAY, 'utf8')); } catch (e) { /* chưa đặt */ }

// ================= FILE =================
const dir = s => { if (!/^[a-z0-9][a-z0-9-]{0,60}$/.test(s || '')) throw new Error('Tên dự án không hợp lệ: ' + s); return path.join(DA, s); };
const file = s => path.join(dir(s), 'du_an.json');
const slugify = t => (t || 'du-an').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'du-an';
const revOf = t => crypto.createHash('sha1').update(t).digest('hex').slice(0, 10);
const readJ = f => JSON.parse(fs.readFileSync(f, 'utf8'));
// mỗi khớp / khâu / bộ phận một dòng: dễ đọc, dễ sửa tay, git diff gọn
function fmt(m) {
  const J = JSON.stringify; return '{\n' + Object.entries(m).map(([k, v]) => Array.isArray(v) && v.length && typeof v[0] === 'object' ? ` ${J(k)}: [\n${v.map(x => '  ' + J(x)).join(',\n')}\n ]` : k === 'rig' && v ? ` "rig": {\n${Object.entries(v).map(([a, b]) => a === 'chain' ? `  "chain": [\n${b.map(x => '   ' + J(x)).join(',\n')}\n  ]` : `  ${J(a)}: ${J(b)}`).join(',\n')}\n }` : ` ${J(k)}: ${J(v)}`).join(',\n') + '\n}\n';
}
function write(f, t) { fs.mkdirSync(path.dirname(f), { recursive: true }); const tmp = f + '.tmp'; fs.writeFileSync(tmp, t); fs.renameSync(tmp, f); }
function snapshot(slug) {                          // giữ 40 bản gần nhất để hoàn tác
  const f = file(slug); if (!fs.existsSync(f)) return; const d = path.join(dir(slug), 'lich_su'); fs.mkdirSync(d, { recursive: true });
  const L = fs.readdirSync(d).sort(), t = fs.readFileSync(f, 'utf8'); if (L.length && fs.readFileSync(path.join(d, L[L.length - 1]), 'utf8') === t) return;
  fs.writeFileSync(path.join(d, Date.now() + '.json'), t); L.slice(0, Math.max(0, L.length - 39)).forEach(x => fs.unlinkSync(path.join(d, x)));
}
const isM = m => m && Array.isArray(m.joints) && Array.isArray(m.links) && m.settings;
const list = () => !fs.existsSync(DA) ? [] : fs.readdirSync(DA).filter(s => fs.existsSync(path.join(DA, s, 'du_an.json'))).map(s => { let m = {}; try { m = readJ(file(s)); } catch (e) { m = { name: s + ' (file hỏng)' }; } const a = m.array; return { slug: s, name: m.name || s, kind: m.rig ? (AS.RIG_KINDS[m.rig.kind] || { label: 'trục khuỷu 3D' }).label : a && a.n > 1 ? a.n + ' lát 3D' : 'phẳng', t: fs.statSync(file(s)).mtimeMs }; }).sort((a, b) => b.t - a.t);
const uniq = s => { let q = s, i = 2; while (fs.existsSync(path.join(DA, q))) q = s + '-' + i++; return q; };

// trộn 3 chiều: base → a (đã lưu) và b (mới gửi). Chỗ chỉ một bên sửa thì giữ bên đó; cùng sửa một ô thì bản gửi sau thắng
function merge3(o, a, b) {
  const J = JSON.stringify; if (J(a) === J(b) || J(o) === J(a)) return b; if (J(o) === J(b)) return a;
  const ids = v => Array.isArray(v) && v.length && v.every(x => x && typeof x === 'object' && x.id), obj = v => v && typeof v === 'object' && !Array.isArray(v);
  if ((ids(a) || ids(b)) && Array.isArray(a) && Array.isArray(b)) { const g = (v, id) => (v || []).find(x => x.id === id), all = [...b.map(x => x.id), ...a.map(x => x.id).filter(i => !g(b, i))];
    return all.map(id => { const O = g(o, id), A = g(a, id), B = g(b, id); if (A && B) return merge3(O || {}, A, B); if (O) { const kept = A || B; return J(kept) === J(O) ? null : kept; } return A || B; }).filter(Boolean); }
  if (obj(a) && obj(b)) { const r = {}; new Set([...Object.keys(a), ...Object.keys(b)]).forEach(k => { const v = merge3((o || {})[k], a[k], b[k]); if (v !== undefined) r[k] = v; }); return r; }
  return b;
}

// ================= TRẠNG THÁI TÍNH TOÁN =================
let seq = 0;
function load(slug) { if (!fs.existsSync(file(slug))) throw new Error(`Không có dự án "${slug}". Xem: node studio.js ds`); const m = readJ(file(slug)); if (!m.settings.make) m.settings.make = 'in3d'; if (m.settings.kerf == null) m.settings.kerf = 0; if (m.settings.tabAdd) m.settings.kerf += m.settings.tabAdd / 2; delete m.settings.tabAdd; m.settings = Object.assign(AS.newModel().settings, m.settings); m.parts = m.parts || []; m.gearPairs = m.gearPairs || []; m.arts = m.arts || []; return m; }
function state(m) {
  const st = { m, simSeq: ++seq, k: 0, kf: 0 }; if (m.rig) { st.sim = AS.rigSim(m); st.A = AS.rigAnalyze(m, st.sim); } else { AS.autoPicks(m); st.sim = AS.simulate(m); st.A = AS.analyze(m, st.sim); }
  if (!m.rig && !st.sim.static) st.A.hits = AS.layers(st).hits; (st.A.hits || []).forEach(h => st.A.warn.push(h.text)); if (m.rig || m.parts.length) AS.buildParts(st).warn.forEach(w => st.A.warn.push(w)); return st;
}
const jt = (m, j) => m.driver && m.driver.pivot === j.id ? 'motor' : j.ground ? 'đất' : j.slider ? `trượt${j.slider.angle}°` : j.hw === 'none' ? 'điểm' : '';
function summary(slug, m) {
  const o = [], s = m.settings, D = AS.newModel().settings, nm = id => (AS.J(m, id) || {}).name;
  o.push(`${m.name} [${slug}] rpm=${s.rpm} dir=${s.dir} ván=${s.sheet}`); const x = Object.keys(D).filter(k => !['rpm', 'dir', 'sheet', 'outLink', 'muJoint', 'speedJoint'].includes(k) && JSON.stringify(s[k]) !== JSON.stringify(D[k])); if (x.length) o.push('cài đặt khác mặc định: ' + x.map(k => `${k}=${JSON.stringify(s[k])}`).join(' '));
  if (m.rig && m.rig.kind === 'cam') { const R = m.rig; o.push(`hộp cam drive=${R.drive} shaft=${R.shaft || 'day'} hold=${R.hold || 'keo'} rig.box ` + Object.entries(R.box).map(q => q.join('=')).join(' ') + ' (0 = tự tính)'); R.items.forEach((it, i) => o.push(`rig.items.${i} ` + Object.entries(it).filter(([k]) => k !== 'id').map(([k, v]) => k + '=' + (k === 'svg' ? '(hình nhập)' : v)).join(' '))); }
  else if (m.rig) { const R = m.rig, f = q => Object.entries(q).map(([a, b]) => a + '=' + b).join(' '); o.push(`rig hs=${R.hs} d=${R.d} web=${R.web} wire=${R.wire} motor=${R.motor} shape=${R.shape}`, 'rig.body ' + f(R.body)); R.chain.forEach((c, i) => o.push(`rig.chain.${i} ${f(c)}`)); o.push('rig.box ' + f(R.box), 'rig.gear ' + f(R.gear)); }
  if (m.joints.length) o.push('khớp: ' + m.joints.map(j => `${j.name}(${F(j.x, 2)},${F(j.y, 2)}${jt(m, j) ? ' ' + jt(m, j) : ''}${j.hw !== 'none' ? ' ' + j.hw : ''}${j.cam ? ' cam:' + (AS.L(m, j.cam) || {}).name : ''})`).join(' '));
  m.links.forEach(l => o.push(`khâu "${l.name}": ${l.joints.map(nm).join('-')} rộng ${l.width}${AS.isCrank(m, l) ? ' MOTOR' : ''}${l.gear ? ` răng z=${l.gear.z} m=${l.gear.module}` : ''}${l.cam ? ` cam ${l.cam.preset} h=${l.cam.h} rb=${l.cam.rb}` : ''}`));
  if (m.array && m.array.n > 1) { const a = m.array; o.push(`array n=${a.n} phase=${a.phase} dz=${a.dz} profile=${a.profile} skinMode=${a.skinMode} decor=${a.decor || '-'} da=${(a.skin || []).map(nm).join('-') || 'không'}`); }
  if (m.parts.length) o.push('bộ phận: ' + m.parts.map(p => p.type + '{' + Object.entries(p.p || {}).map(([a, b]) => a + '=' + b).join(' ') + '}').join(' ')); if (m.arts.length) o.push('ảnh: ' + m.arts.map(a => `${a.name}→${a.body === 'ground' ? 'khung' : (AS.L(m, a.body) || {}).name}`).join(', '));
  return o.join('\n');
}
function report(st) {
  const { m, sim, A } = st, o = [], r = a => `${F(a[0])}…${F(a[1])}`;
  if (A.rig) o.push(`thân lên xuống ${r(A.rig.body)} mm, chúc ngửa ${r(A.rig.pitch)}°, cánh ${A.rig.segs.map(q => r(q) + '°').join(' | ')}, mút ${r(A.rig.tip)} mm, hở nhỏ nhất ${A.rig.near ? A.rig.near[0] + ' ' + F(A.rig.near[1]) + ' mm' : '-'}`);
  else if (A.cam) o.push(`hộp ${A.cam.box.join(' × ')} mm; ` + A.cam.map((c, i) => `cam ${i + 1} nâng ${F(c.h)} mm, dốc nhất ${F(c.p, 0)}°`).join('; '));
  else if (sim.static) o.push('chưa có motor'); else { o.push([sim.full ? 'quay hết vòng' : `CHỈ LẮC ${F((sim.hi - sim.lo) * AS.stepDeg(sim), 0)}°`, A.swing != null && `góc lắc ${F(A.swing)}°`, A.incFrac != null && `nhịp ${F(A.incFrac * 100, 0)}/${F(A.decFrac * 100, 0)}%`, A.muMin != null && `μmin ${F(A.muMin)}°`, A.speedMax != null && `vmax ${F(A.speedMax, 0)} mm/s`, A.clearMin != null && `khe hở ${F(A.clearMin)} mm`].filter(Boolean).join(', '));
    const L = AS.layers(st); o.push(`${L.slots + (L.guide >= 0 ? 1 : 0)} lớp ván, dày ${F(L.thick)} mm: ` + [...Array(L.slots)].map((_, s) => `[${s + 1}] ` + L.items.filter(i => i.slot === s).map(i => i.disc ? 'đĩa ' + AS.J(m, i.disc).name : i.link.name).join(', ')).join(' ')); }
  o.push(A.warn.length ? A.warn.map(w => '⚠ ' + w).join('\n') : '✓ không có cảnh báo'); return o.join('\n');
}

// ================= SỬA =================
const val = v => v === 'true' ? true : v === 'false' ? false : v === 'null' ? null : v !== '' && isFinite(v) ? +v : /^[[{]/.test(v) ? JSON.parse(v) : v;
const setP = (o, p, v) => { const k = p.split('.'); while (k.length > 1) { const q = k.shift(); if (o[q] == null) o[q] = {}; o = o[q]; } const e = k[0]; if (typeof o[e] === 'number' && typeof v === 'string') { const d = /^([+-])=(.+)$/.exec(v); if (d) v = o[e] + (d[1] === '-' ? -1 : 1) * d[2]; } o[e] = v; };
function setOps(m, ops) {
  const done = []; ops.forEach(t => {
    const i = t.indexOf('='); if (i < 1) throw new Error(`Thiếu dấu "=": ${t}`); const rel = /[+-]$/.test(t.slice(0, i)), key = rel ? t.slice(0, i - 1) : t.slice(0, i), v = rel ? t[i - 1] + '=' + t.slice(i + 1) : val(t.slice(i + 1)), [h, ...rest] = key.split('.'), p = rest.join('.');
    const j = m.joints.find(x => x.name === h), l = m.links.find(x => x.name === h), q = (m.parts || []).find(x => x.type === h), a = m.arts.find(x => x.name === h);
    if (key === 'ten') m.name = v; else if (h === 'rig' && m.rig) setP(m, key, v); else if (h === 'array') { m.array = Object.assign(AS.newArray(), m.array); if (p === 'skin') v2skin(m, v); else setP(m.array, p, v); }
    else if (j && p === 'loai') jointType(m, j, v); else if (j && p) { if (!(p.split('.')[0] in j)) throw new Error(`Khớp không có "${p}"`); setP(j, p, v); if (p === 'hw') { if (!AS.HW[v]) throw new Error('Phần cứng: ' + Object.keys(AS.HW).join(' ')); j.hole = j.env = null; } }
    else if (l && p) { if (p === 'dai') { const [A, B] = l.joints.map(id => AS.J(m, id)), fx = B.ground ? B : A, mv = fx === A ? B : A, d = AS.dist(A, B); mv.x = F(fx.x + (mv.x - fx.x) * v / d, 4); mv.y = F(fx.y + (mv.y - fx.y) * v / d, 4); } else { if (!(p.split('.')[0] in l)) throw new Error(`Khâu không có "${p}"`); setP(l, p, v); } }
    else if (q && p) { if (!(p in AS.PARTS[h].params)) throw new Error(`${h} chỉ có: ${Object.keys(AS.PARTS[h].params).join(' ')}`); q.p = q.p || {}; q.p[p] = v; } else if (a && p) setP(a, p, v);
    else if (!p && h in AS.newModel().settings) setP(m.settings, h, v); else throw new Error(`Không hiểu "${key}". Dùng tên khớp/khâu/bộ phận, array.*, rig.* hoặc: ${Object.keys(AS.newModel().settings).join(' ')}`); done.push(key);
  }); return done;
}
function v2skin(m, v) { m.array.skin = String(v).split(/[,\s]+/).map(n => { const j = m.joints.find(x => x.name === n); if (!j) throw new Error('Không có khớp ' + n); return j.id; }); }
function jointType(m, j, t) { const was = m.driver && m.driver.pivot === j.id; j.ground = t === 'dat' || t === 'motor'; j.slider = t === 'truot' ? { angle: 0 } : null; if (j.ground) j.cam = null; if (was && t !== 'motor') m.driver = null; if (t === 'motor') { const l = AS.linksOf(m, j.id).find(l => !l.joints.some(o => o !== j.id && AS.J(m, o).ground)); if (!l) throw new Error('Không có khâu nào quay được ở ' + j.name); m.driver = { link: l.id, pivot: j.id }; } else if (!['dat', 'truot', 'tudo'].includes(t)) throw new Error('loai: tudo dat motor truot'); }

function nestLine(m, P, L) { const o = AS.nestOpt(m), wood = P.filter(p => !p.fabric), n = L.vai == null ? L.n : L.vai, A = wood.reduce((a, p) => a + Math.abs(AS.area2(p.poly)) / 2, 0), low = Math.max(...wood.filter(p => L.pos[p.key] && L.pos[p.key].s === n - 1).map(p => Math.max(...AS.placedPoly(p, L.pos[p.key]).map(v => v[1])))) + o.edge, bad = Object.keys(AS.layoutCheck(m, P.filter(p => L.pos[p.key]), L)).length; return `${wood.length} miếng, ${n} tấm ${o.W}×${o.H}, tấm cuối dùng tới ${F(low)} mm, gỗ dùng được ${F(100 * A / (((n - 1) * o.H + low) * o.W), 0)}%${L.runs ? `, đã thử ${L.runs} cách` : ''}` + (bad ? ` ⚠ ${bad} miếng quá sát` : ` ✓ mọi miếng cách nhau ≥ ${o.gap}, cách lề ≥ ${o.edge} mm`) + (L.big.length ? ' ⚠ quá khổ: ' + L.big.map(p => p.name).join(', ') : ''); }
const call = (p, method, body) => new Promise((ok, no) => { const r = http.request({ host: '127.0.0.1', port: PORT, path: '/api/' + p, method: method || 'GET', headers: { 'Content-Type': 'application/json' }, timeout: 20000 }, q => { let t = ''; q.setEncoding('utf8'); q.on('data', d => t += d); q.on('end', () => { try { const j = JSON.parse(t); q.statusCode < 400 ? ok(j) : no(new Error(j.loi)); } catch (e) { no(new Error('Cổng ' + PORT + ' không phải máy chủ studio')); } }); }); r.on('error', no); if (body) r.write(JSON.stringify(body)); r.end(); });
const save = (slug, m) => { snapshot(slug); write(file(slug), fmt(m)); };       // máy chủ theo dõi file nên app tự cập nhật
function exportAll(slug, m) {
  const st = state(m), d = path.join(dir(slug), 'xuat'), out = []; fs.mkdirSync(path.join(d, 'in_3d'), { recursive: true }); fs.readdirSync(path.join(d, 'in_3d')).filter(f => f.endsWith('.stl')).forEach(f => fs.unlinkSync(path.join(d, 'in_3d', f)));
  if (m.arts.length) out.push('⚠ dự án có ảnh: hãy xuất SVG từ app để kèm ảnh'); if (!m.nest) { AS.saveLayout(m, AS.cutParts(st).parts, AS.autoNest(m, AS.cutParts(st).parts, 4000)); save(slug, m); } const c = AS.exportCutSVG(st); fs.writeFileSync(path.join(d, 'cat_laser.svg'), c.svg); out.push(`cat_laser.svg: ${c.parts} miếng, ${c.sheets} tấm ${m.settings.bed.join('×')}`, ...c.warn.map(w => '⚠ ' + w));
  const S = AS.exportSTL(st); S.forEach(s => fs.writeFileSync(path.join(d, 'in_3d', s.name), s.data)); out.push(`in_3d/: ${S.length} file STL`); fs.writeFileSync(path.join(d, 'vat_tu.md'), AS.exportBOM(st)); out.push('vat_tu.md'); return { out, st, d };
}

// ================= MÁY CHỦ =================
function serve() {
  fs.mkdirSync(DA, { recursive: true }); const clients = new Set(), known = {}, hist = {}, shots = {}; let status = {};
  const text = s => fs.readFileSync(file(s), 'utf8'), note = (s, t) => { const r = revOf(t); known[s] = r; const h = hist[s] = hist[s] || {}; h[r] = t; const k = Object.keys(h); if (k.length > 60) delete h[k[0]]; return r; };
  const send = o => clients.forEach(c => c.write(`data: ${JSON.stringify(o)}\n\n`)); list().forEach(p => note(p.slug, text(p.slug)));
  const timers = {}; fs.watch(DA, { recursive: true }, (e, f) => { if (!f) return; const q = f.split(/[\\/]/); if (q.length !== 2 || q[1] !== 'du_an.json') return; clearTimeout(timers[q[0]]); timers[q[0]] = setTimeout(() => { try { const t = text(q[0]); if (revOf(t) === known[q[0]] || !isM(JSON.parse(t))) return; send({ slug: q[0], rev: note(q[0], t), by: 'file' }); } catch (x) { /* đang ghi dở hoặc JSON lỗi: bỏ qua, chờ lần lưu sau */ } }, 120); });
  const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', md: 'text/plain', stl: 'model/stl' };
  const putImages = (s, im) => { if (!im) return; const f = path.join(dir(s), 'anh.json'), t = JSON.stringify(im); if (t === '{}' && !fs.existsSync(f)) return; if (!fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== t) write(f, t); };
  http.createServer((q, a) => {
    const J = (o, c = 200) => { a.writeHead(c, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); a.end(JSON.stringify(o)); }, u = new URL(q.url, 'http://x'), P = u.pathname.split('/').filter(Boolean).map(decodeURIComponent);
    if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(q.headers.host || '') || (q.headers.origin && !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(q.headers.origin))) return J({ loi: 'chỉ nhận từ máy này' }, 403);      // chặn trang web khác gọi vào
    if (P[0] !== 'api') { const f = path.join(ROOT, P.length ? P.join('/') : 'index.html'); if (!f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { a.writeHead(404); return a.end(); } a.writeHead(200, { 'Content-Type': (MIME[path.extname(f).slice(1)] || 'application/octet-stream') + '; charset=utf-8', 'Cache-Control': 'no-cache' }); return fs.createReadStream(f).pipe(a); }
    if (P[1] === 'su-kien') { a.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' }); a.write(': ok\n\n'); clients.add(a); q.on('close', () => clients.delete(a)); return; }
    let t = '', big = 0; q.setEncoding('utf8'); q.on('data', d => { big += d.length; if (big > 8e7) q.destroy(); else t += d; }); q.on('end', () => { try {
      const b = t ? JSON.parse(t) : {}, s = P[2];
      if (P[1] === 'ds') return J(list());
      if (P[1] === 'may') { if (q.method === 'POST') { const o = {}; ['sheet', 'kerf', 'fitFree', 'fitPress', 'bed', 'gap', 'edge', 'grain', 'colors'].forEach(k => { if (b[k] != null) o[k] = b[k]; }); write(MAY, JSON.stringify(o, null, 1)); AS.MACHINE = o; } return J(AS.MACHINE || {}); }
      if (P[1] === 'trang-thai') { if (q.method === 'POST') { status = Object.assign(b, { t: Date.now() }); return J({}); } return J(Object.assign({ app: clients.size }, status)); }
      if (P[1] === 'lenh') { if (b.anh) { const id = b.anh.id = crypto.randomBytes(4).toString('hex'); if (!clients.size) return J({ loi: 'App chưa mở. Mở http://localhost:' + PORT }, 409); const T = setTimeout(() => { if (shots[id]) { delete shots[id]; J({ loi: 'App không trả ảnh (tab bị ẩn?)' }, 504); } }, 15000); shots[id] = p => { clearTimeout(T); delete shots[id]; J({ png: p }); }; const c = [...clients].pop(); c.write(`data: ${JSON.stringify(b)}\n\n`); return; } send(b); return J({ app: clients.size }); }
      if (P[1] === 'anh') { if (shots[s]) shots[s](b.png); return J({}); }
      if (P[1] === 'p' && q.method === 'POST' && !s) { if (!isM(b.model)) throw new Error('model không hợp lệ'); const n = uniq(slugify(b.model.name)), x = fmt(b.model); const r = note(n, x); write(file(n), x); putImages(n, b.images); return J({ slug: n, rev: r }); }
      if (P[1] === 'p' && s) {
        if (!fs.existsSync(file(s))) return J({ loi: 'không có dự án ' + s }, 404); const cur = text(s), rev = note(s, cur);
        if (P[3] === 'xuat') { const n = path.basename(b.name), f = path.join(dir(s), 'xuat', n); write(f, Buffer.from(b.b64, 'base64')); return J({ path: `du_an/${s}/xuat/${n}` }); }
        if (q.method === 'PUT') { if (!isM(b.model)) throw new Error('model không hợp lệ'); let m = b.model, merged = false; if (b.base !== rev && hist[s][b.base]) { m = merge3(JSON.parse(hist[s][b.base]), JSON.parse(cur), b.model); merged = true; }
          const x = fmt(m); if (x !== cur) { if (Date.now() - (hist[s].t || 0) > 60000) { snapshot(s); Object.defineProperty(hist[s], 't', { value: Date.now(), writable: true, configurable: true, enumerable: false }); } const r = note(s, x); write(file(s), x); send({ slug: s, rev: r, by: b.by }); } putImages(s, b.images); return J({ rev: revOf(x), merged, model: merged ? m : undefined }); }
        const im = path.join(dir(s), 'anh.json'); return J({ rev, model: JSON.parse(cur), images: fs.existsSync(im) ? readJ(im) : {} });
      }
      J({ loi: 'không rõ lệnh' }, 404);
    } catch (e) { J({ loi: e.message }, 400); } });
  }).on('error', e => { console.error(e.code === 'EADDRINUSE' ? `Cổng ${PORT} đang bận (có thể Studio đã chạy sẵn): http://localhost:${PORT}` : e.message); process.exit(1); }).listen(PORT, '127.0.0.1', () => console.log(`Automata Studio: http://localhost:${PORT}\nDự án: ${DA}`));
}

// ================= LỆNH =================
const HELP = `node studio.js <lệnh>
  serve                         chạy app + đồng bộ trực tiếp, cổng ${PORT}
  ds                            danh sách dự án
  moi <tên mẫu> ["tên dự án"]   tạo dự án từ mẫu (${Object.keys(AS.TEMPLATES).join(' ')})
  nhanban <dự án> "tên mới"
  xem <dự án>                   tóm tắt gọn: khớp, khâu, bộ phận
  kt <dự án>                    kiểm tra: chuyển động, xếp lớp, va chạm trục, cảnh báo
  sua <dự án> khoá=giá trị ...  C.x=12  C.x+=2  A.loai=motor  "Tay quay.dai=25"  rpm=14  array.n=9  array.skin=P,Q,R  rig.chain.0.r=9  motor.loai=ga25  ten="..."
  them <dự án> <bộ phận> [khoá=giá trị ...]     bo <dự án> <bộ phận>
  cham <dự án> [bước=15]        soi va chạm trên hình thật từng miếng (chậm hơn kt; chạy trước khi xuất để cắt)
  xep <dự án> [giay=10]         xếp lại toàn bộ miếng lên ván cho tiết kiệm nhất (theo hình thật)
  co <dự án> 70% [van=2]        đổi cỡ mà cơ cấu vẫn chạy (ngang=250: theo bề ngang mm; min: cỡ nhỏ nhất còn chạy được, chỉ xem). Không chạy được thì không ghi
  bp [bộ phận]                  thư viện bộ phận và tham số
  ecc <dự án>                   đổi chốt khuỷu sang đĩa lệch tâm (khi trục motor bị quét qua)
  xuat <dự án>                  SVG cắt laser + STL + bảng vật tư vào du_an/<dự án>/xuat
  anh <dự án> [2d|truoc|ben|tren] [khung=6] [yaw=.. pitch=..] [gan=2]    chụp từ app đang mở → du_an/<dự án>/anh.png
  chon                          người dùng đang mở dự án nào, chọn gì
  mo <dự án>                    chuyển app sang dự án này     hoan <dự án>   lùi một bản`;
async function main([c, s, ...r]) {
  const say = t => console.log(t), kv = L => Object.fromEntries(L.map(x => { const i = x.indexOf('='); return [x.slice(0, i), val(x.slice(i + 1))]; }));
  if (c === 'serve') return serve(); if (!c || c === 'help') return say(HELP);
  if (c === 'ds') return say(list().map(p => `${p.slug}  "${p.name}"  ${p.kind}`).join('\n') || 'chưa có dự án');
  if (c === 'bp') return say(Object.entries(AS.PARTS).filter(([k]) => !s || k === s).map(([k, T]) => `${k} (${T.for.join(', ')}): ${T.label}. ${T.desc}\n   ` + Object.entries(T.params).map(([a, q]) => `${a}=${q[1]}${typeof q[2] === 'object' ? ' {' + Object.keys(q[2]).join('|') + '}' : ''} (${q[0]})`).join(', ')).join('\n') + (s ? '' : '\narray: nhân nhiều lát lệch pha + da phủ — đặt bằng "sua <dự án> array.n=11 array.phase=14 array.skin=A,B,C"'));
  if (c === 'moi') { const T = AS.TEMPLATES[s]; if (!T) throw new Error('Mẫu: ' + Object.keys(AS.TEMPLATES).join(' ')); const m = T.make(); if (r[0]) m.name = r[0]; if (!m.rig) AS.autoPicks(m); const n = uniq(slugify(m.name)); write(file(n), fmt(m)); return say(`đã tạo ${n}\n` + summary(n, m)); }
  if (c === 'chon') { const q = await call('trang-thai'); return say(q.app ? `app đang mở: ${q.slug || '(chưa lưu)'} · ${q.xem || ''} · chọn: ${q.chon ? q.chon.loai + ' ' + q.chon.ten : 'không'}` : 'app chưa mở'); }
  if (!s) throw new Error('Thiếu tên dự án. Xem: node studio.js ds'); const m = c === 'hoan' ? null : load(s), after = () => { save(s, m); say(report(state(m))); };
  if (c === 'xem') return say(summary(s, m)); if (c === 'kt') return say(report(state(m)));
  if (c === 'sua') { setOps(m, r); return after(); }
  if (c === 'them') { const [t, ...p] = r, T = AS.PARTS[t]; if (!T) throw new Error('Bộ phận: ' + Object.keys(AS.PARTS).join(' ')); if (!T.for.includes(AS.partKind(m))) throw new Error(`"${t}" không dùng cho loại cơ cấu này`); const q = kv(p), bad = Object.keys(q).find(k => !(k in T.params)); if (bad) throw new Error(`${t} chỉ có: ${Object.keys(T.params).join(' ')}`); AS.addPart(m, t, q); return after(); }
  if (c === 'bo') { m.parts = m.parts.filter(p => p.type !== r[0]); return after(); }
  if (c === 'cham') { const L = AS.clash(state(m), +(r.find(x => /^b.*=\d+$/.test(x)) || '=15').split('=')[1]); const out = [...L.map(h => `⚠ ${h.depth.toFixed(1)} mm  ${h.pair}  (ở ${h.angles.length} góc, từ ${h.angles[0]}°)`), ...L.miss.map(x => '⚠ Lỗ không có trục xuyên qua: ' + x)]; return say(out.length ? out.join('\n') : '✓ không miếng nào cắn nhau, lỗ nào cũng có trục'); }
  if (c === 'xep') { const st = state(m), P = AS.cutParts(st).parts, L = AS.autoNest(m, P, 1000 * (+(r.find(x => /^g.*=\d+$/.test(x)) || '=10').split('=')[1])); AS.saveLayout(m, P, L); save(s, m); return say(nestLine(m, P, L)); }
  if (c === 'co') { const o = kv(r.filter(x => x.includes('='))), a = r.find(x => !x.includes('=')), z = v => v.map(x => F(x, 0)).join('×') + ' mm'; let e; if (a === 'min') { const N = AS.minScale(m, o.van); while (!N.step()); if (!N.r) return say('không co nhỏ hơn được'); e = N.r; } else { const k = o.ngang ? o.ngang / AS.modelSize(AS.evalModel(JSON.parse(JSON.stringify(m))))[0] : parseFloat(a) / 100; if (!(k > 0)) throw new Error('Ghi tỉ lệ, vd: co ' + s + ' 70%'); e = AS.scaleModel(m, k, o.van); }
    say(`${F(e.k * 100, 1)}%: ${z(e.size0)} → ${z(e.size)}\n` + e.notes.map(x => '- ' + x).join('\n')); if (!e.ok) return say('⚠ KHÔNG chạy được, chưa ghi:\n' + e.issues.map(i => '- ' + i.text).join('\n')); if (a === 'min') return say('✓ chạy được (chỉ xem, chưa ghi)'); save(s, e.m); return say('✓ đã đổi cỡ. Chỗ xếp miếng đã xoá: chạy lại "xep".'); }
  if (c === 'ecc') { say(`đã đổi ${AS.useEcc(m)} chốt`); return after(); }
  if (c === 'nhanban') { m.name = r[0] || m.name + ' (bản sao)'; const n = uniq(slugify(m.name)); write(file(n), fmt(m)); const im = path.join(dir(s), 'anh.json'); if (fs.existsSync(im)) fs.copyFileSync(im, path.join(dir(n), 'anh.json')); return say('đã tạo ' + n); }
  if (c === 'xuat') { const e = exportAll(s, m); return say(e.out.join('\n') + '\n→ ' + path.relative(process.cwd(), e.d) + '\n' + report(e.st)); }
  if (c === 'mo') return say((await call('lenh', 'POST', { mo: s })).app ? 'đã mở' : 'app chưa mở');
  if (c === 'anh') { const o = kv(r.filter(x => x.includes('='))), w = r.find(x => !x.includes('=')), a = Object.assign({ slug: s }, o, w === '2d' ? { xem: '2d' } : { goc: { truoc: 'front', ben: 'side', tren: 'top' }[w] || (o.yaw == null ? 'iso' : undefined) }), q = await call('lenh', 'POST', { anh: a }), f = path.join(dir(s), 'anh.png'); fs.writeFileSync(f, Buffer.from(q.png, 'base64')); return say(f); }
  if (c === 'hoan') { const d = path.join(dir(s), 'lich_su'), L = fs.existsSync(d) ? fs.readdirSync(d).sort() : [], cur = fs.readFileSync(file(s), 'utf8'); while (L.length) { const f = path.join(d, L.pop()), t = fs.readFileSync(f, 'utf8'); fs.unlinkSync(f); if (t !== cur) { write(file(s), t); return say('đã lùi một bản\n' + report(state(load(s)))); } } return say('không còn bản cũ'); }
  throw new Error('Không có lệnh ' + c + '\n' + HELP);
}
if (require.main === module) main(process.argv.slice(2)).catch(e => { console.error('LỖI: ' + (e.code === 'ECONNREFUSED' ? 'máy chủ chưa chạy (node studio.js serve)' : e.message)); process.exitCode = 1; });
module.exports = { merge3, load, state, setOps, fmt };
