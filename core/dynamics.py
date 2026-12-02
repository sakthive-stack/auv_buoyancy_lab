"""Vehicle depth dynamics with a gas-filled piston-cylinder.

State: y = [z, v, dV, E, Tg, Wact, Wg, Q, Wamb, Wfr]
  z    depth (m, down positive)          v    velocity (m/s, down positive)
  dV   piston displacement = change in displaced volume (m^3)
  E    electrical energy used (J)        Tg   gas temperature (K)
  Wact signed work done by actuator ON the piston (J)
  Wg   work done BY the gas (J) = integral Pg dV
  Q    heat added to gas (J)             Wamb integral Pamb dV (J)
  Wfr  work lost to piston friction (J)

Gas volume Vg = V0 + dV. First law:  m cv dTg/dt = UA (Tw - Tg) - Pg dV/dt
Massless piston force balance:
  dWact = (P_amb - Pg) d(dV) + p_fric |d(dV)|     (friction opposes the motion)
Electrical power = max(0, dWact/dt) / eta   (no energy recovery)
"""
import numpy as np
from scipy.integrate import solve_ivp
from core import hydrostatics as hs
from core import thermo as th
from core.gas import GasConfig
from core.spikes import spike_drag_area, spike_volume, spike_mass


def simulate(veh, spikes, cmd, gas=None, z0=10.0, t_end=60.0, dV0=0.0, v0=0.0, Tg0=None,
             dV_max=30e-6, rate_max=5e-6, tau=1.0, eta=0.6,
             method="LSODA", rtol=1e-8, atol=1e-10, stop_at_surface=True):
    gas = gas or GasConfig()
    m = veh.mass + spike_mass(spikes)
    m_eff = m + veh.added_mass(hs.RHO_SW)
    V_body = veh.hull_volume + spike_volume(spikes)
    CdA = veh.cd_smooth * veh.frontal_area + spike_drag_area(spikes)
    mg = gas.mass

    def rhs(t, y):
        z, v, dV, E, Tg, Wact, Wg, Q, Wamb, Wfr = y
        target = float(np.clip(cmd(t, z, v, dV), -dV_max, dV_max))
        ddV = float(np.clip((target - dV) / tau, -rate_max, rate_max))
        Vg = gas.V0 + dV
        Pg = mg * th.R_GAS * Tg / Vg
        Pamb = hs.ambient_pressure(z)
        F_net = (m * hs.G - hs.RHO_SW * hs.G * (V_body + dV)
                 - 0.5 * hs.RHO_SW * CdA * v * abs(v))
        Qdot = gas.UA * (gas.Tw - Tg)
        dTg = (Qdot - Pg * ddV) / (mg * th.CV)
        fr = gas.p_fric * abs(ddV)
        P_act = (Pamb - Pg) * ddV + fr
        return [v, F_net / m_eff, ddV, max(0.0, P_act) / eta, dTg,
                P_act, Pg * ddV, Qdot, Pamb * ddV, fr]

    surfaced = lambda t, y: y[0]
    surfaced.terminal = True
    surfaced.direction = -1

    y0 = [z0, v0, dV0, 0.0, gas.T0 if Tg0 is None else Tg0, 0.0, 0.0, 0.0, 0.0, 0.0]
    sol = solve_ivp(rhs, (0.0, t_end), y0, method=method, rtol=rtol, atol=atol,
                    max_step=0.1, events=surfaced if stop_at_surface else None)
    Y = sol.y
    Vg = gas.V0 + Y[2]
    z, v, dV = Y[0], Y[1], Y[2]
    Fb = hs.RHO_SW * hs.G * (V_body + dV)
    Fd = 0.5 * hs.RHO_SW * CdA * v * np.abs(v)
    W = np.full_like(z, m * hs.G)
    return {"t": sol.t, "z": z, "v": v, "dV": dV, "E": Y[3],
            "Tg": Y[4], "Pg": mg * th.R_GAS * Y[4] / Vg, "Vg": Vg,
            "Wact": Y[5], "Wg": Y[6], "Q": Y[7], "Wamb": Y[8], "Wfr": Y[9], "m_gas": mg,
            "U": mg * th.CV * (Y[4] - gas.T0),
            "a": (W - Fb - Fd) / m_eff, "Fb": Fb, "Fd": Fd, "W": W,
            "Pamb": hs.ambient_pressure(z), "V_disp": V_body + dV}
