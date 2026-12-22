'use strict';
// Biểu đồ đường nhỏ cho tab Phân tích.
(function () {
  const AS = window.AS;
  AS.chart = function (cv, o) {
    const dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    if (!W || !H) return;
    if (cv.width !== W * dpr || cv.height !== H * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const L = 38, R = 8, T = 16, B = 18;
    let ymin = Infinity, ymax = -Infinity;
    o.series.forEach(s => s.y.forEach(v => { if (isFinite(v)) { ymin = Math.min(ymin, v); ymax = Math.max(ymax, v); } }));
    (o.hlines || []).forEach(h => { ymin = Math.min(ymin, h.y); ymax = Math.max(ymax, h.y); });
    if (!isFinite(ymin)) { g.fillStyle = '#9aa5b1'; g.fillText('—', W / 2, H / 2); return; }
    if (o.ymin != null) ymin = Math.min(ymin, o.ymin);
    if (ymax - ymin < 1e-9) { ymax += 1; ymin -= 1; }
    const pad = (ymax - ymin) * 0.08; ymin -= pad; ymax += pad;
    const xmin = o.xmin, xmax = o.xmax;
    const X = x => L + (x - xmin) / (xmax - xmin) * (W - L - R), Y = y => T + (ymax - y) / (ymax - ymin) * (H - T - B);
    g.font = '10px system-ui'; g.strokeStyle = '#e8ecf0'; g.fillStyle = '#7b8794'; g.lineWidth = 1;
    const step = niceStep((ymax - ymin) / 4);
    for (let v = Math.ceil(ymin / step) * step; v <= ymax; v += step) {
      g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(W - R, Y(v)); g.stroke();
      g.textAlign = 'right'; g.fillText(+v.toFixed(6) + '', L - 4, Y(v) + 3);
    }
    const xs = niceStep((xmax - xmin) / 6);
    g.textAlign = 'center';
    for (let v = Math.ceil(xmin / xs) * xs; v <= xmax + 1e-9; v += xs) g.fillText(+v.toFixed(3) + '', X(v), H - 5);
    (o.hlines || []).forEach(h => { g.strokeStyle = h.color; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(L, Y(h.y)); g.lineTo(W - R, Y(h.y)); g.stroke(); g.setLineDash([]); });
    o.series.forEach(s => {
      g.strokeStyle = s.color; g.lineWidth = s.width || 1.6; g.setLineDash(s.dash || []); g.beginPath();
      let pen = false;
      s.x.forEach((x, i) => { const y = s.y[i]; if (!isFinite(y)) { pen = false; return; } if (pen && s.gap && Math.abs(x - s.x[i - 1]) > s.gap) pen = false; pen ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)); pen = true; });
      g.stroke(); g.setLineDash([]);
    });
    if (o.marker != null) { g.strokeStyle = '#d9534f'; g.lineWidth = 1; g.beginPath(); g.moveTo(X(o.marker), T); g.lineTo(X(o.marker), H - B); g.stroke(); }
    g.fillStyle = '#1f2933'; g.textAlign = 'left'; g.font = '600 11px system-ui'; g.fillText(o.title || '', L, 11);
    if (o.legend) { g.textAlign = 'right'; g.font = '10px system-ui'; g.fillStyle = '#7b8794'; g.fillText(o.legend, W - R, 11); }
  };
  function niceStep(r) { const p = Math.pow(10, Math.floor(Math.log10(r || 1))), f = r / p; return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p; }
})();
