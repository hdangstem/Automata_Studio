'use strict';
// Hộp thoại "Đổi cỡ mô hình": chọn tỉ lệ, app thử ngay và chỉ cho áp dụng khi cơ cấu vẫn chạy được.
(function () {
  const AS = window.AS, $ = id => document.getElementById(id); let src = null, res = null, job = 0, size0 = null; const f = v => v.map(x => AS.fmt(x, 0)).join(' × ') + ' mm', open = () => !$('dlgScale').hidden, wait = () => new Promise(r => setTimeout(r, 20));
  const list = (el, L, cls) => { el.replaceChildren(...L.map(t => { const d = document.createElement('div'); d.className = cls; d.textContent = t; return d; })); };
  const sheet = () => { const v = +$('scT').value; return v > 0 && Math.abs(v - src.settings.sheet) > 1e-6 ? v : null; };
  async function run() {
    const me = ++job, k = Math.max(.1, Math.min(4, (+$('scK').value || 100) / 100)); res = null; $('scGo').disabled = true; $('scNew').textContent = 'Đang thử…'; await wait(); if (me !== job) return; let r; try { r = AS.scaleModel(src, k, sheet()); } catch (e) { $('scNew').textContent = 'Không tính được: ' + e.message; return; } if (me !== job) return; res = r;
    $('scNew').textContent = f(r.size); $('scW').value = +r.size[0].toFixed(0); $('scGo').disabled = !r.ok || (Math.abs(k - 1) < 1e-6 && !sheet()); $('scState').className = r.ok ? 'ok' : 'warn'; $('scState').textContent = r.ok ? 'Đã thử quay hết vòng: chạy được, không miếng nào va nhau.' : 'Cỡ này không chạy được, nên chưa cho áp dụng:'; list($('scBad'), r.issues.slice(0, 5).map(i => '• ' + i.text), 'small'); list($('scNote'), r.notes.map(n => '• ' + n), 'small muted');
  }
  async function smallest() {
    const me = ++job, N = AS.minScale(src, sheet()); $('scMin').disabled = true; $('scGo').disabled = true; let n = 0, done = false; while (!done) { $('scMin').textContent = `Đang tìm… ${++n}`; await wait(); if (me !== job || !open()) break; done = N.step(); } $('scMin').disabled = false; $('scMin').textContent = 'Tìm cỡ nhỏ nhất còn chạy được'; if (me !== job || !open()) return;
    if (!N.r) { AS.toast('Mô hình này không co nhỏ hơn được.'); return run(); } $('scK').value = +(N.r.k * 100).toFixed(1); run();
  }
  AS.openScale = () => { const m = AS.st.m; if (!m.links.length && !m.rig) { AS.toast('Bản vẽ trống, chưa có gì để đổi cỡ.'); return; } AS.ensureDesign(); src = JSON.parse(JSON.stringify(AS.st.m)); size0 = AS.modelSize(AS.evalModel(JSON.parse(JSON.stringify(src)))); $('scOld').textContent = f(size0); $('scK').value = 100; $('scT').value = src.settings.sheet; $('scW').value = +size0[0].toFixed(0); AS.openDlg('dlgScale'); run(); $('scK').focus(); $('scK').select(); };
  $('scK').onchange = run; $('scT').onchange = run; $('scW').onchange = () => { $('scK').value = +(100 * (+$('scW').value || size0[0]) / size0[0]).toFixed(1); run(); }; $('scMin').onclick = smallest;
  document.querySelectorAll('#dlgScale [data-k]').forEach(b => b.onclick = () => { $('scK').value = b.dataset.k; run(); });
  $('scGo').onclick = () => { if (!res || !res.ok) return; const st = AS.st, m = res.m, k = res.k; m.name = st.m.name; job++; $('dlgScale').hidden = true; st.m = m; st.sel = null; st.k = 0; AS.commit(); AS.fitView(); AS.toast(`Đã đổi cỡ còn ${AS.fmt(k * 100, 0)}%. Ctrl+Z để về cỡ cũ. Chỗ xếp miếng cần xếp lại.`); };
  new MutationObserver(() => { if (!open()) job++; }).observe($('dlgScale'), { attributes: true }); $('bScale').onclick = AS.openScale;
})();
