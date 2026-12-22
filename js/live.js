'use strict';
// Đồng bộ trực tiếp với file trong du_an/ khi app được mở qua "node studio.js serve".
// Ai sửa cũng được (bạn trong app, Claude bằng lệnh studio, hay sửa thẳng du_an.json): bên kia thấy ngay. Hai bên sửa cùng lúc thì máy chủ trộn theo từng khớp/khâu.
(function () {
  const AS = window.AS, $ = id => document.getElementById(id), L = AS.live = { on: false, slug: null, rev: null };
  const api = async (u, o) => { const r = await fetch('/api/' + u, o && Object.assign({ headers: { 'Content-Type': 'application/json' } }, o, { body: o.body && JSON.stringify(o.body) })); if (!r.ok) throw new Error((await r.json().catch(() => ({}))).loi || r.status); return r.json(); };
  const images = m => { const o = {}; m.arts.forEach(a => { if (AS.images[a.img]) o[a.img] = AS.images[a.img].src; }); return o; };
  let timer = 0, busy = null, dirty = false, pull = false, me = Math.random().toString(36).slice(2, 8);
  const chip = t => { const c = $('liveChip'); c.hidden = !L.on; c.textContent = t || (L.slug ? 'Đã lưu' : 'Chưa lưu'); c.title = L.slug ? `Tự lưu vào du_an/${L.slug}` : 'Sửa gì đó là app tạo dự án'; };
  const url = () => history.replaceState(null, '', L.slug ? '?p=' + encodeURIComponent(L.slug) : location.pathname);

  L.save = () => { dirty = true; chip('Đang lưu…'); clearTimeout(timer); timer = setTimeout(flush, 250); };
  async function flush() {
    if (busy) { await busy; } if (!dirty) return; dirty = false; const m = AS.st.m;
    busy = (async () => {
      try {
        const body = { base: L.rev, model: m, images: images(m), by: me };
        const r = L.slug ? await api('p/' + L.slug, { method: 'PUT', body }) : await api('p', { method: 'POST', body });
        if (!L.slug) { L.slug = r.slug; url(); } L.rev = r.rev; chip(); if (r.merged && !dirty) AS.applyRemote(r.model);
      } catch (e) { dirty = true; chip('Mất kết nối'); clearTimeout(timer); timer = setTimeout(flush, 3000); }
    })(); await busy; busy = null;
  }
  L.fresh = () => { L.slug = null; L.rev = null; dirty = false; clearTimeout(timer); L.skip = true; setTimeout(() => { L.skip = false; }, 0); url(); chip(); };
  const save0 = L.save; L.save = () => { if (!L.skip) save0(); };
  L.open = async slug => {
    if (dirty) await flush(); const r = await api('p/' + slug), m = await AS.loadProject(JSON.stringify({ model: r.model, images: r.images }));
    L.skip = true; L.slug = slug; L.rev = r.rev; AS.setModel(m); L.skip = false; AS.setView(m.rig || (m.array && m.array.n > 1) ? '3d' : '2d'); localStorage.setItem('automata-studio-last', slug); url(); chip();
  };
  async function refresh() {                       // file vừa đổi ở nơi khác
    if (AS.isBusy()) { if (!pull) { pull = true; const t = setInterval(() => { if (!AS.isBusy()) { clearInterval(t); pull = false; refresh(); } }, 300); } return; }
    if (dirty || busy) { await flush(); }
    const r = await api('p/' + L.slug); if (r.rev === L.rev) return; const m = await AS.loadProject(JSON.stringify({ model: r.model, images: r.images })); L.rev = r.rev; AS.applyRemote(m); chip('Vừa cập nhật'); setTimeout(chip, 1800);
  }
  L.putOut = async (name, data) => { const u = data instanceof Blob ? new Uint8Array(await data.arrayBuffer()) : typeof data === 'string' ? new TextEncoder().encode(data) : data; let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); const r = await api(`p/${L.slug}/xuat`, { method: 'POST', body: { name, b64: btoa(s) } }); AS.toast('Đã ghi vào ' + r.path); };
  // cho Claude biết đang chọn gì / xem gì
  let sent = '', tell = () => { if (!L.on) return; const st = AS.st, s = st.sel, m = st.m, o = s && (s.type === 'joint' ? AS.J(m, s.id) : s.type === 'link' ? AS.L(m, s.id) : m.arts.find(a => a.id === s.id)); const b = { slug: L.slug, chon: o ? { loai: { joint: 'khớp', link: 'khâu', art: 'ảnh' }[s.type], ten: o.name } : null, xem: st.view3 ? '3d' : '2d', goc: Math.round(st.k) }, k = JSON.stringify([b.slug, b.chon, b.xem]); if (k !== sent) { sent = k; api('trang-thai', { method: 'POST', body: b }).catch(() => 0); } };
  async function shot(q) {
    if (q.slug && q.slug !== L.slug) await L.open(q.slug); const st = AS.st, play = st.playing, c0 = Object.assign({}, AS.cam3), v0 = st.view3; AS.setView(q.xem === '2d' ? '2d' : '3d');
    if (st.view3 && q.goc) AS.camView(q.goc); if (st.view3 && q.yaw != null) { AS.camView('iso'); AS.cam3.yaw = AS.rad(q.yaw); AS.cam3.pitch = AS.rad(q.pitch || 20); }
    if (q.gan) AS.cam3.dist /= q.gan; const N = q.khung || 1, src = $(st.view3 ? 'cv3' : 'cv'), kc = Math.min(N, 3), rr = Math.ceil(N / kc), w = N > 1 ? 480 : 1000, h = Math.round(w * src.clientHeight / src.clientWidth), out = document.createElement('canvas'); out.width = w * kc; out.height = h * rr; const g = out.getContext('2d'); st.playing = true; const kf = st.kf;
    for (let i = 0; i < N; i++) { st.kf = N > 1 ? st.sim.N * i / N : q.kf != null ? q.kf : kf; st.k = Math.floor(st.kf); st.view3 ? AS.render3D(st) : AS.render(st); g.drawImage(src, (i % kc) * w, Math.floor(i / kc) * h, w, h); }
    st.kf = kf; st.k = Math.round(kf); st.playing = play; Object.assign(AS.cam3, c0); if (!v0) AS.setView('2d'); st.dirty = true;
    await api('anh/' + q.id, { method: 'POST', body: { png: out.toDataURL('image/png').split(',')[1] } });
  }
  const ago = t => { const s = (Date.now() - t) / 1000; return s < 90 ? 'vừa xong' : s < 5400 ? Math.round(s / 60) + ' phút trước' : s < 129600 ? Math.round(s / 3600) + ' giờ trước' : Math.round(s / 86400) + ' ngày trước'; };
  L.list = async () => {
    const g = $('prjList'); g.innerHTML = ''; const r = await api('ds'); if (!r.length) g.textContent = 'Chưa có dự án nào.';
    r.forEach(p => { const b = document.createElement('button'), n = document.createElement('b'), s = document.createElement('small'); n.textContent = p.name; s.textContent = `${p.kind} · ${ago(p.t)}`; b.append(n, s); if (p.slug === L.slug) b.classList.add('on'); b.onclick = () => { $('dlgPrj').hidden = true; L.open(p.slug).catch(e => AS.toast('Không mở được: ' + e.message)); }; g.append(b); }); AS.openDlg('dlgPrj');
  };
  L.saveMachine = async s => { AS.MACHINE = await api('may', { method: 'POST', body: s }); AS.toast('Đã nhớ. Dự án mới sẽ bắt đầu bằng các số này.'); };
  L.start = async () => {
    if (!/^http/.test(location.protocol)) return; try { const r = await fetch('/api/ds'); if (!r.ok || !/json/.test(r.headers.get('content-type'))) return; } catch (e) { return; }
    L.on = true; try { AS.MACHINE = await api('may'); } catch (e) { /* bản máy chủ cũ */ } $('bPrj').hidden = false; AS.stopLocalSave();
    // lần đầu nối máy chủ: chuyển bản nháp trong bộ nhớ trình duyệt thành một dự án thật, khỏi mất
    try { const t = localStorage.getItem('automata-studio-autosave'); if (t && !localStorage.getItem('automata-studio-moved')) { const q = JSON.parse(t); if (q.model.links.length || q.model.rig) { const r = await api('p', { method: 'POST', body: { model: q.model, images: q.images } }); if (!localStorage.getItem('automata-studio-last')) localStorage.setItem('automata-studio-last', r.slug); } localStorage.setItem('automata-studio-moved', 1); } } catch (e) { /* bản nháp hỏng: bỏ qua */ }
    const want = new URLSearchParams(location.search).get('p') || localStorage.getItem('automata-studio-last');
    try { if (want) await L.open(want); else { L.fresh(); chip(); } } catch (e) { L.fresh(); chip(); }
    const es = new EventSource('/api/su-kien'); let first = true;
    es.onmessage = e => { const d = JSON.parse(e.data);
      if (d.anh) shot(d.anh).catch(x => AS.toast('Không chụp được: ' + x.message)); else if (d.mo) L.open(d.mo).catch(() => 0); else if (d.tai) location.reload();
      else if (d.slug === L.slug && d.by !== me && d.rev !== L.rev) refresh().catch(() => 0); };
    es.onopen = () => { if (!first && L.slug) refresh().catch(() => 0); first = false; chip(); }; es.onerror = () => chip('Mất kết nối'); setInterval(tell, 700);
  };
  $('bPrj').onclick = () => L.list();
})();
