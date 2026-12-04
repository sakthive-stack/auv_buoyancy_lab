/* Scene art for the Pilot Game: shark, jellyfish, robotic spike gates, vents, sonar, force panel, balance beam. */
(function (root) {
  var S = {}, PI = Math.PI, D = root.AUVDraw, COL = D.COL, txt = D.txt;

  S.shark = function (ctx, x, y, L, state, t, open) {
    var H = L * 0.19, w = Math.sin(t * 3) * 0.06 * L;
    ctx.save(); ctx.translate(x, y);
    if (state === 'warn' || state === 'lunge') { var gr = ctx.createRadialGradient(0, 0, L * 0.1, 0, 0, L * 0.8); gr.addColorStop(0, 'rgba(255,60,60,0.22)'); gr.addColorStop(1, 'rgba(255,60,60,0)'); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, L * 0.8, 0, 2 * PI); ctx.fill(); }
    var bg = ctx.createLinearGradient(0, -H, 0, H); bg.addColorStop(0, '#2f4d68'); bg.addColorStop(0.55, '#5b7f9c'); bg.addColorStop(0.56, '#e3eef5'); bg.addColorStop(1, '#f6fbff');
    // tail first
    ctx.fillStyle = '#2f4d68'; ctx.beginPath(); ctx.moveTo(-L * 0.36, -H * 0.1); ctx.lineTo(-L * 0.52, -H * 1.0 + w); ctx.lineTo(-L * 0.47, -H * 0.05 + w * 0.5); ctx.lineTo(-L * 0.5, H * 0.55 + w); ctx.lineTo(-L * 0.36, H * 0.15); ctx.closePath(); ctx.fill();
    ctx.fillStyle = bg; ctx.beginPath(); ctx.moveTo(L * 0.5, H * 0.05);
    ctx.bezierCurveTo(L * 0.5, -H * 0.5, L * 0.28, -H * 0.62, L * 0.0, -H * 0.5);
    ctx.bezierCurveTo(-L * 0.2, -H * 0.4, -L * 0.3, -H * 0.2, -L * 0.38, -H * 0.1);
    ctx.lineTo(-L * 0.38, H * 0.12);
    ctx.bezierCurveTo(-L * 0.2, H * 0.35, L * 0.1, H * 0.55, L * 0.34, H * 0.42);
    ctx.bezierCurveTo(L * 0.46, H * 0.34, L * 0.5, H * 0.2, L * 0.5, H * 0.05); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#2a4660'; ctx.beginPath(); ctx.moveTo(-L * 0.02, -H * 0.5); ctx.lineTo(-L * 0.12, -H * 1.25); ctx.lineTo(-L * 0.2, -H * 0.42); ctx.closePath(); ctx.fill();        // dorsal fin
    ctx.beginPath(); ctx.moveTo(L * 0.12, H * 0.38); ctx.lineTo(-L * 0.02, H * 0.95 + w * 0.3); ctx.lineTo(-L * 0.06, H * 0.3); ctx.closePath(); ctx.fill();                          // pectoral fin
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (var i = 0; i < 14; i++) { var sx = L * (0.38 - i * 0.055), sy = -H * (0.12 + 0.28 * ((i * 37) % 5) / 5); ctx.beginPath(); ctx.arc(sx, sy, L * 0.008 + (i % 3) * L * 0.004, 0, 2 * PI); ctx.fill(); }
    // mouth
    ctx.strokeStyle = '#0d1a28'; ctx.lineWidth = Math.max(2, L * 0.012); ctx.beginPath();
    if (open) { var mo = L * 0.07; ctx.fillStyle = '#4a0f1a'; ctx.beginPath(); ctx.moveTo(L * 0.49, H * 0.1); ctx.quadraticCurveTo(L * 0.36, H * 0.12 + mo, L * 0.24, H * 0.2); ctx.quadraticCurveTo(L * 0.34, H * 0.05 - mo * 0.2, L * 0.49, H * 0.1); ctx.fill();
      ctx.fillStyle = '#fff'; for (i = 0; i < 6; i++) { var tx = L * (0.47 - i * 0.04); ctx.beginPath(); ctx.moveTo(tx, H * 0.1 + 1); ctx.lineTo(tx - L * 0.012, H * 0.1 + L * 0.03); ctx.lineTo(tx - L * 0.024, H * 0.12); ctx.fill(); } }
    else { ctx.moveTo(L * 0.49, H * 0.12); ctx.quadraticCurveTo(L * 0.38, H * 0.2, L * 0.27, H * 0.18); ctx.stroke(); }
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(L * 0.36, -H * 0.1, L * 0.018, 0, 2 * PI); ctx.fill();
    ctx.fillStyle = (state === 'warn' || state === 'lunge') ? '#ff3b3b' : '#0d1a28'; ctx.beginPath(); ctx.arc(L * 0.365, -H * 0.1, L * 0.01, 0, 2 * PI); ctx.fill();
    ctx.restore();
  };

  S.jelly = function (ctx, x, y, r, t, ph, hot) {
    var pulse = 1 + 0.12 * Math.sin(t * 3 + ph), rr = r * pulse, i;
    ctx.save(); ctx.translate(x, y);
    ctx.strokeStyle = 'rgba(255,150,220,0.7)'; ctx.lineWidth = Math.max(1.5, r * 0.07); ctx.lineCap = 'round';
    for (i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(i * rr * 0.28, 0); for (var k = 1; k <= 6; k++) ctx.lineTo(i * rr * 0.28 + Math.sin(t * 2.2 + k * 0.9 + i) * rr * 0.16, k * rr * 0.4); ctx.stroke(); }
    var g = ctx.createRadialGradient(0, -rr * 0.3, rr * 0.1, 0, 0, rr * 1.1); g.addColorStop(0, 'rgba(255,235,255,0.95)'); g.addColorStop(0.6, 'rgba(255,120,210,0.75)'); g.addColorStop(1, 'rgba(150,80,255,0.55)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-rr, 0); ctx.bezierCurveTo(-rr, -rr * 1.45, rr, -rr * 1.45, rr, 0); ctx.quadraticCurveTo(0, rr * 0.35, -rr, 0); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.arc(-rr * 0.3, -rr * 0.6, rr * 0.13, 0, 2 * PI); ctx.fill();
    ctx.fillStyle = '#31205a'; ctx.beginPath(); ctx.arc(-rr * 0.28, -rr * 0.35, rr * 0.07, 0, 2 * PI); ctx.arc(rr * 0.28, -rr * 0.35, rr * 0.07, 0, 2 * PI); ctx.fill();
    ctx.restore();
  };

  /* robotic spike arms on one side of a gate. dir = +1 (hang down from the top rock) or -1 (rise from the bottom rock) */
  S.roboSide = function (ctx, ox, edgeY, ow, ext, dir, t, warn) {
    var n = 4, i, bw = ow / n;
    for (i = 0; i < n; i++) {
      var cx = ox + bw * (i + 0.5);
      ctx.fillStyle = '#2f3643'; ctx.strokeStyle = '#8a97ab'; ctx.lineWidth = 1.5; D.rrect(ctx, cx - bw * 0.36, edgeY - (dir > 0 ? 12 : 0), bw * 0.72, 12, 3); ctx.fill(); ctx.stroke();
      ctx.fillStyle = (warn && (Math.floor(t * 6) % 2)) ? '#ff3b3b' : '#6b2a2a'; ctx.beginPath(); ctx.arc(cx, edgeY - dir * 6 + (dir > 0 ? 0 : 12), 2.4, 0, 2 * PI); ctx.fill();
      if (ext > 1) {
        ctx.fillStyle = '#b8c4d6'; ctx.fillRect(cx - 2, dir > 0 ? edgeY : edgeY - ext, 4, ext);
        ctx.fillStyle = '#d8dfea'; ctx.fillRect(cx - 3, dir > 0 ? edgeY : edgeY - ext, 6, Math.min(8, ext * 0.4));
        var tip = dir > 0 ? edgeY + ext : edgeY - ext; ctx.fillStyle = '#ff5c3c'; ctx.beginPath(); ctx.moveTo(cx - 5, tip); ctx.lineTo(cx + 5, tip); ctx.lineTo(cx, tip + dir * 13); ctx.closePath(); ctx.fill();
      }
    }
  };

  S.vent = function (ctx, x0, x1, yTop, ySea, t) {
    var g = ctx.createLinearGradient(0, ySea, 0, yTop); g.addColorStop(0, 'rgba(255,140,60,0.34)'); g.addColorStop(1, 'rgba(255,200,120,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x0, ySea);
    for (var k = 0; k <= 10; k++) { var f = k / 10; ctx.lineTo(x0 + (x1 - x0) * 0.1 + Math.sin(t * 2 + f * 6) * 6 + (x1 - x0) * 0.08 * f * 0, ySea + (yTop - ySea) * f); }
    ctx.lineTo(x1, yTop); ctx.lineTo(x1, ySea); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5a3b2b'; ctx.beginPath(); ctx.moveTo((x0 + x1) / 2 - 16, ySea); ctx.lineTo((x0 + x1) / 2 - 7, ySea - 22); ctx.lineTo((x0 + x1) / 2 + 7, ySea - 22); ctx.lineTo((x0 + x1) / 2 + 16, ySea); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,210,150,0.7)'; for (var i = 0; i < 14; i++) { var u = ((t * 0.5 + i * 0.131) % 1); ctx.beginPath(); ctx.arc(x0 + (x1 - x0) * (0.2 + 0.6 * ((i * 53) % 10) / 10) + Math.sin(u * 9 + i) * 6, ySea - 24 - u * (ySea - yTop), 2 + (1 - u) * 2, 0, 2 * PI); ctx.fill(); }
  };

  /* expanding sonar rings + echoes drawn in the scene. sub at (sx, sy) in px. */
  S.sonarRings = function (ctx, sx, sy, sn, now, ppm, sonarC, range) {
    var R = sonarC * (now - sn.t0);
    if (R > 0 && R < range) {
      var a = 1 - R / range, k;
      for (k = 0; k < 3; k++) { var rr = R - k * 3; if (rr <= 0) continue; ctx.strokeStyle = 'rgba(120,255,200,' + (0.5 * a * (1 - k * 0.3)) + ')'; ctx.lineWidth = 2.2 - k * 0.5; ctx.beginPath(); ctx.arc(sx, sy, rr * ppm, 0, 2 * PI); ctx.stroke(); }
      var gr = ctx.createRadialGradient(sx, sy, Math.max(1, (R - 4) * ppm), sx, sy, R * ppm + 2); gr.addColorStop(0, 'rgba(120,255,200,0)'); gr.addColorStop(1, 'rgba(120,255,200,' + 0.25 * a + ')');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.arc(sx, sy, R * ppm, -1.05, 1.05); ctx.closePath(); ctx.fill();
    }
  };
  S.echoes = function (ctx, sn, now, X, Y) {
    for (var i = 0; i < sn.echoes.length; i++) {
      var e = sn.echoes[i], age = now - e.t, a = Math.max(0, 1 - age / 5), px = X(e.x), py = Y(e.z);
      var col = e.kind === 'shark' ? '255,90,90' : (e.kind === 'jelly' ? '255,170,230' : '120,255,200');
      ctx.strokeStyle = 'rgba(' + col + ',' + a + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(px, py, 7 + age * 3, 0, 2 * PI); ctx.stroke();
      ctx.fillStyle = 'rgba(' + col + ',' + a + ')'; ctx.beginPath(); ctx.arc(px, py, 3.5, 0, 2 * PI); ctx.fill();
      txt(ctx, e.d.toFixed(1) + ' m', px + 10, py - 10, 12, 'rgba(' + col + ',' + a + ')', 'left', true);
    }
  };

  /* sonar fan display: forward-facing half-disc, ranges 15/30/45 m */
  S.sonarPanel = function (ctx, x, y, w, h, G, sonarRange, sonarC) {
    D.panel(ctx, x, y, w, h, 'FRONT SONAR');
    var cx = x + 26, cy = y + h / 2 + 8, k = (w - 50) / sonarRange, sn = G.sonar, i, z = G.E.y[0], now = G.t;
    ctx.save(); ctx.beginPath(); ctx.rect(x + 4, y + 22, w - 8, h - 26); ctx.clip();
    ctx.strokeStyle = 'rgba(120,255,200,0.25)'; ctx.lineWidth = 1;
    [15, 30, 45].forEach(function (r) { ctx.beginPath(); ctx.arc(cx, cy, r * k, -1.2, 1.2); ctx.stroke(); txt(ctx, r + ' m', cx + r * k - 2, cy + 10, 9, 'rgba(120,255,200,0.6)', 'right'); });
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + 45 * k * Math.cos(1.05), cy + 45 * k * Math.sin(1.05)); ctx.moveTo(cx, cy); ctx.lineTo(cx + 45 * k * Math.cos(-1.05), cy + 45 * k * Math.sin(-1.05)); ctx.stroke();
    var R = sonarC * (now - sn.t0); if (R > 0 && R < sonarRange) { ctx.strokeStyle = 'rgba(120,255,200,0.9)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, R * k, -1.05, 1.05); ctx.stroke(); }
    for (i = 0; i < sn.echoes.length; i++) {
      var e = sn.echoes[i], a = Math.max(0, 1 - (now - e.t) / 5), ex = cx + (e.x - G.x) * k, ey = cy + (e.z - z) * k;
      var col = e.kind === 'shark' ? '255,90,90' : (e.kind === 'jelly' ? '255,170,230' : '120,255,200');
      ctx.fillStyle = 'rgba(' + col + ',' + a + ')'; ctx.beginPath(); ctx.arc(ex, ey, 4, 0, 2 * PI); ctx.fill();
    }
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx, cy, 4, 0, 2 * PI); ctx.fill();
    ctx.restore();
    var gate = G.nextGate(), rd = '---';
    if (gate) { for (i = 0; i < sn.echoes.length; i++) if (sn.echoes[i].gate !== null && sn.echoes[i].kind === 'rock' && G.L.gates[sn.echoes[i].gate] === gate) { rd = Math.max(0, gate.x - G.x).toFixed(1) + ' m'; break; } }
    txt(ctx, 'next wall: ' + rd, x + w - 10, y + 14, 11.5, rd === '---' ? COL.dim : COL.green, 'right', true);
    txt(ctx, 'surface ' + z.toFixed(0) + ' m   floor ' + (60 - z).toFixed(0) + ' m   [F] ping', x + 12, y + h - 10, 10.5, COL.dim, 'left');
  };

  /* forces underneath the game */
  S.forcePanel = function (ctx, x, y, w, h, G) {
    var F = G.forces(), s = F.snap;
    D.panel(ctx, x, y, w, h, 'FORCES ON THE VEHICLE');
    function row(label, val, col, yy, note) {
      var cx = x + 255, sc = 55;                         // px per N, centred on cx
      txt(ctx, label, x + 14, yy, 11.5, COL.text, 'left', true);
      ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(x + 140, yy - 6, 230, 12); ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(cx, yy - 8, 1, 16);
      var wv = Math.max(-1, Math.min(1, val * sc / 115)) * 115; ctx.fillStyle = col; ctx.fillRect(Math.min(cx, cx + wv), yy - 6, Math.abs(wv), 12);
      txt(ctx, (val >= 0 ? '+' : '') + val.toFixed(2) + ' N', x + 378, yy, 11.5, '#fff', 'left', true);
      if (note) txt(ctx, note, x + 440, yy, 10.5, COL.dim, 'left');
    }
    txt(ctx, 'VERTICAL  (up = +)', x + 140, y + 32, 10.5, COL.dim, 'left');
    row('Weight  mg', -F.W, COL.red, y + 50, 'pulls down');
    row('Buoyancy  ρgV', F.Fb, COL.green, y + 68, 'V = ' + (s.Vdisp * 1e6).toFixed(1) + ' cm³');
    row('Drag', -F.Fd, COL.orange, y + 86, s.v > 0 ? 'opposes sinking' : 'opposes rising');
    row('Vertical thrusters', F.Tz, '#4cc3ff', y + 104, G.thr.vz ? 'ON' : 'off');
    row('Vent plume', F.Fp, COL.yellow, y + 122, G.inVent ? 'warm updraft' : 'none');
    var net = -F.netV; row('NET vertical', net, net >= 0 ? COL.green : COL.red, y + 142, 'a = ' + s.a.toFixed(2) + ' m/s²');
    var hx = x + 540; txt(ctx, 'HORIZONTAL', hx, y + 32, 10.5, COL.dim, 'left');
    txt(ctx, 'thrust  ' + F.Tx.toFixed(2) + ' N', hx, y + 52, 11.5, '#4cc3ff', 'left', true);
    txt(ctx, 'drag  ' + (-F.Hd).toFixed(2) + ' N', hx, y + 70, 11.5, COL.orange, 'left', true);
    txt(ctx, 'speed ' + G.vx.toFixed(2) + ' m/s', hx, y + 88, 11.5, COL.text, 'left', true);
    txt(ctx, '(current 1.0 m/s)', hx, y + 104, 10.5, COL.dim, 'left');
    txt(ctx, 'piston: water ' + (F.Pamb / 101325).toFixed(1) + ' atm vs gas ' + (F.Pg / 101325).toFixed(1) + ' atm', hx - 8, y + 128, 10.5, COL.dim, 'left');
    txt(ctx, 'motor pushes ' + Math.abs(F.pistonF).toFixed(0) + ' N', hx - 8, y + 144, 10.5, COL.dim, 'left');
  };

  /* balance beam: weight vs buoyancy, with trim readout */
  S.balance = function (ctx, x, y, w, h, G) {
    D.panel(ctx, x, y, w, h, 'BUOYANCY BALANCE');
    var F = G.forces(), net = F.W - F.Fb, ang = Math.max(-1, Math.min(1, net / 0.6)) * 0.14, cx = x + w / 2, cy = y + 66;
    ctx.fillStyle = '#6c7a90'; ctx.beginPath(); ctx.moveTo(cx, cy - 4); ctx.lineTo(cx - 16, cy + 36); ctx.lineTo(cx + 16, cy + 36); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.translate(cx, cy - 4); ctx.rotate(ang);
    ctx.fillStyle = '#c5d0e0'; D.rrect(ctx, -120, -4, 240, 8, 4); ctx.fill();
    [[-112, COL.red, 'WEIGHT', F.W / 9.81 * 1000 | 0, 'g'], [112, COL.green, 'BUOYANCY', (F.Fb / 9.81 * 1000) | 0, 'g of water']].forEach(function (p) {
      ctx.save(); ctx.translate(p[0], 0); ctx.rotate(-ang);
      ctx.strokeStyle = '#c5d0e0'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-26, 0); ctx.lineTo(0, 30); ctx.lineTo(26, 0); ctx.stroke();
      ctx.fillStyle = D.rgba(p[1] === COL.red ? '#ff5c5c' : '#2ecc71', 0.85); D.rrect(ctx, -26, 30, 52, 20, 5); ctx.fill();
      txt(ctx, p[3] + ' g', 0, 40, 11, '#06210f', 'center', true); txt(ctx, p[2], 0, 62, 10.5, '#fff', 'center', true);
      ctx.restore();
    });
    ctx.restore();
    txt(ctx, net > 0.03 ? 'heavier than the water it displaces: sinking' : (net < -0.03 ? 'lighter than the water it displaces: rising' : 'balanced: neutral buoyancy'), cx, y + 28, 11.5, Math.abs(net) < 0.03 ? COL.green : COL.yellow, 'center', true);
    txt(ctx, 'trim ' + (G.trim * 1000 >= 0 ? '+' : '') + (G.trim * 1000).toFixed(0) + ' g   neutral piston ' + (G.p.dVn * 1e6).toFixed(1) + ' cm³', cx, y + h - 10, 10.5, COL.dim, 'center');
  };

  S.pearl = function (ctx, x, y, r, t, ph) {
    var gl = 0.6 + 0.4 * Math.sin(t * 3 + ph), g = ctx.createRadialGradient(x, y, 0, x, y, r * 2.6);
    g.addColorStop(0, 'rgba(255,240,255,' + 0.55 * gl + ')'); g.addColorStop(1, 'rgba(255,200,255,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 2.6, 0, 2 * PI); ctx.fill();
    var p = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r); p.addColorStop(0, '#ffffff'); p.addColorStop(0.6, '#f6dff5'); p.addColorStop(1, '#c9a5e8');
    ctx.fillStyle = p; ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * PI); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.2; ctx.stroke();
  };
  S.ghost = function (ctx, x, y, r, t) {
    ctx.save(); ctx.globalAlpha = 0.55; ctx.setLineDash([5, 4]); ctx.strokeStyle = '#b9a6ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * PI); ctx.stroke(); ctx.setLineDash([]);
    var g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, 1, x, y, r); g.addColorStop(0, 'rgba(220,210,255,0.9)'); g.addColorStop(1, 'rgba(120,100,230,0.5)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 0.92, 0, 2 * PI); ctx.fill();
    ctx.fillStyle = '#1b1440'; ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.1, r * 0.12, 0, 2 * PI); ctx.arc(x + r * 0.3, y - r * 0.1, r * 0.12, 0, 2 * PI); ctx.fill();
    ctx.restore(); D.bubble(ctx, 'AI pilot', x, y - r - 10, 12.5, '#cdbfff', 'center');
  };
  root.AUVScene = S;
  if (typeof module !== 'undefined' && module.exports) module.exports = S;
})(typeof window !== 'undefined' ? window : this);
