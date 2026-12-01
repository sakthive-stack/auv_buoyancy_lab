"""Quantitative validation of the gas-coupled model (numbers go in the report)."""
import numpy as np
from core.vehicle import Vehicle
from core.spikes import SpikeConfig
from core.gas import GasConfig
from core.dynamics import simulate
from core.missions import dive_strategy, score
from core import thermo as th

veh = Vehicle()
spikes = SpikeConfig(n_spikes=100, hull_area=veh.hull_area)

# 1) Adiabatic: T * Vg^(gamma-1) must stay constant when UA = 0
g = GasConfig(UA=0.0)
cmd = lambda t, z, v, dV: -30e-6 if t < 20 else 20e-6
r = simulate(veh, spikes, cmd, gas=g, z0=10.0, t_end=60.0)
inv = r["Tg"] * r["Vg"] ** (th.GAMMA - 1.0)
dev = np.max(np.abs(inv / inv[0] - 1.0))
print(f"1) Adiabatic invariant T*V^(g-1): max deviation = {dev:.2e}")

# 2) Isothermal limit: Wg = m R T ln(V2/V1) after a stroke to dV = -30 cm^3
g = GasConfig(UA=1e4)
r = simulate(veh, spikes, lambda t, z, v, dV: -30e-6, gas=g, z0=10.0, t_end=15.0)
V1, V2 = g.V0, g.V0 - 30e-6
W_exact = g.mass * th.R_GAS * g.T0 * np.log(V2 / V1)
W_sim = r["Wg"][-1]
print(f"2) Isothermal work: sim = {W_sim:.4f} J, exact = {W_exact:.4f} J, "
      f"error = {abs(W_sim - W_exact) / abs(W_exact) * 100:.3f} %")

# 3) First law and piston force balance over the 50 m dive
g = GasConfig(UA=0.05)
r = simulate(veh, spikes, dive_strategy(veh, spikes, 50.0, -12e-6, 5.0),
             gas=g, z0=2.0, t_end=400.0)
dU = g.mass * th.CV * (r["Tg"][-1] - g.T0)
print(f"3) First law (dU - (Q - Wg)):        residual = {dU - (r['Q'][-1] - r['Wg'][-1]):.2e} J")
print(f"   Force balance (Wact-(Wamb-Wg)):   residual = {r['Wact'][-1] - (r['Wamb'][-1] - r['Wg'][-1]):.2e} J")
print(f"   Gas mass constant (closed system): {r['m_gas']:.6e} kg")

# 4) Solver sensitivity
Es = []
for rt in [1e-6, 1e-8, 1e-10]:
    rr = simulate(veh, spikes, dive_strategy(veh, spikes, 50.0, -12e-6, 5.0),
                  gas=g, z0=2.0, t_end=400.0, rtol=rt, atol=rt * 1e-2)
    Es.append(rr["E"][-1])
    print(f"4) rtol={rt:.0e}: energy = {rr['E'][-1]:.6f} J, final depth = {rr['z'][-1]:.4f} m")
print(f"   energy spread across tolerances = {max(Es) - min(Es):.2e} J")
