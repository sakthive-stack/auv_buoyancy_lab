/* Buoyancy engine: JavaScript port of core/dynamics.py (same equations, RK4 integrator).
   The constants come from Python (core/export.py), so there is a single source of truth.
   State y = [z, v, dV, Tg, E, Wact, Wg, Q, Wamb, Wfr]  (z down positive, SI units). */
(function (root) {
  var C = { ATM: 101325, G: 9.81, RHO: 1025, RGAS: 287, CV: 717.5, GAMMA: 1.4 };
  function ambient(z) { return C.ATM + C.RHO * C.G * z; }
  function clamp(x, a, b) { return x < a ? a : (x > b ? b : x); }

  function Engine(p) { this.p = p; this.Fup = 0; this.reset(10, p.dVn, 0, p.T0); }

  Engine.prototype.reset = function (z0, dV0, v0, Tg0) {
    this.y = [z0, v0, clamp(dV0, -this.p.dVmax, this.p.dVmax), Tg0, 0, 0, 0, 0, 0, 0];
    this.t = 0;
  };

  Engine.prototype.deriv = function (y, target) {
    var p = this.p, z = y[0], v = y[1], dV = y[2], Tg = y[3];
    var tgt = clamp(target, -p.dVmax, p.dVmax);
    var ddV = clamp((tgt - dV) / p.tau, -p.rateMax, p.rateMax);
    var Vg = p.V0 + dV;
    var Pg = p.mg * C.RGAS * Tg / Vg;
    var Pamb = ambient(z);
    var Fnet = p.m * C.G - C.RHO * C.G * (p.Vbody + dV) - 0.5 * C.RHO * p.CdA * v * Math.abs(v) - this.Fup;
    var Qdot = p.UA * (p.Tw - Tg);
    var dTg = (Qdot - Pg * ddV) / (p.mg * C.CV);
    var fr = p.pFric * Math.abs(ddV);
    var Pact = (Pamb - Pg) * ddV + fr;
    return [v, Fnet / p.mEff, ddV, dTg, Math.max(0, Pact) / p.eta, Pact, Pg * ddV, Qdot, Pamb * ddV, fr];
  };

  /* One RK4 step of length dt (s). `target` = commanded piston displacement (m^3). */
  Engine.prototype.step = function (dt, target) {
    var y = this.y, n = y.length, i, yt = new Array(n);
    var k1 = this.deriv(y, target);
    for (i = 0; i < n; i++) yt[i] = y[i] + 0.5 * dt * k1[i];
    var k2 = this.deriv(yt, target);
    for (i = 0; i < n; i++) yt[i] = y[i] + 0.5 * dt * k2[i];
    var k3 = this.deriv(yt, target);
    for (i = 0; i < n; i++) yt[i] = y[i] + dt * k3[i];
    var k4 = this.deriv(yt, target);
    for (i = 0; i < n; i++) y[i] += dt * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]) / 6;
    this.t += dt;
    if (y[0] < 0) { y[0] = 0; if (y[1] < 0) y[1] = 0; }       // water surface
  };

  /* Forces, pressures and acceleration for the current state. */
  Engine.prototype.snap = function () {
    var p = this.p, y = this.y, z = y[0], v = y[1], dV = y[2], Tg = y[3];
    var Vg = p.V0 + dV, Pg = p.mg * C.RGAS * Tg / Vg;
    var Fb = C.RHO * C.G * (p.Vbody + dV);
    var Fd = 0.5 * C.RHO * p.CdA * v * Math.abs(v);
    var W = p.m * C.G;
    return { z: z, v: v, dV: dV, Tg: Tg, E: y[4], Vg: Vg, Pg: Pg, Pamb: ambient(z),
             Fb: Fb, Fd: Fd, W: W, a: (W - Fb - Fd) / p.mEff, Vdisp: p.Vbody + dV,
             U: p.mg * C.CV * (Tg - p.T0), Wact: y[5], Wg: y[6], Q: y[7], Wamb: y[8], Wfr: y[9] };
  };

  /* Ballast trim: add (or remove) dm kg of trim weight; neutral piston position follows. */
  Engine.prototype.setTrim = function (dm) {
    var p = this.p; if (p._m0 === undefined) { p._m0 = p.m; p._mEff0 = p.mEff; p._dVn0 = p.dVn; }
    p.m = p._m0 + dm; p.mEff = p._mEff0 + dm; p.dVn = p.m / C.RHO - p.Vbody;
  };
  var api = { Engine: Engine, C: C, ambient: ambient, clamp: clamp };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.AUVEngine = api;
})(typeof window !== 'undefined' ? window : this);
