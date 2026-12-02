/* Pilot game logic (no drawing). Forward speed is fixed; depth is controlled ONLY by the piston. */
(function (root) {
  var SEABED = 60, FORWARD = 1.0, HIT_R = 1.2, PW = 4;
  var LEVELS = [
    { name: 'Shallow Reef', gap: 24, sp: 30, c: [34, 22, 36, 24, 38, 26, 34], budget: 150, tip: 'Easy: gentle shifts. Learn how the piston moves the sub.' },
    { name: 'Kelp Canyon', gap: 18, sp: 32, c: [34, 22, 34, 24, 36, 26, 34, 24], budget: 150, tip: 'Medium: tighter gaps. Start moving BEFORE the wall.' },
    { name: 'Abyss Run', gap: 14, sp: 34, c: [32, 22, 32, 22, 34, 24, 32, 24, 30], budget: 150, tip: 'Hard: plan ahead; the piston is slow and the sub has inertia.' }
  ];
  function Game(Engine, params, level) {
    this.E = new Engine.Engine(params); this.p = params; this.L = level; this.reset();
  }
  Game.prototype.reset = function () {
    var L = this.L; this.E.reset(L.c[0] - 0, this.p.dVn, 0, this.p.T0);
    this.x = 0; this.out = null; this.target = this.p.dVn; this.passed = 0;
    this.obst = []; for (var i = 0; i < L.c.length; i++) this.obst.push({ x: 25 + i * L.sp, c: L.c[i] });
    this.endX = 25 + L.c.length * L.sp + 15; this.t = 0; this.energyIn = 0;
  };
  Game.prototype.step = function (dt, input) {
    if (this.out) return;
    var p = this.p, y = this.E.y;
    if (input === 'neutral') this.target = p.dVn;
    else if (input > 0) this.target = p.dVmax;
    else if (input < 0) this.target = -p.dVmax;
    else this.target = y[2];                         // hold piston where it is
    this.E.step(dt, this.target); this.x += FORWARD * dt; this.t += dt;
    var z = this.E.y[0], i, o;
    for (i = 0; i < this.obst.length; i++) {
      o = this.obst[i];
      if (this.x > o.x - HIT_R && this.x < o.x + PW + HIT_R) {
        if (z - HIT_R < o.c - this.L.gap / 2 || z + HIT_R > o.c + this.L.gap / 2) { this.out = 'crashed'; this.why = 'hit rock at obstacle ' + (i + 1); return; }
      }
    }
    this.passed = 0; for (i = 0; i < this.obst.length; i++) if (this.x > o.x + PW + HIT_R && this.x > this.obst[i].x + PW + HIT_R) this.passed++;
    if (z + HIT_R > SEABED) { this.out = 'crashed'; this.why = 'hit the seabed'; return; }
    if (z - HIT_R < 0) { this.out = 'crashed'; this.why = 'broke the surface'; return; }
    if (this.E.y[4] > this.L.budget) { this.out = 'depleted'; this.why = 'battery empty'; return; }
    if (this.x >= this.endX) this.out = 'won';
  };
  Game.prototype.stars = function () {
    if (this.out !== 'won') return 0;
    var e = this.E.y[4]; return e < this.L.budget * 0.6 ? 3 : (e < this.L.budget * 0.85 ? 2 : 1);
  };
  /* next obstacle ahead */
  Game.prototype.nextObst = function () { for (var i = 0; i < this.obst.length; i++) if (this.x < this.obst[i].x + PW + HIT_R) return this.obst[i]; return null; };
  /* Coach text from the physics state */
  Game.prototype.advice = function () {
    var s = this.E.snap(), p = this.p, o = this.nextObst(), net = s.Fb - s.W, msg = '';
    if (!o) return 'Clear water ahead. Hold depth and save energy.';
    var dz = o.c - s.z;
    if (Math.abs(dz) < 2) msg = 'Aligned with the next gap. Press SPACE to return the piston to neutral and glide.';
    else if (dz > 0) msg = 'Gap is ' + dz.toFixed(0) + ' m DEEPER: RETRACT the piston (↓) to shrink volume, so buoyancy drops below weight and you sink.';
    else msg = 'Gap is ' + (-dz).toFixed(0) + ' m SHALLOWER: EXTEND the piston (↑) to grow volume, so buoyancy exceeds weight and you rise.';
    return msg + ' (net force ' + (net > 0 ? '+' : '') + net.toFixed(2) + ' N, piston ' + (s.dV * 1e6).toFixed(1) + ' cm³)';
  };
  /* Autopilot used for calibration: pursues the middle of the next gap with a look-ahead. */
  function autopilot(g) {
    var o = g.nextObst(), z = g.E.y[0], v = g.E.y[1];
    var tz = o ? o.c : g.E.y[0];
    var dist = o ? Math.max(0.1, o.x - HIT_R - g.x) : 1e9;
    var eta = dist / FORWARD, need = tz - z;
    var want = need / Math.max(eta, 3);               // required average vertical speed
    var dv = want - v;
    if (Math.abs(need) < 1.0 && Math.abs(v) < 0.1) return 'neutral';
    return dv > 0.02 ? -1 : (dv < -0.02 ? 1 : 0);
  }
  var api = { Game: Game, LEVELS: LEVELS, autopilot: autopilot, SEABED: SEABED, FORWARD: FORWARD, HIT_R: HIT_R, PW: PW };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.AUVGame = api;
})(typeof window !== 'undefined' ? window : this);
