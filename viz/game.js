/* Pilot game logic (no drawing). The sub rides a 1 m/s current; depth is set by the piston (and, at a price, by thrusters).
   Hazards: rock gates (some with robotic spikes), jellyfish, hot vent plumes, a pursuing whale shark. */
(function (root) {
  var SEABED = 60, HIT_R = 1.2, PW = 4, VC = 1.0, SHARK_R = 3.4, SONAR_C = 14, SONAR_RANGE = 45, VENT_TOP = 20;
  var RHO = 1025;

  function mk(gap, sp, cs, robo, x0) {
    var g = [], i;
    for (i = 0; i < cs.length; i++)
      g.push({ x: (x0 || 25) + i * sp, c: cs[i], gap: gap, robo: (robo && robo.idx.indexOf(i) >= 0) ? { amp: robo.amp, per: robo.per + (i % 3) * 0.7, ph: i * 1.3 } : null });
    return g;
  }
  function J(list) { return list.map(function (a, i) { return { x: a[0], z0: a[1], amp: a[2] || 3.5, per: 5 + (i % 3), ph: i * 0.9, r: 2.2 }; }); }
  function jellies() {
    var z0 = [22, 38, 28, 44, 20, 34, 46, 26, 40, 30], a = [], i;
    for (i = 0; i < z0.length; i++) a.push({ x: 40 + i * 22, z0: z0[i], amp: 3.5, per: 5 + (i % 3), ph: i * 0.9, r: 2.2 });
    return a;
  }
  var LEVELS = [
    { name: 'Training Pool', tag: 'Tutorial', tut: true, tip: 'Follow the on-screen steps to learn every control.', budget: 400, gates: mk(32, 32, [30, 30, 30], null, 50), jellies: [], vents: [], shark: null, dark: false },
    { name: 'Shallow Reef', tag: 'Easy', tip: 'Wind through the reef. Grab pearls for bonus points.', budget: 240, gates: mk(17, 26, [34, 25, 35, 26, 36, 27, 35, 25, 34, 28]), jellies: J([[64, 16], [142, 44], [220, 15]]), vents: [], shark: null, dark: false },
    { name: 'Kelp Canyon', tag: 'Medium', tip: 'Robotic spikes pulse out of some gates. Stay centered!', budget: 240, gates: mk(15, 26, [32, 24, 32, 25, 33, 25, 32, 24, 33, 26], { idx: [1, 3, 5, 7, 9], amp: 2.8, per: 6 }), jellies: J([[70, 14], [150, 46]]), vents: [], shark: null, dark: false },
    { name: 'Abyss Run', tag: 'Hard', tip: 'Narrow gates with fast robotic spikes. Plan early.', budget: 220, gates: mk(13, 26, [32, 25, 32, 24, 33, 26, 32, 25, 32, 25, 30], { idx: [1, 2, 4, 5, 7, 8, 10], amp: 2.4, per: 5 }), jellies: [], vents: [], shark: null, dark: false },
    { name: 'Jelly Garden', tag: 'Tricky', tip: 'Dodge stinging jellyfish; hot vents push you up.', budget: 260, gates: mk(22, 45, [30, 18, 42, 20, 40]), jellies: jellies(), vents: [{ x0: 70, x1: 92, F: 0.18 }, { x0: 140, x1: 165, F: 0.18 }, { x0: 190, x1: 210, F: 0.18 }], shark: null, dark: false },
    { name: 'Midnight Sonar', tag: 'Expert', tip: 'Pitch black. PING the sonar to see the gates.', budget: 150, gates: mk(16, 32, [34, 26, 34, 24, 34, 26, 34, 26], { idx: [1, 3, 4, 6], amp: 3, per: 5 }), jellies: [], vents: [], shark: null, dark: true },
    { name: 'Shark Chase', tag: 'Boss', tip: 'A whale shark hunts you. Boost away, then dodge its lunge!', budget: 160, gates: mk(28, 38, [30, 34, 26, 34, 30, 26, 32]), jellies: [], vents: [], shark: { v: 0.35 }, dark: false }
  ];
  /* pearls: one in every gate gap, one on the glide path between gates */
  LEVELS.forEach(function (L) {
    var gs = L.gates, pr = [], i;
    for (i = 0; i < gs.length; i++) {
      pr.push({ x: gs[i].x + PW / 2, z: gs[i].c, v: 10 });
      if (i + 1 < gs.length) pr.push({ x: (gs[i].x + gs[i + 1].x) / 2 + PW / 2, z: (gs[i].c + gs[i + 1].c) / 2, v: 5 });
    }
    L.pearls = pr;
  });
  LEVELS.forEach(function (L) { L.endX = L.gates[L.gates.length - 1].x + 40 + (L.jellies.length ? 40 : 0); L.z0 = L.gates[0].c; });

  function edges(g, t) {
    var top = g.c - g.gap / 2, bot = g.c + g.gap / 2, lt = 0, lb = 0;
    if (g.robo) { var r = g.robo, w = 2 * Math.PI * t / r.per + r.ph; lt = r.amp * (0.5 + 0.5 * Math.sin(w)); lb = r.amp * (0.5 + 0.5 * Math.sin(w + Math.PI)); }
    return { top: top, bot: bot, topS: top + lt, botS: bot - lb, lt: lt, lb: lb };
  }
  function jellyPos(j, t) { return j.z0 + j.amp * Math.sin(2 * Math.PI * t / j.per + j.ph); }

  function Game(Engine, params, level) {
    this.Eng = Engine; this.p = JSON.parse(JSON.stringify(params)); this.L = level; this.E = new Engine.Engine(this.p); this.reset();
  }
  Game.prototype.reset = function () {
    var L = this.L, p = this.p;
    p.Tw = p.T0; this.E.reset(L.z0, p.dVn, 0, p.T0); this.E.Fup = 0;
    this.x = 0; this.vx = VC; this.t = 0; this.out = null; this.why = ''; this.target = p.dVn;
    this.Eth = 0; this.pen = 0; this.stings = 0; this.stun = 0; this.sting_cd = 0; this.trim = 0;
    this.thr = { hx: 0, vz: 0, Tx: 0, Tz: 0 }; this.inVent = false; this.flash = 0;
    this.sonar = { t0: -99, x0: 0, z0: 0, echoes: [], seen: {} }; this.lastPing = -99;
    this.shark = L.shark ? { x: -34, z: L.z0, state: 'chase', timer: 0, lockZ: L.z0, v: 1.2 } : null;
    this.passed = 0; this.pearls = this.L.pearls.map(function (p) { return { x: p.x, z: p.z, v: p.v, got: false }; }); this.score = 0; this.combo = 0; this.popups = [];
  };
  Game.prototype.energy = function () { return this.E.y[4] + this.Eth + this.pen; };
  Game.prototype.setTrim = function (kg) { this.trim = kg; this.E.setTrim(kg); };
  Game.prototype.autoTrim = function () {      // trim so the piston is at mid-stroke when neutral
    var p = this.p, m0 = (p._m0 !== undefined ? p._m0 : p.m); this.setTrim(RHO * p.Vbody - m0); return this.trim;
  };
  Game.prototype.ping = function () {
    if (this.t - this.sonar.t0 < 1.0) return;
    this.sonar = { t0: this.t, x0: this.x, z0: this.E.y[0], echoes: this.sonar.echoes.filter(function (e) { return true; }), seen: {} };
  };
  Game.prototype.pistonCmd = function (inp) {
    var p = this.p, y = this.E.y;
    if (inp.p === 'neutral') return p.dVn;
    if (inp.p > 0) return p.dVmax;
    if (inp.p < 0) return -p.dVmax;
    if (inp.hold) { var K = ({ eco: [2e-6, 3e-5], normal: [4e-6, 4e-5], sport: [9e-6, 7e-5] })[inp.profile || 'normal']; return p.dVn + K[0] * (y[0] - inp.holdZ) + K[1] * y[1]; }
    return y[2];
  };
  Game.prototype.step = function (dt, inp) {
    if (this.out) return;
    inp = inp || {}; var p = this.p, L = this.L, E = this.E, i, o, g;
    this.target = this.pistonCmd(inp);
    // thrusters (disabled while stung)
    this.stun = Math.max(0, this.stun - dt); this.sting_cd = Math.max(0, this.sting_cd - dt); this.flash = Math.max(0, this.flash - dt);
    var hx = this.stun > 0 ? 0 : (inp.hx || 0), vz = this.stun > 0 ? 0 : (inp.vz || 0);
    var Tx = hx * p.thrust.hMax, Tz = vz * p.thrust.vMax;   // hx, vz in [-1, 1]
    this.thr = { hx: hx, vz: vz, Tx: Tx, Tz: Tz };
    this.Eth += p.thrust.kP * (Math.pow(Math.abs(Tx), 1.5) + Math.pow(Math.abs(Tz), 1.5)) * dt;
    // vent plumes: updraft force and warm water
    var F = 0, warm = false; this.inVent = false;
    for (i = 0; i < L.vents.length; i++) { var v = L.vents[i]; if (this.x > v.x0 && this.x < v.x1 && E.y[0] > VENT_TOP) { F += v.F; warm = true; this.inVent = true; } }
    E.Fup = Tz + F; p.Tw = warm ? p.T0 + 40 : p.T0;
    E.step(dt, this.target);
    // horizontal motion relative to the current
    var urel = this.vx - VC, mx = p.mEff;
    this.vx += (Tx - 0.5 * RHO * p.CdAx * urel * Math.abs(urel)) / mx * dt;
    this.x += this.vx * dt; this.t += dt; if (inp.freezeX) this.x -= this.vx * dt;
    var z = E.y[0];
    // shark
    if (this.shark) this.stepShark(dt);
    if (this.out) return;
    // gates
    for (i = 0; i < L.gates.length; i++) {
      g = L.gates[i];
      if (this.x > g.x - HIT_R && this.x < g.x + PW + HIT_R) {
        var ed = edges(g, this.t);
        if (z - HIT_R < ed.top) { this.out = 'crashed'; this.why = 'hit the rock at gate ' + (i + 1); return; }
        if (z + HIT_R > ed.bot) { this.out = 'crashed'; this.why = 'hit the rock at gate ' + (i + 1); return; }
        if (z - HIT_R < ed.topS) { this.out = 'crashed'; this.why = 'were impaled by a robotic spike at gate ' + (i + 1); return; }
        if (z + HIT_R > ed.botS) { this.out = 'crashed'; this.why = 'were impaled by a robotic spike at gate ' + (i + 1); return; }
      }
    }
    // jellyfish
    for (i = 0; i < L.jellies.length; i++) {
      o = L.jellies[i];
      if (this.sting_cd <= 0 && Math.hypot(this.x - o.x, z - jellyPos(o, this.t)) < o.r + HIT_R * 0.8) { this.pen += 8; this.stings++; this.stun = 1.5; this.sting_cd = 1.2; this.flash = 0.6; }
    }
    for (i = 0; i < this.pearls.length; i++) { o = this.pearls[i];
      if (!o.got && Math.hypot(this.x - o.x, z - o.z) < 2.0) { o.got = true; this.combo++; this.score += o.v * Math.min(3, this.combo); this.popups.push({ x: o.x, z: o.z, t: this.t, txt: '+' + (o.v * Math.min(3, this.combo)) }); }
      else if (!o.got && this.x > o.x + 3) { o.got = true; o.missed = true; this.combo = 0; } }
    if (z + HIT_R > SEABED) { this.out = 'crashed'; this.why = 'hit the seabed'; return; }
    if (z - HIT_R < 0) { this.out = 'crashed'; this.why = 'broke the surface'; return; }
    if (this.energy() > L.budget) { this.out = 'depleted'; this.why = 'ran out of battery'; return; }
    this.updateSonar(inp);
    if (this.x >= L.endX) this.out = 'won';
  };
  Game.prototype.stepShark = function (dt) {
    var s = this.shark, z = this.E.y[0], d = this.x - s.x;
    s.timer += dt;
    if (s.state === 'chase') {
      s.v = VC + this.L.shark.v; s.x += s.v * dt;
      var dz = z - s.z; s.z += Math.max(-0.35, Math.min(0.35, dz)) * dt * 1.0;
      if (d < 22 && s.timer > 6) { s.state = 'warn'; s.timer = 0; s.lockZ = z; }
    } else if (s.state === 'warn') {
      s.x += Math.max(0.9, this.vx) * dt; s.z += Math.max(-1, Math.min(1, s.lockZ - s.z)) * dt;
      if (s.timer > 3) { s.state = 'lunge'; s.timer = 0; }
    } else if (s.state === 'lunge') {
      s.x += 6 * dt; s.z = s.lockZ;
      if (this.x - s.x < -7) { s.state = 'recover'; s.timer = 0; }
    } else {
      s.x += 0.3 * dt; s.z += (z - s.z) * 0.02 * dt;
      if (this.x - s.x > 26) { s.state = 'chase'; s.timer = 0; }
    }
    if (Math.abs(this.x - s.x) < 3.0 && Math.abs(z - s.z) < SHARK_R + 0.6 && (s.state === 'lunge' || s.state === 'chase')) { this.out = 'crashed'; this.why = 'were eaten by the whale shark'; }
  };
  Game.prototype.updateSonar = function (inp) {
    var sn = this.sonar, R = SONAR_C * (this.t - sn.t0), L = this.L, i, e, g, ed, px, pz, d, ang;
    if (inp.sonarAuto && this.t - sn.t0 > 3.6) { this.ping(); sn = this.sonar; R = 0; }
    // drop old echoes
    var t = this.t; sn.echoes = sn.echoes.filter(function (e) { return t - e.t < 5; });
    if (R <= 0 || R > SONAR_RANGE) return;
    function add(self, key, x, z, kind, gi) {
      if (sn.seen[key]) return; var dd = Math.hypot(x - sn.x0, z - sn.z0); if (dd > R) return;
      sn.seen[key] = 1; sn.echoes.push({ x: x, z: z, d: dd, t: t, kind: kind, gate: gi });
    }
    for (i = 0; i < L.gates.length; i++) {
      g = L.gates[i]; ed = edges(g, sn.t0);
      px = Math.max(g.x, Math.min(sn.x0, g.x + PW));
      if (px < sn.x0 - 2) continue; if (px - sn.x0 > SONAR_RANGE) continue;
      ang = Math.atan2(Math.abs(ed.topS - sn.z0), Math.max(0.1, px - sn.x0));
      if (px >= sn.x0 + 0.5 || Math.abs(g.x - sn.x0) < PW) {
        add(this, 'g' + i + 't', g.x, Math.min(sn.z0, ed.topS), 'rock', i);
        add(this, 'g' + i + 'b', g.x, Math.max(sn.z0, ed.botS), 'rock', i);
      }
    }
    for (i = 0; i < L.jellies.length; i++) { var j = L.jellies[i]; add(this, 'j' + i, j.x, jellyPos(j, sn.t0), 'jelly', null); }
    if (this.shark) add(this, 'shark', this.shark.x, this.shark.z, 'shark', null);
  };
  Game.prototype.stars = function () {
    if (this.out !== 'won') return 0;
    var e = this.energy(); return e < this.L.budget * 0.6 ? 3 : (e < this.L.budget * 0.85 ? 2 : 1);
  };
  Game.prototype.pearlCount = function () { var n = 0; this.pearls.forEach(function (p) { if (p.got && !p.missed) n++; }); return n; };
  Game.prototype.nextGate = function () { for (var i = 0; i < this.L.gates.length; i++) if (this.x < this.L.gates[i].x + PW + HIT_R) return this.L.gates[i]; return null; };
  Game.prototype.forces = function () {
    var s = this.E.snap(), p = this.p, urel = this.vx - VC, hd = 0.5 * RHO * p.CdAx * urel * Math.abs(urel);
    var A = 4.4e-4;                         // piston face area (m^2), 60 cm^3 over a 13.6 cm stroke
    return { W: s.W, Fb: s.Fb, Fd: s.Fd, Tz: this.thr.Tz, Fp: this.E.Fup - this.thr.Tz, Tx: this.thr.Tx, Hd: hd,
             netV: s.W - s.Fb - s.Fd - this.E.Fup, netH: this.thr.Tx - hd, Pamb: s.Pamb, Pg: s.Pg, pistonF: (s.Pamb - s.Pg) * A, snap: s };
  };
  /* Coach text from the physics state */
  Game.prototype.advice = function () {
    var s = this.E.snap(), p = this.p, o = this.nextGate(), net = s.Fb - s.W, msg;
    if (this.shark && (this.shark.state === 'warn')) return 'SHARK LUNGE INCOMING! It locked onto depth ' + this.shark.lockZ.toFixed(0) + ' m. Move at least 5 m away from that depth NOW (piston + vertical thrusters).';
    if (this.shark && this.shark.state === 'lunge') return 'The shark is lunging along its locked depth. Stay out of that lane!';
    if (this.stun > 0) return 'Stung! Thrusters are offline for a moment. The piston still works.';
    if (this.inVent) return 'Hot vent plume: warm water rises, adding an upward force and heating your gas (Tg ' + (s.Tg - 273.15).toFixed(1) + ' °C). Retract the piston to keep your depth.';
    if (!o) return 'Clear water ahead. Hold depth and save energy.';
    var dz = o.c - s.z;
    if (Math.abs(dz) < 2) msg = 'Aligned with the next gap. Press SPACE (or H) to hold depth and glide.';
    else if (dz > 0) msg = 'Gap is ' + dz.toFixed(0) + ' m DEEPER: RETRACT the piston (↓) so buoyancy drops below weight and you sink.';
    else msg = 'Gap is ' + (-dz).toFixed(0) + ' m SHALLOWER: EXTEND the piston (↑) so buoyancy exceeds weight and you rise.';
    return msg + ' (net ' + (net > 0 ? '+' : '') + net.toFixed(2) + ' N)';
  };

  /* ---------------- autopilot (used to calibrate and to mark levels as feasible) ---------------- */
  function autopilot(g) {
    var L = g.L, x = g.x, z = g.E.y[0], v = g.E.y[1], inp = { p: 0, hx: 0, vz: 0 };
    var gate = g.nextGate(), tz = gate ? gate.c : z, k, best = 1e18, bz = tz, cand, c, j;
    // choose a target depth, penalising upcoming jellyfish
    for (cand = 5; cand <= 55; cand += 1) {
      c = 0.4 * Math.abs(cand - tz);
      for (k = 0; k < L.jellies.length; k++) { j = L.jellies[k]; if (j.x > x - 3 && j.x < x + 30 && Math.abs(cand - j.z0) < j.amp + j.r + 2.2) c += 100; }
      c += 0.02 * Math.abs(cand - z);
      if (c < best) { best = c; bz = cand; }
    }
    var sh = g.shark, boost = 0;
    if (sh && (sh.state === 'warn' || sh.state === 'lunge') && Math.abs(z - sh.lockZ) < 7) {
      var up = sh.lockZ - 9, dn = sh.lockZ + 9; bz = (up > 5 && Math.abs(up - z) < Math.abs(dn - z)) || dn > 54 ? up : dn; boost = 1;
    }
    if (sh && x - sh.x < 32 && sh.state === 'chase') inp.hx = 0.2;
    var dist = gate ? Math.max(0.1, gate.x - HIT_R - x) : 1e9, eta = dist / Math.max(0.5, g.vx), need = bz - z;
    var want = need / Math.max(eta * 0.8, 3); if (boost) want = Math.max(-1.0, Math.min(1.0, need / 2.5));
    var dv = want - v;
    if (Math.abs(need) < 1.0 && Math.abs(v) < 0.1 && !boost) inp.p = 'neutral'; else inp.p = dv > 0.02 ? -1 : (dv < -0.02 ? 1 : 0);
    inp.vz = (boost && Math.abs(need) > 1) ? (need < 0 ? 1 : -1) : 0;
    return inp;
  }
  var api = { Game: Game, LEVELS: LEVELS, autopilot: autopilot, edges: edges, jellyPos: jellyPos, SEABED: SEABED, HIT_R: HIT_R, PW: PW, VC: VC, SHARK_R: SHARK_R, SONAR_C: SONAR_C, SONAR_RANGE: SONAR_RANGE, VENT_TOP: VENT_TOP };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.AUVGame = api;
})(typeof window !== 'undefined' ? window : this);
