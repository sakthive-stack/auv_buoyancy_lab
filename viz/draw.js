/* Canvas drawing helpers for the AUV: hull shapes, spike patterns, cutaway, piston gas,
   beaker, force arrows, charts. Pure drawing code (no physics, no DOM). */
(function (root) {
  var D = {};
  var PI = Math.PI;
  var COL = { green: '#2ecc71', red: '#ff5c5c', orange: '#ff9a3c', blue: '#4cc3ff', yellow: '#ffd23f',
              text: '#e8eef7', dim: '#93a1b5', panel: 'rgba(8,16,30,0.78)', steel: '#e6ebf2' };
  D.COL = COL;

  function txt(ctx, s, x, y, size, color, align, bold) {
    ctx.font = (bold ? 'bold ' : '') + size + 'px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = color || COL.text; ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(s, x, y);
  }
  D.txt = txt;
  function rrect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }
  D.rrect = rrect;
  function panel(ctx, x, y, w, h, title) {
    rrect(ctx, x, y, w, h, 10); ctx.fillStyle = COL.panel; ctx.fill();
    ctx.strokeStyle = 'rgba(160,190,230,0.25)'; ctx.lineWidth = 1; ctx.stroke();
    if (title) txt(ctx, title, x + 12, y + 14, 12, COL.dim, 'left', true);
  }
  D.panel = panel;

  /* ---------------------------------------------------------------- outline / spikes */
  function stadiumPoint(s, r, h, vertical) {
    var P = 4 * h + 2 * PI * r, d = (((s % 1) + 1) % 1) * P, x, y, nx, ny, th;
    if (d < 2 * h) { x = -h + d; y = -r; nx = 0; ny = -1; }
    else if ((d -= 2 * h) < PI * r) { th = -PI / 2 + d / r; x = h + r * Math.cos(th); y = r * Math.sin(th); nx = Math.cos(th); ny = Math.sin(th); }
    else if ((d -= PI * r) < 2 * h) { x = h - d; y = r; nx = 0; ny = 1; }
    else { d -= 2 * h; th = PI / 2 + d / r; x = -h + r * Math.cos(th); y = r * Math.sin(th); nx = Math.cos(th); ny = Math.sin(th); }
    return vertical ? { x: y, y: x, nx: ny, ny: nx } : { x: x, y: y, nx: nx, ny: ny };
  }

  function spikeDirs(n, angDeg, k, alt) {
    var a = angDeg * PI / 180, s = Math.sin(a), c = Math.cos(a), cand = [], i, j;
    var opts = [[s, -c], [s, c], [-s, -c], [-s, c]];
    for (i = 0; i < 4; i++) { var dot = opts[i][0] * n.nx + opts[i][1] * n.ny; if (dot > -1e-6) cand.push({ x: opts[i][0], y: opts[i][1], dot: dot }); }
    if (!cand.length) cand.push({ x: n.nx, y: n.ny, dot: 1 });
    cand.sort(function (p, q) { return q.dot - p.dot; });
    return (alt && (k % 2 === 1) && cand.length > 1) ? cand[1] : cand[0];
  }

  /* Where to draw spikes: list of {s: perimeter fraction, plate: bool} */
  D.spikeLayout = function (S, perimM, nMax) {
    var out = [], n = Math.min(S.n, nMax), i, j;
    if (n <= 0) return out;
    if (S.pattern === 'uniform') {
      for (i = 0; i < n; i++) out.push({ s: (i + 0.5) / n });
    } else {
      var kk = S.pattern === 'octagonal' ? 5 : Math.max(1, S.k);
      var groups = Math.max(1, Math.min(S.nClusters, Math.floor(nMax / kk)));
      var span = Math.min(0.16, 2 * S.cr / perimM);
      for (i = 0; i < groups; i++) {
        var c0 = (i + 0.5) / groups;
        if (S.pattern === 'octagonal') out.push({ s: c0, plate: true });
        for (j = 0; j < kk; j++) out.push({ s: c0 + (kk === 1 ? 0 : (j / (kk - 1) - 0.5) * span) });
      }
    }
    return out;
  };

  D.fitScale = function (g, S, maxW, maxH) {
    var Ls = S.n > 0 ? S.L : 0, w, h;
    if (g.shape === 'capsule') { w = 2 * g.r + 2 * Ls; h = g.L + 2 * Ls; }
    else if (g.shape === 'torpedo') { w = g.L + 2 * Ls; h = 2 * g.r + 2 * Ls; }
    else { w = 2 * g.r + 2 * Ls; h = w; }
    return Math.min(maxW / w, maxH / h);
  };

  function bodyPath(ctx, r, h, vertical) {
    ctx.beginPath();
    if (h < 1e-6) { ctx.arc(0, 0, r, 0, 2 * PI); return; }
    ctx.save(); if (vertical) ctx.rotate(PI / 2);
    ctx.moveTo(-h, -r); ctx.lineTo(h, -r); ctx.arc(h, 0, r, -PI / 2, PI / 2);
    ctx.lineTo(-h, r); ctx.arc(-h, 0, r, PI / 2, 3 * PI / 2); ctx.closePath(); ctx.restore();
  }

  /* ---------------------------------------------------------------- the AUV */
  /* o: {geom, spikes, k (px per m), cut:{frac,pr,T,motor}, glow, nMax} */
  D.drawAUV = function (ctx, cx, cy, o) {
    var g = o.geom, S = o.spikes, k = o.k, r = g.r * k, vertical = (g.shape === 'capsule');
    var h = Math.max(0, (g.L / 2 - g.r) * k), perimM = 4 * Math.max(0, g.L / 2 - g.r) + 2 * PI * g.r;
    var lay = D.spikeLayout(S, perimM, o.nMax || 64), i, j;
    ctx.save(); ctx.translate(cx, cy);
    if (o.glow) { var gr = ctx.createRadialGradient(0, 0, r * 0.8, 0, 0, r * 2.6); gr.addColorStop(0, 'rgba(120,200,255,0.30)'); gr.addColorStop(1, 'rgba(120,200,255,0)'); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, r * 2.6, 0, 2 * PI); ctx.fill(); }
    // spikes (behind the hull)
    var Lpx = S.L * k, wpx = Math.max(1.3, S.t * k);
    ctx.lineCap = 'round'; ctx.strokeStyle = COL.steel; ctx.lineWidth = wpx;
    for (i = 0; i < lay.length; i++) {
      var p = stadiumPoint(lay[i].s, r, h, vertical);
      if (lay[i].plate) {
        ctx.save(); ctx.translate(p.x, p.y); ctx.beginPath();
        var pr = Math.max(3, S.cr * k);
        for (j = 0; j < 8; j++) { var aa = j * PI / 4 + PI / 8; ctx.lineTo(pr * Math.cos(aa), pr * Math.sin(aa)); }
        ctx.closePath(); ctx.fillStyle = 'rgba(255,210,63,0.35)'; ctx.fill(); ctx.strokeStyle = COL.yellow; ctx.lineWidth = 1.2; ctx.stroke(); ctx.restore();
        ctx.strokeStyle = COL.steel; ctx.lineWidth = wpx; continue;
      }
      var d = spikeDirs(p, S.ang, i, S.alt), bend = S.curv * Lpx * 0.38 * ((i % 2) ? -1 : 1);
      ctx.beginPath(); ctx.moveTo(p.x, p.y);
      for (j = 1; j <= 8; j++) {
        var t = j / 8, off = bend * t * t;
        ctx.lineTo(p.x + d.x * Lpx * t - d.y * off, p.y + d.y * Lpx * t + d.x * off);
      }
      ctx.stroke();
    }
    // hull body
    bodyPath(ctx, r, h, vertical);
    var gg = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * 1.25);
    gg.addColorStop(0, '#e9eef5'); gg.addColorStop(0.45, '#9aa6b5'); gg.addColorStop(1, '#3a4351');
    ctx.fillStyle = gg; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = '#d5dde8'; ctx.stroke();
    // cutaway window with the piston-cylinder
    if (o.cut) {
      ctx.save(); if (vertical) ctx.rotate(PI / 2);
      var ilen = (2 * h + 2 * r) * 0.86, ih = Math.max(7, r * (h > 0 ? 0.62 : 0.5)), x0 = -ilen / 2;
      rrect(ctx, x0 - 6, -ih / 2 - 6, ilen + 12, ih + 12, 8); ctx.fillStyle = 'rgba(8,14,26,0.92)'; ctx.fill();
      var Tn = Math.max(0, Math.min(1, (o.cut.T - 293.15) / 60)), pr2 = Math.max(0, Math.min(1, o.cut.pr));
      var gx = x0 + (ilen * 0.8) * o.cut.frac;
      ctx.fillStyle = 'rgba(' + Math.round(110 + 145 * Tn) + ',' + Math.round(190 - 120 * Tn - 40 * pr2) + ',' + Math.round(255 - 200 * Tn) + ',' + (0.30 + 0.5 * pr2) + ')';
      ctx.fillRect(x0, -ih / 2, gx - x0, ih);
      ctx.strokeStyle = '#b9c6d8'; ctx.lineWidth = 2; ctx.strokeRect(x0, -ih / 2, ilen * 0.8, ih);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(gx, -ih / 2 - 3, Math.max(3, ilen * 0.025), ih + 6);          // piston head
      ctx.fillStyle = '#cfd8e6'; ctx.fillRect(gx, -ih * 0.08, x0 + ilen * 0.8 + ilen * 0.06 - gx, ih * 0.16); // rod
      ctx.fillStyle = o.cut.motor ? COL.green : '#566277'; rrect(ctx, x0 + ilen * 0.86, -ih * 0.42, ilen * 0.14, ih * 0.84, 4); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.stroke();
      if (o.parts) {                                    // gas particles inside the window
        var pw = gx - x0 - 3;
        for (i = 0; i < o.parts.length; i++) {
          var q = o.parts[i]; ctx.beginPath();
          ctx.arc(x0 + 2 + q.x * pw, -ih / 2 + 2 + q.y * (ih - 4), Math.max(1.4, r * 0.03), 0, 2 * PI);
          ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fill();
        }
      }
      ctx.restore();
    }
    ctx.restore();
  };

  /* ---------------------------------------------------------------- force arrows */
  function arrow(ctx, x0, y0, x1, y1, color, w) {
    var a = Math.atan2(y1 - y0, x1 - x0), L = Math.hypot(x1 - x0, y1 - y0);
    if (L < 3) return;
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = w || 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    var hl = Math.min(14, L * 0.5);
    ctx.beginPath(); ctx.moveTo(x1, y1);
    ctx.lineTo(x1 - hl * Math.cos(a - 0.45), y1 - hl * Math.sin(a - 0.45));
    ctx.lineTo(x1 - hl * Math.cos(a + 0.45), y1 - hl * Math.sin(a + 0.45)); ctx.closePath(); ctx.fill();
  }
  D.arrow = arrow;

  D.drawForces = function (ctx, cx, cy, rPx, sn, pxPerN) {
    var Lb = sn.Fb * pxPerN, Lw = sn.W * pxPerN, Ld = Math.abs(sn.Fd) * pxPerN;
    arrow(ctx, cx + rPx * 0.45, cy - rPx * 0.2, cx + rPx * 0.45, cy - rPx * 0.2 - Lb, COL.green, 5);
    txt(ctx, 'buoyancy ' + sn.Fb.toFixed(2) + ' N', cx + rPx * 0.55, cy - rPx * 0.2 - Lb - 8, 12, COL.green, 'left', true);
    arrow(ctx, cx - rPx * 0.45, cy + rPx * 0.2, cx - rPx * 0.45, cy + rPx * 0.2 + Lw, COL.red, 5);
    txt(ctx, 'weight ' + sn.W.toFixed(2) + ' N', cx - rPx * 0.55, cy + rPx * 0.2 + Lw + 8, 12, COL.red, 'right', true);
    if (Ld > 4) {
      var dir = sn.Fd > 0 ? -1 : 1;     // drag opposes motion (down +): moving down -> drag up
      arrow(ctx, cx + rPx * 1.5, cy, cx + rPx * 1.5, cy + dir * Ld, COL.orange, 5);
      txt(ctx, 'drag ' + Math.abs(sn.Fd).toFixed(2) + ' N', cx + rPx * 1.5, cy + dir * Ld + dir * 10, 12, COL.orange, 'center', true);
    }
  };

  /* ---------------------------------------------------------------- gas particles */
  D.makeParticles = function (n) {
    var a = [], i, seed = 12345;
    function rnd() { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }
    for (i = 0; i < n; i++) a.push({ x: rnd(), y: rnd(), vx: (rnd() - 0.5), vy: (rnd() - 0.5) });
    return a;
  };
  D.stepParticles = function (a, dt, T, widthFrac) {
    var sp = 0.9 * Math.sqrt(Math.max(T, 100) / 293.15) / Math.max(0.25, widthFrac), i, q;
    for (i = 0; i < a.length; i++) {
      q = a[i]; q.x += q.vx * sp * dt; q.y += q.vy * sp * dt * 1.4;
      if (q.x < 0) { q.x = -q.x; q.vx = Math.abs(q.vx); } if (q.x > 1) { q.x = 2 - q.x; q.vx = -Math.abs(q.vx); }
      if (q.y < 0) { q.y = -q.y; q.vy = Math.abs(q.vy); } if (q.y > 1) { q.y = 2 - q.y; q.vy = -Math.abs(q.vy); }
    }
  };

  /* ---------------------------------------------------------------- piston-cylinder panel */
  /* S: {Vg, Vmin, Vmax, Pg, Pamb, Tg, rate, motor, parts, dVn} */
  D.drawPiston = function (ctx, x, y, w, h, S) {
    panel(ctx, x, y, w, h, 'PISTON-CYLINDER (closed gas)');
    var cx0 = x + 16, cw = w * 0.62, cy0 = y + 40, ch = h * 0.36, frac = (S.Vg - S.Vmin) / (S.Vmax - S.Vmin);
    var px = cx0 + cw * frac, Tn = Math.max(0, Math.min(1, (S.Tg - 293.15) / 60)), pr = Math.max(0, Math.min(1, (S.Pg / 101325 - 0.5) / 6));
    ctx.fillStyle = 'rgba(' + Math.round(110 + 145 * Tn) + ',' + Math.round(190 - 120 * Tn - 40 * pr) + ',' + Math.round(255 - 200 * Tn) + ',' + (0.25 + 0.5 * pr) + ')';
    ctx.fillRect(cx0, cy0, px - cx0, ch);
    ctx.strokeStyle = '#cfd8e6'; ctx.lineWidth = 3; ctx.strokeRect(cx0, cy0, cw, ch);
    ctx.fillStyle = '#fff'; ctx.fillRect(px, cy0 - 5, 6, ch + 10);
    ctx.fillStyle = '#cfd8e6'; ctx.fillRect(px + 6, cy0 + ch / 2 - 3, cx0 + cw + 34 - px - 6, 6);
    ctx.fillStyle = S.motor ? COL.green : '#566277'; rrect(ctx, cx0 + cw + 34, cy0 + ch * 0.18, 26, ch * 0.64, 5); ctx.fill();
    txt(ctx, 'motor', cx0 + cw + 47, cy0 + ch + 10, 10, COL.dim, 'center');
    if (S.parts) {
      var pw = px - cx0 - 4, i;
      for (i = 0; i < S.parts.length; i++) {
        ctx.beginPath(); ctx.arc(cx0 + 2 + S.parts[i].x * pw, cy0 + 4 + S.parts[i].y * (ch - 8), 2.6, 0, 2 * PI);
        ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fill();
      }
    }
    var st = S.rate < -2e-8 ? 'COMPRESSING' : (S.rate > 2e-8 ? 'EXPANDING' : 'HOLDING');
    txt(ctx, st, x + w - 14, y + 14, 12, st === 'HOLDING' ? COL.dim : COL.yellow, 'right', true);
    // neutral marker
    if (S.dVn !== undefined) {
      var nx = cx0 + cw * (((S.Vmin + (S.Vmax - S.Vmin) / 2 + S.dVn) - S.Vmin) / (S.Vmax - S.Vmin));
      if (nx > cx0 && nx < cx0 + cw) { ctx.strokeStyle = COL.yellow; ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.moveTo(nx, cy0 - 6); ctx.lineTo(nx, cy0 + ch + 6); ctx.stroke(); ctx.setLineDash([]); }
    }
    // gas vs water pressure bars
    var by = cy0 + ch + 28, bw = w - 32, maxP = Math.max(S.Pamb, S.Pg, 3 * 101325) * 1.05;
    function bar(label, val, yy, col) {
      ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(x + 16, yy, bw, 11);
      ctx.fillStyle = col; ctx.fillRect(x + 16, yy, bw * val / maxP, 11);
      txt(ctx, label + ' ' + (val / 101325).toFixed(2) + ' atm', x + 20, yy + 5.5, 10.5, '#fff', 'left', true);
    }
    bar('water', S.Pamb, by, COL.blue); bar('gas', S.Pg, by + 16, COL.orange);
    txt(ctx, 'gas ' + (S.Tg - 273.15).toFixed(1) + ' °C   V = ' + (S.Vg * 1e6).toFixed(0) + ' cm³   piston must overcome ΔP = ' + ((S.Pamb - S.Pg) / 101325).toFixed(2) + ' atm',
        x + 16, y + h - 12, 10.5, COL.dim, 'left');
  };

  /* ---------------------------------------------------------------- beaker (Archimedes) */
  D.drawBeaker = function (ctx, x, y, w, h, sn, Vbody) {
    panel(ctx, x, y, w, h, 'DISPLACED WATER (beaker)');
    var bx = x + 18, by = y + 30, bw = w * 0.34, bh = h - 50;
    var lo = Vbody - 33e-6, hi = Vbody + 33e-6, frac = (sn.Vdisp - lo) / (hi - lo);
    frac = Math.max(0, Math.min(1, frac));
    var wFrac = Math.max(0, Math.min(1, (sn.W / (1025 * 9.81) - lo) / (hi - lo)));
    ctx.fillStyle = 'rgba(40,140,235,0.65)'; ctx.fillRect(bx, by + bh * (1 - frac), bw, bh * frac);
    ctx.strokeStyle = '#d5dde8'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx, by + bh); ctx.lineTo(bx + bw, by + bh); ctx.lineTo(bx + bw, by); ctx.stroke();
    for (var i = 1; i < 5; i++) { ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(bx, by + bh * i / 5); ctx.lineTo(bx + 9, by + bh * i / 5); ctx.stroke(); }
    ctx.strokeStyle = COL.yellow; ctx.setLineDash([5, 3]); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(bx - 6, by + bh * (1 - wFrac)); ctx.lineTo(bx + bw + 6, by + bh * (1 - wFrac)); ctx.stroke(); ctx.setLineDash([]);
    txt(ctx, 'neutral', bx + bw + 8, by + bh * (1 - wFrac), 10.5, COL.yellow, 'left', true);
    var tx = bx + bw + 62;
    txt(ctx, 'volume ' + (sn.Vdisp * 1e6).toFixed(1) + ' cm³', tx, y + 42, 12, COL.text, 'left', true);
    txt(ctx, '= ' + (sn.Vdisp * 1025 * 1000).toFixed(0) + ' g of water', tx, y + 60, 12, COL.text, 'left');
    txt(ctx, 'F = ρgV = ' + sn.Fb.toFixed(2) + ' N', tx, y + 82, 13, COL.green, 'left', true);
    txt(ctx, 'weight = ' + sn.W.toFixed(2) + ' N', tx, y + 100, 12, COL.red, 'left', true);
    var net = sn.Fb - sn.W;
    txt(ctx, net > 0.02 ? 'net UP ' + net.toFixed(2) + ' N' : (net < -0.02 ? 'net DOWN ' + (-net).toFixed(2) + ' N' : 'neutral'), tx, y + 122, 12, COL.yellow, 'left', true);
  };

  /* ---------------------------------------------------------------- small time-series chart */
  D.drawChart = function (ctx, x, y, w, h, t, ys, cursorIdx, color, title, unit, invert) {
    panel(ctx, x, y, w, h, null);
    var i, lo = Infinity, hi = -Infinity, n = t.length;
    for (i = 0; i < n; i++) { if (ys[i] < lo) lo = ys[i]; if (ys[i] > hi) hi = ys[i]; }
    if (hi - lo < 1e-9) { hi = lo + 1; }
    var pad = (hi - lo) * 0.08; lo -= pad; hi += pad;
    var px = x + 8, pw = w - 16, py = y + 22, ph = h - 30, tmax = t[n - 1] || 1;
    function X(tt) { return px + pw * tt / tmax; }
    function Y(v) { var f = (v - lo) / (hi - lo); return invert ? py + ph * f : py + ph * (1 - f); }
    ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 1; ctx.strokeRect(px, py, pw, ph);
    ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.beginPath();
    var step = Math.max(1, Math.floor(n / 300));
    for (i = 0; i < n; i += step) { if (i === 0) ctx.moveTo(X(t[i]), Y(ys[i])); else ctx.lineTo(X(t[i]), Y(ys[i])); }
    ctx.stroke();
    if (cursorIdx !== null && cursorIdx !== undefined) {
      ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.beginPath(); ctx.moveTo(X(t[cursorIdx]), py); ctx.lineTo(X(t[cursorIdx]), py + ph); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(X(t[cursorIdx]), Y(ys[cursorIdx]), 4, 0, 2 * PI); ctx.fill();
      txt(ctx, title + ': ' + ys[cursorIdx].toFixed(2) + ' ' + unit, x + 10, y + 11, 11.5, color, 'left', true);
    } else txt(ctx, title, x + 10, y + 11, 11.5, color, 'left', true);
    txt(ctx, hi.toFixed(1), x + w - 6, py + 6, 9, COL.dim, 'right'); txt(ctx, lo.toFixed(1), x + w - 6, py + ph - 6, 9, COL.dim, 'right');
  };

  /* ---------------------------------------------------------------- water column colours */
  D.waterColor = function (depthFrac) {
    var a = [46, 143, 208], b = [3, 22, 48], f = Math.max(0, Math.min(1, depthFrac)), c = [];
    for (var i = 0; i < 3; i++) c.push(Math.round(a[i] + (b[i] - a[i]) * f));
    return 'rgb(' + c.join(',') + ')';
  };

  root.AUVDraw = D;
  if (typeof module !== 'undefined' && module.exports) module.exports = D;
})(typeof window !== 'undefined' ? window : this);
