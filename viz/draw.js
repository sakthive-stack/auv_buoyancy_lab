/* Canvas drawing helpers for the AUV: hull shapes, spike patterns, cutaway, piston gas,
   beaker, force arrows, charts. Pure drawing code (no physics, no DOM). */
(function (root) {
  var D = {};
  var PI = Math.PI;
  var COL = { green: '#2ecc71', red: '#ff5c5c', orange: '#ff9a3c', blue: '#4cc3ff', yellow: '#ffd23f',
              text: '#e8eef7', dim: '#93a1b5', panel: 'rgba(8,16,30,0.78)', steel: '#e6ebf2' };
  D.COL = COL;
  function hex2rgb(h) { h = h.replace('#', ''); if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]; return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
  D.mix = function (a, b, f) { var A = hex2rgb(a), B = hex2rgb(b); return 'rgb(' + Math.round(A[0] + (B[0] - A[0]) * f) + ',' + Math.round(A[1] + (B[1] - A[1]) * f) + ',' + Math.round(A[2] + (B[2] - A[2]) * f) + ')'; };
  D.rgba = function (a, al) { var A = hex2rgb(a); return 'rgba(' + A[0] + ',' + A[1] + ',' + A[2] + ',' + al + ')'; };

  function txt(ctx, s, x, y, size, color, align, bold) {
    ctx.font = (bold ? 'bold ' : '') + size + 'px Poppins, Inter, "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = color || COL.text; ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(s, x, y);
  }
  D.txt = txt;
  function bubble(ctx, s, x, y, size, color, align) {
    ctx.font = '600 ' + size + 'px Fredoka, "Baloo 2", Poppins, "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = color || COL.text; ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle'; ctx.fillText(s, x, y);
  }
  D.bubble = bubble;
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
    if (title) bubble(ctx, title, x + 12, y + 14, 13.5, '#9fd8ff', 'left');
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

  /* Where to draw spikes: list of {s: perimeter fraction, plate: sides}. geo = {h, r, P} in the same units for all three. */
  D.spikeLayout = function (S, perimM, nMax, geo) {
    var out = [], n = Math.min(S.n, nMax), i, j, p = S.pattern;
    if (n <= 0) return out;
    if (p === 'uniform') {
      for (i = 0; i < n; i++) out.push({ s: (i + 0.5) / n });
    } else if (p === 'equator' || p === 'poles') {
      var h = geo.h, r = geo.r, P = geo.P, ctr = (p === 'equator') ? [h / P, (3 * h + PI * r) / P] : [(2 * h + PI * r / 2) / P, (4 * h + 1.5 * PI * r) / P];
      if (h < 1e-6) ctr = (p === 'equator') ? [0.25, 0.75] : [0, 0.5];
      var per = Math.ceil(n / 2), span = (p === 'equator') ? 0.13 : 0.17;
      for (i = 0; i < n; i++) { var idx = Math.floor(i / 2); out.push({ s: ctr[i % 2] + (per === 1 ? 0 : (idx / (per - 1) - 0.5) * span) }); }
    } else {
      var kk = S.sides ? S.sides : Math.max(1, S.k);
      var groups = Math.max(1, Math.min(S.nClusters, Math.floor(nMax / kk)));
      var span2 = Math.min(0.16, 2 * S.cr / perimM);
      for (i = 0; i < groups; i++) {
        var c0 = (i + 0.5) / groups;
        if (S.sides) out.push({ s: c0, plate: S.sides });
        for (j = 0; j < kk; j++) out.push({ s: c0 + (kk === 1 ? 0 : (j / (kk - 1) - 0.5) * span2) });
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
    var lay = D.spikeLayout(S, perimM, o.nMax || 64, { h: h, r: r, P: 4 * h + 2 * PI * r }), i, j;
    ctx.save(); ctx.translate(cx, cy);
    if (o.glow) { var gr = ctx.createRadialGradient(0, 0, r * 0.8, 0, 0, r * 2.6); gr.addColorStop(0, 'rgba(120,200,255,0.30)'); gr.addColorStop(1, 'rgba(120,200,255,0)'); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, r * 2.6, 0, 2 * PI); ctx.fill(); }
    // spikes (behind the hull)
    var Lpx = S.L * k, wpx = Math.max(1.3, S.t * k);
    var PA = o.paint || {}; var spikeCol = PA.spikes || COL.steel; ctx.lineCap = 'round'; ctx.strokeStyle = spikeCol; ctx.lineWidth = wpx;
    for (i = 0; i < lay.length; i++) {
      var p = stadiumPoint(lay[i].s, r, h, vertical);
      if (lay[i].plate) {
        ctx.save(); ctx.translate(p.x, p.y); ctx.beginPath();
        var pr = Math.max(3, S.cr * k);
        var ns = lay[i].plate; for (j = 0; j < ns; j++) { var aa = j * 2 * PI / ns - PI / 2; ctx.lineTo(pr * Math.cos(aa), pr * Math.sin(aa)); }
        ctx.closePath(); ctx.fillStyle = 'rgba(255,210,63,0.35)'; ctx.fill(); ctx.strokeStyle = COL.yellow; ctx.lineWidth = 1.2; ctx.stroke(); ctx.restore();
        ctx.strokeStyle = spikeCol; ctx.lineWidth = wpx; continue;
      }
      var d = spikeDirs(p, S.ang, i, S.alt), bend = S.curv * Lpx * 0.38 * ((i % 2) ? -1 : 1);
      ctx.beginPath(); ctx.moveTo(p.x, p.y);
      for (j = 1; j <= 8; j++) {
        var t = j / 8, off = bend * t * t;
        ctx.lineTo(p.x + d.x * Lpx * t - d.y * off, p.y + d.y * Lpx * t + d.x * off);
      }
      ctx.stroke();
    }
    if (o.detail) D.drawTail(ctx, g.shape, r, h, vertical, PA.accent);
    // hull body
    bodyPath(ctx, r, h, vertical);
    var gg = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * 1.25);
    var hc = PA.hull || '#9aa6b5';
    gg.addColorStop(0, D.mix(hc, '#ffffff', 0.6)); gg.addColorStop(0.45, hc); gg.addColorStop(1, D.mix(hc, '#000000', 0.62));
    ctx.fillStyle = gg; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = D.mix(hc, '#ffffff', 0.7); ctx.stroke();
    if (PA.stripe && PA.stripe !== 'none') D.drawStripes(ctx, PA, r, h, vertical);
    if (o.detail) D.drawDetails(ctx, g.shape, r, h, vertical, PA.light);
    if (o.thr) D.drawThrusters(ctx, vertical ? r : h + r, vertical ? h + r : r, o.thr, o.tt || 0, PA.light);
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


  /* ---------------------------------------------------------------- hull details (decoration only) */
  D.drawTail = function (ctx, shape, r, h, vertical, accent) {
    if (shape === 'sphere') return;
    ctx.save(); if (vertical) ctx.rotate(PI / 2);
    var sx = vertical ? 1 : -1, tx = sx * (h + r * 0.85), i;
    ctx.fillStyle = accent || '#4b5a72'; ctx.strokeStyle = '#d5dde8'; ctx.lineWidth = 1.5;
    [-1, 1].forEach(function (sgn) {
      ctx.beginPath(); ctx.moveTo(sx * (h - r * 0.2), sgn * r * 0.9); ctx.lineTo(sx * (h + r * 1.1), sgn * r * 1.75); ctx.lineTo(sx * (h + r * 1.1), sgn * r * 0.7); ctx.closePath(); ctx.fill(); ctx.stroke();
    });
    // propeller
    var px = sx * (h + r * 1.25);
    ctx.fillStyle = '#3a4252'; ctx.beginPath(); ctx.arc(px, 0, r * 0.2, 0, 2 * PI); ctx.fill(); ctx.strokeStyle = '#b9c6d8'; ctx.stroke();
    ctx.fillStyle = 'rgba(190,205,225,0.9)';
    for (i = 0; i < 3; i++) { ctx.save(); ctx.translate(px, 0); ctx.rotate(i * 2 * PI / 3 + 0.6); ctx.beginPath(); ctx.ellipse(0, -r * 0.45, r * 0.12, r * 0.38, 0, 0, 2 * PI); ctx.fill(); ctx.restore(); }
    ctx.restore();
  };
  D.drawDetails = function (ctx, shape, r, h, vertical, light) {
    light = light || '#9be7ff';
    ctx.save(); if (vertical) ctx.rotate(PI / 2);
    var i;
    ctx.strokeStyle = 'rgba(15,25,40,0.45)'; ctx.lineWidth = 1.2;
    if (shape === 'sphere') {
      ctx.beginPath(); ctx.ellipse(0, 0, r * 0.98, r * 0.22, 0, 0, 2 * PI); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, 0, r * 0.4, r * 0.98, 0, 0, 2 * PI); ctx.stroke();
      // camera lens
      var gx = ctx.createRadialGradient(r * 0.45, -r * 0.35, 1, r * 0.45, -r * 0.35, r * 0.22);
      gx.addColorStop(0, D.mix(light, '#ffffff', 0.5)); gx.addColorStop(1, D.mix(light, '#000000', 0.75));
      ctx.fillStyle = gx; ctx.beginPath(); ctx.arc(r * 0.45, -r * 0.35, r * 0.2, 0, 2 * PI); ctx.fill(); ctx.strokeStyle = '#d5dde8'; ctx.stroke();
    } else {
      for (i = -1; i <= 1; i += 2) { var x = i * (h * 0.55 + r * 0.1); ctx.beginPath(); ctx.moveTo(x, -r * 0.97); ctx.lineTo(x, r * 0.97); ctx.stroke(); }
      var nx = (vertical ? -1 : 1) * (h + r * 0.35);
      var gy = ctx.createRadialGradient(nx, 0, 1, nx, 0, r * 0.45);
      gy.addColorStop(0, D.mix(light, '#ffffff', 0.5)); gy.addColorStop(1, D.mix(light, '#000000', 0.75));
      ctx.fillStyle = gy; ctx.beginPath(); ctx.arc(nx, 0, r * 0.38, 0, 2 * PI); ctx.fill(); ctx.strokeStyle = '#d5dde8'; ctx.stroke();
    }
    // status LEDs
    ctx.fillStyle = '#2ecc71'; ctx.beginPath(); ctx.arc(-r * 0.15, -r * 0.7, Math.max(1.5, r * 0.045), 0, 2 * PI); ctx.fill();
    ctx.fillStyle = '#ff5c5c'; ctx.beginPath(); ctx.arc(r * 0.05, -r * 0.7, Math.max(1.5, r * 0.045), 0, 2 * PI); ctx.fill();
    ctx.restore();
  };

  D.drawStripes = function (ctx, PA, r, h, vertical) {
    ctx.save(); if (vertical) ctx.rotate(PI / 2);
    ctx.beginPath(); ctx.moveTo(-h, -r); ctx.lineTo(h, -r); ctx.arc(h, 0, r, -PI / 2, PI / 2); ctx.lineTo(-h, r); ctx.arc(-h, 0, r, PI / 2, 3 * PI / 2); ctx.closePath(); ctx.clip();
    var ac = PA.accent || '#ff9a3c', L = 2 * h + 2 * r, i, j;
    ctx.fillStyle = D.rgba(ac, 0.9);
    if (PA.stripe === 'stripe') ctx.fillRect(-L, -r * 0.16, 2 * L, r * 0.32);
    else if (PA.stripe === 'bands') { for (i = -2; i <= 2; i++) ctx.fillRect(i * r * 0.62 - r * 0.1, -r * 2, r * 0.2, r * 4); }
    else if (PA.stripe === 'dots') { for (i = -3; i <= 3; i++) for (j = -2; j <= 2; j++) { ctx.beginPath(); ctx.arc(i * r * 0.42 + (j % 2) * r * 0.2, j * r * 0.42, r * 0.09, 0, 2 * PI); ctx.fill(); } }
    else if (PA.stripe === 'checker') { var s = r * 0.3; for (i = -8; i < 8; i++) for (j = -4; j < 4; j++) if ((i + j) & 1) ctx.fillRect(i * s, j * s, s, s); }
    else if (PA.stripe === 'racing') { ctx.fillRect(-L, -r * 0.5, 2 * L, r * 0.12); ctx.fillRect(-L, r * 0.38, 2 * L, r * 0.12); }
    ctx.restore();
  };
  /* thruster nozzles and jets. rx, ry = half extents of the hull; thr = {Tx, Tz} in N (Tx>0 pushes forward/right, Tz>0 pushes up) */
  D.drawThrusters = function (ctx, rx, ry, thr, t, light) {
    var col = light || '#4cc3ff', i, jets = [
      { x: -rx, y: 0, dx: -1, dy: 0, on: thr.Tx > 0.01, f: Math.abs(thr.Tx) },
      { x: rx, y: 0, dx: 1, dy: 0, on: thr.Tx < -0.01, f: Math.abs(thr.Tx) },
      { x: 0, y: -ry, dx: 0, dy: -1, on: thr.Tz < -0.01, f: Math.abs(thr.Tz) },
      { x: 0, y: ry, dx: 0, dy: 1, on: thr.Tz > 0.01, f: Math.abs(thr.Tz) }];
    jets.forEach(function (j) {
      var nx = j.x, ny = j.y;
      ctx.save(); ctx.translate(nx, ny); ctx.rotate(Math.atan2(j.dy, j.dx));
      ctx.fillStyle = '#2b3340'; ctx.strokeStyle = '#cfd8e6'; ctx.lineWidth = 1.2; D.rrect(ctx, -3, -5, 8, 10, 2); ctx.fill(); ctx.stroke();
      if (j.on) {
        var len = 14 + 60 * Math.min(1, j.f / 1.0), gr = ctx.createLinearGradient(5, 0, 5 + len, 0);
        gr.addColorStop(0, D.rgba(col, 0.95)); gr.addColorStop(1, D.rgba(col, 0));
        ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(5, -4); ctx.lineTo(5 + len, -1 - len * 0.12); ctx.lineTo(5 + len, 1 + len * 0.12); ctx.lineTo(5, 4); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        for (i = 0; i < 4; i++) { var u = ((t * 3 + i * 0.27) % 1); ctx.beginPath(); ctx.arc(8 + u * (len + 10), Math.sin(i * 7 + t * 9) * (2 + u * 5), 1.4 + (1 - u), 0, 2 * PI); ctx.fill(); }
      }
      ctx.restore();
    });
  };

  /* ---------------------------------------------------------------- cute fish */
  D.makeFish = function (n) {
    var a = [], i, seed = 777;
    function rnd() { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }
    var hues = [28, 48, 172, 195, 320, 270, 8, 140];
    for (i = 0; i < n; i++) a.push({ x: rnd(), z: rnd(), sp: 0.4 + rnd() * 0.9, size: 0.7 + rnd() * 0.8, hue: hues[i % hues.length], ph: rnd() * 6.28, dir: rnd() < 0.55 ? -1 : 1 });
    return a;
  };
  D.drawFish = function (ctx, x, y, s, hue, dir, ph, alpha) {
    ctx.save(); ctx.translate(x, y); ctx.scale(dir, 1); ctx.globalAlpha = alpha == null ? 1 : alpha;
    var w = Math.sin(ph) * 0.3, body = 'hsl(' + hue + ',85%,60%)', dark = 'hsl(' + hue + ',75%,44%)', belly = 'hsl(' + hue + ',95%,84%)';
    ctx.fillStyle = dark;                                   // tail
    ctx.beginPath(); ctx.moveTo(-s * 0.8, 0); ctx.lineTo(-s * 1.6, -s * 0.6 + w * s); ctx.quadraticCurveTo(-s * 1.25, w * s * 0.3, -s * 1.6, s * 0.6 + w * s); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-s * 0.2, -s * 0.55); ctx.quadraticCurveTo(s * 0.1, -s * 1.05, s * 0.5, -s * 0.5); ctx.closePath(); ctx.fill();   // dorsal fin
    ctx.fillStyle = body; ctx.beginPath(); ctx.ellipse(0, 0, s, s * 0.64, 0, 0, 2 * PI); ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.ellipse(0, 0, s, s * 0.64, 0, 0, 2 * PI); ctx.clip();
    ctx.fillStyle = belly; ctx.beginPath(); ctx.ellipse(s * 0.05, s * 0.55, s * 0.95, s * 0.38, 0, 0, 2 * PI); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; [[-0.35, -0.15, 0.13], [-0.05, -0.32, 0.1], [-0.55, 0.12, 0.09]].forEach(function (q) { ctx.beginPath(); ctx.arc(s * q[0], s * q[1], s * q[2], 0, 2 * PI); ctx.fill(); });
    ctx.restore();
    ctx.fillStyle = dark; ctx.beginPath(); ctx.ellipse(-s * 0.05, s * 0.12 + w * s * 0.15, s * 0.28, s * 0.14, 0.5, 0, 2 * PI); ctx.fill();         // side fin
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(s * 0.52, -s * 0.14, s * 0.21, 0, 2 * PI); ctx.fill();                                           // eye
    ctx.fillStyle = '#10243d'; ctx.beginPath(); ctx.arc(s * 0.58, -s * 0.14, s * 0.115, 0, 2 * PI); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(s * 0.62, -s * 0.19, s * 0.045, 0, 2 * PI); ctx.fill();
    ctx.fillStyle = 'rgba(255,110,150,0.45)'; ctx.beginPath(); ctx.arc(s * 0.4, s * 0.17, s * 0.1, 0, 2 * PI); ctx.fill();                          // blush
    ctx.strokeStyle = '#10243d'; ctx.lineWidth = Math.max(1, s * 0.06); ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(s * 0.74, s * 0.08, s * 0.12, 0.2, 1.5); ctx.stroke();
    ctx.restore();
  };

  /* ---------------------------------------------------------------- logo */
  D.drawLogo = function (ctx, x, y, r, withText) {
    ctx.save(); ctx.translate(x, y);
    var g = ctx.createLinearGradient(-r, -r, r, r); g.addColorStop(0, '#0b2a55'); g.addColorStop(1, '#0fa3b1');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, 2 * PI); ctx.fill();
    ctx.lineWidth = r * 0.06; ctx.strokeStyle = '#e8f4ff'; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = r * 0.04; ctx.lineCap = 'round';
    for (var k = 0; k < 2; k++) { ctx.beginPath(); for (var i = 0; i <= 20; i++) { var xx = -r * 0.7 + i * r * 0.07, yy = r * (0.58 + k * 0.17) + Math.sin(i * 0.9 + k) * r * 0.035; if (i === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy); } ctx.stroke(); }
    ctx.strokeStyle = '#e8f4ff'; ctx.lineWidth = r * 0.045;
    for (i = 0; i < 12; i++) { var a = i * PI / 6; ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 0.36, Math.sin(a) * r * 0.36 - r * 0.08); ctx.lineTo(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55 - r * 0.08); ctx.stroke(); }
    var hg = ctx.createRadialGradient(-r * 0.1, -r * 0.2, r * 0.03, 0, -r * 0.08, r * 0.4); hg.addColorStop(0, '#ffffff'); hg.addColorStop(1, '#7f93ad');
    ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(0, -r * 0.08, r * 0.34, 0, 2 * PI); ctx.fill();
    ctx.fillStyle = '#0b2a55'; ctx.fillRect(-r * 0.2, -r * 0.13, r * 0.26, r * 0.1); ctx.fillStyle = '#ffd23f'; ctx.fillRect(r * 0.06, -r * 0.16, r * 0.04, r * 0.16); ctx.fillRect(r * 0.1, -r * 0.1, r * 0.1, r * 0.04);
    ctx.restore();
    if (withText) { txt(ctx, 'AUV BUOYANCY LAB', x + r * 1.25, y - r * 0.12, r * 0.55, '#fff', 'left', true); txt(ctx, 'closed-system piston-cylinder simulator', x + r * 1.25, y + r * 0.34, r * 0.3, COL.dim, 'left'); }
  };

  root.AUVDraw = D;
  if (typeof module !== 'undefined' && module.exports) module.exports = D;
})(typeof window !== 'undefined' ? window : this);
